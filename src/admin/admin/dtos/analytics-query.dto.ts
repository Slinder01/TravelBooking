import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Max, Min } from 'class-validator';

export type AnalyticsProviderType = 'all' | 'airline' | 'hotel';

export class AnalyticsQueryDto {
  @ApiPropertyOptional({
    description: 'Start date (UTC) in YYYY-MM-DD format; defaults to 29 days before `to`',
    example: '2026-12-01',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from must be a valid YYYY-MM-DD date' })
  from?: string;

  @ApiPropertyOptional({
    description: 'End date (UTC) in YYYY-MM-DD format; defaults to today (UTC)',
    example: '2026-12-31',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'to must be a valid YYYY-MM-DD date' })
  to?: string;

  @ApiPropertyOptional({
    enum: ['all', 'airline', 'hotel'],
    default: 'all',
    description: 'Filter analytics by provider type',
  })
  @IsOptional()
  @IsIn(['all', 'airline', 'hotel'])
  providerType?: AnalyticsProviderType = 'all';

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
