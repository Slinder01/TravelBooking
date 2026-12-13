import { Types } from 'mongoose';
import { FlightSettlementService } from './flight-settlement.service';

describe('Flight settlement', () => {
  const booking = { _id: new Types.ObjectId(), userId: new Types.ObjectId() };
  const payment = { _id: new Types.ObjectId(), amount: 1000, currency: 'EGP', stripePaymentIntentId: 'pi_fixture' };

  function setup(providerStatus = 'succeeded', opts?: {
    succeededPayments?: Array<{ _id: Types.ObjectId; amount: number; currency: string; stripePaymentIntentId: string }>;
    priorRefunds?: Array<{ _id: Types.ObjectId; paymentId: Types.ObjectId; amount: number; status: string }>;
  }) {
    const requests: unknown[][] = [];
    const lookups: unknown[] = [];
    const updates: unknown[][] = [];
    const cancellations: string[] = [];
    const retrieved: string[] = [];
    const paymentList = opts?.succeededPayments ?? [payment];
    const priorRefundList = opts?.priorRefunds ?? [];
    const recordsByPaymentId = new Map<string, any>();

    const payments = {
      findOne: async (query: unknown) => { lookups.push(query); return paymentList[0] ?? null; },
      find: (query: unknown) => {
        lookups.push(query);
        return { sort: async () => paymentList };
      },
      updateOne: async (...args: unknown[]) => { updates.push(args); },
    };
    const record = { status: 'pending', amount: payment.amount, currency: payment.currency, save: async () => {} };
    const refunds = {
      findOneAndUpdate: async (filter: { _id: Types.ObjectId }, update: any) => {
        const key = String(filter._id);
        if (!recordsByPaymentId.has(key)) {
          if (paymentList.length === 1 && key === String(payment._id) && !opts?.priorRefunds?.length) {
            recordsByPaymentId.set(key, record);
          } else {
            recordsByPaymentId.set(key, {
              ...update.$setOnInsert,
              _id: filter._id,
              save: async () => {},
            });
          }
        }
        return recordsByPaymentId.get(key);
      },
      find: (filter: any) => {
        if (filter?.paymentId) {
          return Promise.resolve(priorRefundList);
        }
        return {
          sort: () => ({
            limit: () => ({
              lean: async () => [
                { bookingId: booking._id, userId: booking.userId },
              ],
            }),
          }),
        };
      },
    };
    const service = new FlightSettlementService(payments as never, refunds as never);
    const stripe = {
      refunds: {
        create: async (...args: unknown[]) => {
          requests.push(args);
          return { id: 're_fixture_' + requests.length, status: providerStatus };
        },
        retrieve: async (id: string) => {
          retrieved.push(id);
          return { id, status: 'succeeded' };
        },
      },
      paymentIntents: { cancel: async (id: string) => { cancellations.push(id); } },
    };
    Object.assign(service, { stripe });
    return { service, requests, retrieved, lookups, cancellations, updates, record };
  }

  it('records one full refund and reuses it on replay', async () => {
    const { service, requests } = setup();
    expect(await service.refundCancelledFlight(booking)).toBe('succeeded');
    expect(await service.refundCancelledFlight(booking)).toBe('succeeded');
    expect(requests).toEqual([[{ payment_intent: 'pi_fixture' }, {
      idempotencyKey: 'flight-cancellation-' + payment._id,
    }]]);
  });

  it('reconciles a pending refund by its provider ID without creating a second refund', async () => {
    const { service, retrieved, requests, record } = setup('pending');
    expect(await service.refundCancelledFlight(booking)).toBe('pending');
    await service.reconcileAirlineRefunds();
    expect(retrieved).toEqual(['re_fixture_1']);
    expect(requests).toHaveLength(1);
    expect(record.status).toBe('succeeded');
  });

  it('refunds remaining refundable balance across multiple succeeded payments after flight change', async () => {
    const p1 = { _id: new Types.ObjectId(), amount: 1000, currency: 'EGP', stripePaymentIntentId: 'pi_1' };
    const p2 = { _id: new Types.ObjectId(), amount: 500, currency: 'EGP', stripePaymentIntentId: 'pi_2' };
    const { service, requests } = setup('succeeded', {
      succeededPayments: [p1, p2],
      priorRefunds: [
        { _id: new Types.ObjectId(), paymentId: p1._id, amount: 250, status: 'succeeded' },
      ],
    });

    expect(await service.refundCancelledFlight(booking)).toBe('succeeded');
    expect(requests).toEqual([
      [{ payment_intent: 'pi_1', amount: 75000 }, { idempotencyKey: 'flight-cancellation-' + p1._id }],
      [{ payment_intent: 'pi_2' }, { idempotencyKey: 'flight-cancellation-' + p2._id }],
    ]);
  });

  it('does not report a failed refund as successful', async () => {
    expect(await setup('failed').service.refundCancelledFlight(booking)).toBe('failed');
  });

  it('cancels the old intent and closes only a still pending payment', async () => {
    const { service, cancellations, updates } = setup();
    await service.retireIntent(booking._id, 1200);
    expect(cancellations).toEqual(['pi_fixture']);
    expect(updates).toEqual([[
      { _id: payment._id, status: 'pending' }, expect.objectContaining({ status: 'failed' }),
    ]]);
  });

  it('loads the in-flight payment amount for the price check', async () => {
    const { service, lookups } = setup();
    expect(await service.processingPayment(booking._id)).toEqual({ amount: 1000, currency: 'EGP' });
    expect(lookups).toEqual([{
      bookingType: 'flight', bookingId: booking._id, status: 'processing',
    }]);
  });
});
