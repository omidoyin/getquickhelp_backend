import { Router } from 'express';
import { bookingController } from '../controllers/booking.controller';
import { protect, isEmailVerified } from '../middleware/auth.middleware';

const router = Router();

// Protect all routes after this middleware
router.use(protect);
router.use(isEmailVerified);

// Create a new booking
router.post('/', bookingController.createBooking);

// Get all bookings for the current user
router.get('/', bookingController.getUserBookings);

// Get a specific booking
router.get('/:bookingId', bookingController.getBooking);

// Update booking status (accept, reject, complete, cancel)
router.put('/:bookingId/status', bookingController.updateStatus);

// Cancel a booking
router.post('/:bookingId/cancel', bookingController.cancelBooking);

// Complete a booking
router.post('/:bookingId/complete', bookingController.completeBooking);

export default router;
