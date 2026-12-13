import { jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { ReviewService } from './review.service';
import { ReviewController } from './review.controller';
import { ROLES_KEY } from '../common/decorators/roles/roles.decorator';
import { UserRole } from '../users/users-role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

type AnyFn = (...args: any[]) => any;

interface MockReviewDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  hotelId: Types.ObjectId;
  rating: number;
  comment: string;
  isHidden: boolean;
  moderatorReply: {
    text: string;
    moderatorId: Types.ObjectId;
    moderatorName: string;
    repliedAt: Date;
    updatedAt?: Date;
  } | null;
  save: jest.Mock<AnyFn>;
}

describe('HTL-26 Hotel Moderator Review Reply', () => {
  const hotelObjectId = new Types.ObjectId();
  const otherHotelObjectId = new Types.ObjectId();
  const modUserId = new Types.ObjectId().toString();
  const hotelAssignedModId = new Types.ObjectId().toString();
  const otherModUserId = new Types.ObjectId().toString();
  const adminUserId = new Types.ObjectId().toString();
  const reviewObjectId = new Types.ObjectId();
  const hiddenReviewObjectId = new Types.ObjectId();

  const reviewId = reviewObjectId.toString();
  const hiddenReviewId = hiddenReviewObjectId.toString();

  const modUser: AuthenticatedUser = {
    id: modUserId,
    email: 'mod@hotel.test',
    role: UserRole.HOTEL_MODERATOR,
    hotelId: hotelObjectId.toString(),
  };

  const hotelIdOnlyModUser: AuthenticatedUser = {
    id: hotelAssignedModId,
    email: 'co-mod@hotel.test',
    role: UserRole.HOTEL_MODERATOR,
    hotelId: hotelObjectId.toString(),
  };

  const otherHotelModUser: AuthenticatedUser = {
    id: otherModUserId,
    email: 'other@hotel.test',
    role: UserRole.HOTEL_MODERATOR,
    hotelId: otherHotelObjectId.toString(),
  };

  const adminUser: AuthenticatedUser = {
    id: adminUserId,
    email: 'admin@voya.test',
    role: UserRole.ADMINISTRATOR,
  };

  let reviewStore: Map<string, MockReviewDoc>;
  let hotelStore: Map<string, any>;
  let userStore: Map<string, { _id: Types.ObjectId; name: string }>;
  let reviewModel: Record<string, jest.Mock<AnyFn>>;
  let hotelModel: Record<string, jest.Mock<AnyFn>>;
  let bookingModel: Record<string, jest.Mock<AnyFn>>;
  let userModel: Record<string, jest.Mock<AnyFn>>;
  let service: ReviewService;

  beforeEach(() => {
    const baseReview: MockReviewDoc = {
      _id: reviewObjectId,
      userId: new Types.ObjectId(),
      hotelId: hotelObjectId,
      rating: 5,
      comment: 'Wonderful stay overlooking the Nile.',
      isHidden: false,
      moderatorReply: null,
      save: jest.fn<AnyFn>().mockImplementation(async function (this: MockReviewDoc) {
        return this;
      }),
    };

    const hiddenReview: MockReviewDoc = {
      _id: hiddenReviewObjectId,
      userId: new Types.ObjectId(),
      hotelId: hotelObjectId,
      rating: 1,
      comment: 'Hidden review',
      isHidden: true,
      moderatorReply: null,
      save: jest.fn<AnyFn>().mockImplementation(async function (this: MockReviewDoc) {
        return this;
      }),
    };

    reviewStore = new Map([
      [reviewId, baseReview],
      [hiddenReviewId, hiddenReview],
    ]);

    hotelStore = new Map([
      [
        hotelObjectId.toString(),
        {
          _id: hotelObjectId,
          name: 'The Nile Grand',
          moderatorId: new Types.ObjectId(modUserId),
        },
      ],
    ]);

    userStore = new Map([
      [modUserId, { _id: new Types.ObjectId(modUserId), name: 'Nadia Hassan' }],
      [adminUserId, { _id: new Types.ObjectId(adminUserId), name: 'Voya Admin' }],
    ]);

    reviewModel = {
      findById: jest.fn<AnyFn>().mockImplementation((id: string) => ({
        exec: jest.fn<AnyFn>().mockResolvedValue(reviewStore.get(String(id)) ?? null),
      })),
    };

    hotelModel = {
      findById: jest.fn<AnyFn>().mockImplementation((id: Types.ObjectId | string) => ({
        exec: jest.fn<AnyFn>().mockResolvedValue(hotelStore.get(String(id)) ?? null),
      })),
    };

    bookingModel = {};

    userModel = {
      findById: jest.fn<AnyFn>().mockImplementation((id: string) => ({
        select: jest.fn<AnyFn>().mockReturnValue({
          lean: jest.fn<AnyFn>().mockReturnValue({
            exec: jest.fn<AnyFn>().mockResolvedValue(userStore.get(String(id)) ?? null),
          }),
        }),
      })),
    };

    service = new ReviewService(
      hotelModel as any,
      reviewModel as any,
      bookingModel as any,
      userModel as any,
    );
  });

  it('allows assigned hotel moderator to create (201), edit, and delete a reply, and rejects duplicate POST with 409', async () => {
    const created = await service.replyToReview(reviewId, modUser, {
      text: '  Thank you for staying.  ',
    });
    expect(created.moderatorReply?.text).toBe('Thank you for staying.');
    expect(created.moderatorReply?.moderatorName).toBe('Nadia Hassan');
    expect(String(created.moderatorReply?.moderatorId)).toBe(modUserId);
    expect(created.moderatorReply?.repliedAt).toBeInstanceOf(Date);
    expect(created.moderatorReply?.updatedAt).toBeUndefined();

    await expect(
      service.replyToReview(reviewId, modUser, { text: 'Dup' }),
    ).rejects.toThrow(ConflictException);

    const originalRepliedAt = created.moderatorReply!.repliedAt;
    const updated = await service.updateReply(reviewId, modUser, {
      text: 'Thank you for staying with us again.',
    });
    expect(updated.moderatorReply?.text).toBe('Thank you for staying with us again.');
    expect(updated.moderatorReply?.repliedAt).toEqual(originalRepliedAt);
    expect(updated.moderatorReply?.updatedAt).toBeInstanceOf(Date);

    const deleted = await service.deleteReply(reviewId, modUser);
    expect(deleted.moderatorReply).toBeNull();
  });

  it('rejects another hotel moderator with 403, malformed id with 404, hidden review with 404, and blank or >1000-char text with 400', async () => {
    await expect(
      service.replyToReview(reviewId, otherHotelModUser, { text: 'Nope' }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.replyToReview('not-an-id', modUser, { text: 'Nope' }),
    ).rejects.toThrow(NotFoundException);

    await expect(
      service.replyToReview(new Types.ObjectId().toString(), modUser, { text: 'Nope' }),
    ).rejects.toThrow(NotFoundException);

    await expect(
      service.replyToReview(hiddenReviewId, modUser, { text: 'Nope' }),
    ).rejects.toThrow(NotFoundException);

    await expect(
      service.replyToReview(reviewId, modUser, { text: '   ' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.replyToReview(reviewId, modUser, { text: 'a'.repeat(1001) }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects PATCH and DELETE with 404 when no reply exists yet', async () => {
    await expect(
      service.updateReply(reviewId, modUser, { text: 'Updated text' }),
    ).rejects.toThrow(NotFoundException);

    await expect(
      service.deleteReply(reviewId, modUser),
    ).rejects.toThrow(NotFoundException);
  });

  it('allows ADMINISTRATOR and hotelId-matched moderator, falling back to hotel name without leaking email', async () => {
    const byCoMod = await service.replyToReview(reviewId, hotelIdOnlyModUser, {
      text: 'We appreciate your visit.',
    });
    expect(byCoMod.moderatorReply?.moderatorName).toBe('The Nile Grand');
    expect(byCoMod.moderatorReply?.moderatorName).not.toContain('@');

    const editedByAdmin = await service.updateReply(reviewId, adminUser, {
      text: 'Edited by platform admin.',
    });
    expect(editedByAdmin.moderatorReply?.text).toBe('Edited by platform admin.');
    expect(editedByAdmin.moderatorReply?.moderatorName).toBe('Voya Admin');

    const deletedByAdmin = await service.deleteReply(reviewId, adminUser);
    expect(deletedByAdmin.moderatorReply).toBeNull();
  });

  it('registers HOTEL_MODERATOR and ADMINISTRATOR roles on reply controller endpoints', () => {
    const postRoles = Reflect.getMetadata(ROLES_KEY, ReviewController.prototype.replyToReview);
    const patchRoles = Reflect.getMetadata(ROLES_KEY, ReviewController.prototype.updateReply);
    const deleteRoles = Reflect.getMetadata(ROLES_KEY, ReviewController.prototype.deleteReply);

    for (const roles of [postRoles, patchRoles, deleteRoles]) {
      expect(roles).toEqual(
        expect.arrayContaining([UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR]),
      );
      expect(roles).toHaveLength(2);
    }
  });
});
