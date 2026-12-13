import { Type } from 'class-transformer';
import {
  ArrayNotEmpty, IsArray, IsDateString, IsInt, IsMongoId, IsOptional,
  Max, Min, ValidateNested,
} from 'class-validator';

class RoomGuests {
  @IsOptional() @IsInt() @Min(0) adults?: number;
  @IsOptional() @IsInt() @Min(0) children?: number;
  @IsOptional() @IsInt() @Min(1) guests?: number;
  @IsOptional() @IsArray() @IsInt({ each: true }) @Min(0, { each: true }) @Max(17, { each: true })
  childAges?: number[];
}

export class BookingRoomDto extends RoomGuests {
  @IsMongoId() roomId: string;
}

export class CreateBookingDto extends RoomGuests {
  @IsOptional() @IsMongoId() roomId?: string;
  @IsMongoId() hotelId: string;
  @IsDateString({ strict: true }) checkInDate: string;
  @IsDateString({ strict: true }) checkOutDate: string;
  @IsOptional() @IsArray() @ArrayNotEmpty() @ValidateNested({ each: true }) @Type(() => BookingRoomDto)
  rooms?: BookingRoomDto[];
}
