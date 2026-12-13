import { jest } from '@jest/globals';

// Untyped mocks: lets mockResolvedValue/mockReturnValue accept any value.
type AnyFn = (...args: any[]) => any;
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken, getConnectionToken } from '@nestjs/mongoose';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import Stripe from 'stripe';
import { Types } from 'mongoose';
import { PaymentsService } from './payments.service';
import { RefundsService } from './refunds.service';
import { Payment } from './schemas/payment.schema';
import { Refund } from './schemas/refund.schema';
import { PolicyAcceptance } from './schemas/policy-acceptance.schema';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service';
import { BookingService } from '../bookings/booking.service';
import { BOOKING_STATUS } from '../common/booking-status';
import { UserRole } from '../users/users-role.enum';

describe('PaymentsService & RefundsService', () => {
  let service: PaymentsService;
  let refundsService: RefundsService;
  let mockPaymentModel: any;
  let mockRefundModel: any;
  let mockAcceptModel: any;
  let mockFlightBookingsService: any;
  let mockBookingService: any;
  let mockBookingModelInstance: any;
  let mockConnection: any;

  const userId = new Types.ObjectId().toString();
  const otherUserId = new Types.ObjectId().toString();
  const bookingId = new Types.ObjectId();

  const user = { id: userId, email: 'test@example.com', role: UserRole.REGISTERED_USER };
  const otherUser = { id: otherUserId, email: 'other@example.com', role: UserRole.REGISTERED_USER };
  const guestUser = { id: userId, email: 'guest@example.com', role: UserRole.GUEST };

  let mockFlightBooking: any;

  const makeChain = (value: any) => ({
    select: jest.fn<AnyFn>().mockReturnThis(),
    sort: jest.fn<AnyFn>().mockReturnThis(),
    skip: jest.fn<AnyFn>().mockReturnThis(),
    limit: jest.fn<AnyFn>().mockReturnThis(),
    populate: jest.fn<AnyFn>().mockReturnThis(),
    lean: jest.fn<AnyFn>().mockReturnThis(),
    exec: jest.fn<AnyFn>().mockResolvedValue(value),
  });

  beforeEach(async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_unit_secret';

    mockFlightBooking = {
      _id: bookingId,
      userId: new Types.ObjectId(userId),
      status: BOOKING_STATUS.PENDING_PAYMENT,
      priceBreakdown: { totalPrice: 450, currency: 'USD' },
      policySnapshot: { freeCancellationHours: 24, refundPercentage: 80, acceptedAt: new Date() },
      holdExpiresAt: new Date(Date.now() + 600_000),
    };

    mockPaymentModel = {
      find: jest.fn<AnyFn>().mockReturnValue({ sort: jest.fn<AnyFn>().mockResolvedValue([]) }),
      findById: jest.fn<AnyFn>().mockReturnValue(makeChain(null)),
      findOne: jest.fn<AnyFn>().mockResolvedValue(null),
      create: jest.fn<AnyFn>().mockImplementation((doc: any) => Promise.resolve({ ...doc, _id: new Types.ObjectId() })),
      findOneAndUpdate: jest.fn<AnyFn>().mockResolvedValue(null),
      updateOne: jest.fn<AnyFn>().mockResolvedValue({ modifiedCount: 1 }),
    };

    const refundDoc = (doc: object) => ({ ...doc, _id: new Types.ObjectId(), save: jest.fn() });
    mockRefundModel = {
      find: jest.fn<AnyFn>().mockResolvedValue([]),
      findOneAndUpdate: jest.fn<AnyFn>().mockImplementation(async (_filter, update) =>
        ({ ...update.$setOnInsert, save: jest.fn() })),
      create: jest.fn<AnyFn>().mockImplementation(async doc =>
        Array.isArray(doc) ? doc.map(refundDoc) : refundDoc(doc)),
      findById: jest.fn<AnyFn>().mockReturnValue(makeChain(null)),
      findOne: jest.fn<AnyFn>().mockResolvedValue(null),
    };

    mockAcceptModel = {
      exists: jest.fn<AnyFn>().mockResolvedValue(true),
      findOneAndUpdate: jest.fn<AnyFn>().mockResolvedValue({}),
      findOne: jest.fn<AnyFn>().mockReturnValue({ lean: jest.fn<AnyFn>().mockResolvedValue(null) }),
    };

    mockFlightBookingsService = {
      confirmBookingAfterPayment: jest.fn<AnyFn>().mockResolvedValue({ status: 'CONFIRMED' }),
      finalizePendingFlightChange: jest.fn<AnyFn>().mockResolvedValue({ status: 'CONFIRMED' }),
      cancelBooking: jest.fn<AnyFn>().mockResolvedValue({
        booking: { _id: bookingId, status: 'CANCELLED' },
        refundAmount: 360,
        policyApplied: { freeCancellationHours: 24, refundPercentage: 80 },
      }),
      releaseExpiredHolds: jest.fn<AnyFn>().mockResolvedValue(0),
    };

    mockBookingService = {
      cancelBooking: jest.fn<AnyFn>().mockImplementation(async (_id, _user, record) => {
        await record({});
        return { _id: bookingId, status: 'cancelled' };
      }),
    };

    mockBookingModelInstance = {
      findById: jest.fn<AnyFn>().mockImplementation((id: any) => {
        if (id.toString() === bookingId.toString()) return Promise.resolve(mockFlightBooking);
        return Promise.resolve(null);
      }),
      updateOne: jest.fn<AnyFn>().mockResolvedValue({ modifiedCount: 1 }),
    };

    mockConnection = {
      transaction: (work: AnyFn) => work({}),
      models: {
        FlightBooking: mockBookingModelInstance,
        Booking: mockBookingModelInstance,
      },
      model: jest.fn<AnyFn>().mockReturnValue(mockBookingModelInstance),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        RefundsService,
        { provide: getModelToken(Payment.name), useValue: mockPaymentModel },
        { provide: getModelToken(Refund.name), useValue: mockRefundModel },
        { provide: getModelToken(PolicyAcceptance.name), useValue: mockAcceptModel },
        { provide: getConnectionToken(), useValue: mockConnection },
        { provide: FlightBookingsService, useValue: mockFlightBookingsService },
        { provide: BookingService, useValue: mockBookingService },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
    refundsService = module.get<RefundsService>(RefundsService);

    const mockStripe = {
      paymentIntents: {
        create: jest.fn<AnyFn>().mockResolvedValue({ id: 'pi_test_123', client_secret: 'sec_test_123' }),
        retrieve: jest.fn<AnyFn>().mockResolvedValue({ id: 'pi_test_123', status: 'requires_payment_method', client_secret: 'sec_test_123' }),
        cancel: jest.fn<AnyFn>().mockResolvedValue({ id: 'pi_test_123', status: 'canceled' }),
      },
      refunds: {
        create: jest.fn<AnyFn>().mockResolvedValue({ id: 're_test_123', status: 'succeeded' }),
      },
      webhooks: {
        constructEvent: jest.fn<AnyFn>(),
      },
    };
    (service as any).stripe = mockStripe;

  });

  it('loadOwnedBooking blocks non-owners with ForbiddenException', async () => {
    await expect(service.loadOwnedBooking('flight', bookingId.toString(), otherUser)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('getPolicies returns policySnapshot for flight bookings', async () => {
    const res = await service.getPolicies('flight', bookingId.toString(), user);
    expect(res.freeCancellationHours).toBe(24);
    expect(res.refundPercentage).toBe(80);
  });

  it('create generates Stripe payment intent reading priceBreakdown fields', async () => {
    const res = await service.create({ bookingType: 'flight' as any, bookingId: bookingId.toString() }, user);
    expect((service as any).stripe.paymentIntents.create).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 45000,
        currency: 'usd',
      }),
    );
    expect(res.clientSecret).toBe('sec_test_123');
  });

  it('create rejects GUEST role and zero/missing payable amount', async () => {
    await expect(
      service.create({ bookingType: 'flight', bookingId: bookingId.toString() }, guestUser),
    ).rejects.toThrow(ForbiddenException);

    mockFlightBooking.priceBreakdown.totalPrice = 0;
    await expect(
      service.create({ bookingType: 'flight', bookingId: bookingId.toString() }, user),
    ).rejects.toThrow(BadRequestException);
  });

  it('create replaces canceled pending PaymentIntent and filters by bookingType', async () => {
    const staleId = new Types.ObjectId();
    mockPaymentModel.findOne.mockResolvedValueOnce({
      _id: staleId,
      bookingType: 'flight',
      bookingId,
      amount: 450,
      currency: 'USD',
      status: 'pending',
      stripePaymentIntentId: 'pi_canceled_old',
    });
    (service as any).stripe.paymentIntents.retrieve.mockResolvedValueOnce({
      id: 'pi_canceled_old',
      status: 'canceled',
      client_secret: 'sec_dead',
    });

    const res = await service.create({ bookingType: 'flight', bookingId: bookingId.toString() }, user);
    expect(mockPaymentModel.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ bookingType: 'flight', bookingId }),
    );
    expect(mockPaymentModel.updateOne).toHaveBeenCalledWith(
      { _id: staleId, status: 'pending' },
      expect.objectContaining({ status: 'failed' }),
    );
    expect(res.clientSecret).toBe('sec_test_123');
  });

  it('create rejects with ConflictException when existing pending PI is already processing', async () => {
    mockPaymentModel.findOne.mockResolvedValueOnce({
      _id: new Types.ObjectId(),
      bookingType: 'flight',
      bookingId,
      status: 'processing',
      stripePaymentIntentId: 'pi_proc',
    });

    await expect(
      service.create({ bookingType: 'flight', bookingId: bookingId.toString() }, user),
    ).rejects.toThrow(ConflictException);
  });

  it('retries with a new attempt at the updated fare and preserves the old intent', async () => {
    const previous = {
      _id: new Types.ObjectId(), userId: new Types.ObjectId(userId), bookingType: 'flight', bookingId,
      amount: 300, currency: 'USD', status: 'failed', stripePaymentIntentId: 'pi_superseded',
    };
    mockPaymentModel.findById.mockResolvedValueOnce(previous);
    await service.retry(String(previous._id), user);
    expect(mockPaymentModel.create).toHaveBeenCalledWith(expect.objectContaining({ amount: 450, currency: 'USD' }));
    expect(previous.stripePaymentIntentId).toBe('pi_superseded');
    expect(previous.status).toBe('failed');
  });

  it('retry rejects CANCELLED bookings and terminal refunded payments', async () => {
    const paymentId = new Types.ObjectId();
    mockFlightBooking.status = BOOKING_STATUS.CANCELLED;
    mockPaymentModel.findById.mockResolvedValueOnce({
      _id: paymentId,
      userId: new Types.ObjectId(userId),
      bookingType: 'flight',
      bookingId,
      amount: 450,
      currency: 'USD',
      status: 'failed',
      stripePaymentIntentId: 'pi_old',
      attempts: 1,
      save: jest.fn<AnyFn>(),
    });

    await expect(service.retry(paymentId.toString(), user)).rejects.toThrow(BadRequestException);
    expect((service as any).stripe.paymentIntents.create).not.toHaveBeenCalled();

    mockFlightBooking.status = BOOKING_STATUS.PENDING_PAYMENT;
    mockPaymentModel.findById.mockResolvedValueOnce({
      _id: paymentId,
      userId: new Types.ObjectId(userId),
      bookingType: 'flight',
      bookingId,
      status: 'refunded',
    });
    await expect(service.retry(paymentId.toString(), user)).rejects.toThrow(BadRequestException);
  });

  it('onSucceeded calls FlightBookingsService.confirmBookingAfterPayment and marks succeeded', async () => {
    const paymentId = new Types.ObjectId();
    mockPaymentModel.findOneAndUpdate.mockResolvedValueOnce({
      _id: paymentId,
      bookingType: 'flight',
      bookingId, amount: 450, currency: 'USD',
      stripePaymentIntentId: 'pi_test_123',
    });

    await (service as any).onSucceeded('pi_test_123');
    expect(mockFlightBookingsService.confirmBookingAfterPayment).toHaveBeenCalledWith(bookingId.toString(), { amount: 450, currency: 'USD' });
    expect(mockPaymentModel.updateOne).toHaveBeenCalledWith(
      { _id: paymentId, status: 'processing' },
      expect.objectContaining({ status: 'succeeded' }),
    );
  });

  it('onSucceeded rollback sets terminal status=refunded so duplicate webhook is idempotent', async () => {
    const paymentDoc: any = {
      _id: new Types.ObjectId(),
      userId: new Types.ObjectId(userId),
      bookingType: 'flight',
      bookingId,
      amount: 450,
      currency: 'USD',
      status: 'pending',
      stripePaymentIntentId: 'pi_rb_1',
    };
    mockPaymentModel.findOneAndUpdate.mockImplementation(async (filter: any, update: any) => {
      const allowed = filter.status?.$in ?? [];
      if (paymentDoc.stripePaymentIntentId === filter.stripePaymentIntentId && allowed.includes(paymentDoc.status)) {
        Object.assign(paymentDoc, update);
        return { ...paymentDoc };
      }
      return null;
    });
    mockPaymentModel.updateOne.mockImplementation(async (_f: any, update: any) => {
      Object.assign(paymentDoc, update);
      return { modifiedCount: 1 };
    });
    mockFlightBookingsService.confirmBookingAfterPayment.mockRejectedValue(new BadRequestException('Hold expired'));

    await (service as any).onSucceeded('pi_rb_1');
    expect(paymentDoc.status).toBe('refunded');
    expect(mockRefundModel.findOneAndUpdate).toHaveBeenCalledTimes(1);

    // Second duplicate webhook is completely ignored
    await (service as any).onSucceeded('pi_rb_1');
    expect(mockFlightBookingsService.confirmBookingAfterPayment).toHaveBeenCalledTimes(1);
    expect(mockRefundModel.findOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  it('does not confirm when a verified intent has the wrong amount', async () => {
    mockPaymentModel.findOneAndUpdate.mockResolvedValueOnce({
      _id: new Types.ObjectId(), bookingType: 'flight', bookingId,
      amount: 450, currency: 'USD', stripePaymentIntentId: 'pi_low',
    });
    await (service as any).onSucceeded('pi_low', { amount_received: 40000, currency: 'usd' });
    expect(mockFlightBookingsService.confirmBookingAfterPayment).not.toHaveBeenCalled();
    expect(mockRefundModel.findOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  it('keeps a late charge pending refund when the provider is unavailable', async () => {
    const payment = { _id: new Types.ObjectId(), bookingType: 'flight', bookingId,
      amount: 450, currency: 'USD', stripePaymentIntentId: 'pi_late' };
    mockPaymentModel.findOneAndUpdate.mockResolvedValueOnce(payment);
    mockFlightBookingsService.confirmBookingAfterPayment.mockRejectedValueOnce(new BadRequestException('Hold expired'));
    (service as any).stripe.refunds.create.mockRejectedValueOnce(new Error('Provider unavailable'));
    await (service as any).onSucceeded('pi_late');
    expect(mockPaymentModel.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ _id: payment._id }), expect.objectContaining({ status: 'refund_pending' }),
    );
    expect(mockRefundModel.findOneAndUpdate).toHaveBeenCalledWith({ _id: payment._id }, expect.anything(), expect.anything());
  });

  it('onFailed keeps FlightBooking in PENDING_PAYMENT (does not write invalid PAYMENT_FAILED)', async () => {
    mockPaymentModel.findOneAndUpdate.mockResolvedValueOnce({
      _id: new Types.ObjectId(),
      bookingType: 'flight',
      bookingId,
      status: 'failed',
    });

    await (service as any).onFailed('pi_fail_flight', 'card_declined');
    expect(mockBookingModelInstance.updateOne).not.toHaveBeenCalled();
  });

  it('handleWebhook rejects missing STRIPE_WEBHOOK_SECRET and handles payment_intent.canceled', async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    await expect(service.handleWebhook(Buffer.from('{}'), 'sig')).rejects.toThrow(ServiceUnavailableException);

    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_valid';
    (service as any).stripe.webhooks.constructEvent.mockReturnValueOnce({
      type: 'payment_intent.canceled',
      data: { object: { id: 'pi_cancel_99' } },
    });
    await service.handleWebhook(Buffer.from('{}'), 'sig');
    expect(mockPaymentModel.findOneAndUpdate).toHaveBeenCalledWith(
      { stripePaymentIntentId: 'pi_cancel_99', status: 'pending' },
      { status: 'failed', failureReason: 'Payment canceled' },
      { new: true },
    );
  });

  it('RefundsService.processCancellation skips Refund creation for unpaid flight holds', async () => {
    mockPaymentModel.find.mockReturnValueOnce({ sort: jest.fn<AnyFn>().mockResolvedValue([]) });
    mockFlightBookingsService.cancelBooking.mockResolvedValueOnce({
      booking: { _id: bookingId, status: 'CANCELLED' },
      refundAmount: 0,
      policyApplied: { freeCancellationHours: 24, refundPercentage: 80 },
    });

    const res: any = await refundsService.processCancellation('flight', bookingId.toString(), user);
    expect(res.cancelled).toBe(true);
    expect(res.refund).toBeNull();
    expect(mockRefundModel.create).not.toHaveBeenCalled();
  });

  it('RefundsService.processCancellation records 100% refundPercent for airline-cancelled full refund', async () => {
    const paymentId = new Types.ObjectId();
    const succeededPay = {
      _id: paymentId,
      amount: 500,
      currency: 'USD',
      stripePaymentIntentId: 'pi_air_1',
    };
    mockPaymentModel.find
      .mockReturnValueOnce({ sort: jest.fn<AnyFn>().mockResolvedValue([succeededPay]) })
      .mockReturnValueOnce({ sort: jest.fn<AnyFn>().mockResolvedValue([succeededPay]) });
    mockFlightBookingsService.cancelBooking.mockResolvedValueOnce({
      booking: { _id: bookingId, status: 'CANCELLED' },
      refundAmount: 500,
      policyApplied: { freeCancellationHours: 24, refundPercentage: 80 },
    });

    const res: any = await refundsService.processCancellation('flight', bookingId.toString(), user);
    expect(res.amount).toBe(500);
    expect(res.refundPercent).toBe(100);
  });

  it('RefundsService.processCancellation delegates hotel cancellation to BookingService to restore room inventory', async () => {
    mockFlightBooking.status = 'confirmed';
    mockFlightBooking.checkInDate = new Date(Date.now() + 72 * 3600_000);
    mockFlightBooking.cancellationPolicy = [{ hoursBefore: 24, refundPercent: 100 }];
    mockPaymentModel.findOne.mockResolvedValueOnce({
      _id: new Types.ObjectId(),
      amount: 300,
      currency: 'USD',
      stripePaymentIntentId: 'pi_htl_1',
    });

    await refundsService.processCancellation('hotel', bookingId.toString(), user);
    expect(mockBookingService.cancelBooking).toHaveBeenCalledWith(bookingId.toString(), user.id, expect.any(Function));
  });

  it('listForBooking returns payments, refunds and policy acceptance for the owner', async () => {
    const chain = (value: any) => ({ sort: jest.fn<AnyFn>().mockReturnValue({ lean: jest.fn<AnyFn>().mockResolvedValue(value) }) });
    mockPaymentModel.find = jest.fn<AnyFn>().mockReturnValue(chain([{ status: 'succeeded', amount: 450 }]));
    mockRefundModel.find = jest.fn<AnyFn>().mockReturnValue(chain([{ status: 'succeeded', amount: 360 }]));
    const acceptedAt = new Date('2026-12-01T10:00:00Z');
    mockAcceptModel.findOne.mockReturnValueOnce({ lean: jest.fn<AnyFn>().mockResolvedValue({ acceptedAt }) });

    const res: any = await service.listForBooking('flight', bookingId.toString(), user);
    expect(res.payments).toHaveLength(1);
    expect(res.refunds[0].amount).toBe(360);
    expect(res.policiesAcceptedAt).toEqual(acceptedAt);
    expect(mockPaymentModel.find).toHaveBeenCalledWith({ bookingType: 'flight', bookingId });
  });

  it('listForBooking refuses another user\'s booking', async () => {
    await expect(service.listForBooking('flight', bookingId.toString(), otherUser)).rejects.toThrow(ForbiddenException);
  });

  it('defers cancellation while the payment for a confirmed stay is unsettled', async () => {
    mockFlightBooking.status = 'confirmed';
    mockFlightBooking.checkInDate = new Date(Date.now() + 72 * 3600_000);
    await expect(refundsService.processCancellation('hotel', String(bookingId), user)).rejects.toThrow(ConflictException);
    expect(mockBookingService.cancelBooking).not.toHaveBeenCalled();
    expect(mockRefundModel.create).not.toHaveBeenCalled();
  });

  function reconciliation(stalled: unknown[], pending: unknown[]) {
    const batch = (rows: unknown[]) => ({ sort: () => ({ limit: async () => rows }) });
    mockPaymentModel.find = () => batch(stalled);
    mockPaymentModel.distinct = async () => [];
    mockRefundModel.find = () => batch(pending);
  }

  it('recovers an interrupted signed hotel event and ignores a duplicate delivery', async () => {
    const stripe = (service as any).stripe;
    stripe.webhooks = new Stripe('sk_test_local').webhooks;
    const payment = { _id: new Types.ObjectId(), bookingId, userId, amount: 900, currency: 'EGP',
      bookingType: 'hotel', stripePaymentIntentId: 'pi_hotel', status: 'processing' };
    const intent = { id: 'pi_hotel', amount_received: 90000, currency: 'egp', status: 'succeeded' };
    const payload = JSON.stringify({ type: 'payment_intent.succeeded', data: { object: intent } });
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret: process.env.STRIPE_WEBHOOK_SECRET });
    const deliver = () => service.handleWebhook(Buffer.from(payload), header);
    mockPaymentModel.findOneAndUpdate.mockResolvedValueOnce(payment).mockResolvedValueOnce(payment);
    mockBookingModelInstance.updateOne.mockRejectedValueOnce(new Error('interrupted'));
    await expect(deliver()).rejects.toThrow('interrupted');
    reconciliation([payment], []);
    stripe.paymentIntents.retrieve.mockResolvedValueOnce(intent);
    await service.reconcilePayments();
    await deliver();
    expect(stripe.paymentIntents.retrieve).toHaveBeenCalledWith('pi_hotel');
    expect(mockBookingModelInstance.updateOne).toHaveBeenCalledTimes(2);
    expect(mockPaymentModel.updateOne).toHaveBeenCalledTimes(1);
    expect(mockPaymentModel.updateOne).toHaveBeenCalledWith(
      { _id: payment._id, status: 'processing' }, expect.objectContaining({ status: 'succeeded' }), { session: {} });
    expect(stripe.refunds.create).not.toHaveBeenCalled();
  });

  it('refunds a captured charge found after expiry with no success webhook', async () => {
    const payment = { _id: new Types.ObjectId(), bookingId, userId, amount: 900, currency: 'EGP',
      bookingType: 'flight', stripePaymentIntentId: 'pi_expired' };
    reconciliation([], []);
    const findStale = mockPaymentModel.find;
    mockPaymentModel.find = (filter: { bookingType?: string }) => filter.bookingType ? [payment] : findStale();
    mockPaymentModel.distinct = async (_key: string, filter: { bookingType: string }) =>
      filter.bookingType === 'flight' ? [bookingId] : [];
    mockBookingModelInstance.distinct = async () => [bookingId];
    mockPaymentModel.findOneAndUpdate.mockResolvedValueOnce(payment);
    mockFlightBookingsService.confirmBookingAfterPayment.mockRejectedValueOnce(new BadRequestException('Expired'));
    const stripe = (service as any).stripe;
    stripe.paymentIntents.retrieve.mockResolvedValueOnce({ amount_received: 90000, currency: 'egp', status: 'succeeded' });
    await service.reconcilePayments();
    expect(stripe.paymentIntents.cancel).not.toHaveBeenCalled();
    expect(stripe.refunds.create).toHaveBeenCalledWith({ payment_intent: 'pi_expired' },
      { idempotencyKey: 'booking-rollback-' + payment._id });
    expect(mockPaymentModel.updateOne).toHaveBeenLastCalledWith(expect.anything(),
      expect.objectContaining({ status: 'refunded' }));
  });

  it('refunds HB4 once and reconciles the pending refund by provider ID', async () => {
    Object.assign(mockFlightBooking, { status: 'confirmed', checkInDate: new Date(Date.now() + 120 * 3600_000),
      cancellationPolicy: [{ hoursBefore: 72, refundPercent: 50 }] });
    const payment = { _id: new Types.ObjectId(), amount: 900, currency: 'EGP', stripePaymentIntentId: 'pi_hb4' };
    mockPaymentModel.findOne.mockResolvedValueOnce(payment);
    mockPaymentModel.findById.mockResolvedValueOnce(payment);
    const provider = (service as any).stripe.refunds;
    provider.create.mockResolvedValueOnce({ id: 're_hb4', status: 'pending' });
    provider.retrieve = jest.fn<AnyFn>().mockResolvedValue({ id: 're_hb4', status: 'succeeded' });
    const refund = await refundsService.processCancellation('hotel', String(bookingId), user);
    expect(refund).toMatchObject({ status: 'pending', amount: 450 });
    reconciliation([], [refund]);
    await service.reconcilePayments();
    expect(provider.create).toHaveBeenCalledTimes(1);
    expect(provider.create).toHaveBeenCalledWith({ payment_intent: 'pi_hb4', amount: 45000 },
      { idempotencyKey: expect.stringMatching(/^traveler-refund-/) });
    expect(provider.retrieve).toHaveBeenCalledWith('re_hb4');
    expect(refund).toMatchObject({ status: 'succeeded', amount: 450 });
  });

  it('RefundsService.processCancellation rejects an already-cancelled hotel booking', async () => {
    mockFlightBooking.status = 'cancelled';
    mockFlightBooking.checkInDate = new Date(Date.now() + 72 * 3600_000);
    await expect(
      refundsService.processCancellation('hotel', bookingId.toString(), user),
    ).rejects.toThrow(BadRequestException);
    expect(mockBookingService.cancelBooking).not.toHaveBeenCalled();
  });

  it('RefundsService.processCancellation uses the accepted policy snapshot when the hotel booking has none', async () => {
    mockFlightBooking.status = 'confirmed';
    mockFlightBooking.checkInDate = new Date(Date.now() + 72 * 3600_000);
    delete mockFlightBooking.cancellationPolicy;
    mockAcceptModel.findOne.mockReturnValueOnce({
      lean: jest.fn<() => Promise<any>>().mockResolvedValue({
        policySnapshot: { cancellationPolicy: [{ hoursBefore: 48, refundPercent: 50 }] },
      }),
    });
    mockPaymentModel.findOne.mockResolvedValueOnce({
      _id: new Types.ObjectId(), amount: 300, currency: 'USD', stripePaymentIntentId: 'pi_htl_2',
    });

    const res: any = await refundsService.processCancellation('hotel', bookingId.toString(), user);
    expect(res.refundPercent).toBe(50);
    expect(res.amount).toBe(150);
  });

  it('RefundsService.processCancellation issues no hotel refund when the cancellation itself fails', async () => {
    mockFlightBooking.status = 'confirmed';
    mockFlightBooking.checkInDate = new Date(Date.now() + 72 * 3600_000);
    mockFlightBooking.cancellationPolicy = [{ hoursBefore: 24, refundPercent: 100 }];
    mockPaymentModel.findOne.mockResolvedValueOnce({
      _id: new Types.ObjectId(), amount: 300, currency: 'USD', stripePaymentIntentId: 'pi_htl_3',
    });
    mockBookingService.cancelBooking.mockRejectedValueOnce(new BadRequestException('Booking is already cancelled'));

    await expect(
      refundsService.processCancellation('hotel', bookingId.toString(), user),
    ).rejects.toThrow(BadRequestException);
    expect(mockRefundModel.create).not.toHaveBeenCalled();
  });

  it('settles purpose=flight_change via finalizePendingFlightChange and rolls back on failure', async () => {
    const paymentId = new Types.ObjectId();
    mockPaymentModel.findOneAndUpdate.mockResolvedValueOnce({
      _id: paymentId,
      userId: new Types.ObjectId(userId),
      bookingType: 'flight',
      bookingId,
      purpose: 'flight_change',
      amount: 500,
      currency: 'EGP',
      stripePaymentIntentId: 'pi_chg_ok',
    });

    await (service as any).onSucceeded('pi_chg_ok');
    expect(mockFlightBookingsService.finalizePendingFlightChange).toHaveBeenCalledWith(
      bookingId.toString(),
      { amount: 500, currency: 'EGP' },
    );
    expect(mockFlightBookingsService.confirmBookingAfterPayment).not.toHaveBeenCalled();
    expect(mockPaymentModel.updateOne).toHaveBeenCalledWith(
      { _id: paymentId, status: 'processing' },
      expect.objectContaining({ status: 'succeeded' }),
    );

    const failPayId = new Types.ObjectId();
    mockPaymentModel.findOneAndUpdate.mockResolvedValueOnce({
      _id: failPayId,
      userId: new Types.ObjectId(userId),
      bookingType: 'flight',
      bookingId,
      purpose: 'flight_change',
      amount: 500,
      currency: 'EGP',
      stripePaymentIntentId: 'pi_chg_fail',
    });
    mockFlightBookingsService.finalizePendingFlightChange.mockRejectedValueOnce(
      new BadRequestException('Flight change hold expired'),
    );

    await (service as any).onSucceeded('pi_chg_fail');
    expect(mockRefundModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: failPayId },
      expect.anything(),
      expect.anything(),
    );
  });

  it('retries failed purpose=flight_change payment while CONFIRMED pendingChange hold is active', async () => {
    mockFlightBooking.status = BOOKING_STATUS.CONFIRMED;
    mockFlightBooking.pendingChange = {
      targetFlightId: new Types.ObjectId(),
      oldTotalPrice: 1000,
      newTotalPrice: 1500,
      fareDifference: 500,
      currency: 'EGP',
      holdExpiresAt: new Date(Date.now() + 300_000),
    };
    const failedChangePay = {
      _id: new Types.ObjectId(),
      userId: new Types.ObjectId(userId),
      bookingType: 'flight',
      bookingId,
      purpose: 'flight_change',
      amount: 500,
      currency: 'EGP',
      status: 'failed',
      stripePaymentIntentId: 'pi_old_chg',
    };
    mockPaymentModel.findById.mockResolvedValueOnce(failedChangePay);

    const res = await service.retry(String(failedChangePay._id), user);
    expect(res.clientSecret).toBe('sec_test_123');
    expect(mockPaymentModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ purpose: 'flight_change', amount: 500, currency: 'EGP' }),
    );
  });

  it('retries/resumes an active pending purpose=flight_change payment idempotently via createFlightChangePayment', async () => {
    mockFlightBooking.status = BOOKING_STATUS.CONFIRMED;
    mockFlightBooking.pendingChange = {
      targetFlightId: new Types.ObjectId(),
      oldTotalPrice: 1000,
      newTotalPrice: 1500,
      fareDifference: 500,
      currency: 'EGP',
      holdExpiresAt: new Date(Date.now() + 300_000),
    };
    const pendingChangePay = {
      _id: new Types.ObjectId(),
      userId: new Types.ObjectId(userId),
      bookingType: 'flight',
      bookingId,
      purpose: 'flight_change',
      amount: 500,
      currency: 'EGP',
      status: 'pending',
      stripePaymentIntentId: 'pi_pending_chg_active',
    };
    mockPaymentModel.findById.mockResolvedValueOnce(pendingChangePay);
    mockPaymentModel.findOne.mockResolvedValueOnce(pendingChangePay);
    (service as any).stripe.paymentIntents.retrieve.mockResolvedValueOnce({
      id: 'pi_pending_chg_active',
      status: 'requires_payment_method',
      client_secret: 'sec_resumed_active',
    });

    const res = await service.retry(String(pendingChangePay._id), user);
    expect(res.payment).toBe(pendingChangePay);
    expect(res.clientSecret).toBe('sec_resumed_active');
    expect((service as any).stripe.paymentIntents.create).not.toHaveBeenCalled();
  });

  it('reconcilePayments cancels expired pending purpose=flight_change PaymentIntent on CONFIRMED booking', async () => {
    const changePayment = {
      _id: new Types.ObjectId(),
      bookingId,
      userId: new Types.ObjectId(userId),
      amount: 500,
      currency: 'EGP',
      bookingType: 'flight',
      purpose: 'flight_change',
      status: 'pending',
      stripePaymentIntentId: 'pi_chg_expired',
    };
    reconciliation([], []);
    const findStale = mockPaymentModel.find;
    mockPaymentModel.find = (filter: { bookingType?: string }) =>
      filter.bookingType ? [changePayment] : findStale();
    mockPaymentModel.distinct = async (_key: string, filter: { bookingType: string }) =>
      filter.bookingType === 'flight' ? [bookingId] : [];
    // First distinct call = closed bookings (empty because booking is CONFIRMED);
    // Second distinct call = closedFlightChange bookings (includes bookingId because pendingChange expired)
    let distinctCall = 0;
    mockBookingModelInstance.distinct = async () => {
      distinctCall += 1;
      return distinctCall === 1 ? [] : [bookingId];
    };
    const stripe = (service as any).stripe;
    stripe.paymentIntents.retrieve.mockResolvedValueOnce({
      id: 'pi_chg_expired',
      status: 'requires_payment_method',
    });

    await service.reconcilePayments();

    expect(stripe.paymentIntents.cancel).toHaveBeenCalledWith('pi_chg_expired');
    expect(mockPaymentModel.findOneAndUpdate).toHaveBeenCalledWith(
      { stripePaymentIntentId: 'pi_chg_expired', status: 'pending' },
      { status: 'failed', failureReason: 'Hold expired or cancelled' },
      { new: true },
    );
  });
});
