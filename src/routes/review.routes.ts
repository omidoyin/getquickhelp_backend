import { Router } from 'express';
import { body, param } from 'express-validator';
import { validateRequest } from '../middleware/validate-request.middleware';
import { protect } from '../middleware/auth.middleware';
import { isProvider } from '../middleware/role.middleware';
import {
  createReview,
  getProviderReviews,
  getReview,
  updateReview,
  deleteReview,
} from '../controllers/review.controller';

const router = Router();

// Create a new review
router.post(
  '/',
  protect,
  [
    body('bookingId').isString().withMessage('Booking ID is required'),
    body('rating')
      .isInt({ min: 1, max: 5 })
      .withMessage('Rating must be between 1 and 5'),
    body('comment')
      .optional()
      .isString()
      .withMessage('Comment must be a string'),
  ],
  validateRequest,
  createReview
);

// Get reviews for a provider
router.get(
  '/provider/:providerId',
  [
    param('providerId').isString().withMessage('Provider ID is required'),
    body('limit').optional().isInt({ min: 1 }).withMessage('Limit must be a positive integer'),
    body('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  ],
  validateRequest,
  getProviderReviews
);

// Get a single review
router.get(
  '/:id',
  [param('id').isString().withMessage('Review ID is required')],
  getReview
);

// Update a review
router.put(
  '/:id',
  protect,
  [
    param('id').isString().withMessage('Review ID is required'),
    body('rating')
      .optional()
      .isInt({ min: 1, max: 5 })
      .withMessage('Rating must be between 1 and 5'),
    body('comment')
      .optional()
      .isString()
      .withMessage('Comment must be a string'),
  ],
  validateRequest,
  updateReview
);

// Delete a review
router.delete(
  '/:id',
  protect,
  [param('id').isString().withMessage('Review ID is required')],
  validateRequest,
  deleteReview
);

export default router;
