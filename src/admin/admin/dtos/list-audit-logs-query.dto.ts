import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class ListAuditLogsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 10 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10)
  limit = 10;

  @ApiPropertyOptional({ description: 'Filter by action, e.g. ACCOUNT_SUSPENDED' })
  @IsOptional() @IsString()
  action?: string;

  @ApiPropertyOptional({ description: 'Filter by target type, e.g. user or hotel' })
  @IsOptional() @IsString()
  targetType?: string;
}
