import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class VerifyEmailDto {
  @ApiProperty({
    example: '9a8f7e6d5c4b3a2f1e0d9c8b7a6f5e4d',
    description: 'Email verification token received via email',
  })
  @IsString()
  @IsNotEmpty()
  token: string;
}
