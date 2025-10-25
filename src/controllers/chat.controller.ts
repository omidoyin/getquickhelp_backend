import { Request, Response } from 'express';
import { chatService } from '../services/chat.service';
import { AuthenticatedRequest } from '../middleware/auth.middleware';

export const chatController = {
  // Send a message
  sendMessage: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { bookingId, receiverId, content, type = 'TEXT' } = req.body;
      const file = req.file;

      const message = await chatService.sendMessage(
        req.io,
        {
          bookingId,
          senderId: req.user!.id,
          receiverId,
          content,
          type,
          mediaFile: file,
        }
      );

      res.status(201).json(message);
    } catch (error) {
      console.error('Error sending message:', error);
      res.status(500).json({ message: 'Error sending message' });
    }
  },

  // Get chat history
  getChatHistory: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { bookingId } = req.params;
      const { cursor, limit } = req.query;

      const result = await chatService.getChatHistory(
        bookingId,
        req.user!.id,
        cursor as string | undefined,
        limit ? parseInt(limit as string, 10) : 20
      );

      res.json(result);
    } catch (error: any) {
      console.error('Error fetching chat history:', error);
      res.status(500).json({ 
        message: error.message || 'Error fetching chat history' 
      });
    }
  },

  // Get user's chats
  getUserChats: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const chats = await chatService.getUserChats(req.user!.id);
      res.json(chats);
    } catch (error) {
      console.error('Error fetching user chats:', error);
      res.status(500).json({ message: 'Error fetching chats' });
    }
  },

  // Mark messages as read
  markAsRead: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { messageIds } = req.body;
      
      if (!Array.isArray(messageIds) || messageIds.length === 0) {
        return res.status(400).json({ message: 'Message IDs are required' });
      }

      // In a real app, you would update the messages as read in the database
      // For WebSocket, the actual marking happens in the socket handler
      
      res.json({ success: true });
    } catch (error) {
      console.error('Error marking messages as read:', error);
      res.status(500).json({ message: 'Error marking messages as read' });
    }
  },

  // Get upload URL for media files
  getUploadUrl: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { fileName, fileType, bookingId } = req.body;
      
      if (!fileName || !fileType || !bookingId) {
        return res.status(400).json({ 
          message: 'File name, type, and booking ID are required' 
        });
      }

      const key = `chats/${bookingId}/media/${Date.now()}-${fileName}`;
      const uploadUrl = await getSignedUploadUrl(key, fileType);
      
      res.json({ uploadUrl, key });
    } catch (error) {
      console.error('Error generating upload URL:', error);
      res.status(500).json({ message: 'Error generating upload URL' });
    }
  },
};
