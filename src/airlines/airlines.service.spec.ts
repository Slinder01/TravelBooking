import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AirlinesService } from './airlines.service';
import { Airline } from './schemas/airline.schema';
import { UpdateBaggagePolicyDto } from './dtos/update-baggage-policy.dto';
import { UserRole } from '../users/users-role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

describe('AirlinesService', () => {
  let service: AirlinesService;
  let mockAirlineModel: any;

  const validId = '665f1a2b3c4d5e6f78901234';
  const otherId = '665f1a2b3c4d5e6f78909999';

  const mockAdminUser: AuthenticatedUser = {
    id: 'user-admin-id',
    email: 'admin@travel.com',
    role: UserRole.ADMINISTRATOR,
  };

  const mockModeratorUser: AuthenticatedUser = {
    id: 'user-mod-id',
    email: 'mod@egyptair.com',
    role: UserRole.AIRLINE_MODERATOR,
    airlineId: validId,
  };

  const mockOtherModeratorUser: AuthenticatedUser = {
    id: 'user-mod-other-id',
    email: 'mod2@other.com',
    role: UserRole.AIRLINE_MODERATOR,
    airlineId: otherId,
  };

  beforeEach(async () => {
    mockAirlineModel = jest.fn((dto: Record<string, unknown>) => ({
      ...dto,
      save: jest.fn<() => Promise<unknown>>().mockResolvedValue({ _id: validId, ...dto }),
    }));

    mockAirlineModel.findOne = jest.fn();
    mockAirlineModel.find = jest.fn();
    mockAirlineModel.findById = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AirlinesService,
        {
          provide: getModelToken(Airline.name),
          useValue: mockAirlineModel,
        },
      ],
    }).compile();

    service = module.get<AirlinesService>(AirlinesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create an airline with uppercase IATA code', async () => {
      mockAirlineModel.findOne.mockResolvedValue(null);

      const result = await service.create({
        name: 'EgyptAir',
        iataCode: 'ms',
        country: 'Egypt',
      });

      expect(mockAirlineModel.findOne).toHaveBeenCalledWith({ iataCode: 'MS' });
      expect(result).toBeDefined();
    });

    it('should throw ConflictException if IATA code is duplicated', async () => {
      mockAirlineModel.findOne.mockResolvedValue({ _id: validId, iataCode: 'MS' });

      await expect(
        service.create({
          name: 'EgyptAir Duplicate',
          iataCode: 'MS',
          country: 'Egypt',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('update ownership restrictions', () => {
    const existingAirline = {
      _id: validId,
      name: 'EgyptAir',
      iataCode: 'MS',
      save: jest.fn(),
    };
    existingAirline.save.mockImplementation(async () => existingAirline);

    beforeEach(() => {
      mockAirlineModel.findById.mockReturnValue({
        exec: jest.fn<() => Promise<unknown>>().mockResolvedValue(existingAirline),
      });
    });

    it('should allow ADMINISTRATOR to update any airline', async () => {
      const result = await service.update(validId, { name: 'EgyptAir Updated' }, mockAdminUser);
      expect(result).toBeDefined();
    });

    it('should allow assigned AIRLINE_MODERATOR to update their airline', async () => {
      const result = await service.update(validId, { name: 'EgyptAir Updated' }, mockModeratorUser);
      expect(result).toBeDefined();
    });

    it('should forbid AIRLINE_MODERATOR from updating a different airline', async () => {
      await expect(
        service.update(validId, { name: 'Hack Name' }, mockOtherModeratorUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid AIRLINE_MODERATOR from updating isActive', async () => {
      await expect(
        service.update(validId, { isActive: false }, mockModeratorUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow assigned AIRLINE_MODERATOR to update iataCode when unique', async () => {
      mockAirlineModel.findOne.mockResolvedValue(null);
      const result = await service.update(validId, { iataCode: 'xy' }, mockModeratorUser);
      expect(result.iataCode).toBe('XY');
      expect(mockAirlineModel.findOne).toHaveBeenCalledWith({
        iataCode: 'XY',
        _id: { $ne: validId },
      });
      existingAirline.iataCode = 'MS';
    });

    it('should reject duplicate iataCode updates from AIRLINE_MODERATOR', async () => {
      mockAirlineModel.findOne.mockResolvedValue({ _id: otherId, iataCode: 'EK' });
      await expect(
        service.update(validId, { iataCode: 'EK' }, mockModeratorUser),
      ).rejects.toThrow(ConflictException);
    });

    it('should allow ADMINISTRATOR to update isActive or iataCode', async () => {
      mockAirlineModel.findOne.mockResolvedValue(null);
      const result = await service.update(validId, { isActive: false, iataCode: 'M2' }, mockAdminUser);
      expect(result).toBeDefined();
      existingAirline.iataCode = 'MS';
    });
  });

  describe('findAll', () => {
    it('should query only active airlines by default and all airlines when includeInactive is true', async () => {
      const exec = jest.fn<() => Promise<unknown[]>>().mockResolvedValue([]);
      mockAirlineModel.find.mockReturnValue({ exec });

      await service.findAll();
      expect(mockAirlineModel.find).toHaveBeenCalledWith({ isActive: true });

      await service.findAll(true);
      expect(mockAirlineModel.find).toHaveBeenCalledWith({});
    });
  });

  describe('policies', () => {
    it('should normalize tiered cancellation policies descending and preserve per-bag pricing', async () => {
      const existingAirline: any = {
        _id: validId,
        name: 'EgyptAir',
        iataCode: 'MS',
        baggagePolicy: {
          cabinBagAllowanceKg: 7,
          checkedBagAllowanceKg: 23,
          excessBagFeePerKg: 20,
        },
        cancellationPolicy: {},
        save: jest.fn(),
      };
      existingAirline.save.mockImplementation(async () => existingAirline);
      mockAirlineModel.findById.mockReturnValue({
        exec: jest.fn<() => Promise<unknown>>().mockResolvedValue(existingAirline),
      });

      const updatedBag = await service.updateBaggagePolicy(
        validId,
        {
          cabinBagAllowanceKg: 7,
          checkedBagAllowanceKg: 23,
          excessBagFeePerKg: 0,
          extraBagPrice: 200,
          maxExtraBagsPerPassenger: 2,
        },
        mockModeratorUser,
      );
      expect(updatedBag.baggagePolicy).toEqual({
        cabinBagAllowanceKg: 7,
        checkedBagAllowanceKg: 23,
        excessBagFeePerKg: 0,
        extraBagPrice: 200,
        maxExtraBagsPerPassenger: 2,
      });

      await expect(
        service.updateBaggagePolicy(
          validId,
          {
            cabinBagAllowanceKg: 7,
            checkedBagAllowanceKg: 23,
            excessBagFeePerKg: 20,
            extraBagPrice: 0,
            maxExtraBagsPerPassenger: 2,
          },
          mockModeratorUser,
        ),
      ).rejects.toThrow(BadRequestException);

      const zeroExtraBagDto = plainToInstance(UpdateBaggagePolicyDto, {
        cabinBagAllowanceKg: 7,
        checkedBagAllowanceKg: 23,
        excessBagFeePerKg: 20,
        extraBagPrice: 0,
      });
      const validationErrors = await validate(zeroExtraBagDto);
      expect(validationErrors.some((e) => e.property === 'extraBagPrice')).toBe(true);

      const updatedCancel = await service.updateCancellationPolicy(
        validId,
        {
          tiers: [
            { hoursBefore: 24, refundPercentage: 20 },
            { hoursBefore: 168, refundPercentage: 100 },
            { hoursBefore: 72, refundPercentage: 50 },
          ],
        },
        mockModeratorUser,
      );
      expect(updatedCancel.cancellationPolicy).toEqual({
        freeCancellationHours: 24,
        refundPercentage: 100,
        tiers: [
          { hoursBefore: 168, daysBefore: 7, refundPercentage: 100 },
          { hoursBefore: 72, daysBefore: 3, refundPercentage: 50 },
          { hoursBefore: 24, daysBefore: 1, refundPercentage: 20 },
        ],
      });

      const daysBasedCancel = await service.updateCancellationPolicy(
        validId,
        {
          tiers: [
            { daysBefore: 1, refundPercentage: 20 },
            { daysBefore: 7, refundPercentage: 100 },
          ],
        },
        mockModeratorUser,
      );
      expect(daysBasedCancel.cancellationPolicy.tiers).toEqual([
        { hoursBefore: 168, daysBefore: 7, refundPercentage: 100 },
        { hoursBefore: 24, daysBefore: 1, refundPercentage: 20 },
      ]);

      await expect(
        service.updateCancellationPolicy(
          validId,
          {
            tiers: [
              { daysBefore: 3, refundPercentage: 50 },
              { daysBefore: 3, refundPercentage: 25 },
            ],
          },
          mockModeratorUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('uploadLogo (GEN-08)', () => {
    let tempDir: string;

    beforeEach(() => {
      tempDir = mkdtempSync(join(tmpdir(), 'airline-logo-test-'));
    });

    afterEach(() => {
      rmSync(tempDir, { recursive: true, force: true });
    });

    it('should accept a valid PNG logo and update logoUrl', async () => {
      const pngPath = join(tempDir, 'valid.png');
      writeFileSync(
        pngPath,
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
      );
      const existingAirline: any = {
        _id: validId,
        name: 'EgyptAir',
        iataCode: 'MS',
        logoUrl: '/images/airlines/MS.svg',
        save: jest.fn(),
      };
      existingAirline.save.mockImplementation(async () => existingAirline);
      mockAirlineModel.findById.mockReturnValue({
        exec: jest.fn<() => Promise<unknown>>().mockResolvedValue(existingAirline),
      });

      const updated = await service.uploadLogo(
        validId,
        {
          filename: 'logo-123.png',
          path: pngPath,
          mimetype: 'image/png',
        } as Express.Multer.File,
        mockModeratorUser,
      );
      expect(updated.logoUrl).toBe('/uploads/airlines/logo-123.png');
    });

    it('should reject spoofed files with invalid magic bytes and delete them', async () => {
      const fakePath = join(tempDir, 'fake.png');
      writeFileSync(fakePath, Buffer.from('<svg>not a png</svg>'));

      await expect(
        service.uploadLogo(
          validId,
          {
            filename: 'fake.png',
            path: fakePath,
            mimetype: 'image/png',
          } as Express.Multer.File,
          mockModeratorUser,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(existsSync(fakePath)).toBe(false);
    });

    it('should reject uploads from a moderator assigned to another airline and clean up', async () => {
      const pngPath = join(tempDir, 'other.png');
      writeFileSync(
        pngPath,
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
      );

      await expect(
        service.uploadLogo(
          validId,
          {
            filename: 'other.png',
            path: pngPath,
            mimetype: 'image/png',
          } as Express.Multer.File,
          mockOtherModeratorUser,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(existsSync(pngPath)).toBe(false);
    });
  });
});
import { jest } from '@jest/globals';
