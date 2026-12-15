import {
  BadRequestException, Body, ConflictException, Controller, DefaultValuePipe, Delete,
  Get, NotFoundException, Param, ParseIntPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsMongoId, IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { Model, Schema, Types } from 'mongoose';
import { JwtAuthGuard } from '../../common/guards/jwt-auth/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles/roles.guard';
import { Roles } from '../../common/decorators/roles/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user/current-user.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { UserRole } from '../../users/users-role.enum';
import { PostsService } from '../../blog/posts.service';
import { CommentsService } from '../../blog/comments.service';
import { ReviewService } from '../../reviews/review.service';
import { ItinerariesService } from '../../itineraries/itineraries.service';
import { AuditLogService } from './audit-log.service';

const collections = { post: 'posts', comment: 'comments', review: 'reviews', itinerary: 'itineraries' };
type ContentType = keyof typeof collections;
class SubmitReport {
  @IsIn(Object.keys(collections)) type: ContentType;
  @IsMongoId() targetId: string;
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @Length(1, 1000) reason: string;
}
class ResolveReport {
  @IsIn(['dismiss', 'hide', 'delete']) action: 'dismiss' | 'hide' | 'delete';
}
interface Report {
  type: ContentType; reporterId: Types.ObjectId; targetId: Types.ObjectId;
  reason: string; status: string; resolvedBy?: Types.ObjectId;
}
export const ReportSchema = new Schema<Report>({
  type: { type: String, required: true, enum: Object.keys(collections) },
  targetId: { type: Schema.Types.ObjectId, required: true },
  reporterId: { type: Schema.Types.ObjectId, required: true },
  reason: { type: String, required: true },
  status: { type: String, default: 'open' },
  resolvedBy: Schema.Types.ObjectId,
}, { timestamps: true });
ReportSchema.index({ reporterId: 1, type: 1, targetId: 1 }, { unique: true });
ReportSchema.index({ status: 1, createdAt: -1 });

@ApiTags('Reports')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class ReportsController {
  constructor(
    @InjectModel('Report') private reports: Model<Report>,
    private audit: AuditLogService,
    private posts: PostsService,
    private comments: CommentsService,
    private reviews: ReviewService,
    private itineraries: ItinerariesService,
  ) {}

  private content(type: ContentType) {
    if (!Object.hasOwn(collections, type)) throw new BadRequestException('Unsupported content type');
    return this.reports.db.collection(collections[type]);
  }

  @Post('reports')
  @Roles(UserRole.REGISTERED_USER)
  async submit(@Body() dto: SubmitReport, @CurrentUser() user: AuthenticatedUser) {
    const item = await this.content(dto.type).findOne({ _id: new Types.ObjectId(dto.targetId) });
    if (!item || item.isHidden || (dto.type === 'post' && item.status !== 'published') ||
        (dto.type === 'itinerary' && (item.visibility !== 'public' || item.ownerDeactivated))) {
      throw new NotFoundException('Content unavailable');
    }
    if (dto.type === 'comment' && !await this.content('post').findOne({
      _id: item.post, status: 'published', isHidden: { $ne: true },
    })) throw new NotFoundException('Comment unavailable');
    try {
      return await this.reports.create({ ...dto, reporterId: user.id });
    } catch (err) {
      if ((err as { code?: number }).code === 11000) throw new ConflictException('You already reported this item.');
      throw err;
    }
  }

  @Get('admin/reports')
  @Roles(UserRole.ADMINISTRATOR)
  async list(@Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number) {
    if (page < 1) throw new BadRequestException('Invalid page');
    const filter = { status: 'open' };
    const rows = await this.reports.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 10).limit(10).lean();
    const items = await Promise.all(rows.map(async report => {
      const target = await this.content(report.type).findOne({ _id: report.targetId });
      const preview = target?.body ?? target?.content ?? target?.comment ?? target?.title;
      return { ...report, preview: preview ?? 'Content unavailable' };
    }));
    return { page, limit: 10, total: await this.reports.countDocuments(filter), items };
  }

  @Patch('admin/reports/:id')
  @Roles(UserRole.ADMINISTRATOR)
  async resolve(@Param('id') id: string, @Body() dto: ResolveReport, @CurrentUser() admin: AuthenticatedUser) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Report not found');
    const report = await this.reports.findOneAndUpdate(
      { _id: id, status: 'open' }, { status: 'resolving' }, { returnDocument: 'after' },
    );
    if (!report) throw new ConflictException('This report is no longer open.');
    try {
      if (dto.action !== 'dismiss') {
        await this.moderate(report.type, String(report.targetId), dto.action, admin);
      } else {
        await this.audit.record({ actorUserId: admin.id, action: 'REPORT_DISMISSED', targetType: 'report', targetId: id });
      }
      await this.reports.updateOne({ _id: id }, { status: dto.action, resolvedBy: admin.id });
      return { resolved: true };
    } catch (error) {
      await this.reports.updateOne({ _id: id, status: 'resolving' }, { status: 'open' });
      throw error;
    }
  }

  @Patch('admin/content/:type/:id/hide')
  @Roles(UserRole.ADMINISTRATOR)
  hide(@Param('type') type: ContentType, @Param('id') id: string, @CurrentUser() admin: AuthenticatedUser) {
    return this.moderate(type, id, 'hide', admin);
  }

  @Delete('admin/content/:type/:id')
  @Roles(UserRole.ADMINISTRATOR)
  remove(@Param('type') type: ContentType | 'hotel-review', @Param('id') id: string, @CurrentUser() admin: AuthenticatedUser) {
    return this.moderate(type === 'hotel-review' ? 'review' : type, id, 'delete', admin);
  }

  private async moderate(type: ContentType, id: string, action: 'hide' | 'delete', admin: AuthenticatedUser) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Content not found');
    const collection = this.content(type);
    const targetId = new Types.ObjectId(id);
    if (type === 'itinerary') {
      await this.itineraries.adminModerate(id, action === 'hide' ? 'HIDE' : 'DELETE');
    } else if (action === 'hide') {
      const item = await collection.findOneAndUpdate(
        { _id: targetId },
        { $set: { isHidden: true } },
        { returnDocument: 'before' },
      );
      if (!item) throw new NotFoundException('Content not found');
      if (type === 'review') await this.reviews.recalculate(item.hotelId);
      else if (type === 'comment' && !item.isHidden && item.post) {
        await this.content('post').updateOne(
          { _id: item.post, commentCount: { $gt: 0 } },
          { $inc: { commentCount: -1 } },
        );
      }
    } else if (type === 'review') await this.reviews.adminDeleteReview(id);
    else if (type === 'post') await this.posts.adminRemove(id);
    else await this.comments.adminRemove(id);
    await this.audit.record({ actorUserId: admin.id, action: action === 'hide' ? 'CONTENT_HIDDEN' : 'CONTENT_DELETED',
      targetType: type, targetId: id });
    await this.reports.updateMany({ type, targetId, status: 'open' }, { status: action, resolvedBy: admin.id });
    return { message: action === 'hide' ? 'Content hidden' : 'Content deleted' };
  }
}
