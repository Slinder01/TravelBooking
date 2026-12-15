export type HotelSortBy =
  | "price_asc"
  | "price_desc"
  | "rating_desc"
  | "rating";

export interface HotelRoom {
  _id: string;
  hotelId: string;
  roomNumber?: string;
  name?: string;
  type?: string;
  roomType?: string;
  beds?: number;
  description?: string;
  maxOccupancy?: number;
  capacity?: number;
  pricePerNight: number;
  basePricePerNight?: number;
  totalPrice?: number;
  currency?: string;
  amenities?: string[];
  images?: string[];
  isAvailable?: boolean;
}

export interface HotelCancellationTier {
  daysBefore?: number;
  daysBeforeCheckIn?: number;
  hoursBefore?: number;
  refundPercentage: number;
}

export interface HotelPolicy {
  checkInTime?: string;
  checkOutTime?: string;
  cancellationPolicy?: string;
  cancellationTiers?: HotelCancellationTier[];
  freeCancellationHours?: number;
  refundPercentage?: number;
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
  checkInTime?: string;
  checkOutTime?: string;
  policies?: HotelPolicy;
  moderatorId?: string | null;
  isActive?: boolean;
  pricePerNight?: number;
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