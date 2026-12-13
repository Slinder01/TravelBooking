import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class SeatAssignmentItemDto {
  @ApiProperty({ example: 0, description: 'Zero-based index in booking.passengers' })
  @IsInt()
  @Min(0)
  passengerIndex: number;

  @ApiPropertyOptional({
    example: '31A',
    nullable: true,
    description: 'Outbound cabin seat code, or null to clear seat selection',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Matches(/^[1-9]\d*[A-Za-z]$/, {
    message: 'seatNumber must be a valid seat code (e.g., 31A)',
  })
  seatNumber?: string | null;

  @ApiPropertyOptional({
    example: '32C',
    nullable: true,
    description: 'Return cabin seat code (round-trip only), or null to clear',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Matches(/^[1-9]\d*[A-Za-z]$/, {
    message: 'returnSeatNumber must be a valid seat code (e.g., 32C)',
  })
  returnSeatNumber?: string | null;
}

export class SelectSeatsDto {
  @ApiProperty({ type: [SeatAssignmentItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SeatAssignmentItemDto)
  assignments: SeatAssignmentItemDto[];
}
