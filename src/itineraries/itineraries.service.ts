import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { copyFileSync, existsSync, mkdirSync, unlinkSync } from 'fs';
import { basename, extname, join } from 'path';
import { randomUUID } from 'crypto';
import { Itinerary } from './schemas/itinerary.schema';
import { FxService } from './fx.service';
import { ItineraryPdfService } from './itinerary-pdf.service';
import * as D from './dto/itinerary.dto';
import { LinkBookingDto } from './dto/link-booking.dto';
import type { AuthUser } from '../common/auth-user';
import { UserRole } from '../users/users-role.enum';
import { UploadsService } from '../uploads/uploads.service';
import { UPLOADS_ROOT } from '../uploads/image-uploads.options';
import { FlightBooking } from '../flight-bookings/schemas/flight-booking.schema';
import { Booking } from '../hotels/schemas/booking.schema';
import { Flight } from '../flights/schemas/flight.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';

const addDays = (d: Date, n: number) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x; };
const ITINERARY_UPLOADS_DIR = join(UPLOADS_ROOT, 'itineraries');
const ACTIVE_BOOKING_STATUS_RE = /^(confirmed|completed)$/i;

@Injectable()
export class ItinerariesService {
  constructor(
    @InjectModel(Itinerary.name) private model: Model<Itinerary>,
    private fx: FxService,
    @Optional() private readonly uploads?: UploadsService,
    @Optional() @InjectModel(FlightBooking.name) private readonly flightBookingModel?: Model<FlightBooking>,
    @Optional() @InjectModel(Booking.name) private readonly hotelBookingModel?: Model<Booking>,
    @Optional() @InjectModel(Flight.name) private readonly flightModel?: Model<Flight>,
    @Optional() @InjectModel(Hotel.name) private readonly hotelModel?: Model<Hotel>,
    @Optional() private readonly pdfService?: ItineraryPdfService,
  ) {}

  // ---------- helpers ----------
  private assertNotGuest(user: AuthUser) {
    if (user.role === UserRole.GUEST) {
      throw new ForbiddenException('A registered account is required to manage itineraries');
    }
  }

  /** Array order is the source of truth. Re-number + re-date every day (ITN-05/07/08). */
  private recompute(it: any) {
    it.days.forEach((d: any, i: number) => { d.dayNumber = i + 1; d.date = addDays(it.startDate, i); });
  }

  private isExternalImageUrl(url?: string): boolean {
    return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
  }

  private resolveExistingImagePath(filename?: string): string | null {
    if (!filename || typeof filename !== 'string' || this.isExternalImageUrl(filename)) return null;
    const safeName = basename(filename);
    if (!safeName || safeName === '.' || safeName === '..') return null;
    const candidates = [
      join(ITINERARY_UPLOADS_DIR, safeName),
      join(UPLOADS_ROOT, safeName), // legacy root uploads path
    ];
    for (const candidate of candidates) {
      if (existsSync(candidate)) return candidate;
    }
    return null;
  }

  private unlinkImageFiles(images: Array<{ url?: string; filename?: string }> | undefined) {
    if (!Array.isArray(images)) return;
    for (const img of images) {
      if (this.isExternalImageUrl(img?.url)) continue;
      const filepath = this.resolveExistingImagePath(img?.filename);
      if (filepath) {
        try { unlinkSync(filepath); } catch { /* ignore */ }
      }
    }
  }

  private collectDayImages(day: any): Array<{ url?: string; filename?: string }> {
    const imgs: Array<{ url?: string; filename?: string }> = [];
    for (const act of day?.activities ?? []) {
      for (const img of act?.images ?? []) imgs.push(img);
    }
    return imgs;
  }

  private collectItineraryImages(it: any): Array<{ url?: string; filename?: string }> {
    const imgs: Array<{ url?: string; filename?: string }> = [];
    for (const day of it?.days ?? []) {
      imgs.push(...this.collectDayImages(day));
    }
    return imgs;
  }

  private async cleanupUploadedFile(file: Express.Multer.File) {
    if (file?.filename && this.uploads) {
      await this.uploads.deleteFile('itineraries', file.filename);
    }
    if (file?.path && existsSync(file.path)) {
      try { unlinkSync(file.path); } catch { /* ignore */ }
    }
  }

  async getOwned(id: string, user: AuthUser): Promise<any> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Itinerary not found');
    const it = await this.model.findById(id);
    if (!it) throw new NotFoundException('Itinerary not found');
    if (String(it.ownerId) !== user.id) throw new ForbiddenException('Not your itinerary');
    return it;
  }

  /** Finds the itinerary containing a given activity/budget id, then checks ownership. */
  private async findByChild(path: 'activities' | 'budgets', childId: string, user: AuthUser) {
    if (!Types.ObjectId.isValid(childId)) throw new NotFoundException('Not found');
    const it: any = await this.model.findOne({ [`days.${path}._id`]: childId });
    if (!it) throw new NotFoundException('Not found');
    if (String(it.ownerId) !== user.id) throw new ForbiddenException('Not your itinerary');
    for (const day of it.days) {
      const child = day[path].id(childId);
      if (child) return { it, day, child };
    }
    throw new NotFoundException('Not found');
  }

  // ---------- itinerary CRUD ----------
  private destinations(dto: D.UpdateItineraryDto) {
    const countries = dto.countries ?? (dto.country ? [dto.country] : []);
    if (!countries.length) throw new BadRequestException('Select at least one destination country.');
    return { countries, country: countries.join(', ') };
  }

  create(dto: D.CreateItineraryDto, user: AuthUser) {
    this.assertNotGuest(user);
    return this.model.create({ ...dto, ...this.destinations(dto), startDate: new Date(dto.startDate), ownerId: user.id });
  }

  async listMine(user: AuthUser, page = 1, limit = 10) {
    const safePage = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
    const safeLimit = Number.isFinite(limit) ? Math.min(10, Math.max(1, Math.floor(limit))) : 10;
    const filter = { ownerId: user.id };
    const [items, total] = await Promise.all([
      this.model.find(filter).sort({ updatedAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).select('-days.activities.images'),
      this.model.countDocuments(filter),
    ]);
    return { items, total, page: safePage, limit: safeLimit };
  }

  getOne(id: string, user: AuthUser) { return this.getOwned(id, user); }

  async update(id: string, dto: D.UpdateItineraryDto, user: AuthUser) {
    const it = await this.getOwned(id, user);
    if (dto.title !== undefined) it.title = dto.title;
    if (dto.country !== undefined || dto.countries !== undefined) Object.assign(it, this.destinations(dto));
    if (dto.visibility !== undefined) it.visibility = dto.visibility;
    if (dto.startDate !== undefined) { it.startDate = new Date(dto.startDate); this.recompute(it); }  // dates shift
    return it.save();
  }

  async remove(id: string, user: AuthUser) {
    const it = await this.getOwned(id, user);
    const images = this.collectItineraryImages(it);
    await it.deleteOne();
    this.unlinkImageFiles(images);
    return { deleted: true };
  }

  // ---------- days ----------
  async addDay(id: string, dto: D.CreateDayDto, user: AuthUser) {
    const it = await this.getOwned(id, user);
    const day = { city: dto.city, dayNumber: 0, date: it.startDate, activities: [], budgets: [] };
    const idx = dto.position ? Math.min(dto.position - 1, it.days.length) : it.days.length;
    it.days.splice(idx, 0, day as any);
    this.recompute(it);
    return it.save();
  }

  async updateDay(id: string, dayId: string, dto: D.UpdateDayDto, user: AuthUser) {
    const it = await this.getOwned(id, user);
    const day = it.days.id(dayId);
    if (!day) throw new NotFoundException('Day not found');
    if (dto.city) day.city = dto.city;
    return it.save();
  }

  async removeDay(id: string, dayId: string, user: AuthUser) {
    const it = await this.getOwned(id, user);
    const day = it.days.id(dayId);
    if (!day) throw new NotFoundException('Day not found');
    const images = this.collectDayImages(day);
    day.deleteOne();
    if (Array.isArray(it.linkedBookings)) {
      it.linkedBookings = it.linkedBookings.filter((l: any) => String(l.dayId) !== String(dayId));
    }
    this.recompute(it);
    const saved = await it.save();
    this.unlinkImageFiles(images);
    return saved;
  }

  async reorderDays(id: string, dto: D.ReorderDaysDto, user: AuthUser) {
    const it = await this.getOwned(id, user);
    const current = it.days.map((d: any) => String(d._id)).sort();
    const incoming = [...dto.dayIds].sort();
    if (current.length !== incoming.length || current.some((v: string, i: number) => v !== incoming[i]))
      throw new BadRequestException('dayIds must contain every day of the itinerary exactly once');
    const byId = new Map(it.days.map((d: any) => [String(d._id), d]));
    it.days = dto.dayIds.map(x => byId.get(x)) as any;
    this.recompute(it);
    return it.save();
  }

  // ---------- activities ----------
  async addActivity(id: string, dayId: string, dto: D.ActivityDto, user: AuthUser) {
    const it = await this.getOwned(id, user);
    const day = it.days.id(dayId);
    if (!day) throw new NotFoundException('Day not found');
    day.activities.push(dto);
    await it.save();
    return day.activities[day.activities.length - 1];
  }
  async updateActivity(actId: string, dto: D.UpdateActivityDto, user: AuthUser) {
    const { it, child } = await this.findByChild('activities', actId, user);
    if (dto.title !== undefined) child.title = dto.title;
    if (dto.startTime !== undefined) {
      child.startTime = dto.startTime === '' || dto.startTime === null ? undefined : dto.startTime;
    }
    if (dto.location !== undefined) {
      child.location = dto.location === null || dto.location.trim() === '' ? undefined : dto.location;
    }
    if (dto.description !== undefined) {
      child.description = dto.description === null || dto.description.trim() === '' ? undefined : dto.description;
    }
    await it.save(); return child;
  }
  async removeActivity(actId: string, user: AuthUser) {
    const { it, child } = await this.findByChild('activities', actId, user);
    const images = [...(child.images ?? [])];
    child.deleteOne();
    await it.save();
    this.unlinkImageFiles(images);
    return { deleted: true };
  }
  async addActivityImage(actId: string, file: Express.Multer.File, user: AuthUser) {
    try {
      if (this.uploads) {
        await this.uploads.assertImageSignature(file);
      }
      const { it, child } = await this.findByChild('activities', actId, user);
      child.images.push({ url: `/uploads/itineraries/${file.filename}`, filename: file.filename });
      await it.save();
      return child;
    } catch (err) {
      await this.cleanupUploadedFile(file);
      throw err;
    }
  }
  async removeActivityImage(actId: string, imageId: string, user: AuthUser) {
    const { it, child } = await this.findByChild('activities', actId, user);
    const img = child.images.id(imageId);
    if (!img) throw new NotFoundException('Image not found');
    const url = img.url;
    const filename = img.filename;
    img.deleteOne();
    await it.save();
    this.unlinkImageFiles([{ url, filename }]);
    return { deleted: true };
  }

  // ---------- budgets ----------
  async addBudget(id: string, dayId: string, dto: D.BudgetDto, user: AuthUser) {
    const currency = await this.fx.assertSupported(dto.currency);
    const it = await this.getOwned(id, user);
    const day = it.days.id(dayId);
    if (!day) throw new NotFoundException('Day not found');
    day.budgets.push({ ...dto, currency });
    await it.save();
    return day.budgets[day.budgets.length - 1];
  }
  async updateBudget(budgetId: string, dto: D.UpdateBudgetDto, user: AuthUser) {
    if (dto.currency) dto.currency = await this.fx.assertSupported(dto.currency);
    const { it, child } = await this.findByChild('budgets', budgetId, user);
    Object.assign(child, dto); await it.save(); return child;
  }
  async removeBudget(budgetId: string, user: AuthUser) {
    const { it, child } = await this.findByChild('budgets', budgetId, user);
    child.deleteOne(); await it.save(); return { deleted: true };
  }

  // ---------- transport costs ----------
  async addTransport(id: string, dto: D.TransportCostDto, user: AuthUser) {
    const currency = await this.fx.assertSupported(dto.currency);
    const it = await this.getOwned(id, user);
    it.transportCosts.push({ ...dto, currency });
    await it.save(); return it.transportCosts[it.transportCosts.length - 1];
  }
  private async findTransport(tid: string, user: AuthUser) {
    if (!Types.ObjectId.isValid(tid)) throw new NotFoundException('Transport cost not found');
    const it: any = await this.model.findOne({ 'transportCosts._id': tid });
    if (!it) throw new NotFoundException('Transport cost not found');
    if (String(it.ownerId) !== user.id) throw new ForbiddenException('Not your itinerary');
    return { it, tc: it.transportCosts.id(tid) };
  }
  async updateTransport(tid: string, dto: D.UpdateTransportCostDto, user: AuthUser) {
    if (dto.currency) dto.currency = await this.fx.assertSupported(dto.currency);
    const { it, tc } = await this.findTransport(tid, user);
    Object.assign(tc, dto); await it.save(); return tc;
  }
  async removeTransport(tid: string, user: AuthUser) {
    const { it, tc } = await this.findTransport(tid, user);
    tc.deleteOne(); await it.save(); return { deleted: true };
  }

  // ---------- linked bookings (ITN-27) ----------
  private async resolveFlightTitle(booking: any, fallbackRef: string): Promise<string> {
    let flight = booking?.flightId;
    if (!(flight && typeof flight === 'object' && 'flightNumber' in flight)) {
      if (flight && this.flightModel && Types.ObjectId.isValid(String(flight))) {
        flight = await this.flightModel.findById(flight);
      }
    }
    if (flight && typeof flight === 'object' && flight.flightNumber) {
      const dep = String(flight.departureAirportIata ?? '').trim().toUpperCase();
      const arr = String(flight.arrivalAirportIata ?? '').trim().toUpperCase();
      const num = String(flight.flightNumber).trim();
      return dep && arr ? `${num} ${dep} -> ${arr}` : num;
    }
    return `Flight ${fallbackRef}`;
  }

  private async resolveHotelTitle(booking: any, fallbackRef: string): Promise<string> {
    let hotel = booking?.hotelId;
    if (!(hotel && typeof hotel === 'object' && 'name' in hotel)) {
      if (hotel && this.hotelModel && Types.ObjectId.isValid(String(hotel))) {
        hotel = await this.hotelModel.findById(hotel);
      }
    }
    if (hotel && typeof hotel === 'object' && hotel.name) {
      return String(hotel.name).trim();
    }
    return `Hotel ${fallbackRef}`;
  }

  async linkBooking(id: string, dto: LinkBookingDto, user: AuthUser) {
    this.assertNotGuest(user);
    const it = await this.getOwned(id, user);
    if (!Types.ObjectId.isValid(dto.dayId)) throw new NotFoundException('Day not found');
    const day =
      typeof it.days?.id === 'function'
        ? it.days.id(dto.dayId)
        : (it.days ?? []).find((d: any) => String(d._id) === String(dto.dayId));
    if (!day) throw new NotFoundException('Day not found');

    if (!Types.ObjectId.isValid(dto.bookingId)) throw new NotFoundException('Booking not found');
    const isFlight = dto.bookingType === 'flight';
    const booking: any = isFlight
      ? this.flightBookingModel
        ? await this.flightBookingModel.findById(dto.bookingId)
        : null
      : this.hotelBookingModel
        ? await this.hotelBookingModel.findById(dto.bookingId)
        : null;
    if (!booking) throw new NotFoundException('Booking not found');

    const bookingOwnerId = booking.userId?._id ? String(booking.userId._id) : String(booking.userId ?? '');
    if (bookingOwnerId !== user.id) {
      throw new ForbiddenException('You can only link your own bookings');
    }

    if (!ACTIVE_BOOKING_STATUS_RE.test(String(booking.status ?? ''))) {
      throw new BadRequestException('Only confirmed or completed bookings can be linked');
    }

    if (!Array.isArray(it.linkedBookings)) it.linkedBookings = [];
    const exists = it.linkedBookings.some(
      (l: any) => l.bookingType === dto.bookingType && String(l.bookingId) === String(dto.bookingId),
    );
    if (exists) {
      throw new ConflictException('Booking is already linked to this itinerary');
    }

    const prefix = isFlight ? 'FLT-' : 'HTL-';
    const bookingReference =
      (typeof booking.bookingReference === 'string' && booking.bookingReference.trim()) ||
      prefix + String(booking._id).slice(-6).toUpperCase();
    const title = isFlight
      ? await this.resolveFlightTitle(booking, bookingReference)
      : await this.resolveHotelTitle(booking, bookingReference);
    const amount = isFlight
      ? Number(booking.priceBreakdown?.totalPrice ?? 0)
      : Number(booking.totalPrice ?? 0);
    const currency = String(
      (isFlight ? booking.priceBreakdown?.currency : booking.currency) ?? 'EGP',
    ).toUpperCase();

    it.linkedBookings.push({
      _id: new Types.ObjectId(),
      bookingType: dto.bookingType,
      bookingId: new Types.ObjectId(dto.bookingId),
      dayId: new Types.ObjectId(dto.dayId),
      bookingReference,
      title,
      amount: Number.isFinite(amount) && amount >= 0 ? amount : 0,
      currency,
      linkedAt: new Date(),
    });
    await it.save();
    return it.linkedBookings[it.linkedBookings.length - 1];
  }

  async unlinkBooking(id: string, linkId: string, user: AuthUser) {
    this.assertNotGuest(user);
    const it = await this.getOwned(id, user);
    if (!Types.ObjectId.isValid(linkId) || !Array.isArray(it.linkedBookings)) {
      throw new NotFoundException('Linked booking not found');
    }
    const existing =
      typeof it.linkedBookings.id === 'function'
        ? it.linkedBookings.id(linkId)
        : it.linkedBookings.find((l: any) => String(l._id) === String(linkId));
    if (!existing) throw new NotFoundException('Linked booking not found');
    if (typeof existing.deleteOne === 'function') {
      existing.deleteOne();
    } else {
      it.linkedBookings = it.linkedBookings.filter((l: any) => String(l._id) !== String(linkId));
    }
    await it.save();
    return { deleted: true };
  }

  // ---------- budget summary with currency conversion (ITN-14, ITN-18, ITN-27) ----------
  async budgetSummary(id: string, currency: string, user: AuthUser) {
    const it = await this.getOwned(id, user);
    return this.summarize(it, currency.toUpperCase(), true);
  }

  async summarize(it: any, target: string, includeLinkedBookings = true) {
    target = await this.fx.assertSupported(target);
    const byCategory: Record<string, number> = { food: 0, accommodation: 0, local_transport: 0, activities: 0 };
    const byCity: Record<string, number> = {};
    const dayById = new Map<string, any>();
    for (const day of it.days ?? []) {
      dayById.set(String(day._id), day);
      for (const b of day.budgets ?? []) {
        const v = await this.fx.convert(b.amount, b.currency, target);
        byCategory[b.category] += v;
        byCity[day.city] = (byCity[day.city] ?? 0) + v;
      }
    }
    let intercity = 0;
    for (const t of it.transportCosts ?? []) {
      intercity += await this.fx.convert(t.amount, t.currency, target);
    }

    let linkedBookingsTotal = 0;
    const links = includeLinkedBookings && Array.isArray(it.linkedBookings) ? it.linkedBookings : [];
    if (links.length > 0) {
      const flightIds = links
        .filter((l: any) => l.bookingType === 'flight' && Types.ObjectId.isValid(String(l.bookingId)))
        .map((l: any) => new Types.ObjectId(String(l.bookingId)));
      const hotelIds = links
        .filter((l: any) => l.bookingType === 'hotel' && Types.ObjectId.isValid(String(l.bookingId)))
        .map((l: any) => new Types.ObjectId(String(l.bookingId)));

      const [flightDocs, hotelDocs] = await Promise.all([
        flightIds.length && this.flightBookingModel
          ? this.flightBookingModel.find({ _id: { $in: flightIds } })
          : Promise.resolve([]),
        hotelIds.length && this.hotelBookingModel
          ? this.hotelBookingModel.find({ _id: { $in: hotelIds } })
          : Promise.resolve([]),
      ]);

      const flightMap = new Map<string, any>(flightDocs.map((doc: any) => [String(doc._id), doc]));
      const hotelMap = new Map<string, any>(hotelDocs.map((doc: any) => [String(doc._id), doc]));

      for (const link of links) {
        const idKey = String(link.bookingId);
        if (link.bookingType === 'flight') {
          const live = flightMap.get(idKey);
          if (!live || !ACTIVE_BOOKING_STATUS_RE.test(String(live.status ?? ''))) continue;
          const rawAmount = Number(live.priceBreakdown?.totalPrice ?? 0);
          const liveAmount = Number.isFinite(rawAmount) && rawAmount >= 0 ? rawAmount : 0;
          const liveCurrency = String(live.priceBreakdown?.currency ?? 'EGP').toUpperCase();
          const converted = await this.fx.convert(liveAmount, liveCurrency, target);
          intercity += converted;
          linkedBookingsTotal += converted;
        } else if (link.bookingType === 'hotel') {
          const live = hotelMap.get(idKey);
          if (!live || !ACTIVE_BOOKING_STATUS_RE.test(String(live.status ?? ''))) continue;
          const rawAmount = Number(live.totalPrice ?? 0);
          const liveAmount = Number.isFinite(rawAmount) && rawAmount >= 0 ? rawAmount : 0;
          const liveCurrency = String(live.currency ?? 'EGP').toUpperCase();
          const converted = await this.fx.convert(liveAmount, liveCurrency, target);
          byCategory.accommodation += converted;
          const day = dayById.get(String(link.dayId));
          if (day?.city) {
            byCity[day.city] = (byCity[day.city] ?? 0) + converted;
          }
          linkedBookingsTotal += converted;
        }
      }
    }

    const round = (n: number) => Math.round(n * 100) / 100;
    const dailyTotal = Object.values(byCategory).reduce((a, b) => a + b, 0);
    return {
      currency: target,
      rateDate: this.fx.rateDate(),
      byCategory: Object.fromEntries(Object.entries(byCategory).map(([k, v]) => [k, round(v)])),
      byCity: Object.fromEntries(Object.entries(byCity).map(([k, v]) => [k, round(v)])),
      intercityTransport: round(intercity),
      linkedBookingsTotal: round(linkedBookingsTotal),
      grandTotal: round(dailyTotal + intercity),
    };
  }

  // ---------- PDF export (ITN-28) ----------
  async exportPdf(
    id: string,
    currency = 'EGP',
    user?: AuthUser | null,
  ): Promise<{ buffer: Buffer; filename: string }> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Itinerary not found');
    }
    const it: any = await this.model.findById(id);
    if (!it) {
      throw new NotFoundException('Itinerary not found');
    }

    const isOwner = Boolean(user && String(it.ownerId) === user.id);
    const isPublicVisible =
      it.visibility === 'public' && !it.isHidden && !it.ownerDeactivated;

    if (!isOwner && !isPublicVisible) {
      if (user) {
        throw new ForbiddenException('Not your itinerary');
      }
      throw new NotFoundException('Itinerary not found');
    }

    const targetCurrency = (currency?.trim() || 'EGP').toUpperCase();
    const summary = await this.summarize(it, targetCurrency, isOwner);
    const renderer = this.pdfService ?? new ItineraryPdfService();
    const buffer = await renderer.renderItineraryPdf(it, summary, {
      includeLinkedBookings: isOwner,
    });

    const slug =
      String(it.title ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60)
        .replace(/-+$/g, '') || 'trip';

    return { buffer, filename: `itinerary-${slug}.pdf` };
  }

  // ---------- public + clone (ITN-20, ITN-21) ----------
  async publicSearch(q: Partial<D.PublicSearchItinerariesDto>) {
    const rawPage = Number(q.page ?? 1);
    const rawLimit = Number(q.limit ?? 10);
    const page = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
    const limit = Number.isFinite(rawLimit) ? Math.min(10, Math.max(1, Math.floor(rawLimit))) : 10;
    const filter: any = { visibility: 'public', isHidden: { $ne: true }, ownerDeactivated: { $ne: true } };
    if (typeof q.country === 'string' && q.country.trim()) {
      const country = new RegExp(`^${q.country.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
      filter.$and = [{ $or: [{ country }, { countries: country }] }];
    }
    if (typeof q.q === 'string' && q.q.trim()) {
      const keyword = new RegExp(q.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: keyword }, { country: keyword }, { 'days.city': keyword }];
    }
    if (q.city?.trim()) {
      const city = q.city.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ _]+/g, '[ _]+');
      filter['days.city'] = new RegExp('^' + city + '$', 'i');
    }
    if (q.minDays && q.maxDays && q.minDays > q.maxDays) {
      throw new BadRequestException('Minimum duration exceeds maximum duration.');
    }
    if (q.minDays) filter['days.' + (q.minDays - 1)] = { $exists: true };
    if (q.maxDays) {
      filter['days.' + q.maxDays] = { $exists: false };
    }
    const sort: any = q.sort === 'oldest' ? { createdAt: 1, _id: 1 } : { createdAt: -1, _id: -1 };
    const [items, total] = await Promise.all([
      // Inclusion projection excludes private fields such as linkedBookings automatically.
      this.model
        .find(filter)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .select('title country countries startDate ownerId createdAt days.dayNumber days.city days.activities.images'),
      this.model.countDocuments(filter),
    ]);
    return { items, total, page, limit };
  }

  async getPublic(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Public itinerary not found');
    const it = await this.model
      .findOne({ _id: id, visibility: 'public', isHidden: { $ne: true }, ownerDeactivated: { $ne: true } })
      .select('-linkedBookings');
    if (!it) throw new NotFoundException('Public itinerary not found');
    return it;
  }

  async clone(id: string, user: AuthUser) {
    this.assertNotGuest(user);
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Public itinerary not found');
    const src: any = await this.model.findById(id);
    const isOwner = !!src && String(src.ownerId) === user.id;
    const visible = !!src && src.visibility === 'public' && !src.isHidden && !src.ownerDeactivated;
    if (!src || (!visible && !isOwner)) throw new NotFoundException('Public itinerary not found');
    const plain = JSON.parse(JSON.stringify(src.toObject()));
    const strip = (o: any) => {            // drop every _id so Mongoose generates fresh ones
      if (Array.isArray(o)) o.forEach(strip);
      else if (o && typeof o === 'object') { delete o._id; Object.values(o).forEach(strip); }
    };
    strip(plain);
    delete plain.createdAt; delete plain.updatedAt; delete plain.__v; delete plain.linkedBookings;

    // Duplicate activity image files on disk so clone deletions never unlink the original author's files
    const copiedFilenames: string[] = [];
    try {
      for (const day of plain.days ?? []) {
        for (const act of day.activities ?? []) {
          const clonedImages: Array<{ url: string; filename?: string }> = [];
          for (const img of act.images ?? []) {
            if (this.isExternalImageUrl(img?.url)) {
              clonedImages.push({
                url: img.url.trim(),
                ...(img.filename ? { filename: img.filename } : {}),
              });
              continue;
            }
            const srcPath = this.resolveExistingImagePath(img?.filename);
            if (!srcPath) continue;
            mkdirSync(ITINERARY_UPLOADS_DIR, { recursive: true });
            const ext = extname(basename(srcPath)).toLowerCase() || '.jpg';
            const newFilename = `${randomUUID()}${ext}`;
            copyFileSync(srcPath, join(ITINERARY_UPLOADS_DIR, newFilename));
            copiedFilenames.push(newFilename);
            clonedImages.push({ url: `/uploads/itineraries/${newFilename}`, filename: newFilename });
          }
          act.images = clonedImages;
        }
      }

      return await this.model.create({
        ...plain, ownerId: user.id, visibility: 'private', isHidden: false, ownerDeactivated: false,
        linkedBookings: [],
        title: plain.title, startDate: new Date(plain.startDate),
        clonedFrom: { itineraryId: src._id, originalTitle: src.title, authorId: src.ownerId },
      });
    } catch (err) {
      this.unlinkImageFiles(copiedFilenames.map((filename) => ({ filename })));
      throw err;
    }
  }

  // ---------- hooks for OTHER modules ----------
  /** Admin module calls this for GEN-10 (HIDE or DELETE). The admin module records the audit log entry. */
  async adminModerate(id: string, action: 'HIDE' | 'DELETE') {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Itinerary not found');
    const it = await this.model.findById(id);
    if (!it) throw new NotFoundException('Itinerary not found');
    if (action === 'DELETE') {
      const images = this.collectItineraryImages(it);
      await it.deleteOne();
      this.unlinkImageFiles(images);
    } else {
      it.isHidden = true;
      await it.save();
    }
    return { type: 'itinerary', id, action };
  }

  /** Accounts module calls this when a user deactivates (true) or is reactivated (false), ACC-12. */
  setOwnerDeactivated(userId: string, deactivated: boolean) {
    return this.model.updateMany({ ownerId: userId }, { ownerDeactivated: deactivated });
  }
}
