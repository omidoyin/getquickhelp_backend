import { MessageType, Prisma, PrismaClient } from '@prisma/client';
import { uploadToS3 } from '../utils/s3';
import { Server as SocketIOServer, Socket } from 'socket.io';

const prisma = new PrismaClient();

// Store active connections
const activeConnections = new Map<string, string>(); // userId -> socketId

interface SendMessageData {
  bookingId: string;
  senderId: string;
  receiverId: string;
  content: string;
  type?: MessageType;
  mediaFile?: Express.Multer.File;
}

export const chatService = {
  // Initialize socket.io
  initializeSocket(io: SocketIOServer) {
    io.on('connection', (socket: Socket) => {
      console.log('New client connected:', socket.id);

      // When a user connects, store their connection
      socket.on('authenticate', (userId: string) => {
        console.log(`User ${userId} connected with socket ${socket.id}`);
        activeConnections.set(userId, socket.id);
        
        // Join a room for this user
        socket.join(`user_${userId}`);
      });

      // When a user disconnects
      socket.on('disconnect', () => {
        // Find and remove the user from active connections
        for (const [userId, socketId] of activeConnections.entries()) {
          if (socketId === socket.id) {
            console.log(`User ${userId} disconnected`);
            activeConnections.delete(userId);
            break;
          }
        }
      });

      // Handle typing indicator
      socket.on('typing', (data: { bookingId: string; userId: string }) => {
        // Broadcast to the other user in the chat
        socket.to(`booking_${data.bookingId}`).emit('userTyping', {
          bookingId: data.bookingId,
          userId: data.userId,
        });
      });

      // Handle read receipts
      socket.on('markAsRead', async (data: { messageIds: string[]; userId: string }) => {
        await prisma.message.updateMany({
          where: {
            id: { in: data.messageIds },
            receiverId: data.userId,
            isRead: false,
          },
          data: {
            isRead: true,
            readAt: new Date(),
          },
        });

        // Notify the sender that messages were read
        const messages = await prisma.message.findMany({
          where: { id: { in: data.messageIds } },
          select: { senderId: true },
        });

        const senderIds = [...new Set(messages.map((m) => m.senderId))];
        senderIds.forEach((senderId) => {
          const senderSocketId = activeConnections.get(senderId);
          if (senderSocketId) {
            io.to(senderSocketId).emit('messagesRead', {
              messageIds: data.messageIds,
              readerId: data.userId,
            });
          }
        });
      });
    });
  },

  // Send a message
  async sendMessage(io: SocketIOServer, data: SendMessageData) {
    const { bookingId, senderId, receiverId, content, type = 'TEXT', mediaFile } = data;

    // Verify the booking exists and involves these users
    const booking = await prisma.booking.findUnique({
      where: {
        id: bookingId,
        OR: [
          { userId: senderId, providerId: receiverId },
          { userId: receiverId, providerId: senderId },
        ],
      },
    });

    if (!booking) {
      throw new Error('Invalid booking or unauthorized');
    }

    let mediaUrl: string | undefined;

    // Handle file upload if present
    if (mediaFile) {
      const key = `chats/${bookingId}/media/${Date.now()}-${mediaFile.originalname}`;
      const result = await uploadToS3(mediaFile.buffer, key, mediaFile.mimetype);
      mediaUrl = result.Location;
    }

    // Create the message in a transaction
    const [message, chat] = await prisma.$transaction([
      prisma.message.create({
        data: {
          chat: { connect: { bookingId } },
          sender: { connect: { id: senderId } },
          receiver: { connect: { id: receiverId } },
          content,
          type,
          mediaUrl,
          booking: { connect: { id: bookingId } },
        },
        include: {
          sender: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              avatar: true,
            },
          },
        },
      }),
      prisma.chat.update({
        where: { bookingId },
        data: {
          lastMessage: { connect: { id: '' } }, // This will be updated in the next step
          updatedAt: new Date(),
          unreadCount: {
            increment: 1,
          },
        },
      }),
    ]);

    // Update the last message reference
    await prisma.chat.update({
      where: { bookingId },
      data: {
        lastMessage: { connect: { id: message.id } },
      },
    });

    // Get the receiver's socket ID if online
    const receiverSocketId = activeConnections.get(receiverId);
    const senderSocketId = activeConnections.get(senderId);

    // Emit the message to the receiver if online
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('newMessage', {
        ...message,
        isRead: false,
      });

      // Update unread count for the receiver
      io.to(receiverSocketId).emit('updateUnreadCount', {
        bookingId,
        count: chat.unreadCount,
      });
    }

    // Also send the message back to the sender (for UI update)
    if (senderSocketId) {
      io.to(senderSocketId).emit('messageSent', {
        ...message,
        isRead: false,
      });
    }

    return message;
  },

  // Get chat history
  async getChatHistory(bookingId: string, userId: string, cursor?: string, limit = 20) {
    // Verify the user has access to this chat
    const booking = await prisma.booking.findUnique({
      where: {
        id: bookingId,
        OR: [
          { userId },
          { providerId: userId },
        ],
      },
    });

    if (!booking) {
      throw new Error('Chat not found or access denied');
    }

    const messages = await prisma.message.findMany({
      where: {
        bookingId,
        ...(cursor ? { id: { lt: cursor } } : {}),
      },
      include: {
        sender: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            avatar: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: limit + 1, // Get one extra to determine if there are more
    });

    const hasMore = messages.length > limit;
    const result = hasMore ? messages.slice(0, -1) : messages;

    // Mark messages as read
    const unreadMessageIds = result
      .filter((msg) => !msg.isRead && msg.receiverId === userId)
      .map((msg) => msg.id);

    if (unreadMessageIds.length > 0) {
      await prisma.message.updateMany({
        where: {
          id: { in: unreadMessageIds },
        },
        data: {
          isRead: true,
          readAt: new Date(),
        },
      });
    }

    return {
      messages: result.reverse(), // Return in chronological order
      hasMore,
      cursor: hasMore ? result[result.length - 1].id : null,
    };
  },

  // Get user's active chats
  async getUserChats(userId: string) {
    return prisma.chat.findMany({
      where: {
        booking: {
          OR: [
            { userId },
            { providerId: userId },
          ],
        },
      },
      include: {
        lastMessage: {
          include: {
            sender: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
        booking: {
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                avatar: true,
              },
            },
            provider: {
              include: {
                user: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    avatar: true,
                  },
                },
              },
            },
            service: {
              select: {
                id: true,
                title: true,
              },
            },
          },
        },
      },
      orderBy: {
        updatedAt: 'desc',
      },
    });
  },
};
