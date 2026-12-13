import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  registerDecorator,
  ValidateNested,
  ValidationOptions,
} from 'class-validator';
import { IsCalendarDate } from '../../flights/dtos/search-flights.dto';
import { PassengerType } from '../utils/passenger-pricing.util';

function IsPastOrTodayDate(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isPastOrTodayDate',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown) {
          if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
            return false;
          }
          const todayIso = new Date().toISOString().slice(0, 10);
          return value <= todayIso;
        },
      },
    });
  };
}

export class PassengerDto {
  @ApiProperty({ example: 'Mariam' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @ApiProperty({ example: 'Hassan' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  lastName: string;

  @ApiProperty({ example: 'A12345678' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  passportNumber: string;

  @ApiProperty({ example: '1999-05-14', description: 'YYYY-MM-DD' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dateOfBirth must be in YYYY-MM-DD format',
  })
  @IsCalendarDate({
    message: 'dateOfBirth must be a valid calendar date (YYYY-MM-DD)',
  })
  @IsPastOrTodayDate({
    message: 'dateOfBirth cannot be in the future',
  })
  dateOfBirth: string;

  @ApiPropertyOptional({ example: 'Egyptian' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  nationality?: string;

  @ApiPropertyOptional({ enum: PassengerType, default: PassengerType.ADULT })
  @IsOptional()
  @IsEnum(PassengerType)
  passengerType?: PassengerType;

  @ApiPropertyOptional({
    example: 1,
    minimum: 0,
    maximum: 10,
    default: 0,
    description: 'Extra checked bags assigned to this passenger',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  extraBagsCount?: number;

  @ApiPropertyOptional({
    example: 10,
    minimum: 0,
    maximum: 200,
    default: 0,
    description: 'Extra checked baggage in kg assigned to this passenger',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(200)
  extraBaggageKg?: number;
}

export class CreateFlightBookingDto {
  @ApiProperty({
    example: '665f1a2b3c4d5e6f78909999',
    description: 'Active booking hold ID returned by POST /api/flight-bookings/hold',
  })
  @IsMongoId()
  holdId: string;

  @ApiProperty({
    type: [PassengerDto],
    description: 'Passenger details (length must match adultCount + childCount + infantCount)',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(18)
  @ValidateNested({ each: true })
  @Type(() => PassengerDto)
  passengers: PassengerDto[];

  @ApiPropertyOptional({
    example: 10,
    minimum: 0,
    maximum: 200,
    default: 0,
    description: 'Total extra checked baggage in kg beyond airline allowance',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(200)
  extraBaggageKg?: number = 0;

  @ApiPropertyOptional({
    example: 1,
    minimum: 0,
    maximum: 20,
    default: 0,
    description: 'Total extra checked bags when airline uses per-bag pricing',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(20)
  extraBagsCount?: number = 0;

  @ApiPropertyOptional({
    example: true,
    description: 'Explicit confirmation that traveler accepts airline baggage & cancellation policies (PAY-02)',
  })
  @IsOptional()
  @IsBoolean()
  acceptPolicies?: boolean;
}
