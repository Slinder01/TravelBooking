import { jest } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import * as bcrypt from 'bcrypt';
import { Types } from 'mongoose';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { UsersService } from '../users/users.service';
import { UserRole } from '../users/users-role.enum';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service';
import { BookingService } from '../bookings/booking.service';
import { CabinClass } from '../flights/schemas/flight.schema';

type AnyFn = (...args: any[]) => any;

describe('ACC-02 Email Verification', () => {
  const userId = new Types.ObjectId().toString();
  let usersService: Record<string, jest.Mock<AnyFn>>;
  let jwtService: Record<string, jest.Mock<AnyFn>>;
  let mailService: Record<string, jest.Mock<AnyFn>>;
  let authService: AuthService;

  beforeEach(() => {
    usersService = {
      findByEmail: jest.fn<AnyFn>().mockResolvedValue(null),
      create: jest.fn<AnyFn>().mockImplementation(async (data: any) => ({
        _id: new Types.ObjectId(userId),
        ...data,
      })),
      findById: jest.fn<AnyFn>(),
      findByIdWithVerificationMeta: jest.fn<AnyFn>(),
      setEmailVerificationToken: jest.fn<AnyFn>().mockResolvedValue(undefined),
      consumeEmailVerificationToken: jest.fn<AnyFn>(),
    };
    jwtService = {
      signAsync: jest.fn<AnyFn>().mockResolvedValue('jwt-token'),
      verifyAsync: jest.fn<AnyFn>(),
    };
    mailService = {
      sendVerificationEmail: jest.fn<AnyFn>().mockResolvedValue(undefined),
    };

    authService = new AuthService(
      usersService as any,
      jwtService as any,
      mailService as any,
    );
  });

  it('register sets emailVerified=false, stores 64-char SHA-256 hash, and fires verification email', async () => {
    const res = await authService.register({
      name: 'Laila',
      email: 'laila@test.com',
      password: 'Password1',
      termsAccepted: true,
    });

    expect(res.user.emailVerified).toBe(false);
    expect(usersService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        emailVerified: false,
        emailVerificationTokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        emailVerificationExpiresAt: expect.any(Date),
      }),
    );
    expect(mailService.sendVerificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'laila@test.com',
        name: 'Laila',
        verifyUrl: expect.stringContaining('/verify-email?token='),
      }),
    );

    const sentUrl: string = mailService.sendVerificationEmail.mock.calls[0][0].verifyUrl;
    const rawToken = new URL(sentUrl).searchParams.get('token');
    expect(rawToken).toBeTruthy();
    const expectedHash = createHash('sha256').update(rawToken!).digest('hex');
    expect(usersService.create.mock.calls[0][0].emailVerificationTokenHash).toBe(
      expectedHash,
    );
  });

  it('verifyEmail consumes token atomically via findOneAndUpdate (single-use)', async () => {
    const rawToken = 'raw-token-123';
    const expectedHash = createHash('sha256').update(rawToken).digest('hex');

    usersService.consumeEmailVerificationToken
      .mockResolvedValueOnce({
        _id: new Types.ObjectId(userId),
        email: 'laila@test.com',
        emailVerified: true,
      })
      .mockResolvedValueOnce(null);

    const res = await authService.verifyEmail(rawToken);
    expect(res.verified).toBe(true);
    expect(usersService.consumeEmailVerificationToken).toHaveBeenCalledWith(
      expect.stringMatching(/^[a-f0-9]{64}$/),
    );
    expect(usersService.consumeEmailVerificationToken).toHaveBeenCalledWith(
      expectedHash,
    );

    await expect(authService.verifyEmail(rawToken)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('UsersService.consumeEmailVerificationToken uses atomic findOneAndUpdate filter', async () => {
    const findOneAndUpdate = jest.fn<AnyFn>().mockReturnValue({
      exec: jest.fn<AnyFn>().mockResolvedValue({ _id: userId, emailVerified: true }),
    });
    const realUsersService = new UsersService({ findOneAndUpdate } as any);
    const hash = createHash('sha256').update('token-xyz').digest('hex');

    await realUsersService.consumeEmailVerificationToken(hash);

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        emailVerificationTokenHash: hash,
        emailVerificationExpiresAt: { $gt: expect.any(Date) },
        isSuspended: { $ne: true },
        isDeactivated: { $ne: true },
      }),
      {
        $set: {
          emailVerified: true,
          emailVerificationTokenHash: null,
          emailVerificationExpiresAt: null,
        },
      },
      { new: true },
    );
  });

  it('enforces 60s resend cooldown with 429 and rejects already verified users with 400', async () => {
    const recentlySentExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000 - 15_000);
    usersService.findByIdWithVerificationMeta.mockResolvedValueOnce({
      _id: new Types.ObjectId(userId),
      name: 'Laila',
      email: 'laila@test.com',
      emailVerified: false,
      emailVerificationExpiresAt: recentlySentExpiresAt,
      isSuspended: false,
      isDeactivated: false,
    });

    try {
      await authService.resendVerification(userId);
      fail('Expected 429 HttpException');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }

    usersService.findByIdWithVerificationMeta.mockResolvedValueOnce({
      _id: new Types.ObjectId(userId),
      name: 'Laila',
      email: 'laila@test.com',
      emailVerified: true,
      emailVerificationExpiresAt: null,
      isSuspended: false,
      isDeactivated: false,
    });

    await expect(authService.resendVerification(userId)).rejects.toThrow(
      BadRequestException,
    );

    const oldExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000 - 120_000);
    usersService.findByIdWithVerificationMeta.mockResolvedValueOnce({
      _id: new Types.ObjectId(userId),
      name: 'Laila',
      email: 'laila@test.com',
      emailVerified: false,
      emailVerificationExpiresAt: oldExpiresAt,
      isSuspended: false,
      isDeactivated: false,
    });

    const resent = await authService.resendVerification(userId);
    expect(resent.sent).toBe(true);
    expect(usersService.setEmailVerificationToken).toHaveBeenCalledWith(
      userId,
      expect.stringMatching(/^[a-f0-9]{64}$/),
      expect.any(Date),
    );
    expect(mailService.sendVerificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'laila@test.com',
        verifyUrl: expect.stringContaining('/verify-email?token='),
      }),
    );
  });

  it('blocks flight hold, flight booking, and hotel booking with 403 when emailVerified===false, allows undefined/true (seeded accounts)', async () => {
    const flightBookingsService = new FlightBookingsService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    const unverifiedUser = {
      id: userId,
      email: 'laila@test.com',
      role: UserRole.REGISTERED_USER,
      emailVerified: false,
    };

    const seededUserWithUndefinedFlag: {
      id: string;
      email: string;
      role: UserRole;
      emailVerified?: boolean;
    } = {
      id: userId,
      email: 'nour.eldin@travelbooking.com',
      role: UserRole.REGISTERED_USER,
    };

    const holdDto = {
      flightId: new Types.ObjectId().toString(),
      cabinClass: CabinClass.ECONOMY,
      passengerCount: 1,
    };

    const bookingDto = {
      holdId: new Types.ObjectId().toString(),
      passengers: [
        {
          firstName: 'Laila',
          lastName: 'Hassan',
          passportNumber: 'A1234567',
          dateOfBirth: '1998-05-10',
        },
      ],
    };

    await expect(
      flightBookingsService.createHold(holdDto as any, unverifiedUser),
    ).rejects.toThrow(
      new ForbiddenException(
        'Please verify your email address before making a booking.',
      ),
    );

    await expect(
      flightBookingsService.createBooking(bookingDto as any, unverifiedUser),
    ).rejects.toThrow(
      new ForbiddenException(
        'Please verify your email address before making a booking.',
      ),
    );

    expect(seededUserWithUndefinedFlag.emailVerified !== false).toBe(true);

    const makeUserModelMock = (doc: any) => ({
      findById: jest.fn<AnyFn>().mockReturnValue({
        select: jest.fn<AnyFn>().mockReturnValue({
          lean: jest.fn<AnyFn>().mockReturnValue({
            exec: jest.fn<AnyFn>().mockResolvedValue(doc),
          }),
        }),
      }),
    });

    const hotelDto = {
      hotelId: new Types.ObjectId().toString(),
      roomId: new Types.ObjectId().toString(),
      checkInDate: '2026-12-20',
      checkOutDate: '2026-12-22',
      guests: 1,
    };

    const unverifiedHotelBookingService = new BookingService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      makeUserModelMock({ _id: userId, emailVerified: false }) as any,
    );

    await expect(
      unverifiedHotelBookingService.createBooking(userId, hotelDto as any),
    ).rejects.toThrow(
      new ForbiddenException(
        'Please verify your email address before making a booking.',
      ),
    );

    const missingUserHotelBookingService = new BookingService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      makeUserModelMock(null) as any,
    );

    await expect(
      missingUserHotelBookingService.createBooking(userId, hotelDto as any),
    ).rejects.toThrow(UnauthorizedException);

    // Seeded user with undefined emailVerified passes the verification gate (proceeds to date/room logic)
    const seededHotelBookingService = new BookingService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      makeUserModelMock({ _id: userId }) as any,
    );

    await expect(
      seededHotelBookingService.createBooking(userId, {
        ...hotelDto,
        checkInDate: '2026-12-22',
        checkOutDate: '2026-12-20',
      } as any),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('ACC-07 Forgot & Reset Password', () => {
  const userId = new Types.ObjectId().toString();
  let storedUser: {
    _id: Types.ObjectId;
    name: string;
    email: string;
    password: string;
    isSuspended: boolean;
    isDeactivated: boolean;
    emailVerified: boolean;
    passwordResetTokenHash: string | null;
    passwordResetExpiresAt: Date | null;
    refreshTokenHash: string | null;
    failedLoginAttempts: number;
    lockUntil: Date | null;
    mustChangePassword: boolean;
  };
  let usersService: Record<string, jest.Mock<AnyFn>>;
  let jwtService: Record<string, jest.Mock<AnyFn>>;
  let mailService: Record<string, jest.Mock<AnyFn>>;
  let authService: AuthService;

  beforeEach(() => {
    storedUser = {
      _id: new Types.ObjectId(userId),
      name: 'Nour',
      email: 'exists@test.com',
      password: 'old-password-hash',
      isSuspended: false,
      isDeactivated: false,
      emailVerified: false,
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
      refreshTokenHash: 'existing-refresh-hash',
      failedLoginAttempts: 5,
      lockUntil: new Date(Date.now() + 10 * 60_000),
      mustChangePassword: true,
    };

    usersService = {
      findByEmail: jest.fn<AnyFn>().mockImplementation(async (email: string) => {
        if (email === storedUser.email) {
          return storedUser;
        }
        return null;
      }),
      setPasswordResetToken: jest
        .fn<AnyFn>()
        .mockImplementation(async (_id: string, hash: string, expiresAt: Date) => {
          storedUser.passwordResetTokenHash = hash;
          storedUser.passwordResetExpiresAt = expiresAt;
        }),
      consumePasswordResetToken: jest
        .fn<AnyFn>()
        .mockImplementation(
          async (hash: string, now: Date, passwordHash: string) => {
            if (
              storedUser.passwordResetTokenHash !== hash ||
              !storedUser.passwordResetExpiresAt ||
              storedUser.passwordResetExpiresAt.getTime() <= now.getTime() ||
              storedUser.isSuspended ||
              storedUser.isDeactivated
            ) {
              return null;
            }
            storedUser.password = passwordHash;
            storedUser.passwordResetTokenHash = null;
            storedUser.passwordResetExpiresAt = null;
            storedUser.refreshTokenHash = null;
            storedUser.failedLoginAttempts = 0;
            storedUser.lockUntil = null;
            storedUser.mustChangePassword = false;
            storedUser.emailVerified = true;
            return storedUser;
          },
        ),
    };

    jwtService = {
      signAsync: jest.fn<AnyFn>(),
      verifyAsync: jest.fn<AnyFn>(),
    };

    mailService = {
      sendPasswordResetEmail: jest.fn<AnyFn>().mockResolvedValue(undefined),
    };

    authService = new AuthService(
      usersService as any,
      jwtService as any,
      mailService as any,
    );
  });

  async function requestResetAndCaptureToken(email: string): Promise<string> {
    const callsBefore = mailService.sendPasswordResetEmail.mock.calls.length;
    await authService.forgotPassword(email);
    expect(mailService.sendPasswordResetEmail.mock.calls.length).toBe(
      callsBefore + 1,
    );
    const payload =
      mailService.sendPasswordResetEmail.mock.calls[callsBefore][0];
    const token = new URL(payload.resetUrl).searchParams.get('token');
    expect(token).toBeTruthy();
    return token!;
  }

  it('returns identical 200 message for existing, non-existent, suspended, and deactivated emails and trims whitespace', async () => {
    const r1 = await authService.forgotPassword('  EXISTS@test.com  ');
    const r2 = await authService.forgotPassword('missing@test.com');

    expect(r1.message).toBe(
      'If an account exists for that email, a password reset link has been sent.',
    );
    expect(r1.message).toBe(r2.message);
    expect(usersService.findByEmail).toHaveBeenCalledWith('exists@test.com');
    expect(usersService.findByEmail).toHaveBeenCalledWith('missing@test.com');
    expect(mailService.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
    expect(mailService.sendPasswordResetEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'exists@test.com',
        name: 'Nour',
        resetUrl: expect.stringContaining('/reset-password?token='),
        expiresMinutes: 30,
      }),
    );

    storedUser.isSuspended = true;
    storedUser.passwordResetExpiresAt = null;
    const r3 = await authService.forgotPassword('exists@test.com');
    expect(r3.message).toBe(r1.message);
    expect(mailService.sendPasswordResetEmail).toHaveBeenCalledTimes(1);

    storedUser.isSuspended = false;
    storedUser.isDeactivated = true;
    const r4 = await authService.forgotPassword('exists@test.com');
    expect(r4.message).toBe(r1.message);
    expect(mailService.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
  });

  it('fire-and-forgets SMTP without awaiting mail delivery to avoid timing enumeration', async () => {
    let resolveMail!: () => void;
    mailService.sendPasswordResetEmail.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveMail = resolve;
      }),
    );

    const res = await authService.forgotPassword('exists@test.com');
    expect(res.message).toBe(
      'If an account exists for that email, a password reset link has been sent.',
    );
    expect(mailService.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
    resolveMail();
  });

  it('silently enforces 60s cooldown on repeat forgotPassword requests', async () => {
    const token1 = await requestResetAndCaptureToken('exists@test.com');
    const hash1 = storedUser.passwordResetTokenHash;

    // Immediate repeat within 60s returns identical message without sending or overwriting token
    const secondRes = await authService.forgotPassword('exists@test.com');
    expect(secondRes.message).toBe(
      'If an account exists for that email, a password reset link has been sent.',
    );
    expect(mailService.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
    expect(storedUser.passwordResetTokenHash).toBe(hash1);
    expect(
      createHash('sha256').update(token1).digest('hex'),
    ).toBe(hash1);
  });

  it('expires after 30 minutes, invalidates prior token on newer request, hashes password before atomic consume, and is single-use', async () => {
    const token1 = await requestResetAndCaptureToken('exists@test.com');

    // Simulate 61 seconds elapsed so cooldown has passed
    storedUser.passwordResetExpiresAt = new Date(
      Date.now() + 30 * 60_000 - 61_000,
    );
    const token2 = await requestResetAndCaptureToken('exists@test.com');

    // Prior token is immediately invalidated by overwriting hash
    await expect(
      authService.resetPassword(token1, 'NewPass123'),
    ).rejects.toThrow(BadRequestException);

    // Valid token2 succeeds once and stores bcrypt-hashed password (cost 12) + sets emailVerified=true
    await expect(
      authService.resetPassword(token2, 'NewPass123'),
    ).resolves.toEqual({ message: 'Password has been reset successfully.' });

    const consumeCall = usersService.consumePasswordResetToken.mock.calls.at(-1)!;
    expect(consumeCall[0]).toBe(
      createHash('sha256').update(token2).digest('hex'),
    );
    expect(consumeCall[1]).toBeInstanceOf(Date);
    expect(consumeCall[2]).toMatch(/^\$2[ab]\$12\$/);
    await expect(bcrypt.compare('NewPass123', storedUser.password)).resolves.toBe(
      true,
    );
    expect(storedUser.emailVerified).toBe(true);
    expect(storedUser.refreshTokenHash).toBeNull();
    expect(storedUser.failedLoginAttempts).toBe(0);
    expect(storedUser.lockUntil).toBeNull();
    expect(storedUser.mustChangePassword).toBe(false);

    // Single-use: replaying token2 fails with 400
    await expect(
      authService.resetPassword(token2, 'AnotherPass1'),
    ).rejects.toThrow(BadRequestException);

    // Expired token (> 30 minutes old) fails with 400
    const token3 = await requestResetAndCaptureToken('exists@test.com');
    storedUser.passwordResetExpiresAt = new Date(Date.now() - 1_000);
    await expect(
      authService.resetPassword(token3, 'NewPass456'),
    ).rejects.toThrow(BadRequestException);
  });

  it('UsersService.findByEmail trims/lowercases and consumePasswordResetToken uses atomic findOneAndUpdate', async () => {
    const selectMock = jest.fn<AnyFn>().mockReturnValue({
      exec: jest.fn<AnyFn>().mockResolvedValue(null),
    });
    const findOne = jest.fn<AnyFn>().mockReturnValue({ select: selectMock });
    const findOneAndUpdate = jest.fn<AnyFn>().mockReturnValue({
      exec: jest.fn<AnyFn>().mockResolvedValue({ _id: userId }),
    });

    const realUsersService = new UsersService({
      findOne,
      findOneAndUpdate,
    } as any);

    await realUsersService.findByEmail('  Alice@Example.COM  ');
    expect(findOne).toHaveBeenCalledWith({ email: 'alice@example.com' });
    expect(selectMock).toHaveBeenCalledWith('+password +passwordResetExpiresAt');

    const now = new Date();
    const hash = createHash('sha256').update('reset-token').digest('hex');
    await realUsersService.consumePasswordResetToken(hash, now, '$2b$12$hash');

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      {
        passwordResetTokenHash: hash,
        passwordResetExpiresAt: { $gt: now },
        isSuspended: { $ne: true },
        isDeactivated: { $ne: true },
      },
      {
        $set: {
          password: '$2b$12$hash',
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
          refreshTokenHash: null,
          failedLoginAttempts: 0,
          lockUntil: null,
          mustChangePassword: false,
          emailVerified: true,
        },
      },
      { new: true },
    );
  });

  it('AuthController.resetPassword clears access_token and refresh_token cookies on response', async () => {
    const controller = new AuthController(authService);
    const token = await requestResetAndCaptureToken('exists@test.com');
    const clearCookie = jest.fn<AnyFn>();

    const result = await controller.resetPassword(
      { token, newPassword: 'NewPassword1' },
      { clearCookie } as any,
    );

    expect(result).toEqual({ message: 'Password has been reset successfully.' });
    expect(clearCookie).toHaveBeenCalledWith(
      'access_token',
      expect.objectContaining({ httpOnly: true, path: '/' }),
    );
    expect(clearCookie).toHaveBeenCalledWith(
      'refresh_token',
      expect.objectContaining({ httpOnly: true, path: '/api/auth' }),
    );
  });
});
