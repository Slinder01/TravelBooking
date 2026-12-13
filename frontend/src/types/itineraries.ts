export type ItineraryVisibility = "public" | "private";

export const BUDGET_CATEGORIES = ["food", "accommodation", "local_transport", "activities"] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

export const BUDGET_CATEGORY_LABELS: Record<BudgetCategory, string> = {
  food: "Food",
  accommodation: "Accommodation",
  local_transport: "Local transport",
  activities: "Activities",
};

export interface ActivityImage {
  _id: string;
  url: string;
  filename?: string;
}

export interface Activity {
  _id: string;
  title: string;
  description?: string;
  startTime?: string;
  location?: string;
  images: ActivityImage[];
}

export interface BudgetEntry {
  _id: string;
  category: BudgetCategory;
  amount: number;
  currency: string;
  note?: string;
}

export interface ItineraryDay {
  _id: string;
  dayNumber: number;
  date: string;
  city: string;
  activities: Activity[];
  budgets: BudgetEntry[];
}

export interface TransportCost {
  _id: string;
  fromCity: string;
  toCity: string;
  mode: string;
  amount: number;
  currency: string;
}

export interface LinkedBooking {
  _id: string;
  bookingType: "flight" | "hotel";
  bookingId: string;
  dayId: string;
  bookingReference: string;
  title: string;
  amount: number;
  currency: string;
  linkedAt: string;
}

export interface Itinerary {
  _id: string;
  ownerId: string;
  title: string;
  country: string;
  countries?: string[];
  startDate: string;
  visibility: ItineraryVisibility;
  days: ItineraryDay[];
  transportCosts: TransportCost[];
  linkedBookings?: LinkedBooking[];
  clonedFrom?: { itineraryId: string; originalTitle: string; authorId: string };
  createdAt?: string;
  updatedAt?: string;
}

export interface ItinerarySummaryItem {
  _id: string;
  title: string;
  country: string;
  countries?: string[];
  startDate: string;
  visibility?: ItineraryVisibility;
  days?: ItineraryDay[];
  clonedFrom?: Itinerary["clonedFrom"];
  createdAt?: string;
  updatedAt?: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface BudgetSummary {
  currency: string;
  byCategory: Record<BudgetCategory, number>;
  byCity: Record<string, number>;
  intercityTransport: number;
  linkedBookingsTotal?: number;
  grandTotal: number;
  rateDate?: string | null;
}

export interface ItineraryStay {
  city: string;
  fromDay: number;
  toDay: number;
  checkIn: string;
  checkOut: string;
  nights: number;
}

export interface ItineraryHotelResult {
  _id: string;
  name: string;
  city?: string;
  country?: string;
  address?: string;
  averageRating?: number;
  images?: string[];
  availableMatchingRooms?: Array<{ _id: string; pricePerNight?: number }>;
}

export interface ItineraryHotelSearch {
  itineraryId: string;
  stays: Array<{ stay: ItineraryStay; count: number; hotels: ItineraryHotelResult[] }>;
}

export interface ItineraryFlightLeg {
  leg: number;
  fromCity: string;
  toCity: string;
  departureDate: string;
  originAirports: string[];
  destinationAirports: string[];
  count: number;
  flights: Array<Record<string, unknown>>;
  message?: string;
  errors?: string[];
}

export interface ItineraryFlightSearch {
  itineraryId: string;
  legs: ItineraryFlightLeg[];
  message?: string;
}
