import { Request, Response } from 'express';
import { userService } from '../services/user.service';
import { uploadToS3 } from '../utils/s3';
import { AuthenticatedRequest } from '../middleware/auth.middleware';

export const userController = {
  // Get current user profile
  getProfile: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = await userService.getUserById(req.user!.id);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      res.json(user);
    } catch (error) {
      console.error('Error fetching user profile:', error);
      res.status(500).json({ message: 'Error fetching user profile' });
    }
  },

  // Update user profile
  updateProfile: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { firstName, lastName, phone } = req.body;
      const updatedUser = await userService.updateUser(req.user!.id, {
        firstName,
        lastName,
        phone,
      });
      res.json(updatedUser);
    } catch (error) {
      console.error('Error updating user profile:', error);
      res.status(500).json({ message: 'Error updating user profile' });
    }
  },

  // Upload profile picture
  uploadProfilePicture: async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
      }

      const imageUrl = await userService.uploadProfilePicture(
        req.user!.id,
        req.file
      );
      res.json({ imageUrl });
    } catch (error) {
      console.error('Error uploading profile picture:', error);
      res.status(500).json({ message: 'Error uploading profile picture' });
    }
  },

  // Change password
  changePassword: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { currentPassword, newPassword } = req.body;
      // Verify current password first (you'll need to implement this in the auth service)
      const isMatch = await userService.verifyPassword(
        req.user!.id,
        currentPassword
      );
      
      if (!isMatch) {
        return res.status(400).json({ message: 'Current password is incorrect' });
      }

      await userService.updatePassword(req.user!.id, newPassword);
      res.json({ message: 'Password updated successfully' });
    } catch (error) {
      console.error('Error changing password:', error);
      res.status(500).json({ message: 'Error changing password' });
    }
  },

  // Get user's bookings
  getBookings: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const bookings = await userService.getUserBookings(req.user!.id);
      res.json(bookings);
    } catch (error) {
      console.error('Error fetching user bookings:', error);
      res.status(500).json({ message: 'Error fetching bookings' });
    }
  },

  // Delete user account
  deleteAccount: async (req: AuthenticatedRequest, res: Response) => {
    try {
      await userService.deleteUser(req.user!.id);
      res.json({ message: 'Account deleted successfully' });
    } catch (error) {
      console.error('Error deleting account:', error);
      res.status(500).json({ message: 'Error deleting account' });
    }
  },
};
