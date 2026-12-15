import { stayDates, overlappingStays } from './stay';
import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Hotel, HotelDocument } from './schemas/hotel.schema';
import { Room, RoomDocument } from './schemas/room.schema';
import { Booking } from './schemas/booking.schema'; 
import { RoomAvailability, RoomAvailabilityDocument } from './schemas/room-availability.schema';
import { CreateHotelDto } from './dto/create-hotel.dto';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { HotelPolicyDto } from './dto/hotel-policy.dto';
import { SearchHotelDto } from './dto/search-hotel.dto';
import { UpdateHotelDto } from './dto/update-hotel.dto';
import { CreateRoomAvailabilityDto } from './dto/create-room-availability.dto';
import { UpdateRoomAvailabilityDto } from './dto/update-room-availability.dto';
import { UploadsService } from '../uploads/uploads.service';
import { UserRole } from '../users/users-role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

const MAX_HOTEL_PHOTOS = 5;
const MAX_AVAILABILITY_RANGE_DAYS = 366;
const DAY_MS = 86_400_000;

@Injectable()
export class HotelService {
  constructor(
    @InjectModel(Hotel.name) private hotelModel: Model<HotelDocument>,
    @InjectModel(Room.name) private roomModel: Model<RoomDocument>,
    @InjectModel(RoomAvailability.name) private roomAvailabilityModel: Model<RoomAvailabilityDocument>,
    @InjectModel(Booking.name) private bookingModel: Model<Booking>,
    private readonly uploadsService: UploadsService,
  ) {}

  private assertValidObjectId(id: string, label: string): void {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException(`${label} with ID ${id} not found`);
    }
  }

  private assertHotelAccess(hotel: HotelDocument, currentUser: AuthenticatedUser): void {
    if (currentUser.role === UserRole.ADMINISTRATOR) return;
    const hotelId = String(hotel._id);
    const isModeratorOwner =
      Boolean(hotel.moderatorId) && String(hotel.moderatorId) === String(currentUser.id);
    const isAssignedHotel =
      Boolean(currentUser.hotelId) && String(currentUser.hotelId) === hotelId;
    if (!isModeratorOwner && !isAssignedHotel) {
      throw new ForbiddenException('You can only manage your assigned hotel');
    }
  }

  private async findHotelForAccess(
    hotelId: string,
    currentUser: AuthenticatedUser,
  ): Promise<HotelDocument> {
    this.assertValidObjectId(hotelId, 'Hotel');
    const hotel = await this.hotelModel.findById(hotelId).exec();
    if (!hotel) {
      throw new NotFoundException(`Hotel with ID ${hotelId} not found`);
    }
    this.assertHotelAccess(hotel, currentUser);
    return hotel;
  }

  private toUtcMidnight(dateStr: string, fieldName: string): Date {
    const parsed = new Date(dateStr);
    if (!Number.isFinite(parsed.getTime())) {
      throw new BadRequestException(`Invalid ${fieldName} date`);
    }
    return new Date(
      Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()),
    );
  }

  private expandUtcDateRange(startStr: string, endStr: string): Date[] {
    const start = this.toUtcMidnight(startStr, 'startDate');
    const end = this.toUtcMidnight(endStr, 'endDate');
    if (end < start) {
      throw new BadRequestException('endDate must be on or after startDate');
    }
    const dayCount = Math.floor((end.getTime() - start.getTime()) / DAY_MS) + 1;
    if (dayCount > MAX_AVAILABILITY_RANGE_DAYS) {
      throw new BadRequestException(
        `Date range cannot exceed ${MAX_AVAILABILITY_RANGE_DAYS} days`,
      );
    }
    const dates: Date[] = [];
    for (let i = 0; i < dayCount; i += 1) {
      dates.push(new Date(start.getTime() + i * DAY_MS));
    }
    return dates;
  }

  async create(createHotelDto: CreateHotelDto, moderatorId: string): Promise<Hotel> {
    const newHotel = new this.hotelModel({
      ...createHotelDto,
      moderatorId,
    });
    return newHotel.save();
  }

  async findAll(includeInactive = false): Promise<Hotel[]> {
    const filter = includeInactive ? {} : { isActive: { $ne: false } };
    return this.hotelModel.find(filter).sort({ createdAt: -1 }).exec();
  }

  async findOne(id: string, includeInactive = false): Promise<any> {
    this.assertValidObjectId(id, 'Hotel');
    const filter = includeInactive ? { _id: id } : { _id: id, isActive: { $ne: false } };
    const hotel = await this.hotelModel.findOne(filter).exec();
    if (!hotel) {
      throw new NotFoundException(`Hotel with ID ${id} not found`);
    }
    const rooms = await this.roomModel
      .find({ hotelId: hotel._id, isAvailable: { $ne: false } })
      .sort({ roomNumber: 1 })
      .lean()
      .exec();
    return { ...hotel.toObject(), rooms };
  }

  async createRoom(
    hotelId: string,
    createRoomDto: CreateRoomDto,
    currentUser: AuthenticatedUser,
  ): Promise<Room> {
    await this.findHotelForAccess(hotelId, currentUser);
    const newRoom = new this.roomModel({
      ...createRoomDto,
      hotelId,
    });
    return newRoom.save();
  }

  async updateRoom(
    hotelId: string,
    roomId: string,
    updateRoomDto: UpdateRoomDto,
    currentUser: AuthenticatedUser,
  ): Promise<Room> {
    await this.findHotelForAccess(hotelId, currentUser);
    this.assertValidObjectId(roomId, 'Room');
    const updatedRoom = await this.roomModel
      .findOneAndUpdate(
        { _id: roomId, hotelId: hotelId as any },
        updateRoomDto,
        { new: true, runValidators: true },
      )
      .exec();
    if (!updatedRoom) {
      throw new NotFoundException(`Room with ID ${roomId} not found`);
    }
    return updatedRoom;
  }

  async removeRoom(
    hotelId: string,
    roomId: string,
    currentUser: AuthenticatedUser,
  ): Promise<{ message: string }> {
    await this.findHotelForAccess(hotelId, currentUser);
    this.assertValidObjectId(roomId, 'Room');
    const result = await this.roomModel
      .findOneAndDelete({ _id: roomId, hotelId: hotelId as any })
      .exec();
    if (!result) {
      throw new NotFoundException(`Room with ID ${roomId} not found`);
    }
    return { message: `Room with ID ${roomId} successfully deleted` };
  }

  // Check Room Availability
  async getRoomAvailability(hotelId: string, roomId: string): Promise<any[]> {
    this.assertValidObjectId(hotelId, 'Hotel');
    this.assertValidObjectId(roomId, 'Room');
    return this.roomAvailabilityModel
      .find({ hotelId: hotelId as any, roomId: roomId as any })
      .exec();
  }

  // Update Hotel Policies (Requirements HTL-09, HTL-10)
  async updatePolicies(
    hotelId: string,
    policyDto: HotelPolicyDto,
    currentUser: AuthenticatedUser,
  ): Promise<Hotel> {
    await this.findHotelForAccess(hotelId, currentUser);
    const updateFields: Record<string, unknown> = { policies: policyDto };
    if (policyDto.checkInTime?.trim()) {
      updateFields.checkInTime = policyDto.checkInTime.trim();
    }
    if (policyDto.checkOutTime?.trim()) {
      updateFields.checkOutTime = policyDto.checkOutTime.trim();
    }

    const updatedHotel = await this.hotelModel
      .findByIdAndUpdate(
        hotelId,
        { $set: updateFields },
        { new: true, runValidators: true },
      )
      .exec();

    if (!updatedHotel) {
      throw new NotFoundException(`Hotel with ID ${hotelId} not found`);
    }
    return updatedHotel;
  }

  async searchHotels(searchDto: SearchHotelDto): Promise<any[]> {
    const { city, destination, minRating, sortBy, minPrice, maxPrice, guests } = searchDto;
    const filter: any = {};

    const searchTarget = (city || destination)?.trim();
    if (searchTarget) {
      const escaped = searchTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { city: { $regex: escaped, $options: 'i' } },
        { country: { $regex: escaped, $options: 'i' } },
        { name: { $regex: escaped, $options: 'i' } },
      ];
    }

    if (minRating) {
      filter.averageRating = { $gte: Number(minRating) };
    }

    filter.isActive = { $ne: false };
    const hotels = await this.hotelModel.find(filter).lean().exec();
    const { checkIn, checkOut, rooms = 1 } = searchDto;
    if (checkIn !== undefined || checkOut !== undefined) stayDates(checkIn!, checkOut!);
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      throw new BadRequestException('Minimum price exceeds maximum price.');
    }
    const results = [];
    for (const hotel of hotels) {
      const available = checkIn && checkOut
        ? await this.getAvailableRooms(String(hotel._id), checkIn, checkOut)
        : await this.roomModel.find({ hotelId: hotel._id, isAvailable: true }).lean();
      if (available.length < rooms) continue;
      const sorted = [...available].sort((a, b) => b.maxOccupancy - a.maxOccupancy);
      const otherCapacity = sorted.slice(0, rooms - 1).reduce((sum, r) => sum + r.maxOccupancy, 0);
      const qualifying = sorted
        .filter((r, i) => {
          const capacity = otherCapacity + (i < rooms - 1 ? sorted[rooms - 1].maxOccupancy : r.maxOccupancy);
          return capacity >= (guests ?? 1);
        })
        .sort((a, b) => a.pricePerNight - b.pricePerNight);
      if (!qualifying.length) continue;
      const price = qualifying[0].pricePerNight;
      if ((minPrice !== undefined && price < minPrice) || (maxPrice !== undefined && price > maxPrice)) continue;
      results.push({ ...hotel, pricePerNight: price, availableMatchingRooms: qualifying });
    }
    if (sortBy === 'rating' || sortBy === 'rating_desc') {
      results.sort(
        (a, b) =>
          (b.averageRating ?? 0) - (a.averageRating ?? 0) ||
          (b.reviewCount ?? 0) - (a.reviewCount ?? 0) ||
          a.pricePerNight - b.pricePerNight,
      );
    } else if (sortBy === 'price' || sortBy === 'price_asc') {
      results.sort(
        (a, b) =>
          a.pricePerNight - b.pricePerNight ||
          (b.averageRating ?? 0) - (a.averageRating ?? 0),
      );
    } else if (sortBy === 'price_desc') {
      results.sort(
        (a, b) =>
          b.pricePerNight - a.pricePerNight ||
          (b.averageRating ?? 0) - (a.averageRating ?? 0),
      );
    }
    return results;
  }

  async update(
    id: string,
    updateHotelDto: UpdateHotelDto,
    currentUser: AuthenticatedUser,
  ): Promise<Hotel> {
    await this.findHotelForAccess(id, currentUser);
    const updatedHotel = await this.hotelModel
      .findByIdAndUpdate(id, updateHotelDto, { new: true, runValidators: true })
      .exec();

    if (!updatedHotel) {
      throw new NotFoundException(`Hotel with ID ${id} not found`);
    }
    return updatedHotel;
  }

  async createRoomAvailability(
    hotelId: string,
    roomId: string,
    dto: CreateRoomAvailabilityDto,
    currentUser: AuthenticatedUser,
  ): Promise<RoomAvailability | RoomAvailability[]> {
    await this.findHotelForAccess(hotelId, currentUser);
    this.assertValidObjectId(roomId, 'Room');

    // Verify room exists and belongs to the hotel
    const room = await this.roomModel
      .findOne({ _id: roomId as any, hotelId: hotelId as any })
      .exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found in hotel ${hotelId}`);
    }

    let targetDates: Date[];
    if (dto.startDate || dto.endDate) {
      if (!dto.startDate || !dto.endDate) {
        throw new BadRequestException('Provide both startDate and endDate for a date range');
      }
      targetDates = this.expandUtcDateRange(dto.startDate, dto.endDate);
    } else if (dto.date) {
      targetDates = [this.toUtcMidnight(dto.date, 'date')];
    } else {
      throw new BadRequestException('Provide either date or both startDate and endDate');
    }

    const isBlocked = dto.isBlocked ?? false;
    const availableCount = isBlocked ? 0 : dto.availableCount;
    const price = dto.price !== undefined ? dto.price : room.pricePerNight;

    const results: RoomAvailability[] = [];
    for (const date of targetDates) {
      const saved = await this.roomAvailabilityModel
        .findOneAndUpdate(
          { roomId: room._id, date },
          {
            $set: {
              hotelId: room.hotelId,
              roomId: room._id,
              date,
              availableCount,
              isBlocked,
              price,
            },
          },
          { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
        )
        .exec();
      if (saved) results.push(saved);
    }

    return targetDates.length === 1 ? results[0] : results;
  }

  async updateRoomAvailability(
    hotelId: string,
    roomId: string,
    availabilityId: string,
    dto: UpdateRoomAvailabilityDto,
    currentUser: AuthenticatedUser,
  ): Promise<RoomAvailability> {
    await this.findHotelForAccess(hotelId, currentUser);
    this.assertValidObjectId(roomId, 'Room');
    this.assertValidObjectId(availabilityId, 'Room availability');

    const existing = await this.roomAvailabilityModel
      .findOne({ _id: availabilityId as any, roomId: roomId as any, hotelId: hotelId as any })
      .exec();
    if (!existing) {
      throw new NotFoundException('Room availability record not found');
    }

    const updateFields: Record<string, unknown> = {};
    if (dto.isBlocked !== undefined) {
      updateFields.isBlocked = dto.isBlocked;
    }
    if (dto.availableCount !== undefined) {
      updateFields.availableCount = dto.isBlocked === true ? 0 : dto.availableCount;
    } else if (dto.isBlocked === true) {
      updateFields.availableCount = 0;
    }
    if (dto.price !== undefined) {
      updateFields.price = dto.price;
    }

    if (dto.startDate || dto.endDate) {
      if (!dto.startDate || !dto.endDate) {
        throw new BadRequestException('Provide both startDate and endDate when updating a date range');
      }
      const rangeDates = this.expandUtcDateRange(dto.startDate, dto.endDate);
      const effectiveIsBlocked =
        dto.isBlocked !== undefined ? dto.isBlocked : Boolean(existing.isBlocked);
      const effectiveCount = effectiveIsBlocked
        ? 0
        : (dto.availableCount ?? existing.availableCount);
      const effectivePrice = dto.price ?? existing.price;

      for (const date of rangeDates) {
        await this.roomAvailabilityModel
          .findOneAndUpdate(
            { roomId: existing.roomId, date },
            {
              $set: {
                hotelId: existing.hotelId,
                roomId: existing.roomId,
                date,
                availableCount: effectiveCount,
                isBlocked: effectiveIsBlocked,
                price: effectivePrice,
              },
            },
            { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
          )
          .exec();
      }
    }

    if (Object.keys(updateFields).length === 0) {
      return existing;
    }

    const updated = await this.roomAvailabilityModel
      .findOneAndUpdate(
        { _id: availabilityId as any, roomId: roomId as any, hotelId: hotelId as any },
        { $set: updateFields },
        { new: true, runValidators: true },
      )
      .exec();

    if (!updated) {
      throw new NotFoundException('Room availability record not found');
    }
    return updated;
  }

  // View Room Status for a Hotel (Requirement HTL-08)
  async getHotelAvailability(
    hotelId: string,
    currentUser: AuthenticatedUser,
  ): Promise<RoomAvailability[]> {
    await this.findHotelForAccess(hotelId, currentUser);
    return this.roomAvailabilityModel
      .find({ hotelId: hotelId as any })
      .exec();
  }

  // View Available Rooms for Specific Dates (Requirement HTL-15)
  async getAvailableRooms(hotelId: string, checkIn: string, checkOut: string) {
    const { start, end, nights } = stayDates(checkIn, checkOut);
    if (!Types.ObjectId.isValid(hotelId) ||
        !await this.hotelModel.exists({ _id: hotelId, isActive: true })) return [];
    const [availability, reservations] = await Promise.all([
      this.roomAvailabilityModel.find({ hotelId, date: { $gte: start, $lt: end } }).lean(),
      this.bookingModel.find({ hotelId, ...overlappingStays(start, end) }).select('roomId rooms.roomId').lean(),
    ]);
    const unavailable = new Set(reservations.flatMap(b =>
      [String(b.roomId), ...(b.rooms ?? []).map(r => String(r.roomId))]));
    const entriesByRoom = new Map<string, Map<number, number | undefined>>();
    for (const day of availability) {
      const id = String(day.roomId);
      const entries = entriesByRoom.get(id) ?? new Map<number, number | undefined>();
      const time = day.date.getTime();
      if (day.isBlocked || day.availableCount < 1 || entries.has(time) || time % DAY_MS) {
        unavailable.add(id);
      }
      entries.set(time, typeof day.price === 'number' ? day.price : undefined);
      entriesByRoom.set(id, entries);
    }
    const free = [...entriesByRoom].filter(([id, days]) => days.size === nights && !unavailable.has(id));
    const rooms = await this.roomModel.find({
      hotelId, _id: { $in: free.map(([id]) => id) }, isAvailable: true,
    }).lean();
    return rooms.map((r) => {
      const dayPrices = entriesByRoom.get(String(r._id));
      let stayTotal = 0;
      if (dayPrices) {
        for (const price of dayPrices.values()) {
          stayTotal += price ?? r.pricePerNight;
        }
      } else {
        stayTotal = r.pricePerNight * nights;
      }
      const totalPrice = Number(stayTotal.toFixed(2));
      const effectiveNightly = Number((totalPrice / nights).toFixed(2));
      return {
        ...r,
        basePricePerNight: r.pricePerNight,
        pricePerNight: effectiveNightly,
        totalPrice,
      };
    });
  }

  // Hotel Moderator View of Reservations (Requirement HTL-22)
  async getHotelReservations(
    hotelId: string,
    currentUser: AuthenticatedUser,
  ): Promise<any[]> {
    await this.findHotelForAccess(hotelId, currentUser);
    return this.bookingModel.find({ hotelId: hotelId as any }).exec();
  }

  async setHotelActive(id: string, isActive: boolean) {
    this.assertValidObjectId(id, 'Hotel');
    const hotel = await this.hotelModel.findByIdAndUpdate(
      id,
      { $set: { isActive } },
      { new: true, runValidators: true },
    ).exec();
    if (!hotel) throw new NotFoundException(`Hotel with ID ${id} not found`);
    return hotel;
  }

  async uploadPhoto(
    hotelId: string,
    file: Express.Multer.File | undefined,
    user: AuthenticatedUser,
  ): Promise<Hotel> {
    if (!file) {
      throw new BadRequestException('A JPG or PNG image file is required');
    }
    await this.uploadsService.assertImageSignature(file);

    let hotel: HotelDocument;
    try {
      hotel = await this.findHotelForAccess(hotelId, user);
    } catch (err) {
      await this.uploadsService.deleteFile('hotels', file.filename);
      throw err;
    }

    const currentImages = Array.isArray(hotel.images) ? hotel.images : [];
    if (currentImages.length >= MAX_HOTEL_PHOTOS) {
      await this.uploadsService.deleteFile('hotels', file.filename);
      throw new BadRequestException(`A hotel can have at most ${MAX_HOTEL_PHOTOS} photos`);
    }

    const imageUrl = `/uploads/hotels/${file.filename}`;
    const updated = await this.hotelModel
      .findByIdAndUpdate(
        hotelId,
        { $set: { images: [...currentImages, imageUrl] } },
        { new: true },
      )
      .exec();
    return updated!;
  }

  async removePhoto(
    hotelId: string,
    imageUrl: string,
    user: AuthenticatedUser,
  ): Promise<Hotel> {
    const trimmed = (imageUrl || '').trim();
    if (!trimmed) {
      throw new BadRequestException('Photo URL is required');
    }

    const hotel = await this.findHotelForAccess(hotelId, user);

    const currentImages = Array.isArray(hotel.images) ? hotel.images : [];
    if (!currentImages.includes(trimmed)) {
      throw new NotFoundException('Photo not found on this hotel');
    }

    const nextImages = currentImages.filter((img) => img !== trimmed);
    const saved = await this.hotelModel
      .findByIdAndUpdate(
        hotelId,
        { $set: { images: nextImages } },
        { new: true },
      )
      .exec();

    if (trimmed.startsWith('/uploads/hotels/')) {
      const filename = trimmed.slice('/uploads/hotels/'.length);
      if (filename && !filename.includes('/') && !filename.includes('..')) {
        await this.uploadsService.deleteFile('hotels', filename);
      }
    }
    return saved!;
  }

}
