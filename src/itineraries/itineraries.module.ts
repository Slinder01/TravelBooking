import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Itinerary, ItinerarySchema } from './schemas/itinerary.schema';
import { ItinerariesService } from './itineraries.service';
import { ItinerariesController } from './itineraries.controller';
import { ActivitiesController } from './activities.controller';
import { FxService } from './fx.service';
import { UploadsModule } from '../uploads/uploads.module';
import { ItineraryTravelSearchService } from './itinerary-travel-search.service';
import { HotelModule } from '../hotels/hotel.module';
import { FlightsModule } from '../flights/flights.module';
import { AirportsModule } from '../airports/airports.module';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Itinerary.name, schema: ItinerarySchema }]),
    UploadsModule,
    HotelModule,
    FlightsModule,
    AirportsModule,
  ],
  controllers: [ItinerariesController, ActivitiesController],
  providers: [ItinerariesService, FxService, ItineraryTravelSearchService],
  exports: [ItinerariesService, FxService],
})
export class ItinerariesModule {}
