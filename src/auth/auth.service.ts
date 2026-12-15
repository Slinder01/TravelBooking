import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
// import { TooManyRequestsException } from '@nestjs/throttler';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dtos/login.dto';
import { RegisterDto } from './dtos/register.dto';
import { UserRole } from '../users/users-role.enum';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { UpdateProfileDto } from './dtos/update-profile.dto';
import { ChangePasswordDto } from './dtos/change-password.dto';
import { UserDocument } from '../users/schemas/user.schema';
import { MailService } from '../mail/mail.service';

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const EMAIL_VERIFICATION_COOLDOWN_MS = 60 * 1000;
const PASSWORD_RESET_TTL_MINUTES = 30;
const PASSWORD_RESET_TTL_MS = PASSWORD_RESET_TTL_MINUTES * 60 * 1000;
const PASSWORD_RESET_COOLDOWN_MS = 60 * 1000;
const FORGOT_PASSWORD_MESSAGE =
  'If an account exists for that email, a password reset link has been sent.';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    @Optional() private readonly mailService?: MailService,
  ) {}

   async login(dto: LoginDto) {
    const email = dto.email.toLowerCase().trim();

    const user = await this.usersService.findByEmail(email);

    
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    
    if (user.isSuspended) {
      throw new ForbiddenException('Account suspended');
    }

    if (user.isDeactivated) {
      throw new ForbiddenException('Account deactivated');
    }

    const now = new Date();

    
    if (user.lockUntil && user.lockUntil > now) {
      throw new HttpException(
        'Account locked. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    
    if (user.lockUntil && user.lockUntil <= now) {
      user.failedLoginAttempts = 0;
      user.lockUntil = null;
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.password,
    );

    if (!passwordMatches) {
      user.failedLoginAttempts += 1;

      if (user.failedLoginAttempts >= 5) {
        user.lockUntil = new Date(
          Date.now() + 15 * 60 * 1000,
        );

        await user.save();

        throw new HttpException(
          'Account locked for 15 minutes due to repeated failed login attempts.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      await user.save();

      throw new UnauthorizedException('Invalid email or password');
    }

    // ACC-05: Successful login resets the counter
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastActivityAt = new Date();
    await user.save();
    const { accessToken, refreshToken } = await this.generateTokens(user);

    return {
      accessToken,
      refreshToken,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
        emailVerified: user.emailVerified !== false,
        airlineId: user.airlineId?.toString(),
        hotelId: user.hotelId?.toString(),
      },
      redirectTo: this.getSafeReturnPath(dto.returnTo) ?? this.getRoleHome(user.role),
    };
  }

  private getRoleHome(role: UserRole): string {
    switch (role) {
      case UserRole.ADMINISTRATOR:
        return '/admin';

      case UserRole.AIRLINE_MODERATOR:
        return '/moderator/airline';

      case UserRole.HOTEL_MODERATOR:
        return '/hotels/manage';

      default:
        return '/account';
    }
  }

  private getSafeReturnPath(returnTo?: string): string | undefined {
    if (!returnTo || !returnTo.startsWith('/') || returnTo.startsWith('//')) {
      return undefined;
    }

    return returnTo;
  }
  async register(dto: RegisterDto) {
    if (!dto.termsAccepted) {
      throw new BadRequestException(
        'Terms and privacy consent are required',
      );
    }

    const existingUser = await this.usersService.findByEmail(dto.email);

    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 12);
    const { rawToken, tokenHash, expiresAt } = this.createEmailVerificationToken();

    try {
      const user = await this.usersService.create({
        name: dto.name.trim(),
        email: dto.email.toLowerCase().trim(),
        password: hashedPassword,
        role: UserRole.REGISTERED_USER,
        termsAccepted: true,
        termsAcceptedAt: new Date(),
        emailVerified: false,
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpiresAt: expiresAt,
      });

      this.dispatchVerificationEmail(user.email, user.name, rawToken);

      return {
        message: 'Registration successful',
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          emailVerified: user.emailVerified ?? false,
        },
      };
    }  catch (e: any) {
      if (e?.code === 11000) {
        throw new ConflictException('Email already registered');
      }

      throw e;
    }
  }

  async verifyEmail(token: string) {
    const trimmed = token?.trim();
    if (!trimmed) {
      throw new BadRequestException('Invalid or expired verification link.');
    }

    const tokenHash = this.hashVerificationToken(trimmed);
    const user = await this.usersService.consumeEmailVerificationToken(tokenHash);
    if (!user) {
      throw new BadRequestException('Invalid or expired verification link.');
    }

    return {
      verified: true,
      message: 'Your email address has been verified.',
    };
  }

  async resendVerification(userId: string) {
    const user = await this.usersService.findByIdWithVerificationMeta(userId);
    if (!user || user.isSuspended || user.isDeactivated) {
      throw new UnauthorizedException();
    }

    if (user.emailVerified !== false) {
      throw new BadRequestException('Your email address is already verified.');
    }

    if (user.emailVerificationExpiresAt) {
      const sentAtMs =
        user.emailVerificationExpiresAt.getTime() - EMAIL_VERIFICATION_TTL_MS;
      const elapsedMs = Date.now() - sentAtMs;
      if (elapsedMs < EMAIL_VERIFICATION_COOLDOWN_MS) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((EMAIL_VERIFICATION_COOLDOWN_MS - elapsedMs) / 1000),
        );
        throw new HttpException(
          `Please wait ${retryAfterSeconds} seconds before requesting another verification email.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const { rawToken, tokenHash, expiresAt } = this.createEmailVerificationToken();
    await this.usersService.setEmailVerificationToken(
      user._id.toString(),
      tokenHash,
      expiresAt,
    );

    this.dispatchVerificationEmail(user.email, user.name, rawToken);

    return {
      sent: true,
      message: 'A new verification link has been sent to your email address.',
    };
  }

  private createEmailVerificationToken() {
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashVerificationToken(rawToken);
    const expiresAt = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS);
    return { rawToken, tokenHash, expiresAt };
  }

  private hashVerificationToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private dispatchVerificationEmail(email: string, name: string, rawToken: string) {
    if (!this.mailService) {
      return;
    }

    const frontendBase = (
      process.env.FRONTEND_URL?.trim() || 'http://localhost:3000'
    ).replace(/\/+$/, '');
    const verifyUrl = `${frontendBase}/verify-email?token=${encodeURIComponent(rawToken)}`;

    Promise.resolve(
      this.mailService.sendVerificationEmail({
        to: email,
        name,
        verifyUrl,
      }),
    ).catch((err: unknown) => {
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`Failed to send verification email to ${email}: ${message}`);
    });
  }

  async forgotPassword(email: string) {
    const normalizedEmail = email?.trim().toLowerCase();
    if (!normalizedEmail) {
      return { message: FORGOT_PASSWORD_MESSAGE };
    }

    const user = await this.usersService.findByEmail(normalizedEmail);
    if (!user || user.isSuspended || user.isDeactivated) {
      return { message: FORGOT_PASSWORD_MESSAGE };
    }

    if (user.passwordResetExpiresAt) {
      const sentAtMs =
        user.passwordResetExpiresAt.getTime() - PASSWORD_RESET_TTL_MS;
      if (Date.now() - sentAtMs < PASSWORD_RESET_COOLDOWN_MS) {
        return { message: FORGOT_PASSWORD_MESSAGE };
      }
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashVerificationToken(rawToken);
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

    await this.usersService.setPasswordResetToken(
      user._id.toString(),
      tokenHash,
      expiresAt,
    );

    this.dispatchPasswordResetEmail(user.email, user.name, rawToken);

    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  async resetPassword(token: string, newPassword: string) {
    const trimmed = token?.trim();
    if (!trimmed) {
      throw new BadRequestException('Reset link is invalid or has expired.');
    }

    const tokenHash = this.hashVerificationToken(trimmed);
    const passwordHash = await bcrypt.hash(newPassword, 12);
    const user = await this.usersService.consumePasswordResetToken(
      tokenHash,
      new Date(),
      passwordHash,
    );

    if (!user) {
      throw new BadRequestException('Reset link is invalid or has expired.');
    }

    return {
      message: 'Password has been reset successfully.',
    };
  }

  private dispatchPasswordResetEmail(
    email: string,
    name: string,
    rawToken: string,
  ) {
    if (!this.mailService) {
      return;
    }

    const frontendBase = (
      process.env.FRONTEND_URL?.trim() || 'http://localhost:3000'
    ).replace(/\/+$/, '');
    const resetUrl = `${frontendBase}/reset-password?token=${encodeURIComponent(rawToken)}`;

    try {
      void Promise.resolve(
        this.mailService.sendPasswordResetEmail({
          to: email,
          name,
          resetUrl,
          expiresMinutes: PASSWORD_RESET_TTL_MINUTES,
        }),
      ).catch((err: unknown) => {
        const message = err instanceof Error ? err.message : 'Unknown error';
        this.logger.warn(
          `Failed to send password reset email to ${email}: ${message}`,
        );
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(
        `Failed to dispatch password reset email to ${email}: ${message}`,
      );
    }
  }

  async logout(userId: string) {
  await this.usersService.clearRefreshToken(userId);

  return { message: 'Logged out successfully' };
}

  async getCurrentUser(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException();
    }

    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      preferredCurrency: user.preferredCurrency,
      mustChangePassword: user.mustChangePassword,
      emailVerified: user.emailVerified !== false,
      airlineId: user.airlineId?.toString(),
      hotelId: user.hotelId?.toString(),
    };
  }
  private async generateTokens(user: UserDocument) {
  const payload = {
    sub: user._id.toString(),
    role: user.role,
  };

  const accessToken = await this.jwtService.signAsync(payload, {
    secret: process.env.JWT_ACCESS_SECRET,
    expiresIn: '15m',
  });

  const refreshToken = await this.jwtService.signAsync(
    {
      ...payload,
      jti: randomUUID(),
    },
    {
      secret: process.env.JWT_REFRESH_SECRET,
      expiresIn: '7d',
    },
  );

  user.refreshTokenHash = await bcrypt.hash(refreshToken, 10);
  await user.save();

  return { accessToken, refreshToken };
}
async refresh(refreshToken: string) {
  if (!refreshToken) {
    throw new UnauthorizedException('Session expired');
  }

  let payload: { sub: string; role: string };

  try {
    payload = await this.jwtService.verifyAsync(refreshToken, {
      secret: process.env.JWT_REFRESH_SECRET,
    });
  } catch {
    throw new UnauthorizedException('Session expired');
  }

  const user = await this.usersService.findByIdWithRefreshToken(
    payload.sub,
  );

  if (!user || !user.refreshTokenHash) {
    throw new UnauthorizedException('Session expired');
  }

  const tokenMatches = await bcrypt.compare(
    refreshToken,
    user.refreshTokenHash,
  );

  if (!tokenMatches) {
    throw new UnauthorizedException('Session expired');
  }

  
  const lastActivity = user.lastActivityAt?.getTime() ?? 0;

  if (Date.now() - lastActivity >= 30 * 60 * 1000) {
    await this.usersService.clearRefreshToken(user._id.toString());

    throw new UnauthorizedException('Session expired');
  }

  if (user.isSuspended || user.isDeactivated) {
    throw new UnauthorizedException('Account unavailable');
  }

  // Rotate tokens and update activity timestamp so active sessions stay alive across refreshes
  user.lastActivityAt = new Date();
  const tokens = await this.generateTokens(user);

  return tokens;
}

async changePassword(
  userId: string,
  dto: ChangePasswordDto,
) {
  if (dto.currentPassword === dto.newPassword) {
    throw new BadRequestException(
      'New password must differ from current password',
    );
  }

  const user = await this.usersService.findByIdWithPassword(userId);

  if (!user) {
    throw new UnauthorizedException();
  }

  const currentPasswordMatches = await bcrypt.compare(
    dto.currentPassword,
    user.password,
  );

  if (!currentPasswordMatches) {
    throw new UnauthorizedException('Current password is incorrect');
  }

  const hashedPassword = await bcrypt.hash(
    dto.newPassword,
    12,
  );

  await this.usersService.updatePassword(userId, {
    password: hashedPassword,
    mustChangePassword: false,
    refreshTokenHash: null,
  });

  return {
    message: 'Password changed successfully. Please log in again.',
  };
}
async updateProfile(
  userId: string,
  dto: UpdateProfileDto,
) {
  if (!dto.name && !dto.phone && !dto.preferredCurrency) {
    throw new BadRequestException('At least one profile field must be provided');
  }

  const user = await this.usersService.updateProfile(
    userId,
    dto,
  );

  if (!user) {
    throw new NotFoundException('Account not found');
  }

  return {
    message: 'Profile updated successfully',
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      phone: user.phone,
      preferredCurrency: user.preferredCurrency,
      role: user.role,
      emailVerified: user.emailVerified !== false,
      airlineId: user.airlineId?.toString(),
      hotelId: user.hotelId?.toString(),
    },
  };
}
//admin
async adminResetPassword(
  userId: string,
  temporaryPassword: string,
) {
  const user = await this.usersService.findById(userId);

  if (!user) {
    throw new NotFoundException('Account not found');
  }

  if (user.role === UserRole.ADMINISTRATOR || user.role === UserRole.GUEST) {
    throw new BadRequestException('Only registered users and moderators can be reset');
  }

  const hashedPassword = await bcrypt.hash(
    temporaryPassword,
    12,
  );

  await this.usersService.updatePassword(userId, {
    password: hashedPassword,
    mustChangePassword: true,
    refreshTokenHash: null,
  });

  return {
    message: 'Password reset successfully. User must change password at next login.',
  };
}
}
