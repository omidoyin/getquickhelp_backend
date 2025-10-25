import { BookingStatus, Prisma, PrismaClient } from '@prisma/client';
import { sendEmail } from './email.service';

const prisma = new PrismaClient();

interface CreateBookingData {
  userId: string;
  providerId: string;
  serviceId?: string;
  scheduledDate: Date;
  endDate?: Date;
  address: string;
  locationLat: number;
  locationLng: number;
  notes?: string;
  price: number;
}

export const bookingService = {
  // Create a new booking
  async createBooking(data: CreateBookingData) {
    const booking = await prisma.$transaction(async (tx) => {
      // Create the booking
      const newBooking = await tx.booking.create({
        data: {
          userId: data.userId,
          providerId: data.providerId,
          serviceId: data.serviceId,
          scheduledDate: data.scheduledDate,
          endDate: data.endDate,
          address: data.address,
          locationLat: data.locationLat,
          locationLng: data.locationLng,
          notes: data.notes,
          price: data.price,
          status: 'PENDING',
        },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
          provider: {
            include: {
              user: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  email: true,
                },
              },
            },
          },
          service: true,
        },
      });

      // Create a chat for this booking
      await tx.chat.create({
        data: {
          bookingId: newBooking.id,
        },
      });

      return newBooking;
    });

    // Send notification to provider
    await this.notifyProvider(booking);

    return booking;
  },

  // Update booking status
  async updateBookingStatus(
    bookingId: string,
    status: BookingStatus,
    userId: string,
    cancellationReason?: string
  ) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            email: true,
          },
        },
        provider: {
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                email: true,
              },
            },
          },
        },
      },
    });

    if (!booking) {
      throw new Error('Booking not found');
    }

    // Verify the user has permission to update this booking
    if (
      booking.userId !== userId &&
      booking.providerId !== userId
    ) {
      throw new Error('Not authorized to update this booking');
    }

    const updatedBooking = await prisma.booking.update({
      where: { id: bookingId },
      data: {
        status,
        cancelledBy:
          status === 'CANCELLED' && booking.userId === userId
            ? 'USER'
            : status === 'CANCELLED' && booking.providerId === userId
            ? 'PROVIDER'
            : undefined,
        cancellationReason:
          status === 'CANCELLED' ? cancellationReason : undefined,
        completedAt: status === 'COMPLETED' ? new Date() : undefined,
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            email: true,
          },
        },
        provider: {
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                email: true,
              },
            },
          },
        },
        service: true,
      },
    });

    // Send notifications
    await this.notifyStatusUpdate(updatedBooking);

    return updatedBooking;
  },

  // Get booking by ID
  async getBookingById(bookingId: string, userId: string) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            avatar: true,
          },
        },
        provider: {
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                avatar: true,
              },
            },
          },
        },
        service: true,
        chat: {
          include: {
            messages: {
              orderBy: { createdAt: 'asc' },
              take: 20,
            },
          },
        },
      },
    });

    if (!booking) {
      throw new Error('Booking not found');
    }

    // Verify the user has permission to view this booking
    if (
      booking.userId !== userId &&
      booking.providerId !== userId
    ) {
      throw new Error('Not authorized to view this booking');
    }

    return booking;
  },

  // Get user's bookings
  async getUserBookings(userId: string) {
    return prisma.booking.findMany({
      where: {
        OR: [
          { userId },
          { providerId: userId },
        ],
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            avatar: true,
          },
        },
        provider: {
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                avatar: true,
              },
            },
          },
        },
        service: true,
      },
      orderBy: {
        scheduledDate: 'desc',
      },
    });
  },

  // Helper: Notify provider about new booking
  private async notifyProvider(booking: any) {
    const providerEmail = booking.provider.user.email;
    const userName = `${booking.user.firstName} ${booking.user.lastName}`;
    const serviceName = booking.service?.title || 'service';
    
    await sendEmail({
      to: providerEmail,
      subject: 'New Booking Request',
      html: `
        <h2>New Booking Request</h2>
        <p>You have received a new booking request from ${userName} for ${serviceName}.</p>
        <p>Scheduled for: ${new Date(booking.scheduledDate).toLocaleString()}</p>
        <p>Location: ${booking.address}</p>
        <p>Notes: ${booking.notes || 'None'}</p>
        <p>Please log in to your account to accept or reject this request.</p>
      `,
    });
  },

  // Helper: Notify about booking status update
  private async notifyStatusUpdate(booking: any) {
    const isProvider = booking.provider.user.id === booking.updatedBy;
    const recipientEmail = isProvider ? booking.user.email : booking.provider.user.email;
    const recipientName = isProvider ? `${booking.user.firstName} ${booking.user.lastName}` : `${booking.provider.user.firstName} ${booking.provider.user.lastName}`;
    const serviceName = booking.service?.title || 'service';
    
    let subject = '';
    let message = '';

    switch (booking.status) {
      case 'ACCEPTED':
        subject = 'Booking Confirmed';
        message = `Your booking for ${serviceName} has been confirmed.`;
        break;
      case 'REJECTED':
        subject = 'Booking Rejected';
        message = `Your booking for ${serviceName} has been rejected.`;
        break;
      case 'CANCELLED':
        subject = 'Booking Cancelled';
        const cancelledBy = booking.cancelledBy === 'USER' ? 'You have' : 'The provider has';
        message = `${cancelledBy} cancelled the booking for ${serviceName}.`;
        if (booking.cancellationReason) {
          message += ` Reason: ${booking.cancellationReason}`;
        }
        break;
      case 'COMPLETED':
        subject = 'Booking Completed';
        message = `Your booking for ${serviceName} has been marked as completed.`;
        break;
      default:
        return;
    }

    await sendEmail({
      to: recipientEmail,
      subject,
      html: `
        <h2>${subject}</h2>
        <p>Hello ${recipientName},</p>
        <p>${message}</p>
        <p>Booking ID: ${booking.id}</p>
        <p>Scheduled for: ${new Date(booking.scheduledDate).toLocaleString()}</p>
        <p>Location: ${booking.address}</p>
      `,
    });
  },
};
