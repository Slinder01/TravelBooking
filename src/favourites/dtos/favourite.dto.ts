import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';
import { FAVOURITE_ITEM_TYPES, type FavouriteItemType } from '../schemas/favourite.schema';

export class AddFavouriteDto {
  @ApiProperty({ enum: FAVOURITE_ITEM_TYPES, example: 'hotel' })
  @IsIn(FAVOURITE_ITEM_TYPES)
  itemType: FavouriteItemType;

  @ApiProperty({ example: '65f1234567890abcdef12345' })
  @IsString()
  @IsNotEmpty()
  itemId: string;
}

export class ListFavouritesQueryDto {
  @ApiPropertyOptional({ enum: ['all', 'hotel', 'itinerary'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'hotel', 'itinerary'])
  type?: 'all' | 'hotel' | 'itinerary';

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  limit?: number;
}
