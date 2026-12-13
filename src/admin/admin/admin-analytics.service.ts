import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Airline, AirlineDocument } from '../../airlines/schemas/airline.schema';
import {
  FlightBooking,
  FlightBookingDocument,
} from '../../flight-bookings/schemas/flight-booking.schema';
import { Flight, FlightDocument } from '../../flights/schemas/flight.schema';
import { Booking } from '../../hotels/schemas/booking.schema';
import { Hotel, HotelDocument } from '../../hotels/schemas/hotel.schema';
import { FxService } from '../../itineraries/fx.service';
import { Payment } from '../../payments/schemas/payment.schema';
import { Refund, RefundDocument } from '../../payments/schemas/refund.schema';
import type {
  AnalyticsProviderType,
  AnalyticsQueryDto,
} from './dtos/analytics-query.dto';

const MS_PER_DAY = 86_400_000;
const MAX_RANGE_DAYS = 366;
const DEFAULT_SPAN_DAYS = 29;
const MAX_PAGE_SIZE = 10;
const ROLLBACK_REFUND_REASON = 'Booking confirmation failed';
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface ProviderAnalyticsRow {
  providerId: string;
  providerType: 'airline' | 'hotel';
  providerName: string;
  code?: string;
  totalBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
  grossRevenue: number;
  refundedAmount: number;
  netRevenue: number;
}

export interface AnalyticsTimeSeriesPoint {
  date: string;
  bookings: number;
  grossRevenue: number;
  netRevenue: number;
}

export interface AdminAnalyticsResponse {
  period: { from: string; to: string };
  currency: 'EGP';
  summary: {
    totalBookings: number;
    confirmedBookings: number;
    cancelledBookings: number;
    grossRevenue: number;
    refundedAmount: number;
    netRevenue: number;
  };
  byProvider: {
    items: ProviderAnalyticsRow[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  timeSeries: AnalyticsTimeSeriesPoint[];
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function toIdString(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (value instanceof Types.ObjectId) return value.toString();
  if (typeof value === 'object' && '_id' in (value as Record<string, unknown>)) {
    return toIdString((value as Record<string, unknown>)._id);
  }
  return String(value);
}

function toUtcDateKey(value: Date | string | undefined): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function parseIsoCalendarDate(raw: string, label: 'from' | 'to'): Date {
  const match = ISO_DATE_RE.exec(raw.trim());
  if (!match) {
    throw new BadRequestException(`${label} must be a valid YYYY-MM-DD date.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new BadRequestException(`${label} is not a valid calendar date: ${raw}`);
  }
  return date;
}

@Injectable()
export class AdminAnalyticsService {
  constructor(
    @InjectModel(Payment.name)
    private readonly paymentModel: Model<Payment>,
    @InjectModel(Refund.name)
    private readonly refundModel: Model<RefundDocument>,
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,
    @InjectModel(Booking.name)
    private readonly hotelBookingModel: Model<Booking>,
    @InjectModel(Flight.name)
    private readonly flightModel: Model<FlightDocument>,
    @InjectModel(Airline.name)
    private readonly airlineModel: Model<AirlineDocument>,
    @InjectModel(Hotel.name)
    private readonly hotelModel: Model<HotelDocument>,
    private readonly fxService: FxService,
  ) {}

  async getAnalytics(query: Partial<AnalyticsQueryDto> = {}): Promise<AdminAnalyticsResponse> {
    const providerType: AnalyticsProviderType = query.providerType ?? 'all';
    if (!['all', 'airline', 'hotel'].includes(providerType)) {
      throw new BadRequestException('providerType must be one of: all, airline, hotel.');
    }

    const { from, to, fromUtc, toUtc, dates } = this.resolveDateWindow(query.from, query.to);
    const page = Math.max(1, Math.floor(Number(query.page) || 1));
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(Number(query.limit) || MAX_PAGE_SIZE)));

    const bookingTypeFilter =
      providerType === 'airline' ? 'flight' : providerType === 'hotel' ? 'hotel' : undefined;

    const paymentFilter: Record<string, unknown> = {
      status: 'succeeded',
      paidAt: { $gte: fromUtc, $lte: toUtc },
      ...(bookingTypeFilter ? { bookingType: bookingTypeFilter } : {}),
    };

    const refundFilter: Record<string, unknown> = {
      status: 'succeeded',
      createdAt: { $gte: fromUtc, $lte: toUtc },
      'policyApplied.reason': { $ne: ROLLBACK_REFUND_REASON },
      ...(bookingTypeFilter ? { bookingType: bookingTypeFilter } : {}),
    };

    const [rawPayments, rawRefunds, periodFlightBookings, periodHotelBookings] =
      await Promise.all([
        this.paymentModel.find(paymentFilter).lean().exec(),
        this.refundModel.find(refundFilter).lean().exec(),
        providerType === 'hotel'
          ? Promise.resolve([] as any[])
          : this.flightBookingModel
              .find({ createdAt: { $gte: fromUtc, $lte: toUtc } })
              .select('_id flightId status createdAt')
              .lean()
              .exec(),
        providerType === 'airline'
          ? Promise.resolve([] as any[])
          : this.hotelBookingModel
              .find({ createdAt: { $gte: fromUtc, $lte: toUtc } })
              .select('_id hotelId status createdAt')
              .lean()
              .exec(),
      ]);

    const payments = (rawPayments as any[]).filter((p) => {
      if (p?.status !== 'succeeded') return false;
      if (bookingTypeFilter && p.bookingType !== bookingTypeFilter) return false;
      const paidDate = toUtcDateKey(p.paidAt);
      return Boolean(paidDate && paidDate >= from && paidDate <= to);
    });

    const refunds = (rawRefunds as any[]).filter((r) => {
      if (r?.status !== 'succeeded') return false;
      if (r?.policyApplied?.reason === ROLLBACK_REFUND_REASON) return false;
      if (bookingTypeFilter && r.bookingType !== bookingTypeFilter) return false;
      const refundDate = toUtcDateKey(r.createdAt);
      return Boolean(refundDate && refundDate >= from && refundDate <= to);
    });

    // Map bookingId -> flightId / hotelId, fetching bookings outside the creation window if referenced by payments/refunds
    const flightBookingToFlight = new Map<string, string>();
    for (const fb of periodFlightBookings as any[]) {
      const id = toIdString(fb._id);
      const flightId = toIdString(fb.flightId);
      if (id && flightId) flightBookingToFlight.set(id, flightId);
    }

    const hotelBookingToHotel = new Map<string, string>();
    for (const hb of periodHotelBookings as any[]) {
      const id = toIdString(hb._id);
      const hotelId = toIdString(hb.hotelId);
      if (id && hotelId) hotelBookingToHotel.set(id, hotelId);
    }

    const missingFlightBookingIds = new Set<string>();
    const missingHotelBookingIds = new Set<string>();
    for (const entry of [...payments, ...refunds]) {
      const bookingId = toIdString(entry.bookingId);
      if (!bookingId) continue;
      if (entry.bookingType === 'flight' && !flightBookingToFlight.has(bookingId)) {
        missingFlightBookingIds.add(bookingId);
      } else if (entry.bookingType === 'hotel' && !hotelBookingToHotel.has(bookingId)) {
        missingHotelBookingIds.add(bookingId);
      }
    }

    const [extraFlightBookings, extraHotelBookings] = await Promise.all([
      missingFlightBookingIds.size > 0
        ? this.flightBookingModel
            .find({ _id: { $in: [...missingFlightBookingIds] } })
            .select('_id flightId')
            .lean()
            .exec()
        : Promise.resolve([] as any[]),
      missingHotelBookingIds.size > 0
        ? this.hotelBookingModel
            .find({ _id: { $in: [...missingHotelBookingIds] } })
            .select('_id hotelId')
            .lean()
            .exec()
        : Promise.resolve([] as any[]),
    ]);

    for (const fb of extraFlightBookings as any[]) {
      const id = toIdString(fb._id);
      const flightId = toIdString(fb.flightId);
      if (id && flightId) flightBookingToFlight.set(id, flightId);
    }
    for (const hb of extraHotelBookings as any[]) {
      const id = toIdString(hb._id);
      const hotelId = toIdString(hb.hotelId);
      if (id && hotelId) hotelBookingToHotel.set(id, hotelId);
    }

    // Resolve Flight -> Airline and Airline / Hotel metadata
    const uniqueFlightIds = [...new Set(flightBookingToFlight.values())];
    const flights =
      uniqueFlightIds.length > 0
        ? await this.flightModel
            .find({ _id: { $in: uniqueFlightIds } })
            .select('_id airlineId')
            .lean()
            .exec()
        : [];

    const flightToAirline = new Map<string, string>();
    for (const f of flights as any[]) {
      const fId = toIdString(f._id);
      const aId = toIdString(f.airlineId);
      if (fId && aId) flightToAirline.set(fId, aId);
    }

    const uniqueAirlineIds = [...new Set(flightToAirline.values())];
    const uniqueHotelIds = [...new Set(hotelBookingToHotel.values())];

    const [airlines, hotels] = await Promise.all([
      uniqueAirlineIds.length > 0
        ? this.airlineModel
            .find({ _id: { $in: uniqueAirlineIds } })
            .select('_id name iataCode')
            .lean()
            .exec()
        : Promise.resolve([] as any[]),
      uniqueHotelIds.length > 0
        ? this.hotelModel
            .find({ _id: { $in: uniqueHotelIds } })
            .select('_id name city')
            .lean()
            .exec()
        : Promise.resolve([] as any[]),
    ]);

    const airlineMeta = new Map<string, { name: string; code?: string }>();
    for (const a of airlines as any[]) {
      const id = toIdString(a._id);
      if (id) airlineMeta.set(id, { name: a.name || 'Unnamed Airline', code: a.iataCode });
    }

    const hotelMeta = new Map<string, { name: string; code?: string }>();
    for (const h of hotels as any[]) {
      const id = toIdString(h._id);
      if (id) hotelMeta.set(id, { name: h.name || 'Unnamed Hotel', code: h.city });
    }

    // Prepare accumulators
    const timeSeriesMap = new Map<string, { bookings: number; grossRevenue: number; refundedAmount: number }>();
    for (const date of dates) {
      timeSeriesMap.set(date, { bookings: 0, grossRevenue: 0, refundedAmount: 0 });
    }

    const providerMap = new Map<string, ProviderAnalyticsRow>();
    const getOrCreateProvider = (
      type: 'airline' | 'hotel',
      providerId: string | null,
    ): ProviderAnalyticsRow => {
      const resolvedId = providerId ?? `unknown-${type}`;
      const key = `${type}:${resolvedId}`;
      const existing = providerMap.get(key);
      if (existing) return existing;

      const meta =
        type === 'airline'
          ? airlineMeta.get(resolvedId)
          : hotelMeta.get(resolvedId);

      const created: ProviderAnalyticsRow = {
        providerId: resolvedId,
        providerType: type,
        providerName: meta?.name ?? (type === 'airline' ? 'Unknown Airline' : 'Unknown Hotel'),
        ...(meta?.code ? { code: meta.code } : {}),
        totalBookings: 0,
        confirmedBookings: 0,
        cancelledBookings: 0,
        grossRevenue: 0,
        refundedAmount: 0,
        netRevenue: 0,
      };
      providerMap.set(key, created);
      return created;
    };

    const summary = {
      totalBookings: 0,
      confirmedBookings: 0,
      cancelledBookings: 0,
      grossRevenue: 0,
      refundedAmount: 0,
      netRevenue: 0,
    };

    // Tally flight bookings in period
    for (const fb of periodFlightBookings as any[]) {
      const fId = toIdString(fb.flightId);
      const aId = fId ? (flightToAirline.get(fId) ?? null) : null;
      const row = getOrCreateProvider('airline', aId);
      const status = String(fb.status ?? '').toUpperCase();

      row.totalBookings += 1;
      summary.totalBookings += 1;
      if (status === 'CONFIRMED' || status === 'COMPLETED') {
        row.confirmedBookings += 1;
        summary.confirmedBookings += 1;
      } else if (status === 'CANCELLED') {
        row.cancelledBookings += 1;
        summary.cancelledBookings += 1;
      }

      const dayKey = toUtcDateKey(fb.createdAt);
      if (dayKey && timeSeriesMap.has(dayKey)) {
        timeSeriesMap.get(dayKey)!.bookings += 1;
      }
    }

    // Tally hotel bookings in period
    for (const hb of periodHotelBookings as any[]) {
      const hId = toIdString(hb.hotelId);
      const row = getOrCreateProvider('hotel', hId);
      const status = String(hb.status ?? '').toUpperCase();

      row.totalBookings += 1;
      summary.totalBookings += 1;
      if (status === 'CONFIRMED' || status === 'COMPLETED') {
        row.confirmedBookings += 1;
        summary.confirmedBookings += 1;
      } else if (status === 'CANCELLED') {
        row.cancelledBookings += 1;
        summary.cancelledBookings += 1;
      }

      const dayKey = toUtcDateKey(hb.createdAt);
      if (dayKey && timeSeriesMap.has(dayKey)) {
        timeSeriesMap.get(dayKey)!.bookings += 1;
      }
    }

    // Tally cash-basis gross revenue from succeeded payments (by paidAt)
    for (const payment of payments) {
      const amountEgp = await this.toEgp(Number(payment.amount) || 0, payment.currency);
      const bookingId = toIdString(payment.bookingId);
      const type: 'airline' | 'hotel' = payment.bookingType === 'hotel' ? 'hotel' : 'airline';
      const providerId =
        type === 'airline'
          ? (bookingId && flightBookingToFlight.get(bookingId)
              ? flightToAirline.get(flightBookingToFlight.get(bookingId)!) ?? null
              : null)
          : (bookingId ? hotelBookingToHotel.get(bookingId) ?? null : null);

      const row = getOrCreateProvider(type, providerId);
      row.grossRevenue += amountEgp;
      summary.grossRevenue += amountEgp;

      const dayKey = toUtcDateKey(payment.paidAt);
      if (dayKey && timeSeriesMap.has(dayKey)) {
        timeSeriesMap.get(dayKey)!.grossRevenue += amountEgp;
      }
    }

    // Tally cash-basis refunds from succeeded non-rollback refunds (by createdAt)
    for (const refund of refunds) {
      const amountEgp = await this.toEgp(Number(refund.amount) || 0, refund.currency);
      const bookingId = toIdString(refund.bookingId);
      const type: 'airline' | 'hotel' = refund.bookingType === 'hotel' ? 'hotel' : 'airline';
      const providerId =
        type === 'airline'
          ? (bookingId && flightBookingToFlight.get(bookingId)
              ? flightToAirline.get(flightBookingToFlight.get(bookingId)!) ?? null
              : null)
          : (bookingId ? hotelBookingToHotel.get(bookingId) ?? null : null);

      const row = getOrCreateProvider(type, providerId);
      row.refundedAmount += amountEgp;
      summary.refundedAmount += amountEgp;

      const dayKey = toUtcDateKey(refund.createdAt);
      if (dayKey && timeSeriesMap.has(dayKey)) {
        timeSeriesMap.get(dayKey)!.refundedAmount += amountEgp;
      }
    }

    // Finalize rounding and sorting
    const allProviders = [...providerMap.values()].map((row) => {
      const gross = round2(row.grossRevenue);
      const refunded = round2(row.refundedAmount);
      return {
        ...row,
        grossRevenue: gross,
        refundedAmount: refunded,
        netRevenue: round2(gross - refunded),
      };
    });

    allProviders.sort((a, b) => {
      if (b.netRevenue !== a.netRevenue) return b.netRevenue - a.netRevenue;
      if (b.grossRevenue !== a.grossRevenue) return b.grossRevenue - a.grossRevenue;
      if (b.totalBookings !== a.totalBookings) return b.totalBookings - a.totalBookings;
      return a.providerName.localeCompare(b.providerName);
    });

    const total = allProviders.length;
    const totalPages = Math.ceil(total / limit);
    const items = allProviders.slice((page - 1) * limit, page * limit);

    const grossSummary = round2(summary.grossRevenue);
    const refundedSummary = round2(summary.refundedAmount);

    const timeSeries: AnalyticsTimeSeriesPoint[] = dates.map((date) => {
      const bucket = timeSeriesMap.get(date)!;
      const gross = round2(bucket.grossRevenue);
      const refunded = round2(bucket.refundedAmount);
      return {
        date,
        bookings: bucket.bookings,
        grossRevenue: gross,
        netRevenue: round2(gross - refunded),
      };
    });

    return {
      period: { from, to },
      currency: 'EGP',
      summary: {
        totalBookings: summary.totalBookings,
        confirmedBookings: summary.confirmedBookings,
        cancelledBookings: summary.cancelledBookings,
        grossRevenue: grossSummary,
        refundedAmount: refundedSummary,
        netRevenue: round2(grossSummary - refundedSummary),
      },
      byProvider: {
        items,
        total,
        page,
        limit,
        totalPages,
      },
      timeSeries,
    };
  }

  private async toEgp(amount: number, currency?: string): Promise<number> {
    if (!Number.isFinite(amount) || amount === 0) return 0;
    const code = String(currency || 'EGP').trim().toUpperCase();
    if (code === 'EGP') return amount;
    return this.fxService.convert(amount, code, 'EGP');
  }

  private resolveDateWindow(rawFrom?: string, rawTo?: string) {
    const todayIso = new Date().toISOString().slice(0, 10);
    const toDate = rawTo ? parseIsoCalendarDate(rawTo, 'to') : parseIsoCalendarDate(todayIso, 'to');
    const fromDate = rawFrom
      ? parseIsoCalendarDate(rawFrom, 'from')
      : new Date(toDate.getTime() - DEFAULT_SPAN_DAYS * MS_PER_DAY);

    if (fromDate.getTime() > toDate.getTime()) {
      throw new BadRequestException('Start date must be on or before end date.');
    }

    const inclusiveDays = Math.round((toDate.getTime() - fromDate.getTime()) / MS_PER_DAY) + 1;
    if (inclusiveDays > MAX_RANGE_DAYS) {
      throw new BadRequestException(`Date range cannot exceed ${MAX_RANGE_DAYS} days.`);
    }

    const from = fromDate.toISOString().slice(0, 10);
    const to = toDate.toISOString().slice(0, 10);
    const fromUtc = new Date(`${from}T00:00:00.000Z`);
    const toUtc = new Date(`${to}T23:59:59.999Z`);

    const dates: string[] = [];
    for (let i = 0; i < inclusiveDays; i++) {
      dates.push(new Date(fromDate.getTime() + i * MS_PER_DAY).toISOString().slice(0, 10));
    }

    return { from, to, fromUtc, toUtc, dates };
  }
}
