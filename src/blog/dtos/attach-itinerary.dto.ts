import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsMongoId, IsOptional, ValidateIf } from 'class-validator';

export class AttachItineraryDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '665f1a2b3c4d5e6f7a8b9c0d',
    description: 'Itinerary ID to attach to this post, or null to detach',
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsMongoId({ message: 'itineraryId must be a valid MongoDB ObjectId' })
  itineraryId?: string | null;
}
