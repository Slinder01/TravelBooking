import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import Stripe from 'stripe';
import { Payment, PaymentPurpose } from '../payments/schemas/payment.schema';
import { Refund } from '../payments/schemas/refund.schema';

const cancellationReason = 'Airline cancellation';
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND', 'CLP']);
const toMinor = (amt: number, cur: string) =>
  ZERO_DECIMAL.has(cur.toUpperCase()) ? Math.round(amt) : Math.round(amt * 100);

@Injectable()
export class FlightSettlementService {
  private readonly logger = new Logger(FlightSettlementService.name);
  private readonly stripe = process.env.STRIPE_SECRET_KEY
    ? new Stripe(process.env.STRIPE_SECRET_KEY)
    : undefined;

  constructor(
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    @InjectModel(Refund.name) private readonly refunds: Model<Refund>,
  ) {}

  async processingPayment(bookingId: Types.ObjectId) {
    const payment = await this.payments.findOne({ bookingType: 'flight', bookingId, status: 'processing' });
    if (!payment) throw new ConflictException('No verified payment is being processed');
    return { amount: payment.amount, currency: payment.currency };
  }

  async retireIntent(
    bookingId: Types.ObjectId,
    currentTotal?: number,
    purpose?: PaymentPurpose,
  ) {
    const payment = await this.payments.findOne({
      bookingType: 'flight',
      bookingId,
      status: 'pending',
      ...(currentTotal !== undefined && { amount: { $ne: currentTotal } }),
      ...(purpose ? { purpose } : {}),
    });
    if (!payment) return;
    if (payment.stripePaymentIntentId) {
      if (!this.stripe) return;
      try {
        await this.stripe.paymentIntents.cancel(payment.stripePaymentIntentId);
      } catch {
        // A success event racing cancellation must still reach payment reconciliation.
        this.logger.warn('Unable to retire payment intent for booking ' + bookingId);
        return;
      }
    }
    await this.payments.updateOne({ _id: payment._id, status: 'pending' }, {
      status: 'failed',
      failureReason:
        purpose === 'flight_change'
          ? 'Flight change cancelled or expired'
          : currentTotal === undefined
            ? 'Reservation closed'
            : 'Fare changed',
    });
  }

  cancellationRefunds(bookingId: string) {
    return this.refunds.find({
      bookingType: 'flight', bookingId: new Types.ObjectId(bookingId),
      'policyApplied.idempotencyScope': 'flight-cancel-' + bookingId,
    }).sort({ createdAt: 1, _id: 1 });
  }

  async reconcileAirlineRefunds() {
    if (!this.stripe) return;
    const pending = await this.refunds.find({
      bookingType: 'flight', status: 'pending', 'policyApplied.reason': cancellationReason,
    }).sort({ updatedAt: 1 }).limit(25).lean();
    for (const refund of pending) {
      await this.refundCancelledFlight({ _id: refund.bookingId, userId: refund.userId });
    }
  }

  async refundCancelledFlight(booking: { _id: Types.ObjectId; userId: Types.ObjectId }) {
    const succeededPayments = await this.payments
      .find({
        bookingType: 'flight',
        bookingId: booking._id,
        status: 'succeeded',
      })
      .sort({ createdAt: 1, _id: 1 });
    if (!succeededPayments.length) return 'unavailable';

    const paymentIds = succeededPayments.map((p) => p._id);
    const priorRefunds = await this.refunds.find({
      paymentId: { $in: paymentIds },
      status: { $ne: 'failed' },
    });

    const priorRefundCentsByPaymentId = new Map<string, number>();
    for (const r of priorRefunds) {
      if (r.status === 'failed') continue;
      // Exclude the deterministic airline-cancellation refund doc itself on replay
      if (String(r._id) === String(r.paymentId)) continue;
      const key = String(r.paymentId);
      const prev = priorRefundCentsByPaymentId.get(key) ?? 0;
      priorRefundCentsByPaymentId.set(key, prev + Math.round(Number(r.amount || 0) * 100));
    }

    const statuses: string[] = [];

    for (const payment of succeededPayments) {
      const payCents = Math.round(Number(payment.amount || 0) * 100);
      const alreadyRefundedCents = priorRefundCentsByPaymentId.get(String(payment._id)) ?? 0;
      const remainingCents = Math.max(0, payCents - alreadyRefundedCents);

      if (remainingCents <= 0) {
        statuses.push('succeeded');
        continue;
      }

      const remainingAmount = Math.round(remainingCents) / 100;
      // One deterministic document and one provider request per payment, including retries.
      const refund = await this.refunds.findOneAndUpdate(
        { _id: payment._id },
        {
          $setOnInsert: {
            bookingType: 'flight',
            bookingId: booking._id,
            paymentId: payment._id,
            userId: booking.userId,
            currency: payment.currency,
            amount: remainingAmount,
            refundPercent: 100,
            status: 'pending',
            policyApplied: { reason: cancellationReason },
          },
        },
        { upsert: true, returnDocument: 'after' },
      );

      if (refund.status === 'pending' && payment.stripePaymentIntentId && this.stripe) {
        try {
          const refundParams: Stripe.RefundCreateParams =
            alreadyRefundedCents > 0
              ? {
                  payment_intent: payment.stripePaymentIntentId,
                  amount: toMinor(refund.amount, refund.currency),
                }
              : { payment_intent: payment.stripePaymentIntentId };
          const result = refund.stripeRefundId
            ? await this.stripe.refunds.retrieve(refund.stripeRefundId)
            : await this.stripe.refunds.create(refundParams, {
                idempotencyKey: 'flight-cancellation-' + payment._id,
              });
          refund.stripeRefundId = result.id;
          refund.status =
            result.status === 'succeeded'
              ? 'succeeded'
              : ['failed', 'canceled'].includes(result.status ?? '')
                ? 'failed'
                : 'pending';
          await refund.save();
        } catch {
          this.logger.error('Airline refund still pending for payment ' + payment._id);
        }
      }
      statuses.push(refund.status);
    }

    if (statuses.includes('failed')) return 'failed';
    if (statuses.includes('pending')) return 'pending';
    return 'succeeded';
  }
}
