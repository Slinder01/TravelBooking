import { ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { IsNumber, IsOptional, Max, Min } from 'class-validator';
import { CreateFlightBookingDto } from './create-flight-booking.dto';

export class UpdateFlightBookingDto extends OmitType(CreateFlightBookingDto, [
  'holdId',
  'extraBaggageKg',
] as const) {
  @ApiPropertyOptional({
    example: 10,
    minimum: 0,
    maximum: 200,
    description:
      'Optional replacement extra checked baggage in kg (omit to keep existing value)',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(200)
  extraBaggageKg?: number;
}
