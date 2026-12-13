import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class ReplyReviewDto {
  @ApiProperty({
    description: 'Hotel moderator reply text (1–1000 trimmed characters)',
    minLength: 1,
    maxLength: 1000,
    example: 'Thank you for staying with us. We look forward to welcoming you again.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  text: string;
}
