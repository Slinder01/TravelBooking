import { toast } from "sonner";
import {
  BackendCabinClass,
  CabinClass,
  CancelFlightBookingResponse,
  ChangeFlightResponse,
  ETicketPayload,
  Flight,
  FlightBookingRecord,
  FlightChangeOptionsResponse,
  FlightHoldSession,
  FlightPaymentRecord,
  FlightSeatMapResponse,
  PassengerInput,
  PaymentInitResponse,
  SeatAssignmentInput,
} from "@/types/flights";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...init?.headers,
    },
    credentials: "include",
  });

  if (!res.ok) {
    const errorBody = await res.json().catch(() => null);
    const message =
      (Array.isArray(errorBody?.message)
        ? errorBody.message[0]
        : errorBody?.message) ||
      (res.status === 401
        ? "Sign in to reserve seats on this flight"
        : res.status === 409
        ? "Selected seats are no longer available in this cabin"
        : res.statusText || "Request failed");
    throw new ApiError(res.status, message);
  }

  return res.json() as Promise<T>;
}

export interface CreateHoldPayload {
  flightId: string;
  cabinClass: BackendCabinClass;
  passengerCount: number;
  adults?: number;
  children?: number;
  infants?: number;
  returnFlightId?: string;
  returnCabinClass?: BackendCabinClass;
}

export function acquireSeatHold(payload: CreateHoldPayload): Promise<FlightBookingRecord> {
  return requestJson<FlightBookingRecord>("/api/flight-bookings/hold", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface SubmitBookingPayload {
  holdId: string;
  passengers: PassengerInput[];
  extraBaggageKg?: number;
  extraBagsCount?: number;
  acceptPolicies: boolean;
}

export function submitFlightBooking(payload: SubmitBookingPayload): Promise<FlightBookingRecord> {
  return requestJson<FlightBookingRecord>("/api/flight-bookings", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateFlightBooking(
  id: string,
  payload: Omit<SubmitBookingPayload, "holdId">
): Promise<FlightBookingRecord> {
  return requestJson<FlightBookingRecord>(`/api/flight-bookings/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function fetchFlightBookingById(id: string): Promise<FlightBookingRecord> {
  return requestJson<FlightBookingRecord>(`/api/flight-bookings/${id}`, {
    method: "GET",
  });
}

export function fetchMyFlightBookings(status?: string): Promise<FlightBookingRecord[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return requestJson<FlightBookingRecord[]>(`/api/flight-bookings${query}`, {
    method: "GET",
  });
}

export function fetchFlightETicket(id: string): Promise<ETicketPayload> {
  return requestJson<ETicketPayload>(`/api/flight-bookings/${id}/e-ticket`, {
    method: "GET",
  });
}

export function fetchFlightSeatMap(
  flightId: string,
  cabinClass?: BackendCabinClass | string
): Promise<FlightSeatMapResponse> {
  const query = cabinClass
    ? `?cabinClass=${encodeURIComponent(cabinClass)}`
    : "";
  return requestJson<FlightSeatMapResponse>(
    `/api/flights/${flightId}/seat-map${query}`,
    {
      method: "GET",
    }
  );
}

export function selectFlightSeats(
  bookingId: string,
  assignments: SeatAssignmentInput[]
): Promise<FlightBookingRecord> {
  return requestJson<FlightBookingRecord>(
    `/api/flight-bookings/${bookingId}/seat`,
    {
      method: "PATCH",
      body: JSON.stringify({ assignments }),
    }
  );
}

export function fetchFlightChangeOptions(
  bookingId: string,
  params?: { date?: string; returnDate?: string }
): Promise<FlightChangeOptionsResponse> {
  const qs = new URLSearchParams();
  if (params?.date) qs.set("date", params.date);
  if (params?.returnDate) qs.set("returnDate", params.returnDate);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  return requestJson<FlightChangeOptionsResponse>(
    `/api/flight-bookings/${bookingId}/change-options${query}`,
    {
      method: "GET",
    }
  );
}

export function changeFlightBooking(
  bookingId: string,
  payload: { newFlightId: string; newReturnFlightId?: string }
): Promise<ChangeFlightResponse> {
  return requestJson<ChangeFlightResponse>(
    `/api/flight-bookings/${bookingId}/change-flight`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function cancelPendingFlightChange(
  bookingId: string
): Promise<{ booking: FlightBookingRecord; cancelled: boolean }> {
  return requestJson<{ booking: FlightBookingRecord; cancelled: boolean }>(
    `/api/flight-bookings/${bookingId}/change-flight`,
    {
      method: "DELETE",
    }
  );
}

export function releaseFlightHold(id: string): Promise<FlightBookingRecord> {
  return requestJson<FlightBookingRecord>(`/api/flight-bookings/${id}/release`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function cancelFlightBooking(
  id: string,
  reason?: string
): Promise<CancelFlightBookingResponse> {
  return requestJson<CancelFlightBookingResponse>(`/api/flight-bookings/${id}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export async function acceptFlightPolicies(bookingId: string): Promise<{ success: boolean }> {
  await requestJson(`/api/bookings/flight/${bookingId}/accept-policies`, { method: "POST" });
  return { success: true };
}

export function createFlightPayment(bookingId: string): Promise<PaymentInitResponse> {
  return requestJson<PaymentInitResponse>("/api/payments", {
    method: "POST",
    body: JSON.stringify({ bookingType: "flight", bookingId }),
  });
}

export function fetchFlightPayment(paymentId: string): Promise<FlightPaymentRecord> {
  return requestJson<FlightPaymentRecord>(`/api/payments/${paymentId}`);
}

export function retryFlightPayment(paymentId: string): Promise<PaymentInitResponse> {
  return requestJson<PaymentInitResponse>(`/api/payments/${paymentId}/retry`, { method: "POST" });
}

export function createHoldSessionFromRecord(
  booking: FlightBookingRecord,
  flight: Flight,
  cabin: CabinClass,
  passengers: number,
  returnFlight?: Flight,
  returnCabin?: CabinClass
): FlightHoldSession {
  const rawExpiresAt = booking.holdExpiresAt || new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const diffSeconds = Math.max(1, Math.floor((new Date(rawExpiresAt).getTime() - Date.now()) / 1000));

  return {
    holdId: booking._id,
    flightId: flight._id,
    flightNumber: flight.flightNumber,
    airlineName: flight.airlineName,
    airlineLogoUrl: flight.airlineLogoUrl,
    departureAirportIata: flight.departureAirportIata,
    arrivalAirportIata: flight.arrivalAirportIata,
    departureTimeLocal: flight.departureTimeLocal,
    arrivalTimeLocal: flight.arrivalTimeLocal,
    departureDateLocal: flight.departureDateLocal,
    cabinClass: cabin,
    passengerCount: passengers,
    adultCount: booking.adultCount,
    childCount: booking.childCount,
    infantCount: booking.infantCount,
    seatPrice: booking.priceBreakdown.baseFarePerPassenger,
    infantFarePerPassenger: booking.priceBreakdown.infantFarePerPassenger,
    totalHoldPrice: booking.priceBreakdown.totalPrice,
    expiresAt: rawExpiresAt,
    holdDurationSeconds: Math.min(600, diffSeconds),
    ...(returnFlight
      ? {
          returnFlightId: returnFlight._id,
          returnFlightNumber: returnFlight.flightNumber,
          returnDepartureAirportIata: returnFlight.departureAirportIata,
          returnArrivalAirportIata: returnFlight.arrivalAirportIata,
          returnCabinClass: returnCabin || cabin,
        }
      : {}),
  };
}

export function handleHoldError(
  err: unknown,
  router: { push: (url: string) => void; refresh: () => void },
  returnPath: string
) {
  if (err instanceof ApiError) {
    if (err.status === 401) {
      toast.error("Sign in to reserve seats on this flight", {
        id: "flight-hold-status",
        action: {
          label: "Sign In",
          onClick: () => router.push(`/login?returnTo=${encodeURIComponent(returnPath)}`),
        },
      });
    } else {
      toast.error(err.message || "Failed to reserve seats", {
        id: "flight-hold-status",
      });
      if (err.status === 409) router.refresh();
    }
  } else {
    toast.error("Could not complete seat reservation", {
      id: "flight-hold-status",
    });
  }
}
