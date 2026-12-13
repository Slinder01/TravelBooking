import { jest } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Types } from 'mongoose';
import { AttachItineraryDto } from './dtos/attach-itinerary.dto';
import { CreatePostDto } from './dtos/create-post.dto';
import { UpdatePostDto } from './dtos/update-post.dto';
import { PostsService, type Viewer } from './posts.service';
import { PostStatus } from './schemas/post.schema';
import { UserRole } from '../users/users-role.enum';

type AnyFn = (...args: any[]) => any;

interface MockPostDoc {
  _id: Types.ObjectId;
  author: Types.ObjectId | { _id: Types.ObjectId; name: string; createdAt?: Date };
  title: string;
  body: string;
  tags: string[];
  images: Array<{ _id: Types.ObjectId; url: string; filename: string }>;
  status: PostStatus;
  isHidden: boolean;
  likeCount: number;
  commentCount: number;
  itineraryId: Types.ObjectId | null;
  publishedAt?: Date;
  save: jest.Mock<AnyFn>;
}

interface MockItineraryDoc {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  title: string;
  country: string;
  countries?: string[];
  startDate: Date;
  days: Array<{ dayNumber: number; city: string }>;
  visibility: 'public' | 'private';
  isHidden: boolean;
  ownerDeactivated: boolean;
  linkedBookings?: Array<{ bookingReference: string }>;
}

describe('BLG-13 Attach Itinerary to Blog Post', () => {
  const authorObjectId = new Types.ObjectId();
  const otherUserObjectId = new Types.ObjectId();
  const deactivatedOwnerObjectId = new Types.ObjectId();
  const adminUserObjectId = new Types.ObjectId();

  const authorId = authorObjectId.toString();
  const otherUserId = otherUserObjectId.toString();
  const adminUserId = adminUserObjectId.toString();

  const authorViewer: Viewer = { id: authorId, role: UserRole.REGISTERED_USER };
  const otherViewer: Viewer = { id: otherUserId, role: UserRole.REGISTERED_USER };
  const adminViewer: Viewer = { id: adminUserId, role: UserRole.ADMINISTRATOR };

  const postObjectId = new Types.ObjectId();
  const postId = postObjectId.toString();

  const myPublicObjectId = new Types.ObjectId();
  const myPrivateObjectId = new Types.ObjectId();
  const otherPublicObjectId = new Types.ObjectId();
  const otherPrivateObjectId = new Types.ObjectId();
  const hiddenItineraryObjectId = new Types.ObjectId();
  const deactivatedItineraryObjectId = new Types.ObjectId();
  const missingItineraryObjectId = new Types.ObjectId();

  const myPublicId = myPublicObjectId.toString();
  const myPrivateId = myPrivateObjectId.toString();
  const otherPublicId = otherPublicObjectId.toString();
  const otherPrivateId = otherPrivateObjectId.toString();
  const hiddenItineraryId = hiddenItineraryObjectId.toString();
  const deactivatedItineraryId = deactivatedItineraryObjectId.toString();
  const missingItineraryId = missingItineraryObjectId.toString();

  let postStore: Map<string, MockPostDoc>;
  let itineraryStore: Map<string, MockItineraryDoc>;
  let findMineSelectedFields: string | undefined;

  let postModel: Record<string, jest.Mock<AnyFn>>;
  let commentModel: Record<string, jest.Mock<AnyFn>>;
  let likeModel: Record<string, jest.Mock<AnyFn>>;
  let itineraryModel: Record<string, jest.Mock<AnyFn>>;
  let uploadsService: Record<string, jest.Mock<AnyFn>>;
  let postsService: PostsService;

  const makePostDoc = (overrides: Partial<MockPostDoc> = {}): MockPostDoc => {
    const doc: MockPostDoc = {
      _id: overrides._id ?? new Types.ObjectId(),
      author: overrides.author ?? authorObjectId,
      title: overrides.title ?? 'Three Days in Cairo',
      body: overrides.body ?? 'A wonderful walk through historic Cairo.',
      tags: overrides.tags ?? ['cairo'],
      images: overrides.images ?? [],
      status: overrides.status ?? PostStatus.PUBLISHED,
      isHidden: overrides.isHidden ?? false,
      likeCount: overrides.likeCount ?? 0,
      commentCount: overrides.commentCount ?? 0,
      itineraryId: overrides.itineraryId ?? null,
      publishedAt: overrides.publishedAt ?? new Date('2026-11-01T00:00:00Z'),
      save: jest.fn<AnyFn>().mockImplementation(async function (this: MockPostDoc) {
        postStore.set(this._id.toString(), this);
        return this;
      }),
    };
    return doc;
  };

  beforeEach(() => {
    findMineSelectedFields = undefined;
    postStore = new Map<string, MockPostDoc>();
    postStore.set(postId, makePostDoc({ _id: postObjectId, author: authorObjectId }));

    itineraryStore = new Map<string, MockItineraryDoc>([
      [
        myPublicId,
        {
          _id: myPublicObjectId,
          ownerId: authorObjectId,
          title: 'Cairo & Luxor Heritage',
          country: 'Egypt',
          countries: ['Egypt'],
          startDate: new Date('2026-12-01T00:00:00Z'),
          days: [
            { dayNumber: 1, city: 'Cairo' },
            { dayNumber: 2, city: 'Cairo' },
            { dayNumber: 3, city: 'Luxor' },
          ],
          visibility: 'public',
          isHidden: false,
          ownerDeactivated: false,
          linkedBookings: [{ bookingReference: 'SECRET-PNR-123' }],
        },
      ],
      [
        myPrivateId,
        {
          _id: myPrivateObjectId,
          ownerId: authorObjectId,
          title: 'Private Nile Draft',
          country: 'Egypt',
          countries: ['Egypt'],
          startDate: new Date('2026-12-10T00:00:00Z'),
          days: [{ dayNumber: 1, city: 'Aswan' }],
          visibility: 'private',
          isHidden: false,
          ownerDeactivated: false,
          linkedBookings: [{ bookingReference: 'PRIVATE-PNR-999' }],
        },
      ],
      [
        otherPublicId,
        {
          _id: otherPublicObjectId,
          ownerId: otherUserObjectId,
          title: 'Tokyo Food Trail',
          country: 'Japan',
          countries: ['Japan'],
          startDate: new Date('2026-12-15T00:00:00Z'),
          days: [
            { dayNumber: 1, city: 'Tokyo' },
            { dayNumber: 2, city: 'Kyoto' },
          ],
          visibility: 'public',
          isHidden: false,
          ownerDeactivated: false,
        },
      ],
      [
        otherPrivateId,
        {
          _id: otherPrivateObjectId,
          ownerId: otherUserObjectId,
          title: 'Secret Escape',
          country: 'France',
          countries: ['France'],
          startDate: new Date('2026-12-20T00:00:00Z'),
          days: [{ dayNumber: 1, city: 'Paris' }],
          visibility: 'private',
          isHidden: false,
          ownerDeactivated: false,
        },
      ],
      [
        hiddenItineraryId,
        {
          _id: hiddenItineraryObjectId,
          ownerId: authorObjectId,
          title: 'Moderated Plan',
          country: 'Germany',
          countries: ['Germany'],
          startDate: new Date('2026-12-22T00:00:00Z'),
          days: [{ dayNumber: 1, city: 'Berlin' }],
          visibility: 'public',
          isHidden: true,
          ownerDeactivated: false,
        },
      ],
      [
        deactivatedItineraryId,
        {
          _id: deactivatedItineraryObjectId,
          ownerId: deactivatedOwnerObjectId,
          title: 'Old Traveler Route',
          country: 'United Kingdom',
          countries: ['United Kingdom'],
          startDate: new Date('2026-12-25T00:00:00Z'),
          days: [{ dayNumber: 1, city: 'London' }],
          visibility: 'public',
          isHidden: false,
          ownerDeactivated: true,
        },
      ],
    ]);

    postModel = {
      create: jest.fn<AnyFn>().mockImplementation(async (data: any) => {
        const doc = makePostDoc({
          _id: new Types.ObjectId(),
          author: data.author,
          title: data.title,
          body: data.body,
          tags: data.tags ?? [],
          status: data.status ?? PostStatus.DRAFT,
          itineraryId: data.itineraryId ?? null,
          publishedAt: data.publishedAt,
        });
        postStore.set(doc._id.toString(), doc);
        return doc;
      }),
      findById: jest.fn<AnyFn>().mockImplementation((id: string) => {
        const doc = postStore.get(String(id)) ?? null;
        const result: any = Promise.resolve(doc);
        result.populate = jest.fn<AnyFn>().mockImplementation(() => ({
          lean: jest.fn<AnyFn>().mockImplementation(async () => {
            if (!doc) return null;
            const authorObjId =
              doc.author instanceof Types.ObjectId ? doc.author : doc.author._id;
            return {
              ...doc,
              author: {
                _id: authorObjId,
                name: authorObjId.toString() === authorId ? 'Author Name' : 'Other User',
                createdAt: new Date('2026-01-01T00:00:00Z'),
              },
            };
          }),
        }));
        return result;
      }),
      find: jest.fn<AnyFn>().mockImplementation(() => ({
        sort: jest.fn<AnyFn>().mockReturnThis(),
        skip: jest.fn<AnyFn>().mockReturnThis(),
        limit: jest.fn<AnyFn>().mockReturnThis(),
        select: jest.fn<AnyFn>().mockImplementation((fields: string) => {
          findMineSelectedFields = fields;
          return {
            lean: jest.fn<AnyFn>().mockResolvedValue(
              Array.from(postStore.values()).map((p) => ({
                _id: p._id,
                title: p.title,
                status: p.status,
                itineraryId: p.itineraryId,
              })),
            ),
          };
        }),
      })),
      countDocuments: jest.fn<AnyFn>().mockResolvedValue(1),
    };

    commentModel = {
      find: jest.fn<AnyFn>().mockReturnValue({
        select: jest.fn<AnyFn>().mockReturnThis(),
        sort: jest.fn<AnyFn>().mockReturnThis(),
        populate: jest.fn<AnyFn>().mockReturnThis(),
        lean: jest.fn<AnyFn>().mockResolvedValue([]),
      }),
    };

    likeModel = {
      exists: jest.fn<AnyFn>().mockResolvedValue(null),
    };

    itineraryModel = {
      findById: jest.fn<AnyFn>().mockImplementation((id: any) => {
        const doc = itineraryStore.get(String(id)) ?? null;
        return {
          select: jest.fn<AnyFn>().mockReturnValue({
            lean: jest.fn<AnyFn>().mockResolvedValue(doc),
          }),
          lean: jest.fn<AnyFn>().mockResolvedValue(doc),
        };
      }),
    };

    uploadsService = {
      assertImageSignature: jest.fn<AnyFn>(),
      deleteFile: jest.fn<AnyFn>(),
    };

    postsService = new (PostsService as any)(
      postModel,
      commentModel,
      likeModel,
      uploadsService,
      itineraryModel,
    );
  });

  it('validates itineraryId consistently across create(), update(), and attachItinerary(), rejecting another user private/hidden/deactivated itinerary with 403', async () => {
    await expect(
      postsService.create(authorId, { title: 'T', body: 'B', itineraryId: otherPrivateId } as any),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      postsService.create(authorId, { title: 'T', body: 'B', itineraryId: hiddenItineraryId } as any),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      postsService.create(authorId, {
        title: 'T',
        body: 'B',
        itineraryId: deactivatedItineraryId,
      } as any),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      postsService.create(authorId, {
        title: 'T',
        body: 'B',
        itineraryId: missingItineraryId,
      } as any),
    ).rejects.toThrow(NotFoundException);

    await expect(
      postsService.update(postId, authorId, { itineraryId: otherPrivateId } as any),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      postsService.update(postId, authorId, { itineraryId: deactivatedItineraryId } as any),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      (postsService as any).attachItinerary(postId, authorId, otherPrivateId),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      (postsService as any).attachItinerary(postId, authorId, hiddenItineraryId),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      (postsService as any).attachItinerary(postId, authorId, deactivatedItineraryId),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      (postsService as any).attachItinerary(postId, otherUserId, myPublicId),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      (postsService as any).attachItinerary(postId, authorId, 'not-an-object-id'),
    ).rejects.toThrow(BadRequestException);

    const createdWithOwnPrivate = await postsService.create(authorId, {
      title: 'My Private Draft Story',
      body: 'Body text',
      itineraryId: myPrivateId,
    } as any);
    expect(String((createdWithOwnPrivate as any).itineraryId)).toBe(myPrivateId);

    const createdWithOtherPublic = await postsService.create(authorId, {
      title: 'Inspired by Tokyo',
      body: 'Body text',
      itineraryId: otherPublicId,
    } as any);
    expect(String((createdWithOtherPublic as any).itineraryId)).toBe(otherPublicId);

    const updated = await postsService.update(postId, authorId, { itineraryId: myPublicId } as any);
    expect(String((updated as any).itineraryId)).toBe(myPublicId);

    const attached = await (postsService as any).attachItinerary(postId, authorId, myPublicId);
    expect(String(attached.itineraryId)).toBe(myPublicId);

    const detached = await (postsService as any).attachItinerary(postId, authorId, null);
    expect(detached.itineraryId).toBeNull();
  });

  it('returns attachedItinerary=null to non-owners when attached itinerary is private, hidden, ownerDeactivated, or deleted', async () => {
    const stateToItineraryId: Record<string, Types.ObjectId> = {
      private: myPrivateObjectId,
      hidden: hiddenItineraryObjectId,
      ownerDeactivated: deactivatedItineraryObjectId,
      deleted: missingItineraryObjectId,
    };

    const postIdFor = (state: string) => {
      const pid = new Types.ObjectId();
      postStore.set(
        pid.toString(),
        makePostDoc({
          _id: pid,
          author: authorObjectId,
          status: PostStatus.PUBLISHED,
          itineraryId: stateToItineraryId[state],
        }),
      );
      return pid.toString();
    };

    for (const badState of ['private', 'hidden', 'ownerDeactivated', 'deleted']) {
      const pid = postIdFor(badState);
      const viewForOther = await postsService.findOne(pid, otherViewer);
      expect((viewForOther as any).attachedItinerary).toBeNull();

      const viewForGuest = await postsService.findOne(pid, undefined);
      expect((viewForGuest as any).attachedItinerary).toBeNull();
    }
  });

  it('returns sanitized attachedItinerary summary for public active itinerary and allows owner/admin to see private itinerary', async () => {
    const publicPostId = new Types.ObjectId();
    postStore.set(
      publicPostId.toString(),
      makePostDoc({
        _id: publicPostId,
        author: authorObjectId,
        status: PostStatus.PUBLISHED,
        itineraryId: myPublicObjectId,
      }),
    );

    const guestView: any = await postsService.findOne(publicPostId.toString(), undefined);
    expect(guestView.attachedItinerary).toEqual({
      _id: myPublicObjectId,
      title: 'Cairo & Luxor Heritage',
      country: 'Egypt',
      countries: ['Egypt'],
      startDate: new Date('2026-12-01T00:00:00Z'),
      dayCount: 3,
      visibility: 'public',
    });
    expect(guestView.attachedItinerary.linkedBookings).toBeUndefined();
    expect(guestView.attachedItinerary.ownerId).toBeUndefined();

    const privatePostId = new Types.ObjectId();
    postStore.set(
      privatePostId.toString(),
      makePostDoc({
        _id: privatePostId,
        author: authorObjectId,
        status: PostStatus.PUBLISHED,
        itineraryId: myPrivateObjectId,
      }),
    );

    const ownerView: any = await postsService.findOne(privatePostId.toString(), authorViewer);
    expect(ownerView.attachedItinerary).toEqual({
      _id: myPrivateObjectId,
      title: 'Private Nile Draft',
      country: 'Egypt',
      countries: ['Egypt'],
      startDate: new Date('2026-12-10T00:00:00Z'),
      dayCount: 1,
      visibility: 'private',
    });

    const adminView: any = await postsService.findOne(privatePostId.toString(), adminViewer);
    expect(adminView.attachedItinerary?._id).toEqual(myPrivateObjectId);
  });

  it('includes itineraryId in findMine() projection', async () => {
    await postsService.findMine(authorId, { page: 1, limit: 10 });
    expect(findMineSelectedFields).toContain('itineraryId');
  });

  it('validates AttachItineraryDto, CreatePostDto, and UpdatePostDto for valid ObjectId, null, undefined, and invalid strings', async () => {
    const validAttach = plainToInstance(AttachItineraryDto, { itineraryId: myPublicId });
    expect(await validate(validAttach)).toHaveLength(0);

    const nullAttach = plainToInstance(AttachItineraryDto, { itineraryId: null });
    expect(await validate(nullAttach)).toHaveLength(0);

    const invalidAttach = plainToInstance(AttachItineraryDto, { itineraryId: 'bad-id' });
    expect((await validate(invalidAttach)).length).toBeGreaterThan(0);

    const createWithNull = plainToInstance(CreatePostDto, {
      title: 'Cairo',
      body: 'Great trip',
      itineraryId: null,
    });
    expect(await validate(createWithNull)).toHaveLength(0);

    const updateWithNull = plainToInstance(UpdatePostDto, { itineraryId: null });
    expect(await validate(updateWithNull)).toHaveLength(0);

    const updateWithInvalid = plainToInstance(UpdatePostDto, { itineraryId: '12345' });
    expect((await validate(updateWithInvalid)).length).toBeGreaterThan(0);
  });
});
