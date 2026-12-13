import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { NotificationsService } from './notifications.service';
import { Notification, NotificationType } from './schemas/notification.schema';
import { User } from '../users/schemas/user.schema';
import { MailService } from '../mail/mail.service';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let mockNotificationModel: any;

  const userA = new Types.ObjectId().toString();
  const userB = new Types.ObjectId().toString();

  beforeEach(async () => {
    mockNotificationModel = jest.fn((doc: Record<string, unknown>) => ({
      ...doc,
      _id: new Types.ObjectId(),
      save: jest.fn<() => Promise<unknown>>().mockResolvedValue({
        ...doc,
        _id: new Types.ObjectId(),
      }),
    }));
    mockNotificationModel.insertMany = jest.fn<() => Promise<unknown>>().mockResolvedValue([{ _id: new Types.ObjectId() }]);
    mockNotificationModel.find = jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      exec: jest.fn<() => Promise<unknown>>().mockResolvedValue([]),
    });
    mockNotificationModel.countDocuments = jest.fn<() => Promise<unknown>>().mockResolvedValue(2);
    mockNotificationModel.findById = jest.fn().mockReturnValue({
      exec: jest.fn<() => Promise<unknown>>().mockResolvedValue(null),
    });
    mockNotificationModel.findByIdAndUpdate = jest.fn().mockReturnValue({
      exec: jest.fn<() => Promise<unknown>>().mockResolvedValue(null),
    });
    mockNotificationModel.updateMany = jest.fn().mockReturnValue({
      exec: jest.fn<() => Promise<unknown>>().mockResolvedValue({ modifiedCount: 2 }),
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        {
          provide: getModelToken(Notification.name),
          useValue: mockNotificationModel,
        },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
  });

  it('creates a notification and deduplicates batch recipients (GEN-01)', async () => {
    const single = await service.createNotification({
      userId: userA,
      type: NotificationType.BOOKING_CONFIRMED,
      title: 'Flight Confirmed',
      message: 'Reference FB-101 is confirmed.',
      linkUrl: '/bookings/flights/123',
    });
    expect(single?.isRead).toBe(false);

    const inserted = await service.createManyForUsers(
      [userA, userA, 'invalid-id', userB],
      {
        type: NotificationType.FLIGHT_SCHEDULE_CHANGE,
        title: 'Schedule Updated',
        message: 'Flight MS777 shifted.',
      },
    );
    expect(mockNotificationModel.insertMany).toHaveBeenCalledTimes(1);
    const docsArg = mockNotificationModel.insertMany.mock.calls[0][0];
    expect(docsArg).toHaveLength(2);
    expect(inserted).toBe(1);
  });

  it('lists notifications with unreadCount and enforces ownership on markAsRead', async () => {
    const res = await service.findForUser(userA, { limit: 10 });
    expect(res.unreadCount).toBe(2);

    await expect(service.markAsRead('bad-id', userA)).rejects.toThrow(
      BadRequestException,
    );

    const missingId = new Types.ObjectId().toString();
    await expect(service.markAsRead(missingId, userA)).rejects.toThrow(
      NotFoundException,
    );

    const ownedByBId = new Types.ObjectId().toString();
    mockNotificationModel.findById.mockReturnValueOnce({
      exec: jest.fn<() => Promise<unknown>>().mockResolvedValue({
        _id: new Types.ObjectId(ownedByBId),
        userId: new Types.ObjectId(userB),
        isRead: false,
      }),
    });
    await expect(service.markAsRead(ownedByBId, userA)).rejects.toThrow(
      ForbiddenException,
    );

    const ownedByAId = new Types.ObjectId().toString();
    mockNotificationModel.findById.mockReturnValueOnce({
      exec: jest.fn<() => Promise<unknown>>().mockResolvedValue({
        _id: new Types.ObjectId(ownedByAId),
        userId: new Types.ObjectId(userA),
        isRead: false,
      }),
    });
    mockNotificationModel.findByIdAndUpdate.mockReturnValueOnce({
      exec: jest.fn<() => Promise<unknown>>().mockResolvedValue({
        _id: new Types.ObjectId(ownedByAId),
        userId: new Types.ObjectId(userA),
        isRead: true,
      }),
    });

    const read = await service.markAsRead(ownedByAId, userA);
    expect(read.isRead).toBe(true);

    const batchRead = await service.markAllAsRead(userA);
    expect(batchRead.modifiedCount).toBe(2);
  });

  it('mirrors notifications via MailService, skips diagnostic guest, and bounds concurrency to 3', async () => {
    const diagnosticGuestId = '6aff45782f58b617176dbc29';
    const recipientIds = Array.from({ length: 5 }, () => new Types.ObjectId().toString());
    const emails = recipientIds.map((_, idx) => `traveler${idx}@voya.test`);

    let inFlight = 0;
    let peakInFlight = 0;
    const sendNotificationEmail = jest.fn(async () => {
      inFlight += 1;
      peakInFlight = Math.max(peakInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 15));
      inFlight -= 1;
    });

    const execMock = jest
      .fn<() => Promise<Array<{ email: string }>>>()
      .mockResolvedValue(emails.map((email) => ({ email })));
    const mockUserModel = {
      find: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnThis(),
        lean: jest.fn().mockReturnThis(),
        exec: execMock,
      }),
    };

    const moduleWithMail: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        {
          provide: getModelToken(Notification.name),
          useValue: mockNotificationModel,
        },
        {
          provide: getModelToken(User.name),
          useValue: mockUserModel,
        },
        {
          provide: MailService,
          useValue: { sendNotificationEmail },
        },
      ],
    }).compile();

    const wiredService = moduleWithMail.get<NotificationsService>(NotificationsService);

    await wiredService.createNotification({
      userId: diagnosticGuestId,
      type: NotificationType.BOOKING_CONFIRMED,
      title: 'Guest Hold',
      message: 'Should not email diagnostic guest.',
    });
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(mockUserModel.find).not.toHaveBeenCalled();
    expect(sendNotificationEmail).not.toHaveBeenCalled();

    await wiredService.createManyForUsers([...recipientIds, diagnosticGuestId], {
      type: NotificationType.FLIGHT_SCHEDULE_CHANGE,
      title: 'Gate Change',
      message: 'Boarding moved to Gate B4.',
      linkUrl: '/bookings/flights/42',
    });

    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(mockUserModel.find).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: { $in: expect.any(Array) },
        isDeactivated: { $ne: true },
      }),
    );
    const queriedIds = (mockUserModel.find.mock.calls[0][0] as { _id: { $in: Types.ObjectId[] } })._id.$in.map(
      (id) => id.toString(),
    );
    expect(queriedIds).not.toContain(diagnosticGuestId);
    expect(queriedIds).toHaveLength(5);
    expect(sendNotificationEmail).toHaveBeenCalledTimes(5);
    expect(peakInFlight).toBeLessThanOrEqual(3);
    expect(peakInFlight).toBeGreaterThanOrEqual(2);
  });
});
