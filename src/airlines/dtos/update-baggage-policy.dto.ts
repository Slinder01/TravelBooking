import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNumber, IsOptional, IsPositive, Max, Min } from 'class-validator';

export class UpdateBaggagePolicyDto {
  @ApiProperty({ example: 7, description: 'Cabin baggage allowance in kg' })
  @IsNumber()
  @Min(0)
  cabinBagAllowanceKg: number;

  @ApiProperty({ example: 23, description: 'Checked baggage allowance in kg' })
  @IsNumber()
  @Min(0)
  checkedBagAllowanceKg: number;

  @ApiProperty({ example: 25, description: 'Excess baggage fee per kg in EGP' })
  @IsNumber()
  @Min(0)
  excessBagFeePerKg: number;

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
