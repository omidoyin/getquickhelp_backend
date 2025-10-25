import { Router } from 'express';
import { userController } from '../controllers/user.controller';
import { protect, isEmailVerified } from '../middleware/auth.middleware';
import { upload } from '../utils/multer';

const router = Router();

// Protect all routes after this middleware
router.use(protect);
router.use(isEmailVerified);

// User profile routes
router.route('/profile')
  .get(userController.getProfile)
  .put(userController.updateProfile);

// Profile picture upload
router.post(
  '/profile/picture',
  upload.single('avatar'),
  userController.uploadProfilePicture
);

// Change password
router.post('/change-password', userController.changePassword);

// Get user's bookings
router.get('/bookings', userController.getBookings);

// Delete account
router.delete('/account', userController.deleteAccount);

export default router;
