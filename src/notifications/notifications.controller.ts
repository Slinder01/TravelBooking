import {
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { ListNotificationsDto } from './dtos/list-notifications.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user/current-user.decorator';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

@ApiTags('Notifications')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List current user notifications and unread count (GEN-01)' })
  @ApiOkResponse({ description: 'Notifications list and unread badge count' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  listMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListNotificationsDto,
  ) {
    return this.notificationsService.findForUser(user.id, query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Get unread notification count for current user (GEN-01)' })
  @ApiOkResponse({ description: 'Unread notification count returned' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  unreadCount(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.getUnreadCount(user.id);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Mark all unread notifications as read for current user (GEN-01)' })
  @ApiOkResponse({ description: 'All unread notifications marked read' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.markAllAsRead(user.id);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark a single notification as read (GEN-01)' })
  @ApiOkResponse({ description: 'Notification marked as read' })
  @ApiBadRequestResponse({ description: 'Invalid notification ID format' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Cannot mark another user notification as read' })
  @ApiNotFoundResponse({ description: 'Notification not found' })
  markOneRead(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.notificationsService.markAsRead(id, user.id);
  }
}
