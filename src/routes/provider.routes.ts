import { Router } from 'express';
import { providerController } from '../controllers/provider.controller';
import { protect, isEmailVerified } from '../middleware/auth.middleware';
import { upload } from '../utils/multer';

const router = Router();

// Public routes
router.get('/search', providerController.search);
router.get('/:providerId', providerController.getProfile);
router.get('/:providerId/services', providerController.getServices);

// Protected routes
router.use(protect);
router.use(isEmailVerified);

// Provider profile management
router.route('/profile')
  .get(providerController.getProfile)
  .post(providerController.upsertProfile)
  .put(providerController.upsertProfile);

// Upload verification documents
router.post(
  '/documents',
  upload.array('documents', 5), // Max 5 files
  providerController.uploadDocuments
);

export default router;
