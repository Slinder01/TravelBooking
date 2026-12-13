import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
import { CabinClass } from '../schemas/flight.schema';
import { isValidCalendarDate } from '../utils/timezone.util';

export function IsCalendarDate(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isCalendarDate',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(value: any) {
          return typeof value === 'string' && isValidCalendarDate(value);
        },
        defaultMessage(args?: ValidationArguments) {
          const field = args?.property || 'date';
          return `${field} must be a valid real-world calendar date (YYYY-MM-DD)`;
        },
      },
    });
  };
}

export enum FlightSortBy {
  PRICE = 'price',
  DURATION = 'duration',
  DEPARTURE_TIME = 'departureTime',
}

export class SearchFlightsDto {
  @ApiProperty({
    example: 'CAI',
    description: '3-letter IATA code of departure airport (origin)',
  })
  @IsString()
  @Length(3, 3)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  origin: string;

  @ApiProperty({
    example: 'DXB',
    description: '3-letter IATA code of arrival airport (destination)',
  })
  @IsString()
  @Length(3, 3)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  destination: string;

  @ApiProperty({
    example: '2026-12-01',
    description: 'Departure date at the departure airport in local calendar format (YYYY-MM-DD)',
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'departureDate must be in YYYY-MM-DD format',
  })
  @IsCalendarDate()
  departureDate: string;

  @ApiPropertyOptional({
    example: '2026-12-08',
    description: 'Optional return date (YYYY-MM-DD) for round-trip searches (FLT-12)',
  })
  @IsOptional()
  @Transform(({ value }) => (value === '' || value === null ? undefined : value))
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'returnDate must be in YYYY-MM-DD format',
  })
  @IsCalendarDate()
  returnDate?: string;

  @ApiPropertyOptional({
    example: 1,
    description: 'Total seated passenger count (1 to 9, default: 1)',
    default: 1,
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? undefined : Number(value),
  )
  @IsInt()
  @Min(1)
  @Max(9)
  passengers?: number;

  @ApiPropertyOptional({
    example: 1,
    description: 'Number of adult travelers (age 12+, 1 to 9) (FLT-12)',
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? undefined : Number(value),
  )
  @IsInt()
  @Min(1)
  @Max(9)
  adults?: number;

  @ApiPropertyOptional({
    example: 0,
    description: 'Number of child travelers (age 2-11, 0 to 8) (FLT-12)',
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? undefined : Number(value),
  )
  @IsInt()
  @Min(0)
  @Max(8)
  children?: number;

  @ApiPropertyOptional({
    example: 0,
    description: 'Number of infant travelers (under 2 years, 10% fare, 0 seats) (FLT-12)',
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? undefined : Number(value),
  )
  @IsInt()
  @Min(0)
  @Max(9)
  infants?: number;

  @ApiPropertyOptional({
    enum: CabinClass,
    description:
      'Optional cabin class filter. If omitted, all cabins with available seats are considered and priced at the cheapest qualifying cabin.',
  })
  @IsOptional()
  @Transform(({ value }) => (value === '' || value === null ? undefined : value))
  @IsEnum(CabinClass)
  cabinClass?: CabinClass;

  @ApiPropertyOptional({
    example: 100,
    description: 'Optional minimum per-passenger cabin price filter (FLT-15)',
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? undefined : Number(value),
  )
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({
    example: 800,
    description: 'Optional maximum per-passenger cabin price filter (FLT-15)',
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? undefined : Number(value),
  )
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({
    example: 'MS',
    description: 'Optional airline IATA code (e.g., MS) or airline ObjectId filter (FLT-15)',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  airline?: string;

  @ApiPropertyOptional({
    enum: FlightSortBy,
    description:
      'Sort criteria: price (lowest first), duration (shortest first), or departureTime (earliest first)',
    default: FlightSortBy.PRICE,
  })
  @IsOptional()
  @Transform(({ value }) => (value === '' || value === null ? undefined : value))
  @IsEnum(FlightSortBy)
  sortBy?: FlightSortBy = FlightSortBy.PRICE;

  @ApiPropertyOptional({
    example: 1,
    minimum: 1,
    description: 'Optional 1-based page number for paginated search results (GEN-05)',
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? undefined : Number(value),
  )
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    example: 10,
    minimum: 1,
    maximum: 50,
    description: 'Optional page size when paginating search results (default 10, GEN-05)',
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? undefined : Number(value),
  )
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
