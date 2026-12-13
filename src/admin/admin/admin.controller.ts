import {
  Controller,
  Get,
  Param,
  Post,
  Body,
  Query,
  UseGuards,
  Patch,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';

import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiBadRequestResponse,
  ApiCreatedResponse,
} from '@nestjs/swagger';

import { JwtAuthGuard } from '../../common/guards/jwt-auth/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles/roles.guard';

import { Roles } from '../../common/decorators/roles/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user/current-user.decorator';

import { UserRole } from '../../users/users-role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { AuthService } from '../../auth/auth.service';
import { UsersService } from '../../users/users.service';
import { AdminResetPasswordDto } from '../../auth/dtos/admin-reset-password.dto';
import { ListAccountsQueryDto } from './dtos/list-accounts-query.dto';
import { AirlinesService } from '../../airlines/airlines.service';
import { HotelService } from '../../hotels/hotel.service';
import { BookingService } from '../../bookings/booking.service';
import { CreateModeratorDto } from './dtos/create-moderator.dto';
import { ListBookingsQueryDto } from './dtos/list-bookings-query.dto';
import { ListAuditLogsQueryDto } from './dtos/list-audit-logs-query.dto';
import { AuditLogService } from './audit-log.service';
import * as bcrypt from 'bcrypt';
import { FlightBookingsService } from '../../flight-bookings/flight-bookings.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { NotificationType } from '../../notifications/schemas/notification.schema';
import { MailService } from '../../mail/mail.service';
import { ConfigService } from '@nestjs/config';
import { AnalyticsQueryDto } from './dtos/analytics-query.dto';
import { AdminAnalyticsService } from './admin-analytics.service';

@ApiTags('Administration')
@ApiCookieAuth('access_token')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
    private readonly airlinesService: AirlinesService,
    private readonly hotelService: HotelService,
    private readonly bookingService: BookingService,
    private readonly auditLogService: AuditLogService,
    private readonly flightBookingsService: FlightBookingsService,
    @Optional() private readonly notificationsService?: NotificationsService,
    @Optional() private readonly mailService?: MailService,
    @Optional() private readonly configService?: ConfigService,
    @Optional() private readonly adminAnalyticsService?: AdminAnalyticsService,
  ) {}

  @Get('dashboard')
  @Roles(UserRole.ADMINISTRATOR)
  @ApiOperation({
    summary: 'Access the administrator dashboard',
  })
  @ApiOkResponse({
    description: 'Administrator access granted',
  })
  @ApiUnauthorizedResponse({
    description: 'User is not authenticated',
  })
  @ApiForbiddenResponse({
    description: 'User does not have administrator privileges',
  })
  getDashboard(
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return {
      message: 'Welcome to the admin dashboard',
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
    };
  }

  @Get('analytics')
  @Roles(UserRole.ADMINISTRATOR)
  @ApiOperation({ summary: 'Get cash-basis revenue and booking analytics (BON-01)' })
  @ApiOkResponse({ description: 'Revenue and booking analytics aggregated in EGP' })
  @ApiBadRequestResponse({ description: 'Invalid date range or query parameters' })
  @ApiUnauthorizedResponse({ description: 'User is not authenticated' })
  @ApiForbiddenResponse({ description: 'User does not have administrator privileges' })
  getAnalytics(@Query() query: AnalyticsQueryDto) {
    if (!this.adminAnalyticsService) {
      throw new BadRequestException('Analytics service is not available.');
    }
    return this.adminAnalyticsService.getAnalytics(query);
  }

  @Get(['users', 'accounts'])
  @Roles(UserRole.ADMINISTRATOR)
  @ApiOperation({ summary: 'List, search, and filter accounts' })
  @ApiOkResponse({ description: 'Paginated account list' })
  async listAccounts(
    @Query() query: ListAccountsQueryDto,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    const { items, total } = await this.usersService.listAccounts(query);
    await this.auditLogService.record({
      actorUserId: admin.id,
      action: 'ACCOUNTS_LISTED',
      targetType: 'account_collection',
      targetId: 'all',
      metadata: { page: query.page, limit: query.limit, role: query.role, status: query.status },
    });
    return {
      items: items.map((account) => ({
        id: account._id.toString(),
        name: account.name,
        email: account.email,
        role: account.role,
        status: account.isDeactivated
          ? 'DEACTIVATED'
          : account.isSuspended
            ? 'SUSPENDED'
            : 'ACTIVE',
        registeredAt: account.createdAt,
      })),
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    };
  }

  @Post('users/:userId/reset-password')
  @Roles(UserRole.ADMINISTRATOR)
  @ApiOperation({ summary: 'Reset a user or moderator password' })
  @ApiCreatedResponse({ description: 'Temporary password applied; user must change it on next login' })
  @ApiBadRequestResponse({ description: 'Invalid temporary password or target account role' })
  @ApiUnauthorizedResponse({ description: 'User is not authenticated' })
  @ApiForbiddenResponse({ description: 'User is not an administrator' })
  resetPassword(
    @Param('userId') userId: string,
    @Body() dto: AdminResetPasswordDto,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.authService.adminResetPassword(userId, dto.temporaryPassword).then(async (result) => {
      await this.auditLogService.record({
        actorUserId: admin.id,
        action: 'USER_PASSWORD_RESET',
        targetType: 'user',
        targetId: userId,
      });
      return result;
    });
  }

  @Post('moderators')
  @Roles(UserRole.ADMINISTRATOR)
  @ApiOperation({ summary: 'Create an airline or hotel moderator (ACC-13)' })
  @ApiCreatedResponse({ description: 'Moderator created; temporary password change is required at next login' })
  @ApiBadRequestResponse({ description: 'Invalid role, provider, or duplicate email' })
  async createModerator(
    @Body() dto: CreateModeratorDto,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    let providerName: string;
    if (dto.role === UserRole.AIRLINE_MODERATOR) {
      if (!dto.airlineId || dto.hotelId) throw new BadRequestException('Provide only airlineId for an airline moderator');
      const airline = await this.airlinesService.findById(dto.airlineId);
      providerName = airline?.name ?? 'your airline';
    } else {
      if (!dto.hotelId || dto.airlineId) throw new BadRequestException('Provide only hotelId for a hotel moderator');
      const hotel = await this.hotelService.findOne(dto.hotelId);
      providerName = (hotel as { name?: string })?.name ?? 'your hotel';
    }
    const moderator = await this.usersService.createModerator({
      name: dto.name.trim(),
      email: dto.email,
      password: await bcrypt.hash(dto.temporaryPassword, 12),
      role: dto.role,
      ...(dto.airlineId ? { airlineId: dto.airlineId as any } : {}),
      ...(dto.hotelId ? { hotelId: dto.hotelId as any } : {}),
    });
    await this.auditLogService.record({
      actorUserId: admin.id,
      action: 'MODERATOR_CREATED',
      targetType: 'user',
      targetId: moderator._id.toString(),
      metadata: {
        role: moderator.role,
        providerId: dto.airlineId ?? dto.hotelId,
      },
    });
    if (this.mailService) {
      const frontendUrl = (
        this.configService?.get<string>('FRONTEND_URL') ||
        process.env.FRONTEND_URL ||
        'http://localhost:3000'
      ).replace(/\/+$/, '');
      void this.mailService
        .sendModeratorInvitation({
          to: moderator.email,
          name: moderator.name,
          role: moderator.role as 'AIRLINE_MODERATOR' | 'HOTEL_MODERATOR',
          providerName,
          temporaryPassword: dto.temporaryPassword,
          loginUrl: `${frontendUrl}/login`,
        })
        .catch(() => undefined);
    }
    return {
      id: moderator._id.toString(),
      name: moderator.name,
      email: moderator.email,
      role: moderator.role,
      mustChangePassword: moderator.mustChangePassword,
    };
  }

  @Get('bookings')
  @Roles(UserRole.ADMINISTRATOR)
  @ApiOperation({ summary: 'List paginated hotel and flight bookings (ACC-17)' })
  @ApiOkResponse({ description: 'Paginated hotel and flight booking collections with user and service summaries' })
  async listBookings(
    @Query() query: ListBookingsQueryDto,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    if (query.from && query.to && query.from > query.to) {
      throw new BadRequestException('Start date must be on or before the end date.');
    }
    const empty = { items: [], total: 0 };
    const [hotel, flight] = await Promise.all([
      query.type === 'flight' ? empty : this.bookingService.listAllBookings(query),
      query.type === 'hotel' ? empty : this.flightBookingsService.listAllBookings(query),
    ]);
    await this.auditLogService.record({
      actorUserId: admin.id,
      action: 'BOOKINGS_LISTED',
      targetType: 'booking_collection',
      targetId: 'all',
      metadata: { page: query.page, limit: query.limit, status: query.status, type: query.type, from: query.from, to: query.to },
    });
    return {
      hotelBookings: hotel.items,
      flightBookings: flight.items,
      page: query.page,
      limit: query.limit,
      totals: { hotel: hotel.total, flight: flight.total },
    };
  }

  @Get('audit-logs')
  @Roles(UserRole.ADMINISTRATOR)
  @ApiOperation({ summary: 'List administrator audit events (GEN-07)' })
  @ApiOkResponse({ description: 'Paginated audit events, newest first' })
  async listAuditLogs(@Query() query: ListAuditLogsQueryDto) {
    const { items, total } = await this.auditLogService.list(query);
    return {
      items,
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    };
  }

  @Patch('accounts/:id/suspend')
  @Roles(UserRole.ADMINISTRATOR)
  @ApiOperation({ summary: 'Suspend a registered user or moderator' })
  @ApiOkResponse({ description: 'Account suspended and refresh session revoked' })
  @ApiBadRequestResponse({ description: 'Account role cannot be suspended' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Administrator privileges required' })
  suspendAccount(@Param('id') id: string, @CurrentUser() admin: AuthenticatedUser) {
    return this.usersService.setAccountSuspended(id, true).then(async (user) => {
      await this.auditLogService.record({
        actorUserId: admin.id,
        action: 'ACCOUNT_SUSPENDED',
        targetType: 'user',
        targetId: id,
        metadata: { role: user.role },
      });
      if (this.notificationsService) {
        await this.notificationsService.createNotification({
          userId: user._id.toString(),
          type: NotificationType.ACCOUNT_OR_PROVIDER_SUSPENSION,
          title: 'Account suspended',
          message:
            'Your account has been suspended by a platform administrator. Contact support for assistance.',
          entityType: 'account',
          entityId: user._id.toString(),
          linkUrl: '/account',
        });
      }
      return {
      id: user._id.toString(),
      status: 'SUSPENDED',
      };
    });
  }

  @Patch('accounts/:id/reactivate')
  @Roles(UserRole.ADMINISTRATOR)
  @ApiOperation({ summary: 'Reactivate a suspended user or moderator' })
  @ApiOkResponse({ description: 'Account reactivated' })
  @ApiBadRequestResponse({ description: 'Account role cannot be reactivated' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Administrator privileges required' })
  reactivateAccount(@Param('id') id: string, @CurrentUser() admin: AuthenticatedUser) {
    return this.usersService.setAccountSuspended(id, false).then(async (user) => {
      await this.auditLogService.record({
        actorUserId: admin.id,
        action: 'ACCOUNT_REACTIVATED',
        targetType: 'user',
        targetId: id,
        metadata: { role: user.role },
      });
      return {
      id: user._id.toString(),
      status: user.isDeactivated ? 'DEACTIVATED' : 'ACTIVE',
      };
    });
  }

  @Patch('providers/:type/:id/deactivate')
  @Roles(UserRole.ADMINISTRATOR)
  @ApiOperation({ summary: 'Deactivate an airline or hotel provider (ACC-15)' })
  @ApiOkResponse({ description: 'Provider deactivated and hidden from public listings' })
  @ApiBadRequestResponse({ description: 'Provider type is invalid or unsupported' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Administrator privileges required' })
  async deactivateProvider(
    @Param('type') type: string,
    @Param('id') id: string,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    if (type === 'hotel') {
      const hotel = await this.hotelService.setHotelActive(id, false);
      await this.auditLogService.record({ actorUserId: admin.id, action: 'PROVIDER_DEACTIVATED', targetType: 'hotel', targetId: id });
      await this.notifyProviderDeactivated('hotel', id, (hotel as any)?.name);
      return hotel;
    }
    if (type !== 'airline') {
      throw new NotFoundException(`Provider type '${type}' is not available in this backend`);
    }
    const airline = await this.airlinesService.update(id, { isActive: false }, admin);
    await this.auditLogService.record({ actorUserId: admin.id, action: 'PROVIDER_DEACTIVATED', targetType: 'airline', targetId: id });
    await this.notifyProviderDeactivated('airline', id, (airline as any)?.name);
    return airline;
  }

  private async notifyProviderDeactivated(
    type: 'airline' | 'hotel',
    providerId: string,
    providerName?: string,
  ): Promise<void> {
    if (
      !this.notificationsService ||
      typeof this.usersService.findUserIdsByProvider !== 'function'
    ) {
      return;
    }
    const userIds = await this.usersService.findUserIdsByProvider(type, providerId);
    if (userIds.length === 0) {
      return;
    }
    const label = providerName || (type === 'airline' ? 'your airline' : 'your hotel');
    await this.notificationsService.createManyForUsers(userIds, {
      type: NotificationType.ACCOUNT_OR_PROVIDER_SUSPENSION,
      title: `${type === 'airline' ? 'Airline' : 'Hotel'} deactivated`,
      message: `An administrator has deactivated ${label}. New public listings and bookings are paused.`,
      entityType: 'provider',
      entityId: providerId,
      linkUrl: type === 'airline' ? '/moderator/airline' : '/hotels/manage',
    });
  }

  @Patch('providers/:type/:id/reactivate')
  @Roles(UserRole.ADMINISTRATOR)
  @ApiOperation({ summary: 'Reactivate an airline or hotel provider (ACC-15)' })
  @ApiOkResponse({ description: 'Provider reactivated' })
  @ApiBadRequestResponse({ description: 'Provider type is invalid or unsupported' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Administrator privileges required' })
  async reactivateProvider(
    @Param('type') type: string,
    @Param('id') id: string,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    if (type === 'hotel') {
      const hotel = await this.hotelService.setHotelActive(id, true);
      await this.auditLogService.record({ actorUserId: admin.id, action: 'PROVIDER_REACTIVATED', targetType: 'hotel', targetId: id });
      return hotel;
    }
    if (type !== 'airline') {
      throw new NotFoundException(`Provider type '${type}' is not available in this backend`);
    }
    const airline = await this.airlinesService.update(id, { isActive: true }, admin);
    await this.auditLogService.record({ actorUserId: admin.id, action: 'PROVIDER_REACTIVATED', targetType: 'airline', targetId: id });
    return airline;
  }

}
