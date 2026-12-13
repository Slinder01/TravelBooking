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


@Injectable()
export class HotelService {
  constructor(
    @InjectModel(Hotel.name) private hotelModel: Model<HotelDocument>,
    @InjectModel(Room.name) private roomModel: Model<RoomDocument>,
    @InjectModel(RoomAvailability.name) private roomAvailabilityModel: Model<RoomAvailabilityDocument>,
    @InjectModel(Booking.name) private bookingModel: Model<Booking>,
    private readonly uploadsService: UploadsService,
  ) {}

  async create(createHotelDto: CreateHotelDto, moderatorId: string): Promise<Hotel> {
    const newHotel = new this.hotelModel({
      ...createHotelDto,
      moderatorId,
    });
    return newHotel.save();
  }

  async findAll(): Promise<Hotel[]> {
    return this.hotelModel.find({ isActive: { $ne: false } }).exec();
  }

  async findOne(id: string): Promise<any> {
    const hotel = await this.hotelModel.findOne({ _id: id, isActive: { $ne: false } }).exec();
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

  async createRoom(hotelId: string, createRoomDto: CreateRoomDto): Promise<Room> {
    await this.findOne(hotelId);
    const newRoom = new this.roomModel({
      ...createRoomDto,
      hotelId,
    });
    return newRoom.save();
  }

  async updateRoom(roomId: string, updateRoomDto: UpdateRoomDto): Promise<Room> {
    const updatedRoom = await this.roomModel
      .findByIdAndUpdate(roomId, updateRoomDto, { new: true })
      .exec();
    if (!updatedRoom) {
      throw new NotFoundException(`Room with ID ${roomId} not found`);
    }
    return updatedRoom;
  }

  async removeRoom(roomId: string): Promise<{ message: string }> {
    const result = await this.roomModel.findByIdAndDelete(roomId).exec();
    if (!result) {
      throw new NotFoundException(`Room with ID ${roomId} not found`);
    }
    return { message: `Room with ID ${roomId} successfully deleted` };
  }

  // Check Room Availability
  async getRoomAvailability(roomId: string): Promise<any[]> {
    return this.roomAvailabilityModel.find({ roomId: roomId as any }).exec();
  }

  // Update Hotel Policies (Requirements HTL-09, HTL-10)
  async updatePolicies(hotelId: string, policyDto: HotelPolicyDto): Promise<Hotel> {
    const updatedHotel = await this.hotelModel
      .findByIdAndUpdate(
        hotelId,
        { policies: policyDto },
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

    const searchTarget = city || destination;
    if (searchTarget) {
      filter.$or = [
        { city: { $regex: searchTarget, $options: 'i' } },
        { country: { $regex: searchTarget, $options: 'i' } },
        { name: { $regex: searchTarget, $options: 'i' } },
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
      const qualifying = sorted.filter((r, i) => {
        const capacity = otherCapacity + (i < rooms - 1 ? sorted[rooms - 1].maxOccupancy : r.maxOccupancy);
        return capacity >= (guests ?? 1);
      });
      if (!qualifying.length) continue;
      const price = Math.min(...qualifying.map(r => r.pricePerNight));
      if ((minPrice !== undefined && price < minPrice) || (maxPrice !== undefined && price > maxPrice)) continue;
      results.push({ ...hotel, pricePerNight: price, availableMatchingRooms: qualifying });
    }
    if (sortBy === 'rating') results.sort((a, b) => (b.averageRating || 0) - (a.averageRating || 0));
    if (sortBy === 'price') results.sort((a, b) => a.pricePerNight - b.pricePerNight);
    return results;
  }

  async update(id: string, updateHotelDto: UpdateHotelDto): Promise<Hotel> {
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
  ): Promise<RoomAvailability> {
    // Verify room exists and belongs to the hotel
    const room = await this.roomModel.findOne({ 
        _id: roomId as any, 
        hotelId: hotelId as any 
      }).exec();
    if (!room) {
      throw new NotFoundException(`Room with ID ${roomId} not found in hotel ${hotelId}`);
    }

    const newAvailability = new this.roomAvailabilityModel({
        roomId,
        hotelId,
        date: new Date(dto.date ?? dto.startDate!),
        availableCount: dto.availableCount,
        price: dto.price ?? (room as any).pricePerNight,
        isBlocked: dto.isBlocked ?? false,
      });
      
      return newAvailability.save();
  }

  async updateRoomAvailability(
    hotelId: string,
    roomId: string,
    availabilityId: string,
    dto: UpdateRoomAvailabilityDto,
  ): Promise<RoomAvailability> {
    const updated = await this.roomAvailabilityModel
      .findOneAndUpdate(
        { _id: availabilityId as any, roomId: roomId as any, hotelId: hotelId as any },
        dto,
        { new: true, runValidators: true },
      )
      .exec();

    if (!updated) {
      throw new NotFoundException(`Room availability record not found`);
    }
    return updated;
  }

  // View Room Status for a Hotel (Requirement HTL-08)
  async getHotelAvailability(hotelId: string): Promise<RoomAvailability[]> {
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
    const dates = new Map<string, Set<number>>();
    for (const day of availability) {
      const id = String(day.roomId);
      const entries = dates.get(id) ?? new Set<number>();
      const time = day.date.getTime();
      if (day.isBlocked || day.availableCount < 1 || entries.has(time) || time % 86400000) unavailable.add(id);
      entries.add(time);
      dates.set(id, entries);
    }
    const free = [...dates].filter(([id, days]) => days.size === nights && !unavailable.has(id));
    const rooms = await this.roomModel.find({
      hotelId, _id: { $in: free.map(([id]) => id) }, isAvailable: true,
    }).lean();
    return rooms.map(r => ({ ...r, totalPrice: r.pricePerNight * nights }));
  }

  // Hotel Moderator View of Reservations (Requirement HTL-22)
  async getHotelReservations(hotelId: string): Promise<any[]> {
    return this.bookingModel.find({ hotelId: hotelId as any }).exec();
  }

  async setHotelActive(id: string, isActive: boolean) {
    const hotel = await this.hotelModel.findByIdAndUpdate(
      id,
      { $set: { isActive } },
      { new: true, runValidators: true },
    ).exec();
    if (!hotel) throw new NotFoundException(`Hotel with ID ${id} not found`);
    return hotel;
  }

  private assertHotelPhotoAccess(hotel: HotelDocument, user: AuthenticatedUser) {
    if (user.role === UserRole.ADMINISTRATOR) return;
    if (hotel.moderatorId && String(hotel.moderatorId) !== String(user.id)) {
      throw new ForbiddenException('You can only manage photos for your assigned hotel');
    }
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

    const hotel = await this.hotelModel.findById(hotelId).exec();
    if (!hotel) {
      await this.uploadsService.deleteFile('hotels', file.filename);
      throw new NotFoundException(`Hotel with ID ${hotelId} not found`);
    }

    try {
      this.assertHotelPhotoAccess(hotel, user);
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

    const hotel = await this.hotelModel.findById(hotelId).exec();
    if (!hotel) {
      throw new NotFoundException(`Hotel with ID ${hotelId} not found`);
    }
    this.assertHotelPhotoAccess(hotel, user);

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
