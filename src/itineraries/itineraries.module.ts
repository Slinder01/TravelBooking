import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Itinerary, ItinerarySchema } from './schemas/itinerary.schema';
import { ItinerariesService } from './itineraries.service';
import { ItinerariesController } from './itineraries.controller';
import { ActivitiesController } from './activities.controller';
import { FxService } from './fx.service';
import { ItineraryPdfService } from './itinerary-pdf.service';
import { UploadsModule } from '../uploads/uploads.module';
import { ItineraryTravelSearchService } from './itinerary-travel-search.service';
import { HotelModule } from '../hotels/hotel.module';
import { FlightsModule } from '../flights/flights.module';
import { AirportsModule } from '../airports/airports.module';
import { FlightBooking, FlightBookingSchema } from '../flight-bookings/schemas/flight-booking.schema';
import { Booking, BookingSchema } from '../hotels/schemas/booking.schema';
import { Flight, FlightSchema } from '../flights/schemas/flight.schema';
import { Hotel, HotelSchema } from '../hotels/schemas/hotel.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Itinerary.name, schema: ItinerarySchema },
      { name: FlightBooking.name, schema: FlightBookingSchema },
      { name: Booking.name, schema: BookingSchema },
      { name: Flight.name, schema: FlightSchema },
      { name: Hotel.name, schema: HotelSchema },
    ]),
    UploadsModule,
    HotelModule,
    FlightsModule,
    AirportsModule,
  ],
  controllers: [ItinerariesController, ActivitiesController],
  providers: [ItinerariesService, FxService, ItineraryPdfService, ItineraryTravelSearchService],
  exports: [ItinerariesService, FxService],
})
export class ItinerariesModule {}
