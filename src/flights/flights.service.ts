import { FlightSettlementService } from './flight-settlement.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ModuleRef } from '@nestjs/core';
import { Model, Types, isValidObjectId } from 'mongoose';
import {
  CabinClass,
  Flight,
  FlightDocument,
  FlightStatus,
} from './schemas/flight.schema';
import {
  FlightBooking,
  FlightBookingDocument,
  FlightBookingStatus,
} from '../flight-bookings/schemas/flight-booking.schema';
import { CreateFlightDto } from './dtos/create-flight.dto';
import { UpdateFlightDto } from './dtos/update-flight.dto';
import { CabinInventoryDto } from './dtos/cabin-inventory.dto';
import { UpdateCabinDto } from './dtos/update-cabin.dto';
import { SearchFlightsDto, FlightSortBy } from './dtos/search-flights.dto';
import { AirlinesService } from '../airlines/airlines.service';
import { AirportsService } from '../airports/airports.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import {
  calculateFlightFareBreakdown,
  PassengerCounts,
  resolvePassengerCounts,
} from '../flight-bookings/utils/passenger-pricing.util';
import { UserRole } from '../users/users-role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import {
  extractLocalDate,
  isValidCalendarDate,
  localToUtc,
} from './utils/timezone.util';
import {
  generateCabinSeatMap,
  isValidSeatForCabin,
} from '../flight-bookings/seat-map.util';

@Injectable()
export class FlightsService {
  private readonly logger = new Logger(FlightsService.name);

  constructor(
    @InjectModel(Flight.name)
    private readonly flightModel: Model<FlightDocument>,
    private readonly airlinesService: AirlinesService,
    private readonly airportsService: AirportsService,
    @Optional()
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel?: Model<FlightBookingDocument>,
    @Optional()
    private readonly notificationsService?: NotificationsService,
    @Optional() private readonly settlement?: FlightSettlementService,
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}

  private async sweepExpiredHoldsIfAvailable(): Promise<void> {
    if (!this.moduleRef) return;
    try {
      const modulePath = '../flight-bookings/flight-bookings.service';
      const mod = (
        typeof require === 'function'
          ? require(modulePath)
          : await import(modulePath)
      ) as {
        FlightBookingsService?: new (...args: never[]) => {
          releaseExpiredHolds?: () => Promise<number>;
        };
      };
      if (!mod?.FlightBookingsService) return;
      const bookingsService = this.moduleRef.get(mod.FlightBookingsService, {
        strict: false,
      });
      await bookingsService?.releaseExpiredHolds?.();
    } catch {
      // Optional cross-module sweep; ignore when FlightBookingsService is absent in isolated tests.
    }
  }

  async create(
    dto: CreateFlightDto,
    currentUser: AuthenticatedUser,
  ): Promise<FlightDocument> {
    // 1. Resolve & authorize the target airline (FLT-01, FLT-03)
    const airlineIdStr = this.resolveAirlineId(dto.airlineId, currentUser);
    const airline = await this.airlinesService.findById(airlineIdStr);

    if (!airline.isActive) {
      throw new BadRequestException(
        `Airline '${airline.name}' is currently inactive`,
      );
    }

    // 2. Resolve departure and arrival airports (FLT-02, FLT-03)
    const depIata = dto.departureAirportIata.toUpperCase().trim();
    const arrIata = dto.arrivalAirportIata.toUpperCase().trim();

    if (depIata === arrIata) {
      throw new BadRequestException(
        'Departure and arrival airports must be different',
      );
    }

    const departureAirport = await this.airportsService.findByIataCode(depIata);
    const arrivalAirport = await this.airportsService.findByIataCode(arrIata);

    // 3. Time zone conversion & UTC validation (FLT-03, GEN-06)
    const departureTimeUtc = localToUtc(
      dto.departureTimeLocal,
      departureAirport.timeZone,
    );
    const arrivalTimeUtc = localToUtc(
      dto.arrivalTimeLocal,
      arrivalAirport.timeZone,
    );

    // Rule: Arrival must be after departure compared in UTC
    if (arrivalTimeUtc.getTime() <= departureTimeUtc.getTime()) {
      throw new BadRequestException(
        'Arrival time must be strictly after departure time in UTC',
      );
    }

    // Rule: Departure cannot be in the past
    if (departureTimeUtc.getTime() <= Date.now()) {
      throw new BadRequestException(
        'Flight departure time must be in the future',
      );
    }

    // 4. Extract local departure date for FLT-03 duplicate rule and FLT-11 search
    const departureDateLocal = extractLocalDate(dto.departureTimeLocal);
    const flightNumberNormalized = dto.flightNumber.toUpperCase().trim();

    // Rule: Reject duplicate flight number for the same airline on the same departure date
    const existingFlight = await this.flightModel.findOne({
      airlineId: new Types.ObjectId(airlineIdStr),
      flightNumber: flightNumberNormalized,
      departureDateLocal,
    });

    if (existingFlight) {
      throw new ConflictException(
        `Flight '${flightNumberNormalized}' already exists for airline '${airline.name}' on departure date ${departureDateLocal}`,
      );
    }

    // 5. Validate cabin categories (FLT-04: at most once per flight)
    this.validateCabinCategories(dto.cabins);

    // 6. Assemble and persist the flight document
    const cabinsInitialized = dto.cabins.map((c) => ({
      cabinClass: c.cabinClass,
      seatCount: c.seatCount,
      price: c.price,
      freeBaggageBags: c.freeBaggageBags,
      baggageMaxWeightKg: c.baggageMaxWeightKg,
      bookedSeats: 0,
      heldSeats: 0,
    }));

    const flight = new this.flightModel({
      airlineId: new Types.ObjectId(airlineIdStr),
      flightNumber: flightNumberNormalized,
      departureAirportId: departureAirport._id,
      departureAirportIata: depIata,
      arrivalAirportId: arrivalAirport._id,
      arrivalAirportIata: arrIata,
      departureTimeUtc,
      arrivalTimeUtc,
      departureTimeLocal: dto.departureTimeLocal,
      arrivalTimeLocal: dto.arrivalTimeLocal,
      departureDateLocal,
      cabins: cabinsInitialized,
      status: FlightStatus.SCHEDULED,
    });

    return this.saveWithDuplicateGuard(flight, airline.name, departureDateLocal);
  }

  async search(query: SearchFlightsDto): Promise<any> {
    const origin = query.origin.trim().toUpperCase();
    const destination = query.destination.trim().toUpperCase();

    if (origin === destination) {
      throw new BadRequestException(
        'Origin and destination airports cannot be identical',
      );
    }

    if (!isValidCalendarDate(query.departureDate)) {
      throw new BadRequestException(
        `Invalid calendar date: '${query.departureDate}'. Impossible dates (such as February 30) are not permitted.`,
      );
    }

    if (query.returnDate) {
      if (!isValidCalendarDate(query.returnDate)) {
        throw new BadRequestException(
          `Invalid calendar date: '${query.returnDate}'. Impossible dates (such as February 30) are not permitted.`,
        );
      }
      if (query.returnDate < query.departureDate) {
        throw new BadRequestException(
          'returnDate must be on or after departureDate',
        );
      }
    }

    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new BadRequestException('minPrice cannot exceed maxPrice');
    }

    const [originAirport, destinationAirport] = await Promise.all([
      this.airportsService.findByIataCode(origin),
      this.airportsService.findByIataCode(destination),
    ]);
    if (!originAirport || !destinationAirport) {
      throw new NotFoundException('Airport not found');
    }

    await this.sweepExpiredHoldsIfAvailable();

    await this.syncDepartedFlights();

    const passengerCounts = resolvePassengerCounts({
      passengers: query.passengers,
      adults: query.adults,
      children: query.children,
      infants: query.infants,
    });

    const outbound = await this.searchLeg({
      origin,
      destination,
      departureDate: query.departureDate,
      passengerCounts,
      cabinClass: query.cabinClass,
      sortBy: query.sortBy,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      airline: query.airline,
    });

    const isPaginated = query.page !== undefined || query.limit !== undefined;
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    if (!query.returnDate) {
      if (!isPaginated) {
        return outbound;
      }
      const total = outbound.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const start = (page - 1) * limit;
      return {
        items: outbound.slice(start, start + limit),
        total,
        page,
        limit,
        totalPages,
      };
    }

    if (outbound.length === 0) {
      return {
        tripType: 'round-trip',
        outbound: [],
        return: [],
        ...(isPaginated
          ? {
              outboundPagination: { total: 0, page, limit, totalPages: 1 },
              returnPagination: { total: 0, page, limit, totalPages: 1 },
            }
          : {}),
      };
    }

    const minDepartureMs = Math.min(
      ...outbound.map((f) => f.arrivalTimeUtc.getTime()),
    );

    const returnFlights = await this.searchLeg({
      origin: destination,
      destination: origin,
      departureDate: query.returnDate,
      passengerCounts,
      cabinClass: query.cabinClass,
      sortBy: query.sortBy,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      airline: query.airline,
      minDepartureMs,
    });

    if (!isPaginated) {
      return {
        tripType: 'round-trip',
        outbound,
        return: returnFlights,
      };
    }

    const start = (page - 1) * limit;
    return {
      tripType: 'round-trip',
      outbound: outbound.slice(start, start + limit),
      return: returnFlights.slice(start, start + limit),
      outboundPagination: {
        total: outbound.length,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(outbound.length / limit)),
      },
      returnPagination: {
        total: returnFlights.length,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(returnFlights.length / limit)),
      },
    };
  }

  async findUpcoming(params?: {
    origin?: string;
    destination?: string;
    limit?: number;
    passengers?: number;
  }): Promise<any[]> {
    const iataPattern = /^[A-Z]{3}$/;
    const origin = params?.origin?.trim().toUpperCase();
    const destination = params?.destination?.trim().toUpperCase();

    if (origin && !iataPattern.test(origin)) {
      throw new BadRequestException('origin must be a 3-letter IATA airport code');
    }
    if (destination && !iataPattern.test(destination)) {
      throw new BadRequestException('destination must be a 3-letter IATA airport code');
    }
    if (origin && destination && origin === destination) {
      throw new BadRequestException(
        'Origin and destination airports cannot be identical',
      );
    }

    const rawLimit = params?.limit;
    const limit =
      rawLimit !== undefined && Number.isFinite(rawLimit)
        ? Math.min(24, Math.max(1, Math.floor(rawLimit)))
        : 12;

    const passengerCounts = resolvePassengerCounts({
      passengers: params?.passengers,
    });

    await this.sweepExpiredHoldsIfAvailable();
    await this.syncDepartedFlights();

    const now = new Date();
    const filter: Record<string, any> = {
      status: FlightStatus.SCHEDULED,
      departureTimeUtc: { $gt: now },
    };
    if (origin) filter.departureAirportIata = origin;
    if (destination) filter.arrivalAirportIata = destination;

    const flights = await this.flightModel
      .find(filter)
      .sort({ departureTimeUtc: 1, _id: 1 })
      .limit(limit * 3)
      .populate(
        'airlineId',
        'name iataCode logoUrl baggagePolicy cancellationPolicy isActive',
      )
      .exec();

    const results = [];
    for (const flight of flights) {
      if (results.length >= limit) break;

      const airlineObj = flight.airlineId as unknown as {
        isActive?: boolean;
      };
      if (!airlineObj || airlineObj.isActive === false) {
        continue;
      }

      const qualifyingCabins = flight.cabins
        .map((cabin) => {
          const availableSeats =
            cabin.seatCount - (cabin.bookedSeats || 0) - (cabin.heldSeats || 0);
          const fare = calculateFlightFareBreakdown(
            cabin.price,
            passengerCounts,
          );
          return {
            cabinClass: cabin.cabinClass,
            seatCount: cabin.seatCount,
            availableSeats,
            price: cabin.price,
            infantPricePerPassenger: fare.infantFarePerPassenger,
            totalPrice: fare.baseTotal,
            freeBaggageBags: cabin.freeBaggageBags,
            baggageMaxWeightKg: cabin.baggageMaxWeightKg,
          };
        })
        .filter((c) => c.availableSeats >= passengerCounts.seatedCount)
        .sort((a, b) => a.price - b.price);

      if (qualifyingCabins.length === 0) {
        continue;
      }

      const selectedCabin = qualifyingCabins[0];
      const durationMinutes = Math.round(
        (flight.arrivalTimeUtc.getTime() - flight.departureTimeUtc.getTime()) /
          (1000 * 60),
      );

      results.push({
        id: flight._id.toString(),
        flightNumber: flight.flightNumber,
        airline: flight.airlineId,
        departureAirportIata: flight.departureAirportIata,
        arrivalAirportIata: flight.arrivalAirportIata,
        departureTimeLocal: flight.departureTimeLocal,
        arrivalTimeLocal: flight.arrivalTimeLocal,
        departureTimeUtc: flight.departureTimeUtc,
        arrivalTimeUtc: flight.arrivalTimeUtc,
        departureDateLocal: flight.departureDateLocal,
        durationMinutes,
        selectedCabin: {
          cabinClass: selectedCabin.cabinClass,
          pricePerPassenger: selectedCabin.price,
          infantPricePerPassenger: selectedCabin.infantPricePerPassenger,
          totalPrice: selectedCabin.totalPrice,
          availableSeats: selectedCabin.availableSeats,
          freeBaggageBags: selectedCabin.freeBaggageBags,
          baggageMaxWeightKg: selectedCabin.baggageMaxWeightKg,
        },
        availableCabins: qualifyingCabins,
      });
    }

    return results;
  }

  async findById(id: string): Promise<FlightDocument> {
    if (!isValidObjectId(id)) {
      throw new BadRequestException(`Invalid flight ID format: '${id}'`);
    }

    await this.syncDepartedFlights();
    await this.sweepExpiredHoldsIfAvailable();

    const flight = await this.flightModel
      .findById(id)
      .populate(
        'airlineId',
        'name iataCode logoUrl baggagePolicy cancellationPolicy isActive',
      )
      .populate('departureAirportId', 'name city country timeZone')
      .populate('arrivalAirportId', 'name city country timeZone')
      .exec();

    if (!flight) {
      throw new NotFoundException(`Flight with ID '${id}' not found`);
    }

    if (
      flight.status === FlightStatus.SCHEDULED &&
      flight.departureTimeUtc &&
      new Date(flight.departureTimeUtc).getTime() <= Date.now()
    ) {
      flight.status = FlightStatus.DEPARTED;
    }

    return flight;
  }

  /**
   * Updates flight schedule times (FLT-05) with UTC recalculation and ownership checks.
   */
  async updateFlight(
    id: string,
    dto: UpdateFlightDto,
    currentUser: AuthenticatedUser,
  ): Promise<FlightDocument> {
    const flight = await this.findAndAuthorizeFlight(id, currentUser);

    if (flight.status !== FlightStatus.SCHEDULED) {
      throw new BadRequestException(
        `Cannot modify a flight with status '${flight.status}'`,
      );
    }

    if (
      flight.departureTimeUtc &&
      new Date(flight.departureTimeUtc).getTime() <= Date.now()
    ) {
      throw new BadRequestException(
        'Cannot reschedule a flight that has already departed',
      );
    }

    if (!dto.departureTimeLocal && !dto.arrivalTimeLocal) {
      throw new BadRequestException(
        'At least one schedule field (departureTimeLocal or arrivalTimeLocal) must be provided',
      );
    }

    const newDepLocal = dto.departureTimeLocal ?? flight.departureTimeLocal;
    const newArrLocal = dto.arrivalTimeLocal ?? flight.arrivalTimeLocal;

    const departureAirport = await this.airportsService.findByIataCode(
      flight.departureAirportIata,
    );
    const arrivalAirport = await this.airportsService.findByIataCode(
      flight.arrivalAirportIata,
    );

    const newDepartureUtc = localToUtc(newDepLocal, departureAirport.timeZone);
    const newArrivalUtc = localToUtc(newArrLocal, arrivalAirport.timeZone);

    if (newArrivalUtc.getTime() <= newDepartureUtc.getTime()) {
      throw new BadRequestException(
        'Arrival time must be strictly after departure time in UTC',
      );
    }

    if (newDepartureUtc.getTime() <= Date.now()) {
      throw new BadRequestException(
        'Flight departure time must be in the future',
      );
    }

    const newDepDateLocal = extractLocalDate(newDepLocal);
    if (newDepDateLocal !== flight.departureDateLocal) {
      const duplicate = await this.flightModel.findOne({
        airlineId: flight.airlineId,
        flightNumber: flight.flightNumber,
        departureDateLocal: newDepDateLocal,
        _id: { $ne: flight._id },
      });

      if (duplicate) {
        throw new ConflictException(
          `Flight '${flight.flightNumber}' already exists on departure date ${newDepDateLocal}`,
        );
      }
    }

    try {
      const updated = await this.flightModel
        .findOneAndUpdate(
          {
            _id: flight._id,
            status: FlightStatus.SCHEDULED,
            departureTimeUtc: { $gt: new Date() },
          },
          {
            $set: {
              departureTimeLocal: newDepLocal,
              arrivalTimeLocal: newArrLocal,
              departureTimeUtc: newDepartureUtc,
              arrivalTimeUtc: newArrivalUtc,
              departureDateLocal: newDepDateLocal,
            },
          },
          { returnDocument: 'after' },
        )
        .exec();

      if (!updated) {
        throw new BadRequestException(
          'Flight status changed concurrently or has already departed',
        );
      }

      if (this.notificationsService && this.flightBookingModel) {
        const affected = await this.flightBookingModel
          .find({
            $or: [{ flightId: updated._id }, { returnFlightId: updated._id }],
            status: FlightBookingStatus.CONFIRMED,
          })
          .exec();
        if (affected.length > 0) {
          await this.notificationsService.createManyForUsers(
            affected.map((b) => b.userId),
            {
              type: NotificationType.FLIGHT_SCHEDULE_CHANGE,
              title: `Schedule updated for flight ${updated.flightNumber}`,
              message: `New local schedule: ${updated.departureTimeLocal} (${updated.departureAirportIata}) → ${updated.arrivalTimeLocal} (${updated.arrivalAirportIata}).`,
              entityType: 'flight',
              entityId: updated._id.toString(),
              linkUrl: '/bookings/flights',
            },
          );
        }
      }

      return updated;
    } catch (error: any) {
      if (error?.code === 11000) {
        throw new ConflictException(
          `Flight '${flight.flightNumber}' already exists for airline '${flight.airlineId.toString()}' on departure date ${newDepDateLocal}`,
        );
      }
      throw error;
    }
  }

  /**
   * Cancels a scheduled flight (FLT-06).
   */
  async cancelFlight(
    id: string,
    currentUser: AuthenticatedUser,
  ): Promise<FlightDocument> {
    const flight = await this.findAndAuthorizeFlight(id, currentUser);

    if (flight.status === FlightStatus.CANCELLED) {
      throw new BadRequestException('Flight is already cancelled');
    }
    if (
      flight.status === FlightStatus.DEPARTED ||
      (flight.departureTimeUtc &&
        new Date(flight.departureTimeUtc).getTime() <= Date.now())
    ) {
      throw new BadRequestException('Cannot cancel a departed flight');
    }

    const updated = await this.flightModel
      .findOneAndUpdate(
        {
          _id: flight._id,
          status: FlightStatus.SCHEDULED,
          departureTimeUtc: { $gt: new Date() },
        },
        { $set: { status: FlightStatus.CANCELLED } },
        { returnDocument: 'after' },
      )
      .exec();

    if (!updated) {
      throw new BadRequestException(
        'Flight status changed concurrently or has already departed',
      );
    }

    await this.cascadeCancelFlightBookings(updated._id);

    return updated;
  }

  /**
   * Adds a new cabin tier to an existing scheduled flight (FLT-04).
   */
  async addCabin(
    flightId: string,
    dto: CabinInventoryDto,
    currentUser: AuthenticatedUser,
  ): Promise<FlightDocument> {
    const flight = await this.findAndAuthorizeFlight(flightId, currentUser);

    if (flight.status !== FlightStatus.SCHEDULED) {
      throw new BadRequestException(
        `Cannot modify cabins on a '${flight.status}' flight`,
      );
    }

    if (
      flight.departureTimeUtc &&
      new Date(flight.departureTimeUtc).getTime() <= Date.now()
    ) {
      throw new BadRequestException(
        'Cannot modify cabins on a flight that has already departed',
      );
    }

    const exists = flight.cabins.some((c) => c.cabinClass === dto.cabinClass);
    if (exists) {
      throw new ConflictException(
        `Cabin category '${dto.cabinClass}' already exists on flight '${flight.flightNumber}'`,
      );
    }

    const updated = await this.flightModel
      .findOneAndUpdate(
        {
          _id: flight._id,
          status: FlightStatus.SCHEDULED,
          departureTimeUtc: { $gt: new Date() },
          'cabins.cabinClass': { $ne: dto.cabinClass },
        },
        {
          $push: {
            cabins: {
              cabinClass: dto.cabinClass,
              seatCount: dto.seatCount,
              price: dto.price,
              freeBaggageBags: dto.freeBaggageBags,
              baggageMaxWeightKg: dto.baggageMaxWeightKg,
              bookedSeats: 0,
              heldSeats: 0,
            },
          },
        },
        { returnDocument: 'after' },
      )
      .exec();

    if (!updated) {
      throw new ConflictException(
        `Cabin category '${dto.cabinClass}' already exists or flight is no longer Scheduled`,
      );
    }

    return updated;
  }

  /**
   * Updates an existing cabin tier's capacity, price, or baggage allowance atomically (FLT-04, FLT-05).
   */
  async updateCabin(
    flightId: string,
    cabinId: string,
    dto: UpdateCabinDto,
    currentUser: AuthenticatedUser,
  ): Promise<FlightDocument> {
    const flight = await this.findAndAuthorizeFlight(flightId, currentUser);

    if (flight.status !== FlightStatus.SCHEDULED) {
      throw new BadRequestException(
        `Cannot modify cabins on a '${flight.status}' flight`,
      );
    }

    if (
      flight.departureTimeUtc &&
      new Date(flight.departureTimeUtc).getTime() <= Date.now()
    ) {
      throw new BadRequestException(
        'Cannot modify cabins on a flight that has already departed',
      );
    }

    if (
      dto.seatCount === undefined &&
      dto.price === undefined &&
      dto.freeBaggageBags === undefined &&
      dto.baggageMaxWeightKg === undefined
    ) {
      throw new BadRequestException(
        'At least one cabin field must be provided for update',
      );
    }

    let decodedCabinId: string;
    try {
      decodedCabinId = decodeURIComponent(cabinId);
    } catch {
      throw new BadRequestException(`Invalid cabin identifier: '${cabinId}'`);
    }

    const normalizedKey = decodedCabinId.trim().toLowerCase();
    const cabin = flight.cabins.find(
      (c) => c.cabinClass.toLowerCase() === normalizedKey,
    );

    if (!cabin) {
      throw new NotFoundException(
        `Cabin '${decodedCabinId}' not found on flight '${flight.flightNumber}'`,
      );
    }

    const committedSeats = (cabin.bookedSeats || 0) + (cabin.heldSeats || 0);
    if (dto.seatCount !== undefined && dto.seatCount < committedSeats) {
      throw new BadRequestException(
        `Cannot reduce seatCount to ${dto.seatCount} below ${committedSeats} booked/held seats`,
      );
    }

    if (dto.seatCount !== undefined) {
      const takenSeats = Array.isArray(cabin.takenSeats) ? cabin.takenSeats : [];
      const orphanedSeats = takenSeats.filter(
        (seat) => !isValidSeatForCabin(cabin.cabinClass, dto.seatCount!, seat),
      );
      if (orphanedSeats.length > 0) {
        throw new ConflictException(
          `Cannot reduce seatCount to ${dto.seatCount}: occupied seats (${orphanedSeats.join(', ')}) fall outside the reduced cabin layout`,
        );
      }
    }

    const setFields: Record<string, number> = {};
    if (dto.seatCount !== undefined) {
      setFields['cabins.$[target].seatCount'] = dto.seatCount;
    }
    if (dto.price !== undefined) {
      setFields['cabins.$[target].price'] = dto.price;
    }
    if (dto.freeBaggageBags !== undefined) {
      setFields['cabins.$[target].freeBaggageBags'] = dto.freeBaggageBags;
    }
    if (dto.baggageMaxWeightKg !== undefined) {
      setFields['cabins.$[target].baggageMaxWeightKg'] = dto.baggageMaxWeightKg;
    }

    const filter: Record<string, unknown> = {
      _id: flight._id,
      status: FlightStatus.SCHEDULED,
      departureTimeUtc: { $gt: new Date() },
      'cabins.cabinClass': cabin.cabinClass,
    };

    if (dto.seatCount !== undefined) {
      const requestedSeatCount = dto.seatCount;
      const conds: Record<string, unknown>[] = [
        { $eq: ['$$c.cabinClass', cabin.cabinClass] },
        {
          $gte: [
            requestedSeatCount,
            {
              $add: [
                { $ifNull: ['$$c.bookedSeats', 0] },
                { $ifNull: ['$$c.heldSeats', 0] },
              ],
            },
          ],
        },
      ];

      if (requestedSeatCount < cabin.seatCount) {
        const validSeatsForReducedCabin = generateCabinSeatMap(
          cabin.cabinClass,
          requestedSeatCount,
          [],
        ).rows.flatMap((r) => r.seats.map((s) => s.seatNumber));
        conds.push({
          $setIsSubset: [
            { $ifNull: ['$$c.takenSeats', []] },
            validSeatsForReducedCabin,
          ],
        });
      }

      filter.$expr = {
        $gt: [
          {
            $size: {
              $filter: {
                input: '$cabins',
                as: 'c',
                cond: {
                  $and: conds,
                },
              },
            },
          },
          0,
        ],
      };
    }

    const updated = await this.flightModel
      .findOneAndUpdate(
        filter,
        { $set: setFields },
        {
          arrayFilters: [{ 'target.cabinClass': cabin.cabinClass }],
          returnDocument: 'after',
        },
      )
      .exec();

    if (!updated) {
      throw new BadRequestException(
        'Cannot update cabin: flight status changed or seatCount fell below concurrent booked/held seats',
      );
    }

    return updated;
  }

  private async searchLeg(params: {
    origin: string;
    destination: string;
    departureDate: string;
    passengerCounts: PassengerCounts;
    cabinClass?: CabinClass;
    sortBy?: FlightSortBy;
    minPrice?: number;
    maxPrice?: number;
    airline?: string;
    minDepartureMs?: number;
  }) {
    const filter: Record<string, any> = {
      departureAirportIata: params.origin,
      arrivalAirportIata: params.destination,
      departureDateLocal: params.departureDate,
      status: FlightStatus.SCHEDULED,
    };

    const airlineParam = params.airline?.trim();
    if (airlineParam && isValidObjectId(airlineParam)) {
      filter.airlineId = new Types.ObjectId(airlineParam);
    }

    const flights = await this.flightModel
      .find(filter)
      .populate(
        'airlineId',
        'name iataCode logoUrl baggagePolicy cancellationPolicy isActive',
      )
      .exec();

    const results = [];
    const now = Date.now();
    const minDepThreshold = Math.max(now, params.minDepartureMs ?? 0);

    for (const flight of flights) {
      if (flight.departureTimeUtc.getTime() <= minDepThreshold) {
        continue;
      }

      const airlineObj = flight.airlineId as unknown as {
        iataCode?: string;
        isActive?: boolean;
      };
      if (!airlineObj || airlineObj.isActive === false) {
        continue;
      }

      if (airlineParam && !isValidObjectId(airlineParam)) {
        if (airlineObj?.iataCode?.toUpperCase() !== airlineParam.toUpperCase()) {
          continue;
        }
      }

      const qualifyingCabins = flight.cabins
        .map((cabin) => {
          const availableSeats =
            cabin.seatCount - (cabin.bookedSeats || 0) - (cabin.heldSeats || 0);
          const fare = calculateFlightFareBreakdown(
            cabin.price,
            params.passengerCounts,
          );
          return {
            cabinClass: cabin.cabinClass,
            seatCount: cabin.seatCount,
            availableSeats,
            price: cabin.price,
            infantPricePerPassenger: fare.infantFarePerPassenger,
            totalPrice: fare.baseTotal,
            freeBaggageBags: cabin.freeBaggageBags,
            baggageMaxWeightKg: cabin.baggageMaxWeightKg,
          };
        })
        .filter((c) => {
          if (c.availableSeats < params.passengerCounts.seatedCount) {
            return false;
          }
          if (params.cabinClass && c.cabinClass !== params.cabinClass) {
            return false;
          }
          if (params.minPrice !== undefined && c.price < params.minPrice) {
            return false;
          }
          if (params.maxPrice !== undefined && c.price > params.maxPrice) {
            return false;
          }
          return true;
        })
        .sort((a, b) => a.price - b.price);

      if (qualifyingCabins.length === 0) {
        continue;
      }

      const selectedCabin = qualifyingCabins[0];
      const durationMinutes = Math.round(
        (flight.arrivalTimeUtc.getTime() - flight.departureTimeUtc.getTime()) /
          (1000 * 60),
      );

      results.push({
        id: flight._id.toString(),
        flightNumber: flight.flightNumber,
        airline: flight.airlineId,
        departureAirportIata: flight.departureAirportIata,
        arrivalAirportIata: flight.arrivalAirportIata,
        departureTimeLocal: flight.departureTimeLocal,
        arrivalTimeLocal: flight.arrivalTimeLocal,
        departureTimeUtc: flight.departureTimeUtc,
        arrivalTimeUtc: flight.arrivalTimeUtc,
        departureDateLocal: flight.departureDateLocal,
        durationMinutes,
        selectedCabin: {
          cabinClass: selectedCabin.cabinClass,
          pricePerPassenger: selectedCabin.price,
          infantPricePerPassenger: selectedCabin.infantPricePerPassenger,
          totalPrice: selectedCabin.totalPrice,
          availableSeats: selectedCabin.availableSeats,
          freeBaggageBags: selectedCabin.freeBaggageBags,
          baggageMaxWeightKg: selectedCabin.baggageMaxWeightKg,
        },
        availableCabins: qualifyingCabins,
      });
    }

    const tieBreak = (a: any, b: any) =>
      a.departureTimeUtc.getTime() - b.departureTimeUtc.getTime() ||
      a.id.localeCompare(b.id);

    if (params.sortBy === FlightSortBy.DURATION) {
      results.sort(
        (a, b) => a.durationMinutes - b.durationMinutes || tieBreak(a, b),
      );
    } else if (params.sortBy === FlightSortBy.DEPARTURE_TIME) {
      results.sort(tieBreak);
    } else {
      results.sort(
        (a, b) =>
          a.selectedCabin.totalPrice - b.selectedCabin.totalPrice ||
          tieBreak(a, b),
      );
    }

    return results;
  }

  private async findAndAuthorizeFlight(
    id: string,
    currentUser: AuthenticatedUser,
  ): Promise<FlightDocument> {
    if (!isValidObjectId(id)) {
      throw new BadRequestException(`Invalid flight ID format: '${id}'`);
    }

    const flight = await this.flightModel.findById(id).exec();
    if (!flight) {
      throw new NotFoundException(`Flight with ID '${id}' not found`);
    }

    if (currentUser.role === UserRole.ADMINISTRATOR) {
      return flight;
    }

    if (currentUser.role === UserRole.AIRLINE_MODERATOR) {
      if (
        !currentUser.airlineId ||
        currentUser.airlineId.toLowerCase() !==
          flight.airlineId.toString().toLowerCase()
      ) {
        throw new ForbiddenException(
          'You are only authorized to manage flights for your assigned airline',
        );
      }
      return flight;
    }

    throw new ForbiddenException(
      'Only the assigned airline moderator or an administrator is authorized',
    );
  }

  async findManagedFlights(
    currentUser: AuthenticatedUser,
    airlineIdParam?: string,
    statusParam?: string,
    pageParam?: number,
    limitParam?: number,
  ): Promise<{
    airline: any;
    flights: FlightDocument[];
    pagination?: { page: number; limit: number; total: number; totalPages: number };
  }> {
    let targetAirlineId: string;

    if (currentUser.role === UserRole.AIRLINE_MODERATOR) {
      if (!currentUser.airlineId) {
        throw new ForbiddenException('No airline assigned to moderator account');
      }
      targetAirlineId = currentUser.airlineId;
    } else if (currentUser.role === UserRole.ADMINISTRATOR) {
      if (airlineIdParam) {
        targetAirlineId = airlineIdParam;
      } else {
        const allAirlines = await this.airlinesService.findAll(true);
        if (!allAirlines || allAirlines.length === 0) {
          return { airline: null, flights: [] };
        }
        targetAirlineId = allAirlines[0]._id.toString();
      }
    } else {
      throw new ForbiddenException('Insufficient permissions');
    }

    const airline = await this.airlinesService.findById(targetAirlineId);

    await this.syncDepartedFlights();

    const query: Record<string, any> = {
      airlineId: new Types.ObjectId(targetAirlineId),
    };
    if (statusParam) {
      query.status = statusParam;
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

      const [flights, total] = await Promise.all([
        this.flightModel
          .find(query)
          .sort({ departureTimeUtc: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .exec(),
        this.flightModel.countDocuments(query).exec(),
      ]);

      return {
        airline,
        flights,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      };
    }

    const flights = await this.flightModel
      .find(query)
      .sort({ departureTimeUtc: -1 })
      .exec();

    return { airline, flights };
  }

  private async syncDepartedFlights(): Promise<void> {
    if (typeof this.flightModel.updateMany !== 'function') {
      return;
    }
    await this.flightModel
      .updateMany(
        {
          status: FlightStatus.SCHEDULED,
          departureTimeUtc: { $lte: new Date() },
        },
        { $set: { status: FlightStatus.DEPARTED } },
      )
      .exec();
  }

  private resolveAirlineId(
    dtoAirlineId: string | undefined,
    currentUser: AuthenticatedUser,
  ): string {
    if (currentUser.role === UserRole.AIRLINE_MODERATOR) {
      if (!currentUser.airlineId) {
        throw new ForbiddenException(
          'Airline moderator has no assigned airline associated with their account',
        );
      }
      if (
        dtoAirlineId &&
        dtoAirlineId.toLowerCase() !== currentUser.airlineId.toLowerCase()
      ) {
        throw new ForbiddenException(
          'You are only authorized to create flights for your assigned airline',
        );
      }
      return currentUser.airlineId;
    }

    if (currentUser.role === UserRole.ADMINISTRATOR) {
      if (!dtoAirlineId) {
        throw new BadRequestException(
          'airlineId must be explicitly provided when an administrator creates a flight',
        );
      }
      return dtoAirlineId;
    }

    throw new ForbiddenException(
      'Only airline moderators and administrators can create flights',
    );
  }

  private async saveWithDuplicateGuard(
    flight: FlightDocument,
    airlineLabel: string,
    departureDateLocal: string,
  ): Promise<FlightDocument> {
    try {
      return await flight.save();
    } catch (error: any) {
      if (error?.code === 11000) {
        throw new ConflictException(
          `Flight '${flight.flightNumber}' already exists for airline '${airlineLabel}' on departure date ${departureDateLocal}`,
        );
      }
      throw error;
    }
  }

  private async cascadeCancelFlightBookings(
    flightId: Types.ObjectId,
  ): Promise<void> {
    if (!this.flightBookingModel) {
      return;
    }

    const activeBookings = await this.flightBookingModel
      .find({
        $or: [
          { flightId },
          { returnFlightId: flightId },
          { 'pendingChange.targetFlightId': flightId },
          { 'pendingChange.targetReturnFlightId': flightId },
        ],
        status: {
          $in: [
            FlightBookingStatus.PENDING_PAYMENT,
            FlightBookingStatus.CONFIRMED,
          ],
        },
      })
      .exec();

    const cancelledFlightIdStr = flightId.toString();

    for (const candidate of activeBookings) {
      try {
        const isPrimaryLeg =
          candidate.flightId.toString() === cancelledFlightIdStr ||
          candidate.returnFlightId?.toString() === cancelledFlightIdStr;

        // If the cancelled flight is ONLY a pendingChange target (not the primary booking flight),
        // cancel the pending change and release target heldSeats WITHOUT touching the original CONFIRMED booking.
        if (!isPrimaryLeg) {
          const priorDoc = await this.flightBookingModel
            .findOneAndUpdate(
              {
                _id: candidate._id,
                status: FlightBookingStatus.CONFIRMED,
                $or: [
                  { 'pendingChange.targetFlightId': flightId },
                  { 'pendingChange.targetReturnFlightId': flightId },
                ],
              },
              { $unset: { pendingChange: 1 } },
              { new: false },
            )
            .exec();

          if (!priorDoc || !priorDoc.pendingChange) {
            continue;
          }

          const pendingReleaseOps: Array<Promise<unknown>> = [];
          if (
            priorDoc.pendingChange.targetFlightId.toString() !==
            priorDoc.flightId.toString()
          ) {
            pendingReleaseOps.push(
              this.releaseBookingSeatsOnFlight(
                priorDoc.pendingChange.targetFlightId.toString(),
                priorDoc.cabinClass,
                priorDoc.passengerCount,
                'heldSeats',
                [],
              ),
            );
          }
          if (
            priorDoc.pendingChange.targetReturnFlightId &&
            priorDoc.returnFlightId &&
            priorDoc.returnCabinClass &&
            priorDoc.pendingChange.targetReturnFlightId.toString() !==
              priorDoc.returnFlightId.toString()
          ) {
            pendingReleaseOps.push(
              this.releaseBookingSeatsOnFlight(
                priorDoc.pendingChange.targetReturnFlightId.toString(),
                priorDoc.returnCabinClass,
                priorDoc.passengerCount,
                'heldSeats',
                [],
              ),
            );
          }

          await Promise.allSettled(pendingReleaseOps);
          await this.settlement?.retireIntent(
            priorDoc._id,
            undefined,
            'flight_change',
          );
          await this.notificationsService?.createNotification({
            userId: priorDoc.userId,
            type: NotificationType.FLIGHT_SCHEDULE_CHANGE,
            title: `Pending flight change cancelled (${priorDoc.bookingReference ?? 'Booking'})`,
            message:
              'Your requested new flight was cancelled by the airline. Your original confirmed flight remains intact.',
            entityType: 'flight_booking',
            entityId: priorDoc._id.toString(),
            linkUrl: `/bookings/flights/${priorDoc._id.toString()}`,
          });
          continue;
        }

        const isConfirmed = candidate.status === FlightBookingStatus.CONFIRMED;
        const seatField: 'heldSeats' | 'bookedSeats' = isConfirmed
          ? 'bookedSeats'
          : 'heldSeats';
        const refundAmount = isConfirmed
          ? (candidate.priceBreakdown?.totalPrice ?? 0)
          : 0;

        const updatePayload = isConfirmed
          ? {
              $set: {
                status: FlightBookingStatus.CANCELLED,
                cancelledAt: new Date(),
                cancellationReason: 'Flight cancelled by airline',
                refundAmount,
              },
              $unset: { pendingChange: 1 },
            }
          : {
              $set: {
                status: FlightBookingStatus.EXPIRED,
                cancellationReason: 'Flight cancelled by airline',
              },
              $unset: { holdExpiresAt: 1 },
            };

        const priorBooking = await this.flightBookingModel
          .findOneAndUpdate(
            { _id: candidate._id, status: candidate.status },
            updatePayload,
            { new: !isConfirmed },
          )
          .exec();

        if (!priorBooking) {
          continue;
        }

        const effectivePendingChange =
          priorBooking.pendingChange ?? candidate.pendingChange;
        const outboundTakenSeats = (priorBooking.passengers ?? [])
          .map((p) => p.seatNumber)
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
        const returnTakenSeats = (priorBooking.passengers ?? [])
          .map((p) => p.returnSeatNumber)
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0);

        const releaseOps: Array<Promise<unknown>> = [
          this.releaseBookingSeatsOnFlight(
            priorBooking.flightId.toString(),
            priorBooking.cabinClass,
            priorBooking.passengerCount,
            seatField,
            outboundTakenSeats,
          ),
        ];

        if (priorBooking.returnFlightId && priorBooking.returnCabinClass) {
          releaseOps.push(
            this.releaseBookingSeatsOnFlight(
              priorBooking.returnFlightId.toString(),
              priorBooking.returnCabinClass,
              priorBooking.passengerCount,
              seatField,
              returnTakenSeats,
            ),
          );
        }

        if (effectivePendingChange) {
          if (
            effectivePendingChange.targetFlightId.toString() !==
            priorBooking.flightId.toString()
          ) {
            releaseOps.push(
              this.releaseBookingSeatsOnFlight(
                effectivePendingChange.targetFlightId.toString(),
                priorBooking.cabinClass,
                priorBooking.passengerCount,
                'heldSeats',
                [],
              ),
            );
          }
          if (
            effectivePendingChange.targetReturnFlightId &&
            priorBooking.returnFlightId &&
            priorBooking.returnCabinClass &&
            effectivePendingChange.targetReturnFlightId.toString() !==
              priorBooking.returnFlightId.toString()
          ) {
            releaseOps.push(
              this.releaseBookingSeatsOnFlight(
                effectivePendingChange.targetReturnFlightId.toString(),
                priorBooking.returnCabinClass,
                priorBooking.passengerCount,
                'heldSeats',
                [],
              ),
            );
          }
        }

        const results = await Promise.allSettled(releaseOps);
        for (const result of results) {
          if (result.status === 'rejected') {
            this.logger.error(
              `Failed to release ${seatField} while cancelling booking ${priorBooking._id.toString()}`,
              result.reason instanceof Error
                ? result.reason.stack
                : String(result.reason),
            );
          }
        }
        if (candidate.status === FlightBookingStatus.CONFIRMED) {
          if (effectivePendingChange) {
            await this.settlement?.retireIntent(
              priorBooking._id,
              undefined,
              'flight_change',
            );
          }
          const state = await this.settlement?.refundCancelledFlight(priorBooking);
          const message = state === 'succeeded' ? 'Your full refund was processed.'
            : state === 'pending' ? 'Your full refund is pending.'
            : 'We could not verify your refund. Please contact support.';
          await this.notificationsService?.createNotification({
            userId: priorBooking.userId,
            type: NotificationType.CANCELLATION_REFUND,
            title: `Flight cancelled (${priorBooking.bookingReference ?? 'Booking'})`,
            message: 'The airline cancelled your flight. ' + message,
            entityType: 'flight_booking',
            entityId: priorBooking._id.toString(),
            linkUrl: `/bookings/flights/${priorBooking._id.toString()}`,
          });
        } else {
          await this.settlement?.retireIntent(priorBooking._id);
        }
      } catch (error: unknown) {
        this.logger.error(
          `Failed to cascade-cancel booking ${candidate._id.toString()} on flight ${flightId.toString()}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
  }

  async getSeatMap(id: string, cabinClassParam?: string) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException(`Invalid flight ID format: '${id}'`);
    }

    await this.sweepExpiredHoldsIfAvailable();

    const flight = await this.flightModel.findById(id).lean().exec();
    if (!flight) {
      throw new NotFoundException(`Flight with ID '${id}' not found`);
    }

    if (flight.status !== FlightStatus.SCHEDULED) {
      throw new BadRequestException(
        `Seat map is unavailable for flight '${flight.flightNumber}' with status '${flight.status}'`,
      );
    }
    if (
      flight.departureTimeUtc &&
      new Date(flight.departureTimeUtc).getTime() <= Date.now()
    ) {
      throw new BadRequestException(
        `Seat map is unavailable because flight '${flight.flightNumber}' has already departed`,
      );
    }

    const cabins = flight.cabins ?? [];
    if (cabins.length === 0) {
      throw new NotFoundException(
        `No cabin inventory configured for flight '${flight.flightNumber}'`,
      );
    }

    let selectedCabin = cabins[0];
    if (cabinClassParam && cabinClassParam.trim()) {
      const normalized = cabinClassParam
        .replace(/_/g, ' ')
        .trim()
        .toLowerCase();
      const matched = cabins.find(
        (c) => c.cabinClass.toLowerCase() === normalized,
      );
      if (!matched) {
        throw new NotFoundException(
          `Cabin '${cabinClassParam}' not found on flight '${flight.flightNumber}'`,
        );
      }
      selectedCabin = matched;
    } else {
      const availableCabins = cabins.filter(
        (c) => c.seatCount - (c.bookedSeats || 0) - (c.heldSeats || 0) > 0,
      );
      const pool = availableCabins.length > 0 ? availableCabins : cabins;
      selectedCabin = [...pool].sort((a, b) => a.price - b.price)[0];
    }

    const seatMap = generateCabinSeatMap(
      selectedCabin.cabinClass,
      selectedCabin.seatCount,
      selectedCabin.takenSeats ?? [],
    );

    return {
      flightId: flight._id.toString(),
      flightNumber: flight.flightNumber,
      cabinClass: selectedCabin.cabinClass,
      columns: seatMap.columns,
      aisleAfterIndices: seatMap.aisleAfterIndices,
      totalSeats: seatMap.totalSeats,
      occupiedCount: seatMap.occupiedCount,
      availableCount: seatMap.availableCount,
      rows: seatMap.rows,
    };
  }

  private async releaseBookingSeatsOnFlight(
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

  private validateCabinCategories(cabins: { cabinClass: string }[]): void {
    const seen = new Set<string>();
    for (const cabin of cabins) {
      if (seen.has(cabin.cabinClass)) {
        throw new BadRequestException(
          `Duplicate cabin category '${cabin.cabinClass}'. Each cabin may be defined at most once per flight (FLT-04)`,
        );
      }
      seen.add(cabin.cabinClass);
    }
  }
}
