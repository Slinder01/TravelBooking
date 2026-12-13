import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import mongoose, { Types } from 'mongoose';
import { ItinerariesService } from './itineraries.service';
import { ItinerariesController } from './itineraries.controller';
import { ItineraryPdfService } from './itinerary-pdf.service';
import { Itinerary, ItinerarySchema } from './schemas/itinerary.schema';
import { FxService } from './fx.service';
import { UploadsService } from '../uploads/uploads.service';
import { OptionalJwtAuthGuard } from '../common/guards/jwt-auth/optional-jwt-auth.guard';
import { FlightBooking } from '../flight-bookings/schemas/flight-booking.schema';
import { Booking } from '../hotels/schemas/booking.schema';
import { Flight } from '../flights/schemas/flight.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { UserRole } from '../users/users-role.enum';

type AnyFn = (...args: any[]) => any;

const localMongoose = new mongoose.Mongoose();
const LocalItineraryModel = localMongoose.model('ItineraryBonusSpecModel', ItinerarySchema);

describe('ITN-27 Link Bookings to Itinerary', () => {
  let service: ItinerariesService;
  let mockItineraryModel: any;
  let mockFlightBookingModel: any;
  let mockHotelBookingModel: any;
  let mockFlightModel: any;
  let mockHotelModel: any;

  const userId = new Types.ObjectId().toString();
  const otherUserId = new Types.ObjectId().toString();
  const user = { id: userId, email: 'traveler@example.com', role: UserRole.REGISTERED_USER };
  const otherUser = { id: otherUserId, email: 'other@example.com', role: UserRole.REGISTERED_USER };

  let itineraryDoc: any;
  let secondItineraryDoc: any;
  let publicItineraryDoc: any;
  let itineraryId: string;
  let secondItineraryId: string;
  let publicItineraryId: string;
  let dayId: string;
  let day2Id: string;
  let secondItDayId: string;

  const hbId = new Types.ObjectId().toString();
  const fbId = new Types.ObjectId().toString();
  const otherUserFbId = new Types.ObjectId().toString();
  const pendingFbId = new Types.ObjectId().toString();
  const flightDocId = new Types.ObjectId().toString();
  const hotelDocId = new Types.ObjectId().toString();

  let flightBookingsDb: Map<string, any>;
  let hotelBookingsDb: Map<string, any>;

  const attachSave = (doc: any) => {
    doc.save = jest.fn<AnyFn>().mockImplementation(async () => doc);
    doc.deleteOne = jest.fn<AnyFn>().mockResolvedValue({ deletedCount: 1 });
    return doc;
  };

  beforeEach(async () => {
    itineraryDoc = attachSave(
      new LocalItineraryModel({
        ownerId: new Types.ObjectId(userId),
        title: 'Egypt Escape',
        country: 'Egypt',
        countries: ['Egypt'],
        startDate: new Date('2026-08-01T00:00:00.000Z'),
        visibility: 'private',
        days: [
          {
            dayNumber: 1,
            date: new Date('2026-08-01T00:00:00.000Z'),
            city: 'Cairo',
            activities: [],
            budgets: [],
          },
          {
            dayNumber: 2,
            date: new Date('2026-08-02T00:00:00.000Z'),
            city: 'Luxor',
            activities: [],
            budgets: [],
          },
        ],
        transportCosts: [],
      }),
    );

    secondItineraryDoc = attachSave(
      new LocalItineraryModel({
        ownerId: new Types.ObjectId(userId),
        title: 'Nile Extension',
        country: 'Egypt',
        countries: ['Egypt'],
        startDate: new Date('2026-08-01T00:00:00.000Z'),
        visibility: 'private',
        days: [
          {
            dayNumber: 1,
            date: new Date('2026-08-01T00:00:00.000Z'),
            city: 'Cairo',
            activities: [],
            budgets: [],
          },
        ],
        transportCosts: [],
      }),
    );

    publicItineraryDoc = attachSave(
      new LocalItineraryModel({
        ownerId: new Types.ObjectId(userId),
        title: 'Public Egypt Guide',
        country: 'Egypt',
        countries: ['Egypt'],
        startDate: new Date('2026-09-01T00:00:00.000Z'),
        visibility: 'public',
        isHidden: false,
        ownerDeactivated: false,
        days: [
          {
            dayNumber: 1,
            date: new Date('2026-09-01T00:00:00.000Z'),
            city: 'Cairo',
            activities: [],
            budgets: [],
          },
        ],
        transportCosts: [],
      }),
    );

    itineraryId = itineraryDoc._id.toString();
    secondItineraryId = secondItineraryDoc._id.toString();
    publicItineraryId = publicItineraryDoc._id.toString();
    dayId = itineraryDoc.days[0]._id.toString();
    day2Id = itineraryDoc.days[1]._id.toString();
    secondItDayId = secondItineraryDoc.days[0]._id.toString();

    flightBookingsDb = new Map([
      [
        fbId,
        {
          _id: new Types.ObjectId(fbId),
          userId: new Types.ObjectId(userId),
          flightId: new Types.ObjectId(flightDocId),
          status: 'CONFIRMED',
          bookingReference: 'VOYA-FLT-01',
          priceBreakdown: { totalPrice: 1000, currency: 'EGP' },
        },
      ],
      [
        otherUserFbId,
        {
          _id: new Types.ObjectId(otherUserFbId),
          userId: new Types.ObjectId(otherUserId),
          flightId: new Types.ObjectId(flightDocId),
          status: 'CONFIRMED',
          bookingReference: 'VOYA-OTH-99',
          priceBreakdown: { totalPrice: 1500, currency: 'EGP' },
        },
      ],
      [
        pendingFbId,
        {
          _id: new Types.ObjectId(pendingFbId),
          userId: new Types.ObjectId(userId),
          flightId: new Types.ObjectId(flightDocId),
          status: 'PENDING_PAYMENT',
          bookingReference: 'VOYA-PND-02',
          priceBreakdown: { totalPrice: 900, currency: 'EGP' },
        },
      ],
    ]);

    hotelBookingsDb = new Map([
      [
        hbId,
        {
          _id: new Types.ObjectId(hbId),
          userId: new Types.ObjectId(userId),
          hotelId: new Types.ObjectId(hotelDocId),
          status: 'confirmed',
          totalPrice: 2000,
          currency: 'EGP',
        },
      ],
    ]);

    const itinerariesById = new Map<string, any>([
      [itineraryId, itineraryDoc],
      [secondItineraryId, secondItineraryDoc],
      [publicItineraryId, publicItineraryDoc],
    ]);

    mockItineraryModel = {
      findById: jest.fn<AnyFn>().mockImplementation(async (id: any) => {
        return itinerariesById.get(String(id)) ?? null;
      }),
      findOne: jest.fn<AnyFn>().mockImplementation((query: any) => {
        const doc = itinerariesById.get(String(query?._id)) ?? null;
        return {
          select: jest.fn<AnyFn>().mockImplementation(async (proj: string) => {
            if (!doc) return null;
            const obj = doc.toObject();
            if (typeof proj === 'string' && proj.includes('-linkedBookings')) {
              delete obj.linkedBookings;
            }
            return obj;
          }),
        };
      }),
      create: jest.fn<AnyFn>().mockImplementation(async (data: any) => {
        const created = attachSave(new LocalItineraryModel(data));
        itinerariesById.set(created._id.toString(), created);
        return created;
      }),
    };

    mockFlightBookingModel = {
      findById: jest.fn<AnyFn>().mockImplementation(async (id: any) => {
        return flightBookingsDb.get(String(id)) ?? null;
      }),
      find: jest.fn<AnyFn>().mockImplementation(async (query: any) => {
        const ids = (query?._id?.$in ?? []).map((x: any) => String(x));
        return ids.map((id: string) => flightBookingsDb.get(id)).filter(Boolean);
      }),
    };

    mockHotelBookingModel = {
      findById: jest.fn<AnyFn>().mockImplementation(async (id: any) => {
        return hotelBookingsDb.get(String(id)) ?? null;
      }),
      find: jest.fn<AnyFn>().mockImplementation(async (query: any) => {
        const ids = (query?._id?.$in ?? []).map((x: any) => String(x));
        return ids.map((id: string) => hotelBookingsDb.get(id)).filter(Boolean);
      }),
    };

    mockFlightModel = {
      findById: jest.fn<AnyFn>().mockImplementation(async (id: any) => {
        if (String(id) === flightDocId) {
          return {
            _id: new Types.ObjectId(flightDocId),
            flightNumber: 'MS101',
            departureAirportIata: 'CAI',
            arrivalAirportIata: 'LXR',
          };
        }
        return null;
      }),
    };

    mockHotelModel = {
      findById: jest.fn<AnyFn>().mockImplementation(async (id: any) => {
        if (String(id) === hotelDocId) {
          return {
            _id: new Types.ObjectId(hotelDocId),
            name: 'Nile Palace Hotel',
          };
        }
        return null;
      }),
    };

    const mockFxService = {
      assertSupported: jest.fn<AnyFn>().mockImplementation(async (c: string) => String(c).toUpperCase()),
      convert: jest.fn<AnyFn>().mockImplementation(async (amount: number, from: string, to: string) => {
        if (from.toUpperCase() === to.toUpperCase()) return amount;
        if (from.toUpperCase() === 'USD' && to.toUpperCase() === 'EGP') return amount * 50;
        return amount;
      }),
      rateDate: jest.fn<AnyFn>().mockReturnValue('2026-12-13'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ItinerariesService,
        UploadsService,
        { provide: FxService, useValue: mockFxService },
        { provide: getModelToken(Itinerary.name), useValue: mockItineraryModel },
        { provide: getModelToken(FlightBooking.name), useValue: mockFlightBookingModel },
        { provide: getModelToken(Booking.name), useValue: mockHotelBookingModel },
        { provide: getModelToken(Flight.name), useValue: mockFlightModel },
        { provide: getModelToken(Hotel.name), useValue: mockHotelModel },
      ],
    }).compile();

    service = module.get<ItinerariesService>(ItinerariesService);
  });

  it('links owned CONFIRMED hotel & flight bookings and folds live prices into accommodation, intercityTransport, and grandTotal', async () => {
    const hotelLink = await service.linkBooking(
      itineraryId,
      { bookingType: 'hotel', bookingId: hbId, dayId },
      user,
    );
    const flightLink = await service.linkBooking(
      itineraryId,
      { bookingType: 'flight', bookingId: fbId, dayId: day2Id },
      user,
    );

    expect(hotelLink.title).toBe('Nile Palace Hotel');
    expect(hotelLink.bookingReference).toBe('HTL-' + hbId.slice(-6).toUpperCase());
    expect(flightLink.title).toBe('MS101 CAI -> LXR');
    expect(flightLink.bookingReference).toBe('VOYA-FLT-01');

    const summary = await service.budgetSummary(itineraryId, 'EGP', user);
    expect(summary.byCategory.accommodation).toBeGreaterThanOrEqual(2000);
    expect(summary.byCity.Cairo).toBe(2000);
    expect(summary.intercityTransport).toBeGreaterThanOrEqual(1000);
    expect(summary.linkedBookingsTotal).toBe(3000);
    expect(summary.grandTotal).toBe(3000);

    // Live pricing & FX conversion check: updating live flight price + currency reflects immediately in summarize()
    flightBookingsDb.get(fbId).priceBreakdown = { totalPrice: 28, currency: 'USD' };
    const updatedSummary = await service.budgetSummary(itineraryId, 'EGP', user);
    expect(updatedSummary.intercityTransport).toBe(1400);
    expect(updatedSummary.linkedBookingsTotal).toBe(3400);
    expect(updatedSummary.grandTotal).toBe(3400);

    // Same booking MAY be linked to a different itinerary
    const secondLink = await service.linkBooking(
      secondItineraryId,
      { bookingType: 'flight', bookingId: fbId, dayId: secondItDayId },
      user,
    );
    expect(String(secondLink.bookingId)).toBe(fbId);

    // Unlink removes it cleanly
    const removed = await service.unlinkBooking(itineraryId, String(flightLink._id), user);
    expect(removed).toEqual({ deleted: true });
    const afterUnlink = await service.budgetSummary(itineraryId, 'EGP', user);
    expect(afterUnlink.linkedBookingsTotal).toBe(2000);
    expect(afterUnlink.intercityTransport).toBe(0);
  });

  it('rejects another user booking (403), unconfirmed booking (400), duplicate in same itinerary (409), and missing day (404)', async () => {
    await service.linkBooking(itineraryId, { bookingType: 'flight', bookingId: fbId, dayId }, user);

    await expect(
      service.linkBooking(itineraryId, { bookingType: 'flight', bookingId: otherUserFbId, dayId }, user),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.linkBooking(itineraryId, { bookingType: 'flight', bookingId: pendingFbId, dayId }, user),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.linkBooking(itineraryId, { bookingType: 'flight', bookingId: fbId, dayId }, user),
    ).rejects.toThrow(ConflictException);

    await expect(
      service.linkBooking(
        itineraryId,
        { bookingType: 'hotel', bookingId: hbId, dayId: new Types.ObjectId().toString() },
        user,
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('prunes linkedBookings when removeDay() deletes their day, excludes cancelled bookings from summarize(), and strips linkedBookings from getPublic(), clone(), and non-owner summarize()', async () => {
    await service.linkBooking(itineraryId, { bookingType: 'hotel', bookingId: hbId, dayId }, user);
    await service.linkBooking(itineraryId, { bookingType: 'flight', bookingId: fbId, dayId: day2Id }, user);

    // Non-owner summarize (includeLinkedBookings = false) must hide linked bookings
    const nonOwnerSummary = await service.summarize(itineraryDoc, 'EGP', false);
    expect(nonOwnerSummary.linkedBookingsTotal).toBe(0);
    expect(nonOwnerSummary.grandTotal).toBe(0);

    // Cancelling live flight booking excludes it from summarize()
    flightBookingsDb.get(fbId).status = 'CANCELLED';
    const afterCancel = await service.budgetSummary(itineraryId, 'EGP', user);
    expect(afterCancel.linkedBookingsTotal).toBe(2000);
    expect(afterCancel.intercityTransport).toBe(0);

    // removeDay prunes linkedBookings for deleted day without crashing summarize()
    await service.removeDay(itineraryId, dayId, user);
    await expect(service.budgetSummary(itineraryId, 'EGP', user)).resolves.toMatchObject({
      linkedBookingsTotal: 0,
      grandTotal: 0,
    });

    // Public itinerary strips linkedBookings via .select('-linkedBookings')
    await service.linkBooking(
      publicItineraryId,
      { bookingType: 'hotel', bookingId: hbId, dayId: publicItineraryDoc.days[0]._id.toString() },
      user,
    );
    const pub = await service.getPublic(publicItineraryId);
    expect((pub as any).linkedBookings).toBeUndefined();

    // Clone initializes linkedBookings: [] (zero private booking leaks!)
    const cloned: any = await service.clone(publicItineraryId, otherUser);
    expect(cloned.linkedBookings).toEqual([]);
  });
});

describe('ITN-28 Itinerary PDF Export', () => {
  let service: ItinerariesService;
  let pdfService: ItineraryPdfService;
  let mockItineraryModel: any;
  let mockFlightBookingModel: any;
  let mockHotelBookingModel: any;

  const ownerId = new Types.ObjectId().toString();
  const otherUserId = new Types.ObjectId().toString();
  const ownerUser = { id: ownerId, email: 'owner@example.com', role: UserRole.REGISTERED_USER };
  const otherUser = { id: otherUserId, email: 'other@example.com', role: UserRole.REGISTERED_USER };

  let privateItineraryDoc: any;
  let publicItineraryDoc: any;
  let hiddenPublicDoc: any;
  let privateItineraryId: string;
  let publicItineraryId: string;
  let hiddenPublicId: string;

  const hbId = new Types.ObjectId().toString();

  beforeEach(async () => {
    const publicDayId = new Types.ObjectId();

    privateItineraryDoc = new LocalItineraryModel({
      ownerId: new Types.ObjectId(ownerId),
      title: 'Private Nile Retreat',
      country: 'Egypt',
      countries: ['Egypt'],
      startDate: new Date('2026-08-01T00:00:00.000Z'),
      visibility: 'private',
      days: [
        {
          dayNumber: 1,
          date: new Date('2026-08-01T00:00:00.000Z'),
          city: 'Cairo',
          activities: [{ title: 'Egyptian Museum', startTime: '09:00', location: 'Tahrir Square' }],
          budgets: [{ category: 'food', amount: 250, currency: 'EGP', note: 'Lunch' }],
        },
      ],
      transportCosts: [],
      linkedBookings: [],
    });

    publicItineraryDoc = new LocalItineraryModel({
      ownerId: new Types.ObjectId(ownerId),
      title: 'Cairo & Luxor Heritage Trip!',
      country: 'Egypt',
      countries: ['Egypt'],
      startDate: new Date('2026-09-01T00:00:00.000Z'),
      visibility: 'public',
      isHidden: false,
      ownerDeactivated: false,
      days: [
        {
          _id: publicDayId,
          dayNumber: 1,
          date: new Date('2026-09-01T00:00:00.000Z'),
          city: 'Cairo',
          activities: [
            {
              title: 'Pyramids of Giza',
              startTime: '08:30',
              location: 'Giza Plateau',
              description: 'Morning guided tour of the Great Pyramid.',
            },
          ],
          budgets: [{ category: 'activities', amount: 500, currency: 'EGP', note: 'Tickets' }],
        },
      ],
      transportCosts: [{ fromCity: 'Cairo', toCity: 'Luxor', mode: 'train', amount: 800, currency: 'EGP' }],
      linkedBookings: [
        {
          _id: new Types.ObjectId(),
          bookingType: 'hotel',
          bookingId: new Types.ObjectId(hbId),
          dayId: publicDayId,
          bookingReference: 'HTL-SECRET1',
          title: 'Private Suite Hotel',
          amount: 4500,
          currency: 'EGP',
          linkedAt: new Date(),
        },
      ],
    });

    hiddenPublicDoc = new LocalItineraryModel({
      ownerId: new Types.ObjectId(ownerId),
      title: 'Moderated Trip',
      country: 'Egypt',
      countries: ['Egypt'],
      startDate: new Date('2026-10-01T00:00:00.000Z'),
      visibility: 'public',
      isHidden: true,
      ownerDeactivated: false,
      days: [],
      transportCosts: [],
      linkedBookings: [],
    });

    privateItineraryId = privateItineraryDoc._id.toString();
    publicItineraryId = publicItineraryDoc._id.toString();
    hiddenPublicId = hiddenPublicDoc._id.toString();

    const byId = new Map<string, any>([
      [privateItineraryId, privateItineraryDoc],
      [publicItineraryId, publicItineraryDoc],
      [hiddenPublicId, hiddenPublicDoc],
    ]);

    mockItineraryModel = {
      findById: jest.fn<AnyFn>().mockImplementation(async (id: any) => byId.get(String(id)) ?? null),
    };

    mockFlightBookingModel = {
      find: jest.fn<AnyFn>().mockResolvedValue([]),
    };

    mockHotelBookingModel = {
      find: jest.fn<AnyFn>().mockResolvedValue([
        {
          _id: new Types.ObjectId(hbId),
          userId: new Types.ObjectId(ownerId),
          status: 'confirmed',
          totalPrice: 4500,
          currency: 'EGP',
        },
      ]),
    };

    const mockFxService = {
      assertSupported: jest.fn<AnyFn>().mockImplementation(async (c: string) => String(c).toUpperCase()),
      convert: jest.fn<AnyFn>().mockImplementation(async (amount: number) => amount),
      rateDate: jest.fn<AnyFn>().mockReturnValue('2026-12-13'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ItinerariesService,
        ItineraryPdfService,
        UploadsService,
        { provide: FxService, useValue: mockFxService },
        { provide: getModelToken(Itinerary.name), useValue: mockItineraryModel },
        { provide: getModelToken(FlightBooking.name), useValue: mockFlightBookingModel },
        { provide: getModelToken(Booking.name), useValue: mockHotelBookingModel },
      ],
    }).compile();

    service = module.get<ItinerariesService>(ItinerariesService);
    pdfService = module.get<ItineraryPdfService>(ItineraryPdfService);
  });

  it('renders a valid %PDF- buffer with Unicode characters using bundled TTF fonts', async () => {
    const unicodeItinerary = {
      title: 'القاهرة — Café München & Zürich',
      country: 'Egypt, Germany, Switzerland',
      countries: ['Egypt', 'Germany', 'Switzerland'],
      startDate: new Date('2026-09-01T00:00:00.000Z'),
      days: [
        {
          _id: new Types.ObjectId(),
          dayNumber: 1,
          date: new Date('2026-09-01T00:00:00.000Z'),
          city: 'القاهرة / Cairo',
          activities: [
            {
              title: 'Café El-Fishawy — خان الخليلي',
              startTime: '18:00',
              location: 'Khan el-Khalili',
              description: 'Mint tea & evening walk (€15 / EGP 750).',
            },
          ],
          budgets: [{ category: 'food', amount: 750, currency: 'EGP', note: 'Dinner' }],
        },
      ],
      transportCosts: [{ fromCity: 'Cairo', toCity: 'München', mode: 'flight', amount: 12000, currency: 'EGP' }],
      linkedBookings: [],
    };
    const sampleSummary = {
      currency: 'EGP',
      rateDate: '2026-12-13',
      byCategory: { food: 750, accommodation: 0, local_transport: 0, activities: 0 },
      byCity: { 'القاهرة / Cairo': 750 },
      intercityTransport: 12000,
      linkedBookingsTotal: 0,
      grandTotal: 12750,
    };

    const buf = await pdfService.renderItineraryPdf(unicodeItinerary, sampleSummary, {
      includeLinkedBookings: false,
    });
    expect(buf).toBeInstanceOf(Buffer);
    expect(buf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(buf.length).toBeGreaterThan(1000);
    expect(buf.toString('latin1')).toContain('DejaVuSans');
  });

  it('excludes linkedBookings from public PDF budget summary (includeLinkedBookings=false), forbids logged-in non-owner on private (403), and returns 404 to guest on private', async () => {
    const renderSpy = jest.spyOn(pdfService, 'renderItineraryPdf');

    await expect(service.exportPdf(privateItineraryId, 'EGP', otherUser)).rejects.toThrow(ForbiddenException);
    await expect(service.exportPdf(privateItineraryId, 'EGP', undefined)).rejects.toThrow(NotFoundException);

    // Hidden public itinerary also blocks non-owner (403) and guest (404), but allows owner
    await expect(service.exportPdf(hiddenPublicId, 'EGP', otherUser)).rejects.toThrow(ForbiddenException);
    await expect(service.exportPdf(hiddenPublicId, 'EGP', undefined)).rejects.toThrow(NotFoundException);
    const ownerHidden = await service.exportPdf(hiddenPublicId, 'EGP', ownerUser);
    expect(ownerHidden.buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    // Guest exporting public itinerary: excludes private linkedBookings spend
    renderSpy.mockClear();
    const pub = await service.exportPdf(publicItineraryId, 'EGP', undefined);
    expect(pub.buffer).toBeInstanceOf(Buffer);
    expect(pub.buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(pub.filename).toMatch(/^itinerary-[a-z0-9-]+\.pdf$/);
    expect(pub.filename).toBe('itinerary-cairo-luxor-heritage-trip.pdf');
    expect(renderSpy).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ linkedBookingsTotal: 0, grandTotal: 1300 }),
      { includeLinkedBookings: false },
    );

    // Owner exporting same itinerary: includes linkedBookings spend (500 + 800 + 4500 = 5800)
    renderSpy.mockClear();
    const own = await service.exportPdf(publicItineraryId, 'EGP', ownerUser);
    expect(own.buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(renderSpy).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ linkedBookingsTotal: 4500, grandTotal: 5800 }),
      { includeLinkedBookings: true },
    );
  });

  it('OptionalJwtAuthGuard falls back to guest (null) on expired/invalid JWT instead of throwing 401', () => {
    const guard = new OptionalJwtAuthGuard();
    expect(guard.handleRequest(new Error('jwt expired'), null)).toBeNull();
    expect(guard.handleRequest(null, false as any)).toBeNull();
    expect(guard.handleRequest(null, ownerUser)).toEqual(ownerUser);
  });

  it('ItinerariesController.exportPdf awaits exportPdf before writing response headers and sets PDF attachment headers on success', async () => {
    const controller = new ItinerariesController(service, {} as any, {} as any);
    const res = {
      setHeader: jest.fn<AnyFn>(),
      send: jest.fn<AnyFn>(),
    } as any;

    // Rejected export must NOT touch response headers (prevents ERR_HTTP_HEADERS_SENT)
    await expect(controller.exportPdf(privateItineraryId, 'EGP', undefined, res)).rejects.toThrow(
      NotFoundException,
    );
    expect(res.setHeader).not.toHaveBeenCalled();
    expect(res.send).not.toHaveBeenCalled();

    // Successful export writes PDF headers and buffer
    await controller.exportPdf(publicItineraryId, undefined, undefined, res);
    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'application/pdf');
    expect(res.setHeader).toHaveBeenCalledWith(
      'Content-Disposition',
      'attachment; filename="itinerary-cairo-luxor-heritage-trip.pdf"',
    );
    expect(res.send).toHaveBeenCalledWith(expect.any(Buffer));
  });
});
