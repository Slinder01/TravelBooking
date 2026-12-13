import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import { AuthService } from '../../auth/auth.service';
import { AdminController } from './admin.controller';
import { UsersService } from '../../users/users.service';
import { AirlinesService } from '../../airlines/airlines.service';
import { HotelService } from '../../hotels/hotel.service';
import { BookingService } from '../../bookings/booking.service';
import { AuditLogService } from './audit-log.service';
import { FlightBookingsService } from '../../flight-bookings/flight-bookings.service';
import { PostsService } from '../../blog/posts.service';
import { CommentsService } from '../../blog/comments.service';
import { ReviewService } from '../../reviews/review.service';
import { MailService } from '../../mail/mail.service';
import { UserRole } from '../../users/users-role.enum';
import { AdminAnalyticsService } from './admin-analytics.service';

describe('AdminController', () => {
  let controller: AdminController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminController],
      providers: [
        { provide: AuthService, useValue: {} },
        { provide: UsersService, useValue: {} },
        { provide: AirlinesService, useValue: {} },
        { provide: HotelService, useValue: {} },
        { provide: BookingService, useValue: {} },
        { provide: AuditLogService, useValue: {} },
        { provide: FlightBookingsService, useValue: {} },
        { provide: PostsService, useValue: {} },
        { provide: CommentsService, useValue: {} },
        { provide: ReviewService, useValue: {} },
      ],
    }).compile();

    controller = module.get<AdminController>(AdminController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('sends moderator invitation email when creating a moderator', async () => {
    const airlineId = new Types.ObjectId().toString();
    const moderatorId = new Types.ObjectId();
    const sendModeratorInvitation = jest
      .fn<(...args: any[]) => Promise<void>>()
      .mockResolvedValue(undefined);

    const moduleWithMail: TestingModule = await Test.createTestingModule({
      controllers: [AdminController],
      providers: [
        { provide: AuthService, useValue: {} },
        {
          provide: UsersService,
          useValue: {
            createModerator: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
              _id: moderatorId,
              name: 'Nadia',
              email: 'nadia@voya.test',
              role: UserRole.AIRLINE_MODERATOR,
              mustChangePassword: true,
            }),
          },
        },
        {
          provide: AirlinesService,
          useValue: {
            findById: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
              _id: new Types.ObjectId(airlineId),
              name: 'Qatar Airways',
            }),
          },
        },
        { provide: HotelService, useValue: {} },
        { provide: BookingService, useValue: {} },
        {
          provide: AuditLogService,
          useValue: {
            record: jest.fn<(...args: any[]) => Promise<void>>().mockResolvedValue(undefined),
          },
        },
        { provide: FlightBookingsService, useValue: {} },
        { provide: MailService, useValue: { sendModeratorInvitation } },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) =>
              key === 'FRONTEND_URL' ? 'https://voya-travel-pi.vercel.app/' : undefined,
            ),
          },
        },
      ],
    }).compile();

    const wiredController = moduleWithMail.get<AdminController>(AdminController);

    const result = await wiredController.createModerator(
      {
        name: 'Nadia',
        email: 'nadia@voya.test',
        temporaryPassword: 'TempPassword123!',
        role: UserRole.AIRLINE_MODERATOR,
        airlineId,
      },
      {
        id: new Types.ObjectId().toString(),
        email: 'admin@voya.test',
        role: UserRole.ADMINISTRATOR,
      } as any,
    );

    expect(result.id).toBe(moderatorId.toString());
    expect(sendModeratorInvitation).toHaveBeenCalledWith({
      to: 'nadia@voya.test',
      name: 'Nadia',
      role: UserRole.AIRLINE_MODERATOR,
      providerName: 'Qatar Airways',
      temporaryPassword: 'TempPassword123!',
      loginUrl: 'https://voya-travel-pi.vercel.app/login',
    });
  });

  it('delegates GET /admin/analytics to AdminAnalyticsService', async () => {
    const mockAnalytics = {
      period: { from: '2026-12-01', to: '2026-12-31' },
      currency: 'EGP' as const,
      summary: {
        totalBookings: 2,
        confirmedBookings: 2,
        cancelledBookings: 0,
        grossRevenue: 4000,
        refundedAmount: 0,
        netRevenue: 4000,
      },
      byProvider: { items: [], total: 0, page: 1, limit: 10, totalPages: 0 },
      timeSeries: [],
    };
    const getAnalytics = jest
      .fn<(...args: any[]) => Promise<any>>()
      .mockResolvedValue(mockAnalytics);

    const moduleWithAnalytics: TestingModule = await Test.createTestingModule({
      controllers: [AdminController],
      providers: [
        { provide: AuthService, useValue: {} },
        { provide: UsersService, useValue: {} },
        { provide: AirlinesService, useValue: {} },
        { provide: HotelService, useValue: {} },
        { provide: BookingService, useValue: {} },
        { provide: AuditLogService, useValue: {} },
        { provide: FlightBookingsService, useValue: {} },
        { provide: AdminAnalyticsService, useValue: { getAnalytics } },
      ],
    }).compile();

    const analyticsController = moduleWithAnalytics.get<AdminController>(AdminController);
    const query = { from: '2026-12-01', to: '2026-12-31', providerType: 'all' as const, page: 1, limit: 10 };
    const res = await analyticsController.getAnalytics(query);

    expect(getAnalytics).toHaveBeenCalledWith(query);
    expect(res).toEqual(mockAnalytics);
  });
});
