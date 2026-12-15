import { IsBoolean, IsDateString, IsNumber, IsOptional, Min } from 'class-validator';

export class UpdateRoomAvailabilityDto {
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  availableCount?: number;

  @IsOptional()
  @IsBoolean()
  isBlocked?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;
}