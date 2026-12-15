import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Hotel, HotelDocument } from '../hotels/schemas/hotel.schema';
import { Model, Types } from 'mongoose';
import { Review, ReviewDocument } from '../hotels/schemas/review.schema';
import { Booking } from '../hotels/schemas/booking.schema';
import { User } from '../users/schemas/user.schema';
import { UserRole } from '../users/users-role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReplyReviewDto } from './dto/reply-review.dto';

const MAX_REPLY_LENGTH = 1000;

@Injectable()
export class ReviewService {
  constructor(
    @InjectModel(Hotel.name) private hotels: Model<Hotel>,
    @InjectModel(Review.name) private reviewModel: Model<Review>,
    @InjectModel(Booking.name) private bookingModel: Model<Booking>,
    @Optional() @InjectModel(User.name) private userModel?: Model<User>,
  ) {}

  async createReview(bookingId: string, userId: string, dto: CreateReviewDto): Promise<Review> {
    if (!Types.ObjectId.isValid(bookingId)) {
      throw new NotFoundException('Booking not found');
    }

    const booking = await this.bookingModel.findOne({ _id: bookingId, userId }).exec();
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    const normalizedStatus = booking.status.toUpperCase();
    const checkOutDate = new Date(booking.checkOutDate);
    const isCompletedOrCheckedOut =
      normalizedStatus === 'COMPLETED' ||
      (normalizedStatus === 'CONFIRMED' &&
        !Number.isNaN(checkOutDate.getTime()) &&
        new Date() >= checkOutDate);

    if (!isCompletedOrCheckedOut) {
      throw new BadRequestException('You can only review a completed stay');
    }

    const existingReview = await this.reviewModel.findOne({ bookingId }).exec();
    if (existingReview) {
      throw new BadRequestException('You have already reviewed this booking');
    }

    const review = new this.reviewModel({
      userId,
      hotelId: booking.hotelId,
      bookingId,
      rating: dto.rating,
      comment: dto.comment,
    });

    try {
      await review.save();
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        throw new BadRequestException('You have already reviewed this booking');
      }
      throw error;
    }
    await this.recalculate(review.hotelId);
    return review;
  }

  async updateReview(reviewId: string, userId: string, dto: CreateReviewDto): Promise<Review> {
    if (!Types.ObjectId.isValid(reviewId)) {
      throw new NotFoundException('Review not found');
    }

    const review = await this.reviewModel.findById(reviewId).exec();
    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (review.userId.toString() !== userId) {
      throw new ForbiddenException('You can only edit your own reviews');
    }

    review.rating = dto.rating ?? review.rating;
    review.comment = dto.comment ?? review.comment;
    await review.save();
    await this.recalculate(review.hotelId);
    return review;
  }

  async deleteReview(reviewId: string, userId: string): Promise<{ message: string }> {
    if (!Types.ObjectId.isValid(reviewId)) {
      throw new NotFoundException('Review not found');
    }

    const review = await this.reviewModel.findById(reviewId).exec();
    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (review.userId.toString() !== userId) {
      throw new ForbiddenException('You can only delete your own reviews');
    }

    await this.reviewModel.deleteOne({ _id: reviewId });
    await this.recalculate(review.hotelId);
    return { message: 'Review deleted successfully' };
  }

  async adminDeleteReview(reviewId: string): Promise<{ message: string }> {
    if (!Types.ObjectId.isValid(reviewId)) {
      throw new NotFoundException('Review not found');
    }

    const review = await this.reviewModel.findById(reviewId).exec();
    if (!review) throw new NotFoundException('Review not found');
    await this.reviewModel.deleteOne({ _id: reviewId }).exec();
    await this.recalculate(review.hotelId);
    return { message: 'Review deleted successfully' };
  }

  async recalculate(hotelId: Types.ObjectId) {
    const [stats] = await this.reviewModel.aggregate([
      { $match: { hotelId, isHidden: { $ne: true } } },
      { $group: { _id: null, count: { $sum: 1 }, rating: { $avg: '$rating' } } },
    ]);
    await this.hotels.updateOne({ _id: hotelId }, {
      reviewCount: stats?.count ?? 0, averageRating: Number((stats?.rating ?? 0).toFixed(1)),
    });
  }

  async getHotelReviews(hotelId: string): Promise<Review[]> {
    if (!Types.ObjectId.isValid(hotelId)) {
      throw new NotFoundException('Hotel not found');
    }

    return (this.reviewModel.find({ hotelId, isHidden: { $ne: true } })
      .populate('userId', 'name')
      .sort({ createdAt: -1 })
      .exec()) as unknown as Review[];
  }

  private validateReplyText(rawText: unknown): string {
    if (typeof rawText !== 'string') {
      throw new BadRequestException('Reply text is required');
    }
    const trimmed = rawText.trim();
    if (trimmed.length === 0) {
      throw new BadRequestException('Reply text cannot be empty');
    }
    if (trimmed.length > MAX_REPLY_LENGTH) {
      throw new BadRequestException(
        `Reply text must be at most ${MAX_REPLY_LENGTH} characters`,
      );
    }
    return trimmed;
  }

  private async loadAuthorizedReviewForReply(
    reviewId: string,
    user: AuthenticatedUser,
  ): Promise<{ review: ReviewDocument; hotel: HotelDocument }> {
    if (!Types.ObjectId.isValid(reviewId)) {
      throw new NotFoundException('Review not found');
    }

    const review = (await this.reviewModel.findById(reviewId).exec()) as ReviewDocument | null;
    if (!review || review.isHidden === true) {
      throw new NotFoundException('Review not found');
    }

    const hotel = (await this.hotels.findById(review.hotelId).exec()) as HotelDocument | null;
    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    const isAdmin = user.role === UserRole.ADMINISTRATOR;
    const matchesHotelModerator =
      hotel.moderatorId != null && String(hotel.moderatorId) === String(user.id);
    const matchesUserHotel =
      Boolean(user.hotelId) && String(user.hotelId) === String(hotel._id);

    if (!isAdmin && !matchesHotelModerator && !matchesUserHotel) {
      throw new ForbiddenException(
        'You can only reply to reviews for your assigned hotel',
      );
    }

    return { review, hotel };
  }

  private async resolveModeratorName(
    user: AuthenticatedUser,
    hotel: HotelDocument,
  ): Promise<string> {
    if (this.userModel && Types.ObjectId.isValid(user.id)) {
      const dbUser = await this.userModel
        .findById(user.id)
        .select('name')
        .lean()
        .exec();
      const name = (dbUser as { name?: string } | null)?.name?.trim();
      if (name) return name;
    }
    return hotel.name?.trim() || 'Hotel Management';
  }

  async replyToReview(
    reviewId: string,
    user: AuthenticatedUser,
    dto: ReplyReviewDto,
  ): Promise<Review> {
    const trimmedText = this.validateReplyText(dto?.text);
    const { review, hotel } = await this.loadAuthorizedReviewForReply(reviewId, user);

    if (review.moderatorReply?.text) {
      throw new ConflictException('A moderator reply already exists for this review');
    }

    const moderatorName = await this.resolveModeratorName(user, hotel);
    review.moderatorReply = {
      text: trimmedText,
      moderatorId: new Types.ObjectId(user.id),
      moderatorName,
      repliedAt: new Date(),
    };

    await review.save();
    return review;
  }

  async updateReply(
    reviewId: string,
    user: AuthenticatedUser,
    dto: ReplyReviewDto,
  ): Promise<Review> {
    const trimmedText = this.validateReplyText(dto?.text);
    const { review, hotel } = await this.loadAuthorizedReviewForReply(reviewId, user);

    if (!review.moderatorReply?.text) {
      throw new NotFoundException('No moderator reply exists for this review');
    }

    const moderatorName = await this.resolveModeratorName(user, hotel);
    review.moderatorReply = {
      text: trimmedText,
      moderatorId: new Types.ObjectId(user.id),
      moderatorName,
      repliedAt: review.moderatorReply.repliedAt ?? new Date(),
      updatedAt: new Date(),
    };

    await review.save();
    return review;
  }

  async deleteReply(
    reviewId: string,
    user: AuthenticatedUser,
  ): Promise<Review> {
    const { review } = await this.loadAuthorizedReviewForReply(reviewId, user);

    if (!review.moderatorReply?.text) {
      throw new NotFoundException('No moderator reply exists for this review');
    }

    review.moderatorReply = null;
    await review.save();
    return review;
  }
}
