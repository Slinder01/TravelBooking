import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUrl,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CancellationTierDto {
  @ApiPropertyOptional({ example: 168, description: 'Minimum hours before departure for this tier' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  hoursBefore?: number;

  @ApiPropertyOptional({ example: 7, description: 'Unique integer days before departure for this tier' })
  @IsOptional()
  @IsInt()
  @Min(0)
  daysBefore?: number;

  @ApiProperty({ example: 100, description: 'Refund percentage (0-100) for this tier' })
  @IsNumber()
  @Min(0)
  @Max(100)
  refundPercentage: number;
}

export class BaggagePolicyDto {
  @ApiPropertyOptional({ example: 7, description: 'Cabin baggage allowance in kg' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cabinBagAllowanceKg?: number;

  @ApiPropertyOptional({ example: 23, description: 'Checked baggage allowance in kg' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  checkedBagAllowanceKg?: number;

  @ApiPropertyOptional({ example: 25, description: 'Excess baggage fee per kg in EGP' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  excessBagFeePerKg?: number;

  @ApiPropertyOptional({ example: 200, description: 'Positive flat fee per extra checked bag in EGP' })
  @IsOptional()
  @IsNumber()
  @IsPositive()
  extraBagPrice?: number;

  @ApiPropertyOptional({ example: 2, description: 'Maximum extra checked bags allowed per passenger' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  maxExtraBagsPerPassenger?: number;
}

export class CancellationPolicyDto {
  @ApiPropertyOptional({ example: 24, description: 'Hours before departure eligible for cancellation' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  freeCancellationHours?: number;

  @ApiPropertyOptional({ example: 85, description: 'Refund percentage (0-100)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  refundPercentage?: number;

  @ApiPropertyOptional({
    type: [CancellationTierDto],
    description: 'Optional tiered refund windows ordered by hoursBefore',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CancellationTierDto)
  tiers?: CancellationTierDto[];
}

export class CreateAirlineDto {
  @ApiProperty({ example: 'EgyptAir', description: 'Name of the airline' })
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name: string;

  @ApiProperty({ example: 'MS', description: '2-letter IATA airline code' })
  @IsString()
  @Length(2, 3)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  iataCode: string;

  @ApiProperty({ example: 'Egypt', description: 'Country of origin' })
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  country: string;

  @ApiPropertyOptional({ example: 'contact@egyptair.com', description: 'Official contact email' })
  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @ApiPropertyOptional({ example: 'https://www.egyptair.com', description: 'Official website URL' })
  @IsOptional()
  @IsUrl()
  website?: string;

  @ApiPropertyOptional({ example: 'https://example.com/logo.png', description: 'Logo image URL' })
  @IsOptional()
  @IsUrl()
  logoUrl?: string;

  @ApiPropertyOptional({ type: BaggagePolicyDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BaggagePolicyDto)
  baggagePolicy?: BaggagePolicyDto;

  @ApiPropertyOptional({ type: CancellationPolicyDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CancellationPolicyDto)
  cancellationPolicy?: CancellationPolicyDto;
}
