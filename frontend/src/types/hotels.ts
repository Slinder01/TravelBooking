export type HotelSortBy =
  | "price_asc"
  | "price_desc"
  | "rating_desc"
  | "rating";

export interface HotelRoom {
  _id: string;
  hotelId: string;
  name?: string;
  roomType?: string;
  description?: string;
  maxOccupancy?: number;
  capacity?: number;
  pricePerNight: number;
  currency?: string;
  amenities?: string[];
  images?: string[];
  isAvailable?: boolean;
}

export interface HotelPolicy {
  checkInTime?: string;
  checkOutTime?: string;
  cancellationPolicy?: string;
  freeCancellation?: boolean;
  petPolicy?: string;
  notes?: string;
}

export interface HotelItem {
  _id: string;
  name: string;
  city?: string;
  country?: string;
  address?: string;
  description?: string;
  starRating?: number;
  averageRating?: number;
  reviewCount?: number;
  amenities?: string[];
  images?: string[];
  policies?: HotelPolicy;
  isActive?: boolean;
  startingPrice?: number;
  minPrice?: number;
  rooms?: HotelRoom[];
  availableMatchingRooms?: HotelRoom[];
}

export interface HotelSearchParams {
  destination?: string;
  city?: string;
  checkIn?: string;
  checkOut?: string;
  guests?: number;
  rooms?: number;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  sortBy?: HotelSortBy | string;
}

export interface AvailableRoomsResponse {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  rooms: HotelRoom[];
}