import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { ItineraryTravelSearchService } from './itinerary-travel-search.service';

const day = (dayNumber: number, city: string, date: string) => ({ dayNumber, city, date: new Date(date) });

describe('ItineraryTravelSearchService (ITN-25, ITN-26)', () => {
  const user: any = { id: 'u1', role: 'REGISTERED_USER' };
  let itineraries: any;
  let hotels: any;
  let flights: any;
  let airports: any;
  let service: ItineraryTravelSearchService;

  beforeEach(() => {
    itineraries = {
      getOwned: jest.fn<(...args: any[]) => any>().mockResolvedValue({
        _id: 'it1',
        days: [
          day(1, 'Cairo', '2026-12-20T00:00:00Z'),
          day(2, 'cairo', '2026-12-21T00:00:00Z'),
          day(3, 'Dubai', '2026-12-22T00:00:00Z'),
          day(4, 'Paris', '2026-12-23T00:00:00Z'),
        ],
      }),
    };
    hotels = { searchHotels: jest.fn<(...args: any[]) => any>().mockResolvedValue([{ name: 'H' }]) };
    flights = { search: jest.fn<(...args: any[]) => any>().mockResolvedValue([{ flightNumber: 'MS1' }]) };
    airports = {
      findAll: jest.fn(async (city: string) => {
        const all = [
          { iataCode: 'CAI', city: 'Cairo' },
          { iataCode: 'DXB', city: 'Dubai' },
          { iataCode: 'CDG', city: 'Paris' },
        ];
        return all.filter((a) => a.city.toLowerCase().includes(city.toLowerCase()));
      }),
    };
    service = new ItineraryTravelSearchService(itineraries, hotels, flights, airports);
  });

  it('uses the selected airport and the entire trip for a round trip', async () => {
    flights.search.mockResolvedValue({ outbound: [{ flightNumber: 'EK910' }], return: [{ flightNumber: 'EK911' }] });
    const result = await service.searchFlights('it1', { origin: 'LHR', tripType: 'round-trip' }, user);
    expect(flights.search).toHaveBeenCalledWith(expect.objectContaining({
      origin: 'LHR', destination: 'CAI', departureDate: '2026-12-20', returnDate: '2026-12-23',
    }));
    expect(result.legs.map(leg => leg.flights[0].flightNumber)).toEqual(['EK910', 'EK911']);
  });

  it('groups consecutive same-city days into stays with check-in/check-out dates', () => {
    const stays = service.buildStays([
      day(1, 'Cairo', '2026-12-20T00:00:00Z'),
      day(2, 'Cairo ', '2026-12-21T00:00:00Z'),
      day(3, 'Dubai', '2026-12-22T00:00:00Z'),
      day(4, 'Cairo', '2026-12-23T00:00:00Z'),
    ]);
    expect(stays).toEqual([
      { city: 'Cairo', fromDay: 1, toDay: 2, checkIn: '2026-12-20', checkOut: '2026-12-22', nights: 2 },
      { city: 'Dubai', fromDay: 3, toDay: 3, checkIn: '2026-12-22', checkOut: '2026-12-23', nights: 1 },
      { city: 'Cairo', fromDay: 4, toDay: 4, checkIn: '2026-12-23', checkOut: '2026-12-24', nights: 1 },
    ]);
  });

  it('searches hotels once per stay with derived city and dates', async () => {
    const res = await service.searchHotels('it1', { guests: 2 }, user);
    expect(itineraries.getOwned).toHaveBeenCalledWith('it1', user);
    expect(res.stays).toHaveLength(3);
    expect(hotels.searchHotels).toHaveBeenCalledWith(
      expect.objectContaining({ city: 'Cairo', checkIn: '2026-12-20', checkOut: '2026-12-22', guests: 2 }),
    );
  });

  it('can restrict hotel search to one city', async () => {
    const res = await service.searchHotels('it1', { city: 'dubai' }, user);
    expect(res.stays).toHaveLength(1);
    expect(res.stays[0].stay.city).toBe('Dubai');
  });

  it('searches flights for each city change on the arrival day', async () => {
    const res: any = await service.searchFlights('it1', { passengers: 2 }, user);
    expect(res.legs).toHaveLength(2);
    expect(flights.search).toHaveBeenCalledWith(
      expect.objectContaining({ origin: 'CAI', destination: 'DXB', departureDate: '2026-12-22', passengers: 2 }),
    );
    expect(flights.search).toHaveBeenCalledWith(
      expect.objectContaining({ origin: 'DXB', destination: 'CDG', departureDate: '2026-12-23' }),
    );
    expect(res.legs[0].count).toBe(1);
  });

  it('reports a leg with no airport instead of failing', async () => {
    itineraries.getOwned.mockResolvedValue({
      _id: 'it1',
      days: [day(1, 'Cairo', '2026-12-20T00:00:00Z'), day(2, 'Luxor', '2026-12-21T00:00:00Z')],
    });
    const res: any = await service.searchFlights('it1', {}, user);
    expect(res.legs[0]).toMatchObject({ count: 0, flights: [], message: "No airport found for city 'Luxor'" });
    expect(flights.search).not.toHaveBeenCalled();
  });

  it('keeps going when one airport pair search is rejected', async () => {
    flights.search.mockRejectedValueOnce(new BadRequestException('bad date'));
    const res: any = await service.searchFlights('it1', {}, user);
    expect(res.legs[0].errors).toEqual(['CAI-DXB: bad date']);
    expect(res.legs[1].count).toBe(1);
  });

  it('explains when there is no city change', async () => {
    itineraries.getOwned.mockResolvedValue({ _id: 'it1', days: [day(1, 'Cairo', '2026-12-20T00:00:00Z')] });
    const res: any = await service.searchFlights('it1', {}, user);
    expect(res.legs).toEqual([]);
    expect(res.message).toMatch(/at least two different cities/);
  });
});
