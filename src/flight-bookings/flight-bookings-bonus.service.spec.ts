import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { FlightBookingsService } from './flight-bookings.service';
import {
  FlightBooking,
  FlightBookingStatus,
} from './schemas/flight-booking.schema';
import {
  CabinClass,
  Flight,
  FlightStatus,
} from '../flights/schemas/flight.schema';
import { FlightsService } from '../flights/flights.service';
import { FlightSettlementService } from '../flights/flight-settlement.service';
import { AirlinesService } from '../airlines/airlines.service';
import { AirportsService } from '../airports/airports.service';
import { PaymentsService } from '../payments/payments.service';
import { Payment } from '../payments/schemas/payment.schema';
import { Refund } from '../payments/schemas/refund.schema';
import { PolicyAcceptance } from '../payments/schemas/policy-acceptance.schema';
import { PassengerType } from './utils/passenger-pricing.util';
import { UserRole } from '../users/users-role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import {
  generateCabinSeatMap,
  isValidSeatForCabin,
} from './seat-map.util';

describe('FLT-28 Seat Selection', () => {
  let service: FlightBookingsService;
  let flightsService: FlightsService;
  let bookingModel: any;
  let flightModel: any;

  const userId = new Types.ObjectId().toString();
  const airlineId = new Types.ObjectId().toString();
  const bookingId = new Types.ObjectId().toString();
  const emptyPaxBookingId = new Types.ObjectId().toString();
  const expiredHoldBookingId = new Types.ObjectId().toString();
  const outboundFlightId = new Types.ObjectId().toString();
  const returnFlightId = new Types.ObjectId().toString();

  const user: AuthenticatedUser = {
    id: userId,
    email: 'traveler@voya.test',
    role: UserRole.REGISTERED_USER,
  };

  const moderatorUser: AuthenticatedUser = {
    id: new Types.ObjectId().toString(),
    email: 'mod@egyptair.test',
    role: UserRole.AIRLINE_MODERATOR,
    airlineId,
  };

  const makeChain = (value: unknown) => {
    const chain = Object.assign(Promise.resolve(value), {
      select: jest.fn(),
      sort: jest.fn(),
      skip: jest.fn(),
      limit: jest.fn(),
      populate: jest.fn(),
      lean: jest.fn(),
      exec: jest.fn<() => Promise<unknown>>().mockResolvedValue(value),
    });
    chain.select.mockReturnValue(chain);
    chain.sort.mockReturnValue(chain);
    chain.skip.mockReturnValue(chain);
    chain.limit.mockReturnValue(chain);
    chain.populate.mockReturnValue(chain);
    chain.lean.mockReturnValue(chain);
    return chain;
  };

  const makeFutureFlight = (overrides: Record<string, unknown> = {}) => ({
    _id: new Types.ObjectId(outboundFlightId),
    airlineId: new Types.ObjectId(airlineId),
    flightNumber: 'MS777',
    departureAirportIata: 'CAI',
    arrivalAirportIata: 'LHR',
    departureDateLocal: '2029-06-15',
    departureTimeUtc: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    arrivalTimeUtc: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 5 * 3600 * 1000),
    status: FlightStatus.SCHEDULED,
    cabins: [
      {
        cabinClass: CabinClass.ECONOMY,
        seatCount: 60,
        price: 5000,
        freeBaggageBags: 1,
        baggageMaxWeightKg: 23,
        bookedSeats: 2,
        heldSeats: 0,
        takenSeats: ['31A'],
      },
    ],
    ...overrides,
  });

  const makeActiveBooking = (overrides: Record<string, unknown> = {}) => ({
    _id: new Types.ObjectId(bookingId),
    userId: new Types.ObjectId(userId),
    flightId: new Types.ObjectId(outboundFlightId),
    cabinClass: CabinClass.ECONOMY,
    passengerCount: 1,
    adultCount: 1,
    childCount: 0,
    infantCount: 1,
    passengers: [
      {
        firstName: 'Nadia',
        lastName: 'Hassan',
        passportNumber: 'A12345678',
        dateOfBirth: '1992-04-12',
        passengerType: PassengerType.ADULT,
        extraBagsCount: 0,
        extraBaggageKg: 0,
        seatNumber: '31A',
      },
      {
        firstName: 'Youssef',
        lastName: 'Hassan',
        passportNumber: 'B98765432',
        dateOfBirth: '2028-11-01',
        passengerType: PassengerType.INFANT,
        extraBagsCount: 0,
        extraBaggageKg: 0,
      },
    ],
    extraBaggageKg: 0,
    extraBagsCount: 0,
    priceBreakdown: {
      baseFarePerPassenger: 5000,
      passengerCount: 1,
      adultCount: 1,
      childCount: 0,
      infantCount: 1,
      infantFarePerPassenger: 500,
      infantTotal: 500,
      baseTotal: 5500,
      extraBaggageKg: 0,
      extraBagsCount: 0,
      extraBaggageFee: 0,
      totalPrice: 5500,
      currency: 'EGP',
    },
    policySnapshot: {
      cabinBagAllowanceKg: 8,
      checkedBagAllowanceKg: 23,
      excessBagFeePerKg: 25,
      extraBagPrice: null,
      maxExtraBagsPerPassenger: 2,
      freeCancellationHours: 24,
      refundPercentage: 80,
      tiers: [],
    },
    status: FlightBookingStatus.PENDING_PAYMENT,
    holdExpiresAt: new Date(Date.now() + 8 * 60 * 1000),
    bookingReference: 'FB-TEST01',
    __v: 0,
    ...overrides,
  });

  beforeEach(async () => {
    bookingModel = jest.fn((doc: Record<string, unknown>) => ({
      ...doc,
      _id: new Types.ObjectId(),
      save: jest.fn<() => Promise<unknown>>().mockResolvedValue(doc),
    }));
    bookingModel.find = jest.fn().mockReturnValue(makeChain([]));
    bookingModel.findById = jest.fn().mockReturnValue(makeChain(null));
    bookingModel.findOneAndUpdate = jest.fn().mockReturnValue(makeChain(null));
    bookingModel.countDocuments = jest.fn().mockReturnValue(makeChain(0));

    flightModel = {
      distinct: jest.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
      findById: jest.fn().mockReturnValue(makeChain(null)),
      findOneAndUpdate: jest.fn().mockReturnValue(makeChain(null)),
      updateOne: jest.fn().mockReturnValue(makeChain({ modifiedCount: 1 })),
    };

    const mockAirlinesService = {
      findById: jest.fn<() => Promise<unknown>>().mockResolvedValue({
        _id: new Types.ObjectId(airlineId),
        name: 'EgyptAir',
        iataCode: 'MS',
        isActive: true,
        baggagePolicy: {
          cabinBagAllowanceKg: 8,
          checkedBagAllowanceKg: 23,
          excessBagFeePerKg: 25,
        },
        cancellationPolicy: {
          freeCancellationHours: 24,
          refundPercentage: 80,
        },
      }),
    };

    const mockAirportsService = {
      findByIataCode: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FlightBookingsService,
        FlightsService,
        { provide: getModelToken(FlightBooking.name), useValue: bookingModel },
        { provide: getModelToken(Flight.name), useValue: flightModel },
        { provide: AirlinesService, useValue: mockAirlinesService },
        { provide: AirportsService, useValue: mockAirportsService },
      ],
    }).compile();

    service = module.get<FlightBookingsService>(FlightBookingsService);
    flightsService = module.get<FlightsService>(FlightsService);
  });

  it('generates exact seatCount seats in deterministic cabin row block (Economy starts row 31)', () => {
    const map = generateCabinSeatMap(CabinClass.ECONOMY, 60, ['31A']);
    const flat = map.rows.flatMap((r) => r.seats);
    expect(flat).toHaveLength(60);
    expect(map.columns).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(map.aisleAfterIndices).toEqual([2]);
    expect(flat[0].seatNumber).toBe('31A');
    expect(flat[0].occupied).toBe(true);
    expect(flat[59].seatNumber).toBe('40F');
    expect(flat[59].occupied).toBe(false);

    const firstMap = generateCabinSeatMap(CabinClass.FIRST, 8, ['1D']);
    expect(firstMap.columns).toEqual(['A', 'D', 'G', 'K']);
    expect(firstMap.aisleAfterIndices).toEqual([0, 2]);
    expect(firstMap.rows[0].rowNumber).toBe(1);
    expect(firstMap.rows.flatMap((r) => r.seats)).toHaveLength(8);

    const bizMap = generateCabinSeatMap(CabinClass.BUSINESS, 12, []);
    expect(bizMap.columns).toEqual(['A', 'C', 'D', 'F']);
    expect(bizMap.aisleAfterIndices).toEqual([1]);
    expect(bizMap.rows[0].rowNumber).toBe(11);

    const premMap = generateCabinSeatMap(CabinClass.PREMIUM_ECONOMY, 18, []);
    expect(premMap.rows[0].rowNumber).toBe(21);

    expect(isValidSeatForCabin(CabinClass.ECONOMY, 60, '40F')).toBe(true);
    expect(isValidSeatForCabin(CabinClass.ECONOMY, 30, '40F')).toBe(false);
    expect(isValidSeatForCabin(CabinClass.ECONOMY, 60, '30A')).toBe(false);
  });

  it('rejects infant seat assignment (400), empty passengers array (400), expired hold (400), and concurrent seat race (409)', async () => {
    const activeBooking = makeActiveBooking();
    const emptyPaxBooking = makeActiveBooking({
      _id: new Types.ObjectId(emptyPaxBookingId),
      passengers: [],
    });
    const expiredBooking = makeActiveBooking({
      _id: new Types.ObjectId(expiredHoldBookingId),
      holdExpiresAt: new Date(Date.now() - 60_000),
    });
    const flight = makeFutureFlight();

    bookingModel.findById.mockImplementation((id: string) => {
      if (id === emptyPaxBookingId) return makeChain(emptyPaxBooking);
      if (id === expiredHoldBookingId) return makeChain(expiredBooking);
      return makeChain(activeBooking);
    });
    flightModel.findById.mockReturnValue(makeChain(flight));

    // 1. Infant seat assignment -> 400
    await expect(
      service.selectSeats(
        bookingId,
        { assignments: [{ passengerIndex: 1, seatNumber: '31B' }] },
        user,
      ),
    ).rejects.toThrow(BadRequestException);

    // 2. Empty passengers array -> 400
    await expect(
      service.selectSeats(
        emptyPaxBookingId,
        { assignments: [{ passengerIndex: 0, seatNumber: '31B' }] },
        user,
      ),
    ).rejects.toThrow(BadRequestException);

    // 3. Expired hold -> 400
    await expect(
      service.selectSeats(
        expiredHoldBookingId,
        { assignments: [{ passengerIndex: 0, seatNumber: '31B' }] },
        user,
      ),
    ).rejects.toThrow(BadRequestException);

    // 4. Concurrent seat race on Flight -> 409
    flightModel.findOneAndUpdate.mockReturnValueOnce(makeChain(null));
    await expect(
      service.selectSeats(
        bookingId,
        { assignments: [{ passengerIndex: 0, seatNumber: '31B' }] },
        user,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rolls back newly claimed Flight takenSeats when concurrent same-booking CAS update fails (409)', async () => {
    const activeBooking = makeActiveBooking();
    const flight = makeFutureFlight();

    bookingModel.findById.mockReturnValue(makeChain(activeBooking));
    flightModel.findById.mockReturnValue(makeChain(flight));
    // Step A succeeds: claims '31C' on Flight
    flightModel.findOneAndUpdate.mockReturnValueOnce(makeChain(flight));
    // Step B fails: concurrent update on FlightBooking caused CAS miss
    bookingModel.findOneAndUpdate.mockReturnValueOnce(makeChain(null));

    await expect(
      service.selectSeats(
        bookingId,
        { assignments: [{ passengerIndex: 0, seatNumber: '31C' }] },
        user,
      ),
    ).rejects.toThrow(ConflictException);

    expect(flightModel.updateOne).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        $pullAll: { 'cabins.$[c].takenSeats': ['31C'] },
      }),
      expect.anything(),
    );
  });

  it('preserves existing seatNumber in submitBookingDetails, releases takenSeats on cascadeCancel, and blocks updateCabin shrink below occupied seat', async () => {
    // 1. submitBookingDetails (via updatePendingBooking) preserves seatNumber '31A' when passenger edits passport
    const existingBooking = makeActiveBooking({
      passengerCount: 1,
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      passengers: [
        {
          firstName: 'Nadia',
          lastName: 'Hassan',
          passportNumber: 'A12345678',
          dateOfBirth: '1992-04-12',
          passengerType: PassengerType.ADULT,
          extraBagsCount: 0,
          extraBaggageKg: 0,
          seatNumber: '31A',
          returnSeatNumber: '32B',
        },
      ],
    });
    const flight = makeFutureFlight();

    bookingModel.findById.mockReturnValueOnce(makeChain(existingBooking));
    flightModel.findById.mockReturnValueOnce(makeChain(flight));
    bookingModel.findOneAndUpdate.mockImplementationOnce(
      (_filter: unknown, update: { $set: { passengers: Array<{ seatNumber?: string; returnSeatNumber?: string }> } }) =>
        makeChain({
          ...existingBooking,
          passengers: update.$set.passengers,
        }),
    );

    const edited = await service.updatePendingBooking(
      bookingId,
      {
        passengers: [
          {
            firstName: 'Nadia',
            lastName: 'Hassan',
            passportNumber: 'P99999999',
            dateOfBirth: '1992-04-12',
            passengerType: PassengerType.ADULT,
          },
        ],
        acceptPolicies: true,
      },
      user,
    );

    expect(edited.passengers[0].passportNumber).toBe('P99999999');
    expect(edited.passengers[0].seatNumber).toBe('31A');
    expect(edited.passengers[0].returnSeatNumber).toBe('32B');

    // 2. cascadeCancelFlightBookings pulls returnSeatNumber from surviving leg takenSeats
    const cancelledFlightDoc = {
      ...flight,
      status: FlightStatus.CANCELLED,
    };
    const roundTripBooking = makeActiveBooking({
      status: FlightBookingStatus.CONFIRMED,
      flightId: new Types.ObjectId(outboundFlightId),
      returnFlightId: new Types.ObjectId(returnFlightId),
      cabinClass: CabinClass.ECONOMY,
      returnCabinClass: CabinClass.ECONOMY,
      passengers: [
        {
          firstName: 'Nadia',
          lastName: 'Hassan',
          passportNumber: 'A12345678',
          dateOfBirth: '1992-04-12',
          passengerType: PassengerType.ADULT,
          seatNumber: '31A',
          returnSeatNumber: '34C',
        },
      ],
    });

    flightModel.findById.mockReturnValueOnce(makeChain(flight));
    flightModel.findOneAndUpdate
      .mockReturnValueOnce(makeChain(cancelledFlightDoc)) // mark flight Cancelled
      .mockReturnValueOnce(makeChain(cancelledFlightDoc)) // release outbound seats
      .mockReturnValueOnce(makeChain(cancelledFlightDoc)); // release return seats
    bookingModel.find.mockReturnValueOnce(makeChain([roundTripBooking]));
    bookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({ ...roundTripBooking, status: FlightBookingStatus.CANCELLED }),
    );

    await flightsService.cancelFlight(outboundFlightId, moderatorUser);

    expect(flightModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: new Types.ObjectId(returnFlightId),
      }),
      expect.objectContaining({
        $pullAll: { 'cabins.$[target].takenSeats': ['34C'] },
      }),
      expect.anything(),
    );

    // 3. updateCabin rejects reducing Economy seatCount from 60 to 30 when '40F' is in takenSeats
    const flightWithSeat40F = makeFutureFlight({
      cabins: [
        {
          cabinClass: CabinClass.ECONOMY,
          seatCount: 60,
          price: 5000,
          freeBaggageBags: 1,
          baggageMaxWeightKg: 23,
          bookedSeats: 1,
          heldSeats: 0,
          takenSeats: ['40F'],
        },
      ],
    });
    flightModel.findById.mockReturnValueOnce(makeChain(flightWithSeat40F));

    await expect(
      flightsService.updateCabin(
        outboundFlightId,
        'Economy',
        { seatCount: 30 },
        moderatorUser,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('swaps seats atomically, clears with null, compensates outbound on return conflict, and serves GET seat-map', async () => {
    const activeBooking = makeActiveBooking({
      passengerCount: 2,
      adultCount: 2,
      infantCount: 0,
      passengers: [
        {
          firstName: 'Nadia',
          lastName: 'Hassan',
          passportNumber: 'A12345678',
          dateOfBirth: '1992-04-12',
          passengerType: PassengerType.ADULT,
          seatNumber: '31A',
        },
        {
          firstName: 'Omar',
          lastName: 'Hassan',
          passportNumber: 'A87654321',
          dateOfBirth: '1990-01-01',
          passengerType: PassengerType.ADULT,
          seatNumber: '31B',
        },
      ],
    });
    const flight = makeFutureFlight({
      cabins: [
        {
          cabinClass: CabinClass.BUSINESS,
          seatCount: 12,
          price: 14000,
          bookedSeats: 0,
          heldSeats: 0,
          takenSeats: ['11A'],
        },
        {
          cabinClass: CabinClass.ECONOMY,
          seatCount: 60,
          price: 5000,
          bookedSeats: 2,
          heldSeats: 0,
          takenSeats: ['31A', '31B'],
        },
      ],
    });

    // Partial swap on passenger 0 from 31A -> 32A while keeping passenger 1 on 31B
    bookingModel.findById.mockReturnValueOnce(makeChain(activeBooking));
    flightModel.findById.mockReturnValueOnce(makeChain(flight));
    flightModel.findOneAndUpdate.mockReturnValueOnce(makeChain(flight));
    bookingModel.findOneAndUpdate.mockImplementationOnce(
      (_filter: unknown, update: { $set: { passengers: Array<{ seatNumber?: string }> } }) =>
        makeChain({
          ...activeBooking,
          passengers: update.$set.passengers,
        }),
    );

    const swapped = await service.selectSeats(
      bookingId,
      { assignments: [{ passengerIndex: 0, seatNumber: '32A' }] },
      user,
    );

    expect(swapped.passengers[0].seatNumber).toBe('32A');
    expect(swapped.passengers[1].seatNumber).toBe('31B');
    expect(flightModel.updateOne).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        $pullAll: { 'cabins.$[c].takenSeats': ['31A'] },
      }),
      expect.anything(),
    );

    // Clear seat with null
    bookingModel.findById.mockReturnValueOnce(makeChain(activeBooking));
    flightModel.findById.mockReturnValueOnce(makeChain(flight));
    bookingModel.findOneAndUpdate.mockImplementationOnce(
      (_filter: unknown, update: { $set: { passengers: Array<{ seatNumber?: string }> } }) =>
        makeChain({
          ...activeBooking,
          passengers: update.$set.passengers,
        }),
    );

    const cleared = await service.selectSeats(
      bookingId,
      { assignments: [{ passengerIndex: 1, seatNumber: null }] },
      user,
    );
    expect(cleared.passengers[1].seatNumber).toBeUndefined();
    expect(cleared.passengers[0].seatNumber).toBe('31A');

    // Round-trip: outbound claim succeeds, return claim fails -> outbound is rolled back
    const rtBooking = makeActiveBooking({
      returnFlightId: new Types.ObjectId(returnFlightId),
      returnCabinClass: CabinClass.ECONOMY,
      passengers: [
        {
          firstName: 'Nadia',
          lastName: 'Hassan',
          passportNumber: 'A12345678',
          dateOfBirth: '1992-04-12',
          passengerType: PassengerType.ADULT,
        },
      ],
    });
    const retFlight = makeFutureFlight({
      _id: new Types.ObjectId(returnFlightId),
      flightNumber: 'MS778',
    });

    bookingModel.findById.mockReturnValueOnce(makeChain(rtBooking));
    flightModel.findById
      .mockReturnValueOnce(makeChain(flight))
      .mockReturnValueOnce(makeChain(retFlight));
    flightModel.findOneAndUpdate
      .mockReturnValueOnce(makeChain(flight)) // outbound claim ok
      .mockReturnValueOnce(makeChain(null)); // return claim conflict

    await expect(
      service.selectSeats(
        bookingId,
        {
          assignments: [
            { passengerIndex: 0, seatNumber: '33A', returnSeatNumber: '34A' },
          ],
        },
        user,
      ),
    ).rejects.toThrow(ConflictException);

    expect(flightModel.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ _id: new Types.ObjectId(outboundFlightId) }),
      expect.objectContaining({
        $pullAll: { 'cabins.$[c].takenSeats': ['33A'] },
      }),
      expect.anything(),
    );

    // FlightsService.getSeatMap defaults to cheapest available cabin (Economy)
    flightModel.findById.mockReturnValueOnce(makeChain(flight));
    const defaultMap = await flightsService.getSeatMap(outboundFlightId);
    expect(defaultMap.cabinClass).toBe(CabinClass.ECONOMY);
    expect(defaultMap.rows.flatMap((r) => r.seats)).toHaveLength(60);

    // Explicit Business cabinClass
    flightModel.findById.mockReturnValueOnce(makeChain(flight));
    const bizMap = await flightsService.getSeatMap(outboundFlightId, 'Business');
    expect(bizMap.cabinClass).toBe(CabinClass.BUSINESS);
    expect(bizMap.rows[0].rowNumber).toBe(11);
    expect(bizMap.rows[0].seats[0].occupied).toBe(true);
  });

  it('releases assigned seats from takenSeats on releaseHold and cancelBooking', async () => {
    const heldBooking = makeActiveBooking({
      status: FlightBookingStatus.PENDING_PAYMENT,
      passengers: [
        {
          firstName: 'Nadia',
          lastName: 'Hassan',
          passportNumber: 'A12345678',
          dateOfBirth: '1992-04-12',
          passengerType: PassengerType.ADULT,
          seatNumber: '35A',
        },
      ],
    });
    bookingModel.findById.mockReturnValueOnce(makeChain(heldBooking));
    bookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({ ...heldBooking, status: FlightBookingStatus.EXPIRED }),
    );
    flightModel.findOneAndUpdate.mockReturnValueOnce(makeChain(makeFutureFlight()));

    await service.releaseHold(bookingId, user);

    expect(flightModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        $pullAll: { 'cabins.$[target].takenSeats': ['35A'] },
      }),
      expect.anything(),
    );

    const confirmedBooking = makeActiveBooking({
      status: FlightBookingStatus.CONFIRMED,
      passengers: [
        {
          firstName: 'Nadia',
          lastName: 'Hassan',
          passportNumber: 'A12345678',
          dateOfBirth: '1992-04-12',
          passengerType: PassengerType.ADULT,
          seatNumber: '36D',
        },
      ],
    });
    bookingModel.findById.mockReturnValueOnce(makeChain(confirmedBooking));
    flightModel.findById.mockReturnValueOnce(makeChain(makeFutureFlight()));
    bookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({ ...confirmedBooking, status: FlightBookingStatus.CANCELLED }),
    );
    flightModel.findOneAndUpdate.mockReturnValueOnce(makeChain(makeFutureFlight()));

    await service.cancelBooking(bookingId, { reason: 'Changed plans' }, user);

    expect(flightModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        $pullAll: { 'cabins.$[target].takenSeats': ['36D'] },
      }),
      expect.anything(),
    );
  });

  it('rejects leading-zero seat codes (e.g. 031A) in seat-map validator and selectSeats (400)', async () => {
    expect(isValidSeatForCabin(CabinClass.ECONOMY, 60, '031A')).toBe(false);
    expect(isValidSeatForCabin(CabinClass.FIRST, 8, '01A')).toBe(false);

    const activeBooking = makeActiveBooking();
    const flight = makeFutureFlight();
    bookingModel.findById.mockReturnValueOnce(makeChain(activeBooking));
    flightModel.findById.mockReturnValueOnce(makeChain(flight));

    await expect(
      service.selectSeats(
        bookingId,
        { assignments: [{ passengerIndex: 0, seatNumber: '031A' }] },
        user,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('uses optimistic __v CAS in submitBookingDetails and prevents clobbering or leaking seats on concurrent selectSeats conflict', async () => {
    const versionedBooking = makeActiveBooking({
      passengerCount: 1,
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      __v: 3,
      passengers: [
        {
          firstName: 'Nadia',
          lastName: 'Hassan',
          passportNumber: 'A12345678',
          dateOfBirth: '1992-04-12',
          passengerType: PassengerType.ADULT,
          seatNumber: '31A',
        },
      ],
    });
    const flight = makeFutureFlight();

    // 1. Happy path includes __v in filter and $inc: { __v: 1 } in update
    bookingModel.findById.mockReturnValueOnce(makeChain(versionedBooking));
    flightModel.findById.mockReturnValueOnce(makeChain(flight));
    bookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({ ...versionedBooking, __v: 4 }),
    );

    await service.updatePendingBooking(
      bookingId,
      {
        passengers: [
          {
            firstName: 'Nadia',
            lastName: 'Hassan',
            passportNumber: 'P11111111',
            dateOfBirth: '1992-04-12',
            passengerType: PassengerType.ADULT,
          },
        ],
        acceptPolicies: true,
      },
      user,
    );

    expect(bookingModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: versionedBooking._id,
        __v: 3,
      }),
      expect.objectContaining({
        $inc: { __v: 1 },
      }),
      expect.anything(),
    );

    // 2. Concurrent selectSeats bumped __v -> findOneAndUpdate returns null while hold is still PENDING_PAYMENT
    bookingModel.findById
      .mockReturnValueOnce(makeChain(versionedBooking))
      .mockReturnValueOnce(
        makeChain({
          ...versionedBooking,
          __v: 4,
          passengers: [
            {
              ...versionedBooking.passengers[0],
              seatNumber: '32C',
            },
          ],
        }),
      );
    flightModel.findById.mockReturnValueOnce(makeChain(flight));
    bookingModel.findOneAndUpdate.mockReturnValueOnce(makeChain(null));
    flightModel.updateOne.mockClear();

    await expect(
      service.updatePendingBooking(
        bookingId,
        {
          passengers: [
            {
              firstName: 'Nadia',
              lastName: 'Hassan',
              passportNumber: 'P22222222',
              dateOfBirth: '1992-04-12',
              passengerType: PassengerType.ADULT,
            },
          ],
          acceptPolicies: true,
        },
        user,
      ),
    ).rejects.toThrow(ConflictException);

    // Must not pull or touch Flight takenSeats on CAS conflict
    expect(flightModel.updateOne).not.toHaveBeenCalled();
  });
});

describe('FLT-27 Change Flight & Multi-Payment Refunds', () => {
  type AnyFn = (...args: any[]) => any;

  let service: FlightBookingsService;
  let flightsService: FlightsService;
  let paymentsService: PaymentsService;
  let bookingModel: any;
  let flightModel: any;
  let paymentModel: any;
  let refundModel: any;
  let settlementMock: { retireIntent: jest.Mock<AnyFn>; refundCancelledFlight: jest.Mock<AnyFn> };
  let paymentsServiceSpy: {
    createFlightChangePayment: jest.Mock<AnyFn>;
    issueMultiPaymentRefund: jest.Mock<AnyFn>;
  };

  const userId = new Types.ObjectId().toString();
  const airlineId = new Types.ObjectId().toString();
  const otherAirlineId = new Types.ObjectId().toString();
  const bookingId = new Types.ObjectId().toString();
  const originalFlightId = new Types.ObjectId().toString();
  const originalReturnFlightId = new Types.ObjectId().toString();
  const pricierFlightId = new Types.ObjectId().toString();
  const cheaperFlightId = new Types.ObjectId().toString();
  const samePriceFlightId = new Types.ObjectId().toString();
  const diffRouteFlightId = new Types.ObjectId().toString();
  const diffAirlineFlightId = new Types.ObjectId().toString();
  const tooEarlyReturnFlightId = new Types.ObjectId().toString();

  const user: AuthenticatedUser = {
    id: userId,
    email: 'traveler@voya.test',
    role: UserRole.REGISTERED_USER,
  };

  const moderatorUser: AuthenticatedUser = {
    id: new Types.ObjectId().toString(),
    email: 'mod@egyptair.test',
    role: UserRole.AIRLINE_MODERATOR,
    airlineId,
  };

  const makeChain = (value: unknown) => {
    const chain = Object.assign(Promise.resolve(value), {
      select: jest.fn(),
      sort: jest.fn(),
      skip: jest.fn(),
      limit: jest.fn(),
      populate: jest.fn(),
      lean: jest.fn(),
      exec: jest.fn<() => Promise<unknown>>().mockResolvedValue(value),
    });
    chain.select.mockReturnValue(chain);
    chain.sort.mockReturnValue(chain);
    chain.skip.mockReturnValue(chain);
    chain.limit.mockReturnValue(chain);
    chain.populate.mockReturnValue(chain);
    chain.lean.mockReturnValue(chain);
    return chain;
  };

  const makeFlight = (overrides: Record<string, unknown> = {}) => ({
    _id: new Types.ObjectId(originalFlightId),
    airlineId: new Types.ObjectId(airlineId),
    flightNumber: 'MS777',
    departureAirportIata: 'CAI',
    arrivalAirportIata: 'LHR',
    departureDateLocal: '2029-06-15',
    departureTimeLocal: '2029-06-15T10:00',
    arrivalTimeLocal: '2029-06-15T15:00',
    departureTimeUtc: new Date(Date.now() + 7 * 24 * 3600 * 1000),
    arrivalTimeUtc: new Date(Date.now() + 7 * 24 * 3600 * 1000 + 5 * 3600 * 1000),
    status: FlightStatus.SCHEDULED,
    cabins: [
      {
        cabinClass: CabinClass.ECONOMY,
        seatCount: 60,
        price: 1000,
        freeBaggageBags: 1,
        baggageMaxWeightKg: 23,
        bookedSeats: 2,
        heldSeats: 0,
        takenSeats: ['31A'],
      },
    ],
    ...overrides,
  });

  const makeConfirmedBooking = (overrides: Record<string, unknown> = {}) => ({
    _id: new Types.ObjectId(bookingId),
    userId: new Types.ObjectId(userId),
    flightId: new Types.ObjectId(originalFlightId),
    cabinClass: CabinClass.ECONOMY,
    passengerCount: 1,
    adultCount: 1,
    childCount: 0,
    infantCount: 0,
    passengers: [
      {
        firstName: 'Nadia',
        lastName: 'Hassan',
        passportNumber: 'A12345678',
        dateOfBirth: '1992-04-12',
        passengerType: PassengerType.ADULT,
        extraBagsCount: 0,
        extraBaggageKg: 0,
        seatNumber: '31A',
      },
    ],
    extraBaggageKg: 0,
    extraBagsCount: 0,
    priceBreakdown: {
      baseFarePerPassenger: 1000,
      passengerCount: 1,
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      infantFarePerPassenger: 100,
      infantTotal: 0,
      baseTotal: 1000,
      extraBaggageKg: 0,
      extraBagsCount: 0,
      extraBaggageFee: 0,
      totalPrice: 1000,
      currency: 'EGP',
    },
    policySnapshot: {
      cabinBagAllowanceKg: 8,
      checkedBagAllowanceKg: 23,
      excessBagFeePerKg: 25,
      extraBagPrice: null,
      maxExtraBagsPerPassenger: 2,
      freeCancellationHours: 24,
      refundPercentage: 80,
      tiers: [],
    },
    status: FlightBookingStatus.CONFIRMED,
    bookingReference: 'FB-CHG001',
    eTicketCode: 'ETK-CHG001',
    __v: 0,
    ...overrides,
  });

  beforeEach(async () => {
    bookingModel = jest.fn((doc: Record<string, unknown>) => ({
      ...doc,
      _id: new Types.ObjectId(),
      save: jest.fn<() => Promise<unknown>>().mockResolvedValue(doc),
    }));
    bookingModel.find = jest.fn().mockReturnValue(makeChain([]));
    bookingModel.findById = jest.fn().mockReturnValue(makeChain(null));
    bookingModel.findOneAndUpdate = jest.fn().mockReturnValue(makeChain(null));
    bookingModel.updateOne = jest.fn().mockReturnValue(makeChain({ modifiedCount: 1 }));
    bookingModel.countDocuments = jest.fn().mockReturnValue(makeChain(0));

    flightModel = {
      distinct: jest.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
      find: jest.fn().mockReturnValue(makeChain([])),
      findById: jest.fn().mockReturnValue(makeChain(null)),
      findOneAndUpdate: jest.fn().mockReturnValue(makeChain(null)),
      updateOne: jest.fn().mockReturnValue(makeChain({ modifiedCount: 1 })),
    };

    paymentModel = {
      find: jest.fn<AnyFn>().mockReturnValue({
        sort: jest.fn<AnyFn>().mockResolvedValue([]),
      }),
      findOne: jest.fn<AnyFn>().mockResolvedValue(null),
      findById: jest.fn<AnyFn>().mockResolvedValue(null),
      create: jest.fn<AnyFn>().mockImplementation((doc: any) =>
        Promise.resolve({ ...doc, _id: new Types.ObjectId() }),
      ),
      findOneAndUpdate: jest.fn<AnyFn>().mockResolvedValue(null),
      updateOne: jest.fn<AnyFn>().mockResolvedValue({ modifiedCount: 1 }),
    };

    const refundDoc = (doc: Record<string, unknown>) => ({
      ...doc,
      _id: new Types.ObjectId(),
      save: jest.fn<AnyFn>().mockResolvedValue(undefined),
    });
    refundModel = {
      find: jest.fn<AnyFn>().mockResolvedValue([]),
      findOneAndUpdate: jest.fn<AnyFn>().mockImplementation(async (_f: unknown, u: any) =>
        refundDoc(u.$setOnInsert),
      ),
      create: jest.fn<AnyFn>().mockImplementation(async (doc: any) =>
        Array.isArray(doc) ? doc.map(refundDoc) : refundDoc(doc),
      ),
    };

    const acceptModel = {
      exists: jest.fn<AnyFn>().mockResolvedValue(true),
      findOne: jest.fn<AnyFn>().mockReturnValue({ lean: jest.fn<AnyFn>().mockResolvedValue(null) }),
    };

    settlementMock = {
      retireIntent: jest.fn<AnyFn>().mockResolvedValue(undefined),
      refundCancelledFlight: jest.fn<AnyFn>().mockResolvedValue('succeeded'),
    };

    const mockBookingConn = {
      models: { FlightBooking: bookingModel },
      model: jest.fn<AnyFn>().mockReturnValue(bookingModel),
      transaction: (work: AnyFn) => work({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FlightBookingsService,
        FlightsService,
        PaymentsService,
        { provide: getModelToken(FlightBooking.name), useValue: bookingModel },
        { provide: getModelToken(Flight.name), useValue: flightModel },
        { provide: getModelToken(Payment.name), useValue: paymentModel },
        { provide: getModelToken(Refund.name), useValue: refundModel },
        { provide: getModelToken(PolicyAcceptance.name), useValue: acceptModel },
        { provide: getConnectionToken(), useValue: mockBookingConn },
        { provide: FlightSettlementService, useValue: settlementMock },
        {
          provide: AirlinesService,
          useValue: {
            findById: jest.fn<AnyFn>().mockResolvedValue({
              _id: new Types.ObjectId(airlineId),
              name: 'EgyptAir',
              iataCode: 'MS',
              isActive: true,
              baggagePolicy: { cabinBagAllowanceKg: 8, checkedBagAllowanceKg: 23, excessBagFeePerKg: 25 },
              cancellationPolicy: { freeCancellationHours: 24, refundPercentage: 80 },
            }),
          },
        },
        { provide: AirportsService, useValue: { findByIataCode: jest.fn() } },
      ],
    }).compile();

    service = module.get<FlightBookingsService>(FlightBookingsService);
    flightsService = module.get<FlightsService>(FlightsService);
    paymentsService = module.get<PaymentsService>(PaymentsService);

    (paymentsService as any).stripe = {
      paymentIntents: {
        create: jest.fn<AnyFn>().mockResolvedValue({ id: 'pi_chg_1', client_secret: 'sec_chg_1' }),
        retrieve: jest.fn<AnyFn>().mockResolvedValue({ id: 'pi_chg_1', status: 'requires_payment_method', client_secret: 'sec_chg_1' }),
        cancel: jest.fn<AnyFn>().mockResolvedValue({ id: 'pi_chg_1', status: 'canceled' }),
      },
      refunds: {
        create: jest.fn<AnyFn>().mockResolvedValue({ id: 're_multi_1', status: 'succeeded' }),
        retrieve: jest.fn<AnyFn>().mockResolvedValue({ id: 're_multi_1', status: 'succeeded' }),
      },
    };

    paymentsServiceSpy = {
      createFlightChangePayment: jest.spyOn(paymentsService as any, 'createFlightChangePayment') as jest.Mock<AnyFn>,
      issueMultiPaymentRefund: jest.spyOn(paymentsService as any, 'issueMultiPaymentRefund') as jest.Mock<AnyFn>,
    };
  });

  it('rejects no-op same flight, different route, different airline, invalid round-trip ordering, or non-CONFIRMED booking with 400', async () => {
    const confirmedBooking = makeConfirmedBooking();
    const pendingBooking = makeConfirmedBooking({ status: FlightBookingStatus.PENDING_PAYMENT });
    const roundTripBooking = makeConfirmedBooking({
      returnFlightId: new Types.ObjectId(originalReturnFlightId),
      returnCabinClass: CabinClass.ECONOMY,
    });

    const origFlight = makeFlight();
    const diffRouteFlight = makeFlight({
      _id: new Types.ObjectId(diffRouteFlightId),
      arrivalAirportIata: 'CDG',
    });
    const diffAirlineFlight = makeFlight({
      _id: new Types.ObjectId(diffAirlineFlightId),
      airlineId: new Types.ObjectId(otherAirlineId),
    });
    const origReturnFlight = makeFlight({
      _id: new Types.ObjectId(originalReturnFlightId),
      flightNumber: 'MS778',
      departureAirportIata: 'LHR',
      arrivalAirportIata: 'CAI',
      departureTimeUtc: new Date(Date.now() + 12 * 24 * 3600 * 1000),
      arrivalTimeUtc: new Date(Date.now() + 12 * 24 * 3600 * 1000 + 5 * 3600 * 1000),
    });
    const tooEarlyReturn = makeFlight({
      _id: new Types.ObjectId(tooEarlyReturnFlightId),
      flightNumber: 'MS779',
      departureAirportIata: 'LHR',
      arrivalAirportIata: 'CAI',
      departureTimeUtc: new Date(Date.now() + 6 * 24 * 3600 * 1000),
      arrivalTimeUtc: new Date(Date.now() + 6 * 24 * 3600 * 1000 + 5 * 3600 * 1000),
    });

    const flightMap: Record<string, unknown> = {
      [originalFlightId]: origFlight,
      [diffRouteFlightId]: diffRouteFlight,
      [diffAirlineFlightId]: diffAirlineFlight,
      [originalReturnFlightId]: origReturnFlight,
      [tooEarlyReturnFlightId]: tooEarlyReturn,
    };
    flightModel.findById.mockImplementation((id: any) => makeChain(flightMap[String(id)] ?? null));

    // 1. Same flight no-op -> 400
    bookingModel.findById.mockReturnValueOnce(makeChain(confirmedBooking));
    await expect(
      (service as any).changeFlight(bookingId, { newFlightId: originalFlightId }, user),
    ).rejects.toThrow(BadRequestException);

    // 2. Different route -> 400
    bookingModel.findById.mockReturnValueOnce(makeChain(confirmedBooking));
    await expect(
      (service as any).changeFlight(bookingId, { newFlightId: diffRouteFlightId }, user),
    ).rejects.toThrow(BadRequestException);

    // 3. Different airline -> 400
    bookingModel.findById.mockReturnValueOnce(makeChain(confirmedBooking));
    await expect(
      (service as any).changeFlight(bookingId, { newFlightId: diffAirlineFlightId }, user),
    ).rejects.toThrow(BadRequestException);

    // 4. Invalid round-trip ordering -> 400
    bookingModel.findById.mockReturnValueOnce(makeChain(roundTripBooking));
    await expect(
      (service as any).changeFlight(
        bookingId,
        { newFlightId: originalFlightId, newReturnFlightId: tooEarlyReturnFlightId },
        user,
      ),
    ).rejects.toThrow(BadRequestException);

    // 5. Non-CONFIRMED booking -> 400
    bookingModel.findById.mockReturnValueOnce(makeChain(pendingBooking));
    await expect(
      (service as any).changeFlight(bookingId, { newFlightId: samePriceFlightId }, user),
    ).rejects.toThrow(BadRequestException);
  });

  it('keeps original CONFIRMED flight intact when fareDifference > 0 until Stripe settles, and rolls back target heldSeats if Stripe create throws', async () => {
    const confirmedBooking = makeConfirmedBooking();
    const origFlight = makeFlight();
    const pricierFlight = makeFlight({
      _id: new Types.ObjectId(pricierFlightId),
      flightNumber: 'MS888',
      departureDateLocal: '2029-06-18',
      departureTimeUtc: new Date(Date.now() + 10 * 24 * 3600 * 1000),
      arrivalTimeUtc: new Date(Date.now() + 10 * 24 * 3600 * 1000 + 5 * 3600 * 1000),
      cabins: [
        {
          cabinClass: CabinClass.ECONOMY,
          seatCount: 60,
          price: 1500,
          bookedSeats: 1,
          heldSeats: 0,
          takenSeats: [],
        },
      ],
    });

    flightModel.findById.mockImplementation((id: any) => {
      if (String(id) === originalFlightId) return makeChain(origFlight);
      if (String(id) === pricierFlightId) return makeChain(pricierFlight);
      return makeChain(null);
    });

    // Happy Path B: fareDifference = +500
    let savedBooking: any = { ...confirmedBooking };
    bookingModel.findById.mockImplementation(() => makeChain(savedBooking));
    flightModel.findOneAndUpdate.mockReturnValueOnce(makeChain(pricierFlight)); // reserve heldSeats on target
    bookingModel.findOneAndUpdate.mockImplementation((_f: any, update: any, opts?: { new?: boolean }) => {
      const prior = { ...savedBooking };
      if (update.$set?.pendingChange) {
        savedBooking = { ...savedBooking, pendingChange: update.$set.pendingChange };
      }
      if (update.$set?.['pendingChange.paymentId']) {
        savedBooking = {
          ...savedBooking,
          pendingChange: { ...savedBooking.pendingChange, paymentId: update.$set['pendingChange.paymentId'] },
        };
      }
      if (update.$unset?.pendingChange) {
        const clone = { ...savedBooking };
        delete clone.pendingChange;
        savedBooking = clone;
      }
      return makeChain(opts?.new === false ? prior : savedBooking);
    });

    const res = await (service as any).changeFlight(bookingId, { newFlightId: pricierFlightId }, user);
    expect(res.mode).toBe('payment_required');
    expect(res.fareDifference).toBe(500);
    expect(res.booking.flightId.toString()).toBe(originalFlightId);
    expect(res.booking.pendingChange.targetFlightId.toString()).toBe(pricierFlightId);
    expect(res.clientSecret).toBe('sec_chg_1');

    // Failure rollback: Stripe throws during createFlightChangePayment -> target heldSeats released & pendingChange unset
    savedBooking = { ...confirmedBooking };
    flightModel.findOneAndUpdate
      .mockReturnValueOnce(makeChain(pricierFlight)) // reserve heldSeats
      .mockReturnValueOnce(makeChain(pricierFlight)); // rollback heldSeats
    paymentsServiceSpy.createFlightChangePayment.mockRejectedValueOnce(new Error('Stripe down'));

    await expect(
      (service as any).changeFlight(bookingId, { newFlightId: pricierFlightId }, user),
    ).rejects.toThrow('Stripe down');

    expect(flightModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: new Types.ObjectId(pricierFlightId) }),
      expect.objectContaining({
        $inc: { 'cabins.$[target].heldSeats': -1 },
      }),
      expect.anything(),
    );
    expect(savedBooking.pendingChange).toBeUndefined();
    expect(savedBooking.flightId.toString()).toBe(originalFlightId);
  });

  it('allocates refunds across multiple succeeded Payments (pi_1=1000 + pi_2=500) when cancelling after an upgrade, never exceeding any PaymentIntent amount', async () => {
    const pay1Id = new Types.ObjectId();
    const pay2Id = new Types.ObjectId();
    const pay1 = {
      _id: pay1Id,
      bookingType: 'flight',
      bookingId: new Types.ObjectId(bookingId),
      userId: new Types.ObjectId(userId),
      amount: 1000,
      currency: 'EGP',
      status: 'succeeded',
      purpose: 'booking',
      stripePaymentIntentId: 'pi_1',
    };
    const pay2 = {
      _id: pay2Id,
      bookingType: 'flight',
      bookingId: new Types.ObjectId(bookingId),
      userId: new Types.ObjectId(userId),
      amount: 500,
      currency: 'EGP',
      status: 'succeeded',
      purpose: 'flight_change',
      stripePaymentIntentId: 'pi_2',
    };

    paymentModel.find.mockReturnValueOnce({
      sort: jest.fn<AnyFn>().mockResolvedValue([pay1, pay2]),
    });
    refundModel.find.mockResolvedValueOnce([]);

    const legs = await (paymentsService as any).issueMultiPaymentRefund({
      bookingType: 'flight',
      bookingId,
      userId,
      amount: 1500,
      currency: 'EGP',
      refundPercent: 100,
      policyApplied: { reason: 'user_cancellation' },
      idempotencyScope: 'cancel-1',
    });

    expect(legs).toHaveLength(2);
    expect(legs.map((l: any) => l.amount)).toEqual([1000, 500]);
    expect((paymentsService as any).stripe.refunds.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ payment_intent: 'pi_1', amount: 100000 }),
      expect.anything(),
    );
    expect((paymentsService as any).stripe.refunds.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ payment_intent: 'pi_2', amount: 50000 }),
      expect.anything(),
    );

    // Also verifies prior non-failed partial refund reduces remaining balance on pi_1
    paymentModel.find.mockReturnValueOnce({
      sort: jest.fn<AnyFn>().mockResolvedValue([pay1, pay2]),
    });
    refundModel.find.mockResolvedValueOnce([
      { paymentId: pay1Id, amount: 300, status: 'succeeded' },
      { paymentId: pay1Id, amount: 200, status: 'failed' }, // failed must NOT reduce balance
    ]);

    const legs2 = await (paymentsService as any).issueMultiPaymentRefund({
      bookingType: 'flight',
      bookingId,
      userId,
      amount: 1000,
      currency: 'EGP',
      refundPercent: 100,
      policyApplied: { reason: 'user_cancellation' },
      idempotencyScope: 'cancel-2',
    });

    expect(legs2).toHaveLength(2);
    expect(legs2.map((l: any) => l.amount)).toEqual([700, 300]);
  });

  it('releases pendingChange target heldSeats on expiry, booking cancellation, or airline target-flight cancellation without corrupting original booking', async () => {
    const expiredAt = new Date(Date.now() - 60_000);
    const originalBooking: any = makeConfirmedBooking({
      pendingChange: {
        targetFlightId: new Types.ObjectId(pricierFlightId),
        oldTotalPrice: 1000,
        newTotalPrice: 1500,
        fareDifference: 500,
        currency: 'EGP',
        holdExpiresAt: expiredAt,
      },
    });

    // 1. Expiry sweep releases pendingChange target heldSeats and preserves CONFIRMED original booking
    bookingModel.find.mockReturnValueOnce(
      makeChain([{ _id: originalBooking._id, status: FlightBookingStatus.CONFIRMED }]),
    );
    bookingModel.findOneAndUpdate.mockImplementationOnce(() => {
      const prior = { ...originalBooking, pendingChange: { ...originalBooking.pendingChange } };
      delete originalBooking.pendingChange;
      return makeChain(prior);
    });
    flightModel.findOneAndUpdate.mockReturnValueOnce(makeChain({}));

    await service.releaseExpiredHolds();

    expect(originalBooking.status).toBe(FlightBookingStatus.CONFIRMED);
    expect(originalBooking.pendingChange).toBeUndefined();
    expect(flightModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: new Types.ObjectId(pricierFlightId) }),
      expect.objectContaining({ $inc: { 'cabins.$[target].heldSeats': -1 } }),
      expect.anything(),
    );
    expect(settlementMock.retireIntent).toHaveBeenCalledWith(
      originalBooking._id,
      undefined,
      'flight_change',
    );

    // 2. Airline cancels targetFlightId ONLY -> unsets pendingChange & releases heldSeats, original CONFIRMED booking stays intact
    const targetFlight = makeFlight({
      _id: new Types.ObjectId(pricierFlightId),
      flightNumber: 'MS888',
    });
    const bookingWithActivePending: any = makeConfirmedBooking({
      pendingChange: {
        targetFlightId: new Types.ObjectId(pricierFlightId),
        oldTotalPrice: 1000,
        newTotalPrice: 1500,
        fareDifference: 500,
        currency: 'EGP',
        holdExpiresAt: new Date(Date.now() + 600_000),
      },
    });
    flightModel.findById.mockReturnValueOnce(makeChain(targetFlight));
    flightModel.findOneAndUpdate
      .mockReturnValueOnce(makeChain({ ...targetFlight, status: FlightStatus.CANCELLED })) // mark flight Cancelled
      .mockReturnValueOnce(makeChain(targetFlight)); // release heldSeats on targetFlight
    bookingModel.find.mockReturnValueOnce(makeChain([bookingWithActivePending]));
    bookingModel.findOneAndUpdate.mockImplementationOnce((_filter: any, update: any) => {
      expect(update.$unset?.pendingChange).toBe(1);
      expect(update.$set?.status).toBeUndefined(); // MUST NOT cancel original booking!
      const prior = {
        ...bookingWithActivePending,
        pendingChange: { ...bookingWithActivePending.pendingChange },
      };
      delete bookingWithActivePending.pendingChange;
      return makeChain(prior);
    });

    await flightsService.cancelFlight(pricierFlightId, moderatorUser);

    expect(bookingWithActivePending.status).toBe(FlightBookingStatus.CONFIRMED);
    expect(bookingWithActivePending.pendingChange).toBeUndefined();
    expect(settlementMock.refundCancelledFlight).not.toHaveBeenCalled();

    // 3. User cancels booking while pendingChange is active -> releases BOTH original bookedSeats+takenSeats AND target heldSeats, retires flight_change intent
    const bookingCancelledWithPending: any = makeConfirmedBooking({
      pendingChange: {
        targetFlightId: new Types.ObjectId(pricierFlightId),
        oldTotalPrice: 1000,
        newTotalPrice: 1500,
        fareDifference: 500,
        currency: 'EGP',
        holdExpiresAt: new Date(Date.now() + 300_000),
      },
    });
    const origFlight = makeFlight();
    bookingModel.findById.mockReturnValueOnce(makeChain(bookingCancelledWithPending));
    flightModel.findById.mockReturnValueOnce(makeChain(origFlight));
    bookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain({ ...bookingCancelledWithPending, status: FlightBookingStatus.CANCELLED, pendingChange: undefined }),
    );
    flightModel.findOneAndUpdate
      .mockReturnValueOnce(makeChain(origFlight))
      .mockReturnValueOnce(makeChain(targetFlight));
    settlementMock.retireIntent.mockClear();

    await service.cancelBooking(bookingId, { reason: 'Trip cancelled' }, user);

    expect(flightModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: new Types.ObjectId(pricierFlightId) }),
      expect.objectContaining({ $inc: { 'cabins.$[target].heldSeats': -1 } }),
      expect.anything(),
    );
    expect(settlementMock.retireIntent).toHaveBeenCalledWith(
      bookingCancelledWithPending._id,
      undefined,
      'flight_change',
    );
  });

  it('commits Path A downgrade with seat cleanup + multi-payment refund, and commits Path B via finalizePendingFlightChange clearing old takenSeats', async () => {
    const confirmedBooking = makeConfirmedBooking();
    const origFlight = makeFlight();
    const cheaperFlight = makeFlight({
      _id: new Types.ObjectId(cheaperFlightId),
      flightNumber: 'MS700',
      departureDateLocal: '2029-06-16',
      cabins: [
        {
          cabinClass: CabinClass.ECONOMY,
          seatCount: 60,
          price: 700,
          bookedSeats: 0,
          heldSeats: 0,
          takenSeats: [],
        },
      ],
    });
    const pricierFlight = makeFlight({
      _id: new Types.ObjectId(pricierFlightId),
      flightNumber: 'MS888',
      departureDateLocal: '2029-06-18',
      cabins: [
        {
          cabinClass: CabinClass.ECONOMY,
          seatCount: 60,
          price: 1500,
          bookedSeats: 0,
          heldSeats: 1,
          takenSeats: [],
        },
      ],
    });

    flightModel.findById.mockImplementation((id: any) => {
      if (String(id) === originalFlightId) return makeChain(origFlight);
      if (String(id) === cheaperFlightId) return makeChain(cheaperFlight);
      if (String(id) === pricierFlightId) return makeChain(pricierFlight);
      return makeChain(null);
    });

    // Path A: Downgrade (-300 EGP)
    bookingModel.findById.mockReturnValueOnce(makeChain(confirmedBooking));
    flightModel.findOneAndUpdate
      .mockReturnValueOnce(makeChain(cheaperFlight)) // reserve bookedSeats on target
      .mockReturnValueOnce(makeChain(origFlight)); // release old bookedSeats + pullAll takenSeats
    bookingModel.findOneAndUpdate.mockImplementationOnce((_f: any, update: any) =>
      makeChain({
        ...confirmedBooking,
        ...update.$set,
      }),
    );
    paymentsServiceSpy.issueMultiPaymentRefund.mockResolvedValueOnce([
      { _id: new Types.ObjectId(), amount: 300, status: 'succeeded' },
    ]);

    const downgradeRes = await (service as any).changeFlight(
      bookingId,
      { newFlightId: cheaperFlightId },
      user,
    );

    expect(downgradeRes.mode).toBe('refunded');
    expect(downgradeRes.fareDifference).toBe(-300);
    expect(downgradeRes.refundAmount).toBe(300);
    expect(downgradeRes.booking.passengers[0].seatNumber).toBeUndefined();
    expect(flightModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: new Types.ObjectId(originalFlightId) }),
      expect.objectContaining({
        $inc: { 'cabins.$[target].bookedSeats': -1 },
        $pullAll: { 'cabins.$[target].takenSeats': ['31A'] },
      }),
      expect.anything(),
    );
    expect(paymentsServiceSpy.issueMultiPaymentRefund).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 300, currency: 'EGP' }),
    );

    // Path B finalization: commits heldSeats->bookedSeats on target, clears old seatNumber, pulls old takenSeats
    const bookingWithPending = makeConfirmedBooking({
      pendingChange: {
        targetFlightId: new Types.ObjectId(pricierFlightId),
        oldTotalPrice: 1000,
        newTotalPrice: 1500,
        fareDifference: 500,
        currency: 'EGP',
        holdExpiresAt: new Date(Date.now() + 300_000),
      },
    });
    bookingModel.findById.mockReturnValueOnce(makeChain(bookingWithPending));
    flightModel.findOneAndUpdate
      .mockReturnValueOnce(makeChain(pricierFlight)) // commitHeldSeatsAtomically
      .mockReturnValueOnce(makeChain(origFlight)); // release old bookedSeats + pullAll takenSeats
    bookingModel.findOneAndUpdate.mockImplementationOnce((_f: any, update: any) =>
      makeChain({
        ...bookingWithPending,
        ...update.$set,
        pendingChange: undefined,
      }),
    );

    const finalized = await (service as any).finalizePendingFlightChange(bookingId, {
      amount: 500,
      currency: 'EGP',
    });

    expect(finalized.flightId.toString()).toBe(pricierFlightId);
    expect(finalized.priceBreakdown.totalPrice).toBe(1500);
    expect(finalized.passengers[0].seatNumber).toBeUndefined();
    expect(finalized.pendingChange).toBeUndefined();
  });

  it('honors locked pendingChange quote in finalizePendingFlightChange even if moderator raises target cabin price during hold', async () => {
    const driftedTargetFlight = makeFlight({
      _id: new Types.ObjectId(pricierFlightId),
      flightNumber: 'MS888',
      departureDateLocal: '2029-06-18',
      cabins: [
        {
          cabinClass: CabinClass.ECONOMY,
          seatCount: 60,
          price: 2200, // Moderator raised price from 1500 -> 2200 during 10-min hold
          bookedSeats: 0,
          heldSeats: 1,
          takenSeats: [],
        },
      ],
    });
    const origFlight = makeFlight();
    const bookingWithLockedQuote = makeConfirmedBooking({
      pendingChange: {
        targetFlightId: new Types.ObjectId(pricierFlightId),
        oldTotalPrice: 1000,
        newTotalPrice: 1500,
        fareDifference: 500,
        currency: 'EGP',
        holdExpiresAt: new Date(Date.now() + 300_000),
      },
    });

    bookingModel.findById.mockReturnValueOnce(makeChain(bookingWithLockedQuote));
    flightModel.findById.mockImplementation((id: any) => {
      if (String(id) === pricierFlightId) return makeChain(driftedTargetFlight);
      if (String(id) === originalFlightId) return makeChain(origFlight);
      return makeChain(null);
    });
    flightModel.findOneAndUpdate
      .mockReturnValueOnce(makeChain(driftedTargetFlight))
      .mockReturnValueOnce(makeChain(origFlight));
    bookingModel.findOneAndUpdate.mockImplementationOnce((_f: any, update: any) =>
      makeChain({
        ...bookingWithLockedQuote,
        ...update.$set,
        pendingChange: undefined,
      }),
    );

    const finalized = await (service as any).finalizePendingFlightChange(bookingId, {
      amount: 500,
      currency: 'EGP',
    });

    expect(finalized.priceBreakdown.totalPrice).toBe(1500);
    expect(finalized.priceBreakdown.baseTotal).toBe(1500);
    expect(finalized.priceBreakdown.baseFarePerPassenger).toBe(1500);
  });

  it('prevents double-release in Path B catch if pendingChange was already cleared concurrently, and guards cancelBooking/cascadeCancel races', async () => {
    const confirmedBooking = makeConfirmedBooking();
    const origFlight = makeFlight();
    const pricierFlight = makeFlight({
      _id: new Types.ObjectId(pricierFlightId),
      flightNumber: 'MS888',
      cabins: [
        {
          cabinClass: CabinClass.ECONOMY,
          seatCount: 60,
          price: 1500,
          bookedSeats: 0,
          heldSeats: 0,
          takenSeats: [],
        },
      ],
    });

    flightModel.findById.mockImplementation((id: any) => {
      if (String(id) === originalFlightId) return makeChain(origFlight);
      if (String(id) === pricierFlightId) return makeChain(pricierFlight);
      return makeChain(null);
    });

    // 1. Path B Stripe throws, AND concurrent sweep already cleared pendingChange (atomic $unset returns null)
    bookingModel.findById.mockReturnValueOnce(makeChain(confirmedBooking));
    flightModel.findOneAndUpdate.mockReturnValueOnce(makeChain(pricierFlight)); // reserve heldSeats
    bookingModel.findOneAndUpdate
      .mockReturnValueOnce(
        makeChain({
          ...confirmedBooking,
          pendingChange: {
            targetFlightId: new Types.ObjectId(pricierFlightId),
            oldTotalPrice: 1000,
            newTotalPrice: 1500,
            fareDifference: 500,
            currency: 'EGP',
            holdExpiresAt: new Date(Date.now() + 600_000),
          },
        }),
      ) // attach pendingChange
      .mockReturnValueOnce(makeChain(null)); // catch $unset returns null (already cleared concurrently)
    paymentsServiceSpy.createFlightChangePayment.mockRejectedValueOnce(new Error('Stripe timeout'));

    flightModel.findOneAndUpdate.mockClear();
    flightModel.findOneAndUpdate.mockReturnValueOnce(makeChain(pricierFlight)); // reserve heldSeats only

    await expect(
      (service as any).changeFlight(bookingId, { newFlightId: pricierFlightId }, user),
    ).rejects.toThrow('Stripe timeout');

    // Only 1 flightModel.findOneAndUpdate call (the initial reserve); ZERO rollback release calls!
    expect(flightModel.findOneAndUpdate).toHaveBeenCalledTimes(1);

    // 2. cancelBooking when !priorPendingChange guards filter with pendingChange absent/null so concurrent changeFlight triggers ConflictException
    bookingModel.findById.mockReturnValueOnce(makeChain(confirmedBooking));
    bookingModel.findOneAndUpdate.mockReturnValueOnce(makeChain(null));
    await expect(
      service.cancelBooking(bookingId, { reason: 'Cancel race' }, user),
    ).rejects.toThrow(ConflictException);
    expect(bookingModel.findOneAndUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        _id: confirmedBooking._id,
        status: FlightBookingStatus.CONFIRMED,
        $or: [{ pendingChange: { $exists: false } }, { pendingChange: null }],
      }),
      expect.anything(),
      expect.anything(),
    );

    // 3. cascadeCancelFlightBookings uses atomic pre-image ({ new: false }) and releases a concurrently attached pendingChange target heldSeats
    const bookingWithoutPendingAtFindTime = makeConfirmedBooking();
    const bookingWithConcurrentPending = makeConfirmedBooking({
      pendingChange: {
        targetFlightId: new Types.ObjectId(pricierFlightId),
        oldTotalPrice: 1000,
        newTotalPrice: 1500,
        fareDifference: 500,
        currency: 'EGP',
        holdExpiresAt: new Date(Date.now() + 600_000),
      },
    });
    flightModel.findById.mockReturnValueOnce(makeChain(origFlight));
    flightModel.findOneAndUpdate.mockClear();
    flightModel.findOneAndUpdate
      .mockReturnValueOnce(makeChain({ ...origFlight, status: FlightStatus.CANCELLED }))
      .mockReturnValueOnce(makeChain(origFlight))
      .mockReturnValueOnce(makeChain(pricierFlight));
    bookingModel.find.mockReturnValueOnce(makeChain([bookingWithoutPendingAtFindTime]));
    bookingModel.findOneAndUpdate.mockReturnValueOnce(
      makeChain(bookingWithConcurrentPending),
    );
    settlementMock.retireIntent.mockClear();

    await flightsService.cancelFlight(originalFlightId, moderatorUser);

    expect(bookingModel.findOneAndUpdate).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ $unset: { pendingChange: 1 } }),
      { new: false },
    );
    expect(flightModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: new Types.ObjectId(pricierFlightId) }),
      expect.objectContaining({ $inc: { 'cabins.$[target].heldSeats': -1 } }),
      expect.anything(),
    );
    expect(settlementMock.retireIntent).toHaveBeenCalledWith(
      bookingWithConcurrentPending._id,
      undefined,
      'flight_change',
    );
  });
});
