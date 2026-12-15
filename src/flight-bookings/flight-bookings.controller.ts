import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { FlightBookingsService } from './flight-bookings.service';
import { CreateHoldDto } from './dtos/create-hold.dto';
import { CreateFlightBookingDto } from './dtos/create-flight-booking.dto';
import { UpdateFlightBookingDto } from './dtos/update-flight-booking.dto';
import { CancelFlightBookingDto } from './dtos/cancel-flight-booking.dto';
import { SelectSeatsDto } from './dtos/select-seats.dto';
import { ChangeFlightDto } from './dtos/change-flight.dto';
import { FlightBookingStatus } from './schemas/flight-booking.schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/jwt-auth/optional-jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user/current-user.decorator';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { UserRole } from '../users/users-role.enum';
import { RefundsService } from '../payments/refunds.service';

@ApiTags('Flight Bookings')
@ApiCookieAuth('access_token')
@UseGuards(OptionalJwtAuthGuard)
@Controller('flight-bookings')
export class FlightBookingsController {
  constructor(
    private readonly flightBookingsService: FlightBookingsService,
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}

  private getRefundsService(): RefundsService | null {
    if (!this.moduleRef) {
      return null;
    }
    try {
      return this.moduleRef.get(RefundsService, { strict: false });
    } catch {
      return null;
    }
  }

  @Post('hold')
  @ApiOperation({
    summary: 'Acquire a temporary concurrency-safe seat hold (FLT-22)',
    description:
      'Atomically reserves cabin seats for 10 minutes while releasing expired holds. Prevents overselling under concurrent requests.',
  })
  @ApiCreatedResponse({
    description: 'Seat hold acquired; returns PENDING_PAYMENT booking with holdExpiresAt timestamp',
  })
  @ApiBadRequestResponse({
    description: 'Invalid flight/cabin input, past departure, or invalid round-trip times',
  })
  @ApiConflictResponse({
    description: 'Insufficient available seats in the requested cabin',
  })
  @ApiNotFoundResponse({ description: 'Flight not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Registered account required' })
  createHold(
    @Body() dto: CreateHoldDto,
    @CurrentUser() currentUser?: AuthenticatedUser,
  ) {
    return this.flightBookingsService.createHold(dto, currentUser);
  }

  @Post()
  @ApiOperation({
    summary: 'Submit passenger & extra baggage details for a held booking (FLT-19, FLT-21)',
    description:
      'Validates passenger count against the active hold, calculates extra baggage fees from the airline policy snapshot, generates a booking reference, and sets status to PENDING_PAYMENT.',
  })
  @ApiCreatedResponse({
    description: 'Booking details saved and prepared for payment',
  })
  @ApiBadRequestResponse({
    description: 'Hold expired, passenger count mismatch, or invalid input',
  })
  @ApiForbiddenResponse({ description: 'Not the owner of the hold' })
  @ApiNotFoundResponse({ description: 'Seat hold not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  createBooking(
    @Body() dto: CreateFlightBookingDto,
    @CurrentUser() currentUser?: AuthenticatedUser,
  ) {
    return this.flightBookingsService.createBooking(dto, currentUser);
  }

  @Patch(':id/seat')
  @ApiOperation({
    summary: 'Select or change cabin seats for passengers on a booking (FLT-28)',
    description:
      'Atomically assigns, swaps, or clears seat numbers on PENDING_PAYMENT or CONFIRMED bookings using concurrency-safe flight inventory checks and optimistic CAS updates.',
  })
  @ApiOkResponse({ description: 'Seat assignments updated on booking' })
  @ApiBadRequestResponse({
    description:
      'Invalid seat code, infant seat assignment, empty passenger manifest, expired hold, or departed flight',
  })
  @ApiConflictResponse({
    description: 'Seat already taken or concurrent booking update conflict',
  })
  @ApiForbiddenResponse({ description: 'Not the owner of the booking' })
  @ApiNotFoundResponse({ description: 'Flight booking or flight not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  selectSeats(
    @Param('id') id: string,
    @Body() dto: SelectSeatsDto,
    @CurrentUser() currentUser?: AuthenticatedUser,
  ) {
    return this.flightBookingsService.selectSeats(id, dto, currentUser);
  }

  @Get(':id/change-options')
  @ApiOperation({
    summary: 'List eligible alternative flights for changing a confirmed booking (FLT-27)',
    description:
      'Returns scheduled flights on the same airline, route, and cabin class with sufficient seats and computed fare differences.',
  })
  @ApiQuery({
    name: 'date',
    required: false,
    description: 'Target outbound departure date (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'returnDate',
    required: false,
    description: 'Target return departure date for round-trip bookings (YYYY-MM-DD)',
  })
  @ApiOkResponse({ description: 'Eligible flight change options and fare differences' })
  @ApiBadRequestResponse({ description: 'Invalid date, booking not confirmed, or already departed' })
  @ApiForbiddenResponse({ description: 'Not the owner of the booking' })
  @ApiNotFoundResponse({ description: 'Flight booking not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  getChangeOptions(
    @Param('id') id: string,
    @Query('date') date?: string | string[],
    @Query('returnDate') returnDate?: string | string[],
    @CurrentUser() currentUser?: AuthenticatedUser,
  ) {
    if (Array.isArray(date)) {
      throw new BadRequestException('Query parameter "date" must be a single value');
    }
    if (Array.isArray(returnDate)) {
      throw new BadRequestException('Query parameter "returnDate" must be a single value');
    }
    return this.flightBookingsService.getChangeOptions(
      id,
      { date, returnDate },
      currentUser,
    );
  }

  @Patch(':id/change-flight')
  @ApiOperation({
    summary: 'Change flight date or flight on a confirmed booking (FLT-27)',
    description:
      'Commits immediately for same-price or cheaper flights (issuing multi-payment refund on fare drop), or creates a 10-minute target hold and Stripe PaymentIntent when fare difference is positive.',
  })
  @ApiOkResponse({
    description: 'Flight changed immediately, refunded, or pending fare-difference payment',
  })
  @ApiBadRequestResponse({
    description: 'Same flight, different route/airline, invalid round-trip ordering, or non-CONFIRMED booking',
  })
  @ApiConflictResponse({
    description: 'Insufficient seats or active pending flight change already exists',
  })
  @ApiForbiddenResponse({ description: 'Not the owner of the booking' })
  @ApiNotFoundResponse({ description: 'Booking or target flight not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  changeFlight(
    @Param('id') id: string,
    @Body() dto: ChangeFlightDto,
    @CurrentUser() currentUser?: AuthenticatedUser,
  ) {
    return this.flightBookingsService.changeFlight(id, dto, currentUser);
  }

  @Delete(':id/change-flight')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel an unpaid pending flight change (FLT-27)',
    description:
      'Releases held seats on the target flight(s), cancels the pending fare-difference PaymentIntent, and keeps the original confirmed flight intact.',
  })
  @ApiOkResponse({ description: 'Pending flight change cancelled' })
  @ApiForbiddenResponse({ description: 'Not the owner of the booking' })
  @ApiNotFoundResponse({ description: 'Flight booking not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  cancelPendingChange(
    @Param('id') id: string,
    @CurrentUser() currentUser?: AuthenticatedUser,
  ) {
    return this.flightBookingsService.cancelPendingChange(id, currentUser);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update passenger & extra baggage details on an active pending booking (FLT-19, FLT-21)',
    description:
      'Allows editing passengers and extra checked baggage while a booking is still PENDING_PAYMENT before payment clears, recalculating baggage fees and total price.',
  })
  @ApiOkResponse({
    description: 'Pending booking updated and price breakdown recalculated',
  })
  @ApiBadRequestResponse({
    description: 'Hold expired, booking already confirmed/cancelled, passenger count mismatch, or invalid input',
  })
  @ApiForbiddenResponse({ description: 'Not the owner of the booking' })
  @ApiNotFoundResponse({ description: 'Flight booking not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  updatePendingBooking(
    @Param('id') id: string,
    @Body() dto: UpdateFlightBookingDto,
    @CurrentUser() currentUser?: AuthenticatedUser,
  ) {
    return this.flightBookingsService.updatePendingBooking(id, dto, currentUser);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'List current user flight bookings (FLT-25)' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: FlightBookingStatus,
    description: 'Optional booking status filter',
  })
  @ApiOkResponse({ description: 'List of user flight bookings' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  findMyBookings(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query('status') status?: string | string[],
  ) {
    if (Array.isArray(status)) {
      throw new BadRequestException('Query parameter "status" must be a single value');
    }
    return this.flightBookingsService.findMyBookings(currentUser, status);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get flight booking details by ID (FLT-25)' })
  @ApiOkResponse({ description: 'Booking details' })
  @ApiBadRequestResponse({ description: 'Invalid booking ID format' })
  @ApiForbiddenResponse({ description: 'Not authorized to view this booking' })
  @ApiNotFoundResponse({ description: 'Flight booking not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  findOne(
    @Param('id') id: string,
    @CurrentUser() currentUser?: AuthenticatedUser,
  ) {
    return this.flightBookingsService.findOneById(id, currentUser);
  }

  @Get(':id/e-ticket')
  @ApiOperation({ summary: 'Retrieve e-ticket for a confirmed flight booking (FLT-23)' })
  @ApiOkResponse({ description: 'Structured e-ticket payload' })
  @ApiBadRequestResponse({ description: 'Booking is not confirmed or invalid ID' })
  @ApiForbiddenResponse({ description: 'Not authorized to access this e-ticket' })
  @ApiNotFoundResponse({ description: 'Flight booking not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  getETicket(
    @Param('id') id: string,
    @CurrentUser() currentUser?: AuthenticatedUser,
  ) {
    return this.flightBookingsService.getETicket(id, currentUser);
  }

  @Post(':id/release')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Release an unpaid pending seat hold (GEN-11, FLT-22)',
    description:
      'Transitions an unpaid PENDING_PAYMENT booking hold to EXPIRED and releases held seats atomically back to flight inventory.',
  })
  @ApiOkResponse({ description: 'Seat hold released and marked EXPIRED' })
  @ApiBadRequestResponse({ description: 'Only PENDING_PAYMENT holds can be released' })
  @ApiForbiddenResponse({ description: 'Not authorized to release this hold' })
  @ApiNotFoundResponse({ description: 'Flight booking not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  releaseHold(
    @Param('id') id: string,
    @CurrentUser() currentUser?: AuthenticatedUser,
  ) {
    return this.flightBookingsService.releaseHold(id, currentUser);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel a flight booking and calculate policy refund (FLT-26)',
    description:
      'Releases held or booked seats atomically back to flight inventory and computes refund amount based on the snapshotted airline cancellation policy.',
  })
  @ApiOkResponse({ description: 'Booking cancelled and refund amount computed' })
  @ApiBadRequestResponse({
    description: 'Booking already cancelled/expired or flight has already departed',
  })
  @ApiForbiddenResponse({ description: 'Not authorized to cancel this booking' })
  @ApiNotFoundResponse({ description: 'Flight booking not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async cancelBooking(
    @Param('id') id: string,
    @Body() dto: CancelFlightBookingDto,
    @CurrentUser() currentUser?: AuthenticatedUser,
  ) {
    const refundsService = this.getRefundsService();
    if (
      refundsService &&
      currentUser &&
      currentUser.role !== UserRole.ADMINISTRATOR
    ) {
      const result = await refundsService.processCancellation('flight', id, {
        id: currentUser.id,
        email: currentUser.email,
        role: currentUser.role,
      });

      const trimmedReason = dto?.reason?.trim();
      if (trimmedReason) {
        await this.flightBookingsService.updateCancellationReason(
          id,
          trimmedReason,
        );
      }

      if (
        result &&
        typeof result === 'object' &&
        'cancelled' in result &&
        'booking' in result
      ) {
        const booking = trimmedReason
          ? await this.flightBookingsService.findOneById(id, currentUser)
          : result.booking;
        return {
          booking,
          refundAmount: result.refundAmount,
          policyApplied: {
            freeCancellationHours:
              booking.policySnapshot?.freeCancellationHours ?? 24,
            refundPercentage: booking.policySnapshot?.refundPercentage ?? 0,
          },
          refund: result.refund ?? null,
        };
      }

      const booking = await this.flightBookingsService.findOneById(
        id,
        currentUser,
      );
      const refundDoc = result as {
        policyApplied?: {
          freeCancellationHours: number;
          refundPercentage: number;
        };
      };
      return {
        booking,
        refundAmount: booking.refundAmount ?? 0,
        policyApplied: refundDoc?.policyApplied ?? {
          freeCancellationHours:
            booking.policySnapshot?.freeCancellationHours ?? 24,
          refundPercentage: booking.policySnapshot?.refundPercentage ?? 0,
        },
        refund: result,
        refunds: booking.refundAmount ? await this.flightBookingsService.cancellationRefunds(id) : [result],
      };
    }

    return this.flightBookingsService.cancelBooking(id, dto, currentUser);
  }
}
