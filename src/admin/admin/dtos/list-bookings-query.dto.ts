import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, Matches, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class ListBookingsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 10 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10)
  limit = 10;

  @ApiPropertyOptional({ description: 'Filter by booking status, e.g. confirmed or cancelled' })
  @IsOptional() @IsString()
  status?: string;

  @ApiPropertyOptional({ enum: ['flight', 'hotel'] })
  @IsOptional() @IsIn(['flight', 'hotel'])
  type?: 'flight' | 'hotel';

  @ApiPropertyOptional({ description: 'First departure or check-in date (UTC)' })
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ description: 'Last departure or check-in date (UTC)' })
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true })
  to?: string;
}
