export interface CreateHotelBookingInput {
    hotelId: string;
    roomId: string;
    checkInDate: string;
    checkOutDate: string;
  }
  
  export interface RoomGuestAssignment {
    adults: number;
    children: number;
  }
  
  export interface HotelBookingRecord {
    _id: string;
    userId?: string;
    hotelId:
      | string
      | {
          _id?: string;
          name?: string;
          city?: string;
          country?: string;
          address?: string;
          checkInTime?: string;
          checkOutTime?: string;
        };
    roomId:
      | string
      | {
          _id?: string;
          name?: string;
          roomType?: string;
          pricePerNight?: number;
          maxOccupancy?: number;
        };
    checkInDate: string;
    checkOutDate: string;
    status: string;
    createdAt?: string;
    updatedAt?: string;
  }
  
  export interface BookingActionResult {
    ok: boolean;
    message?: string;
    bookings?: HotelBookingRecord[];
    booking?: HotelBookingRecord;
    requiresAuth?: boolean;
  }