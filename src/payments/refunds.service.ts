import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model, Types } from 'mongoose';
import { Payment } from './schemas/payment.schema';
import { Refund } from './schemas/refund.schema';
import { PaymentsService } from './payments.service';
import type { AuthUser } from '../common/auth-user';
import { BOOKING_STATUS } from '../common/booking-status';
import { UserRole } from '../users/users-role.enum';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service';
import { BookingService } from '../bookings/booking.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';

export interface PolicyTier { hoursBefore: number; refundPercent: number }

export function calculateRefundPercent(policy: PolicyTier[] | undefined, eventDate: Date, now = new Date()): number {
  if (!policy?.length) return 0;
  const hoursLeft = (eventDate.getTime() - now.getTime()) / 36e5;
  // tiers: cancel at least X hours before the event => Y% refund. Pick the strictest tier satisfied.
  const tier = [...policy].sort((a, b) => b.hoursBefore - a.hoursBefore).find(t => hoursLeft >= t.hoursBefore);
  return tier ? tier.refundPercent : 0;
}

@Injectable()
export class RefundsService {
  constructor(
    @InjectModel(Refund.name) private refundModel: Model<Refund>,
    @InjectModel(Payment.name) private paymentModel: Model<Payment>,
    private payments: PaymentsService,
    private readonly flightBookingsService: FlightBookingsService,
    @Optional() private readonly bookingService?: BookingService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  /** Teammates call this from POST /flight-bookings/:id/cancel and POST /hotel-bookings/:id/cancel */
  async processCancellation(type: 'flight' | 'hotel', bookingId: string, user: AuthUser) {
    if (type === 'flight') {
      const b = await this.payments.loadOwnedBooking(type, bookingId, user);
      const succeededPayments = await this.paymentModel
        .find({
          bookingType: 'flight',
          bookingId: b._id,
          status: 'succeeded',
        })
        .sort({ createdAt: 1, _id: 1 });
      if (!succeededPayments.length && b.status === BOOKING_STATUS.CONFIRMED) {
        throw new ConflictException('Payment is still being verified. Please try again shortly.');
      }
      const cancelResult = await this.flightBookingsService.cancelBooking(
        bookingId,
        { reason: 'Customer requested refund via payment service' },
        { id: user.id, email: user.email, role: user.role as any },
        b.status,
      );

      // Unpaid HELD/PENDING_PAYMENT cancellations have no Payment record; do not create an invalid Refund
      if (!succeededPayments.length) {
        return {
          cancelled: true,
          refund: null,
          refundAmount: 0,
          booking: cancelResult.booking,
        };
      }

      const primaryPayment = succeededPayments[0];
      const amount = cancelResult.refundAmount;
      const currency = String(primaryPayment.currency || 'EGP').toUpperCase();
      const totalBookingPrice = Number(
        (cancelResult.booking as { priceBreakdown?: { totalPrice?: number } })?.priceBreakdown
          ?.totalPrice ?? 0,
      );
      const totalPaid = succeededPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const denom = totalBookingPrice > 0 ? totalBookingPrice : totalPaid;
      const refundPercent =
        amount <= 0
          ? 0
          : denom > 0
            ? Math.min(100, Math.round((amount / denom) * 100))
            : cancelResult.policyApplied.refundPercentage;

      if (amount <= 0) {
        const refund = await this.refundModel.create({
          paymentId: primaryPayment._id,
          bookingId: b._id,
          bookingType: type,
          userId: b.userId,
          amount: 0,
          currency,
          refundPercent: 0,
          status: 'not_applicable',
          policyApplied: cancelResult.policyApplied,
        });
        return refund;
      }

      const refunds = await this.payments.issueMultiPaymentRefund({
        bookingType: 'flight',
        bookingId: String(b._id),
        userId: String(b.userId),
        amount,
        currency,
        refundPercent,
        policyApplied: cancelResult.policyApplied as Record<string, unknown>,
        idempotencyScope: `flight-cancel-${String(b._id)}`,
      });

      if (!refunds.length) {
        return this.refundModel.create({
          paymentId: primaryPayment._id,
          bookingId: b._id,
          bookingType: type,
          userId: b.userId,
          amount: 0,
          currency,
          refundPercent: 0,
          status: 'not_applicable',
          policyApplied: cancelResult.policyApplied,
        });
      }

      const aggregateStatus = refunds.some((r) => r.status === 'failed')
        ? 'failed'
        : refunds.some((r) => r.status === 'pending')
          ? 'pending'
          : 'succeeded';
      await this.notifyRefund(b.userId, type, String(b._id), amount, currency, aggregateStatus);
      return refunds[0];
    }

    // ---------- hotel ----------
    const b = await this.payments.loadOwnedBooking(type, bookingId, user);
    const status = String(b.status ?? '').toUpperCase();
    if (status === BOOKING_STATUS.CANCELLED || status === BOOKING_STATUS.EXPIRED) {
      throw new BadRequestException(`Cannot cancel a ${b.status} booking`);
    }
    const eventDate = b.checkInDate ? new Date(b.checkInDate) : new Date(b.eventDate);
    if (!Number.isNaN(eventDate.getTime()) && eventDate <= new Date()) {
      throw new BadRequestException('Event already started or passed');
    }

    const payment = await this.paymentModel.findOne({
      bookingType: 'hotel',
      bookingId: b._id,
      ...(b.paymentId && { _id: b.paymentId }),
      status: 'succeeded',
    });

    if (!payment) {
      throw new ConflictException('Payment is still being verified. Please try again shortly.');
    }

    // Policy at booking time; fall back to the snapshot stored when the user accepted it (PAY-02).
    let policy: PolicyTier[] | undefined = Array.isArray(b.cancellationPolicy) ? b.cancellationPolicy : undefined;
    if (!policy) {
      const acceptance = await this.payments.findPolicyAcceptance('hotel', b._id, user.id);
      const snap = acceptance?.policySnapshot?.cancellationPolicy;
      if (Array.isArray(snap)) policy = snap;
    }

    const percent = calculateRefundPercent(policy, eventDate);
    const amount = Math.round(payment.amount * percent) / 100;
    const currency = String(payment.currency || 'USD').toUpperCase();

    if (!this.bookingService) throw new ConflictException('Reservation service unavailable');
    let refund!: HydratedDocument<Refund>;
    await this.bookingService.cancelBooking(bookingId, user.id, async session => {
      [refund] = await this.refundModel.create([{
        paymentId: payment._id, bookingId: b._id, bookingType: type, userId: b.userId,
        amount, currency, refundPercent: percent,
        status: amount > 0 ? 'pending' : 'not_applicable',
        policyApplied: policy ? { tiers: policy } : { reason: 'No cancellation policy recorded; non-refundable' },
      }], { session });
    });

    await this.payments.settleTravelerRefund(refund, payment);
    await this.notifyRefund(b.userId, type, String(b._id), amount, currency, refund.status);
    return refund;
  }

  private async notifyRefund(
    userId: unknown,
    type: 'flight' | 'hotel',
    bookingId: string,
    amount: number,
    currency: string,
    status: string,
  ): Promise<void> {
    if (!this.notificationsService || !userId || amount <= 0) {
      return;
    }
    const label = type === 'flight' ? 'Flight' : 'Hotel';
    await this.notificationsService.createNotification({
      userId: String(userId),
      type: NotificationType.CANCELLATION_REFUND,
      title: `${label} booking cancelled & refund ${status}`,
      message: `Your refund of ${amount} ${currency} is currently ${status}.`,
      entityType: type === 'flight' ? 'flight_booking' : 'hotel_booking',
      entityId: bookingId,
      linkUrl: type === 'flight' ? `/bookings/flights/${bookingId}` : `/hotel-bookings/${bookingId}`,
    });
  }

  async get(id: string, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Refund not found');
    const r = await this.refundModel.findById(id);
    if (!r) throw new NotFoundException('Refund not found');
    if (String(r.userId) !== user.id && user.role !== UserRole.ADMINISTRATOR) throw new ForbiddenException();
    return r;
  }
}
