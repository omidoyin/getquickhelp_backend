import { Router } from 'express';
import { chatController } from '../controllers/chat.controller';
import { protect, isEmailVerified } from '../middleware/auth.middleware';
import { upload } from '../utils/multer';

const router = Router();

// Protect all routes after this middleware
router.use(protect);
router.use(isEmailVerified);

// Get all chats for the current user
router.get('/', chatController.getUserChats);

// Get chat history for a specific booking
router.get('/:bookingId', chatController.getChatHistory);

// Send a message
router.post('/message', chatController.sendMessage);

// Upload media (alternative to sending file directly)
router.post(
  '/upload-media',
  upload.single('file'),
  chatController.sendMessage
);

// Get upload URL for media files (for direct S3 upload)
router.post('/upload-url', chatController.getUploadUrl);

// Mark messages as read
router.post('/mark-read', chatController.markAsRead);

export default router;
