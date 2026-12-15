import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type ClientSession, Model, Types } from 'mongoose';
import { Booking } from '../hotels/schemas/booking.schema';
import { RoomAvailability } from '../hotels/schemas/room-availability.schema';
import { Review } from '../hotels/schemas/review.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { Room } from '../hotels/schemas/room.schema';
import { User, UserDocument } from '../users/schemas/user.schema';
import { overlappingStays, stayDates } from '../hotels/stay';
import { CreateBookingDto } from './dto/create-booking.dto';

@Injectable()
export class BookingService {
  private timer?: ReturnType<typeof setInterval>;
  private readonly logger = new Logger(BookingService.name);
  constructor(
    @InjectModel(Booking.name) private bookingModel: Model<Booking>,
    @InjectModel(RoomAvailability.name) private roomAvailabilityModel: Model<RoomAvailability>,
    @InjectModel(Review.name) private reviews: Model<Review>,
    @InjectModel(Hotel.name) private hotels: Model<Hotel>,
    @InjectModel(Room.name) private rooms: Model<Room>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {}

  async onModuleInit() {
    await this.sweep();
    this.timer = setInterval(() => {
      this.sweep().catch(error => this.logger.error('Stay update failed', error));
    }, 60000);
    this.timer.unref();
  }

  onModuleDestroy() { clearInterval(this.timer); }

  async sweep() {
    const now = new Date();
    await this.bookingModel.updateMany({
      status: { $in: ['CONFIRMED', 'confirmed'] }, checkOutDate: { $lte: now },
    }, { status: 'COMPLETED' });
    const expired = await this.bookingModel.find({
      status: { $in: ['PENDING_PAYMENT', 'PAYMENT_FAILED'] }, holdExpiresAt: { $lte: now },
    }).select('_id');
    for (const b of expired) await this.release(String(b._id));
  }

  async createBooking(userId: string, dto: CreateBookingDto) {
    const user = await this.userModel
      .findById(userId)
      .select('emailVerified')
      .lean()
      .exec();
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    if (user.emailVerified === false) {
      throw new ForbiddenException(
        'Please verify your email address before making a booking.',
      );
    }

    const { start, end, nights } = stayDates(dto.checkInDate, dto.checkOutDate);
    const requested = dto.rooms ?? [dto];
    const ids = requested.map(r => r?.roomId?.toLowerCase() ?? '');
    if (ids.some(id => !Types.ObjectId.isValid(id)) || new Set(ids).size !== ids.length ||
        !requested.length || (dto.rooms && dto.roomId)) {
      throw new BadRequestException('Select distinct rooms for this stay.');
    }
    if (!Types.ObjectId.isValid(dto.hotelId)) {
      throw new BadRequestException('Invalid hotel ID.');
    }
    await this.sweep();
    const hotelId = new Types.ObjectId(dto.hotelId);
    return this.bookingModel.db.transaction(async session => {
      const hotel = await this.hotels.findOne({ _id: hotelId, isActive: true }).session(session);
      if (!hotel) throw new NotFoundException('Hotel is unavailable');
      const conflict = await this.bookingModel.exists({
        ...overlappingStays(start, end),
        $and: [{ $or: [{ roomId: { $in: ids } }, { 'rooms.roomId': { $in: ids } }] }],
      }).session(session);
      if (conflict) throw new ConflictException('A selected room is already reserved.');
      const lines = [];
      let guests = 0;
      for (const assignment of requested) {
        const room = await this.rooms.findOne({
          _id: assignment.roomId, hotelId, isAvailable: true,
        }).session(session);
        if (!room) throw new BadRequestException('Room unavailable for this hotel.');
        const childAges = assignment.childAges ?? [];
        const children = assignment.children ?? childAges.length;
        const adults = assignment.adults ?? (assignment.guests === undefined ? 1 : assignment.guests - children);
        const count = adults + children;
        if (adults < 0 || count < 1 || children !== childAges.length ||
            (assignment.guests !== undefined && assignment.guests !== count) ||
            !room.maxOccupancy || count > room.maxOccupancy) {
          throw new BadRequestException('Check the number of guests and child ages for room ' + room.roomNumber);
        }
        const filter = { hotelId, roomId: room._id, date: { $gte: start, $lt: end } };
        const dates = await this.roomAvailabilityModel.find(filter).session(session);
        if (dates.length !== nights || new Set(dates.map(d => d.date.getTime())).size !== nights ||
            dates.some(d => d.date.getTime() % 86400000 || d.isBlocked || d.availableCount < 1)) {
          throw new ConflictException('A room is unavailable for part of this stay.');
        }
        const claim = await this.roomAvailabilityModel.updateMany({
          ...filter, availableCount: { $gt: 0 }, isBlocked: { $ne: true },
        }, { $set: { availableCount: 0 } }, { session });
        if (claim.modifiedCount !== nights) throw new ConflictException('Room no longer available.');
        guests += count;
        const roomTotal = Number(
          dates
            .reduce(
              (sum, day) => sum + (typeof day.price === 'number' ? day.price : room.pricePerNight),
              0,
            )
            .toFixed(2),
        );
        const effectiveNightly = Number((roomTotal / nights).toFixed(2));
        lines.push({
          roomId: room._id,
          roomNumber: room.roomNumber,
          adults,
          children,
          childAges,
          pricePerNight: effectiveNightly,
          totalPrice: roomTotal,
        });
      }
      if (!lines.some(r => r.adults > 0)) throw new BadRequestException('At least one adult is required.');
      const cancellationPolicy = (hotel.policies?.cancellationTiers ?? []).map(t => ({
        hoursBefore: t.hoursBefore ?? (t.daysBeforeCheckIn ?? t.daysBefore ?? 0) * 24,
        refundPercent: t.refundPercentage,
      }));
      return new this.bookingModel({
        userId, hotelId, roomId: lines[0].roomId, rooms: lines, guests, cancellationPolicy,
        checkInDate: start, checkOutDate: end, currency: 'EGP',
        totalPrice: Number(lines.reduce((sum, r) => sum + r.totalPrice, 0).toFixed(2)),
        status: 'PENDING_PAYMENT', holdExpiresAt: new Date(Date.now() + 600000),
      }).save({ session });
    });
  }

  async getUserBookings(userId: string) {
    await this.sweep();
    return this.bookingModel.find({ userId }).populate('hotelId', 'name').sort({ createdAt: -1 });
  }

  async getBookingById(bookingId: string, userId: string) {
    if (!Types.ObjectId.isValid(bookingId)) throw new NotFoundException('Booking not found');
    await this.sweep();
    const booking = await this.bookingModel.findOne({ _id: bookingId, userId }).populate('hotelId', 'name');
    if (!booking) throw new NotFoundException('Booking not found');
    const review = await this.reviews.findOne({ bookingId: booking._id, userId }).lean();
    return { ...booking.toObject(), review };
  }

  async cancelBooking(bookingId: string, userId: string, recordRefund?: (session: ClientSession) => Promise<void>) {
    if (!Types.ObjectId.isValid(bookingId)) throw new NotFoundException('Booking not found');
    const booking = await this.release(bookingId, userId, recordRefund);
    if (!booking) throw new ConflictException('Only confirmed reservations before check-in can be cancelled.');
    return booking;
  }

  private release(bookingId: string, userId?: string, recordRefund?: (session: ClientSession) => Promise<void>) {
    return this.bookingModel.db.transaction(async session => {
      const condition = userId
        ? { userId, status: { $in: ['confirmed', 'CONFIRMED'] }, checkInDate: { $gt: new Date() } }
        : { status: { $in: ['PENDING_PAYMENT', 'PAYMENT_FAILED'] }, holdExpiresAt: { $lte: new Date() } };
      const booking = await this.bookingModel.findOneAndUpdate(
        { _id: bookingId, ...condition },
        { $set: { status: userId ? 'CANCELLED' : 'EXPIRED' }, $unset: { holdExpiresAt: 1 } },
        { session, returnDocument: 'after' },
      );
      if (!booking) return null;
      const rooms = booking.rooms?.length ? booking.rooms.map(r => r.roomId) : [booking.roomId];
      await this.roomAvailabilityModel.updateMany({
        hotelId: booking.hotelId, roomId: { $in: rooms }, isBlocked: { $ne: true },
        date: { $gte: booking.checkInDate, $lt: booking.checkOutDate },
      }, { $set: { availableCount: 1 } }, { session });
      await recordRefund?.(session);
      return booking;
    });
  }

  async listAllBookings(query: { page: number; limit: number; status?: string; from?: string; to?: string }) {
    const filter: Record<string, unknown> = {};
    if (query.status) filter.status = { $in: [query.status.toLowerCase(), query.status.toUpperCase()] };
    if (query.from || query.to) {
      const range = {
        ...(query.from && { $gte: new Date(query.from) }),
        ...(query.to && { $lt: new Date(Date.parse(query.to) + 86400000) }),
      };
      filter.checkInDate = range;
    }
    const [items, total] = await Promise.all([
      this.bookingModel.find(filter).sort({ createdAt: -1, _id: -1 })
        .skip((query.page - 1) * query.limit).limit(query.limit)
        .populate('userId', 'name email').populate('hotelId', 'name city country')
        .populate('roomId', 'roomNumber type').lean().exec(),
      this.bookingModel.countDocuments(filter).exec(),
    ]);
    return { items, total };
  }

  async hasUpcomingConfirmedBooking(userId: string): Promise<boolean> {
    return this.bookingModel.exists({
      userId: userId as any,
      status: { $in: ['confirmed', 'CONFIRMED'] },
      checkOutDate: { $gt: new Date() },
    }).then(Boolean);
  }
}
