import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { User, UserSchema } from './schemas/user.schema';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { BookingModule } from '../bookings/booking.module';
import { FlightBookingsModule } from '../flight-bookings/flight-bookings.module';
import { ItinerariesModule } from '../itineraries/itineraries.module';

@Module({
  imports: [
    BookingModule,
    FlightBookingsModule,
    ItinerariesModule,
    MongooseModule.forFeature([
      {
        name: User.name,
        schema: UserSchema,
      },
    ]),
  ],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService, MongooseModule],
})
export class UsersModule {}
