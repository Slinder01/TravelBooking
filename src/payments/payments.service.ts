import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model, Types, type Connection } from 'mongoose';
import Stripe from 'stripe';
import { randomUUID } from 'crypto';
import { Payment } from './schemas/payment.schema';
import { Refund, RefundDocument } from './schemas/refund.schema';
import { PolicyAcceptance } from './schemas/policy-acceptance.schema';
import { CreatePaymentDto } from './dto/create-payment.dto';
import type { AuthUser } from '../common/auth-user';
import { BOOKING_STATUS } from '../common/booking-status';
import { UserRole } from '../users/users-role.enum';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';

const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND', 'CLP']);
const toMinor = (amt: number, cur: string) =>
  ZERO_DECIMAL.has(cur.toUpperCase()) ? Math.round(amt) : Math.round(amt * 100);

@Injectable()
export class PaymentsService {
  private stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_dummy');

  constructor(
    @InjectModel(Payment.name) private paymentModel: Model<Payment>,
    @InjectModel(Refund.name) private refundModel: Model<Refund>,
    @InjectModel(PolicyAcceptance.name) private acceptModel: Model<PolicyAcceptance>,
    @InjectConnection() private conn: Connection,
    private readonly flightBookingsService: FlightBookingsService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  private assertNotGuest(user: AuthUser) {
    if (user.role === UserRole.GUEST) {
      throw new ForbiddenException('A registered account is required for payments');
    }
  }

  bookingModel(type: 'flight' | 'hotel'): Model<any> {
    if (type === 'flight') {
      return (this.conn.models?.FlightBooking || this.conn.model('FlightBooking')) as unknown as Model<any>;
    }
    return (this.conn.models?.Booking || this.conn.models?.HotelBooking || this.conn.model('Booking')) as unknown as Model<any>;
  }

  async loadOwnedBooking(type: 'flight' | 'hotel', id: string, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Booking not found');
    const booking = await this.bookingModel(type).findById(id);
    if (!booking) throw new NotFoundException('Booking not found');
    if (String(booking.userId) !== user.id) throw new ForbiddenException('Not your booking');
    return booking;
  }

  // ---------- PAY-02: policies ----------
  async getPolicies(type: 'flight' | 'hotel', id: string, user: AuthUser) {
    const b = await this.loadOwnedBooking(type, id, user);
    if (type === 'flight') {
      return {
        policySnapshot: b.policySnapshot,
        freeCancellationHours: b.policySnapshot?.freeCancellationHours,
        refundPercentage: b.policySnapshot?.refundPercentage,
      };
    }
    return { cancellationPolicy: b.cancellationPolicy, policySummary: b.policySummary };
  }

  async acceptPolicies(type: 'flight' | 'hotel', id: string, user: AuthUser) {
    this.assertNotGuest(user);
    const b = await this.loadOwnedBooking(type, id, user);
    const policySnapshot =
      type === 'flight'
        ? b.policySnapshot
        : { cancellationPolicy: b.cancellationPolicy, policySummary: b.policySummary };
    return this.acceptModel.findOneAndUpdate(
      { bookingType: type, bookingId: b._id, userId: new Types.ObjectId(user.id) },
      { $setOnInsert: { policySnapshot } },
      { upsert: true, new: true },
    );
  }

  /** PAY-01 / PAY-03: every payment attempt and refund for one of the user's bookings, newest first. */
  async listForBooking(type: 'flight' | 'hotel', id: string, user: AuthUser) {
    const b = await this.loadOwnedBooking(type, id, user);
    const filter = { bookingType: type, bookingId: b._id };
    const [payments, refunds, acceptance] = await Promise.all([
      this.paymentModel.find(filter).sort({ createdAt: -1 }).lean(),
      this.refundModel.find(filter).sort({ createdAt: -1 }).lean(),
      this.findPolicyAcceptance(type, b._id, user.id),
    ]);
    return {
      bookingType: type,
      bookingId: String(b._id),
      bookingStatus: b.status,
      policiesAcceptedAt: acceptance?.acceptedAt ?? b.policySnapshot?.acceptedAt ?? null,
      payments,
      refunds,
    };
  }

  findPolicyAcceptance(type: 'flight' | 'hotel', bookingId: Types.ObjectId | string, userId: string) {
    return this.acceptModel.findOne({
      bookingType: type,
      bookingId: new Types.ObjectId(String(bookingId)),
      userId: new Types.ObjectId(userId),
    }).lean<any>();
  }

  // ---------- PAY-01: create payment ----------
  async create(dto: CreatePaymentDto, user: AuthUser) {
    this.assertNotGuest(user);
    const b = await this.loadOwnedBooking(dto.bookingType, dto.bookingId, user);
    if (b.status !== BOOKING_STATUS.PENDING_PAYMENT && b.status !== 'pending') {
      throw new BadRequestException(`Booking is ${b.status}, cannot pay`);
    }
    if (b.holdExpiresAt && b.holdExpiresAt < new Date()) throw new BadRequestException('Inventory hold expired');

    const accepted = await this.acceptModel.exists({
      bookingType: dto.bookingType, bookingId: b._id, userId: new Types.ObjectId(user.id),
    });
    if (!accepted && !b.policySnapshot?.acceptedAt) {
      throw new BadRequestException('You must accept the policies before paying');
    }

    const rawAmount = Number(b.priceBreakdown?.totalPrice ?? b.totalPrice ?? b.amount ?? 0);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      throw new BadRequestException('Booking has no valid payable amount');
    }
    const rawCurrency = b.priceBreakdown?.currency ?? b.currency ?? 'USD';
    const currency = String(rawCurrency).toUpperCase();

    const existing = await this.paymentModel.findOne({
      bookingType: dto.bookingType,
      bookingId: b._id,
      status: { $in: ['pending', 'processing'] },
    });
    if (existing) {
      if (existing.status === 'processing') {
        throw new ConflictException('Payment is currently being processed');
      }
      const pi = await this.stripe.paymentIntents.retrieve(existing.stripePaymentIntentId);
      if (pi.status === 'succeeded') {
        await this.onSucceeded(pi.id, pi);
        throw new ConflictException('Booking has already been paid');
      }
      const isStale =
        pi.status === 'canceled' ||
        existing.amount !== rawAmount ||
        existing.currency !== currency;
      if (!isStale) {
        return { payment: existing, clientSecret: pi.client_secret };
      }
      if (pi.status !== 'canceled') await this.stripe.paymentIntents.cancel(pi.id);
      await this.paymentModel.updateOne(
        { _id: existing._id, status: 'pending' },
        {
          status: 'failed',
          failureReason:
            pi.status === 'canceled'
              ? 'Payment intent canceled'
              : 'Superseded by updated booking total',
        },
      );
    }

    const intent = await this.stripe.paymentIntents.create({
      amount: toMinor(rawAmount, currency),
      currency: currency.toLowerCase(),
      automatic_payment_methods: { enabled: true },
      metadata: { bookingId: String(b._id), bookingType: dto.bookingType, userId: user.id },
    });
    try {
      const payment = await this.paymentModel.create({
        userId: b.userId, bookingType: dto.bookingType, bookingId: b._id,
        amount: rawAmount, currency, stripePaymentIntentId: intent.id,
      });
      return { payment, clientSecret: intent.client_secret };
    } catch (err: any) {
      if (err?.code === 11000) {
        try {
          await this.stripe.paymentIntents.cancel?.(intent.id);
        } catch {
          /* ignore */
        }
        throw new ConflictException('A payment is already in progress for this booking');
      }
      throw err;
    }
  }

  async retry(paymentId: string, user: AuthUser) {
    this.assertNotGuest(user);
    if (!Types.ObjectId.isValid(paymentId)) throw new NotFoundException('Payment not found');
    const p = await this.paymentModel.findById(paymentId);
    if (!p) throw new NotFoundException('Payment not found');
    if (String(p.userId) !== user.id) throw new ForbiddenException();
    const isFlightChangePayment = p.bookingType === 'flight' && p.purpose === 'flight_change';
    if (isFlightChangePayment) {
      if (p.status !== 'failed' && p.status !== 'pending') {
        throw new BadRequestException('Only pending or failed flight change payments can be retried');
      }
    } else if (p.status !== 'failed') {
      throw new BadRequestException('Only failed payments can be retried');
    }

    if (p.bookingType === 'flight' && typeof this.flightBookingsService.releaseExpiredHolds === 'function') {
      await this.flightBookingsService.releaseExpiredHolds();
    }

    const b = await this.loadOwnedBooking(p.bookingType, String(p.bookingId), user);
    if (p.bookingType === 'flight' && p.purpose === 'flight_change') {
      if (
        String(b.status) !== BOOKING_STATUS.CONFIRMED ||
        !b.pendingChange?.holdExpiresAt ||
        new Date(b.pendingChange.holdExpiresAt).getTime() <= Date.now()
      ) {
        throw new BadRequestException('Flight change hold expired or is no longer active');
      }
      const changeAmount = Number(b.pendingChange.fareDifference ?? p.amount ?? 0);
      const changeCurrency = String(b.pendingChange.currency ?? p.currency ?? 'EGP').toUpperCase();
      const result = await this.createFlightChangePayment(
        String(p.bookingId),
        changeAmount,
        changeCurrency,
        user,
      );
      await this.bookingModel('flight').updateOne(
        {
          _id: b._id,
          status: BOOKING_STATUS.CONFIRMED,
          'pendingChange.holdExpiresAt': { $gt: new Date() },
        },
        { $set: { 'pendingChange.paymentId': result.payment._id } },
      );
      return result;
    }

    const retryableStatuses: string[] = [
      BOOKING_STATUS.PENDING_PAYMENT,
      BOOKING_STATUS.PAYMENT_FAILED,
      'pending',
    ];
    if (!retryableStatuses.includes(String(b.status))) {
      throw new BadRequestException(`Booking is ${b.status}, cannot retry payment`);
    }
    if (b.holdExpiresAt && b.holdExpiresAt < new Date()) throw new BadRequestException('Hold expired, create a new booking');

    // Re-open hotel bookings if previously marked PAYMENT_FAILED
    if (b.status === BOOKING_STATUS.PAYMENT_FAILED) {
      await this.bookingModel(p.bookingType).updateOne(
        { _id: b._id, status: BOOKING_STATUS.PAYMENT_FAILED },
        { status: BOOKING_STATUS.PENDING_PAYMENT },
      );
    }

    // Preserve the old intent ID for delayed events. Reprice and recheck acceptance.
    return this.create({ bookingId: String(p.bookingId), bookingType: p.bookingType }, user);
  }

  // ---------- FLT-27: flight change fare-difference payment ----------
  async createFlightChangePayment(
    bookingId: string,
    amount: number,
    currency: string,
    user: AuthUser,
  ): Promise<{ payment: HydratedDocument<Payment>; clientSecret: string | null }> {
    this.assertNotGuest(user);
    const b = await this.loadOwnedBooking('flight', bookingId, user);
    if (String(b.status) !== BOOKING_STATUS.CONFIRMED) {
      throw new BadRequestException(`Booking is ${b.status}, cannot pay flight change difference`);
    }
    if (
      !b.pendingChange?.holdExpiresAt ||
      new Date(b.pendingChange.holdExpiresAt).getTime() <= Date.now()
    ) {
      throw new BadRequestException('Flight change hold expired or is not active');
    }

    const rawAmount = Math.round(Number(amount) * 100) / 100;
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      throw new BadRequestException('Flight change has no valid payable amount');
    }
    const normalizedCurrency = String(currency || 'EGP').toUpperCase();

    const existing = await this.paymentModel.findOne({
      bookingType: 'flight',
      bookingId: b._id,
      status: { $in: ['pending', 'processing'] },
    });
    if (existing) {
      if (existing.status === 'processing') {
        throw new ConflictException('Payment is currently being processed');
      }
      const pi = await this.stripe.paymentIntents.retrieve(existing.stripePaymentIntentId);
      if (pi.status === 'succeeded') {
        await this.onSucceeded(pi.id, pi);
        throw new ConflictException('Flight change has already been paid');
      }
      const isStale =
        pi.status === 'canceled' ||
        existing.purpose !== 'flight_change' ||
        existing.amount !== rawAmount ||
        existing.currency !== normalizedCurrency;
      if (!isStale) {
        return { payment: existing, clientSecret: pi.client_secret };
      }
      if (pi.status !== 'canceled') await this.stripe.paymentIntents.cancel(pi.id);
      await this.paymentModel.updateOne(
        { _id: existing._id, status: 'pending' },
        {
          status: 'failed',
          failureReason:
            pi.status === 'canceled'
              ? 'Payment intent canceled'
              : 'Superseded by updated flight change total',
        },
      );
    }

    const intent = await this.stripe.paymentIntents.create({
      amount: toMinor(rawAmount, normalizedCurrency),
      currency: normalizedCurrency.toLowerCase(),
      automatic_payment_methods: { enabled: true },
      metadata: {
        bookingId: String(b._id),
        bookingType: 'flight',
        userId: user.id,
        purpose: 'flight_change',
      },
    });
    try {
      const payment = await this.paymentModel.create({
        userId: b.userId,
        bookingType: 'flight',
        bookingId: b._id,
        purpose: 'flight_change',
        amount: rawAmount,
        currency: normalizedCurrency,
        stripePaymentIntentId: intent.id,
      });
      return { payment, clientSecret: intent.client_secret };
    } catch (err: any) {
      if (err?.code === 11000) {
        try {
          await this.stripe.paymentIntents.cancel?.(intent.id);
        } catch {
          /* ignore */
        }
        throw new ConflictException('A payment is already in progress for this booking');
      }
      throw err;
    }
  }

  // ---------- FLT-27 / PAY-03: multi-payment refund allocator ----------
  async issueMultiPaymentRefund(input: {
    bookingType: 'flight' | 'hotel';
    bookingId: string;
    userId: string;
    amount: number;
    currency: string;
    refundPercent: number;
    policyApplied: Record<string, unknown>;
    idempotencyScope: string;
  }): Promise<RefundDocument[]> {
    const requestedCents = Math.round(Number(input.amount || 0) * 100);
    if (!Number.isFinite(requestedCents) || requestedCents <= 0) {
      return [];
    }

    const bookingObjectId = new Types.ObjectId(String(input.bookingId));
    const userObjectId = new Types.ObjectId(String(input.userId));
    const fallbackCurrency = String(input.currency || 'EGP').toUpperCase();

    const succeededPayments = await this.paymentModel
      .find({
        bookingType: input.bookingType,
        bookingId: bookingObjectId,
        status: 'succeeded',
      })
      .sort({ createdAt: 1, _id: 1 });

    if (!succeededPayments.length) {
      return [];
    }

    const paymentIds = succeededPayments.map((p) => p._id);
    const existingRefunds = await this.refundModel.find({
      paymentId: { $in: paymentIds },
      status: { $ne: 'failed' },
    });

    const refundedCentsByPaymentId = new Map<string, number>();
    for (const r of existingRefunds) {
      if (r.status === 'failed') continue;
      const key = String(r.paymentId);
      const prev = refundedCentsByPaymentId.get(key) ?? 0;
      refundedCentsByPaymentId.set(key, prev + Math.round(Number(r.amount || 0) * 100));
    }

    let remainingCents = requestedCents;
    const createdRefunds: RefundDocument[] = [];

    for (const payment of succeededPayments) {
      if (remainingCents <= 0) break;
      const payCents = Math.round(Number(payment.amount || 0) * 100);
      const alreadyRefundedCents = refundedCentsByPaymentId.get(String(payment._id)) ?? 0;
      const availableCents = Math.max(0, payCents - alreadyRefundedCents);
      if (availableCents <= 0) continue;

      const legCents = Math.min(remainingCents, availableCents);
      const legAmount = Math.round(legCents) / 100;
      const legCurrency = String(payment.currency || fallbackCurrency).toUpperCase();

      const refundDoc = (await this.refundModel.create({
        paymentId: payment._id,
        bookingId: bookingObjectId,
        bookingType: input.bookingType,
        userId: userObjectId,
        amount: legAmount,
        currency: legCurrency,
        refundPercent: input.refundPercent,
        status: 'pending',
        policyApplied: {
          ...input.policyApplied,
          idempotencyScope: input.idempotencyScope,
        },
      })) as RefundDocument;

      await this.settleTravelerRefund(refundDoc as any, payment);
      createdRefunds.push(refundDoc);
      remainingCents -= legCents;
    }

    if (remainingCents > 0) {
      this.logger.warn(
        `Multi-payment refund for ${input.bookingType} booking ${input.bookingId} had ${remainingCents / 100} unallocated after exhausting refundable balances`,
      );
    }

    return createdRefunds;
  }

  // ---------- inspect (verifies with Stripe if still pending) ----------
  async get(paymentId: string, user: AuthUser) {
    if (!Types.ObjectId.isValid(paymentId)) throw new NotFoundException('Payment not found');
    let p = await this.paymentModel.findById(paymentId);
    if (!p) throw new NotFoundException('Payment not found');
    if (String(p.userId) !== user.id && user.role !== UserRole.ADMINISTRATOR) throw new ForbiddenException();
    if (p.status === 'pending') {
      try {
        const pi = await this.stripe.paymentIntents.retrieve(p.stripePaymentIntentId);
        if (pi.status === 'succeeded') await this.onSucceeded(pi.id, pi);
        else if (pi.status === 'canceled') await this.onFailed(pi.id, 'Payment canceled');
        p = await this.paymentModel.findById(paymentId);
      } catch {
        /* Stripe retrieve failed, return local state */
      }
    }
    return p;
  }

  // ---------- webhook ----------
  async handleWebhook(rawBody: Buffer, signature: string) {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      throw new ServiceUnavailableException('Stripe webhook secret is not configured');
    }
    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch {
      throw new BadRequestException('Invalid webhook signature');
    }
    if (event.type === 'payment_intent.succeeded') {
      const intent = event.data.object as Stripe.PaymentIntent;
      await this.onSucceeded(intent.id, intent);
    } else if (event.type === 'payment_intent.payment_failed') {
      const pi = event.data.object as Stripe.PaymentIntent;
      await this.onFailed(pi.id, pi.last_payment_error?.message ?? 'Payment failed');
    } else if (event.type === 'payment_intent.canceled') {
      const pi = event.data.object as Stripe.PaymentIntent;
      await this.onFailed(pi.id, 'Payment canceled');
    }
    return { received: true };
  }

  private async onSucceeded(intentId: string, intent?: Pick<Stripe.PaymentIntent, 'amount_received' | 'currency'>) {
    // Atomically lock payment in 'processing'; terminal states ('succeeded', 'refunded') and active 'processing' are skipped
    const p = await this.paymentModel.findOneAndUpdate(
      { stripePaymentIntentId: intentId, status: { $in: ['pending'] } },
      { status: 'processing' },
      { new: true },
    );
    if (!p) {
      // A retired attempt may settle after its replacement has acquired the active-payment index.
      const retired = await this.paymentModel.findOneAndUpdate(
        { stripePaymentIntentId: intentId, status: 'failed' },
        { status: 'refund_pending' }, { returnDocument: 'after' },
      );
      if (retired) await this.rollbackCharge(retired);
      return;
    }
    await this.settle(p, intent);
  }

  private async settle(
    p: Payment & { _id: Types.ObjectId },
    intent?: Pick<Stripe.PaymentIntent, 'amount_received' | 'currency'>,
  ) {
    if (intent && (intent.amount_received !== toMinor(p.amount, p.currency) ||
        intent.currency.toUpperCase() !== p.currency.toUpperCase())) {
      await this.rollbackCharge(p);
      return;
    }

    const paid = { status: 'succeeded', paidAt: new Date(), $unset: { failureReason: 1 } };
    const claim = { _id: p._id, status: 'processing' } as const;
    if (p.bookingType === 'flight') {
      try {
        if (p.purpose === 'flight_change') {
          await this.flightBookingsService.finalizePendingFlightChange(
            String(p.bookingId),
            { amount: p.amount, currency: p.currency },
          );
        } else {
          await this.flightBookingsService.confirmBookingAfterPayment(
            String(p.bookingId),
            { amount: p.amount, currency: p.currency },
          );
        }
      } catch (error) {
        if (!(error instanceof BadRequestException || error instanceof ConflictException ||
              error instanceof NotFoundException)) throw error;
        await this.rollbackCharge(p);
        return;
      }
      await this.paymentModel.updateOne(claim, paid);
      return;
    }

    const reference = 'BK-' + randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase();
    const confirmedReference = await this.conn.transaction(async session => {
      const booking = this.bookingModel('hotel');
      const identity = { _id: p.bookingId, userId: p.userId, totalPrice: p.amount, currency: p.currency };
      const result = await booking.updateOne({
        ...identity, status: BOOKING_STATUS.PENDING_PAYMENT, holdExpiresAt: { $gt: new Date() },
      }, {
        $set: { status: BOOKING_STATUS.CONFIRMED, bookingReference: reference, paymentId: p._id },
        $unset: { holdExpiresAt: 1 },
      }, { session });
      if (!result.modifiedCount) {
        // Recover a confirmation interrupted between writes by an older server.
        const existing = await booking.findOne({ ...identity, status: BOOKING_STATUS.CONFIRMED })
          .session(session);
        if (!existing || (existing.paymentId && !existing.paymentId.equals(p._id))) return false;
        if (await this.paymentModel.exists({
          bookingId: p.bookingId, bookingType: 'hotel', status: 'succeeded', _id: { $ne: p._id },
        }).session(session)) return false;
        await booking.updateOne(identity, { paymentId: p._id }, { session });
      }
      const settled = await this.paymentModel.updateOne(claim, paid, { session });
      if (!settled.modifiedCount) throw new ConflictException('Payment already handled');
      // A recovered legacy stay already has its reference and may have notified the owner.
      return result.modifiedCount ? reference : null;
    });
    if (confirmedReference === false) {
      await this.rollbackCharge(p);
      return;
    }
    if (confirmedReference && this.notificationsService) {
      await this.notificationsService.createNotification({
        userId: p.userId, type: NotificationType.BOOKING_CONFIRMED,
        title: 'Hotel reservation confirmed (' + reference + ')',
        message: 'Your hotel booking (' + p.amount + ' ' + p.currency + ') has been confirmed.',
        entityType: 'hotel_booking', entityId: String(p.bookingId), linkUrl: '/hotel-bookings/' + p.bookingId,
      });
    }
  }

  private async rollbackCharge(p: Payment & { _id: Types.ObjectId }) {
    const claimed = await this.paymentModel.updateOne(
      { _id: p._id, status: { $in: ['processing', 'refund_pending'] } },
      { status: 'refund_pending', failureReason: 'Booking confirmation failed' },
    );
    if (!claimed.matchedCount && !claimed.modifiedCount) return;
    const refund = await this.refundModel.findOneAndUpdate({ _id: p._id }, { $setOnInsert: {
      _id: p._id, paymentId: p._id, bookingId: p.bookingId, bookingType: p.bookingType,
      userId: p.userId, amount: p.amount, currency: p.currency, refundPercent: 100,
      status: 'pending', policyApplied: { reason: 'Booking confirmation failed' },
    } }, { upsert: true, returnDocument: 'after' });
    await this.reconcileRollback(p, refund);
  }

  private async reconcileRollback(p: Payment & { _id: Types.ObjectId }, refund: Refund & { save(): Promise<unknown> }) {
    if (refund.status === 'pending') {
      try {
        const result = refund.stripeRefundId
          ? await this.stripe.refunds.retrieve(refund.stripeRefundId)
          : await this.stripe.refunds.create(
              { payment_intent: p.stripePaymentIntentId }, { idempotencyKey: 'booking-rollback-' + p._id },
            );
        refund.stripeRefundId = result.id;
        refund.status = result.status === 'succeeded' ? 'succeeded'
          : ['failed', 'canceled'].includes(result.status ?? '') ? 'failed' : 'pending';
        await refund.save();
      } catch {
        this.logger.warn('Refund verification pending for payment ' + p._id);
        return;
      }
    }
    await this.paymentModel.updateOne(
      { _id: p._id, status: { $in: ['processing', 'refund_pending'] } },
      { status: refund.status === 'succeeded' ? 'refunded'
          : refund.status === 'failed' ? 'refund_failed' : 'refund_pending',
        failureReason: 'Booking confirmation failed' },
    );
  }

  private readonly logger = new Logger(PaymentsService.name);
  private timer?: ReturnType<typeof setInterval>;

  onModuleInit() {
    if (!process.env.STRIPE_SECRET_KEY) return;
    this.timer = setInterval(() => {
      this.reconcilePayments().catch(err => this.logger.error('Payment reconciliation failed', err));
    }, 60000);
    this.timer.unref();
  }

  onModuleDestroy() { clearInterval(this.timer); }

  async settleTravelerRefund(refund: Refund & { _id: Types.ObjectId; save(): Promise<unknown> }, payment: Payment) {
    if (refund.status !== 'pending' || !payment.stripePaymentIntentId) return;
    const scope = (refund.policyApplied as { idempotencyScope?: string } | undefined)?.idempotencyScope;
    const idempotencyKey = scope
      ? `traveler-refund-${scope}-${String(refund.paymentId)}`
      : `traveler-refund-${String(refund._id)}`;
    try {
      const result = refund.stripeRefundId
        ? await this.stripe.refunds.retrieve(refund.stripeRefundId)
        : await this.stripe.refunds.create({
            payment_intent: payment.stripePaymentIntentId,
            amount: toMinor(refund.amount, refund.currency),
          }, { idempotencyKey });
      refund.stripeRefundId = result.id;
      refund.status = result.status === 'succeeded' ? 'succeeded'
        : ['failed', 'canceled'].includes(result.status ?? '') ? 'failed' : 'pending';
      await refund.save();
    } catch (error) {
      if (error instanceof Stripe.errors.StripeInvalidRequestError) {
        refund.status = 'failed';
        await refund.save();
      }
      this.logger.warn('Could not settle traveler refund ' + refund._id);
    }
  }

  async reconcilePayments() {
    const cutoff = new Date(Date.now() - 120_000);
    const stalled = await this.paymentModel.find({
      status: { $in: ['processing', 'refund_pending'] }, updatedAt: { $lt: cutoff },
    }).sort({ updatedAt: 1 }).limit(25);
    for (const payment of stalled) {
      try {
        const intent = await this.stripe.paymentIntents.retrieve(payment.stripePaymentIntentId);
        if (intent.status !== 'succeeded') continue;
        // Renew the claim only if no other worker has progressed since the scan.
        const claimed = await this.paymentModel.findOneAndUpdate({
          _id: payment._id, status: payment.status, updatedAt: { $lt: cutoff },
        }, { $set: { updatedAt: new Date() } }, { returnDocument: 'after' });
        if (!claimed) continue;
        if (claimed.status === 'refund_pending') await this.rollbackCharge(claimed);
        else await this.settle(claimed, intent);
      } catch {
        this.logger.warn('Could not recover payment ' + payment._id);
      }
    }

    const pending = await this.refundModel.find({
      status: 'pending', 'policyApplied.reason': { $nin: ['Booking confirmation failed', 'Airline cancellation'] },
    }).sort({ updatedAt: 1 }).limit(25);
    for (const refund of pending) {
      const payment = await this.paymentModel.findById(refund.paymentId);
      if (payment) await this.settleTravelerRefund(refund, payment);
    }
    const now = new Date();
    for (const bookingType of ['hotel', 'flight'] as const) {
      const ids = await this.paymentModel.distinct('bookingId', { bookingType, status: 'pending' });
      if (!ids.length) continue;
      const closed = await this.bookingModel(bookingType).distinct('_id', {
        _id: { $in: ids },
        $or: [
          { status: { $in: ['EXPIRED', 'CANCELLED'] } },
          { holdExpiresAt: { $lte: now } },
        ],
      });
      const closedFlightChange =
        bookingType === 'flight'
          ? await this.bookingModel('flight').distinct('_id', {
              _id: { $in: ids },
              $or: [
                { status: { $ne: BOOKING_STATUS.CONFIRMED } },
                { pendingChange: { $exists: false } },
                { pendingChange: null },
                { 'pendingChange.holdExpiresAt': { $lte: now } },
              ],
            })
          : [];

      const closedSet = new Set(closed.map(String));
      const closedFlightChangeSet = new Set(closedFlightChange.map(String));
      const candidateBookingIds =
        bookingType === 'flight'
          ? Array.from(new Set([...closed.map(String), ...closedFlightChange.map(String)])).map(
              (id) => new Types.ObjectId(id),
            )
          : closed;
      if (!candidateBookingIds.length) continue;

      for (const p of await this.paymentModel.find({
        bookingType,
        bookingId: { $in: candidateBookingIds },
        status: 'pending',
      })) {
        const isFlightChange = p.purpose === 'flight_change';
        const shouldRetire = isFlightChange
          ? closedFlightChangeSet.has(String(p.bookingId))
          : closedSet.has(String(p.bookingId));
        if (!shouldRetire) continue;
        try {
          // A charge can settle before an expiry sweep even when its webhook was missed.
          const intent = await this.stripe.paymentIntents.retrieve(p.stripePaymentIntentId);
          if (intent.status === 'succeeded') {
            await this.onSucceeded(p.stripePaymentIntentId, intent);
          } else {
            if (intent.status !== 'canceled') await this.stripe.paymentIntents.cancel(p.stripePaymentIntentId);
            await this.onFailed(p.stripePaymentIntentId, 'Hold expired or cancelled');
          }
        } catch {
          this.logger.warn('Could not cancel expired payment ' + p._id);
        }
      }
    }
  }

  private async onFailed(intentId: string, reason: string) {
    await this.paymentModel.findOneAndUpdate(
      { stripePaymentIntentId: intentId, status: 'pending' },
      { status: 'failed', failureReason: reason },
      { new: true },
    );
    // Both booking types remain payable until their original hold deadlines.
  }
}
