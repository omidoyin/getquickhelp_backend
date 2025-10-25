import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '..';
import logger from '../utils/logger';

// Create a new review
export const createReview = async (req: Request, res: Response) => {
  try {
    const { bookingId, rating, comment } = req.body;
    const userId = req.user?.id;

    // Check if the booking exists and belongs to the user
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { service: true }
    });

    if (!booking) {
      return res.status(StatusCodes.NOT_FOUND).json({
        success: false,
        message: 'Booking not found',
      });
    }

    if (booking.userId !== userId) {
      return res.status(StatusCodes.FORBIDDEN).json({
        success: false,
        message: 'Not authorized to review this booking',
      });
    }

    // Check if a review already exists for this booking
    const existingReview = await prisma.review.findFirst({
      where: { bookingId }
    });

    if (existingReview) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: 'A review already exists for this booking',
      });
    }

    // Create the review
    const review = await prisma.review.create({
      data: {
        rating,
        comment,
        userId,
        providerId: booking.providerId,
        serviceId: booking.serviceId,
        bookingId,
      },
    });

    // Update provider's average rating
    await updateProviderRating(booking.providerId);

    res.status(StatusCodes.CREATED).json({
      success: true,
      data: review,
    });
  } catch (error) {
    logger.error('Error creating review:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Error creating review',
    });
  }
};

// Helper function to update provider's average rating
const updateProviderRating = async (providerId: string) => {
  const reviews = await prisma.review.findMany({
    where: { providerId },
    select: { rating: true },
  });

  if (reviews.length > 0) {
    const averageRating = reviews.reduce((sum, { rating }) => sum + rating, 0) / reviews.length;
    
    await prisma.user.update({
      where: { id: providerId },
      data: { rating: parseFloat(averageRating.toFixed(1)) },
    });
  }
};

// Get reviews for a provider
export const getProviderReviews = async (req: Request, res: Response) => {
  try {
    const { providerId } = req.params;
    const { limit = 10, page = 1 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const [reviews, total] = await Promise.all([
      prisma.review.findMany({
        where: { providerId },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              avatar: true,
            },
          },
          service: {
            select: {
              id: true,
              title: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: Number(limit),
        skip,
      }),
      prisma.review.count({ where: { providerId } }),
    ]);

    res.status(StatusCodes.OK).json({
      success: true,
      data: reviews,
      pagination: {
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    logger.error('Error fetching provider reviews:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Error fetching reviews',
    });
  }
};

// Get a single review
export const getReview = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const review = await prisma.review.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            avatar: true,
          },
        },
        service: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });

    if (!review) {
      return res.status(StatusCodes.NOT_FOUND).json({
        success: false,
        message: 'Review not found',
      });
    }

    res.status(StatusCodes.OK).json({
      success: true,
      data: review,
    });
  } catch (error) {
    logger.error('Error fetching review:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Error fetching review',
    });
  }
};

// Update a review
export const updateReview = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { rating, comment } = req.body;
    const userId = req.user?.id;

    // Check if the review exists and belongs to the user
    const review = await prisma.review.findUnique({
      where: { id },
    });

    if (!review) {
      return res.status(StatusCodes.NOT_FOUND).json({
        success: false,
        message: 'Review not found',
      });
    }

    if (review.userId !== userId) {
      return res.status(StatusCodes.FORBIDDEN).json({
        success: false,
        message: 'Not authorized to update this review',
      });
    }

    // Update the review
    const updatedReview = await prisma.review.update({
      where: { id },
      data: {
        rating,
        comment,
      },
    });

    // Update provider's average rating
    await updateProviderRating(review.providerId);

    res.status(StatusCodes.OK).json({
      success: true,
      data: updatedReview,
    });
  } catch (error) {
    logger.error('Error updating review:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Error updating review',
    });
  }
};

// Delete a review
export const deleteReview = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id;
    const isAdmin = req.user?.role === 'ADMIN';

    // Check if the review exists
    const review = await prisma.review.findUnique({
      where: { id },
    });

    if (!review) {
      return res.status(StatusCodes.NOT_FOUND).json({
        success: false,
        message: 'Review not found',
      });
    }

    // Check if the user is authorized to delete the review
    if (review.userId !== userId && !isAdmin) {
      return res.status(StatusCodes.FORBIDDEN).json({
        success: false,
        message: 'Not authorized to delete this review',
      });
    }

    const providerId = review.providerId;
    
    // Delete the review
    await prisma.review.delete({
      where: { id },
    });

    // Update provider's average rating
    await updateProviderRating(providerId);

    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Review deleted successfully',
    });
  } catch (error) {
    logger.error('Error deleting review:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Error deleting review',
    });
  }
};
