import { FlightSettlementService } from '../flights/flight-settlement.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes } from 'node:crypto';
import { Model, Types, isValidObjectId } from 'mongoose';
import {
  FlightBooking,
  FlightBookingDocument,
  FlightBookingStatus,
  PendingFlightChange,
} from './schemas/flight-booking.schema';
import {
  CabinClass,
  Flight,
  FlightDocument,
  FlightStatus,
} from '../flights/schemas/flight.schema';
import { AirlinesService } from '../airlines/airlines.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { CreateHoldDto } from './dtos/create-hold.dto';
import { CreateFlightBookingDto, PassengerDto } from './dtos/create-flight-booking.dto';
import { UpdateFlightBookingDto } from './dtos/update-flight-booking.dto';
import { CancelFlightBookingDto } from './dtos/cancel-flight-booking.dto';
import { SelectSeatsDto } from './dtos/select-seats.dto';
import { ChangeFlightDto } from './dtos/change-flight.dto';
import type { PaymentsService } from '../payments/payments.service';
import { isValidSeatForCabin } from './seat-map.util';
import { isValidCalendarDate } from '../flights/utils/timezone.util';
import { UserRole } from '../users/users-role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import {
  calculateFlightFareBreakdown,
  PassengerType,
  resolvePassengerCounts,
  validatePassengerAgesAndCounts,
} from './utils/passenger-pricing.util';

export const HOLD_DURATION_MINUTES = 10;
const HOLD_SWEEP_INTERVAL_MS = 60_000;

@Injectable()
export class FlightBookingsService implements OnModuleInit, OnModuleDestroy {
  private static readonly DIAGNOSTIC_GUEST_USER_ID = '6aff45782f58b617176dbc29';
  private readonly logger = new Logger(FlightBookingsService.name);
  private sweepTimer: ReturnType<typeof setInterval> | null = null;
  private activeExpirySweep: Promise<number> | null = null;

  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,
    @InjectModel(Flight.name)
    private readonly flightModel: Model<FlightDocument>,
    private readonly airlinesService: AirlinesService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
    @Optional() private readonly settlement?: FlightSettlementService,
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}

  private async getPaymentsService(): Promise<PaymentsService | null> {
    if (!this.moduleRef) {
      return null;
    }
    try {
      const modulePath = '../payments/payments.service';
      const mod = (
        typeof require === 'function'
          ? require(modulePath)
          : await import(modulePath)
      ) as { PaymentsService?: new (...args: never[]) => PaymentsService };
      if (!mod?.PaymentsService) {
        return null;
      }
      return this.moduleRef.get(mod.PaymentsService, { strict: false });
    } catch {
      return null;
    }
  }

  async onModuleInit() {
    await this.completeArrivals();
    this.sweepTimer = setInterval(() => {
      Promise.all([
        this.releaseExpiredHolds(),
        this.completeArrivals(),
        this.settlement?.reconcileAirlineRefunds(),
        this.recoverCancellationRefunds(),
      ]).catch((err: unknown) => {
        this.logger.error(
          'Flight booking background sweep failed',
          err instanceof Error ? err.stack : String(err),
        );
      });
    }, HOLD_SWEEP_INTERVAL_MS);
    this.sweepTimer.unref();
  }

  async cancellationRefunds(id: string) {
    return this.settlement?.cancellationRefunds(id) ?? [];
  }

  private async recoverCancellationRefunds() {
    if (!this.settlement) return;
    const payments = await this.getPaymentsService();
    if (!payments) return;
    for (let i = 0; i < 10; i++) {
      // Claim one overdue check across workers. A crash leaves it eligible for retry.
      const booking = await this.flightBookingModel.findOneAndUpdate(
        { status: FlightBookingStatus.CANCELLED, refundCheckAt: { $lte: new Date() } },
        { $set: { refundCheckAt: new Date(Date.now() + 300_000) } },
        { returnDocument: 'after', sort: { refundCheckAt: 1 } },
      );
      if (!booking) break;
      const id = String(booking._id);
      const rows = await this.cancellationRefunds(id);
      // Payments already reconciles pending records. Only allocate missing legs here.
      const due = Math.round((booking.refundAmount ?? 0) * 100);
      const recorded = rows.reduce((sum, row) => sum + Math.round(row.amount * 100), 0);
      if (recorded < due) {
        const created = await payments.issueMultiPaymentRefund({
          bookingType: 'flight', bookingId: id, userId: String(booking.userId),
          amount: (due - recorded) / 100, currency: booking.priceBreakdown.currency ?? 'EGP',
          refundPercent: Math.round(due / booking.priceBreakdown.totalPrice),
          policyApplied: { ...booking.policySnapshot }, idempotencyScope: 'flight-cancel-' + id,
        });
        if (created.reduce((sum, row) => sum + Math.round(row.amount * 100), recorded) < due) continue;
      }
      await this.flightBookingModel.updateOne({ _id: booking._id }, { $unset: { refundCheckAt: 1 } });
    }
  }

  private async completeArrivals() {
    // For a round trip only the final arrival completes the booking.
    const arrived = await this.flightModel.distinct('_id', {
      arrivalTimeUtc: { $lte: new Date() },
    });
    if (!arrived.length) return;
    await this.flightBookingModel.updateMany({
      status: FlightBookingStatus.CONFIRMED,
      $or: [
        { returnFlightId: { $in: arrived } },
        { returnFlightId: null, flightId: { $in: arrived } },
      ],
    }, { $set: { status: FlightBookingStatus.COMPLETED } });
  }

  onModuleDestroy() {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }

  /**
   * Atomically reserves temporary seats on one or two (round-trip) flights (FLT-22).
   */
  async createHold(
    dto: CreateHoldDto,
    currentUser?: AuthenticatedUser,
  ): Promise<FlightBookingDocument> {
    this.requireAuthenticatedOrDiagnosticGuest(currentUser);
    if (currentUser && currentUser.role === UserRole.GUEST) {
      throw new ForbiddenException(
        'A registered account is required to reserve flight seats',
      );
    }
    if (currentUser?.emailVerified === false) {
      throw new ForbiddenException(
        'Please verify your email address before making a booking.',
      );
    }

    if (dto.returnFlightId && dto.returnFlightId === dto.flightId) {
      throw new BadRequestException(
        'Outbound and return flights must be different',
      );
    }

    const counts = resolvePassengerCounts({
      passengerCount: dto.passengerCount,
      adults: dto.adults,
      children: dto.children,
      infants: dto.infants,
    });

    await this.releaseExpiredHolds();

    const outboundFlight = await this.reserveSeatsAtomically(
      dto.flightId,
      dto.cabinClass,
      counts.seatedCount,
    );

    const returnCabinClass = dto.returnFlightId
      ? (dto.returnCabinClass ?? dto.cabinClass)
      : undefined;

    let returnFlight: FlightDocument | null = null;
    if (dto.returnFlightId && returnCabinClass) {
      try {
        returnFlight = await this.reserveSeatsAtomically(
          dto.returnFlightId,
          returnCabinClass,
          counts.seatedCount,
        );

        if (
          returnFlight.departureAirportIata !==
            outboundFlight.arrivalAirportIata ||
          returnFlight.arrivalAirportIata !== outboundFlight.departureAirportIata
        ) {
          throw new BadRequestException(
            'Return flight origin and destination must match the outbound route in reverse',
          );
        }

        if (
          returnFlight.departureTimeUtc.getTime() <=
          outboundFlight.arrivalTimeUtc.getTime()
        ) {
          throw new BadRequestException(
            'Return flight must depart after the outbound flight arrives',
          );
        }
      } catch (error) {
        const legs: Array<{
          flightId: string;
          cabinClass: CabinClass;
          count: number;
          field: 'heldSeats' | 'bookedSeats';
        }> = [
          {
            flightId: dto.flightId,
            cabinClass: dto.cabinClass,
            count: counts.seatedCount,
            field: 'heldSeats',
          },
        ];
        if (returnFlight) {
          legs.push({
            flightId: dto.returnFlightId,
            cabinClass: returnCabinClass,
            count: counts.seatedCount,
            field: 'heldSeats',
          });
        }
        await this.releaseBookingSeatsResilient(legs, 'createHold-return-validation');
        throw error;
      }
    }

    try {
      const outboundCabin = outboundFlight.cabins.find(
        (c) => c.cabinClass === dto.cabinClass,
      )!;
      const returnCabin = returnFlight
        ? returnFlight.cabins.find((c) => c.cabinClass === returnCabinClass)!
        : null;

      const airline = await this.airlinesService.findById(
        outboundFlight.airlineId.toString(),
      );
      if (airline.isActive === false) {
        throw new BadRequestException(
          'Airline is currently inactive and cannot accept bookings',
        );
      }

      if (
        returnFlight &&
        returnFlight.airlineId.toString() !== outboundFlight.airlineId.toString()
      ) {
        const returnAirline = await this.airlinesService.findById(
          returnFlight.airlineId.toString(),
        );
        if (returnAirline.isActive === false) {
          throw new BadRequestException(
            'Return flight airline is currently inactive and cannot accept bookings',
          );
        }
      }

      const fare = calculateFlightFareBreakdown(
        outboundCabin.price + (returnCabin ? returnCabin.price : 0),
        counts,
      );

      const rawHoldExpiryMs = Date.now() + HOLD_DURATION_MINUTES * 60 * 1000;
      const holdExpiresAt = new Date(
        Math.min(rawHoldExpiryMs, outboundFlight.departureTimeUtc.getTime()),
      );

      const effectiveUserId =
        currentUser?.id && isValidObjectId(currentUser.id)
          ? new Types.ObjectId(currentUser.id)
          : new Types.ObjectId(FlightBookingsService.DIAGNOSTIC_GUEST_USER_ID);

      const booking = new this.flightBookingModel({
        userId: effectiveUserId,
        flightId: outboundFlight._id,
        ...(returnFlight ? { returnFlightId: returnFlight._id } : {}),
        cabinClass: dto.cabinClass,
        ...(returnCabinClass ? { returnCabinClass } : {}),
        passengerCount: counts.seatedCount,
        adultCount: counts.adults,
        childCount: counts.children,
        infantCount: counts.infants,
        passengers: [],
        extraBaggageKg: 0,
        extraBagsCount: 0,
        priceBreakdown: {
          baseFarePerPassenger: fare.baseFarePerPassenger,
          outboundFarePerPassenger: outboundCabin.price,
          ...(returnCabin ? { returnFarePerPassenger: returnCabin.price } : {}),
          passengerCount: counts.seatedCount,
          adultCount: counts.adults,
          childCount: counts.children,
          infantCount: counts.infants,
          infantFarePerPassenger: fare.infantFarePerPassenger,
          infantTotal: fare.infantTotal,
          baseTotal: fare.baseTotal,
          extraBaggageKg: 0,
          extraBagsCount: 0,
          extraBaggageFee: 0,
          totalPrice: fare.baseTotal,
          currency: 'EGP',
        },
        policySnapshot: {
          cabinBagAllowanceKg: airline.baggagePolicy.cabinBagAllowanceKg,
          checkedBagAllowanceKg: airline.baggagePolicy.checkedBagAllowanceKg,
          excessBagFeePerKg: airline.baggagePolicy.excessBagFeePerKg,
          extraBagPrice: airline.baggagePolicy.extraBagPrice ?? null,
          maxExtraBagsPerPassenger:
            airline.baggagePolicy.maxExtraBagsPerPassenger ?? 2,
          freeCancellationHours:
            airline.cancellationPolicy.freeCancellationHours,
          refundPercentage: airline.cancellationPolicy.refundPercentage,
          tiers: airline.cancellationPolicy.tiers ?? [],
        },
        status: FlightBookingStatus.PENDING_PAYMENT,
        holdExpiresAt,
      });

      return await booking.save();
    } catch (error) {
      const legs: Array<{
        flightId: string;
        cabinClass: CabinClass;
        count: number;
        field: 'heldSeats' | 'bookedSeats';
      }> = [
        {
          flightId: dto.flightId,
          cabinClass: dto.cabinClass,
          count: counts.seatedCount,
          field: 'heldSeats',
        },
      ];
      if (returnFlight && dto.returnFlightId && returnCabinClass) {
        legs.push({
          flightId: dto.returnFlightId,
          cabinClass: returnCabinClass,
          count: counts.seatedCount,
          field: 'heldSeats',
        });
      }
      await this.releaseBookingSeatsResilient(legs, 'createHold-save-rollback');
      throw error;
    }
  }

  /**
   * Attaches passenger & baggage details to an active pending hold and prepares for payment (FLT-19, FLT-21).
   */
  async createBooking(
    dto: CreateFlightBookingDto,
    currentUser?: AuthenticatedUser,
  ): Promise<FlightBookingDocument> {
    return this.submitBookingDetails(
      dto.holdId,
      dto,
      [FlightBookingStatus.PENDING_PAYMENT],
      currentUser,
    );
  }

  /**
   * Updates passenger & extra baggage details while a booking is still PENDING_PAYMENT (before payment clears).
   */
  async updatePendingBooking(
    id: string,
    dto: UpdateFlightBookingDto,
    currentUser?: AuthenticatedUser,
  ): Promise<FlightBookingDocument> {
    return this.submitBookingDetails(
      id,
      dto,
      [FlightBookingStatus.PENDING_PAYMENT],
      currentUser,
    );
  }

  private async submitBookingDetails(
    bookingId: string,
    dto: {
      passengers: PassengerDto[];
      extraBaggageKg?: number;
      extraBagsCount?: number;
      acceptPolicies?: boolean;
    },
    allowedStatuses: FlightBookingStatus[],
    currentUser?: AuthenticatedUser,
  ): Promise<FlightBookingDocument> {
    this.requireAuthenticatedOrDiagnosticGuest(currentUser);
    if (currentUser && currentUser.role === UserRole.GUEST) {
      throw new ForbiddenException(
        'A registered account is required to book flights',
      );
    }
    if (currentUser?.emailVerified === false) {
      throw new ForbiddenException(
        'Please verify your email address before making a booking.',
      );
    }

    if (!isValidObjectId(bookingId)) {
      throw new BadRequestException(`Invalid booking ID format: '${bookingId}'`);
    }

    await this.releaseExpiredHolds();

    const hold = await this.flightBookingModel.findById(bookingId).exec();
    if (!hold) {
      throw new NotFoundException(`Seat hold '${bookingId}' not found`);
    }

    this.assertBookingOwnership(hold, currentUser);

    if (hold.status === FlightBookingStatus.EXPIRED) {
      throw new BadRequestException(
        'Seat hold has expired; please create a new seat hold',
      );
    }

    if (!allowedStatuses.includes(hold.status)) {
      throw new BadRequestException(
        `Cannot submit booking details for a booking in '${hold.status}' status`,
      );
    }

    if (hold.holdExpiresAt && hold.holdExpiresAt.getTime() <= Date.now()) {
      await this.releaseExpiredHolds();
      throw new BadRequestException(
        'Seat hold has expired; please create a new seat hold',
      );
    }

    const expectedCounts = resolvePassengerCounts({
      passengerCount: hold.passengerCount,
      adults: hold.adultCount,
      children: hold.childCount,
      infants: hold.infantCount,
    });

    const normalizedPassports = dto.passengers.map((p) =>
      p.passportNumber.trim().toUpperCase(),
    );
    if (new Set(normalizedPassports).size !== normalizedPassports.length) {
      throw new BadRequestException(
        'Duplicate passport numbers are not allowed in the same booking',
      );
    }

    const departureFlight = await this.flightModel
      .findById(hold.flightId)
      .select('departureDateLocal departureTimeUtc')
      .lean()
      .exec();
    const todayIso = new Date().toISOString().slice(0, 10);
    const referenceDateIso =
      departureFlight?.departureDateLocal ||
      (departureFlight?.departureTimeUtc
        ? new Date(departureFlight.departureTimeUtc).toISOString().slice(0, 10)
        : todayIso);

    validatePassengerAgesAndCounts(
      dto.passengers,
      referenceDateIso,
      expectedCounts,
    );

    const { extraBaggageKg, extraBagsCount, extraBaggageFee, totalPrice } =
      this.calculateExtraBaggage(
        hold,
        dto.passengers,
        dto.extraBaggageKg,
        dto.extraBagsCount,
      );

    const existingPassengers = hold.passengers ?? [];
    const canPreserveByIndex = existingPassengers.length === dto.passengers.length;
    const mappedPassengers = dto.passengers.map((p, idx) => {
      const nextType = p.passengerType ?? PassengerType.ADULT;
      const existing = canPreserveByIndex ? existingPassengers[idx] : undefined;
      const existingType = existing?.passengerType ?? PassengerType.ADULT;
      const preserveSeats =
        Boolean(existing) &&
        nextType !== PassengerType.INFANT &&
        existingType === nextType;

      return {
        firstName: p.firstName.trim(),
        lastName: p.lastName.trim(),
        passportNumber: p.passportNumber.trim().toUpperCase(),
        dateOfBirth: p.dateOfBirth,
        passengerType: nextType,
        extraBagsCount: p.extraBagsCount ?? 0,
        extraBaggageKg: p.extraBaggageKg ?? 0,
        ...(p.nationality ? { nationality: p.nationality.trim() } : {}),
        ...(preserveSeats && existing?.seatNumber
          ? { seatNumber: existing.seatNumber }
          : {}),
        ...(preserveSeats && existing?.returnSeatNumber
          ? { returnSeatNumber: existing.returnSeatNumber }
          : {}),
      };
    });

    const preservedOutboundSet = new Set(
      mappedPassengers
        .map((p) => p.seatNumber)
        .filter((s): s is string => typeof s === 'string' && s.length > 0),
    );
    const preservedReturnSet = new Set(
      mappedPassengers
        .map((p) => p.returnSeatNumber)
        .filter((s): s is string => typeof s === 'string' && s.length > 0),
    );
    const droppedOutboundSeats = existingPassengers
      .map((p) => p.seatNumber)
      .filter(
        (s): s is string =>
          typeof s === 'string' && s.length > 0 && !preservedOutboundSet.has(s),
      );
    const droppedReturnSeats = existingPassengers
      .map((p) => p.returnSeatNumber)
      .filter(
        (s): s is string =>
          typeof s === 'string' && s.length > 0 && !preservedReturnSet.has(s),
      );

    const now = new Date();
    const updated = await this.flightBookingModel
      .findOneAndUpdate(
        {
          _id: hold._id,
          status: { $in: allowedStatuses },
          ...(typeof (hold as { __v?: number }).__v === 'number'
            ? { __v: (hold as { __v: number }).__v }
            : {}),
          $or: [
            { holdExpiresAt: { $exists: false } },
            { holdExpiresAt: null },
            { holdExpiresAt: { $gt: now } },
          ],
        },
        {
          $inc: { __v: 1 },
          $set: {
            passengers: mappedPassengers,
            extraBaggageKg,
            extraBagsCount,
            priceBreakdown: {
              baseFarePerPassenger: hold.priceBreakdown.baseFarePerPassenger,
              passengerCount: hold.priceBreakdown.passengerCount,
              ...(hold.priceBreakdown.adultCount !== undefined
                ? { adultCount: hold.priceBreakdown.adultCount }
                : {}),
              ...(hold.priceBreakdown.childCount !== undefined
                ? { childCount: hold.priceBreakdown.childCount }
                : {}),
              ...(hold.priceBreakdown.infantCount !== undefined
                ? { infantCount: hold.priceBreakdown.infantCount }
                : {}),
              ...(hold.priceBreakdown.infantFarePerPassenger !== undefined
                ? {
                    infantFarePerPassenger:
                      hold.priceBreakdown.infantFarePerPassenger,
                  }
                : {}),
              ...(hold.priceBreakdown.infantTotal !== undefined
                ? { infantTotal: hold.priceBreakdown.infantTotal }
                : {}),
              baseTotal: hold.priceBreakdown.baseTotal,
              extraBaggageKg,
              extraBagsCount,
              extraBaggageFee,
              totalPrice,
              currency: hold.priceBreakdown.currency ?? 'EGP',
            },
            ...(dto.acceptPolicies
              ? {
                  policySnapshot: {
                    cabinBagAllowanceKg: hold.policySnapshot.cabinBagAllowanceKg,
                    checkedBagAllowanceKg:
                      hold.policySnapshot.checkedBagAllowanceKg,
                    excessBagFeePerKg: hold.policySnapshot.excessBagFeePerKg,
                    extraBagPrice: hold.policySnapshot.extraBagPrice ?? null,
                    maxExtraBagsPerPassenger:
                      hold.policySnapshot.maxExtraBagsPerPassenger ?? 2,
                    freeCancellationHours:
                      hold.policySnapshot.freeCancellationHours,
                    refundPercentage: hold.policySnapshot.refundPercentage,
                    tiers: hold.policySnapshot.tiers ?? [],
                    acceptedAt: hold.policySnapshot.acceptedAt ?? now,
                  },
                }
              : {}),
            bookingReference: hold.bookingReference ?? this.generateCode('FB'),
            status: FlightBookingStatus.PENDING_PAYMENT,
          },
        },
        { new: true },
      )
      .exec();

    if (!updated) {
      const latest = await this.flightBookingModel.findById(bookingId).exec();
      if (
        !latest ||
        latest.status === FlightBookingStatus.EXPIRED ||
        (latest.holdExpiresAt && latest.holdExpiresAt.getTime() <= Date.now())
      ) {
        throw new BadRequestException(
          'Seat hold has expired; please create a new seat hold',
        );
      }
      if (allowedStatuses.includes(latest.status)) {
        throw new ConflictException(
          'Booking was updated concurrently; please refresh and retry',
        );
      }
      throw new ConflictException(
        `Booking is no longer editable (current status: '${latest.status}')`,
      );
    }

    if (droppedOutboundSeats.length > 0 || droppedReturnSeats.length > 0) {
      const cleanupOps: Array<Promise<unknown>> = [];
      if (droppedOutboundSeats.length > 0) {
        cleanupOps.push(
          this.pullTakenSeatsFromFlight(
            hold.flightId.toString(),
            hold.cabinClass,
            droppedOutboundSeats,
          ),
        );
      }
      if (
        droppedReturnSeats.length > 0 &&
        hold.returnFlightId &&
        hold.returnCabinClass
      ) {
        cleanupOps.push(
          this.pullTakenSeatsFromFlight(
            hold.returnFlightId.toString(),
            hold.returnCabinClass,
            droppedReturnSeats,
          ),
        );
      }
      await Promise.allSettled(cleanupOps);
    }

    if (hold.priceBreakdown.totalPrice !== totalPrice) {
      await this.settlement?.retireIntent(updated._id, totalPrice);
    }
    return updated;
  }

  /**
   * Atomically assigns, swaps, or clears seats on PENDING_PAYMENT or CONFIRMED bookings (FLT-28).
   */
  async selectSeats(
    id: string,
    dto: SelectSeatsDto,
    currentUser?: AuthenticatedUser,
  ): Promise<FlightBookingDocument> {
    this.requireAuthenticatedOrDiagnosticGuest(currentUser);
    if (currentUser && currentUser.role === UserRole.GUEST) {
      throw new ForbiddenException(
        'A registered account is required to select flight seats',
      );
    }
    if (!isValidObjectId(id)) {
      throw new BadRequestException(`Invalid booking ID format: '${id}'`);
    }

    await this.releaseExpiredHolds();

    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) {
      throw new NotFoundException(`Flight booking '${id}' not found`);
    }

    this.assertBookingOwnership(booking, currentUser);

    if (
      booking.status !== FlightBookingStatus.PENDING_PAYMENT &&
      booking.status !== FlightBookingStatus.CONFIRMED
    ) {
      throw new BadRequestException(
        `Seats can only be selected on PENDING_PAYMENT or CONFIRMED bookings (current status: '${booking.status}')`,
      );
    }

    if (
      booking.status === FlightBookingStatus.PENDING_PAYMENT &&
      booking.holdExpiresAt &&
      new Date(booking.holdExpiresAt).getTime() <= Date.now()
    ) {
      await this.releaseExpiredHolds();
      throw new BadRequestException(
        'Seat hold has expired; please create a new seat hold',
      );
    }

    const priorPassengers = Array.isArray(booking.passengers)
      ? booking.passengers
      : [];
    if (priorPassengers.length === 0) {
      throw new BadRequestException(
        'Passenger details must be submitted before selecting seats',
      );
    }

    if (!Array.isArray(dto?.assignments) || dto.assignments.length === 0) {
      throw new BadRequestException('At least one seat assignment is required');
    }

    const seenIndices = new Set<number>();
    for (const item of dto.assignments) {
      if (
        !Number.isInteger(item.passengerIndex) ||
        item.passengerIndex < 0 ||
        item.passengerIndex >= priorPassengers.length
      ) {
        throw new BadRequestException(
          `Invalid passengerIndex '${item.passengerIndex}' for booking with ${priorPassengers.length} passengers`,
        );
      }
      if (seenIndices.has(item.passengerIndex)) {
        throw new BadRequestException(
          `Duplicate passengerIndex '${item.passengerIndex}' in seat assignments`,
        );
      }
      seenIndices.add(item.passengerIndex);
    }

    const outboundFlight = await this.flightModel
      .findById(booking.flightId)
      .lean()
      .exec();
    if (!outboundFlight) {
      throw new NotFoundException('Associated outbound flight not found');
    }
    if (
      outboundFlight.status !== FlightStatus.SCHEDULED ||
      new Date(outboundFlight.departureTimeUtc).getTime() <= Date.now()
    ) {
      throw new BadRequestException(
        'Cannot select seats for a cancelled or already-departed flight',
      );
    }
    const outboundCabin = outboundFlight.cabins.find(
      (c) => c.cabinClass === booking.cabinClass,
    );
    if (!outboundCabin) {
      throw new BadRequestException(
        `Cabin '${booking.cabinClass}' not found on outbound flight`,
      );
    }

    const returnCabinClass = booking.returnFlightId
      ? (booking.returnCabinClass ?? booking.cabinClass)
      : undefined;
    let returnFlight: Flight | null = null;
    let returnCabin: Flight['cabins'][number] | undefined;

    if (booking.returnFlightId && returnCabinClass) {
      returnFlight = await this.flightModel
        .findById(booking.returnFlightId)
        .lean()
        .exec();
      if (!returnFlight) {
        throw new NotFoundException('Associated return flight not found');
      }
      if (
        returnFlight.status !== FlightStatus.SCHEDULED ||
        new Date(returnFlight.departureTimeUtc).getTime() <= Date.now()
      ) {
        throw new BadRequestException(
          'Cannot select seats for a cancelled or already-departed return flight',
        );
      }
      returnCabin = returnFlight.cabins.find(
        (c) => c.cabinClass === returnCabinClass,
      );
      if (!returnCabin) {
        throw new BadRequestException(
          `Cabin '${returnCabinClass}' not found on return flight`,
        );
      }
    }

    const nextPassengers = priorPassengers.map((p) => {
      const raw =
        typeof (p as { toObject?: () => Record<string, unknown> }).toObject ===
        'function'
          ? (p as unknown as { toObject: () => Record<string, unknown> }).toObject()
          : { ...p };
      return { ...raw } as {
        firstName: string;
        lastName: string;
        passportNumber: string;
        dateOfBirth: string;
        nationality?: string;
        passengerType?: PassengerType;
        extraBagsCount?: number;
        extraBaggageKg?: number;
        seatNumber?: string;
        returnSeatNumber?: string;
      };
    });

    for (const assignment of dto.assignments) {
      const target = nextPassengers[assignment.passengerIndex];
      const paxType = target.passengerType ?? PassengerType.ADULT;

      if (paxType === PassengerType.INFANT) {
        if (
          (assignment.seatNumber !== undefined && assignment.seatNumber !== null) ||
          (assignment.returnSeatNumber !== undefined &&
            assignment.returnSeatNumber !== null)
        ) {
          throw new BadRequestException(
            'Lap infants do not occupy a separate seat',
          );
        }
      }

      if (assignment.seatNumber !== undefined) {
        if (assignment.seatNumber === null) {
          delete target.seatNumber;
        } else {
          const normalized = assignment.seatNumber.trim().toUpperCase();
          if (
            !isValidSeatForCabin(
              booking.cabinClass,
              outboundCabin.seatCount,
              normalized,
            )
          ) {
            throw new BadRequestException(
              `Seat '${assignment.seatNumber}' is not valid for ${booking.cabinClass}`,
            );
          }
          target.seatNumber = normalized;
        }
      }

      if (assignment.returnSeatNumber !== undefined) {
        if (assignment.returnSeatNumber === null) {
          delete target.returnSeatNumber;
        } else {
          if (!booking.returnFlightId || !returnCabin || !returnCabinClass) {
            throw new BadRequestException(
              'Return seat selection is only available for round-trip bookings',
            );
          }
          const normalized = assignment.returnSeatNumber.trim().toUpperCase();
          if (
            !isValidSeatForCabin(
              returnCabinClass,
              returnCabin.seatCount,
              normalized,
            )
          ) {
            throw new BadRequestException(
              `Return seat '${assignment.returnSeatNumber}' is not valid for ${returnCabinClass}`,
            );
          }
          target.returnSeatNumber = normalized;
        }
      }
    }

    const nextOutboundSeats = nextPassengers
      .map((p) => p.seatNumber)
      .filter((s): s is string => typeof s === 'string' && s.length > 0);
    if (new Set(nextOutboundSeats).size !== nextOutboundSeats.length) {
      throw new BadRequestException(
        'Duplicate outbound seat assignments are not allowed in the same booking',
      );
    }

    const nextReturnSeats = nextPassengers
      .map((p) => p.returnSeatNumber)
      .filter((s): s is string => typeof s === 'string' && s.length > 0);
    if (new Set(nextReturnSeats).size !== nextReturnSeats.length) {
      throw new BadRequestException(
        'Duplicate return seat assignments are not allowed in the same booking',
      );
    }

    const priorOutboundSeats = priorPassengers
      .map((p) => p.seatNumber)
      .filter((s): s is string => typeof s === 'string' && s.length > 0);
    const priorReturnSeats = priorPassengers
      .map((p) => p.returnSeatNumber)
      .filter((s): s is string => typeof s === 'string' && s.length > 0);

    const priorOutSet = new Set(priorOutboundSeats);
    const nextOutSet = new Set(nextOutboundSeats);
    const toClaimOut = nextOutboundSeats.filter((s) => !priorOutSet.has(s));
    const toReleaseOut = priorOutboundSeats.filter((s) => !nextOutSet.has(s));

    const priorRetSet = new Set(priorReturnSeats);
    const nextRetSet = new Set(nextReturnSeats);
    const toClaimRet = nextReturnSeats.filter((s) => !priorRetSet.has(s));
    const toReleaseRet = priorReturnSeats.filter((s) => !nextRetSet.has(s));

    // Step A: Atomically claim newly requested seats on outbound & return flights
    if (toClaimOut.length > 0) {
      const claimedOut = await this.flightModel
        .findOneAndUpdate(
          {
            _id: new Types.ObjectId(booking.flightId.toString()),
            status: FlightStatus.SCHEDULED,
            departureTimeUtc: { $gt: new Date() },
            cabins: {
              $elemMatch: {
                cabinClass: booking.cabinClass,
                takenSeats: { $nin: toClaimOut },
              },
            },
          },
          {
            $addToSet: {
              'cabins.$[c].takenSeats': { $each: toClaimOut },
            },
          },
          {
            arrayFilters: [{ 'c.cabinClass': booking.cabinClass }],
            new: true,
          },
        )
        .exec();

      if (!claimedOut) {
        throw new ConflictException(
          'One or more selected outbound seats are already taken; please choose different seats',
        );
      }
    }

    if (toClaimRet.length > 0 && booking.returnFlightId && returnCabinClass) {
      const claimedRet = await this.flightModel
        .findOneAndUpdate(
          {
            _id: new Types.ObjectId(booking.returnFlightId.toString()),
            status: FlightStatus.SCHEDULED,
            departureTimeUtc: { $gt: new Date() },
            cabins: {
              $elemMatch: {
                cabinClass: returnCabinClass,
                takenSeats: { $nin: toClaimRet },
              },
            },
          },
          {
            $addToSet: {
              'cabins.$[c].takenSeats': { $each: toClaimRet },
            },
          },
          {
            arrayFilters: [{ 'c.cabinClass': returnCabinClass }],
            new: true,
          },
        )
        .exec();

      if (!claimedRet) {
        if (toClaimOut.length > 0) {
          await this.pullTakenSeatsFromFlight(
            booking.flightId.toString(),
            booking.cabinClass,
            toClaimOut,
          ).catch((err: unknown) => {
            this.logger.error(
              `Failed to rollback outbound seats ${toClaimOut.join(', ')} after return seat conflict`,
              err instanceof Error ? err.stack : String(err),
            );
          });
        }
        throw new ConflictException(
          'One or more selected return seats are already taken; please choose different seats',
        );
      }
    }

    // Step B: Atomic CAS update on FlightBooking matching prior seats, status, version, and hold validity
    const now = new Date();
    const casFilter: Record<string, unknown> = {
      _id: booking._id,
      status: booking.status,
      passengers: { $size: priorPassengers.length },
    };
    if (typeof (booking as { __v?: number }).__v === 'number') {
      casFilter.__v = (booking as { __v: number }).__v;
    }
    priorPassengers.forEach((p, idx) => {
      casFilter[`passengers.${idx}.seatNumber`] = p.seatNumber ?? null;
      casFilter[`passengers.${idx}.returnSeatNumber`] = p.returnSeatNumber ?? null;
    });
    if (booking.status === FlightBookingStatus.PENDING_PAYMENT) {
      casFilter.$or = [
        { holdExpiresAt: { $exists: false } },
        { holdExpiresAt: null },
        { holdExpiresAt: { $gt: now } },
      ];
    }

    const updatedBooking = await this.flightBookingModel
      .findOneAndUpdate(
        casFilter,
        {
          $set: { passengers: nextPassengers },
          $inc: { __v: 1 },
        },
        { new: true },
      )
      .exec();

    if (!updatedBooking) {
      const rollbacks: Array<Promise<unknown>> = [];
      if (toClaimOut.length > 0) {
        rollbacks.push(
          this.pullTakenSeatsFromFlight(
            booking.flightId.toString(),
            booking.cabinClass,
            toClaimOut,
          ),
        );
      }
      if (toClaimRet.length > 0 && booking.returnFlightId && returnCabinClass) {
        rollbacks.push(
          this.pullTakenSeatsFromFlight(
            booking.returnFlightId.toString(),
            returnCabinClass,
            toClaimRet,
          ),
        );
      }
      if (rollbacks.length > 0) {
        await Promise.allSettled(rollbacks);
      }
      throw new ConflictException(
        'Seat assignment conflicted with another update; please retry.',
      );
    }

    // Step C: Release any replaced or cleared seats from Flight takenSeats
    const releases: Array<Promise<unknown>> = [];
    if (toReleaseOut.length > 0) {
      releases.push(
        this.pullTakenSeatsFromFlight(
          booking.flightId.toString(),
          booking.cabinClass,
          toReleaseOut,
        ),
      );
    }
    if (toReleaseRet.length > 0 && booking.returnFlightId && returnCabinClass) {
      releases.push(
        this.pullTakenSeatsFromFlight(
          booking.returnFlightId.toString(),
          returnCabinClass,
          toReleaseRet,
        ),
      );
    }
    if (releases.length > 0) {
      await Promise.allSettled(releases);
    }

    return updatedBooking;
  }

  /**
   * Transitions a held/pending booking to CONFIRMED after backend payment verification (PAY-01).
   */
  async confirmBookingAfterPayment(
    bookingId: string,
    expectedPayment?: { amount: number; currency?: string },
  ): Promise<FlightBookingDocument> {
    if (!isValidObjectId(bookingId)) {
      throw new BadRequestException(`Invalid booking ID format: '${bookingId}'`);
    }

    await this.releaseExpiredHolds();

    const booking = await this.flightBookingModel.findById(bookingId).exec();
    if (!booking) {
      throw new NotFoundException(`Flight booking '${bookingId}' not found`);
    }

    if (!expectedPayment && this.settlement) {
      expectedPayment = await this.settlement.processingPayment(booking._id);
    }
    if (expectedPayment) {
      const bookingAmount = booking.priceBreakdown?.totalPrice ?? 0;
      const bookingCurrency = (
        booking.priceBreakdown?.currency ?? 'EGP'
      ).toUpperCase();
      const paidCurrency = (expectedPayment.currency ?? 'EGP').toUpperCase();
      if (
        Math.round(bookingAmount * 100) !== Math.round(expectedPayment.amount * 100) ||
        bookingCurrency !== paidCurrency
      ) {
        throw new ConflictException(
          `Payment mismatch: expected ${bookingAmount} ${bookingCurrency} but received ${expectedPayment.amount} ${paidCurrency}`,
        );
      }
    }

    if (booking.status === FlightBookingStatus.CONFIRMED) {
      return booking;
    }

    if (booking.status !== FlightBookingStatus.PENDING_PAYMENT) {
      throw new BadRequestException(
        `Cannot confirm booking in '${booking.status}' status`,
      );
    }

    if (booking.holdExpiresAt && booking.holdExpiresAt.getTime() <= Date.now()) {
      await this.releaseExpiredHolds();
      throw new BadRequestException(
        'Seat hold has expired; please create a new seat hold',
      );
    }

    const expectedTravelers =
      (booking.adultCount ?? booking.passengerCount) +
      (booking.childCount ?? 0) +
      (booking.infantCount ?? 0);
    if (booking.passengers.length !== expectedTravelers) {
      throw new BadRequestException(
        'Passenger details must be submitted before confirming the booking',
      );
    }

    const now = new Date();
    const priorStatus = booking.status;
    const priorHoldExpiresAt = booking.holdExpiresAt;
    const hadETicketCode = Boolean(booking.eTicketCode);

    // Atomically claim transition to CONFIRMED before moving seats so concurrent calls cannot double-commit
    const claimed = await this.flightBookingModel
      .findOneAndUpdate(
        {
          _id: booking._id,
          ...(expectedPayment && {
            'priceBreakdown.totalPrice': expectedPayment.amount,
            'priceBreakdown.currency': (expectedPayment.currency ?? 'EGP').toUpperCase(),
          }),
          status: FlightBookingStatus.PENDING_PAYMENT,
          $or: [
            { holdExpiresAt: { $exists: false } },
            { holdExpiresAt: null },
            { holdExpiresAt: { $gt: now } },
          ],
        },
        {
          $set: {
            status: FlightBookingStatus.CONFIRMED,
            bookingReference:
              booking.bookingReference ?? this.generateCode('FB'),
            eTicketCode: booking.eTicketCode ?? this.generateCode('ETK'),
          },
          $unset: { holdExpiresAt: 1 },
        },
        { new: true },
      )
      .exec();

    if (!claimed) {
      const latest = await this.flightBookingModel.findById(bookingId).exec();
      if (latest?.status === FlightBookingStatus.CONFIRMED) {
        return latest;
      }
      if (latest?.status === FlightBookingStatus.EXPIRED) {
        throw new BadRequestException(
          'Seat hold has expired; please create a new seat hold',
        );
      }
      throw new ConflictException(
        'Booking state changed concurrently; please refresh and try again',
      );
    }

    try {
      await this.commitHeldSeatsAtomically(
        claimed.flightId.toString(),
        claimed.cabinClass,
        claimed.passengerCount,
      );

      if (claimed.returnFlightId && claimed.returnCabinClass) {
        try {
          await this.commitHeldSeatsAtomically(
            claimed.returnFlightId.toString(),
            claimed.returnCabinClass,
            claimed.passengerCount,
          );
        } catch (error) {
          await this.revertCommittedSeatsAtomically(
            claimed.flightId.toString(),
            claimed.cabinClass,
            claimed.passengerCount,
          );
          throw error;
        }
      }
    } catch (error) {
      await this.flightBookingModel
        .findOneAndUpdate(
          {
            _id: claimed._id,
            status: FlightBookingStatus.CONFIRMED,
          },
          {
            $set: {
              status: priorStatus,
              ...(priorHoldExpiresAt ? { holdExpiresAt: priorHoldExpiresAt } : {}),
            },
            ...(!hadETicketCode ? { $unset: { eTicketCode: 1 } } : {}),
          },
        )
        .exec();
      throw error;
    }

    if (this.notificationsService) {
      await this.notificationsService.createNotification({
        userId: claimed.userId,
        type: NotificationType.BOOKING_CONFIRMED,
        title: `Flight booking confirmed (${claimed.bookingReference})`,
        message: `Your reservation is confirmed and e-ticket ${claimed.eTicketCode} is ready.`,
        entityType: 'flight_booking',
        entityId: claimed._id.toString(),
        linkUrl: `/bookings/flights/${claimed._id.toString()}`,
      }).catch(error => this.logger.error('Could not send the flight confirmation', error));
    }

    return claimed;
  }

  /**
   * Lists the authenticated user's own flight bookings (FLT-25).
   */
  async findMyBookings(
    currentUser: AuthenticatedUser,
    status?: string,
  ): Promise<FlightBookingDocument[]> {
    await this.releaseExpiredHolds();

    const filter: Record<string, unknown> = {
      userId: new Types.ObjectId(currentUser.id),
    };
    if (status && status.trim()) {
      const normalizedStatus = status.trim().toUpperCase();
      if (
        !Object.values(FlightBookingStatus).includes(
          normalizedStatus as FlightBookingStatus,
        )
      ) {
        throw new BadRequestException(
          `Invalid booking status filter '${status}'`,
        );
      }
      filter.status = normalizedStatus;
    }

    return this.flightBookingModel
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .populate({
        path: 'flightId',
        select:
          'airlineId flightNumber departureAirportIata arrivalAirportIata departureDateLocal departureTimeLocal arrivalTimeLocal departureTimeUtc arrivalTimeUtc status',
        populate: { path: 'airlineId', select: 'name iataCode logoUrl' },
      })
      .populate({
        path: 'returnFlightId',
        select:
          'airlineId flightNumber departureAirportIata arrivalAirportIata departureDateLocal departureTimeLocal arrivalTimeLocal departureTimeUtc arrivalTimeUtc status',
        populate: { path: 'airlineId', select: 'name iataCode logoUrl' },
      })
      .exec();
  }

  /**
   * Fetches one flight booking by ID with strict ownership / admin check (FLT-25).
   */
  async findOneById(
    id: string,
    currentUser?: AuthenticatedUser,
  ): Promise<FlightBookingDocument> {
    this.requireAuthenticatedOrDiagnosticGuest(currentUser);
    if (!isValidObjectId(id)) {
      throw new BadRequestException(`Invalid booking ID format: '${id}'`);
    }

    await this.releaseExpiredHolds();

    const booking = await this.flightBookingModel
      .findById(id)
      .populate({
        path: 'flightId',
        select:
          'airlineId flightNumber departureAirportIata arrivalAirportIata departureAirportId arrivalAirportId departureDateLocal departureTimeLocal arrivalTimeLocal departureTimeUtc arrivalTimeUtc status',
        populate: [
          { path: 'airlineId', select: 'name iataCode logoUrl' },
          { path: 'departureAirportId', select: 'name city country' },
          { path: 'arrivalAirportId', select: 'name city country' },
        ],
      })
      .populate({
        path: 'returnFlightId',
        select:
          'airlineId flightNumber departureAirportIata arrivalAirportIata departureAirportId arrivalAirportId departureDateLocal departureTimeLocal arrivalTimeLocal departureTimeUtc arrivalTimeUtc status',
        populate: [
          { path: 'airlineId', select: 'name iataCode logoUrl' },
          { path: 'departureAirportId', select: 'name city country' },
          { path: 'arrivalAirportId', select: 'name city country' },
        ],
      })
      .exec();

    if (!booking) {
      throw new NotFoundException(`Flight booking '${id}' not found`);
    }

    this.assertBookingOwnership(booking, currentUser);
    return booking;
  }

  /**
   * Generates a structured e-ticket payload for a confirmed booking (FLT-23).
   */
  async getETicket(id: string, currentUser?: AuthenticatedUser) {
    const booking = await this.findOneById(id, currentUser);

    if (booking.status !== FlightBookingStatus.CONFIRMED) {
      throw new BadRequestException(
        `E-ticket is only available for CONFIRMED bookings (current status: '${booking.status}')`,
      );
    }

    return {
      eTicketCode: booking.eTicketCode,
      bookingReference: booking.bookingReference,
      status: booking.status,
      issuedAt: booking.updatedAt,
      cabinClass: booking.cabinClass,
      returnCabinClass: booking.returnCabinClass ?? null,
      passengerCount: booking.passengerCount,
      passengers: booking.passengers,
      outboundFlight: booking.flightId,
      returnFlight: booking.returnFlightId ?? null,
      baggageAllowance: {
        cabinBagAllowanceKg: booking.policySnapshot.cabinBagAllowanceKg,
        checkedBagAllowanceKg: booking.policySnapshot.checkedBagAllowanceKg,
        extraBaggageKg: booking.extraBaggageKg,
        extraBagsCount: booking.extraBagsCount ?? 0,
      },
      priceBreakdown: booking.priceBreakdown,
    };
  }

  /**
   * Cancels a booking, releases seats atomically, and calculates refund from policy snapshot (FLT-26).
   */
  async cancelBooking(
    id: string,
    dto: CancelFlightBookingDto,
    currentUser?: AuthenticatedUser,
    expectedStatus?: FlightBookingStatus,
  ) {
    this.requireAuthenticatedOrDiagnosticGuest(currentUser);
    if (currentUser && currentUser.role === UserRole.GUEST) {
      throw new ForbiddenException(
        'A registered account is required to cancel flight bookings',
      );
    }
    if (!isValidObjectId(id)) {
      throw new BadRequestException(`Invalid booking ID format: '${id}'`);
    }

    await this.releaseExpiredHolds();

    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) {
      throw new NotFoundException(`Flight booking '${id}' not found`);
    }

    this.assertBookingOwnership(booking, currentUser);

    if (expectedStatus && booking.status !== expectedStatus) {
      throw new ConflictException('Booking status changed. Please refresh and try again.');
    }
    if (booking.status === FlightBookingStatus.COMPLETED) {
      throw new BadRequestException('Cannot cancel a completed flight booking');
    }

    if (booking.status === FlightBookingStatus.CANCELLED) {
      throw new BadRequestException('Flight booking is already cancelled');
    }

    if (booking.status === FlightBookingStatus.EXPIRED) {
      throw new BadRequestException(
        'Cannot cancel an expired seat hold',
      );
    }

    if (booking.status !== FlightBookingStatus.CONFIRMED) {
      throw new BadRequestException(
        'Pending bookings cannot be cancelled; release the seat hold or wait for it to expire',
      );
    }

    let refundAmount = 0;
    let appliedPercentage = booking.policySnapshot.refundPercentage;
    const seatField: 'heldSeats' | 'bookedSeats' = 'bookedSeats';

    const flight = await this.flightModel
      .findById(booking.flightId)
      .select('departureTimeUtc flightNumber status')
      .lean()
      .exec();

    if (!flight) {
      throw new NotFoundException('Associated outbound flight not found');
    }

    let returnFlight: { status?: FlightStatus } | null = null;
    if (booking.returnFlightId) {
      returnFlight = await this.flightModel
        .findById(booking.returnFlightId)
        .select('status')
        .lean()
        .exec();
    }

    const cancelledByAirline =
      flight.status === FlightStatus.CANCELLED ||
      returnFlight?.status === FlightStatus.CANCELLED;

    const nowMs = Date.now();
    const departureMs = new Date(flight.departureTimeUtc).getTime();
    if (!cancelledByAirline && departureMs <= nowMs) {
      throw new BadRequestException(
        'Cannot cancel a flight booking after departure',
      );
    }

    if (cancelledByAirline) {
      appliedPercentage = 100;
      refundAmount = booking.priceBreakdown.totalPrice;
    } else {
      const hoursRemaining = (departureMs - nowMs) / (1000 * 60 * 60);
      appliedPercentage = this.resolveRefundPercentage(
        booking.policySnapshot,
        hoursRemaining,
      );
      refundAmount =
        Math.round(
          booking.priceBreakdown.totalPrice * (appliedPercentage / 100) * 100,
        ) / 100;
    }

    const priorPendingChange = booking.pendingChange;

    // Atomically transition status before decrementing flight seats to prevent double release
    const cancelled = await this.flightBookingModel
      .findOneAndUpdate(
        {
          _id: booking._id,
          status: booking.status,
          ...(priorPendingChange
            ? { 'pendingChange.targetFlightId': priorPendingChange.targetFlightId }
            : {
                $or: [
                  { pendingChange: { $exists: false } },
                  { pendingChange: null },
                ],
              }),
        },
        {
          $set: {
            status: FlightBookingStatus.CANCELLED,
            cancelledAt: new Date(),
            refundAmount,
            // Write the recovery marker in the same operation as cancellation.
            ...(refundAmount > 0 && { refundCheckAt: new Date(Date.now() + 300_000) }),
            ...(dto.reason ? { cancellationReason: dto.reason } : {}),
          },
          ...(priorPendingChange ? { $unset: { pendingChange: 1 } } : {}),
        },
        { new: true },
      )
      .exec();

    if (!cancelled) {
      throw new ConflictException(
        'Booking state changed concurrently; please refresh and try again',
      );
    }

    const outboundTakenSeats = (cancelled.passengers ?? [])
      .map((p) => p.seatNumber)
      .filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
    const returnTakenSeats = (cancelled.passengers ?? [])
      .map((p) => p.returnSeatNumber)
      .filter((s): s is string => typeof s === 'string' && s.trim().length > 0);

    const legsToRelease: Array<{
      flightId: string;
      cabinClass: CabinClass;
      count: number;
      field: 'heldSeats' | 'bookedSeats';
      seatNumbers?: string[];
    }> = [
      {
        flightId: cancelled.flightId.toString(),
        cabinClass: cancelled.cabinClass,
        count: cancelled.passengerCount,
        field: seatField,
        seatNumbers: outboundTakenSeats,
      },
    ];

    if (cancelled.returnFlightId && cancelled.returnCabinClass) {
      legsToRelease.push({
        flightId: cancelled.returnFlightId.toString(),
        cabinClass: cancelled.returnCabinClass,
        count: cancelled.passengerCount,
        field: seatField,
        seatNumbers: returnTakenSeats,
      });
    }

    if (priorPendingChange) {
      if (
        priorPendingChange.targetFlightId.toString() !==
        cancelled.flightId.toString()
      ) {
        legsToRelease.push({
          flightId: priorPendingChange.targetFlightId.toString(),
          cabinClass: cancelled.cabinClass,
          count: cancelled.passengerCount,
          field: 'heldSeats',
        });
      }
      if (
        priorPendingChange.targetReturnFlightId &&
        cancelled.returnFlightId &&
        cancelled.returnCabinClass &&
        priorPendingChange.targetReturnFlightId.toString() !==
          cancelled.returnFlightId.toString()
      ) {
        legsToRelease.push({
          flightId: priorPendingChange.targetReturnFlightId.toString(),
          cabinClass: cancelled.returnCabinClass,
          count: cancelled.passengerCount,
          field: 'heldSeats',
        });
      }
    }

    await this.releaseBookingSeatsResilient(
      legsToRelease,
      `cancelBooking:${cancelled._id.toString()}`,
    );

    if (priorPendingChange) {
      await this.settlement?.retireIntent(
        cancelled._id,
        undefined,
        'flight_change',
      );
    }

    return {
      booking: cancelled,
      refundAmount,
      policyApplied: {
        freeCancellationHours: booking.policySnapshot.freeCancellationHours,
        refundPercentage: booking.policySnapshot.tiers?.length
          ? appliedPercentage
          : booking.policySnapshot.refundPercentage,
        ...(booking.policySnapshot.tiers?.length
          ? { tiers: booking.policySnapshot.tiers }
          : {}),
      },
    };
  }

  /**
   * Lists eligible same-airline, same-route, same-cabin flights for changing a CONFIRMED booking (FLT-27).
   */
  async getChangeOptions(
    id: string,
    query: { date?: string; returnDate?: string },
    currentUser?: AuthenticatedUser,
  ) {
    this.requireAuthenticatedOrDiagnosticGuest(currentUser);
    if (currentUser && currentUser.role === UserRole.GUEST) {
      throw new ForbiddenException(
        'A registered account is required to change flight bookings',
      );
    }
    if (!isValidObjectId(id)) {
      throw new BadRequestException(`Invalid booking ID format: '${id}'`);
    }

    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    const date = query.date?.trim() || undefined;
    const returnDate = query.returnDate?.trim() || undefined;
    if (date && (!datePattern.test(date) || !isValidCalendarDate(date))) {
      throw new BadRequestException(
        'date must be a valid calendar date in YYYY-MM-DD format',
      );
    }
    if (
      returnDate &&
      (!datePattern.test(returnDate) || !isValidCalendarDate(returnDate))
    ) {
      throw new BadRequestException(
        'returnDate must be a valid calendar date in YYYY-MM-DD format',
      );
    }

    await this.releaseExpiredHolds();

    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) {
      throw new NotFoundException(`Flight booking '${id}' not found`);
    }
    this.assertBookingOwnership(booking, currentUser);

    if (booking.status !== FlightBookingStatus.CONFIRMED) {
      throw new BadRequestException(
        `Only CONFIRMED flight bookings can be changed (current status: '${booking.status}')`,
      );
    }
    if (returnDate && !booking.returnFlightId) {
      throw new BadRequestException(
        'returnDate is only supported for round-trip bookings',
      );
    }

    const currentOutbound = await this.flightModel
      .findById(booking.flightId)
      .lean()
      .exec();
    if (!currentOutbound) {
      throw new NotFoundException('Associated outbound flight not found');
    }
    if (new Date(currentOutbound.departureTimeUtc).getTime() <= Date.now()) {
      throw new BadRequestException(
        'Cannot change a flight booking after the outbound flight has departed',
      );
    }

    const returnCabinClass = booking.returnFlightId
      ? (booking.returnCabinClass ?? booking.cabinClass)
      : undefined;
    let currentReturn: Flight | null = null;
    if (booking.returnFlightId) {
      currentReturn = await this.flightModel
        .findById(booking.returnFlightId)
        .lean()
        .exec();
      if (!currentReturn) {
        throw new NotFoundException('Associated return flight not found');
      }
    }

    const counts = resolvePassengerCounts({
      passengerCount: booking.passengerCount,
      adults: booking.adultCount,
      children: booking.childCount,
      infants: booking.infantCount,
    });
    const currentOutboundCabin = currentOutbound.cabins.find(
      (c) => c.cabinClass === booking.cabinClass,
    );
    const currentReturnCabin = currentReturn
      ? currentReturn.cabins.find((c) => c.cabinClass === returnCabinClass)
      : null;

    const { lockedOutboundPrice, lockedReturnPrice } =
      this.resolveLockedLegFares(
        booking,
        currentOutboundCabin?.price ?? 0,
        currentReturnCabin?.price ?? 0,
      );
    const currentOutboundPrice = lockedOutboundPrice;
    const currentReturnPrice = lockedReturnPrice;
    const extraBaggageFee = booking.priceBreakdown.extraBaggageFee ?? 0;
    const oldTotalPrice = Math.round((booking.priceBreakdown.totalPrice ?? 0) * 100) / 100;
    const currency = (booking.priceBreakdown.currency ?? 'EGP').toUpperCase();

    const now = new Date();
    const outboundCandidates = await this.flightModel
      .find({
        airlineId: currentOutbound.airlineId,
        departureAirportIata: currentOutbound.departureAirportIata,
        arrivalAirportIata: currentOutbound.arrivalAirportIata,
        status: FlightStatus.SCHEDULED,
        departureTimeUtc: { $gt: now },
        ...(date ? { departureDateLocal: date } : {}),
        ...(!booking.returnFlightId ? { _id: { $ne: booking.flightId } } : {}),
      })
      .sort({ departureTimeUtc: 1 })
      .lean()
      .exec();

    const mapOption = (
      flight: Flight & { _id: Types.ObjectId },
      cabinClass: CabinClass,
      isCurrent: boolean,
      otherLegPrice: number,
      lockedCurrentLegPrice: number,
    ) => {
      const cabin = flight.cabins.find((c) => c.cabinClass === cabinClass);
      if (!cabin) return null;
      const availableSeats = Math.max(
        0,
        cabin.seatCount - (cabin.bookedSeats || 0) - (cabin.heldSeats || 0),
      );
      if (!isCurrent && availableSeats < counts.seatedCount) {
        return null;
      }
      const effectiveCabinPrice = isCurrent ? lockedCurrentLegPrice : cabin.price;
      const fare = calculateFlightFareBreakdown(
        effectiveCabinPrice + otherLegPrice,
        counts,
      );
      const newTotalPrice = Math.round((fare.baseTotal + extraBaggageFee) * 100) / 100;
      const fareDifference = Math.round((newTotalPrice - oldTotalPrice) * 100) / 100;

      const durationMinutes = Math.max(
        0,
        Math.round(
          (new Date(flight.arrivalTimeUtc).getTime() -
            new Date(flight.departureTimeUtc).getTime()) /
            60_000,
        ),
      );

      return {
        flightId: flight._id.toString(),
        flightNumber: flight.flightNumber,
        departureAirportIata: flight.departureAirportIata,
        arrivalAirportIata: flight.arrivalAirportIata,
        departureDateLocal: flight.departureDateLocal,
        departureTimeLocal: flight.departureTimeLocal,
        arrivalTimeLocal: flight.arrivalTimeLocal,
        departureTimeUtc: flight.departureTimeUtc,
        arrivalTimeUtc: flight.arrivalTimeUtc,
        durationMinutes,
        cabinClass,
        cabinPrice: effectiveCabinPrice,
        availableSeats,
        newTotalPrice,
        fareDifference,
        currency,
        isCurrent,
      };
    };

    const outboundOptions = outboundCandidates
      .map((f) =>
        mapOption(
          f as Flight & { _id: Types.ObjectId },
          booking.cabinClass,
          String(f._id) === booking.flightId.toString(),
          currentReturnPrice,
          currentOutboundPrice,
        ),
      )
      .filter((item): item is NonNullable<typeof item> => item !== null);

    let returnOptions: Array<NonNullable<ReturnType<typeof mapOption>>> = [];
    if (booking.returnFlightId && currentReturn && returnCabinClass) {
      const effectiveReturnDate = returnDate ?? currentReturn.departureDateLocal;
      const returnCandidates = await this.flightModel
        .find({
          airlineId: currentReturn.airlineId,
          departureAirportIata: currentReturn.departureAirportIata,
          arrivalAirportIata: currentReturn.arrivalAirportIata,
          status: FlightStatus.SCHEDULED,
          departureTimeUtc: { $gt: now },
          ...(effectiveReturnDate ? { departureDateLocal: effectiveReturnDate } : {}),
        })
        .sort({ departureTimeUtc: 1 })
        .lean()
        .exec();

      returnOptions = returnCandidates
        .map((f) =>
          mapOption(
            f as Flight & { _id: Types.ObjectId },
            returnCabinClass,
            String(f._id) === booking.returnFlightId!.toString(),
            currentOutboundPrice,
            currentReturnPrice,
          ),
        )
        .filter((item): item is NonNullable<typeof item> => item !== null);
    }

    return {
      bookingId: booking._id.toString(),
      isRoundTrip: Boolean(booking.returnFlightId),
      cabinClass: booking.cabinClass,
      returnCabinClass: returnCabinClass ?? null,
      currentFlightId: booking.flightId.toString(),
      currentReturnFlightId: booking.returnFlightId?.toString() ?? null,
      currentOutboundPrice,
      currentReturnPrice,
      currentTotalPrice: oldTotalPrice,
      extraBaggageFee,
      currency,
      passengerCount: booking.passengerCount,
      adultCount: counts.adults,
      childCount: counts.children,
      infantCount: counts.infants,
      pendingChange: booking.pendingChange ?? null,
      outboundOptions,
      returnOptions,
    };
  }

  /**
   * Changes a CONFIRMED flight booking to another eligible same-airline, same-route, same-cabin flight (FLT-27).
   * Path A (fareDifference <= 0): commits immediately, clears old seat assignments, issues multi-payment refund if < 0.
   * Path B (fareDifference > 0): holds seats on target flight(s), preserves original booking, creates flight_change PaymentIntent.
   */
  async changeFlight(
    id: string,
    dto: ChangeFlightDto,
    currentUser?: AuthenticatedUser,
  ) {
    this.requireAuthenticatedOrDiagnosticGuest(currentUser);
    if (currentUser && currentUser.role === UserRole.GUEST) {
      throw new ForbiddenException(
        'A registered account is required to change flight bookings',
      );
    }
    if (!isValidObjectId(id)) {
      throw new BadRequestException(`Invalid booking ID format: '${id}'`);
    }
    if (!isValidObjectId(dto.newFlightId)) {
      throw new BadRequestException(`Invalid newFlightId format: '${dto.newFlightId}'`);
    }
    if (dto.newReturnFlightId && !isValidObjectId(dto.newReturnFlightId)) {
      throw new BadRequestException(
        `Invalid newReturnFlightId format: '${dto.newReturnFlightId}'`,
      );
    }

    await this.releaseExpiredHolds();

    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) {
      throw new NotFoundException(`Flight booking '${id}' not found`);
    }
    this.assertBookingOwnership(booking, currentUser);

    if (booking.status !== FlightBookingStatus.CONFIRMED) {
      throw new BadRequestException(
        `Only CONFIRMED flight bookings can be changed (current status: '${booking.status}')`,
      );
    }

    if (
      booking.pendingChange &&
      new Date(booking.pendingChange.holdExpiresAt).getTime() > Date.now()
    ) {
      throw new ConflictException(
        'A flight change payment is already pending for this booking. Complete or cancel it first.',
      );
    }

    if (dto.newReturnFlightId && !booking.returnFlightId) {
      throw new BadRequestException(
        'Cannot specify a return flight for a one-way booking',
      );
    }

    const currentOutboundId = booking.flightId.toString();
    const currentReturnId = booking.returnFlightId?.toString();
    const effectiveTargetOutboundId = dto.newFlightId;
    const effectiveTargetReturnId = currentReturnId
      ? (dto.newReturnFlightId ?? currentReturnId)
      : undefined;

    const outboundChanged = effectiveTargetOutboundId !== currentOutboundId;
    const returnChanged = Boolean(
      currentReturnId &&
        effectiveTargetReturnId &&
        effectiveTargetReturnId !== currentReturnId,
    );

    if (!outboundChanged && !returnChanged) {
      throw new BadRequestException(
        'New flight selection must differ from your current booked flight(s)',
      );
    }

    if (
      effectiveTargetReturnId &&
      effectiveTargetReturnId === effectiveTargetOutboundId
    ) {
      throw new BadRequestException(
        'Outbound and return flights must be different',
      );
    }

    const currentOutbound = await this.flightModel
      .findById(booking.flightId)
      .lean()
      .exec();
    if (!currentOutbound) {
      throw new NotFoundException('Associated outbound flight not found');
    }
    if (new Date(currentOutbound.departureTimeUtc).getTime() <= Date.now()) {
      throw new BadRequestException(
        'Cannot change a flight booking after the outbound flight has departed',
      );
    }

    const targetOutbound = outboundChanged
      ? await this.flightModel.findById(effectiveTargetOutboundId).lean().exec()
      : currentOutbound;
    if (!targetOutbound) {
      throw new NotFoundException(
        `Target outbound flight '${effectiveTargetOutboundId}' not found`,
      );
    }
    if (outboundChanged) {
      if (
        targetOutbound.status !== FlightStatus.SCHEDULED ||
        new Date(targetOutbound.departureTimeUtc).getTime() <= Date.now()
      ) {
        throw new BadRequestException(
          'Target outbound flight must be Scheduled with a future departure time',
        );
      }
      if (
        targetOutbound.airlineId.toString() !==
        currentOutbound.airlineId.toString()
      ) {
        throw new BadRequestException(
          'New flight must be operated by the same airline',
        );
      }
      if (
        targetOutbound.departureAirportIata !==
          currentOutbound.departureAirportIata ||
        targetOutbound.arrivalAirportIata !== currentOutbound.arrivalAirportIata
      ) {
        throw new BadRequestException(
          'New flight must match the original departure and arrival route',
        );
      }
    }

    const targetOutboundCabin = targetOutbound.cabins.find(
      (c) => c.cabinClass === booking.cabinClass,
    );
    if (!targetOutboundCabin) {
      throw new BadRequestException(
        `Cabin class '${booking.cabinClass}' is not offered on target outbound flight`,
      );
    }

    const returnCabinClass = booking.returnFlightId
      ? (booking.returnCabinClass ?? booking.cabinClass)
      : undefined;
    let currentReturn: Flight | null = null;
    let targetReturn: Flight | null = null;
    let targetReturnCabin: Flight['cabins'][number] | undefined;

    if (booking.returnFlightId && effectiveTargetReturnId && returnCabinClass) {
      currentReturn = await this.flightModel
        .findById(booking.returnFlightId)
        .lean()
        .exec();
      if (!currentReturn) {
        throw new NotFoundException('Associated return flight not found');
      }

      targetReturn = returnChanged
        ? await this.flightModel.findById(effectiveTargetReturnId).lean().exec()
        : currentReturn;
      if (!targetReturn) {
        throw new NotFoundException(
          `Target return flight '${effectiveTargetReturnId}' not found`,
        );
      }

      if (returnChanged) {
        if (
          targetReturn.status !== FlightStatus.SCHEDULED ||
          new Date(targetReturn.departureTimeUtc).getTime() <= Date.now()
        ) {
          throw new BadRequestException(
            'Target return flight must be Scheduled with a future departure time',
          );
        }
        if (
          targetReturn.airlineId.toString() !==
          currentReturn.airlineId.toString()
        ) {
          throw new BadRequestException(
            'New return flight must be operated by the same airline',
          );
        }
        if (
          targetReturn.departureAirportIata !==
            currentReturn.departureAirportIata ||
          targetReturn.arrivalAirportIata !== currentReturn.arrivalAirportIata
        ) {
          throw new BadRequestException(
            'New return flight must match the original return route',
          );
        }
      }

      targetReturnCabin = targetReturn.cabins.find(
        (c) => c.cabinClass === returnCabinClass,
      );
      if (!targetReturnCabin) {
        throw new BadRequestException(
          `Cabin class '${returnCabinClass}' is not offered on target return flight`,
        );
      }

      if (
        new Date(targetReturn.departureTimeUtc).getTime() <=
        new Date(targetOutbound.arrivalTimeUtc).getTime()
      ) {
        throw new BadRequestException(
          'Return flight must depart after the outbound flight arrives',
        );
      }
    }

    const currentOutboundCabinLive = currentOutbound.cabins.find(
      (c) => c.cabinClass === booking.cabinClass,
    );
    const currentReturnCabinLive =
      currentReturn && returnCabinClass
        ? currentReturn.cabins.find((c) => c.cabinClass === returnCabinClass)
        : null;
    const { lockedOutboundPrice, lockedReturnPrice } =
      this.resolveLockedLegFares(
        booking,
        currentOutboundCabinLive?.price ?? 0,
        currentReturnCabinLive?.price ?? 0,
      );

    const effectiveOutboundPrice = outboundChanged
      ? targetOutboundCabin.price
      : lockedOutboundPrice;
    const effectiveReturnPrice = booking.returnFlightId
      ? returnChanged
        ? (targetReturnCabin?.price ?? 0)
        : lockedReturnPrice
      : 0;

    const { priceBreakdown, oldTotalPrice, newTotalPrice, fareDifference, currency } =
      this.buildFlightChangePricing(
        booking,
        effectiveOutboundPrice,
        effectiveReturnPrice,
      );

    // ---------- Path A: fareDifference <= 0 (immediate commit; refund if < 0) ----------
    if (fareDifference <= 0) {
      const reservedTargetLegs: Array<{
        flightId: string;
        cabinClass: CabinClass;
        count: number;
        field: 'heldSeats' | 'bookedSeats';
      }> = [];

      try {
        if (outboundChanged) {
          await this.reserveBookedSeatsAtomically(
            effectiveTargetOutboundId,
            booking.cabinClass,
            booking.passengerCount,
          );
          reservedTargetLegs.push({
            flightId: effectiveTargetOutboundId,
            cabinClass: booking.cabinClass,
            count: booking.passengerCount,
            field: 'bookedSeats',
          });
        }
        if (returnChanged && effectiveTargetReturnId && returnCabinClass) {
          await this.reserveBookedSeatsAtomically(
            effectiveTargetReturnId,
            returnCabinClass,
            booking.passengerCount,
          );
          reservedTargetLegs.push({
            flightId: effectiveTargetReturnId,
            cabinClass: returnCabinClass,
            count: booking.passengerCount,
            field: 'bookedSeats',
          });
        }
      } catch (error) {
        if (reservedTargetLegs.length > 0) {
          await this.releaseBookingSeatsResilient(
            reservedTargetLegs,
            `changeFlight-pathA-reserve-rollback:${booking._id.toString()}`,
          );
        }
        throw error;
      }

      const { nextPassengers, oldOutboundSeats, oldReturnSeats } =
        this.buildPassengersClearingLegSeats(
          booking.passengers ?? [],
          outboundChanged,
          returnChanged,
        );

      const now = new Date();
      const updatedBooking = await this.flightBookingModel
        .findOneAndUpdate(
          {
            _id: booking._id,
            status: FlightBookingStatus.CONFIRMED,
            flightId: booking.flightId,
            ...(booking.returnFlightId
              ? { returnFlightId: booking.returnFlightId }
              : {}),
            $or: [
              { pendingChange: { $exists: false } },
              { pendingChange: null },
              { 'pendingChange.holdExpiresAt': { $lte: now } },
            ],
          },
          {
            $set: {
              flightId: new Types.ObjectId(effectiveTargetOutboundId),
              ...(effectiveTargetReturnId
                ? { returnFlightId: new Types.ObjectId(effectiveTargetReturnId) }
                : {}),
              passengers: nextPassengers,
              priceBreakdown,
            },
            $unset: { pendingChange: 1 },
            $inc: { __v: 1 },
          },
          { new: true },
        )
        .exec();

      if (!updatedBooking) {
        await this.releaseBookingSeatsResilient(
          reservedTargetLegs,
          `changeFlight-pathA-cas-rollback:${booking._id.toString()}`,
        );
        throw new ConflictException(
          'Booking was updated concurrently; please refresh and try again',
        );
      }

      const oldLegsToRelease: Array<{
        flightId: string;
        cabinClass: CabinClass;
        count: number;
        field: 'heldSeats' | 'bookedSeats';
        seatNumbers?: string[];
      }> = [];
      if (outboundChanged) {
        oldLegsToRelease.push({
          flightId: currentOutboundId,
          cabinClass: booking.cabinClass,
          count: booking.passengerCount,
          field: 'bookedSeats',
          seatNumbers: oldOutboundSeats,
        });
      }
      if (returnChanged && currentReturnId && returnCabinClass) {
        oldLegsToRelease.push({
          flightId: currentReturnId,
          cabinClass: returnCabinClass,
          count: booking.passengerCount,
          field: 'bookedSeats',
          seatNumbers: oldReturnSeats,
        });
      }
      await this.releaseBookingSeatsResilient(
        oldLegsToRelease,
        `changeFlight-pathA-release-old:${booking._id.toString()}`,
      );

      let refunds: unknown[] = [];
      const refundAmount =
        fareDifference < 0
          ? Math.round(Math.abs(fareDifference) * 100) / 100
          : 0;
      if (refundAmount > 0) {
        const paymentsService = await this.getPaymentsService();
        if (paymentsService) {
          const refundPercent =
            oldTotalPrice > 0
              ? Math.min(100, Math.round((refundAmount / oldTotalPrice) * 100))
              : 100;
          refunds = await paymentsService.issueMultiPaymentRefund({
            bookingType: 'flight',
            bookingId: booking._id.toString(),
            userId: booking.userId.toString(),
            amount: refundAmount,
            currency,
            refundPercent,
            policyApplied: {
              reason: 'Flight change fare reduction',
              oldTotalPrice,
              newTotalPrice,
              fareDifference,
            },
            idempotencyScope: `flight-change-${booking._id.toString()}-${Date.now()}`,
          });
        }
      }

      if (this.notificationsService) {
        await this.notificationsService
          .createNotification({
            userId: booking.userId,
            type: NotificationType.FLIGHT_SCHEDULE_CHANGE,
            title: `Flight changed (${updatedBooking.bookingReference ?? 'Booking'})`,
            message:
              refundAmount > 0
                ? `Your flight has been updated to ${targetOutbound.flightNumber} (${targetOutbound.departureDateLocal}). A fare-difference refund of ${refundAmount} ${currency} has been initiated.`
                : `Your flight has been updated to ${targetOutbound.flightNumber} (${targetOutbound.departureDateLocal}) with no additional cost.`,
            entityType: 'flight_booking',
            entityId: updatedBooking._id.toString(),
            linkUrl: `/bookings/flights/${updatedBooking._id.toString()}`,
          })
          .catch((err) =>
            this.logger.error('Could not send flight change notification', err),
          );
      }

      return {
        mode: refundAmount > 0 ? ('refunded' as const) : ('immediate' as const),
        booking: updatedBooking,
        fareDifference,
        ...(refundAmount > 0 ? { refundAmount, refunds } : {}),
      };
    }

    // ---------- Path B: fareDifference > 0 (hold target seats + Stripe PaymentIntent) ----------
    const paymentsService = await this.getPaymentsService();
    if (!paymentsService) {
      throw new BadRequestException(
        'Payment service is currently unavailable for fare-upgrade flight changes',
      );
    }

    const heldTargetLegs: Array<{
      flightId: string;
      cabinClass: CabinClass;
      count: number;
      field: 'heldSeats' | 'bookedSeats';
    }> = [];

    try {
      if (outboundChanged) {
        await this.reserveSeatsAtomically(
          effectiveTargetOutboundId,
          booking.cabinClass,
          booking.passengerCount,
        );
        heldTargetLegs.push({
          flightId: effectiveTargetOutboundId,
          cabinClass: booking.cabinClass,
          count: booking.passengerCount,
          field: 'heldSeats',
        });
      }
      if (returnChanged && effectiveTargetReturnId && returnCabinClass) {
        await this.reserveSeatsAtomically(
          effectiveTargetReturnId,
          returnCabinClass,
          booking.passengerCount,
        );
        heldTargetLegs.push({
          flightId: effectiveTargetReturnId,
          cabinClass: returnCabinClass,
          count: booking.passengerCount,
          field: 'heldSeats',
        });
      }
    } catch (error) {
      if (heldTargetLegs.length > 0) {
        await this.releaseBookingSeatsResilient(
          heldTargetLegs,
          `changeFlight-pathB-hold-rollback:${booking._id.toString()}`,
        );
      }
      throw error;
    }

    const rawHoldExpiryMs = Date.now() + HOLD_DURATION_MINUTES * 60 * 1000;
    const holdExpiresAt = new Date(
      Math.min(
        rawHoldExpiryMs,
        new Date(targetOutbound.departureTimeUtc).getTime(),
      ),
    );
    const pendingChange: PendingFlightChange = {
      targetFlightId: new Types.ObjectId(effectiveTargetOutboundId),
      ...(effectiveTargetReturnId
        ? { targetReturnFlightId: new Types.ObjectId(effectiveTargetReturnId) }
        : {}),
      oldTotalPrice,
      newTotalPrice,
      fareDifference,
      currency,
      holdExpiresAt,
      quotedPriceBreakdown: priceBreakdown,
    };

    const now = new Date();
    const withPending = await this.flightBookingModel
      .findOneAndUpdate(
        {
          _id: booking._id,
          status: FlightBookingStatus.CONFIRMED,
          $or: [
            { pendingChange: { $exists: false } },
            { pendingChange: null },
            { 'pendingChange.holdExpiresAt': { $lte: now } },
          ],
        },
        {
          $set: { pendingChange },
        },
        { new: true },
      )
      .exec();

    if (!withPending) {
      await this.releaseBookingSeatsResilient(
        heldTargetLegs,
        `changeFlight-pathB-pending-cas-rollback:${booking._id.toString()}`,
      );
      throw new ConflictException(
        'A flight change is already in progress for this booking',
      );
    }

    try {
      const paymentInit = await paymentsService.createFlightChangePayment(
        booking._id.toString(),
        fareDifference,
        currency,
        {
          id: currentUser?.id ?? booking.userId.toString(),
          email: currentUser?.email ?? '',
          role: (currentUser?.role ?? UserRole.REGISTERED_USER) as any,
        },
      );

      const withPaymentId = await this.flightBookingModel
        .findOneAndUpdate(
          {
            _id: booking._id,
            status: FlightBookingStatus.CONFIRMED,
            'pendingChange.targetFlightId': pendingChange.targetFlightId,
          },
          {
            $set: { 'pendingChange.paymentId': paymentInit.payment._id },
          },
          { new: true },
        )
        .exec();

      return {
        mode: 'payment_required' as const,
        booking: withPaymentId ?? withPending,
        fareDifference,
        payment: paymentInit.payment,
        clientSecret: paymentInit.clientSecret,
      };
    } catch (error) {
      const priorDoc = await this.flightBookingModel
        .findOneAndUpdate(
          {
            _id: booking._id,
            'pendingChange.targetFlightId': pendingChange.targetFlightId,
          },
          { $unset: { pendingChange: 1 } },
          { new: false },
        )
        .exec();
      if (priorDoc?.pendingChange) {
        await this.releaseBookingSeatsResilient(
          heldTargetLegs,
          `changeFlight-pathB-stripe-rollback:${booking._id.toString()}`,
        );
      }
      throw error;
    }
  }

  /**
   * Cancels an unpaid pendingChange on a CONFIRMED booking, releasing target heldSeats and retiring the pending PaymentIntent (FLT-27).
   */
  async cancelPendingChange(
    id: string,
    currentUser?: AuthenticatedUser,
  ): Promise<{ booking: FlightBookingDocument; cancelled: boolean }> {
    this.requireAuthenticatedOrDiagnosticGuest(currentUser);
    if (currentUser && currentUser.role === UserRole.GUEST) {
      throw new ForbiddenException(
        'A registered account is required to cancel a pending flight change',
      );
    }
    if (!isValidObjectId(id)) {
      throw new BadRequestException(`Invalid booking ID format: '${id}'`);
    }

    await this.releaseExpiredHolds();

    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) {
      throw new NotFoundException(`Flight booking '${id}' not found`);
    }
    this.assertBookingOwnership(booking, currentUser);

    if (!booking.pendingChange) {
      return { booking, cancelled: false };
    }

    const priorDoc = await this.flightBookingModel
      .findOneAndUpdate(
        {
          _id: booking._id,
          'pendingChange.targetFlightId': booking.pendingChange.targetFlightId,
        },
        { $unset: { pendingChange: 1 } },
        { new: false },
      )
      .exec();

    if (!priorDoc || !priorDoc.pendingChange) {
      const latest = await this.flightBookingModel.findById(id).exec();
      return { booking: latest ?? booking, cancelled: false };
    }

    const legsToRelease: Array<{
      flightId: string;
      cabinClass: CabinClass;
      count: number;
      field: 'heldSeats' | 'bookedSeats';
    }> = [];
    if (
      priorDoc.pendingChange.targetFlightId.toString() !==
      priorDoc.flightId.toString()
    ) {
      legsToRelease.push({
        flightId: priorDoc.pendingChange.targetFlightId.toString(),
        cabinClass: priorDoc.cabinClass,
        count: priorDoc.passengerCount,
        field: 'heldSeats',
      });
    }
    if (
      priorDoc.pendingChange.targetReturnFlightId &&
      priorDoc.returnFlightId &&
      priorDoc.returnCabinClass &&
      priorDoc.pendingChange.targetReturnFlightId.toString() !==
        priorDoc.returnFlightId.toString()
    ) {
      legsToRelease.push({
        flightId: priorDoc.pendingChange.targetReturnFlightId.toString(),
        cabinClass: priorDoc.returnCabinClass,
        count: priorDoc.passengerCount,
        field: 'heldSeats',
      });
    }

    if (legsToRelease.length > 0) {
      await this.releaseBookingSeatsResilient(
        legsToRelease,
        `cancelPendingChange:${priorDoc._id.toString()}`,
      );
    }
    await this.settlement?.retireIntent(
      priorDoc._id,
      undefined,
      'flight_change',
    );

    const latest = await this.flightBookingModel.findById(id).exec();
    return { booking: latest ?? booking, cancelled: true };
  }

  /**
   * Commits a pending fare-upgrade flight change after Stripe settlement (FLT-27).
   */
  async finalizePendingFlightChange(
    bookingId: string,
    expectedPayment: { amount: number; currency: string },
  ): Promise<FlightBookingDocument> {
    if (!isValidObjectId(bookingId)) {
      throw new BadRequestException(`Invalid booking ID format: '${bookingId}'`);
    }

    await this.releaseExpiredHolds();

    const booking = await this.flightBookingModel.findById(bookingId).exec();
    if (!booking) {
      throw new NotFoundException(`Flight booking '${bookingId}' not found`);
    }
    if (booking.status !== FlightBookingStatus.CONFIRMED) {
      throw new BadRequestException(
        `Cannot finalize flight change for booking in '${booking.status}' status`,
      );
    }

    const pending = booking.pendingChange;
    if (!pending) {
      throw new BadRequestException(
        'No active pending flight change found for this booking',
      );
    }
    if (new Date(pending.holdExpiresAt).getTime() <= Date.now()) {
      await this.releaseExpiredHolds();
      throw new BadRequestException('Flight change hold has expired');
    }

    const expectedCurrency = (pending.currency ?? 'EGP').toUpperCase();
    const paidCurrency = (expectedPayment.currency ?? 'EGP').toUpperCase();
    if (
      Math.round(pending.fareDifference * 100) !==
        Math.round(expectedPayment.amount * 100) ||
      expectedCurrency !== paidCurrency
    ) {
      throw new ConflictException(
        `Flight change payment mismatch: expected ${pending.fareDifference} ${expectedCurrency} but received ${expectedPayment.amount} ${paidCurrency}`,
      );
    }

    const currentOutboundId = booking.flightId.toString();
    const currentReturnId = booking.returnFlightId?.toString();
    const targetOutboundId = pending.targetFlightId.toString();
    const targetReturnId = pending.targetReturnFlightId?.toString() ?? currentReturnId;

    const outboundChanged = targetOutboundId !== currentOutboundId;
    const returnChanged = Boolean(
      currentReturnId && targetReturnId && targetReturnId !== currentReturnId,
    );
    const returnCabinClass = booking.returnFlightId
      ? (booking.returnCabinClass ?? booking.cabinClass)
      : undefined;

    const targetOutbound = await this.flightModel
      .findById(targetOutboundId)
      .lean()
      .exec();
    if (!targetOutbound) {
      throw new NotFoundException('Target outbound flight not found');
    }
    const targetOutboundCabin = targetOutbound.cabins.find(
      (c) => c.cabinClass === booking.cabinClass,
    );
    if (!targetOutboundCabin) {
      throw new BadRequestException('Target outbound cabin not found');
    }

    let targetReturnCabin: Flight['cabins'][number] | undefined;
    if (targetReturnId && returnCabinClass) {
      const targetReturn = await this.flightModel
        .findById(targetReturnId)
        .lean()
        .exec();
      if (!targetReturn) {
        throw new NotFoundException('Target return flight not found');
      }
      targetReturnCabin = targetReturn.cabins.find(
        (c) => c.cabinClass === returnCabinClass,
      );
      if (!targetReturnCabin) {
        throw new BadRequestException('Target return cabin not found');
      }
    }

    const priceBreakdown = this.resolveLockedPendingPriceBreakdown(
      booking,
      pending,
    );

    const committedLegs: Array<{ flightId: string; cabinClass: CabinClass }> = [];
    try {
      if (outboundChanged) {
        await this.commitHeldSeatsAtomically(
          targetOutboundId,
          booking.cabinClass,
          booking.passengerCount,
        );
        committedLegs.push({
          flightId: targetOutboundId,
          cabinClass: booking.cabinClass,
        });
      }
      if (returnChanged && targetReturnId && returnCabinClass) {
        await this.commitHeldSeatsAtomically(
          targetReturnId,
          returnCabinClass,
          booking.passengerCount,
        );
        committedLegs.push({
          flightId: targetReturnId,
          cabinClass: returnCabinClass,
        });
      }
    } catch (error) {
      for (const leg of committedLegs) {
        await this.revertCommittedSeatsAtomically(
          leg.flightId,
          leg.cabinClass,
          booking.passengerCount,
        );
      }
      throw error;
    }

    const { nextPassengers, oldOutboundSeats, oldReturnSeats } =
      this.buildPassengersClearingLegSeats(
        booking.passengers ?? [],
        outboundChanged,
        returnChanged,
      );

    const updatedBooking = await this.flightBookingModel
      .findOneAndUpdate(
        {
          _id: booking._id,
          status: FlightBookingStatus.CONFIRMED,
          'pendingChange.targetFlightId': pending.targetFlightId,
          'pendingChange.holdExpiresAt': { $gt: new Date() },
        },
        {
          $set: {
            flightId: new Types.ObjectId(targetOutboundId),
            ...(targetReturnId
              ? { returnFlightId: new Types.ObjectId(targetReturnId) }
              : {}),
            passengers: nextPassengers,
            priceBreakdown,
          },
          $unset: { pendingChange: 1 },
          $inc: { __v: 1 },
        },
        { new: true },
      )
      .exec();

    if (!updatedBooking) {
      for (const leg of committedLegs) {
        await this.revertCommittedSeatsAtomically(
          leg.flightId,
          leg.cabinClass,
          booking.passengerCount,
        );
      }
      throw new ConflictException(
        'Pending flight change was modified or expired concurrently',
      );
    }

    const oldLegsToRelease: Array<{
      flightId: string;
      cabinClass: CabinClass;
      count: number;
      field: 'heldSeats' | 'bookedSeats';
      seatNumbers?: string[];
    }> = [];
    if (outboundChanged) {
      oldLegsToRelease.push({
        flightId: currentOutboundId,
        cabinClass: booking.cabinClass,
        count: booking.passengerCount,
        field: 'bookedSeats',
        seatNumbers: oldOutboundSeats,
      });
    }
    if (returnChanged && currentReturnId && returnCabinClass) {
      oldLegsToRelease.push({
        flightId: currentReturnId,
        cabinClass: returnCabinClass,
        count: booking.passengerCount,
        field: 'bookedSeats',
        seatNumbers: oldReturnSeats,
      });
    }
    await this.releaseBookingSeatsResilient(
      oldLegsToRelease,
      `finalizePendingFlightChange-release-old:${booking._id.toString()}`,
    );

    if (this.notificationsService) {
      await this.notificationsService
        .createNotification({
          userId: booking.userId,
          type: NotificationType.FLIGHT_SCHEDULE_CHANGE,
          title: `Flight change confirmed (${updatedBooking.bookingReference ?? 'Booking'})`,
          message: `Your fare difference payment succeeded and your reservation is now confirmed on ${targetOutbound.flightNumber} (${targetOutbound.departureDateLocal}).`,
          entityType: 'flight_booking',
          entityId: updatedBooking._id.toString(),
          linkUrl: `/bookings/flights/${updatedBooking._id.toString()}`,
        })
        .catch((err) =>
          this.logger.error('Could not send flight change confirmation', err),
        );
    }

    return updatedBooking;
  }

  /**
   * Updates the cancellation reason on an already-cancelled booking when delegated through RefundsService.
   */
  async updateCancellationReason(
    id: string,
    reason: string,
  ): Promise<FlightBookingDocument | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    return this.flightBookingModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(id),
          status: FlightBookingStatus.CANCELLED,
        },
        {
          $set: { cancellationReason: reason },
        },
        { new: true },
      )
      .exec();
  }

  /**
   * Lists all bookings for a specific flight for its assigned airline moderator or admin (FLT-29).
   */
  async getFlightBookings(
    flightId: string,
    currentUser: AuthenticatedUser,
    status?: string,
    pageParam?: number,
    limitParam?: number,
  ): Promise<
    | FlightBookingDocument[]
    | {
        items: FlightBookingDocument[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      }
  > {
    const flight = await this.authorizeFlightModerator(flightId, currentUser);

    await this.releaseExpiredHolds();

    const filter: Record<string, unknown> = {
      $or: [{ flightId: flight._id }, { returnFlightId: flight._id }],
      status: { $ne: FlightBookingStatus.EXPIRED },
    };

    if (status && status.trim()) {
      const normalizedStatus = status.trim().toUpperCase();
      if (
        !Object.values(FlightBookingStatus).includes(
          normalizedStatus as FlightBookingStatus,
        )
      ) {
        throw new BadRequestException(
          `Invalid booking status filter '${status}'`,
        );
      }
      filter.status = normalizedStatus;
    }

    const isPaginated = pageParam !== undefined || limitParam !== undefined;
    if (isPaginated) {
      const page =
        Number.isInteger(pageParam) && (pageParam as number) >= 1
          ? (pageParam as number)
          : 1;
      const limit =
        Number.isInteger(limitParam) &&
        (limitParam as number) >= 1 &&
        (limitParam as number) <= 50
          ? (limitParam as number)
          : 10;

      const [items, total] = await Promise.all([
        this.flightBookingModel
          .find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .populate('userId', 'name email')
          .exec(),
        this.flightBookingModel.countDocuments(filter).exec(),
      ]);

      return {
        items,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    }

    return this.flightBookingModel
      .find(filter)
      .sort({ createdAt: -1 })
      .populate('userId', 'name email')
      .exec();
  }

  /**
   * Exports confirmed passenger manifest for a flight in JSON or CSV format (FLT-29).
   */
  async exportFlightPassengers(
    flightId: string,
    format: 'json' | 'csv',
    currentUser: AuthenticatedUser,
  ) {
    const flight = await this.authorizeFlightModerator(flightId, currentUser);

    const bookings = await this.flightBookingModel
      .find({
        $or: [{ flightId: flight._id }, { returnFlightId: flight._id }],
        status: {
          $in: [FlightBookingStatus.CONFIRMED, FlightBookingStatus.COMPLETED],
        },
      })
      .sort({ createdAt: 1 })
      .lean()
      .exec();

    const rows = bookings.flatMap((booking) => {
      const isReturnLeg =
        booking.returnFlightId?.toString() === flight._id.toString();
      const cabinClass = isReturnLeg
        ? (booking.returnCabinClass ?? booking.cabinClass)
        : booking.cabinClass;
      const anyPassengerExtraKg = booking.passengers.some(
        (p) => (p.extraBaggageKg ?? 0) > 0,
      );
      const anyPassengerExtraBags = booking.passengers.some(
        (p) => (p.extraBagsCount ?? 0) > 0,
      );

      return booking.passengers.map((passenger, idx) => ({
        bookingReference: booking.bookingReference ?? '',
        eTicketCode: booking.eTicketCode ?? '',
        cabinClass,
        firstName: passenger.firstName,
        lastName: passenger.lastName,
        passportNumber: passenger.passportNumber,
        dateOfBirth: passenger.dateOfBirth,
        nationality: passenger.nationality ?? '',
        extraBaggageKg:
          passenger.extraBaggageKg ??
          (idx === 0 && !anyPassengerExtraKg ? (booking.extraBaggageKg ?? 0) : 0),
        extraBagsCount:
          passenger.extraBagsCount ??
          (idx === 0 && !anyPassengerExtraBags ? (booking.extraBagsCount ?? 0) : 0),
      }));
    });

    if (format === 'csv') {
      const headers = [
        'bookingReference',
        'eTicketCode',
        'cabinClass',
        'firstName',
        'lastName',
        'passportNumber',
        'dateOfBirth',
        'nationality',
        'extraBaggageKg',
        'extraBagsCount',
      ];
      const csvLines = [
        headers.join(','),
        ...rows.map((row) =>
          headers
            .map((h) => this.escapeCsvCell(row[h as keyof typeof row]))
            .join(','),
        ),
      ];
      return {
        filename: `${flight.flightNumber}-${flight.departureDateLocal}-passengers.csv`,
        contentType: 'text/csv',
        data: csvLines.join('\n'),
      };
    }

    return {
      flightId: flight._id.toString(),
      flightNumber: flight.flightNumber,
      departureAirportIata: flight.departureAirportIata,
      arrivalAirportIata: flight.arrivalAirportIata,
      departureDateLocal: flight.departureDateLocal,
      totalPassengers: rows.length,
      passengers: rows,
    };
  }

  /**
   * Releases an unpaid PENDING_PAYMENT seat hold early by transitioning it to EXPIRED
   * and atomically returning heldSeats back to flight inventory (GEN-11, FLT-22).
   */
  async releaseHold(
    id: string,
    currentUser?: AuthenticatedUser,
  ): Promise<FlightBookingDocument> {
    this.requireAuthenticatedOrDiagnosticGuest(currentUser);
    if (currentUser && currentUser.role === UserRole.GUEST) {
      throw new ForbiddenException(
        'A registered account is required to release flight seat holds',
      );
    }
    if (!isValidObjectId(id)) {
      throw new BadRequestException(`Invalid booking ID format: '${id}'`);
    }

    await this.releaseExpiredHolds();

    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) {
      throw new NotFoundException(`Flight booking '${id}' not found`);
    }

    this.assertBookingOwnership(booking, currentUser);

    if (booking.status === FlightBookingStatus.EXPIRED) {
      return booking;
    }

    if (booking.status !== FlightBookingStatus.PENDING_PAYMENT) {
      throw new BadRequestException(
        `Only pending payment holds can be released (current status: '${booking.status}')`,
      );
    }

    const expired = await this.flightBookingModel
      .findOneAndUpdate(
        {
          _id: booking._id,
          status: FlightBookingStatus.PENDING_PAYMENT,
        },
        {
          $set: { status: FlightBookingStatus.EXPIRED },
          $unset: { holdExpiresAt: 1 },
        },
        { new: true },
      )
      .exec();

    if (!expired) {
      throw new ConflictException(
        'Booking state changed concurrently; please refresh and try again',
      );
    }

    const outboundTakenSeats = (expired.passengers ?? [])
      .map((p) => p.seatNumber)
      .filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
    const returnTakenSeats = (expired.passengers ?? [])
      .map((p) => p.returnSeatNumber)
      .filter((s): s is string => typeof s === 'string' && s.trim().length > 0);

    const legsToRelease: Array<{
      flightId: string;
      cabinClass: CabinClass;
      count: number;
      field: 'heldSeats' | 'bookedSeats';
      seatNumbers?: string[];
    }> = [
      {
        flightId: expired.flightId.toString(),
        cabinClass: expired.cabinClass,
        count: expired.passengerCount,
        field: 'heldSeats',
        seatNumbers: outboundTakenSeats,
      },
    ];

    if (expired.returnFlightId && expired.returnCabinClass) {
      legsToRelease.push({
        flightId: expired.returnFlightId.toString(),
        cabinClass: expired.returnCabinClass,
        count: expired.passengerCount,
        field: 'heldSeats',
        seatNumbers: returnTakenSeats,
      });
    }

    await this.releaseBookingSeatsResilient(
      legsToRelease,
      `releaseHold:${expired._id.toString()}`,
    );
    await this.settlement?.retireIntent(expired._id);

    return expired;
  }

  /**
   * Finds expired PENDING_PAYMENT bookings, marks each EXPIRED atomically,
   * and returns held seats back to flight inventory (coalesced across concurrent callers).
   */
  async releaseExpiredHolds(): Promise<number> {
    if (this.activeExpirySweep) {
      return this.activeExpirySweep;
    }

    this.activeExpirySweep = this.runExpiredHoldSweep().finally(() => {
      this.activeExpirySweep = null;
    });

    return this.activeExpirySweep;
  }

  private async runExpiredHoldSweep(): Promise<number> {
    const now = new Date();
    const expiredCandidates = await this.flightBookingModel
      .find({
        $or: [
          {
            status: FlightBookingStatus.PENDING_PAYMENT,
            holdExpiresAt: { $lte: now },
          },
          {
            status: FlightBookingStatus.CONFIRMED,
            'pendingChange.holdExpiresAt': { $lte: now },
          },
        ],
      })
      .select('_id status')
      .lean()
      .exec();

    let releasedCount = 0;

    for (const candidate of expiredCandidates) {
      try {
        if (candidate.status === FlightBookingStatus.CONFIRMED) {
          const priorDoc = await this.flightBookingModel
            .findOneAndUpdate(
              {
                _id: candidate._id,
                status: FlightBookingStatus.CONFIRMED,
                'pendingChange.holdExpiresAt': { $lte: now },
              },
              { $unset: { pendingChange: 1 } },
              { new: false },
            )
            .exec();

          if (!priorDoc || !priorDoc.pendingChange) {
            continue;
          }

          const pendingLegs: Array<{
            flightId: string;
            cabinClass: CabinClass;
            count: number;
            field: 'heldSeats' | 'bookedSeats';
          }> = [];
          if (
            priorDoc.pendingChange.targetFlightId.toString() !==
            priorDoc.flightId.toString()
          ) {
            pendingLegs.push({
              flightId: priorDoc.pendingChange.targetFlightId.toString(),
              cabinClass: priorDoc.cabinClass,
              count: priorDoc.passengerCount,
              field: 'heldSeats',
            });
          }
          if (
            priorDoc.pendingChange.targetReturnFlightId &&
            priorDoc.returnFlightId &&
            priorDoc.returnCabinClass &&
            priorDoc.pendingChange.targetReturnFlightId.toString() !==
              priorDoc.returnFlightId.toString()
          ) {
            pendingLegs.push({
              flightId: priorDoc.pendingChange.targetReturnFlightId.toString(),
              cabinClass: priorDoc.returnCabinClass,
              count: priorDoc.passengerCount,
              field: 'heldSeats',
            });
          }

          if (pendingLegs.length > 0) {
            await this.releaseBookingSeatsResilient(
              pendingLegs,
              `releaseExpiredPendingChange:${priorDoc._id.toString()}`,
            );
          }

          await this.settlement?.retireIntent(
            priorDoc._id,
            undefined,
            'flight_change',
          );
          releasedCount += 1;
          continue;
        }

        const expired = await this.flightBookingModel
          .findOneAndUpdate(
            {
              _id: candidate._id,
              status: FlightBookingStatus.PENDING_PAYMENT,
              holdExpiresAt: { $lte: now },
            },
            { $set: { status: FlightBookingStatus.EXPIRED } },
            { new: true },
          )
          .exec();

        if (!expired) {
          continue;
        }

        const outboundTakenSeats = (expired.passengers ?? [])
          .map((p) => p.seatNumber)
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
        const returnTakenSeats = (expired.passengers ?? [])
          .map((p) => p.returnSeatNumber)
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0);

        const legsToRelease: Array<{
          flightId: string;
          cabinClass: CabinClass;
          count: number;
          field: 'heldSeats' | 'bookedSeats';
          seatNumbers?: string[];
        }> = [
          {
            flightId: expired.flightId.toString(),
            cabinClass: expired.cabinClass,
            count: expired.passengerCount,
            field: 'heldSeats',
            seatNumbers: outboundTakenSeats,
          },
        ];

        if (expired.returnFlightId && expired.returnCabinClass) {
          legsToRelease.push({
            flightId: expired.returnFlightId.toString(),
            cabinClass: expired.returnCabinClass,
            count: expired.passengerCount,
            field: 'heldSeats',
            seatNumbers: returnTakenSeats,
          });
        }

        await this.releaseBookingSeatsResilient(
          legsToRelease,
          `releaseExpiredHolds:${expired._id.toString()}`,
        );

        await this.settlement?.retireIntent(expired._id);
        releasedCount += 1;
      } catch (error: unknown) {
        this.logger.error(
          `Failed to expire flight hold candidate ${candidate._id?.toString?.() ?? 'unknown'}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }

    return releasedCount;
  }

  /**
   * Lists paginated flight bookings for Admin oversight (ACC-17).
   */
  async listAllBookings(query: { page: number; limit: number; status?: string; from?: string; to?: string }) {
    const filter: Record<string, unknown> = {};
    if (query.status) {
      filter.status = query.status.toUpperCase();
    }

    if (query.from || query.to) {
      const range = {
        ...(query.from && { $gte: new Date(query.from) }),
        ...(query.to && { $lt: new Date(Date.parse(query.to) + 86400000) }),
      };
      filter.flightId = { $in: await this.flightModel.distinct('_id', { departureTimeUtc: range }) };
    }
    const [items, total] = await Promise.all([
      this.flightBookingModel
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .populate('userId', 'name email')
        .populate({
          path: 'flightId',
          select: 'flightNumber airlineId departureAirportIata arrivalAirportIata departureTimeUtc',
          populate: { path: 'airlineId', select: 'name' },
        })
        .populate(
          'returnFlightId',
          'flightNumber departureAirportIata arrivalAirportIata departureTimeUtc',
        )
        .lean()
        .exec(),
      this.flightBookingModel.countDocuments(filter).exec(),
    ]);

    return { items, total };
  }

  /**
   * Checks whether a user has any confirmed upcoming flight (used by ACC-12 account deactivation).
   */
  async hasUpcomingConfirmedBooking(userId: string): Promise<boolean> {
    if (!isValidObjectId(userId)) {
      return false;
    }

    const bookings = await this.flightBookingModel
      .find({
        userId: new Types.ObjectId(userId),
        status: FlightBookingStatus.CONFIRMED,
      })
      .populate<{
        flightId?: { departureTimeUtc?: Date };
        returnFlightId?: { departureTimeUtc?: Date };
      }>([
        { path: 'flightId', select: 'departureTimeUtc' },
        { path: 'returnFlightId', select: 'departureTimeUtc' },
      ])
      .lean()
      .exec();

    const nowMs = Date.now();
    return bookings.some((booking) => {
      const outboundMs = booking.flightId?.departureTimeUtc
        ? new Date(booking.flightId.departureTimeUtc).getTime()
        : 0;
      const returnMs = booking.returnFlightId?.departureTimeUtc
        ? new Date(booking.returnFlightId.departureTimeUtc).getTime()
        : 0;

      return outboundMs > nowMs || returnMs > nowMs;
    });
  }

  private isDiagnosticGuestEnabled(): boolean {
    return (
      process.env.NODE_ENV === 'development' &&
      process.env.ALLOW_DIAGNOSTIC_GUEST_BOOKING === 'true'
    );
  }

  private requireAuthenticatedOrDiagnosticGuest(
    currentUser?: AuthenticatedUser,
  ): void {
    if (!currentUser && !this.isDiagnosticGuestEnabled()) {
      throw new UnauthorizedException('Authentication required');
    }
  }

  private assertBookingOwnership(
    booking: FlightBookingDocument,
    currentUser?: AuthenticatedUser,
  ): void {
    const rawUserId = booking.userId as
      | Types.ObjectId
      | { _id?: Types.ObjectId };
    const ownerId =
      typeof rawUserId === 'object' && '_id' in rawUserId && rawUserId._id
        ? rawUserId._id.toString()
        : String(booking.userId);

    if (!currentUser) {
      if (
        this.isDiagnosticGuestEnabled() &&
        ownerId === FlightBookingsService.DIAGNOSTIC_GUEST_USER_ID
      ) {
        return;
      }
      if (!this.isDiagnosticGuestEnabled()) {
        throw new UnauthorizedException('Authentication required');
      }
      throw new ForbiddenException(
        'You do not have permission to access this flight booking',
      );
    }

    if (currentUser.role === UserRole.ADMINISTRATOR) {
      return;
    }

    if (ownerId !== currentUser.id) {
      throw new ForbiddenException(
        'You do not have permission to access this flight booking',
      );
    }
  }

  private async authorizeFlightModerator(
    flightId: string,
    currentUser: AuthenticatedUser,
  ): Promise<FlightDocument> {
    if (!isValidObjectId(flightId)) {
      throw new BadRequestException(`Invalid flight ID format: '${flightId}'`);
    }

    const flight = await this.flightModel.findById(flightId).exec();
    if (!flight) {
      throw new NotFoundException(`Flight with ID '${flightId}' not found`);
    }

    if (currentUser.role === UserRole.ADMINISTRATOR) {
      return flight;
    }

    if (currentUser.role === UserRole.AIRLINE_MODERATOR) {
      if (
        !currentUser.airlineId ||
        currentUser.airlineId !== flight.airlineId.toString()
      ) {
        throw new ForbiddenException(
          'You can only view bookings and manifests for your assigned airline',
        );
      }
      return flight;
    }

    throw new ForbiddenException(
      'Only the assigned airline moderator or an administrator is authorized',
    );
  }

  private async reserveSeatsAtomically(
    flightId: string,
    cabinClass: CabinClass,
    passengerCount: number,
  ): Promise<FlightDocument> {
    if (!isValidObjectId(flightId)) {
      throw new BadRequestException(`Invalid flight ID format: '${flightId}'`);
    }

    const updated = await this.flightModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(flightId),
          status: FlightStatus.SCHEDULED,
          departureTimeUtc: { $gt: new Date() },
          $expr: {
            $gt: [
              {
                $size: {
                  $filter: {
                    input: '$cabins',
                    as: 'c',
                    cond: {
                      $and: [
                        { $eq: ['$$c.cabinClass', cabinClass] },
                        {
                          $gte: [
                            {
                              $subtract: [
                                '$$c.seatCount',
                                {
                                  $add: [
                                    { $ifNull: ['$$c.bookedSeats', 0] },
                                    { $ifNull: ['$$c.heldSeats', 0] },
                                  ],
                                },
                              ],
                            },
                            passengerCount,
                          ],
                        },
                      ],
                    },
                  },
                },
              },
              0,
            ],
          },
        },
        {
          $inc: { 'cabins.$[target].heldSeats': passengerCount },
        },
        {
          arrayFilters: [{ 'target.cabinClass': cabinClass }],
          new: true,
        },
      )
      .exec();

    if (updated) {
      return updated;
    }

    const flight = await this.flightModel.findById(flightId).lean().exec();
    if (!flight) {
      throw new NotFoundException(`Flight with ID '${flightId}' not found`);
    }
    if (flight.status !== FlightStatus.SCHEDULED) {
      throw new BadRequestException(
        `Flight '${flight.flightNumber}' is '${flight.status}' and cannot be booked`,
      );
    }
    if (new Date(flight.departureTimeUtc).getTime() <= Date.now()) {
      throw new BadRequestException(
        `Flight '${flight.flightNumber}' has already departed`,
      );
    }

    const cabin = flight.cabins.find((c) => c.cabinClass === cabinClass);
    if (!cabin) {
      throw new BadRequestException(
        `Cabin class '${cabinClass}' is not offered on flight '${flight.flightNumber}'`,
      );
    }

    const available =
      cabin.seatCount - (cabin.bookedSeats || 0) - (cabin.heldSeats || 0);
    throw new ConflictException(
      `Not enough seats in '${cabinClass}' on flight '${flight.flightNumber}': requested ${passengerCount}, available ${Math.max(0, available)}`,
    );
  }

  private async reserveBookedSeatsAtomically(
    flightId: string,
    cabinClass: CabinClass,
    passengerCount: number,
  ): Promise<FlightDocument> {
    if (!isValidObjectId(flightId)) {
      throw new BadRequestException(`Invalid flight ID format: '${flightId}'`);
    }

    const updated = await this.flightModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(flightId),
          status: FlightStatus.SCHEDULED,
          departureTimeUtc: { $gt: new Date() },
          $expr: {
            $gt: [
              {
                $size: {
                  $filter: {
                    input: '$cabins',
                    as: 'c',
                    cond: {
                      $and: [
                        { $eq: ['$$c.cabinClass', cabinClass] },
                        {
                          $gte: [
                            {
                              $subtract: [
                                '$$c.seatCount',
                                {
                                  $add: [
                                    { $ifNull: ['$$c.bookedSeats', 0] },
                                    { $ifNull: ['$$c.heldSeats', 0] },
                                  ],
                                },
                              ],
                            },
                            passengerCount,
                          ],
                        },
                      ],
                    },
                  },
                },
              },
              0,
            ],
          },
        },
        {
          $inc: { 'cabins.$[target].bookedSeats': passengerCount },
        },
        {
          arrayFilters: [{ 'target.cabinClass': cabinClass }],
          new: true,
        },
      )
      .exec();

    if (updated) {
      return updated;
    }

    const flight = await this.flightModel.findById(flightId).lean().exec();
    if (!flight) {
      throw new NotFoundException(`Flight with ID '${flightId}' not found`);
    }
    if (flight.status !== FlightStatus.SCHEDULED) {
      throw new BadRequestException(
        `Flight '${flight.flightNumber}' is '${flight.status}' and cannot be booked`,
      );
    }
    if (new Date(flight.departureTimeUtc).getTime() <= Date.now()) {
      throw new BadRequestException(
        `Flight '${flight.flightNumber}' has already departed`,
      );
    }

    const cabin = flight.cabins.find((c) => c.cabinClass === cabinClass);
    if (!cabin) {
      throw new BadRequestException(
        `Cabin class '${cabinClass}' is not offered on flight '${flight.flightNumber}'`,
      );
    }

    const available =
      cabin.seatCount - (cabin.bookedSeats || 0) - (cabin.heldSeats || 0);
    throw new ConflictException(
      `Not enough seats in '${cabinClass}' on flight '${flight.flightNumber}': requested ${passengerCount}, available ${Math.max(0, available)}`,
    );
  }

  private resolveLockedLegFares(
    booking: FlightBookingDocument,
    liveOutboundPrice: number,
    liveReturnPrice: number,
  ): { lockedOutboundPrice: number; lockedReturnPrice: number } {
    const pb = booking.priceBreakdown;
    const baseFare = pb?.baseFarePerPassenger ?? 0;

    if (!booking.returnFlightId) {
      return {
        lockedOutboundPrice:
          pb?.outboundFarePerPassenger ?? (baseFare > 0 ? baseFare : liveOutboundPrice),
        lockedReturnPrice: 0,
      };
    }

    const storedOut = pb?.outboundFarePerPassenger;
    const storedRet = pb?.returnFarePerPassenger;
    if (storedOut !== undefined && storedRet !== undefined) {
      return { lockedOutboundPrice: storedOut, lockedReturnPrice: storedRet };
    }
    if (storedOut !== undefined) {
      return {
        lockedOutboundPrice: storedOut,
        lockedReturnPrice: Math.max(0, Math.round((baseFare - storedOut) * 100) / 100),
      };
    }
    if (storedRet !== undefined) {
      return {
        lockedOutboundPrice: Math.max(0, Math.round((baseFare - storedRet) * 100) / 100),
        lockedReturnPrice: storedRet,
      };
    }

    // Legacy round-trip bookings created before per-leg price snapshots:
    // keep the unchanged leg anchored against the originally booked baseFarePerPassenger
    // so live cabin price edits (FLT-05) cannot alter the unchanged leg's price.
    return {
      lockedOutboundPrice: Math.max(
        0,
        Math.round((baseFare - liveReturnPrice) * 100) / 100,
      ),
      lockedReturnPrice: Math.max(
        0,
        Math.round((baseFare - liveOutboundPrice) * 100) / 100,
      ),
    };
  }

  private buildFlightChangePricing(
    booking: FlightBookingDocument,
    outboundCabinPrice: number,
    returnCabinPrice: number,
  ) {
    const counts = resolvePassengerCounts({
      passengerCount: booking.passengerCount,
      adults: booking.adultCount,
      children: booking.childCount,
      infants: booking.infantCount,
    });
    const fare = calculateFlightFareBreakdown(
      outboundCabinPrice + returnCabinPrice,
      counts,
    );
    const extraBaggageFee = booking.priceBreakdown.extraBaggageFee ?? 0;
    const oldTotalPrice =
      Math.round((booking.priceBreakdown.totalPrice ?? 0) * 100) / 100;
    const newTotalPrice =
      Math.round((fare.baseTotal + extraBaggageFee) * 100) / 100;
    const fareDifference =
      Math.round((newTotalPrice - oldTotalPrice) * 100) / 100;
    const currency = (booking.priceBreakdown.currency ?? 'EGP').toUpperCase();

    const priceBreakdown = {
      baseFarePerPassenger: fare.baseFarePerPassenger,
      outboundFarePerPassenger: outboundCabinPrice,
      ...(booking.returnFlightId
        ? { returnFarePerPassenger: returnCabinPrice }
        : {}),
      passengerCount: booking.passengerCount,
      ...(booking.priceBreakdown.adultCount !== undefined
        ? { adultCount: booking.priceBreakdown.adultCount }
        : {}),
      ...(booking.priceBreakdown.childCount !== undefined
        ? { childCount: booking.priceBreakdown.childCount }
        : {}),
      ...(booking.priceBreakdown.infantCount !== undefined
        ? { infantCount: booking.priceBreakdown.infantCount }
        : {}),
      infantFarePerPassenger: fare.infantFarePerPassenger,
      infantTotal: fare.infantTotal,
      baseTotal: fare.baseTotal,
      extraBaggageKg:
        booking.priceBreakdown.extraBaggageKg ?? booking.extraBaggageKg ?? 0,
      extraBagsCount:
        booking.priceBreakdown.extraBagsCount ?? booking.extraBagsCount ?? 0,
      extraBaggageFee,
      totalPrice: newTotalPrice,
      currency,
    };

    return {
      priceBreakdown,
      oldTotalPrice,
      newTotalPrice,
      fareDifference,
      currency,
    };
  }

  private resolveLockedPendingPriceBreakdown(
    booking: FlightBookingDocument,
    pending: PendingFlightChange,
  ) {
    if (pending.quotedPriceBreakdown) {
      const quoted = pending.quotedPriceBreakdown;
      return {
        baseFarePerPassenger: quoted.baseFarePerPassenger,
        ...(quoted.outboundFarePerPassenger !== undefined
          ? { outboundFarePerPassenger: quoted.outboundFarePerPassenger }
          : {}),
        ...(quoted.returnFarePerPassenger !== undefined
          ? { returnFarePerPassenger: quoted.returnFarePerPassenger }
          : {}),
        passengerCount: quoted.passengerCount,
        ...(quoted.adultCount !== undefined ? { adultCount: quoted.adultCount } : {}),
        ...(quoted.childCount !== undefined ? { childCount: quoted.childCount } : {}),
        ...(quoted.infantCount !== undefined ? { infantCount: quoted.infantCount } : {}),
        ...(quoted.infantFarePerPassenger !== undefined
          ? { infantFarePerPassenger: quoted.infantFarePerPassenger }
          : {}),
        ...(quoted.infantTotal !== undefined ? { infantTotal: quoted.infantTotal } : {}),
        baseTotal: quoted.baseTotal,
        extraBaggageKg: quoted.extraBaggageKg,
        ...(quoted.extraBagsCount !== undefined
          ? { extraBagsCount: quoted.extraBagsCount }
          : {}),
        extraBaggageFee: quoted.extraBaggageFee,
        totalPrice: Math.round(Number(pending.newTotalPrice) * 100) / 100,
        currency: (pending.currency ?? quoted.currency ?? 'EGP').toUpperCase(),
      };
    }

    const counts = resolvePassengerCounts({
      passengerCount: booking.passengerCount,
      adults: booking.adultCount,
      children: booking.childCount,
      infants: booking.infantCount,
    });
    const extraBaggageFee = booking.priceBreakdown.extraBaggageFee ?? 0;
    const lockedTotalPrice = Math.round(Number(pending.newTotalPrice) * 100) / 100;
    const lockedBaseTotal = Math.max(
      0,
      Math.round((lockedTotalPrice - extraBaggageFee) * 100) / 100,
    );
    const weightedPax = counts.seatedCount + counts.infants * 0.1;
    const baseFarePerPassenger =
      weightedPax > 0 ? Math.round((lockedBaseTotal / weightedPax) * 100) / 100 : 0;
    const infantFarePerPassenger =
      Math.round(baseFarePerPassenger * 0.1 * 100) / 100;
    const infantTotal =
      Math.round(infantFarePerPassenger * counts.infants * 100) / 100;

    return {
      baseFarePerPassenger,
      passengerCount: booking.passengerCount,
      ...(booking.priceBreakdown.adultCount !== undefined
        ? { adultCount: booking.priceBreakdown.adultCount }
        : {}),
      ...(booking.priceBreakdown.childCount !== undefined
        ? { childCount: booking.priceBreakdown.childCount }
        : {}),
      ...(booking.priceBreakdown.infantCount !== undefined
        ? { infantCount: booking.priceBreakdown.infantCount }
        : {}),
      infantFarePerPassenger,
      infantTotal,
      baseTotal: lockedBaseTotal,
      extraBaggageKg:
        booking.priceBreakdown.extraBaggageKg ?? booking.extraBaggageKg ?? 0,
      extraBagsCount:
        booking.priceBreakdown.extraBagsCount ?? booking.extraBagsCount ?? 0,
      extraBaggageFee,
      totalPrice: lockedTotalPrice,
      currency: (
        pending.currency ??
        booking.priceBreakdown.currency ??
        'EGP'
      ).toUpperCase(),
    };
  }

  private buildPassengersClearingLegSeats(
    passengers: FlightBooking['passengers'],
    clearOutbound: boolean,
    clearReturn: boolean,
  ) {
    const oldOutboundSeats: string[] = [];
    const oldReturnSeats: string[] = [];

    const nextPassengers = passengers.map((p) => {
      const raw =
        typeof (p as { toObject?: () => Record<string, unknown> }).toObject ===
        'function'
          ? (p as unknown as { toObject: () => Record<string, unknown> }).toObject()
          : { ...p };
      const copy: Record<string, unknown> = { ...raw };

      if (clearOutbound) {
        if (typeof copy.seatNumber === 'string' && copy.seatNumber.trim().length > 0) {
          oldOutboundSeats.push(copy.seatNumber.trim().toUpperCase());
        }
        delete copy.seatNumber;
      }
      if (clearReturn) {
        if (
          typeof copy.returnSeatNumber === 'string' &&
          copy.returnSeatNumber.trim().length > 0
        ) {
          oldReturnSeats.push(copy.returnSeatNumber.trim().toUpperCase());
        }
        delete copy.returnSeatNumber;
      }

      return copy;
    });

    return { nextPassengers, oldOutboundSeats, oldReturnSeats };
  }

  private async pullTakenSeatsFromFlight(
    flightId: string,
    cabinClass: CabinClass,
    seatNumbers: string[],
  ): Promise<void> {
    if (!isValidObjectId(flightId) || seatNumbers.length === 0) {
      return;
    }

    await this.flightModel
      .updateOne(
        {
          _id: new Types.ObjectId(flightId),
          'cabins.cabinClass': cabinClass,
        },
        {
          $pullAll: { 'cabins.$[c].takenSeats': seatNumbers },
        },
        {
          arrayFilters: [{ 'c.cabinClass': cabinClass }],
        },
      )
      .exec();
  }

  private async releaseBookingSeatsResilient(
    legs: Array<{
      flightId: string;
      cabinClass: CabinClass;
      count: number;
      field: 'heldSeats' | 'bookedSeats';
      seatNumbers?: string[];
    }>,
    context: string,
  ): Promise<boolean> {
    const results = await Promise.allSettled(
      legs.map((leg) =>
        this.releaseSeatsAtomically(
          leg.flightId,
          leg.cabinClass,
          leg.count,
          leg.field,
          leg.seatNumbers ?? [],
        ),
      ),
    );

    let allSucceeded = true;
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        allSucceeded = false;
        const leg = legs[index];
        this.logger.error(
          `Failed to release ${leg.count} ${leg.field} on flight ${leg.flightId} (${leg.cabinClass}) during ${context}`,
          result.reason instanceof Error
            ? result.reason.stack
            : String(result.reason),
        );
      }
    });

    return allSucceeded;
  }

  private async releaseSeatsAtomically(
    flightId: string,
    cabinClass: CabinClass,
    count: number,
    field: 'heldSeats' | 'bookedSeats',
    seatNumbers: string[] = [],
  ): Promise<void> {
    if (!isValidObjectId(flightId) || count <= 0) {
      return;
    }

    const update: Record<string, unknown> = {
      $inc: { [`cabins.$[target].${field}`]: -count },
    };
    if (seatNumbers.length > 0) {
      update.$pullAll = { 'cabins.$[target].takenSeats': seatNumbers };
    }

    await this.flightModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(flightId),
          cabins: {
            $elemMatch: {
              cabinClass,
              [field]: { $gte: count },
            },
          },
        },
        update,
        {
          arrayFilters: [{ 'target.cabinClass': cabinClass }],
        },
      )
      .exec();
  }

  private async commitHeldSeatsAtomically(
    flightId: string,
    cabinClass: CabinClass,
    count: number,
  ): Promise<void> {
    const updated = await this.flightModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(flightId),
          status: FlightStatus.SCHEDULED,
          cabins: {
            $elemMatch: {
              cabinClass,
              heldSeats: { $gte: count },
            },
          },
        },
        {
          $inc: {
            'cabins.$[target].heldSeats': -count,
            'cabins.$[target].bookedSeats': count,
          },
        },
        {
          arrayFilters: [{ 'target.cabinClass': cabinClass }],
          new: true,
        },
      )
      .exec();

    if (!updated) {
      throw new ConflictException(
        'Held seats are no longer available to confirm this booking',
      );
    }
  }

  private async revertCommittedSeatsAtomically(
    flightId: string,
    cabinClass: CabinClass,
    count: number,
  ): Promise<void> {
    await this.flightModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(flightId),
          cabins: {
            $elemMatch: {
              cabinClass,
              bookedSeats: { $gte: count },
            },
          },
        },
        {
          $inc: {
            'cabins.$[target].bookedSeats': -count,
            'cabins.$[target].heldSeats': count,
          },
        },
        {
          arrayFilters: [{ 'target.cabinClass': cabinClass }],
        },
      )
      .exec();
  }

  private calculateExtraBaggage(
    hold: FlightBookingDocument,
    passengers: PassengerDto[],
    requestedKg?: number,
    requestedBags?: number,
  ): {
    extraBaggageKg: number;
    extraBagsCount: number;
    extraBaggageFee: number;
    totalPrice: number;
  } {
    const hasPerPassengerBaggage = passengers.some(
      (p) => p.extraBagsCount !== undefined || p.extraBaggageKg !== undefined,
    );
    const maxPerPax = hold.policySnapshot.maxExtraBagsPerPassenger ?? 2;

    let extraBaggageKg = 0;
    let extraBagsCount = 0;

    if (hasPerPassengerBaggage) {
      for (const passenger of passengers) {
        const paxBags = passenger.extraBagsCount ?? 0;
        const paxKg = passenger.extraBaggageKg ?? 0;
        const paxType = passenger.passengerType ?? PassengerType.ADULT;

        if (paxBags < 0 || paxKg < 0) {
          throw new BadRequestException(
            'Extra baggage quantities cannot be negative',
          );
        }

        if (paxType === PassengerType.INFANT && (paxBags > 0 || paxKg > 0)) {
          throw new BadRequestException(
            'Lap infants cannot be assigned extra checked baggage',
          );
        }

        if (paxBags > 0) {
          if (hold.policySnapshot.extraBagPrice == null) {
            throw new BadRequestException(
              'This airline calculates excess baggage by weight rather than per-bag quantity',
            );
          }
          if (paxBags > maxPerPax) {
            throw new BadRequestException(
              `Maximum ${maxPerPax} extra bag(s) allowed per passenger`,
            );
          }
        }

        extraBagsCount += paxBags;
        extraBaggageKg += paxKg;
      }
    } else {
      extraBaggageKg = requestedKg ?? hold.extraBaggageKg ?? 0;
      extraBagsCount = requestedBags ?? hold.extraBagsCount ?? 0;

      if (extraBagsCount > 0) {
        if (hold.policySnapshot.extraBagPrice == null) {
          throw new BadRequestException(
            'This airline calculates excess baggage by weight rather than per-bag quantity',
          );
        }
        const maxAllowed = maxPerPax * hold.passengerCount;
        if (extraBagsCount > maxAllowed) {
          throw new BadRequestException(
            `Maximum ${maxAllowed} extra bag(s) allowed for ${hold.passengerCount} passenger(s)`,
          );
        }
      }
    }

    const perBagFee = extraBagsCount * (hold.policySnapshot.extraBagPrice ?? 0);
    const perKgFee = extraBaggageKg * hold.policySnapshot.excessBagFeePerKg;
    const extraBaggageFee = Math.round((perBagFee + perKgFee) * 100) / 100;
    const totalPrice =
      Math.round((hold.priceBreakdown.baseTotal + extraBaggageFee) * 100) / 100;

    return {
      extraBaggageKg,
      extraBagsCount,
      extraBaggageFee,
      totalPrice,
    };
  }

  private resolveRefundPercentage(
    policy: {
      freeCancellationHours: number;
      refundPercentage: number;
      tiers?: Array<{ hoursBefore: number; refundPercentage: number }>;
    },
    hoursRemaining: number,
  ): number {
    if (policy.tiers && policy.tiers.length > 0) {
      const matched = [...policy.tiers]
        .sort((a, b) => b.hoursBefore - a.hoursBefore)
        .find((tier) => hoursRemaining >= tier.hoursBefore);
      return matched ? matched.refundPercentage : 0;
    }

    return hoursRemaining >= policy.freeCancellationHours
      ? policy.refundPercentage
      : 0;
  }

  private generateCode(prefix: string): string {
    return `${prefix}-${randomBytes(4).toString('hex').toUpperCase()}`;
  }

  private escapeCsvCell(value: unknown): string {
    const raw = String(value ?? '');
    const safe = /^(?:[\s]*[=+\-@]|[\t\r])/.test(raw) ? `'${raw}` : raw;
    if (/[",\n\r]/.test(safe)) {
      return `"${safe.replaceAll('"', '""')}"`;
    }
    return safe;
  }
}
