export type CabinClass = 'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS' | 'FIRST';

export type BackendCabinClass = 'Economy' | 'Premium Economy' | 'Business' | 'First';

export type PlatformRole =
  | 'REGISTERED_USER'
  | 'AIRLINE_MODERATOR'
  | 'HOTEL_MODERATOR'
  | 'ADMINISTRATOR';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: PlatformRole;
  phone?: string;
  preferredCurrency?: string;
  mustChangePassword?: boolean;
  emailVerified?: boolean;
  airlineId?: string;
  hotelId?: string;
}

export interface CabinInventory {
  cabinClass: CabinClass;
  seatCount: number;
  bookedSeats: number;
  heldSeats: number;
  availableSeats: number;
  price: number;
  infantPricePerPassenger?: number;
  baggageAllowanceKg: number;
  freeBaggageBags?: number;
}

export interface CancellationTier {
  hoursBefore: number;
  daysBefore?: number;
  refundPercentage: number;
}

export interface BaggagePolicy {
  cabinBagAllowanceKg: number;
  checkedBagAllowanceKg: number;
  excessBagFeePerKg: number;
  extraBagPrice?: number | null;
  maxExtraBagsPerPassenger?: number;
}

export interface CancellationPolicy {
  freeCancellationHours: number;
  refundPercentage: number;
  tiers?: CancellationTier[];
}

export interface AirlinePolicies {
  baggagePolicy: BaggagePolicy;
  cancellationPolicy: CancellationPolicy;
}

export interface AirportDetail {
  name: string;
  city: string;
  country: string;
  timezone: string;
}

export interface Flight {
  _id: string;
  flightNumber: string;
  airlineId: string;
  airlineName: string;
  airlineIata?: string;
  airlineLogoUrl?: string;
  departureAirportIata: string;
  arrivalAirportIata: string;
  departureDateLocal: string; // YYYY-MM-DD
  arrivalDateLocal?: string;  // YYYY-MM-DD
  departureTimeLocal: string; // HH:mm
  arrivalTimeLocal: string;   // HH:mm
  departureTimeUtc?: string;
  arrivalTimeUtc?: string;
  durationMinutes: number;
  status: 'Scheduled' | 'Delayed' | 'Departed' | 'Arrived' | 'Cancelled';
  cabins: CabinInventory[];
  cheapestPrice?: number;
  cheapestCabin?: CabinClass;
}

export interface FlightDetail extends Flight {
  departureTimeUtc: string;
  arrivalTimeUtc: string;
  departureAirport: AirportDetail;
  arrivalAirport: AirportDetail;
  baggagePolicy: BaggagePolicy;
  cancellationPolicy: CancellationPolicy;
}

export interface Airport {
  iataCode: string;
  name: string;
  city: string;
  country: string;
  timezone: string;
  imageUrl?: string;
}

export type PassengerType = 'adult' | 'child' | 'infant';

export interface FlightSearchParams {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  passengers: number;
  adults?: number;
  children?: number;
  infants?: number;
  cabinClass?: CabinClass;
  tripType: 'one-way' | 'round-trip';
}

export type FlightBookingStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';

export interface PriceBreakdown {
  baseFarePerPassenger: number;
  passengerCount: number;
  adultCount?: number;
  childCount?: number;
  infantCount?: number;
  infantFarePerPassenger?: number;
  infantTotal?: number;
  baseTotal: number;
  extraBaggageKg: number;
  extraBagsCount?: number;
  extraBaggageFee: number;
  totalPrice: number;
  currency: string;
}

export interface BookingPolicySnapshot {
  cabinBagAllowanceKg: number;
  checkedBagAllowanceKg: number;
  excessBagFeePerKg: number;
  extraBagPrice?: number | null;
  maxExtraBagsPerPassenger?: number;
  freeCancellationHours: number;
  refundPercentage: number;
  tiers?: CancellationTier[];
  acceptedAt?: string;
}

export interface PopulatedFlightSummary {
  _id: string;
  flightNumber: string;
  airlineId?: {
    _id: string;
    name: string;
    iataCode?: string;
    logoUrl?: string;
  };
  departureAirportIata: string;
  arrivalAirportIata: string;
  departureAirportId?: { name?: string; city?: string; country?: string } | string;
  arrivalAirportId?: { name?: string; city?: string; country?: string } | string;
  departureTimeLocal: string;
  arrivalTimeLocal: string;
  departureDateLocal?: string;
  departureTimeUtc?: string;
  arrivalTimeUtc?: string;
  status: string;
}

export interface PopulatedBookingUser {
  _id?: string;
  name?: string;
  email?: string;
}

export interface PendingFlightChangeSummary {
  targetFlightId: string;
  targetReturnFlightId?: string;
  oldTotalPrice: number;
  newTotalPrice: number;
  fareDifference: number;
  currency: string;
  holdExpiresAt: string;
  paymentId?: string;
}

export interface FlightChangeOption {
  flightId: string;
  flightNumber: string;
  departureAirportIata: string;
  arrivalAirportIata: string;
  departureDateLocal: string;
  departureTimeLocal: string;
  arrivalTimeLocal: string;
  departureTimeUtc: string;
  arrivalTimeUtc: string;
  durationMinutes: number;
  cabinClass: BackendCabinClass;
  cabinPrice: number;
  availableSeats: number;
  newTotalPrice: number;
  fareDifference: number;
  currency: string;
  isCurrent: boolean;
}

export interface FlightChangeOptionsResponse {
  bookingId: string;
  isRoundTrip: boolean;
  cabinClass: BackendCabinClass;
  returnCabinClass?: BackendCabinClass | null;
  currentFlightId: string;
  currentReturnFlightId?: string | null;
  currentOutboundPrice: number;
  currentReturnPrice: number;
  currentTotalPrice: number;
  extraBaggageFee: number;
  currency: string;
  passengerCount: number;
  adultCount: number;
  childCount: number;
  infantCount: number;
  pendingChange?: PendingFlightChangeSummary | null;
  outboundOptions: FlightChangeOption[];
  returnOptions: FlightChangeOption[];
}

export interface ChangeFlightResponse {
  mode: 'immediate' | 'refunded' | 'payment_required';
  booking: FlightBookingRecord;
  fareDifference: number;
  refundAmount?: number;
  refunds?: Array<{
    _id: string;
    amount: number;
    currency: string;
    status: string;
    stripeRefundId?: string;
  }>;
  payment?: FlightPaymentRecord;
  clientSecret?: string | null;
}

export interface FlightBookingRecord {
  _id: string;
  userId?: string | PopulatedBookingUser;
  flightId: string | PopulatedFlightSummary;
  returnFlightId?: string | PopulatedFlightSummary;
  cabinClass: BackendCabinClass;
  returnCabinClass?: BackendCabinClass;
  passengerCount: number;
  adultCount?: number;
  childCount?: number;
  infantCount?: number;
  passengers?: PassengerInput[];
  status: FlightBookingStatus;
  holdExpiresAt?: string;
  pendingChange?: PendingFlightChangeSummary | null;
  extraBaggageKg?: number;
  extraBagsCount?: number;
  acceptPolicies?: boolean;
  priceBreakdown: PriceBreakdown;
  policySnapshot: BookingPolicySnapshot;
  bookingReference?: string;
  eTicketCode?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  refundAmount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CancelFlightBookingResponse {
  booking: FlightBookingRecord;
  refundAmount: number;
  policyApplied: {
    freeCancellationHours: number;
    refundPercentage: number;
    tiers?: CancellationTier[];
  };
  refund?: {
    _id: string;
    status: string;
    amount: number;
    currency: string;
    stripeRefundId?: string;
  } | null;
}

export interface ETicketPayload {
  eTicketCode: string;
  bookingReference: string;
  status: 'CONFIRMED';
  issuedAt: string;
  cabinClass: BackendCabinClass;
  returnCabinClass?: BackendCabinClass | null;
  passengerCount: number;
  passengers: PassengerInput[];
  outboundFlight: PopulatedFlightSummary;
  returnFlight?: PopulatedFlightSummary | null;
  baggageAllowance: {
    cabinBagAllowanceKg: number;
    checkedBagAllowanceKg: number;
    extraBaggageKg: number;
    extraBagsCount?: number;
  };
  priceBreakdown: PriceBreakdown;
}

export interface FlightHoldSession {
  holdId: string;
  flightId: string;
  flightNumber: string;
  airlineName?: string;
  airlineLogoUrl?: string;
  departureAirportIata: string;
  arrivalAirportIata: string;
  departureTimeLocal: string;
  arrivalTimeLocal: string;
  departureDateLocal: string;
  cabinClass: CabinClass;
  passengerCount: number;
  adultCount?: number;
  childCount?: number;
  infantCount?: number;
  seatPrice: number;
  infantFarePerPassenger?: number;
  totalHoldPrice: number;
  expiresAt: string; // ISO Date string
  holdDurationSeconds: number; // e.g. 600 for 10 min
  returnFlightId?: string;
  returnFlightNumber?: string;
  returnDepartureAirportIata?: string;
  returnArrivalAirportIata?: string;
  returnCabinClass?: CabinClass;
}

export interface PassengerInput {
  firstName: string;
  lastName: string;
  passportNumber: string;
  dateOfBirth: string; // YYYY-MM-DD
  nationality?: string;
  passengerType?: PassengerType;
  extraBagsCount?: number;
  extraBaggageKg?: number;
  seatNumber?: string;
  returnSeatNumber?: string;
}

export interface SeatMapCell {
  seatNumber: string;
  column: string;
  occupied: boolean;
  position: 'window' | 'aisle' | 'middle';
}

export interface SeatMapRow {
  rowNumber: number;
  seats: SeatMapCell[];
}

export interface FlightSeatMapResponse {
  flightId: string;
  flightNumber?: string;
  cabinClass: BackendCabinClass;
  columns: string[];
  aisleAfterIndices: number[];
  totalSeats: number;
  occupiedCount: number;
  availableCount: number;
  rows: SeatMapRow[];
}

export interface SeatAssignmentInput {
  passengerIndex: number;
  seatNumber?: string | null;
  returnSeatNumber?: string | null;
}

export interface FlightPaymentRecord {
  _id: string;
  status: string;
  amount: number;
  currency: string;
  stripePaymentIntentId?: string;
  failureReason?: string;
  attempts?: number;
}

export interface PaymentInitResponse {
  payment: FlightPaymentRecord;
  clientSecret?: string;
}

export interface AirlineRecord {
  _id: string;
  name: string;
  iataCode: string;
  country: string;
  contactEmail?: string;
  website?: string;
  logoUrl?: string;
  isActive: boolean;
  baggagePolicy?: BaggagePolicy;
  cancellationPolicy?: CancellationPolicy;
}

export interface ManagedFlightsResponse {
  airline: AirlineRecord | null;
  flights: FlightDetail[];
}

export interface CreateCabinInput {
  cabinClass: BackendCabinClass;
  seatCount: number;
  price: number;
  freeBaggageBags: number;
  baggageMaxWeightKg: number;
}

export interface UpdateCabinInput {
  seatCount?: number;
  price?: number;
  freeBaggageBags?: number;
  baggageMaxWeightKg?: number;
}

export interface CreateFlightPayload {
  flightNumber: string;
  airlineId?: string;
  departureAirportIata: string;
  arrivalAirportIata: string;
  departureTimeLocal: string;
  arrivalTimeLocal: string;
  cabins: CreateCabinInput[];
}

export interface UpdateFlightSchedulePayload {
  departureTimeLocal?: string;
  arrivalTimeLocal?: string;
}

export interface ManifestPassenger {
  bookingReference: string;
  eTicketCode: string;
  cabinClass: BackendCabinClass;
  firstName: string;
  lastName: string;
  passportNumber: string;
  dateOfBirth: string;
  nationality: string;
  extraBaggageKg: number;
  extraBagsCount?: number;
}

export interface FlightManifestResponse {
  flightId: string;
  flightNumber: string;
  departureAirportIata: string;
  arrivalAirportIata: string;
  departureDateLocal: string;
  totalPassengers: number;
  passengers: ManifestPassenger[];
}
