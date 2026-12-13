import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Airline } from '../../airlines/schemas/airline.schema';
import { FlightBooking } from '../../flight-bookings/schemas/flight-booking.schema';
import { Flight } from '../../flights/schemas/flight.schema';
import { Booking } from '../../hotels/schemas/booking.schema';
import { Hotel } from '../../hotels/schemas/hotel.schema';
import { FxService } from '../../itineraries/fx.service';
import { Payment } from '../../payments/schemas/payment.schema';
import { Refund } from '../../payments/schemas/refund.schema';
import { AdminAnalyticsService } from './admin-analytics.service';

type AnyFn = (...args: any[]) => any;

function mockFindChain(rows: any[]) {
  const exec = jest.fn<AnyFn>().mockResolvedValue(rows);
  const select = jest.fn<AnyFn>().mockReturnValue({ lean: jest.fn<AnyFn>().mockReturnValue({ exec }), exec });
  const lean = jest.fn<AnyFn>().mockReturnValue({ exec });
  return { select, lean, exec };
}

describe('BON-01 Admin Analytics', () => {
  let service: AdminAnalyticsService;

  const airlineId = new Types.ObjectId();
  const hotelId = new Types.ObjectId();
  const flightId = new Types.ObjectId();
  const flightBooking1Id = new Types.ObjectId();
  const flightBooking2Id = new Types.ObjectId();
  const hotelBooking1Id = new Types.ObjectId();

  let paymentModel: { find: jest.Mock<AnyFn> };
  let refundModel: { find: jest.Mock<AnyFn> };
  let flightBookingModel: { find: jest.Mock<AnyFn> };
  let hotelBookingModel: { find: jest.Mock<AnyFn> };
  let flightModel: { find: jest.Mock<AnyFn> };
  let airlineModel: { find: jest.Mock<AnyFn> };
  let hotelModel: { find: jest.Mock<AnyFn> };
  let fxService: { convert: jest.Mock<AnyFn> };

  beforeEach(async () => {
    paymentModel = {
      find: jest.fn<AnyFn>().mockImplementation(() =>
        mockFindChain([
          {
            _id: new Types.ObjectId(),
            bookingType: 'flight',
            bookingId: flightBooking1Id,
            amount: 4000,
            currency: 'EGP',
            status: 'succeeded',
            paidAt: new Date('2026-12-05T10:00:00.000Z'),
          },
          {
            _id: new Types.ObjectId(),
            bookingType: 'hotel',
            bookingId: hotelBooking1Id,
            amount: 20,
            currency: 'USD',
            status: 'succeeded',
            paidAt: new Date('2026-12-06T12:00:00.000Z'),
          },
          // Should be ignored even if returned by a permissive mock
          {
            _id: new Types.ObjectId(),
            bookingType: 'flight',
            bookingId: flightBooking2Id,
            amount: 9999,
            currency: 'EGP',
            status: 'failed',
            paidAt: new Date('2026-12-07T09:00:00.000Z'),
          },
          {
            _id: new Types.ObjectId(),
            bookingType: 'flight',
            bookingId: flightBooking2Id,
            amount: 8888,
            currency: 'EGP',
            status: 'pending',
            paidAt: new Date('2026-12-07T10:00:00.000Z'),
          },
        ]),
      ),
    };

    refundModel = {
      find: jest.fn<AnyFn>().mockImplementation(() =>
        mockFindChain([
          {
            _id: new Types.ObjectId(),
            bookingType: 'flight',
            bookingId: flightBooking1Id,
            amount: 1000,
            currency: 'EGP',
            status: 'succeeded',
            createdAt: new Date('2026-12-08T14:00:00.000Z'),
            policyApplied: { reason: 'User cancellation' },
          },
          // Rollback refund MUST be excluded
          {
            _id: new Types.ObjectId(),
            bookingType: 'flight',
            bookingId: flightBooking2Id,
            amount: 2500,
            currency: 'EGP',
            status: 'succeeded',
            createdAt: new Date('2026-12-08T15:00:00.000Z'),
            policyApplied: { reason: 'Booking confirmation failed' },
          },
          // Failed refund MUST be excluded
          {
            _id: new Types.ObjectId(),
            bookingType: 'hotel',
            bookingId: hotelBooking1Id,
            amount: 300,
            currency: 'EGP',
            status: 'failed',
            createdAt: new Date('2026-12-09T11:00:00.000Z'),
            policyApplied: { reason: 'User cancellation' },
          },
        ]),
      ),
    };

    flightBookingModel = {
      find: jest.fn<AnyFn>().mockImplementation((filter: any) => {
        if (filter?._id?.$in) {
          return mockFindChain([]);
        }
        return mockFindChain([
          {
            _id: flightBooking1Id,
            flightId,
            status: 'CONFIRMED',
            createdAt: new Date('2026-12-05T09:30:00.000Z'),
          },
          {
            _id: flightBooking2Id,
            flightId,
            status: 'CANCELLED',
            createdAt: new Date('2026-12-07T08:30:00.000Z'),
          },
        ]);
      }),
    };

    hotelBookingModel = {
      find: jest.fn<AnyFn>().mockImplementation((filter: any) => {
        if (filter?._id?.$in) {
          return mockFindChain([]);
        }
        return mockFindChain([
          {
            _id: hotelBooking1Id,
            hotelId,
            status: 'confirmed',
            createdAt: new Date('2026-12-06T11:30:00.000Z'),
          },
        ]);
      }),
    };

    flightModel = {
      find: jest.fn<AnyFn>().mockImplementation(() =>
        mockFindChain([{ _id: flightId, airlineId }]),
      ),
    };

    airlineModel = {
      find: jest.fn<AnyFn>().mockImplementation(() =>
        mockFindChain([{ _id: airlineId, name: 'EgyptAir', iataCode: 'MS' }]),
      ),
    };

    hotelModel = {
      find: jest.fn<AnyFn>().mockImplementation(() =>
        mockFindChain([{ _id: hotelId, name: 'Nile Ritz-Carlton', city: 'Cairo' }]),
      ),
    };

    fxService = {
      convert: jest.fn<AnyFn>().mockImplementation(async (amount: number, from: string, to: string) => {
        if (from === 'USD' && to === 'EGP') return amount * 50;
        return amount;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminAnalyticsService,
        { provide: getModelToken(Payment.name), useValue: paymentModel },
        { provide: getModelToken(Refund.name), useValue: refundModel },
        { provide: getModelToken(FlightBooking.name), useValue: flightBookingModel },
        { provide: getModelToken(Booking.name), useValue: hotelBookingModel },
        { provide: getModelToken(Flight.name), useValue: flightModel },
        { provide: getModelToken(Airline.name), useValue: airlineModel },
        { provide: getModelToken(Hotel.name), useValue: hotelModel },
        { provide: FxService, useValue: fxService },
      ],
    }).compile();

    service = module.get<AdminAnalyticsService>(AdminAnalyticsService);
  });

  it('computes cash-basis grossRevenue (Payment.status=succeeded by paidAt), excludes failed/pending and rollback refunds, and converts non-EGP via FxService', async () => {
    const res = await service.getAnalytics({
      from: '2026-12-01',
      to: '2026-12-31',
      providerType: 'all',
      page: 1,
      limit: 10,
    });

    expect(res.currency).toBe('EGP');
    expect(res.period).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(res.summary.totalBookings).toBe(3);
    expect(res.summary.confirmedBookings).toBe(2);
    expect(res.summary.cancelledBookings).toBe(1);
    expect(res.summary.grossRevenue).toBe(5000);
    expect(res.summary.refundedAmount).toBe(1000); // excludes 'Booking confirmation failed' rollback refunds
    expect(res.summary.netRevenue).toBe(4000);
    expect(res.byProvider.items[0]).toMatchObject({
      providerName: 'EgyptAir',
      providerType: 'airline',
      netRevenue: 3000,
    });
    expect(res.byProvider.items[1]).toMatchObject({
      providerName: 'Nile Ritz-Carlton',
      providerType: 'hotel',
      netRevenue: 1000,
    });
    expect(fxService.convert).toHaveBeenCalledWith(20, 'USD', 'EGP');

    // Verify exact DB-level cash-basis query predicates
    expect(paymentModel.find).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'succeeded',
        paidAt: {
          $gte: new Date('2026-12-01T00:00:00.000Z'),
          $lte: new Date('2026-12-31T23:59:59.999Z'),
        },
      }),
    );
    expect(refundModel.find).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'succeeded',
        createdAt: {
          $gte: new Date('2026-12-01T00:00:00.000Z'),
          $lte: new Date('2026-12-31T23:59:59.999Z'),
        },
        'policyApplied.reason': { $ne: 'Booking confirmation failed' },
      }),
    );

    // Verify daily time series covers all 31 days and matches totals
    expect(res.timeSeries).toHaveLength(31);
    const dec05 = res.timeSeries.find((d) => d.date === '2026-12-05');
    const dec08 = res.timeSeries.find((d) => d.date === '2026-12-08');
    expect(dec05).toEqual({ date: '2026-12-05', bookings: 1, grossRevenue: 4000, netRevenue: 4000 });
    expect(dec08).toEqual({ date: '2026-12-08', bookings: 0, grossRevenue: 0, netRevenue: -1000 });
  });

  it('rejects impossible calendar dates (2026-02-30), from > to, or span > 366 days with 400', async () => {
    await expect(service.getAnalytics({ from: '2026-02-30', to: '2026-03-01' })).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.getAnalytics({ from: '2026-12-20', to: '2026-12-10' })).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.getAnalytics({ from: '2025-01-01', to: '2026-12-31' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('paginates byProvider with max page size 10 and supports providerType filtering', async () => {
    const hotels = Array.from({ length: 12 }, (_, idx) => ({
      _id: new Types.ObjectId(),
      name: `Hotel ${idx + 1}`,
      city: 'Cairo',
    }));
    const hotelBookings = hotels.map((h) => ({
      _id: new Types.ObjectId(),
      hotelId: h._id,
      status: 'CONFIRMED',
      createdAt: new Date('2026-12-10T10:00:00.000Z'),
    }));
    const payments = hotelBookings.map((b, idx) => ({
      _id: new Types.ObjectId(),
      bookingType: 'hotel',
      bookingId: b._id,
      amount: (idx + 1) * 100,
      currency: 'EGP',
      status: 'succeeded',
      paidAt: new Date('2026-12-10T11:00:00.000Z'),
    }));

    paymentModel.find.mockReturnValue(mockFindChain(payments));
    refundModel.find.mockReturnValue(mockFindChain([]));
    hotelBookingModel.find.mockImplementation((filter: any) =>
      filter?._id?.$in ? mockFindChain([]) : mockFindChain(hotelBookings),
    );
    hotelModel.find.mockReturnValue(mockFindChain(hotels));

    const page2 = await service.getAnalytics({
      from: '2026-12-01',
      to: '2026-12-15',
      providerType: 'hotel',
      page: 2,
      limit: 50, // should be clamped to 10
    });

    expect(page2.byProvider.limit).toBe(10);
    expect(page2.byProvider.total).toBe(12);
    expect(page2.byProvider.totalPages).toBe(2);
    expect(page2.byProvider.items).toHaveLength(2);
    expect(page2.byProvider.items[0].providerName).toBe('Hotel 2');
    expect(page2.byProvider.items[1].providerName).toBe('Hotel 1');
    expect(flightBookingModel.find).not.toHaveBeenCalled();
  });

  it('resolves provider identity for refunds referencing bookings created outside the date window', async () => {
    const priorBookingId = new Types.ObjectId();
    paymentModel.find.mockReturnValue(mockFindChain([]));
    refundModel.find.mockReturnValue(
      mockFindChain([
        {
          _id: new Types.ObjectId(),
          bookingType: 'flight',
          bookingId: priorBookingId,
          amount: 500,
          currency: 'EGP',
          status: 'succeeded',
          createdAt: new Date('2026-12-12T10:00:00.000Z'),
          policyApplied: { reason: 'User cancellation' },
        },
      ]),
    );
    flightBookingModel.find.mockImplementation((filter: any) => {
      if (filter?._id?.$in) {
        return mockFindChain([{ _id: priorBookingId, flightId, status: 'CANCELLED' }]);
      }
      return mockFindChain([]);
    });
    hotelBookingModel.find.mockReturnValue(mockFindChain([]));

    const res = await service.getAnalytics({
      from: '2026-12-10',
      to: '2026-12-15',
      providerType: 'airline',
    });

    expect(res.summary.refundedAmount).toBe(500);
    expect(res.summary.netRevenue).toBe(-500);
    expect(res.byProvider.items[0]).toMatchObject({
      providerName: 'EgyptAir',
      refundedAmount: 500,
      netRevenue: -500,
    });
  });
});
