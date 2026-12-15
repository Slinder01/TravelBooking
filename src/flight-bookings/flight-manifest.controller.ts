import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { FlightBookingsService } from './flight-bookings.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles/roles.guard';
import { Roles } from '../common/decorators/roles/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user/current-user.decorator';
import { UserRole } from '../users/users-role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

@ApiTags('Flights')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.AIRLINE_MODERATOR, UserRole.ADMINISTRATOR)
@Controller('flights')
export class FlightManifestController {
  constructor(
    private readonly flightBookingsService: FlightBookingsService,
  ) {}

  @Get(':id/bookings')
  @ApiOperation({
    summary: 'List bookings for a flight (FLT-29, GEN-05)',
    description:
      'Airline moderators can view confirmed, cancelled, completed, and pending bookings only for flights belonging to their assigned airline. Supports optional status filter and page/limit pagination.',
  })
  @ApiQuery({ name: 'status', required: false, description: 'Optional booking status filter' })
  @ApiQuery({ name: 'page', required: false, description: 'Optional 1-based page number' })
  @ApiQuery({ name: 'limit', required: false, description: 'Optional page size (default 10)' })
  @ApiOkResponse({ description: 'Bookings associated with the flight' })
  @ApiBadRequestResponse({ description: 'Invalid flight ID format or filter' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Only assigned airline moderator or administrator authorized',
  })
  @ApiNotFoundResponse({ description: 'Flight not found' })
  getFlightBookings(
    @Param('id') id: string,
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query('status') status?: string | string[],
    @Query('page') page?: string | string[],
    @Query('limit') limit?: string | string[],
  ) {
    if (Array.isArray(status) || Array.isArray(page) || Array.isArray(limit)) {
      throw new BadRequestException('Query parameters must be single values');
    }
    const parsedPage = page !== undefined && page !== '' ? Number(page) : undefined;
    const parsedLimit = limit !== undefined && limit !== '' ? Number(limit) : undefined;
    return this.flightBookingsService.getFlightBookings(
      id,
      currentUser,
      status,
      parsedPage,
      parsedLimit,
    );
  }

  @Get(':id/passengers/export')
  @ApiOperation({
    summary: 'Export confirmed passenger manifest for a flight (FLT-29)',
    description:
      'Returns confirmed passenger manifest in JSON (default) or downloadable CSV format.',
  })
  @ApiQuery({
    name: 'format',
    required: false,
    enum: ['json', 'csv'],
    description: 'Export format: json (default) or csv',
  })
  @ApiOkResponse({ description: 'Passenger manifest exported' })
  @ApiBadRequestResponse({ description: 'Invalid flight ID format' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Only assigned airline moderator or administrator authorized',
  })
  @ApiNotFoundResponse({ description: 'Flight not found' })
  async exportPassengers(
    @Param('id') id: string,
    @Query('format') format: string | string[] = 'json',
    @CurrentUser() currentUser: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (Array.isArray(format)) {
      throw new BadRequestException('Query parameter "format" must be a single value');
    }

    const rawFormat = (format || 'json').trim().toLowerCase();
    if (rawFormat !== 'json' && rawFormat !== 'csv') {
      throw new BadRequestException(
        `Invalid export format '${format}'. Supported formats: json, csv`,
      );
    }
    const normalized: 'json' | 'csv' = rawFormat;

    const result = await this.flightBookingsService.exportFlightPassengers(
      id,
      normalized,
      currentUser,
    );

    if (normalized === 'csv' && 'data' in result) {
      const safeFilename = (result.filename ?? 'passengers.csv').replace(
        /[^A-Za-z0-9._-]/g,
        '_',
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeFilename}"`,
      );
      return result.data;
    }

    return result;
  }
}
