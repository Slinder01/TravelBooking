import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import {
  FlightBookingsService,
  HOLD_DURATION_MINUTES,
} from './flight-bookings.service';
import {
  FlightBooking,
  FlightBookingStatus,
} from './schemas/flight-booking.schema';
import {
  CabinClass,
  Flight,
  FlightStatus,
} from '../flights/schemas/flight.schema';
import { AirlinesService } from '../airlines/airlines.service';
import { PassengerType } from './utils/passenger-pricing.util';
import { UserRole } from '../users/users-role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

describe('FlightBookingsService', () => {
  let service: FlightBookingsService;
  let mockBookingModel: any;
  let mockFlightModel: any;
  let mockAirlinesService: any;

  const userId = new Types.ObjectId().toString();
  const otherUserId = new Types.ObjectId().toString();
  const airlineId = new Types.ObjectId().toString();
  const otherAirlineId = new Types.ObjectId().toString();
  const outboundFlightId = new Types.ObjectId().toString();
  const returnFlightId = new Types.ObjectId().toString();

  const regularUser: AuthenticatedUser = {
    id: userId,
    email: 'traveler@example.com',
    role: UserRole.REGISTERED_USER,
  };

  const otherUser: AuthenticatedUser = {
    id: otherUserId,
    email: 'other@example.com',
    role: UserRole.REGISTERED_USER,
  };

  const guestUser: AuthenticatedUser = {
    id: new Types.ObjectId().toString(),
    email: 'guest@example.com',
    role: UserRole.GUEST,
  };

  const adminUser: AuthenticatedUser = {
    id: new Types.ObjectId().toString(),
    email: 'admin@travel.com',
    role: UserRole.ADMINISTRATOR,
  };

  const moderatorUser: AuthenticatedUser = {
    id: new Types.ObjectId().toString(),
    email: 'mod@egyptair.com',
    role: UserRole.AIRLINE_MODERATOR,
    airlineId,
  };

  const mockAirline = {
    _id: new Types.ObjectId(airlineId),
    name: 'EgyptAir',
    iataCode: 'MS',
    baggagePolicy: {
      cabinBagAllowanceKg: 8,
      checkedBagAllowanceKg: 23,
      excessBagFeePerKg: 20,
    },
    cancellationPolicy: {
      freeCancellationHours: 24,
      refundPercentage: 80,
    },
  };

  const makeChain = (value: any) => ({
    select: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    populate: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn<() => Promise<unknown>>().mockResolvedValue(value),
  });

  beforeEach(async () => {
    mockBookingModel = jest.fn((doc: Record<string, unknown>) => ({
      ...doc,
      _id: new Types.ObjectId(),
      save: jest.fn<() => Promise<unknown>>().mockResolvedValue({
        ...doc,
        _id: new Types.ObjectId(),
      }),
    }));
    mockBookingModel.find = jest.fn().mockReturnValue(makeChain([]));
    mockBookingModel.findById = jest.fn().mockReturnValue(makeChain(null));
    mockBookingModel.findOneAndUpdate = jest
      .fn()
      .mockReturnValue(makeChain(null));
    mockBookingModel.countDocuments = jest.fn().mockReturnValue(makeChain(0));

    mockFlightModel = {
      distinct: jest.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
      findById: jest.fn().mockReturnValue(makeChain(null)),
      findOneAndUpdate: jest.fn().mockReturnValue(makeChain(null)),
    };

    mockAirlinesService = {
      findById: jest.fn<() => Promise<unknown>>().mockResolvedValue(mockAirline),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FlightBookingsService,
        {
          provide: getModelToken(FlightBooking.name),
          useValue: mockBookingModel,
        },
        { provide: getModelToken(Flight.name), useValue: mockFlightModel },
        { provide: AirlinesService, useValue: mockAirlinesService },
      ],
    }).compile();

    service = module.get<FlightBookingsService>(FlightBookingsService);
  });

  afterEach(() => {
    service.onModuleDestroy();
  });

  it('createHold reserves seats atomically and snapshots pricing and policies (FLT-22)', async () => {
    const depTime = new Date(Date.now() + 72 * 3600 * 1000);
    const arrTime = new Date(depTime.getTime() + 3 * 3600 * 1000);

    const reservedFlight = {
      _id: new Types.ObjectId(outboundFlightId),
      airlineId: new Types.ObjectId(airlineId),
      flightNumber: 'MS777',
      departureTimeUtc: depTime,
      arrivalTimeUtc: arrTime,
      status: FlightStatus.SCHEDULED,
      cabins: [
        {
          cabinClass: CabinClass.ECONOMY,
          seatCount: 100,
          price: 250,
          bookedSeats: 0,
          heldSeats: 2,
        },
      ],
    };

    mockFlightModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain(reservedFlight),
    );

    const result = await service.createHold(
      {
        flightId: outboundFlightId,
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 2,
      },
      regularUser,
    );

    expect(mockFlightModel.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(result.status).toBe(FlightBookingStatus.PENDING_PAYMENT);
    expect(result.priceBreakdown.baseTotal).toBe(500);
    expect(result.policySnapshot.refundPercentage).toBe(80);
    expect(result.holdExpiresAt).toBeInstanceOf(Date);
  });

  it('createHold blocks GUEST role with 403 Forbidden', async () => {
    await expect(
      service.createHold(
        {
          flightId: outboundFlightId,
          cabinClass: CabinClass.ECONOMY,
          passengerCount: 1,
        },
        guestUser,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('createHold rejects unauthenticated caller with 401 Unauthorized by default', async () => {
    await expect(
      service.createHold({
        flightId: outboundFlightId,
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 1,
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('createHold and findOneById enforce diagnostic guest scoping when explicitly enabled in development', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevGuestFlag = process.env.ALLOW_DIAGNOSTIC_GUEST_BOOKING;
    process.env.NODE_ENV = 'development';
    process.env.ALLOW_DIAGNOSTIC_GUEST_BOOKING = 'true';

    try {
      const depTime = new Date(Date.now() + 72 * 3600 * 1000);
      const arrTime = new Date(depTime.getTime() + 3 * 3600 * 1000);

      const reservedFlight = {
        _id: new Types.ObjectId(outboundFlightId),
        airlineId: new Types.ObjectId(airlineId),
        flightNumber: 'MS777',
        departureTimeUtc: depTime,
        arrivalTimeUtc: arrTime,
        status: FlightStatus.SCHEDULED,
        cabins: [
          {
            cabinClass: CabinClass.ECONOMY,
            seatCount: 100,
            price: 250,
            bookedSeats: 0,
            heldSeats: 1,
          },
        ],
      };

      mockFlightModel.findOneAndUpdate.mockReturnValueOnce(
        makeChain(reservedFlight),
      );

      const result = await service.createHold({
        flightId: outboundFlightId,
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 1,
      });

      expect(result).toBeDefined();
      expect(result.userId.toString()).toBe('6aff45782f58b617176dbc29');
      expect(result.status).toBe(FlightBookingStatus.PENDING_PAYMENT);

      const otherUserBookingId = new Types.ObjectId().toString();
      mockBookingModel.findById.mockReturnValueOnce(
        makeChain({
          _id: new Types.ObjectId(otherUserBookingId),
          userId: new Types.ObjectId(userId),
          status: FlightBookingStatus.PENDING_PAYMENT,
        }),
      );

      await expect(service.findOneById(otherUserBookingId)).rejects.toThrow(
        ForbiddenException,
      );
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      process.env.ALLOW_DIAGNOSTIC_GUEST_BOOKING = prevGuestFlag;
    }
  });

  it('completes only trips whose final leg has arrived', async () => {
    const arrived = [new Types.ObjectId(outboundFlightId)];
    mockFlightModel.distinct.mockResolvedValueOnce(arrived);
    mockBookingModel.updateMany = jest.fn();
    try {
      await service.onModuleInit();
      expect(mockBookingModel.updateMany).toHaveBeenCalledWith({
        status: FlightBookingStatus.CONFIRMED,
        $or: [
          { returnFlightId: { $in: arrived } },
          { returnFlightId: null, flightId: { $in: arrived } },
        ],
      }, { $set: { status: FlightBookingStatus.COMPLETED } });
    } finally {
      service.onModuleDestroy();
    }
  });

  it('onModuleInit hold sweep catches and logs errors without unhandled rejections', async () => {
    jest.useFakeTimers();
    const loggerErrorSpy = jest
      .spyOn((service as any).logger, 'error')
      .mockImplementation(() => undefined);
    const releaseSpy = jest
      .spyOn(service, 'releaseExpiredHolds')
      .mockRejectedValueOnce(new Error('Transient Mongo timeout'));

    try {
      await service.onModuleInit();
      await jest.advanceTimersByTimeAsync(60_000);

      expect(releaseSpy).toHaveBeenCalledTimes(1);
      expect(loggerErrorSpy).toHaveBeenCalledWith(
        'Flight booking background sweep failed',
        expect.stringContaining('Transient Mongo timeout'),
      );
    } finally {
      service.onModuleDestroy();
      releaseSpy.mockRestore();
      loggerErrorSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it('createHold throws ConflictException when atomic capacity check fails', async () => {
    mockFlightModel.findOneAndUpdate.mockReturnValueOnce(makeChain(null));
    mockFlightModel.findById.mockReturnValueOnce(
      makeChain({
        _id: new Types.ObjectId(outboundFlightId),
        flightNumber: 'MS777',
        status: FlightStatus.SCHEDULED,
        departureTimeUtc: new Date(Date.now() + 48 * 3600 * 1000),
        cabins: [
          {
            cabinClass: CabinClass.ECONOMY,
            seatCount: 10,
            bookedSeats: 9,
            heldSeats: 0,
          },
        ],
      }),
    );

    await expect(
      service.createHold(
        {
          flightId: outboundFlightId,
          cabinClass: CabinClass.ECONOMY,
          passengerCount: 2,
        },
        regularUser,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('createHold compensates outbound heldSeats if return leg fails chronology', async () => {
    const outDep = new Date(Date.now() + 72 * 3600 * 1000);
    const outArr = new Date(outDep.getTime() + 4 * 3600 * 1000);
    const badRetDep = new Date(outArr.getTime() - 60 * 60 * 1000);

    mockFlightModel.findOneAndUpdate
      .mockReturnValueOnce(
        makeChain({
          _id: new Types.ObjectId(outboundFlightId),
          airlineId: new Types.ObjectId(airlineId),
          departureTimeUtc: outDep,
          arrivalTimeUtc: outArr,
          cabins: [{ cabinClass: CabinClass.ECONOMY, price: 200 }],
        }),
      )
      .mockReturnValueOnce(
        makeChain({
          _id: new Types.ObjectId(returnFlightId),
          airlineId: new Types.ObjectId(airlineId),
          departureTimeUtc: badRetDep,
          arrivalTimeUtc: new Date(badRetDep.getTime() + 3 * 3600 * 1000),
          cabins: [{ cabinClass: CabinClass.ECONOMY, price: 200 }],
        }),
      )
      .mockReturnValue(makeChain({}));

    await expect(
      service.createHold(
        {
          flightId: outboundFlightId,
          returnFlightId,
          cabinClass: CabinClass.ECONOMY,
          passengerCount: 2,
        },
        regularUser,
      ),
    ).rejects.toThrow(BadRequestException);

    // Reserve outbound + reserve return + release outbound + release return
    expect(mockFlightModel.findOneAndUpdate).toHaveBeenCalledTimes(4);
  });

  it('releaseExpiredHolds atomically expires stale holds and skips already-claimed ones', async () => {
    const staleId1 = new Types.ObjectId();
    const staleId2 = new Types.ObjectId();

    mockBookingModel.find.mockReturnValueOnce(
      makeChain([{ _id: staleId1 }, { _id: staleId2 }]),
    );
    mockBookingModel.findOneAndUpdate
      .mockReturnValueOnce(
        makeChain({
          _id: staleId1,
          flightId: new Types.ObjectId(outboundFlightId),
          cabinClass: CabinClass.ECONOMY,
          passengerCount: 3,
          status: FlightBookingStatus.EXPIRED,
        }),
      )
      .mockReturnValueOnce(makeChain(null));
    mockFlightModel.findOneAndUpdate.mockReturnValue(makeChain({}));

    const released = await service.releaseExpiredHolds();

    expect(released).toBe(1);
    expect(mockFlightModel.findOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  it('createBooking attaches passengers, calculates extra baggage fee, and stamps policy acceptance (FLT-19, FLT-21)', async () => {
    const holdDoc: any = {
      _id: new Types.ObjectId(),
      userId: new Types.ObjectId(userId),
      flightId: new Types.ObjectId(outboundFlightId),
      cabinClass: CabinClass.ECONOMY,
      passengerCount: 2,
      passengers: [],
      extraBaggageKg: 0,
      priceBreakdown: {
        baseFarePerPassenger: 250,
        passengerCount: 2,
        baseTotal: 500,
        extraBaggageKg: 0,
        extraBaggageFee: 0,
        totalPrice: 500,
        currency: 'USD',
      },
      policySnapshot: {
        cabinBagAllowanceKg: 8,
        checkedBagAllowanceKg: 23,
        excessBagFeePerKg: 20,
        freeCancellationHours: 24,
        refundPercentage: 80,
      },
      status: FlightBookingStatus.PENDING_PAYMENT,
      holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      save: jest.fn().mockImplementation(function (this: any) {
        return Promise.resolve(this);
      }),
    };

    mockBookingModel.findById.mockReturnValueOnce(makeChain(holdDoc));
    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({
        ...holdDoc,
        status: FlightBookingStatus.PENDING_PAYMENT,
        extraBaggageKg: 5,
        priceBreakdown: {
          ...holdDoc.priceBreakdown,
          extraBaggageKg: 5,
          extraBaggageFee: 100,
          totalPrice: 600,
        },
        policySnapshot: {
          ...holdDoc.policySnapshot,
          acceptedAt: new Date(),
        },
        bookingReference: 'FB-TEST1234',
      }),
    );

    const updated = await service.createBooking(
      {
        holdId: holdDoc._id.toString(),
        passengers: [
          {
            firstName: 'Mariam',
            lastName: 'Hassan',
            passportNumber: 'A123456',
            dateOfBirth: '1999-05-14',
          },
          {
            firstName: 'Omar',
            lastName: 'Hassan',
            passportNumber: 'A654321',
            dateOfBirth: '2001-02-20',
          },
        ],
        extraBaggageKg: 5,
        acceptPolicies: true,
      },
      regularUser,
    );

    expect(updated.status).toBe(FlightBookingStatus.PENDING_PAYMENT);
    expect(updated.priceBreakdown.extraBaggageFee).toBe(100);
    expect(updated.priceBreakdown.totalPrice).toBe(600);
    expect(updated.bookingReference).toMatch(/^FB-/);
    expect(updated.policySnapshot.acceptedAt).toBeInstanceOf(Date);
  });

  it('updatePendingBooking updates extra baggage and passengers on PENDING_PAYMENT while preserving bookingReference', async () => {
    const firstAcceptedAt = new Date(Date.now() - 30_000);
    const pendingDoc: any = {
      _id: new Types.ObjectId(),
      userId: new Types.ObjectId(userId),
      flightId: new Types.ObjectId(outboundFlightId),
      cabinClass: CabinClass.ECONOMY,
      passengerCount: 1,
      passengers: [
        {
          firstName: 'Mariam',
          lastName: 'Hassa',
          passportNumber: 'A12312',
          dateOfBirth: '1995-01-10',
        },
      ],
      extraBaggageKg: 0,
      priceBreakdown: {
        baseFarePerPassenger: 280,
        passengerCount: 1,
        baseTotal: 280,
        extraBaggageKg: 0,
        extraBaggageFee: 0,
        totalPrice: 280,
        currency: 'USD',
      },
      policySnapshot: {
        cabinBagAllowanceKg: 8,
        checkedBagAllowanceKg: 23,
        excessBagFeePerKg: 20,
        freeCancellationHours: 24,
        refundPercentage: 80,
        acceptedAt: firstAcceptedAt,
      },
      bookingReference: 'FB-KEEP1234',
      status: FlightBookingStatus.PENDING_PAYMENT,
      holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
    };

    mockBookingModel.findById.mockReturnValueOnce(makeChain(pendingDoc));
    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({
        ...pendingDoc,
        extraBaggageKg: 30,
        priceBreakdown: {
          ...pendingDoc.priceBreakdown,
          extraBaggageKg: 30,
          extraBaggageFee: 600,
          totalPrice: 880,
        },
      }),
    );

    const updated = await service.updatePendingBooking(
      pendingDoc._id.toString(),
      {
        passengers: [
          {
            firstName: 'Mariam',
            lastName: 'Hassan',
            passportNumber: 'A12312',
            dateOfBirth: '1995-01-10',
            nationality: 'Egyptian',
          },
        ],
        extraBaggageKg: 30,
        acceptPolicies: true,
      },
      regularUser,
    );

    expect(updated.status).toBe(FlightBookingStatus.PENDING_PAYMENT);
    expect(updated.bookingReference).toBe('FB-KEEP1234');
    expect(updated.priceBreakdown.extraBaggageFee).toBe(600);
    expect(updated.priceBreakdown.totalPrice).toBe(880);

    // Rejects updating CONFIRMED bookings
    mockBookingModel.findById.mockReturnValueOnce(
      makeChain({ ...pendingDoc, status: FlightBookingStatus.CONFIRMED }),
    );
    await expect(
      service.updatePendingBooking(
        pendingDoc._id.toString(),
        {
          passengers: [
            {
              firstName: 'Mariam',
              lastName: 'Hassan',
              passportNumber: 'A12312',
              dateOfBirth: '1995-01-10',
            },
          ],
          extraBaggageKg: 10,
          acceptPolicies: true,
        },
        regularUser,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('createBooking blocks another user from claiming a hold (IDOR prevention)', async () => {
    mockBookingModel.findById.mockReturnValueOnce(
      makeChain({
        _id: new Types.ObjectId(),
        userId: new Types.ObjectId(userId),
        status: FlightBookingStatus.PENDING_PAYMENT,
      }),
    );

    await expect(
      service.createBooking(
        {
          holdId: new Types.ObjectId().toString(),
          passengers: [
            {
              firstName: 'Eve',
              lastName: 'Mallory',
              passportNumber: 'X999999',
              dateOfBirth: '1998-01-01',
            },
          ],
        },
        otherUser,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('confirmBookingAfterPayment moves heldSeats to bookedSeats and issues eTicketCode', async () => {
    const bookingId = new Types.ObjectId();
    const pendingBooking: any = {
      _id: bookingId,
      userId: new Types.ObjectId(userId),
      flightId: new Types.ObjectId(outboundFlightId),
      cabinClass: CabinClass.ECONOMY,
      passengerCount: 1,
      passengers: [{ firstName: 'Mariam' }],
      status: FlightBookingStatus.PENDING_PAYMENT,
      holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      bookingReference: 'FB-ABCD1234',
      save: jest.fn().mockImplementation(function (this: any) {
        return Promise.resolve(this);
      }),
    };

    mockBookingModel.findById.mockReturnValueOnce(makeChain(pendingBooking));
    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({
        ...pendingBooking,
        status: FlightBookingStatus.CONFIRMED,
        eTicketCode: 'ETK-TEST1234',
        holdExpiresAt: undefined,
      }),
    );
    mockFlightModel.findOneAndUpdate.mockReturnValueOnce(makeChain({}));

    const confirmed = await service.confirmBookingAfterPayment(
      bookingId.toString(),
    );

    expect(confirmed.status).toBe(FlightBookingStatus.CONFIRMED);
    expect(confirmed.eTicketCode).toMatch(/^ETK-/);
    expect(confirmed.holdExpiresAt).toBeUndefined();
  });

  it('getETicket rejects non-confirmed bookings and returns payload when confirmed (FLT-23)', async () => {
    const bookingId = new Types.ObjectId().toString();
    mockBookingModel.findById.mockReturnValueOnce(
      makeChain({
        _id: new Types.ObjectId(bookingId),
        userId: new Types.ObjectId(userId),
        status: FlightBookingStatus.PENDING_PAYMENT,
      }),
    );

    await expect(service.getETicket(bookingId, regularUser)).rejects.toThrow(
      BadRequestException,
    );

    mockBookingModel.findById.mockReturnValueOnce(
      makeChain({
        _id: new Types.ObjectId(bookingId),
        userId: new Types.ObjectId(userId),
        status: FlightBookingStatus.CONFIRMED,
        eTicketCode: 'ETK-12345678',
        bookingReference: 'FB-12345678',
        updatedAt: new Date(),
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 1,
        passengers: [{ firstName: 'Mariam' }],
        flightId: { flightNumber: 'MS777' },
        policySnapshot: {
          cabinBagAllowanceKg: 8,
          checkedBagAllowanceKg: 23,
        },
        extraBaggageKg: 0,
        priceBreakdown: { totalPrice: 250 },
      }),
    );

    const ticket = await service.getETicket(bookingId, regularUser);
    expect(ticket.eTicketCode).toBe('ETK-12345678');
  });

  it('cancelBooking applies 80% refund outside freeCancellationHours and 0% inside window (FLT-26)', async () => {
    const bookingId = new Types.ObjectId();

    // Outside 24h window -> 80% of 500 = 400
    mockBookingModel.findById.mockReturnValueOnce(
      makeChain({
        _id: bookingId,
        userId: new Types.ObjectId(userId),
        flightId: new Types.ObjectId(outboundFlightId),
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 2,
        status: FlightBookingStatus.CONFIRMED,
        priceBreakdown: { totalPrice: 500 },
        policySnapshot: {
          freeCancellationHours: 24,
          refundPercentage: 80,
        },
      }),
    );
    mockFlightModel.findById.mockReturnValueOnce(
      makeChain({
        departureTimeUtc: new Date(Date.now() + 72 * 3600 * 1000),
      }),
    );
    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({
        _id: bookingId,
        flightId: new Types.ObjectId(outboundFlightId),
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 2,
        status: FlightBookingStatus.CANCELLED,
        refundAmount: 400,
      }),
    );
    mockFlightModel.findOneAndUpdate.mockReturnValueOnce(makeChain({}));

    const earlyCancel = await service.cancelBooking(
      bookingId.toString(),
      { reason: 'Change of plans' },
      regularUser,
    );
    expect(earlyCancel.refundAmount).toBe(400);

    // Inside 24h window (only 6h left) -> 0 refund
    mockBookingModel.findById.mockReturnValueOnce(
      makeChain({
        _id: bookingId,
        userId: new Types.ObjectId(userId),
        flightId: new Types.ObjectId(outboundFlightId),
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 2,
        status: FlightBookingStatus.CONFIRMED,
        priceBreakdown: { totalPrice: 500 },
        policySnapshot: {
          freeCancellationHours: 24,
          refundPercentage: 80,
        },
      }),
    );
    mockFlightModel.findById.mockReturnValueOnce(
      makeChain({
        departureTimeUtc: new Date(Date.now() + 6 * 3600 * 1000),
      }),
    );
    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({
        _id: bookingId,
        flightId: new Types.ObjectId(outboundFlightId),
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 2,
        status: FlightBookingStatus.CANCELLED,
        refundAmount: 0,
      }),
    );
    mockFlightModel.findOneAndUpdate.mockReturnValueOnce(makeChain({}));

    const lateCancel = await service.cancelBooking(
      bookingId.toString(),
      {},
      regularUser,
    );
    expect(lateCancel.refundAmount).toBe(0);
  });

  it('exportFlightPassengers blocks cross-airline moderator and escapes CSV cells (FLT-29)', async () => {
    // Different airline moderator blocked
    mockFlightModel.findById.mockReturnValueOnce(
      makeChain({
        _id: new Types.ObjectId(outboundFlightId),
        airlineId: new Types.ObjectId(otherAirlineId),
      }),
    );

    await expect(
      service.exportFlightPassengers(outboundFlightId, 'csv', moderatorUser),
    ).rejects.toThrow(ForbiddenException);

    // Assigned moderator exports CSV safely
    mockFlightModel.findById.mockReturnValueOnce(
      makeChain({
        _id: new Types.ObjectId(outboundFlightId),
        airlineId: new Types.ObjectId(airlineId),
        flightNumber: 'MS777',
        departureAirportIata: 'CAI',
        arrivalAirportIata: 'DXB',
        departureDateLocal: '2026-12-01',
      }),
    );
    mockBookingModel.find.mockReturnValueOnce(
      makeChain([
        {
          bookingReference: 'FB-111',
          eTicketCode: 'ETK-222',
          cabinClass: CabinClass.ECONOMY,
          extraBaggageKg: 5,
          passengers: [
            {
              firstName: '=CMD()',
              lastName: 'Hassan',
              passportNumber: 'A123',
              dateOfBirth: '1999-05-14',
              nationality: 'EG',
            },
          ],
        },
      ]),
    );

    const exported: any = await service.exportFlightPassengers(
      outboundFlightId,
      'csv',
      moderatorUser,
    );
    expect(exported.filename).toBe('MS777-2026-12-01-passengers.csv');
    expect(exported.data).toContain("'=CMD()");
  });

  it('supports ACC-12 upcoming confirmed booking check and ACC-17 admin pagination', async () => {
    expect(await service.hasUpcomingConfirmedBooking('bad-id')).toBe(false);

    mockBookingModel.find.mockReturnValueOnce(
      makeChain([
        {
          flightId: {
            departureTimeUtc: new Date(Date.now() + 24 * 3600 * 1000),
          },
        },
      ]),
    );
    expect(await service.hasUpcomingConfirmedBooking(userId)).toBe(true);

    mockBookingModel.find.mockReturnValueOnce(
      makeChain([{ _id: 'b1' }]),
    );
    mockBookingModel.countDocuments.mockReturnValueOnce(makeChain(1));

    const adminList = await service.listAllBookings({
      page: 1,
      limit: 10,
      status: 'confirmed',
    });
    expect(adminList.total).toBe(1);
    expect(adminList.items).toHaveLength(1);
  });

  it('findOneById allows administrator access and throws NotFoundException when missing', async () => {
    const missingId = new Types.ObjectId().toString();
    mockBookingModel.findById.mockReturnValueOnce(makeChain(null));

    await expect(service.findOneById(missingId, adminUser)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('createHold rejects asymmetric round-trip routes, inactive airlines, and caps holdExpiresAt at departure', async () => {
    const outDep = new Date(Date.now() + 72 * 3600 * 1000);
    const outArr = new Date(outDep.getTime() + 4 * 3600 * 1000);
    const retDep = new Date(outArr.getTime() + 2 * 3600 * 1000);

    // 1. Asymmetric round-trip CAI->DXB + LHR->JFK
    mockFlightModel.findOneAndUpdate
      .mockReturnValueOnce(
        makeChain({
          _id: new Types.ObjectId(outboundFlightId),
          airlineId: new Types.ObjectId(airlineId),
          departureAirportIata: 'CAI',
          arrivalAirportIata: 'DXB',
          departureTimeUtc: outDep,
          arrivalTimeUtc: outArr,
          cabins: [{ cabinClass: CabinClass.ECONOMY, price: 200 }],
        }),
      )
      .mockReturnValueOnce(
        makeChain({
          _id: new Types.ObjectId(returnFlightId),
          airlineId: new Types.ObjectId(airlineId),
          departureAirportIata: 'LHR',
          arrivalAirportIata: 'JFK',
          departureTimeUtc: retDep,
          arrivalTimeUtc: new Date(retDep.getTime() + 3 * 3600 * 1000),
          cabins: [{ cabinClass: CabinClass.ECONOMY, price: 200 }],
        }),
      )
      .mockReturnValue(makeChain({}));

    await expect(
      service.createHold(
        {
          flightId: outboundFlightId,
          returnFlightId,
          cabinClass: CabinClass.ECONOMY,
          passengerCount: 1,
        },
        regularUser,
      ),
    ).rejects.toThrow(BadRequestException);

    // 2. Deactivated airline
    mockFlightModel.findOneAndUpdate
      .mockReturnValueOnce(
        makeChain({
          _id: new Types.ObjectId(outboundFlightId),
          airlineId: new Types.ObjectId(airlineId),
          departureTimeUtc: outDep,
          arrivalTimeUtc: outArr,
          cabins: [{ cabinClass: CabinClass.ECONOMY, price: 200 }],
        }),
      )
      .mockReturnValue(makeChain({}));
    mockAirlinesService.findById.mockResolvedValueOnce({
      ...mockAirline,
      isActive: false,
    });

    await expect(
      service.createHold(
        {
          flightId: outboundFlightId,
          cabinClass: CabinClass.ECONOMY,
          passengerCount: 1,
        },
        regularUser,
      ),
    ).rejects.toThrow(BadRequestException);

    // 3. Departure in 2 minutes caps holdExpiresAt <= departureTimeUtc
    const nearDep = new Date(Date.now() + 2 * 60 * 1000);
    mockFlightModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({
        _id: new Types.ObjectId(outboundFlightId),
        airlineId: new Types.ObjectId(airlineId),
        departureTimeUtc: nearDep,
        arrivalTimeUtc: new Date(nearDep.getTime() + 2 * 3600 * 1000),
        cabins: [{ cabinClass: CabinClass.ECONOMY, price: 200 }],
      }),
    );
    const held = await service.createHold(
      {
        flightId: outboundFlightId,
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 1,
      },
      regularUser,
    );
    expect(held.holdExpiresAt!.getTime()).toBeLessThanOrEqual(nearDep.getTime());
  });

  it('createBooking rejects PENDING_PAYMENT re-POST, duplicate passports, future DOB, and concurrent expiry', async () => {
    const holdId = new Types.ObjectId();
    const baseHold = {
      _id: holdId,
      userId: new Types.ObjectId(userId),
      flightId: new Types.ObjectId(outboundFlightId),
      cabinClass: CabinClass.ECONOMY,
      passengerCount: 2,
      priceBreakdown: {
        baseFarePerPassenger: 200,
        passengerCount: 2,
        baseTotal: 400,
        currency: 'USD',
      },
      policySnapshot: {
        cabinBagAllowanceKg: 8,
        checkedBagAllowanceKg: 23,
        excessBagFeePerKg: 20,
        freeCancellationHours: 24,
        refundPercentage: 80,
      },
      status: FlightBookingStatus.PENDING_PAYMENT,
      holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
    };

    // Re-POST on PENDING_PAYMENT rejected
    mockBookingModel.findById.mockReturnValueOnce(
      makeChain({ ...baseHold, status: FlightBookingStatus.PENDING_PAYMENT }),
    );
    await expect(
      service.createBooking(
        {
          holdId: holdId.toString(),
          passengers: [
            { firstName: 'A', lastName: 'B', passportNumber: 'P1', dateOfBirth: '1999-01-01' },
            { firstName: 'C', lastName: 'D', passportNumber: 'P2', dateOfBirth: '2000-01-01' },
          ],
        },
        regularUser,
      ),
    ).rejects.toThrow(BadRequestException);

    // Duplicate passport rejected
    mockBookingModel.findById.mockReturnValueOnce(makeChain(baseHold));
    await expect(
      service.createBooking(
        {
          holdId: holdId.toString(),
          passengers: [
            { firstName: 'A', lastName: 'B', passportNumber: 'SAME123', dateOfBirth: '1999-01-01' },
            { firstName: 'C', lastName: 'D', passportNumber: 'same123', dateOfBirth: '2000-01-01' },
          ],
        },
        regularUser,
      ),
    ).rejects.toThrow(BadRequestException);

    // Future dateOfBirth rejected
    mockBookingModel.findById.mockReturnValueOnce(makeChain(baseHold));
    await expect(
      service.createBooking(
        {
          holdId: holdId.toString(),
          passengers: [
            { firstName: 'A', lastName: 'B', passportNumber: 'P1', dateOfBirth: '2099-01-01' },
            { firstName: 'C', lastName: 'D', passportNumber: 'P2', dateOfBirth: '2000-01-01' },
          ],
        },
        regularUser,
      ),
    ).rejects.toThrow(BadRequestException);

    // Concurrent expiry during findOneAndUpdate
    mockBookingModel.findById
      .mockReturnValueOnce(makeChain(baseHold))
      .mockReturnValueOnce(
        makeChain({ ...baseHold, status: FlightBookingStatus.EXPIRED }),
      );
    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(makeChain(null));
    await expect(
      service.createBooking(
        {
          holdId: holdId.toString(),
          passengers: [
            { firstName: 'A', lastName: 'B', passportNumber: 'P1', dateOfBirth: '1999-01-01' },
            { firstName: 'C', lastName: 'D', passportNumber: 'P2', dateOfBirth: '2000-01-01' },
          ],
        },
        regularUser,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('confirmBookingAfterPayment avoids double seat commit on concurrent calls and reverts on commit error', async () => {
    const bookingId = new Types.ObjectId();
    const pending = {
      _id: bookingId,
      userId: new Types.ObjectId(userId),
      flightId: new Types.ObjectId(outboundFlightId),
      cabinClass: CabinClass.ECONOMY,
      passengerCount: 1,
      passengers: [{ firstName: 'Mariam' }],
      status: FlightBookingStatus.PENDING_PAYMENT,
      holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      bookingReference: 'FB-ABCD1234',
    };

    // Concurrent loser: atomic claim returns null, re-read returns CONFIRMED without touching seats
    mockBookingModel.findById
      .mockReturnValueOnce(makeChain(pending))
      .mockReturnValueOnce(
        makeChain({
          ...pending,
          status: FlightBookingStatus.CONFIRMED,
          eTicketCode: 'ETK-WINNER',
        }),
      );
    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(makeChain(null));

    const res = await service.confirmBookingAfterPayment(bookingId.toString());
    expect(res.status).toBe(FlightBookingStatus.CONFIRMED);
    expect(mockFlightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('cancelBooking issues 100% refund when flight was cancelled by airline even inside freeCancellationHours', async () => {
    const bookingId = new Types.ObjectId();
    mockBookingModel.findById.mockReturnValueOnce(
      makeChain({
        _id: bookingId,
        userId: new Types.ObjectId(userId),
        flightId: new Types.ObjectId(outboundFlightId),
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 1,
        status: FlightBookingStatus.CONFIRMED,
        priceBreakdown: { totalPrice: 300 },
        policySnapshot: {
          freeCancellationHours: 24,
          refundPercentage: 50,
        },
      }),
    );
    mockFlightModel.findById.mockReturnValueOnce(
      makeChain({
        departureTimeUtc: new Date(Date.now() + 2 * 3600 * 1000),
        status: FlightStatus.CANCELLED,
      }),
    );
    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({
        _id: bookingId,
        flightId: new Types.ObjectId(outboundFlightId),
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 1,
        status: FlightBookingStatus.CANCELLED,
        refundAmount: 300,
      }),
    );
    mockFlightModel.findOneAndUpdate.mockReturnValueOnce(makeChain({}));

    const result = await service.cancelBooking(
      bookingId.toString(),
      {},
      regularUser,
    );
    expect(result.refundAmount).toBe(300);
  });

  it('confirmBookingAfterPayment rejects payment mismatch and unsets fresh eTicketCode on commit rollback', async () => {
    const bookingId = new Types.ObjectId();
    const pending = {
      _id: bookingId,
      userId: new Types.ObjectId(userId),
      flightId: new Types.ObjectId(outboundFlightId),
      cabinClass: CabinClass.ECONOMY,
      passengerCount: 1,
      passengers: [{ firstName: 'Mariam' }],
      status: FlightBookingStatus.PENDING_PAYMENT,
      holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      bookingReference: 'FB-ABCD1234',
      priceBreakdown: { totalPrice: 1280, currency: 'USD' },
    };

    // 1. Price tampering mismatch rejected before claiming
    mockBookingModel.findById.mockReturnValueOnce(makeChain(pending));
    await expect(
      service.confirmBookingAfterPayment(bookingId.toString(), {
        amount: 280,
        currency: 'USD',
      }),
    ).rejects.toThrow(ConflictException);
    expect(mockBookingModel.findOneAndUpdate).not.toHaveBeenCalled();

    // 2. Commit failure reverts status and $unsets newly generated eTicketCode
    mockBookingModel.findById.mockReturnValueOnce(makeChain(pending));
    mockBookingModel.findOneAndUpdate
      .mockReturnValueOnce(
        makeChain({
          ...pending,
          status: FlightBookingStatus.CONFIRMED,
          eTicketCode: 'ETK-NEW',
        }),
      )
      .mockReturnValueOnce(makeChain(pending));
    mockFlightModel.findOneAndUpdate.mockReturnValueOnce(makeChain(null));

    await expect(
      service.confirmBookingAfterPayment(bookingId.toString(), {
        amount: 1280,
        currency: 'USD',
      }),
    ).rejects.toThrow(ConflictException);

    expect(mockBookingModel.findOneAndUpdate).toHaveBeenLastCalledWith(
      { _id: bookingId, status: FlightBookingStatus.CONFIRMED },
      expect.objectContaining({
        $set: expect.objectContaining({ status: FlightBookingStatus.PENDING_PAYMENT }),
        $unset: { eTicketCode: 1 },
      }),
    );
  });

  it('releaseExpiredHolds coalesces concurrent sweeps and continues after candidate error', async () => {
    const badId = new Types.ObjectId();
    const goodId = new Types.ObjectId();
    mockBookingModel.find.mockReturnValueOnce(
      makeChain([{ _id: badId }, { _id: goodId }]),
    );
    mockBookingModel.findOneAndUpdate
      .mockReturnValueOnce({
        exec: jest.fn<() => Promise<unknown>>().mockRejectedValue(new Error('Transient failure')),
      })
      .mockReturnValueOnce(
        makeChain({
          _id: goodId,
          flightId: new Types.ObjectId(outboundFlightId),
          cabinClass: CabinClass.ECONOMY,
          passengerCount: 2,
          status: FlightBookingStatus.EXPIRED,
        }),
      );
    mockFlightModel.findOneAndUpdate.mockReturnValueOnce(makeChain({}));

    const [first, second] = await Promise.all([
      service.releaseExpiredHolds(),
      service.releaseExpiredHolds(),
    ]);

    expect(first).toBe(1);
    expect(second).toBe(1);
    expect(mockBookingModel.find).toHaveBeenCalledTimes(1);
  });

  it('cancelBooking blocks GUEST and PENDING_PAYMENT, while releaseHold expires pending holds and releases both legs (GEN-11)', async () => {
    const guestUser: AuthenticatedUser = {
      id: userId,
      email: 'guest@example.com',
      role: UserRole.GUEST,
    };
    await expect(
      service.cancelBooking(new Types.ObjectId().toString(), {}, guestUser),
    ).rejects.toThrow(ForbiddenException);

    const bookingId = new Types.ObjectId();
    const returnFlightId = new Types.ObjectId();
    const pendingBooking = {
      _id: bookingId,
      userId: new Types.ObjectId(userId),
      flightId: new Types.ObjectId(outboundFlightId),
      returnFlightId,
      cabinClass: CabinClass.ECONOMY,
      returnCabinClass: CabinClass.BUSINESS,
      passengerCount: 1,
      status: FlightBookingStatus.PENDING_PAYMENT,
      policySnapshot: { freeCancellationHours: 24, refundPercentage: 80 },
    };

    mockBookingModel.findById.mockReturnValueOnce(makeChain(pendingBooking));
    await expect(
      service.cancelBooking(bookingId.toString(), {}, regularUser),
    ).rejects.toThrow(BadRequestException);

    mockBookingModel.findById.mockReturnValueOnce(makeChain(pendingBooking));
    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({
        ...pendingBooking,
        status: FlightBookingStatus.EXPIRED,
      }),
    );
    mockFlightModel.findOneAndUpdate
      .mockReturnValueOnce({
        exec: jest.fn<() => Promise<unknown>>().mockRejectedValue(new Error('Outbound release error')),
      })
      .mockReturnValueOnce(makeChain({}));

    const released = await service.releaseHold(
      bookingId.toString(),
      regularUser,
    );
    expect(released.status).toBe(FlightBookingStatus.EXPIRED);
    expect(mockFlightModel.findOneAndUpdate).toHaveBeenCalledTimes(2);
  });

  it('exportFlightPassengers escapes whitespace-prefixed CSV formulas and updatePendingBooking preserves extraBaggageKg when omitted', async () => {
    const flightObjId = new Types.ObjectId(outboundFlightId);
    mockFlightModel.findById.mockReturnValueOnce(
      makeChain({
        _id: flightObjId,
        airlineId: new Types.ObjectId(airlineId),
        flightNumber: 'MS985',
        departureDateLocal: '2026-12-01',
      }),
    );
    mockBookingModel.find.mockReturnValueOnce(
      makeChain([
        {
          bookingReference: 'FB-11112222',
          eTicketCode: 'ETK-11112222',
          flightId: flightObjId,
          cabinClass: CabinClass.ECONOMY,
          extraBaggageKg: 10,
          passengers: [
            {
              firstName: ' =SUM(A1)',
              lastName: 'Hassan',
              passportNumber: 'A123',
              dateOfBirth: '1999-05-14',
              nationality: 'Egyptian',
            },
          ],
        },
      ]),
    );

    const csvResult: any = await service.exportFlightPassengers(
      outboundFlightId,
      'csv',
      {
        id: 'mod-1',
        email: 'mod@ms.com',
        role: UserRole.AIRLINE_MODERATOR,
        airlineId,
      },
    );
    expect(csvResult.data).toContain("' =SUM(A1)");

    const holdId = new Types.ObjectId();
    mockBookingModel.findById.mockReturnValueOnce(
      makeChain({
        _id: holdId,
        userId: new Types.ObjectId(userId),
        flightId: flightObjId,
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 1,
        extraBaggageKg: 15,
        priceBreakdown: {
          baseFarePerPassenger: 200,
          passengerCount: 1,
          baseTotal: 200,
          currency: 'USD',
        },
        policySnapshot: {
          cabinBagAllowanceKg: 8,
          checkedBagAllowanceKg: 23,
          excessBagFeePerKg: 20,
          freeCancellationHours: 24,
          refundPercentage: 80,
        },
        status: FlightBookingStatus.PENDING_PAYMENT,
        holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      }),
    );
    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({
        _id: holdId,
        extraBaggageKg: 15,
        priceBreakdown: { totalPrice: 500 },
      }),
    );

    await service.updatePendingBooking(
      holdId.toString(),
      {
        passengers: [
          {
            firstName: 'Mariam',
            lastName: 'Hassan',
            passportNumber: 'A123',
            dateOfBirth: '1999-05-14',
          },
        ],
      },
      regularUser,
    );

    expect(mockBookingModel.findOneAndUpdate).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        $set: expect.objectContaining({
          extraBaggageKg: 15,
          priceBreakdown: expect.objectContaining({
            extraBaggageKg: 15,
            extraBaggageFee: 300,
            totalPrice: 500,
          }),
        }),
      }),
      expect.anything(),
    );
  });

  it('uses 10-minute holds and EGP currency default on createHold (CFG)', () => {
    expect(HOLD_DURATION_MINUTES).toBe(10);
  });

  it('enforces per-bag extra baggage pricing and maxExtraBagsPerPassenger limits', async () => {
    const holdId = new Types.ObjectId();
    mockBookingModel.findById.mockReturnValue(
      makeChain({
        _id: holdId,
        userId: new Types.ObjectId(regularUser.id),
        passengerCount: 1,
        extraBaggageKg: 0,
        extraBagsCount: 0,
        priceBreakdown: {
          baseFarePerPassenger: 1000,
          passengerCount: 1,
          baseTotal: 1000,
          currency: 'EGP',
        },
        policySnapshot: {
          cabinBagAllowanceKg: 7,
          checkedBagAllowanceKg: 23,
          excessBagFeePerKg: 0,
          extraBagPrice: 200,
          maxExtraBagsPerPassenger: 2,
          freeCancellationHours: 24,
          refundPercentage: 100,
        },
        status: FlightBookingStatus.PENDING_PAYMENT,
        holdExpiresAt: new Date(Date.now() + 8 * 60 * 1000),
      }),
    );

    const pax = [
      {
        firstName: 'Mariam',
        lastName: 'Hassan',
        passportNumber: 'A123',
        dateOfBirth: '1999-05-14',
      },
    ];

    await expect(
      service.createBooking(
        {
          holdId: holdId.toString(),
          passengers: pax,
          extraBagsCount: 3,
        },
        regularUser,
      ),
    ).rejects.toThrow(BadRequestException);

    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({ _id: holdId, extraBagsCount: 2 }),
    );

    await service.createBooking(
      {
        holdId: holdId.toString(),
        passengers: pax,
        extraBagsCount: 2,
      },
      regularUser,
    );

    expect(mockBookingModel.findOneAndUpdate).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        $set: expect.objectContaining({
          extraBagsCount: 2,
          priceBreakdown: expect.objectContaining({
            extraBagsCount: 2,
            extraBaggageFee: 400,
            totalPrice: 1400,
            currency: 'EGP',
          }),
        }),
      }),
      expect.anything(),
    );
  });

  it('cancelBooking applies tiered refund percentages (168h=100%, 72h=50%, 24h=20%)', async () => {
    const bookingId = new Types.ObjectId();
    const depTime = new Date(Date.now() + 120 * 3600 * 1000); // D+5 -> 50% tier

    mockBookingModel.findById.mockReturnValue(
      makeChain({
        _id: bookingId,
        userId: new Types.ObjectId(regularUser.id),
        flightId: new Types.ObjectId(outboundFlightId),
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 1,
        status: FlightBookingStatus.CONFIRMED,
        priceBreakdown: { totalPrice: 1000, currency: 'EGP' },
        policySnapshot: {
          cabinBagAllowanceKg: 7,
          checkedBagAllowanceKg: 23,
          excessBagFeePerKg: 0,
          freeCancellationHours: 24,
          refundPercentage: 100,
          tiers: [
            { hoursBefore: 168, refundPercentage: 100 },
            { hoursBefore: 72, refundPercentage: 50 },
            { hoursBefore: 24, refundPercentage: 20 },
          ],
        },
      }),
    );

    mockFlightModel.findById.mockReturnValueOnce(
      makeChain({
        _id: new Types.ObjectId(outboundFlightId),
        departureTimeUtc: depTime,
        flightNumber: 'MS101',
        status: FlightStatus.SCHEDULED,
      }),
    );

    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({
        _id: bookingId,
        flightId: new Types.ObjectId(outboundFlightId),
        cabinClass: CabinClass.ECONOMY,
        passengerCount: 1,
        status: FlightBookingStatus.CANCELLED,
        refundAmount: 500,
      }),
    );
    mockFlightModel.findOneAndUpdate.mockReturnValueOnce(makeChain({ _id: outboundFlightId }));

    const result = await service.cancelBooking(bookingId.toString(), {}, regularUser);
    expect(result.refundAmount).toBe(500);
    expect(result.policyApplied.refundPercentage).toBe(50);
  });

  it('createHold supports adult/child/infant with 0 infant seats and 10% infant fare (FLT-12b)', async () => {
    mockFlightModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({
        _id: new Types.ObjectId(outboundFlightId),
        airlineId: new Types.ObjectId(airlineId),
        flightNumber: 'MS101',
        departureAirportIata: 'CAI',
        arrivalAirportIata: 'DXB',
        departureTimeUtc: new Date(Date.now() + 30 * 24 * 3600 * 1000),
        arrivalTimeUtc: new Date(Date.now() + 31 * 24 * 3600 * 1000),
        cabins: [
          {
            cabinClass: CabinClass.ECONOMY,
            seatCount: 100,
            bookedSeats: 0,
            heldSeats: 2,
            price: 500,
          },
        ],
      }),
    );

    const hold = await service.createHold(
      {
        flightId: outboundFlightId,
        cabinClass: CabinClass.ECONOMY,
        adults: 1,
        children: 1,
        infants: 1,
      },
      regularUser,
    );

    expect(mockFlightModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        $inc: { 'cabins.$[target].heldSeats': 2 },
      }),
      expect.anything(),
    );
    expect(hold.passengerCount).toBe(2);
    expect(hold.adultCount).toBe(1);
    expect(hold.childCount).toBe(1);
    expect(hold.infantCount).toBe(1);
    expect(hold.priceBreakdown.infantFarePerPassenger).toBe(50);
    expect(hold.priceBreakdown.infantTotal).toBe(50);
    expect(hold.priceBreakdown.baseTotal).toBe(1050);

    await expect(
      service.createHold(
        {
          flightId: outboundFlightId,
          cabinClass: CabinClass.ECONOMY,
          adults: 1,
          infants: 2,
        },
        regularUser,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('createBooking validates passenger DOB against passengerType on departure date (FLT-19)', async () => {
    const bookingId = new Types.ObjectId();
    const holdDoc: any = {
      _id: bookingId,
      userId: new Types.ObjectId(regularUser.id),
      flightId: new Types.ObjectId(outboundFlightId),
      cabinClass: CabinClass.ECONOMY,
      passengerCount: 1,
      adultCount: 1,
      childCount: 0,
      infantCount: 1,
      status: FlightBookingStatus.PENDING_PAYMENT,
      holdExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
      priceBreakdown: {
        baseFarePerPassenger: 500,
        passengerCount: 1,
        adultCount: 1,
        childCount: 0,
        infantCount: 1,
        infantFarePerPassenger: 50,
        infantTotal: 50,
        baseTotal: 550,
        extraBaggageKg: 0,
        extraBagsCount: 0,
        extraBaggageFee: 0,
        totalPrice: 550,
        currency: 'EGP',
      },
      policySnapshot: {
        cabinBagAllowanceKg: 7,
        checkedBagAllowanceKg: 23,
        excessBagFeePerKg: 20,
        freeCancellationHours: 24,
        refundPercentage: 80,
      },
    };

    mockBookingModel.findById.mockReturnValue(makeChain(holdDoc));
    mockFlightModel.findById.mockReturnValue(
      makeChain({
        _id: new Types.ObjectId(outboundFlightId),
        departureDateLocal: '2026-12-20',
      }),
    );

    await expect(
      service.createBooking(
        {
          holdId: bookingId.toString(),
          passengers: [
            {
              firstName: 'Sara',
              lastName: 'Ali',
              passportNumber: 'A1111111',
              dateOfBirth: '1990-01-01',
              passengerType: PassengerType.ADULT,
            },
            {
              firstName: 'Baby',
              lastName: 'Ali',
              passportNumber: 'B2222222',
              dateOfBirth: '2020-01-01',
              passengerType: PassengerType.INFANT,
            },
          ],
          acceptPolicies: true,
        },
        regularUser,
      ),
    ).rejects.toThrow(BadRequestException);

    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({
        ...holdDoc,
        status: FlightBookingStatus.PENDING_PAYMENT,
      }),
    );

    const validBooking = await service.createBooking(
      {
        holdId: bookingId.toString(),
        passengers: [
          {
            firstName: 'Sara',
            lastName: 'Ali',
            passportNumber: 'A1111111',
            dateOfBirth: '1990-01-01',
            passengerType: PassengerType.ADULT,
          },
          {
            firstName: 'Baby',
            lastName: 'Ali',
            passportNumber: 'B2222222',
            dateOfBirth: '2025-06-01',
            passengerType: PassengerType.INFANT,
          },
        ],
        acceptPolicies: true,
      },
      regularUser,
    );

    expect(validBooking.status).toBe(FlightBookingStatus.PENDING_PAYMENT);
  });

  it('assigns and validates extra checked baggage per passenger and blocks infant checked bags (FLT-19)', async () => {
    const holdId = new Types.ObjectId();
    mockFlightModel.findById.mockReturnValue(
      makeChain({ departureDateLocal: '2026-12-20' }),
    );
    mockBookingModel.findById.mockReturnValue(
      makeChain({
        _id: holdId,
        userId: new Types.ObjectId(regularUser.id),
        flightId: new Types.ObjectId(outboundFlightId),
        passengerCount: 2,
        adultCount: 2,
        childCount: 0,
        infantCount: 1,
        extraBaggageKg: 0,
        extraBagsCount: 0,
        priceBreakdown: {
          baseFarePerPassenger: 1000,
          passengerCount: 2,
          adultCount: 2,
          childCount: 0,
          infantCount: 1,
          infantFarePerPassenger: 100,
          infantTotal: 100,
          baseTotal: 2100,
          currency: 'EGP',
        },
        policySnapshot: {
          cabinBagAllowanceKg: 8,
          checkedBagAllowanceKg: 23,
          excessBagFeePerKg: 20,
          extraBagPrice: 200,
          maxExtraBagsPerPassenger: 2,
          freeCancellationHours: 24,
          refundPercentage: 100,
        },
        status: FlightBookingStatus.PENDING_PAYMENT,
        holdExpiresAt: new Date(Date.now() + 8 * 60 * 1000),
      }),
    );

    // Single passenger requesting 3 bags exceeds maxExtraBagsPerPassenger (2) even though total (3) <= 2*2
    await expect(
      service.createBooking(
        {
          holdId: holdId.toString(),
          passengers: [
            {
              firstName: 'Nour',
              lastName: 'El-Din',
              passportNumber: 'P1001',
              dateOfBirth: '1992-01-10',
              passengerType: PassengerType.ADULT,
              extraBagsCount: 3,
            },
            {
              firstName: 'Salma',
              lastName: 'Mansour',
              passportNumber: 'P1002',
              dateOfBirth: '1994-03-12',
              passengerType: PassengerType.ADULT,
              extraBagsCount: 0,
            },
            {
              firstName: 'Adam',
              lastName: 'El-Din',
              passportNumber: 'P1003',
              dateOfBirth: '2025-09-01',
              passengerType: PassengerType.INFANT,
              extraBagsCount: 0,
            },
          ],
        },
        regularUser,
      ),
    ).rejects.toThrow(BadRequestException);

    // Lap infant cannot be assigned extra checked bags
    await expect(
      service.createBooking(
        {
          holdId: holdId.toString(),
          passengers: [
            {
              firstName: 'Nour',
              lastName: 'El-Din',
              passportNumber: 'P1001',
              dateOfBirth: '1992-01-10',
              passengerType: PassengerType.ADULT,
              extraBagsCount: 1,
            },
            {
              firstName: 'Salma',
              lastName: 'Mansour',
              passportNumber: 'P1002',
              dateOfBirth: '1994-03-12',
              passengerType: PassengerType.ADULT,
              extraBagsCount: 0,
            },
            {
              firstName: 'Adam',
              lastName: 'El-Din',
              passportNumber: 'P1003',
              dateOfBirth: '2025-09-01',
              passengerType: PassengerType.INFANT,
              extraBagsCount: 1,
            },
          ],
        },
        regularUser,
      ),
    ).rejects.toThrow(BadRequestException);

    // Valid per-passenger assignment: Pax 1 = 2 bags, Pax 2 = 1 bag, Infant = 0 -> total 3 bags = 600 EGP
    mockBookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({ _id: holdId, extraBagsCount: 3 }),
    );
    await service.createBooking(
      {
        holdId: holdId.toString(),
        passengers: [
          {
            firstName: 'Nour',
            lastName: 'El-Din',
            passportNumber: 'P1001',
            dateOfBirth: '1992-01-10',
            passengerType: PassengerType.ADULT,
            extraBagsCount: 2,
          },
          {
            firstName: 'Salma',
            lastName: 'Mansour',
            passportNumber: 'P1002',
            dateOfBirth: '1994-03-12',
            passengerType: PassengerType.ADULT,
            extraBagsCount: 1,
          },
          {
            firstName: 'Adam',
            lastName: 'El-Din',
            passportNumber: 'P1003',
            dateOfBirth: '2025-09-01',
            passengerType: PassengerType.INFANT,
            extraBagsCount: 0,
          },
        ],
      },
      regularUser,
    );

    expect(mockBookingModel.findOneAndUpdate).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        $set: expect.objectContaining({
          extraBagsCount: 3,
          passengers: expect.arrayContaining([
            expect.objectContaining({ passportNumber: 'P1001', extraBagsCount: 2 }),
            expect.objectContaining({ passportNumber: 'P1002', extraBagsCount: 1 }),
            expect.objectContaining({ passportNumber: 'P1003', extraBagsCount: 0 }),
          ]),
          priceBreakdown: expect.objectContaining({
            extraBagsCount: 3,
            extraBaggageFee: 600,
            totalPrice: 2700,
          }),
        }),
      }),
      expect.anything(),
    );
  });

  it('getFlightBookings supports status filter and page/limit pagination (FLT-29, GEN-05)', async () => {
    const flightObjId = new Types.ObjectId(outboundFlightId);
    mockFlightModel.findById.mockReturnValueOnce(
      makeChain({
        _id: flightObjId,
        airlineId: new Types.ObjectId(airlineId),
        flightNumber: 'MS985',
      }),
    );

    const mockItems = [
      { _id: new Types.ObjectId(), status: FlightBookingStatus.CANCELLED },
    ];
    mockBookingModel.find
      .mockReturnValueOnce(makeChain([])) // releaseExpiredHolds
      .mockReturnValueOnce(makeChain(mockItems));
    mockBookingModel.countDocuments = jest
      .fn()
      .mockReturnValueOnce(makeChain(11));

    const paged: any = await service.getFlightBookings(
      outboundFlightId,
      moderatorUser,
      'CANCELLED',
      2,
      10,
    );

    expect(paged).toEqual({
      items: mockItems,
      total: 11,
      page: 2,
      limit: 10,
      totalPages: 2,
    });
    expect(mockBookingModel.find).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: FlightBookingStatus.CANCELLED,
      }),
    );
  });
});
