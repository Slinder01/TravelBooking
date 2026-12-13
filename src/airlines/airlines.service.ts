import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { openSync, readSync, closeSync, unlinkSync } from 'node:fs';
import { basename, join } from 'node:path';
import { Model, isValidObjectId } from 'mongoose';
import { UPLOADS_ROOT } from '../uploads/image-uploads.options';
import {
  Airline,
  AirlineDocument,
  CancellationPolicy,
  CancellationTier,
} from './schemas/airline.schema';
import { CreateAirlineDto } from './dtos/create-airline.dto';
import { UpdateAirlineDto } from './dtos/update-airline.dto';
import { UpdateBaggagePolicyDto } from './dtos/update-baggage-policy.dto';
import { UpdateCancellationPolicyDto } from './dtos/update-cancellation-policy.dto';
import { UserRole } from '../users/users-role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

@Injectable()
export class AirlinesService {
  constructor(
    @InjectModel(Airline.name)
    private readonly airlineModel: Model<AirlineDocument>,
  ) {}

  async create(dto: CreateAirlineDto): Promise<AirlineDocument> {
    const existing = await this.airlineModel.findOne({
      iataCode: dto.iataCode.toUpperCase().trim(),
    });

    if (existing) {
      throw new ConflictException(
        `Airline with IATA code '${dto.iataCode}' already exists`,
      );
    }

    if (
      dto.baggagePolicy?.extraBagPrice !== undefined &&
      dto.baggagePolicy.extraBagPrice !== null &&
      dto.baggagePolicy.extraBagPrice <= 0
    ) {
      throw new BadRequestException('Extra bag price must be a positive number');
    }

    const normalizedCancellation = dto.cancellationPolicy
      ? this.normalizeCancellationPolicy(dto.cancellationPolicy, true)
      : undefined;

    const created = new this.airlineModel({
      ...dto,
      iataCode: dto.iataCode.toUpperCase().trim(),
      baggagePolicy: dto.baggagePolicy ?? undefined,
      cancellationPolicy: normalizedCancellation,
    });

    return this.saveWithConflictGuard(created);
  }

  async findAll(includeInactive = false): Promise<AirlineDocument[]> {
    return this.airlineModel.find(includeInactive ? {} : { isActive: true }).exec();
  }

  async findById(id: string): Promise<AirlineDocument> {
    this.validateObjectId(id);

    const airline = await this.airlineModel.findById(id).exec();
    if (!airline) {
      throw new NotFoundException(`Airline with ID '${id}' not found`);
    }

    return airline;
  }

  async update(
    id: string,
    dto: UpdateAirlineDto,
    currentUser: AuthenticatedUser,
  ): Promise<AirlineDocument> {
    this.validateObjectId(id);
    this.assertModeratorOwnership(id, currentUser);

    // Security invariant: only Administrators can toggle an airline's active status
    if (dto.isActive !== undefined && currentUser.role !== UserRole.ADMINISTRATOR) {
      throw new ForbiddenException(
        "Only administrators are authorized to modify an airline's active status",
      );
    }

    const airline = await this.findById(id);

    if (dto.iataCode && dto.iataCode.toUpperCase() !== airline.iataCode) {
      const existing = await this.airlineModel.findOne({
        iataCode: dto.iataCode.toUpperCase().trim(),
        _id: { $ne: id },
      });
      if (existing) {
        throw new ConflictException(
          `Airline with IATA code '${dto.iataCode}' already exists`,
        );
      }
      airline.iataCode = dto.iataCode.toUpperCase().trim();
    }

    if (dto.name !== undefined) airline.name = dto.name;
    if (dto.country !== undefined) airline.country = dto.country;
    if (dto.contactEmail !== undefined) airline.contactEmail = dto.contactEmail;
    if (dto.website !== undefined) airline.website = dto.website;
    if (dto.logoUrl !== undefined) airline.logoUrl = dto.logoUrl;
    if (dto.isActive !== undefined) airline.isActive = dto.isActive;

    return this.saveWithConflictGuard(airline);
  }

  async uploadLogo(
    id: string,
    file: Express.Multer.File | undefined,
    currentUser: AuthenticatedUser,
  ): Promise<AirlineDocument> {
    if (!file) {
      throw new BadRequestException('Logo image file is required');
    }

    const cleanupUploadedFile = () => {
      if (file.path) {
        try {
          unlinkSync(file.path);
        } catch {
          // Ignore already-deleted or missing temp file
        }
      }
    };

    try {
      this.validateObjectId(id);
      this.assertModeratorOwnership(id, currentUser);

      if (file.path && !this.hasValidImageMagicBytes(file.path)) {
        throw new BadRequestException(
          'Only valid JPG and PNG image files are allowed',
        );
      }

      const airline = await this.findById(id);
      const previousLogoUrl = airline.logoUrl;
      airline.logoUrl = `/uploads/airlines/${file.filename}`;
      const saved = await airline.save();

      if (
        previousLogoUrl &&
        previousLogoUrl.startsWith('/uploads/airlines/') &&
        previousLogoUrl !== saved.logoUrl
      ) {
        const oldFileName = basename(previousLogoUrl);
        if (oldFileName) {
          try {
            unlinkSync(join(UPLOADS_ROOT, 'airlines', oldFileName));
          } catch {
            // Ignore missing legacy file
          }
        }
      }

      return saved;
    } catch (error) {
      cleanupUploadedFile();
      throw error;
    }
  }

  private hasValidImageMagicBytes(filePath: string): boolean {
    let fd: number | undefined;
    try {
      const header = Buffer.alloc(8);
      fd = openSync(filePath, 'r');
      const bytesRead = readSync(fd, header, 0, 8, 0);
      if (bytesRead < 3) return false;
      const isJpeg =
        header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
      const isPng =
        bytesRead >= 8 &&
        header[0] === 0x89 &&
        header[1] === 0x50 &&
        header[2] === 0x4e &&
        header[3] === 0x47 &&
        header[4] === 0x0d &&
        header[5] === 0x0a &&
        header[6] === 0x1a &&
        header[7] === 0x0a;
      return isJpeg || isPng;
    } catch {
      return false;
    } finally {
      if (fd !== undefined) {
        try {
          closeSync(fd);
        } catch {
          // Ignore close error
        }
      }
    }
  }

  async updateBaggagePolicy(
    id: string,
    dto: UpdateBaggagePolicyDto,
    currentUser: AuthenticatedUser,
  ): Promise<AirlineDocument> {
    this.validateObjectId(id);
    this.assertModeratorOwnership(id, currentUser);

    if (
      dto.extraBagPrice !== undefined &&
      dto.extraBagPrice !== null &&
      dto.extraBagPrice <= 0
    ) {
      throw new BadRequestException('Extra bag price must be a positive number');
    }

    const airline = await this.findById(id);
    airline.baggagePolicy = {
      cabinBagAllowanceKg: dto.cabinBagAllowanceKg,
      checkedBagAllowanceKg: dto.checkedBagAllowanceKg,
      excessBagFeePerKg: dto.excessBagFeePerKg,
      extraBagPrice:
        dto.extraBagPrice !== undefined
          ? dto.extraBagPrice
          : (airline.baggagePolicy?.extraBagPrice ?? null),
      maxExtraBagsPerPassenger:
        dto.maxExtraBagsPerPassenger ??
        airline.baggagePolicy?.maxExtraBagsPerPassenger ??
        2,
    };

    return airline.save();
  }

  async updateCancellationPolicy(
    id: string,
    dto: UpdateCancellationPolicyDto,
    currentUser: AuthenticatedUser,
  ): Promise<AirlineDocument> {
    this.validateObjectId(id);
    this.assertModeratorOwnership(id, currentUser);

    const airline = await this.findById(id);
    airline.cancellationPolicy = this.normalizeCancellationPolicy(dto, false);

    return airline.save();
  }

  private normalizeCancellationPolicy(
    dto: {
      freeCancellationHours?: number;
      refundPercentage?: number;
      tiers?: Array<{
        hoursBefore?: number;
        daysBefore?: number;
        refundPercentage: number;
      }>;
    },
    allowPartialDefaults: boolean,
  ): CancellationPolicy {
    const seenHours = new Set<number>();
    const seenDays = new Set<number>();

    const tiers: CancellationTier[] = (dto.tiers ?? [])
      .map((tier) => {
        let daysBefore = tier.daysBefore;
        let hoursBefore = tier.hoursBefore;

        if (daysBefore === undefined && hoursBefore === undefined) {
          throw new BadRequestException(
            'Each cancellation tier requires daysBefore or hoursBefore',
          );
        }
        if (daysBefore !== undefined) {
          if (!Number.isInteger(daysBefore) || daysBefore < 0) {
            throw new BadRequestException(
              'daysBefore must be a non-negative integer',
            );
          }
          if (hoursBefore !== undefined && hoursBefore !== daysBefore * 24) {
            throw new BadRequestException(
              'hoursBefore must equal daysBefore * 24 when both are provided',
            );
          }
          hoursBefore = daysBefore * 24;
        } else if (hoursBefore !== undefined && hoursBefore % 24 === 0) {
          daysBefore = hoursBefore / 24;
        }

        if (seenHours.has(hoursBefore!)) {
          throw new BadRequestException(
            'Cancellation tier thresholds must be unique',
          );
        }
        seenHours.add(hoursBefore!);

        if (daysBefore !== undefined) {
          if (seenDays.has(daysBefore)) {
            throw new BadRequestException(
              'Cancellation tier daysBefore thresholds must be unique',
            );
          }
          seenDays.add(daysBefore);
        }

        return {
          hoursBefore: hoursBefore!,
          ...(daysBefore !== undefined ? { daysBefore } : {}),
          refundPercentage: tier.refundPercentage,
        };
      })
      .sort((a, b) => b.hoursBefore - a.hoursBefore);

    if (tiers.length > 0) {
      return {
        freeCancellationHours:
          dto.freeCancellationHours ?? tiers[tiers.length - 1].hoursBefore,
        refundPercentage: dto.refundPercentage ?? tiers[0].refundPercentage,
        tiers,
      };
    }

    if (
      !allowPartialDefaults &&
      (dto.freeCancellationHours === undefined ||
        dto.refundPercentage === undefined)
    ) {
      throw new BadRequestException(
        'Provide either freeCancellationHours and refundPercentage, or at least one cancellation tier',
      );
    }

    return {
      freeCancellationHours: dto.freeCancellationHours ?? 24,
      refundPercentage: dto.refundPercentage ?? 80,
      tiers: [],
    };
  }

  private async saveWithConflictGuard(
    doc: AirlineDocument,
  ): Promise<AirlineDocument> {
    try {
      return await doc.save();
    } catch (error: any) {
      if (error?.code === 11000) {
        throw new ConflictException(
          `Airline with IATA code '${doc.iataCode}' already exists`,
        );
      }
      throw error;
    }
  }

  private assertModeratorOwnership(
    targetAirlineId: string,
    currentUser: AuthenticatedUser,
  ): void {
    if (currentUser.role === UserRole.ADMINISTRATOR) {
      return; // Admins can manage all airlines
    }

    if (currentUser.role === UserRole.AIRLINE_MODERATOR) {
      if (
        !currentUser.airlineId ||
        currentUser.airlineId.toLowerCase() !== targetAirlineId.toLowerCase()
      ) {
        throw new ForbiddenException(
          'You are only authorized to manage your assigned airline',
        );
      }
      return;
    }

    throw new ForbiddenException('Insufficient permissions');
  }

  private validateObjectId(id: string): void {
    if (!isValidObjectId(id)) {
      throw new BadRequestException(`Invalid airline ID format: '${id}'`);
    }
  }
}
