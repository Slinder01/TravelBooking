import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import Stripe from 'stripe';
import { Payment } from './schemas/payment.schema';
import { Refund } from './schemas/refund.schema';
import { PaymentsService } from './payments.service';
import type { AuthUser } from '../common/auth-user';
import { BOOKING_STATUS } from '../common/booking-status';
import { UserRole } from '../users/users-role.enum';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service';
import { BookingService } from '../bookings/booking.service';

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
  private stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_dummy');
  constructor(
    @InjectModel(Refund.name) private refundModel: Model<Refund>,
    @InjectModel(Payment.name) private paymentModel: Model<Payment>,
    private payments: PaymentsService,
    private readonly flightBookingsService: FlightBookingsService,
    @Optional() private readonly bookingService?: BookingService,
  ) {}

  /** Teammates call this from POST /flight-bookings/:id/cancel and POST /hotel-bookings/:id/cancel */
  async processCancellation(type: 'flight' | 'hotel', bookingId: string, user: AuthUser) {
    if (type === 'flight') {
      const b = await this.payments.loadOwnedBooking(type, bookingId, user);
      const payment = await this.paymentModel.findOne({
        bookingType: 'flight',
        bookingId: b._id,
        status: 'succeeded',
      });
      const cancelResult = await this.flightBookingsService.cancelBooking(
        bookingId,
        { reason: 'Customer requested refund via payment service' },
        { id: user.id, email: user.email, role: user.role as any },
      );

      // Unpaid HELD/PENDING_PAYMENT cancellations have no Payment record; do not create an invalid Refund
      if (!payment) {
        return {
          cancelled: true,
          refund: null,
          refundAmount: 0,
          booking: cancelResult.booking,
        };
      }

      const amount = cancelResult.refundAmount;
      const currency = String(payment.currency || 'USD').toUpperCase();
      const refundPercent =
        amount <= 0
          ? 0
          : payment.amount > 0
            ? Math.min(100, Math.round((amount / payment.amount) * 100))
            : cancelResult.policyApplied.refundPercentage;

      const refund = await this.refundModel.create({
        paymentId: payment._id,
        bookingId: b._id,
        bookingType: type,
        userId: b.userId,
        amount,
        currency,
        refundPercent,
        status: amount > 0 ? 'pending' : 'not_applicable',
        policyApplied: cancelResult.policyApplied,
      });

      if (amount > 0 && payment.stripePaymentIntentId) {
        try {
          const zero = ['JPY', 'KRW', 'VND', 'CLP'].includes(currency);
          const r = await this.stripe.refunds.create({
            payment_intent: payment.stripePaymentIntentId,
            amount: zero ? Math.round(amount) : Math.round(amount * 100),
          });
          refund.stripeRefundId = r.id;
          refund.status = r.status === 'failed' ? 'failed' : 'succeeded';
        } catch {
          refund.status = 'failed';
        }
        await refund.save();
      }
      return refund;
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
      status: 'succeeded',
    });

    // Unpaid reservation: release inventory only, nothing to refund (mirrors the flight branch).
    if (!payment) {
      const booking = await this.cancelHotelBooking(b, bookingId, user);
      return { cancelled: true, refund: null, refundAmount: 0, booking };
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

    // Cancel first: if the cancellation fails (e.g. concurrent cancel), no money is refunded.
    await this.cancelHotelBooking(b, bookingId, user);

    const refund = await this.refundModel.create({
      paymentId: payment._id, bookingId: b._id, bookingType: type, userId: b.userId,
      amount, currency, refundPercent: percent,
      status: amount > 0 ? 'pending' : 'not_applicable',
      policyApplied: policy ? { tiers: policy } : { reason: 'No cancellation policy recorded; non-refundable' },
    });

    if (amount > 0) {
      try {
        const zero = ['JPY', 'KRW', 'VND', 'CLP'].includes(currency);
        const r = await this.stripe.refunds.create({
          payment_intent: payment.stripePaymentIntentId,
          amount: zero ? Math.round(amount) : Math.round(amount * 100),
        });
        refund.stripeRefundId = r.id;
        refund.status = r.status === 'failed' ? 'failed' : 'succeeded';
      } catch {
        refund.status = 'failed';
      }
      await refund.save();
    }
    return refund;
  }

  /** Delegates to BookingService so RoomAvailability nights are restored; falls back to a status update. */
  private async cancelHotelBooking(b: any, bookingId: string, user: AuthUser) {
    if (this.bookingService) return this.bookingService.cancelBooking(bookingId, user.id);
    const res = await this.payments.bookingModel('hotel').findOneAndUpdate(
      { _id: b._id, status: b.status },
      { status: 'cancelled' },
      { new: true },
    );
    if (!res) throw new BadRequestException('Booking was modified concurrently, please retry');
    return res;
  }

  async get(id: string, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Refund not found');
    const r = await this.refundModel.findById(id);
    if (!r) throw new NotFoundException('Refund not found');
    if (String(r.userId) !== user.id && user.role !== UserRole.ADMINISTRATOR) throw new ForbiddenException();
    return r;
  }
}
