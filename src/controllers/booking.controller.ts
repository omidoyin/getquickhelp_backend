import { Request, Response } from 'express';
import { bookingService } from '../services/booking.service';
import { AuthenticatedRequest } from '../middleware/auth.middleware';

export const bookingController = {
  // Create a new booking
  createBooking: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        providerId,
        serviceId,
        scheduledDate,
        endDate,
        address,
        locationLat,
        locationLng,
        notes,
        price,
      } = req.body;

      const booking = await bookingService.createBooking({
        userId: req.user!.id,
        providerId,
        serviceId,
        scheduledDate: new Date(scheduledDate),
        endDate: endDate ? new Date(endDate) : undefined,
        address,
        locationLat: parseFloat(locationLat),
        locationLng: parseFloat(locationLng),
        notes,
        price: parseFloat(price),
      });

      res.status(201).json(booking);
    } catch (error) {
      console.error('Error creating booking:', error);
      res.status(500).json({ message: 'Error creating booking' });
    }
  },

  // Update booking status
  updateStatus: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { bookingId } = req.params;
      const { status, cancellationReason } = req.body;

      const booking = await bookingService.updateBookingStatus(
        bookingId,
        status,
        req.user!.id,
        cancellationReason
      );

      res.json(booking);
    } catch (error: any) {
      console.error('Error updating booking status:', error);
      res.status(500).json({ 
        message: error.message || 'Error updating booking status' 
      });
    }
  },

  // Get booking details
  getBooking: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { bookingId } = req.params;
      const booking = await bookingService.getBookingById(bookingId, req.user!.id);
      res.json(booking);
    } catch (error: any) {
      console.error('Error fetching booking:', error);
      res.status(500).json({ 
        message: error.message || 'Error fetching booking' 
      });
    }
  },

  // Get user's bookings
  getUserBookings: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { status } = req.query;
      let bookings = await bookingService.getUserBookings(req.user!.id);
      
      // Filter by status if provided
      if (status) {
        bookings = bookings.filter(booking => booking.status === status);
      }
      
      res.json(bookings);
    } catch (error) {
      console.error('Error fetching user bookings:', error);
      res.status(500).json({ message: 'Error fetching bookings' });
    }
  },

  // Cancel a booking
  cancelBooking: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { bookingId } = req.params;
      const { reason } = req.body;

      const booking = await bookingService.updateBookingStatus(
        bookingId,
        'CANCELLED',
        req.user!.id,
        reason
      );

      res.json(booking);
    } catch (error: any) {
      console.error('Error cancelling booking:', error);
      res.status(500).json({ 
        message: error.message || 'Error cancelling booking' 
      });
    }
  },

  // Complete a booking
  completeBooking: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { bookingId } = req.params;

      const booking = await bookingService.updateBookingStatus(
        bookingId,
        'COMPLETED',
        req.user!.id
      );

      res.json(booking);
    } catch (error: any) {
      console.error('Error completing booking:', error);
      res.status(500).json({ 
        message: error.message || 'Error completing booking' 
      });
    }
  },
};
