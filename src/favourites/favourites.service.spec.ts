import { jest } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { Itinerary } from '../itineraries/schemas/itinerary.schema';
import { UserRole } from '../users/users-role.enum';
import { FavouritesService } from './favourites.service';
import { Favourite } from './schemas/favourite.schema';

interface StoredFav {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  itemType: 'hotel' | 'itinerary';
  itemId: Types.ObjectId;
  createdAt: Date;
}

interface StoredHotel {
  _id: Types.ObjectId;
  name: string;
  city: string;
  country: string;
  address: string;
  images: string[];
  averageRating: number;
  reviewCount: number;
  isActive: boolean;
}

interface StoredItinerary {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  title: string;
  country: string;
  startDate: Date;
  visibility: 'public' | 'private';
  isHidden: boolean;
  ownerDeactivated: boolean;
  days: Array<{ dayNumber: number; date: Date; city: string }>;
  linkedBookings?: Array<{
    bookingType: 'flight' | 'hotel';
    bookingReference: string;
    title: string;
    amount: number;
    currency: string;
  }>;
}

function makeChain<T>(resolveValue: () => T) {
  let selectSpec: string | null = null;
  let sortSpec: Record<string, number> | null = null;
  const chain = {
    select(spec: string) {
      selectSpec = spec;
      return chain;
    },
    sort(spec: Record<string, number>) {
      sortSpec = spec;
      return chain;
    },
    async lean() {
      let data = resolveValue() as unknown;
      if (Array.isArray(data) && sortSpec?.createdAt) {
        const dir = sortSpec.createdAt;
        data = [...data].sort(
          (a: StoredFav, b: StoredFav) =>
            (a.createdAt.getTime() - b.createdAt.getTime()) * dir,
        );
      }
      if (selectSpec && selectSpec.includes('-linkedBookings')) {
        if (Array.isArray(data)) {
          data = data.map((row: Record<string, unknown>) => {
            const copy = { ...row };
            delete copy.linkedBookings;
            return copy;
          });
        } else if (data && typeof data === 'object') {
          const copy = { ...(data as Record<string, unknown>) };
          delete copy.linkedBookings;
          data = copy;
        }
      }
      return data as T;
    },
  };
  return chain;
}

describe('BON-02 Favourites', () => {
  let service: FavouritesService;
  let favouritesStore: StoredFav[];
  let hotelsStore: StoredHotel[];
  let itinerariesStore: StoredItinerary[];

  const userId = new Types.ObjectId().toHexString();
  const ownerId = new Types.ObjectId();
  const activeHotelId = new Types.ObjectId().toHexString();
  const inactiveHotelId = new Types.ObjectId().toHexString();
  const publicItineraryId = new Types.ObjectId().toHexString();
  const privateItineraryId = new Types.ObjectId().toHexString();
  const hiddenItineraryId = new Types.ObjectId().toHexString();
  const deactivatedItineraryId = new Types.ObjectId().toHexString();

  function matchesFilter(
    doc: Record<string, unknown>,
    filter: Record<string, unknown>,
  ): boolean {
    for (const [key, expected] of Object.entries(filter)) {
      const actual = doc[key];
      if (expected && typeof expected === 'object' && !Types.ObjectId.isValid(expected as string)) {
        const cond = expected as Record<string, unknown>;
        if ('$in' in cond && Array.isArray(cond.$in)) {
          const ids = cond.$in.map((v) => String(v));
          if (!ids.includes(String(actual))) return false;
          continue;
        }
        if ('$ne' in cond) {
          if (actual === cond.$ne) return false;
          continue;
        }
      }
      if (String(actual) !== String(expected)) return false;
    }
    return true;
  }

  beforeEach(async () => {
    let clockTick = 0;
    favouritesStore = [];
    hotelsStore = [
      {
        _id: new Types.ObjectId(activeHotelId),
        name: 'Nile Palace Hotel',
        city: 'Cairo',
        country: 'Egypt',
        address: 'Corniche El Nil',
        images: ['https://images.unsplash.com/photo-1663344552935-5bdbaa92454b'],
        averageRating: 4.8,
        reviewCount: 42,
        isActive: true,
      },
      {
        _id: new Types.ObjectId(inactiveHotelId),
        name: 'Closed Resort',
        city: 'Alexandria',
        country: 'Egypt',
        address: 'Beach Rd',
        images: [],
        averageRating: 3.9,
        reviewCount: 5,
        isActive: false,
      },
    ];

    itinerariesStore = [
      {
        _id: new Types.ObjectId(publicItineraryId),
        ownerId,
        title: 'Cairo & Luxor Heritage Trail',
        country: 'Egypt',
        startDate: new Date('2026-12-20T00:00:00.000Z'),
        visibility: 'public',
        isHidden: false,
        ownerDeactivated: false,
        days: [{ dayNumber: 1, date: new Date('2026-12-20T00:00:00.000Z'), city: 'Cairo' }],
        linkedBookings: [
          {
            bookingType: 'flight',
            bookingReference: 'VOYA-SECRET-123',
            title: 'CAI -> LXR',
            amount: 4500,
            currency: 'EGP',
          },
        ],
      },
      {
        _id: new Types.ObjectId(privateItineraryId),
        ownerId,
        title: 'Private Trip',
        country: 'Egypt',
        startDate: new Date('2026-12-21T00:00:00.000Z'),
        visibility: 'private',
        isHidden: false,
        ownerDeactivated: false,
        days: [],
      },
      {
        _id: new Types.ObjectId(hiddenItineraryId),
        ownerId,
        title: 'Hidden Trip',
        country: 'Egypt',
        startDate: new Date('2026-12-22T00:00:00.000Z'),
        visibility: 'public',
        isHidden: true,
        ownerDeactivated: false,
        days: [],
      },
      {
        _id: new Types.ObjectId(deactivatedItineraryId),
        ownerId,
        title: 'Deactivated Owner Trip',
        country: 'Egypt',
        startDate: new Date('2026-12-23T00:00:00.000Z'),
        visibility: 'public',
        isHidden: false,
        ownerDeactivated: true,
        days: [],
      },
    ];

    const favouriteModelMock = {
      findOneAndUpdate: jest.fn(
        (
          filter: { userId: Types.ObjectId; itemType: 'hotel' | 'itinerary'; itemId: Types.ObjectId },
          update: { $setOnInsert: { userId: Types.ObjectId; itemType: 'hotel' | 'itinerary'; itemId: Types.ObjectId } },
        ) =>
          makeChain(() => {
            const existing = favouritesStore.find(
              (f) =>
                f.userId.equals(filter.userId) &&
                f.itemType === filter.itemType &&
                f.itemId.equals(filter.itemId),
            );
            if (existing) return existing;
            const created: StoredFav = {
              _id: new Types.ObjectId(),
              userId: update.$setOnInsert.userId,
              itemType: update.$setOnInsert.itemType,
              itemId: update.$setOnInsert.itemId,
              createdAt: new Date(Date.UTC(2026, 11, 1, 10, 0, ++clockTick)),
            };
            favouritesStore.push(created);
            return created;
          }),
      ),
      findOne: jest.fn((filter: Record<string, unknown>) =>
        makeChain(() => favouritesStore.find((f) => matchesFilter(f as unknown as Record<string, unknown>, filter)) ?? null),
      ),
      find: jest.fn((filter: Record<string, unknown>) =>
        makeChain(() =>
          favouritesStore.filter((f) => matchesFilter(f as unknown as Record<string, unknown>, filter)),
        ),
      ),
      deleteOne: jest.fn(async (filter: Record<string, unknown>) => {
        const before = favouritesStore.length;
        favouritesStore = favouritesStore.filter(
          (f) => !matchesFilter(f as unknown as Record<string, unknown>, filter),
        );
        return { deletedCount: before - favouritesStore.length };
      }),
    };

    const hotelModelMock = {
      findOne: jest.fn((filter: Record<string, unknown>) =>
        makeChain(
          () =>
            hotelsStore.find((h) => matchesFilter(h as unknown as Record<string, unknown>, filter)) ??
            null,
        ),
      ),
      find: jest.fn((filter: Record<string, unknown>) =>
        makeChain(() =>
          hotelsStore.filter((h) => matchesFilter(h as unknown as Record<string, unknown>, filter)),
        ),
      ),
    };

    const itineraryModelMock = {
      findOne: jest.fn((filter: Record<string, unknown>) =>
        makeChain(
          () =>
            itinerariesStore.find((it) =>
              matchesFilter(it as unknown as Record<string, unknown>, filter),
            ) ?? null,
        ),
      ),
      find: jest.fn((filter: Record<string, unknown>) =>
        makeChain(() =>
          itinerariesStore.filter((it) =>
            matchesFilter(it as unknown as Record<string, unknown>, filter),
          ),
        ),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FavouritesService,
        { provide: getModelToken(Favourite.name), useValue: favouriteModelMock },
        { provide: getModelToken(Hotel.name), useValue: hotelModelMock },
        { provide: getModelToken(Itinerary.name), useValue: itineraryModelMock },
      ],
    }).compile();

    service = module.get<FavouritesService>(FavouritesService);
  });

  it('saves an active hotel and a public itinerary idempotently and paginates with limit 10', async () => {
    const firstAdd = await service.add(userId, {
      itemType: 'hotel',
      itemId: activeHotelId,
    });
    const duplicateAdd = await service.add(userId, {
      itemType: 'hotel',
      itemId: activeHotelId,
    });
    await service.add(userId, {
      itemType: 'itinerary',
      itemId: publicItineraryId,
    });

    expect(firstAdd.saved).toBe(true);
    expect(String(duplicateAdd.favourite._id)).toBe(String(firstAdd.favourite._id));

    const list = await service.list(userId, { type: 'all', page: 1, limit: 10 });
    expect(list.total).toBe(2);
    expect(list.page).toBe(1);
    expect(list.limit).toBe(10);
    expect(list.totalPages).toBe(1);
    expect(
      (list.items.find((x) => x.itemType === 'itinerary')?.item as Record<string, unknown>)
        ?.linkedBookings,
    ).toBeUndefined();

    const ids = await service.listIds(userId);
    expect(ids).toEqual({
      hotelIds: [activeHotelId],
      itineraryIds: [publicItineraryId],
    });
  });

  it('rejects private/hidden/ownerDeactivated itinerary (404), inactive hotel (404), guest role (403), and malformed DELETE params (400)', async () => {
    await expect(
      service.add(userId, { itemType: 'itinerary', itemId: privateItineraryId }),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.add(userId, { itemType: 'itinerary', itemId: hiddenItineraryId }),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.add(userId, { itemType: 'itinerary', itemId: deactivatedItineraryId }),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.add(userId, { itemType: 'hotel', itemId: inactiveHotelId }),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.add(userId, { itemType: 'hotel', itemId: 'not-a-valid-objectid' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.remove(userId, 'bogus' as unknown as 'hotel', 'bad-id'),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.remove(userId, 'hotel', 'bad-id'),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.add(
        { id: userId, email: 'guest@voya.test', role: UserRole.GUEST },
        { itemType: 'hotel', itemId: activeHotelId },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('filters out itineraries that later became private/hidden/deactivated and inactive hotels before pagination', async () => {
    const extraPublicIds: string[] = [];
    for (let i = 0; i < 11; i += 1) {
      const id = new Types.ObjectId();
      extraPublicIds.push(id.toHexString());
      itinerariesStore.push({
        _id: id,
        ownerId,
        title: `Public Route ${i + 1}`,
        country: 'Egypt',
        startDate: new Date('2026-12-25T00:00:00.000Z'),
        visibility: 'public',
        isHidden: false,
        ownerDeactivated: false,
        days: [],
        linkedBookings: [
          {
            bookingType: 'hotel',
            bookingReference: `SECRET-${i}`,
            title: 'Private hotel ref',
            amount: 3000,
            currency: 'EGP',
          },
        ],
      });
    }

    // Save 12 public itineraries initially, plus 1 active hotel
    await service.add(userId, { itemType: 'hotel', itemId: activeHotelId });
    await service.add(userId, { itemType: 'itinerary', itemId: publicItineraryId });
    for (const id of extraPublicIds) {
      await service.add(userId, { itemType: 'itinerary', itemId: id });
    }

    // Now mutate 3 of those itineraries to become private, hidden, and ownerDeactivated,
    // and deactivate the saved hotel.
    itinerariesStore[0].visibility = 'private';
    itinerariesStore.find((it) => it._id.toHexString() === extraPublicIds[0])!.isHidden = true;
    itinerariesStore.find(
      (it) => it._id.toHexString() === extraPublicIds[1],
    )!.ownerDeactivated = true;
    hotelsStore[0].isActive = false;

    const page1 = await service.list(userId, { type: 'itinerary', page: 1, limit: 10 });
    expect(page1.total).toBe(9);
    expect(page1.totalPages).toBe(1);
    expect(page1.items).toHaveLength(9);
    expect(
      page1.items.every((x) => {
        const it = x.item as Record<string, unknown>;
        return (
          it.visibility === 'public' &&
          !it.isHidden &&
          !it.ownerDeactivated &&
          it.linkedBookings === undefined
        );
      }),
    ).toBe(true);

    // Inactive hotel is also dropped before pagination
    const hotelList = await service.list(userId, { type: 'hotel', page: 1, limit: 10 });
    expect(hotelList.total).toBe(0);
    expect(hotelList.items).toHaveLength(0);
    expect(hotelList.totalPages).toBe(0);

    // Removing a saved itinerary updates list cleanly
    const removed = await service.remove(userId, 'itinerary', extraPublicIds[2]);
    expect(removed).toEqual({ saved: false });
    const afterRemove = await service.list(userId, { type: 'itinerary', page: 1, limit: 5 });
    expect(afterRemove.total).toBe(8);
    expect(afterRemove.limit).toBe(5);
    expect(afterRemove.totalPages).toBe(2);
    expect(afterRemove.items).toHaveLength(5);
  });
});
