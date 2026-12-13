import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsMongoId, IsOptional } from 'class-validator';

export class ChangeFlightDto {
  @ApiProperty({
    example: '665f1b2c9a1d2e3f4a5b6c7d',
    description: 'Target outbound flight ID (same airline, route, and cabin class)',
  })
  @IsMongoId()
  newFlightId: string;

  @ApiPropertyOptional({
    example: '665f1b2c9a1d2e3f4a5b6c7e',
    description:
      'Optional target return flight ID for round-trip bookings (omit to keep current return flight)',
  })
  @IsOptional()
  @IsMongoId()
  newReturnFlightId?: string;
}
