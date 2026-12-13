import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiCookieAuth,
} from '@nestjs/swagger';
import { ReviewService } from './review.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReplyReviewDto } from './dto/reply-review.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles/roles.guard';
import { Roles } from '../common/decorators/roles/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user/current-user.decorator';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { UserRole } from '../users/users-role.enum';

@ApiTags('Review')
@Controller()
export class ReviewController {
  constructor(private readonly reviewService: ReviewService) {}

  @Post('hotel-bookings/:id/review')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Submit a review for a completed hotel stay (HTL-23)' })
  @ApiResponse({ status: 201, description: 'Review successfully created.' })
  async createReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') bookingId: string,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewService.createReview(bookingId, user.id, dto);
  }

  @Patch('reviews/:id')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Update an existing hotel review (HTL-23)' })
  @ApiResponse({ status: 200, description: 'Review successfully updated.' })
  async updateReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') reviewId: string,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewService.updateReview(reviewId, user.id, dto);
  }

  @Delete('reviews/:id')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Delete a hotel review (HTL-23)' })
  @ApiResponse({ status: 200, description: 'Review successfully deleted.' })
  async deleteReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') reviewId: string,
  ) {
    return this.reviewService.deleteReview(reviewId, user.id);
  }

  @Get('hotels/:id/reviews')
  @ApiOperation({ summary: 'Get reviews and rating summary for a hotel (HTL-24)' })
  @ApiResponse({ status: 200, description: 'List of hotel reviews.' })
  async getHotelReviews(@Param('id') hotelId: string) {
    return this.reviewService.getHotelReviews(hotelId);
  }

  @Post('reviews/:id/reply')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Post a hotel moderator reply to a guest review (HTL-26)' })
  @ApiResponse({ status: 201, description: 'Moderator reply created.' })
  @ApiResponse({ status: 409, description: 'A reply already exists for this review.' })
  async replyToReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') reviewId: string,
    @Body() dto: ReplyReviewDto,
  ) {
    return this.reviewService.replyToReview(reviewId, user, dto);
  }

  @Patch('reviews/:id/reply')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Update a hotel moderator reply on a guest review (HTL-26)' })
  @ApiResponse({ status: 200, description: 'Moderator reply updated.' })
  async updateReply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') reviewId: string,
    @Body() dto: ReplyReviewDto,
  ) {
    return this.reviewService.updateReply(reviewId, user, dto);
  }

  @Delete('reviews/:id/reply')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Delete a hotel moderator reply from a guest review (HTL-26)' })
  @ApiResponse({ status: 200, description: 'Moderator reply deleted.' })
  async deleteReply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') reviewId: string,
  ) {
    return this.reviewService.deleteReply(reviewId, user);
  }
}
