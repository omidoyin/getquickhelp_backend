import { Server } from 'socket.io';
import { Server as HttpServer } from 'http';
import { verifyToken } from '../utils/jwt';
import { prisma } from '..';

export const initializeSocket = (httpServer: HttpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CORS_ORIGIN?.split(',') || '*',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    path: '/socket.io',
  });

  // Socket.IO middleware for authentication
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
      
      if (!token) {
        return next(new Error('Authentication error: No token provided'));
      }

      const decoded = verifyToken(token);
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, email: true, role: true },
      });

      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }

      // Add user to socket for later use
      socket.data.user = user;
      next();
    } catch (error) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);

    // Join user to their own room for private messages
    socket.join(`user_${socket.data.user.id}`);

    // Handle chat events
    socket.on('join_chat', (chatId: string) => {
      socket.join(`chat_${chatId}`);
      console.log(`User ${socket.data.user.id} joined chat ${chatId}`);
    });

    socket.on('leave_chat', (chatId: string) => {
      socket.leave(`chat_${chatId}`);
      console.log(`User ${socket.data.user.id} left chat ${chatId}`);
    });

    socket.on('send_message', async (data: { chatId: string; message: string }) => {
      try {
        const { chatId, message } = data;
        
        // Save message to database
        const newMessage = await prisma.message.create({
          data: {
            content: message,
            chatId,
            senderId: socket.data.user.id,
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
        });

        // Emit the message to all users in the chat room
        io.to(`chat_${chatId}`).emit('new_message', newMessage);
        
        // Notify other participants who might not be in the chat
        const chat = await prisma.chat.findUnique({
          where: { id: chatId },
          select: { participants: true },
        });

        if (chat) {
          chat.participants.forEach((participant) => {
            if (participant.id !== socket.data.user.id) {
              io.to(`user_${participant.id}`).emit('chat_notification', {
                chatId,
                message: `New message in chat`,
                sender: {
                  id: socket.data.user.id,
                  firstName: socket.data.user.firstName,
                  lastName: socket.data.user.lastName,
                },
              });
            }
          });
        }
      } catch (error) {
        console.error('Error sending message:', error);
      }
    });

    // Handle typing indicators
    socket.on('typing', (data: { chatId: string; isTyping: boolean }) => {
      socket.to(`chat_${data.chatId}`).emit('user_typing', {
        userId: socket.data.user.id,
        isTyping: data.isTyping,
      });
    });

    // Handle online status
    socket.on('user_online', async () => {
      try {
        await prisma.user.update({
          where: { id: socket.data.user.id },
          data: { isOnline: true, lastSeen: new Date() },
        });

        // Notify user's contacts
        const user = await prisma.user.findUnique({
          where: { id: socket.data.user.id },
          include: {
            contacts: true,
          },
        });

        if (user) {
          user.contacts.forEach((contact) => {
            io.to(`user_${contact.id}`).emit('contact_online', {
              userId: user.id,
              isOnline: true,
              lastSeen: user.lastSeen,
            });
          });
        }
      } catch (error) {
        console.error('Error updating online status:', error);
      }
    });

    // Handle disconnect
    socket.on('disconnect', async () => {
      console.log(`User disconnected: ${socket.id}`);
      
      try {
        // Check if user has other active connections
        const sockets = await io.in(`user_${socket.data.user?.id}`).fetchSockets();
        
        // If no more connections, mark as offline
        if (sockets.length === 0 && socket.data.user?.id) {
          await prisma.user.update({
            where: { id: socket.data.user.id },
            data: { 
              isOnline: false,
              lastSeen: new Date(),
            },
          });

          // Notify user's contacts
          const user = await prisma.user.findUnique({
            where: { id: socket.data.user.id },
            include: {
              contacts: true,
            },
          });

          if (user) {
            user.contacts.forEach((contact) => {
              io.to(`user_${contact.id}`).emit('contact_offline', {
                userId: user.id,
                isOnline: false,
                lastSeen: new Date(),
              });
            });
          }
        }
      } catch (error) {
        console.error('Error handling disconnect:', error);
      }
    });
  });

  return io;
};
