import { BadRequestException, HttpException, Injectable } from '@nestjs/common';
import { ItinerariesService } from './itineraries.service';
import * as D from './dto/itinerary.dto';
import type { AuthUser } from '../common/auth-user';
import { HotelService } from '../hotels/hotel.service';
import { FlightsService } from '../flights/flights.service';
import { AirportsService } from '../airports/airports.service';
import { SearchHotelDto } from '../hotels/dto/search-hotel.dto';
import { SearchFlightsDto } from '../flights/dtos/search-flights.dto';

/** A run of consecutive itinerary days spent in the same city. */
export interface ItineraryStay {
  city: string;
  fromDay: number;
  toDay: number;
  checkIn: string;   // YYYY-MM-DD (date of the first day in the city)
  checkOut: string;  // YYYY-MM-DD (day after the last day in the city)
  nights: number;
}

const toYmd = (d: Date) => new Date(d).toISOString().slice(0, 10);
const nextYmd = (d: Date) => {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + 1);
  return toYmd(x);
};
const sameCity = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * ITN-25 / ITN-26: reuse the existing hotel and flight searches from the itinerary context.
 * Search parameters (cities, dates) are derived from the itinerary's ordered days.
 */
@Injectable()
export class ItineraryTravelSearchService {
  constructor(
    private readonly itineraries: ItinerariesService,
    private readonly hotels: HotelService,
    private readonly flights: FlightsService,
    private readonly airports: AirportsService,
  ) {}

  /** Groups consecutive days in the same city into stays. Days must already be ordered. */
  buildStays(days: Array<{ city: string; dayNumber: number; date: Date }>): ItineraryStay[] {
    const stays: ItineraryStay[] = [];
    for (const day of days ?? []) {
      const last = stays[stays.length - 1];
      if (last && sameCity(last.city, day.city)) {
        last.toDay = day.dayNumber;
        last.checkOut = nextYmd(day.date);
        last.nights += 1;
      } else {
        stays.push({
          city: day.city.trim(),
          fromDay: day.dayNumber,
          toDay: day.dayNumber,
          checkIn: toYmd(day.date),
          checkOut: nextYmd(day.date),
          nights: 1,
        });
      }
    }
    return stays;
  }

  // ---------- ITN-25 ----------
  async searchHotels(id: string, q: D.ItineraryHotelSearchDto, user: AuthUser) {
    const it = await this.itineraries.getOwned(id, user);
    let stays = this.buildStays(it.days);
    if (q.city) stays = stays.filter((s) => sameCity(s.city, q.city!));

    const results = await Promise.all(
      stays.map(async (stay) => {
        const searchParams: SearchHotelDto = {
          city: stay.city,
          checkIn: stay.checkIn,
          checkOut: stay.checkOut,
          guests: q.guests,
          rooms: q.rooms,
          minPrice: q.minPrice,
          maxPrice: q.maxPrice,
          minRating: q.minRating,
          sortBy: q.sortBy,
        };
        try {
          const hotels = await this.hotels.searchHotels(searchParams);
          return { stay, searchParams, count: hotels.length, hotels };
        } catch (err) {
          if (err instanceof HttpException) {
            return { stay, searchParams, count: 0, hotels: [], message: err.message };
          }
          throw err;
        }
      }),
    );

    return { itineraryId: String(it._id), stays: results };
  }

  // ---------- ITN-26 ----------
  async searchFlights(id: string, q: D.ItineraryFlightSearchDto, user: AuthUser) {
    const it = await this.itineraries.getOwned(id, user);
    const stays = this.buildStays(it.days);
    const airportCache = new Map<string, string[]>();

    if (q.origin) {
      const origin = q.origin.toUpperCase();
      const first = it.days[0];
      if (!first) throw new BadRequestException('Add a day before searching for flights.');
      const airports = await this.airportCodesForCity(first.city.replaceAll('_', ' '), airportCache);
      const destination = airports.find(code => code !== origin);
      if (!destination) throw new BadRequestException('Choose a different origin or destination city.');
      const departureDate = toYmd(first.date);
      const returnDate = q.tripType === 'round-trip' ? toYmd(it.days[it.days.length - 1].date) : undefined;
      const found = await this.flights.search({
        ...q, origin, destination, departureDate, returnDate, passengers: q.passengers ?? 1,
      });
      const outbound = Array.isArray(found) ? found : found.outbound;
      const inbound = Array.isArray(found) ? [] : found.return;
      const legs = [{ leg: 1, fromCity: origin, toCity: first.city, originAirports: [origin],
        destinationAirports: [destination], departureDate, count: outbound.length, flights: outbound,
        errors: [] as string[] }];
      if (returnDate) legs.push({ leg: 2, fromCity: first.city, toCity: origin, originAirports: [destination],
        destinationAirports: [origin], departureDate: returnDate, count: inbound.length, flights: inbound, errors: [] });
      return { itineraryId: String(it._id), legs, message: undefined };
    }

    const legs: Array<{ from: ItineraryStay; to: ItineraryStay }> = [];
    for (let i = 1; i < stays.length; i++) legs.push({ from: stays[i - 1], to: stays[i] });

    const results = await Promise.all(
      legs.map(async ({ from, to }, index) => {
        const departureDate = to.checkIn;
        const base = {
          leg: index + 1,
          fromCity: from.city,
          toCity: to.city,
          departureDate,
        };

        const [originCodes, destinationCodes] = await Promise.all([
          this.airportCodesForCity(from.city, airportCache),
          this.airportCodesForCity(to.city, airportCache),
        ]);
        if (!originCodes.length || !destinationCodes.length) {
          const missing = !originCodes.length ? from.city : to.city;
          return {
            ...base, originAirports: originCodes, destinationAirports: destinationCodes,
            count: 0, flights: [], message: `No airport found for city '${missing}'`,
          };
        }

        const flights: any[] = [];
        const errors: string[] = [];
        for (const origin of originCodes) {
          for (const destination of destinationCodes) {
            if (origin === destination) continue;
            const params: SearchFlightsDto = {
              origin,
              destination,
              departureDate,
              passengers: q.passengers ?? 1,
              cabinClass: q.cabinClass,
              minPrice: q.minPrice,
              maxPrice: q.maxPrice,
              airline: q.airline,
              sortBy: q.sortBy,
            };
            try {
              const found = await this.flights.search(params);
              if (Array.isArray(found)) flights.push(...found);
            } catch (err) {
              if (err instanceof HttpException) errors.push(`${origin}-${destination}: ${err.message}`);
              else throw err;
            }
          }
        }

        return {
          ...base,
          originAirports: originCodes,
          destinationAirports: destinationCodes,
          count: flights.length,
          flights,
          ...(errors.length ? { errors } : {}),
        };
      }),
    );

    return {
      itineraryId: String(it._id),
      legs: results,
      ...(legs.length === 0
        ? { message: 'Itinerary needs days in at least two different cities to suggest flights' }
        : {}),
    };
  }

  private async airportCodesForCity(city: string, cache: Map<string, string[]>): Promise<string[]> {
    const key = city.trim().toLowerCase();
    const hit = cache.get(key);
    if (hit) return hit;
    const matches = await this.airports.findAll(city);
    const codes = matches
      .filter((a: any) => typeof a.city === 'string' && sameCity(a.city, city))
      .map((a: any) => a.iataCode);
    cache.set(key, codes);
    return codes;
  }
}
