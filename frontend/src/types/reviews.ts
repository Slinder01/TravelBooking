export interface ModeratorReviewReply {
  text: string;
  moderatorId: string;
  moderatorName: string;
  repliedAt: string;
  updatedAt?: string;
}

export interface HotelReview {
  _id: string;
  hotelId: string | { _id: string; name?: string };
  userId: string | { _id: string; name?: string; email?: string };
  bookingId?: string;
  rating: number;
  comment: string;
  moderatorReply?: ModeratorReviewReply | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpsertReviewPayload {
  rating: number;
  comment: string;
}

export interface HotelReviewsSummary {
  reviews: HotelReview[];
  averageRating: number | null;
  reviewCount: number;
}