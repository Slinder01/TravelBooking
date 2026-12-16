import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { FlightBookingsController } from './flight-bookings.controller';
import { FlightBookingsService } from './flight-bookings.service';
import { RefundsService } from '../payments/refunds.service';
import { UserRole } from '../users/users-role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

describe('FlightBookingsController', () => {
  const bookingId = '665f1a2b3c4d5e6f7890aaaa';

  const registeredUser: AuthenticatedUser = {
    id: '665f1a2b3c4d5e6f78901111',
    email: 'traveler@example.com',
    role: UserRole.REGISTERED_USER,
  };

  const adminUser: AuthenticatedUser = {
    id: '665f1a2b3c4d5e6f78909999',
    email: 'admin@example.com',
    role: UserRole.ADMINISTRATOR,
  };

  let mockBookingsService: {
    cancellationRefunds: jest.Mock<() => Promise<unknown>>;
    cancelBooking: jest.Mock<() => Promise<unknown>>;
    updateCancellationReason: jest.Mock<() => Promise<unknown>>;
    findOneById: jest.Mock<() => Promise<unknown>>;
  };
  let mockRefundsService: {
    processCancellation: jest.Mock<() => Promise<unknown>>;
  };

  beforeEach(() => {
    mockBookingsService = {
      cancellationRefunds: jest.fn<() => Promise<unknown>>(),
      cancelBooking: jest.fn<() => Promise<unknown>>(),
      updateCancellationReason: jest.fn<() => Promise<unknown>>(),
      findOneById: jest.fn<() => Promise<unknown>>(),
    };
    mockRefundsService = {
      processCancellation: jest.fn<() => Promise<unknown>>(),
    };
  });

  async function buildController(includeRefundsService: boolean) {
    const providers: any[] = [
      {
        provide: FlightBookingsService,
        useValue: mockBookingsService,
      },
    ];
    if (includeRefundsService) {
      providers.push({
        provide: RefundsService,
        useValue: mockRefundsService,
      });
    }

    const module: TestingModule = await Test.createTestingModule({
      controllers: [FlightBookingsController],
      providers,
    }).compile();

    return module.get<FlightBookingsController>(FlightBookingsController);
  }

  it('delegates REGISTERED_USER paid cancellation to RefundsService and preserves custom reason (PAY-03)', async () => {
    const controller = await buildController(true);
    const mockRefundDoc = {
      _id: 'pay-refund-1',
      status: 'succeeded',
      amount: 300,
      currency: 'USD',
      stripeRefundId: 're_test_123',
      policyApplied: { freeCancellationHours: 24, refundPercentage: 100 },
    };
    const cancelledBooking = {
      _id: bookingId,
      status: 'CANCELLED',
      refundAmount: 425,
      cancellationReason: 'Schedule conflict',
      policySnapshot: { freeCancellationHours: 24, refundPercentage: 100 },
    };

    const legs = [mockRefundDoc, { ...mockRefundDoc, _id: 'pay-refund-2', amount: 125 }];
    mockBookingsService.cancellationRefunds.mockResolvedValueOnce(legs);
    mockRefundsService.processCancellation.mockResolvedValueOnce(mockRefundDoc);
    mockBookingsService.updateCancellationReason.mockResolvedValueOnce(
      cancelledBooking,
    );
    mockBookingsService.findOneById.mockResolvedValueOnce(cancelledBooking);

    const response = await controller.cancelBooking(
      bookingId,
      { reason: '  Schedule conflict  ' },
      registeredUser,
    );

    expect(mockRefundsService.processCancellation).toHaveBeenCalledWith(
      'flight',
      bookingId,
      {
        id: registeredUser.id,
        email: registeredUser.email,
        role: registeredUser.role,
      },
    );
    expect(mockBookingsService.updateCancellationReason).toHaveBeenCalledWith(
      bookingId,
      'Schedule conflict',
    );
    expect(mockBookingsService.cancelBooking).not.toHaveBeenCalled();
    expect(response).toEqual({
      booking: cancelledBooking,
      refundAmount: 425,
      policyApplied: { freeCancellationHours: 24, refundPercentage: 100 },
      refund: mockRefundDoc,
      refunds: legs,
    });
  });

  it('maps unpaid booking cancellation via RefundsService cleanly with refund: null', async () => {
    const controller = await buildController(true);
    const cancelledHold = {
      _id: bookingId,
      status: 'CANCELLED',
      refundAmount: 0,
      policySnapshot: { freeCancellationHours: 48, refundPercentage: 80 },
    };

    mockRefundsService.processCancellation.mockResolvedValueOnce({
      cancelled: true,
      refund: null,
      refundAmount: 0,
      booking: cancelledHold,
    });

    const response = await controller.cancelBooking(
      bookingId,
      {},
      registeredUser,
    );

    expect(mockBookingsService.updateCancellationReason).not.toHaveBeenCalled();
    expect(response).toEqual({
      booking: cancelledHold,
      refundAmount: 0,
      policyApplied: { freeCancellationHours: 48, refundPercentage: 80 },
      refund: null,
    });
  });

  it('bypasses RefundsService for ADMINISTRATOR and falls back to FlightBookingsService.cancelBooking', async () => {
    const controller = await buildController(true);
    const directResult = {
      booking: { _id: bookingId, status: 'CANCELLED' },
      refundAmount: 500,
      policyApplied: { freeCancellationHours: 24, refundPercentage: 100 },
    };
    mockBookingsService.cancelBooking.mockResolvedValueOnce(directResult);

    const response = await controller.cancelBooking(
      bookingId,
      { reason: 'Admin override' },
      adminUser,
    );

    expect(mockRefundsService.processCancellation).not.toHaveBeenCalled();
    expect(mockBookingsService.cancelBooking).toHaveBeenCalledWith(
      bookingId,
      { reason: 'Admin override' },
      adminUser,
    );
    expect(response).toEqual(directResult);
  });

  it('falls back to FlightBookingsService.cancelBooking when RefundsService is unavailable', async () => {
    const controller = await buildController(false);
    const directResult = {
      booking: { _id: bookingId, status: 'CANCELLED' },
      refundAmount: 0,
      policyApplied: { freeCancellationHours: 24, refundPercentage: 0 },
    };
    mockBookingsService.cancelBooking.mockResolvedValueOnce(directResult);

    const response = await controller.cancelBooking(
      bookingId,
      {},
      registeredUser,
    );

    expect(mockBookingsService.cancelBooking).toHaveBeenCalledWith(
      bookingId,
      {},
      registeredUser,
    );
    expect(response).toEqual(directResult);
  });
});
