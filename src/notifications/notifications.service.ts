import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, isValidObjectId } from 'mongoose';
import {
  Notification,
  NotificationDocument,
  NotificationType,
} from './schemas/notification.schema';
import { ListNotificationsDto } from './dtos/list-notifications.dto';
import { User, UserDocument } from '../users/schemas/user.schema';
import { MailService } from '../mail/mail.service';

export interface CreateNotificationPayload {
  userId: string | Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
  linkUrl?: string;
}

@Injectable()
export class NotificationsService {
  private static readonly DIAGNOSTIC_GUEST_USER_ID = '6aff45782f58b617176dbc29';
  private static readonly EMAIL_CONCURRENCY_LIMIT = 3;
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
    @Optional() private readonly mailService?: MailService,
    @Optional()
    @InjectModel(User.name)
    private readonly userModel?: Model<UserDocument>,
  ) {}

  async createNotification(
    payload: CreateNotificationPayload,
  ): Promise<NotificationDocument | null> {
    const userIdStr = String(payload.userId);
    if (!isValidObjectId(userIdStr)) {
      this.logger.warn(`Skipping notification for invalid userId '${userIdStr}'`);
      return null;
    }

    try {
      const created = new this.notificationModel({
        userId: new Types.ObjectId(userIdStr),
        type: payload.type,
        title: payload.title.trim(),
        message: payload.message.trim(),
        ...(payload.entityType ? { entityType: payload.entityType } : {}),
        ...(payload.entityId ? { entityId: payload.entityId } : {}),
        ...(payload.linkUrl ? { linkUrl: payload.linkUrl } : {}),
        isRead: false,
      });
      const saved = await created.save();
      void this.mirrorNotificationEmails([userIdStr], {
        title: payload.title,
        message: payload.message,
        linkUrl: payload.linkUrl,
      });
      return saved;
    } catch (error: any) {
      this.logger.error(
        `Failed to create notification for user ${userIdStr}`,
        error?.stack || error?.message,
      );
      return null;
    }
  }

  async createManyForUsers(
    userIds: Array<string | Types.ObjectId>,
    payload: Omit<CreateNotificationPayload, 'userId'>,
  ): Promise<number> {
    const uniqueIds = Array.from(
      new Set(
        userIds
          .map((id) => String(id))
          .filter((id) => isValidObjectId(id)),
      ),
    );
    if (uniqueIds.length === 0) {
      return 0;
    }

    try {
      const docs = uniqueIds.map((id) => ({
        userId: new Types.ObjectId(id),
        type: payload.type,
        title: payload.title.trim(),
        message: payload.message.trim(),
        ...(payload.entityType ? { entityType: payload.entityType } : {}),
        ...(payload.entityId ? { entityId: payload.entityId } : {}),
        ...(payload.linkUrl ? { linkUrl: payload.linkUrl } : {}),
        isRead: false,
      }));
      const inserted = await this.notificationModel.insertMany(docs);
      void this.mirrorNotificationEmails(uniqueIds, {
        title: payload.title,
        message: payload.message,
        linkUrl: payload.linkUrl,
      });
      return inserted.length;
    } catch (error: any) {
      this.logger.error(
        'Failed to batch-create notifications',
        error?.stack || error?.message,
      );
      return 0;
    }
  }

  private async mirrorNotificationEmails(
    userIds: string[],
    payload: { title: string; message: string; linkUrl?: string },
  ): Promise<void> {
    if (!this.mailService || !this.userModel) {
      return;
    }

    const eligibleIds = Array.from(
      new Set(
        userIds.filter(
          (id) =>
            isValidObjectId(id) &&
            id !== NotificationsService.DIAGNOSTIC_GUEST_USER_ID,
        ),
      ),
    );
    if (eligibleIds.length === 0) {
      return;
    }

    try {
      const recipients = await this.userModel
        .find({
          _id: { $in: eligibleIds.map((id) => new Types.ObjectId(id)) },
          isDeactivated: { $ne: true },
        })
        .select('email')
        .lean()
        .exec();

      const emails = recipients
        .map((recipient: { email?: string }) => recipient.email?.trim() ?? '')
        .filter(
          (email) =>
            email.length > 0 && !email.toLowerCase().endsWith('@accounts.invalid'),
        );

      if (emails.length === 0) {
        return;
      }

      let cursor = 0;
      const workerCount = Math.min(
        NotificationsService.EMAIL_CONCURRENCY_LIMIT,
        emails.length,
      );
      const workers = Array.from({ length: workerCount }, async () => {
        while (cursor < emails.length) {
          const email = emails[cursor++];
          try {
            await this.mailService!.sendNotificationEmail(email, {
              title: payload.title.trim(),
              message: payload.message.trim(),
              linkUrl: payload.linkUrl,
            });
          } catch (error: any) {
            this.logger.warn(
              `Failed to mirror notification email to ${email}: ${error?.message ?? 'Unknown error'}`,
            );
          }
        }
      });
      await Promise.all(workers);
    } catch (error: any) {
      this.logger.warn(
        `Failed to resolve recipients for notification email mirroring: ${error?.message ?? 'Unknown error'}`,
      );
    }
  }

  async findForUser(
    userId: string,
    query: ListNotificationsDto = {},
  ): Promise<{ items: NotificationDocument[]; unreadCount: number }> {
    if (!isValidObjectId(userId)) {
      return { items: [], unreadCount: 0 };
    }

    const userObjectId = new Types.ObjectId(userId);
    const limit = Math.min(50, Math.max(1, query.limit ?? 20));
    const filter: Record<string, any> = { userId: userObjectId };
    if (query.unreadOnly) {
      filter.isRead = false;
    }

    const [items, unreadCount] = await Promise.all([
      this.notificationModel
        .find(filter)
        .sort({ createdAt: -1 })
        .limit(limit)
        .exec(),
      this.notificationModel.countDocuments({
        userId: userObjectId,
        isRead: false,
      }),
    ]);

    return { items, unreadCount };
  }

  async getUnreadCount(userId: string): Promise<{ unreadCount: number }> {
    if (!isValidObjectId(userId)) {
      return { unreadCount: 0 };
    }
    const unreadCount = await this.notificationModel.countDocuments({
      userId: new Types.ObjectId(userId),
      isRead: false,
    });
    return { unreadCount };
  }

  async markAsRead(
    id: string,
    userId: string,
  ): Promise<NotificationDocument> {
    if (!isValidObjectId(id)) {
      throw new BadRequestException(`Invalid notification ID format: '${id}'`);
    }

    const existing = await this.notificationModel.findById(id).exec();
    if (!existing) {
      throw new NotFoundException(`Notification '${id}' not found`);
    }

    if (existing.userId.toString() !== userId) {
      throw new ForbiddenException(
        'You are not authorized to update this notification',
      );
    }

    if (existing.isRead) {
      return existing;
    }

    const updated = await this.notificationModel
      .findByIdAndUpdate(
        id,
        { $set: { isRead: true, readAt: new Date() } },
        { new: true },
      )
      .exec();

    return updated ?? existing;
  }

  async markAllAsRead(userId: string): Promise<{ modifiedCount: number }> {
    if (!isValidObjectId(userId)) {
      return { modifiedCount: 0 };
    }

    const res = await this.notificationModel
      .updateMany(
        { userId: new Types.ObjectId(userId), isRead: false },
        { $set: { isRead: true, readAt: new Date() } },
      )
      .exec();

    return { modifiedCount: res.modifiedCount ?? 0 };
  }
}
