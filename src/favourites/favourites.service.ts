import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../common/auth-user';
import { Hotel, HotelDocument } from '../hotels/schemas/hotel.schema';
import { Itinerary } from '../itineraries/schemas/itinerary.schema';
import { UserRole } from '../users/users-role.enum';
import { AddFavouriteDto, ListFavouritesQueryDto } from './dtos/favourite.dto';
import {
  FAVOURITE_ITEM_TYPES,
  Favourite,
  FavouriteDocument,
  type FavouriteItemType,
} from './schemas/favourite.schema';

export interface HydratedFavouriteItem {
  _id: string;
  itemType: FavouriteItemType;
  itemId: string;
  createdAt: Date;
  item: Record<string, unknown>;
}

export interface PaginatedFavouritesResponse {
  items: HydratedFavouriteItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class FavouritesService {
  constructor(
    @InjectModel(Favourite.name)
    private readonly favouriteModel: Model<FavouriteDocument>,
    @InjectModel(Hotel.name)
    private readonly hotelModel: Model<HotelDocument>,
    @InjectModel(Itinerary.name)
    private readonly itineraryModel: Model<Itinerary>,
  ) {}

  private resolveUserId(user: AuthUser | string): Types.ObjectId {
    let rawId: string;
    if (typeof user === 'string') {
      rawId = user;
    } else {
      if (user.role === UserRole.GUEST) {
        throw new ForbiddenException('Guests cannot manage favourites.');
      }
      rawId = user.id;
    }

    if (!rawId || !Types.ObjectId.isValid(rawId)) {
      throw new BadRequestException('Invalid user identifier.');
    }
    return new Types.ObjectId(rawId);
  }

  private assertValidItemType(itemType: string): FavouriteItemType {
    if (!FAVOURITE_ITEM_TYPES.includes(itemType as FavouriteItemType)) {
      throw new BadRequestException(
        'Invalid itemType. Expected "hotel" or "itinerary".',
      );
    }
    return itemType as FavouriteItemType;
  }

  private assertValidObjectId(id: string, fieldName: string): Types.ObjectId {
    if (!id || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`Invalid ${fieldName}.`);
    }
    return new Types.ObjectId(id);
  }

  async add(user: AuthUser | string, dto: AddFavouriteDto) {
    const userId = this.resolveUserId(user);
    const itemType = this.assertValidItemType(dto.itemType);
    const itemId = this.assertValidObjectId(dto.itemId, 'itemId');

    if (itemType === 'hotel') {
      const hotel = await this.hotelModel
        .findOne({ _id: itemId, isActive: true })
        .select('_id')
        .lean();
      if (!hotel) {
        throw new NotFoundException('Hotel not found.');
      }
    } else {
      const itinerary = await this.itineraryModel
        .findOne({
          _id: itemId,
          visibility: 'public',
          isHidden: { $ne: true },
          ownerDeactivated: { $ne: true },
        })
        .select('_id')
        .lean();
      if (!itinerary) {
        throw new NotFoundException('Itinerary not found.');
      }
    }

    let favourite: Favourite | null = null;
    try {
      favourite = await this.favouriteModel
        .findOneAndUpdate(
          { userId, itemType, itemId },
          { $setOnInsert: { userId, itemType, itemId } },
          { upsert: true, new: true },
        )
        .lean();
    } catch (error: unknown) {
      const code = (error as { code?: number })?.code;
      if (code === 11000) {
        favourite = await this.favouriteModel
          .findOne({ userId, itemType, itemId })
          .lean();
      } else {
        throw error;
      }
    }

    return { saved: true, favourite };
  }

  async remove(user: AuthUser | string, itemType: string, itemId: string) {
    const userId = this.resolveUserId(user);
    const validType = this.assertValidItemType(itemType);
    const validItemId = this.assertValidObjectId(itemId, 'itemId');

    await this.favouriteModel.deleteOne({
      userId,
      itemType: validType,
      itemId: validItemId,
    });

    return { saved: false };
  }

  async list(
    user: AuthUser | string,
    query: ListFavouritesQueryDto = {},
  ): Promise<PaginatedFavouritesResponse> {
    const userId = this.resolveUserId(user);
    const type = query.type ?? 'all';
    if (type !== 'all' && type !== 'hotel' && type !== 'itinerary') {
      throw new BadRequestException(
        'Invalid type filter. Expected "all", "hotel", or "itinerary".',
      );
    }

    const page = Math.max(1, Math.floor(Number(query.page) || 1));
    const limit = Math.min(10, Math.max(1, Math.floor(Number(query.limit) || 10)));

    const favFilter: Record<string, unknown> = { userId };
    if (type !== 'all') {
      favFilter.itemType = type;
    }

    const favs = await this.favouriteModel
      .find(favFilter)
      .sort({ createdAt: -1 })
      .lean();

    if (favs.length === 0) {
      return { items: [], total: 0, page, limit, totalPages: 0 };
    }

    const hotelIds = favs
      .filter((f) => f.itemType === 'hotel')
      .map((f) => f.itemId);
    const itineraryIds = favs
      .filter((f) => f.itemType === 'itinerary')
      .map((f) => f.itemId);

    const [hotels, itineraries] = await Promise.all([
      hotelIds.length > 0
        ? this.hotelModel
            .find({ _id: { $in: hotelIds }, isActive: true })
            .lean()
        : Promise.resolve([]),
      itineraryIds.length > 0
        ? this.itineraryModel
            .find({
              _id: { $in: itineraryIds },
              visibility: 'public',
              isHidden: { $ne: true },
              ownerDeactivated: { $ne: true },
            })
            .select('-linkedBookings')
            .lean()
        : Promise.resolve([]),
    ]);

    const hotelMap = new Map<string, Record<string, unknown>>();
    for (const h of hotels as Array<Record<string, unknown>>) {
      if (h.isActive !== false) {
        hotelMap.set(String(h._id), h);
      }
    }

    const itineraryMap = new Map<string, Record<string, unknown>>();
    for (const it of itineraries as Array<Record<string, unknown>>) {
      if (
        it.visibility === 'public' &&
        !it.isHidden &&
        !it.ownerDeactivated
      ) {
        const sanitized = { ...it };
        delete sanitized.linkedBookings;
        itineraryMap.set(String(it._id), sanitized);
      }
    }

    const hydrated: HydratedFavouriteItem[] = [];
    for (const fav of favs) {
      const idStr = String(fav.itemId);
      const item =
        fav.itemType === 'hotel'
          ? hotelMap.get(idStr)
          : itineraryMap.get(idStr);
      if (!item) continue;
      hydrated.push({
        _id: String(fav._id),
        itemType: fav.itemType,
        itemId: idStr,
        createdAt: fav.createdAt,
        item,
      });
    }

    const total = hydrated.length;
    const totalPages = Math.ceil(total / limit);
    const start = (page - 1) * limit;
    const items = hydrated.slice(start, start + limit);

    return { items, total, page, limit, totalPages };
  }

  async listIds(
    user: AuthUser | string,
  ): Promise<{ hotelIds: string[]; itineraryIds: string[] }> {
    const userId = this.resolveUserId(user);
    const favs = await this.favouriteModel
      .find({ userId })
      .select('itemType itemId')
      .lean();

    if (favs.length === 0) {
      return { hotelIds: [], itineraryIds: [] };
    }

    const candidateHotelIds = favs
      .filter((f) => f.itemType === 'hotel')
      .map((f) => f.itemId);
    const candidateItineraryIds = favs
      .filter((f) => f.itemType === 'itinerary')
      .map((f) => f.itemId);

    const [liveHotels, liveItineraries] = await Promise.all([
      candidateHotelIds.length > 0
        ? this.hotelModel
            .find({ _id: { $in: candidateHotelIds }, isActive: true })
            .select('_id')
            .lean()
        : Promise.resolve([]),
      candidateItineraryIds.length > 0
        ? this.itineraryModel
            .find({
              _id: { $in: candidateItineraryIds },
              visibility: 'public',
              isHidden: { $ne: true },
              ownerDeactivated: { $ne: true },
            })
            .select('_id')
            .lean()
        : Promise.resolve([]),
    ]);

    return {
      hotelIds: liveHotels.map((h) => String(h._id)),
      itineraryIds: liveItineraries.map((it) => String(it._id)),
    };
  }
}
