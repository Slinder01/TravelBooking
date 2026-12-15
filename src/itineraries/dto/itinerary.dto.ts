import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { BUDGET_CATEGORIES } from '../schemas/itinerary.schema';
import { CabinClass } from '../../flights/schemas/flight.schema';
import { FlightSortBy } from '../../flights/dtos/search-flights.dto';

const destinations = [
  'Egypt', 'United Arab Emirates', 'United Kingdom', 'United States',
  'France', 'Germany', 'Japan', 'Saudi Arabia',
];

export class CreateItineraryDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100)
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value) title: string;
  @ApiPropertyOptional({ enum: destinations }) @IsOptional() @IsString() @IsIn(destinations)
  country?: string;
  @ApiPropertyOptional({ enum: destinations, isArray: true })
  @IsOptional() @IsArray() @ArrayNotEmpty() @ArrayUnique() @IsIn(destinations, { each: true })
  countries?: string[];
  @ApiProperty() @IsDateString() startDate: string;
  @ApiPropertyOptional({ enum: ['public', 'private'] }) @IsOptional() @IsIn(['public', 'private']) visibility?: string;
}
export class UpdateItineraryDto extends PartialType(CreateItineraryDto) {}

export class ListItinerariesQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  limit?: number = 10;
}

export class PublicSearchItinerariesDto extends ListItinerariesQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() city?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) minDays?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) maxDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional({ enum: ['newest', 'oldest'], default: 'newest' })
  @IsOptional()
  @IsIn(['newest', 'oldest'])
  sort?: 'newest' | 'oldest';
}

export class CreateDayDto {
  @ApiProperty() @IsString() @IsNotEmpty() city: string;
  @ApiPropertyOptional({ description: '1-based position to insert at; default = append' })
  @IsOptional() @IsInt() @Min(1) position?: number;
}
export class UpdateDayDto { @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() city?: string; }
export class ReorderDaysDto { @ApiProperty({ type: [String] }) @IsArray() @IsMongoId({ each: true }) dayIds: string[]; }

export class ActivityDto {
  @ApiProperty() @IsString() @IsNotEmpty() title: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) startTime?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() location?: string;
}
export class UpdateActivityDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  title?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  description?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined && value !== '')
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  startTime?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  location?: string | null;
}

export class BudgetDto {
  @ApiProperty({ enum: BUDGET_CATEGORIES }) @IsEnum(BUDGET_CATEGORIES as any) category: string;
  @ApiProperty() @IsNumber() @Min(0) amount: number;
  @ApiProperty() @IsString() @Length(3, 3) currency: string;
  @ApiPropertyOptional() @IsOptional() @IsString() note?: string;
}
export class UpdateBudgetDto extends PartialType(BudgetDto) {}

export class TransportCostDto {
  @ApiProperty() @IsString() @IsNotEmpty() fromCity: string;
  @ApiProperty() @IsString() @IsNotEmpty() toCity: string;
  @ApiProperty() @IsString() @IsNotEmpty() mode: string;
  @ApiProperty() @IsNumber() @Min(0) amount: number;
  @ApiProperty() @IsString() @Length(3, 3) currency: string;
}
export class UpdateTransportCostDto extends PartialType(TransportCostDto) {}

/** ITN-25: hotel search from itinerary context. City and dates come from the itinerary days. */
export class ItineraryHotelSearchDto {
  @ApiPropertyOptional({ description: 'Only search this itinerary city (default: every city stay)' })
  @IsOptional() @IsString() @IsNotEmpty() city?: string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) guests?: number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) rooms?: number;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minPrice?: number;

  @ApiPropertyOptional({ example: 300 })
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) maxPrice?: number;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(5) minRating?: number;

  @ApiPropertyOptional({ enum: ['rating'] })
  @IsOptional() @IsIn(['rating']) sortBy?: string;
}

/** ITN-26: flight search between consecutive itinerary cities. Route and dates come from the itinerary days. */
export class ItineraryFlightSearchDto {
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Za-z]{3}$/) origin?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['one-way', 'round-trip']) tripType?: 'one-way' | 'round-trip';
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(9) passengers?: number;

  @ApiPropertyOptional({ enum: CabinClass })
  @IsOptional() @IsEnum(CabinClass) cabinClass?: CabinClass;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minPrice?: number;

  @ApiPropertyOptional({ example: 800 })
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) maxPrice?: number;

  @ApiPropertyOptional({ example: 'MS', description: 'Airline IATA code or id' })
  @IsOptional() @IsString() airline?: string;

  @ApiPropertyOptional({ enum: FlightSortBy, default: FlightSortBy.PRICE })
  @IsOptional() @IsEnum(FlightSortBy) sortBy?: FlightSortBy;
}
