import { Module } from '@nestjs/common';
import { ItinerariesModule } from '../../itineraries/itineraries.module';
import { ReportsController, ReportSchema } from './reports.controller';
import { AdminController } from './admin.controller';
import { RolesGuard } from '../../common/guards/roles/roles.guard';
import { AuthModule } from '../../auth/auth.module';
import { UsersModule } from '../../users/users.module';
import { AirlinesModule } from '../../airlines/airlines.module';
import { HotelModule } from '../../hotels/hotel.module';
import { BookingModule } from '../../bookings/booking.module';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditLog, AuditLogSchema } from './schemas/audit-log.schema';
import { AuditLogService } from './audit-log.service';
import { AdminSeederService } from './admin-seeder.service';
import { AdminAnalyticsService } from './admin-analytics.service';
import { FlightBookingsModule } from '../../flight-bookings/flight-bookings.module';
import { BlogModule } from '../../blog/blog.module';
import { ReviewModule } from '../../reviews/review.module';
import { Payment, PaymentSchema } from '../../payments/schemas/payment.schema';
import { Refund, RefundSchema } from '../../payments/schemas/refund.schema';
import { FlightBooking, FlightBookingSchema } from '../../flight-bookings/schemas/flight-booking.schema';
import { Booking, BookingSchema } from '../../hotels/schemas/booking.schema';
import { Flight, FlightSchema } from '../../flights/schemas/flight.schema';
import { Airline, AirlineSchema } from '../../airlines/schemas/airline.schema';
import { Hotel, HotelSchema } from '../../hotels/schemas/hotel.schema';

@Module({
  imports: [
    AuthModule,
    UsersModule,
    AirlinesModule,
    HotelModule,
    BookingModule,
    FlightBookingsModule,
    BlogModule,
    ItinerariesModule,
    ReviewModule,
    MongooseModule.forFeature([
      { name: 'Report', schema: ReportSchema },
      { name: AuditLog.name, schema: AuditLogSchema },
      { name: Payment.name, schema: PaymentSchema },
      { name: Refund.name, schema: RefundSchema },
      { name: FlightBooking.name, schema: FlightBookingSchema },
      { name: Booking.name, schema: BookingSchema },
      { name: Flight.name, schema: FlightSchema },
      { name: Airline.name, schema: AirlineSchema },
      { name: Hotel.name, schema: HotelSchema },
    ]),
  ],
  controllers: [AdminController, ReportsController],
  providers: [RolesGuard, AdminSeederService, AuditLogService, AdminAnalyticsService],
})
export class AdminModule {}
