import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsNumber, IsOptional, Max, Min, ValidateNested } from 'class-validator';
import { CancellationTierDto } from './create-airline.dto';

export class UpdateCancellationPolicyDto {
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
    description: 'Tiered cancellation windows (e.g., 168h=100%, 72h=50%, 24h=20%)',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CancellationTierDto)
  tiers?: CancellationTierDto[];
}
