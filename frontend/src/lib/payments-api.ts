import type {
  BookingPaymentHistory,
  BookingPolicies,
  BookingType,
  PaymentInit,
  PaymentRecord,
  RefundRecord,
} from "@/types/payments";
import { fetchWithSession } from "./session-refresh";

/** Browser-side payment calls (PAY-01, PAY-02, PAY-03) through the /api rewrite with the auth cookie. */
export class PaymentApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "PaymentApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetchWithSession(path, {
      ...init,
      headers: { Accept: "application/json", ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
    });
  } catch {
    throw new PaymentApiError(0, "We could not reach the server. Check your connection and try again.");
  }
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const raw = payload?.message;
    throw new PaymentApiError(
      res.status,
      (Array.isArray(raw) ? raw.join(". ") : raw) || (res.status === 401 ? "Please sign in to continue." : "Something went wrong. Please try again.")
    );
  }
  return payload as T;
}

export const paymentsApi = {
  policies: (type: BookingType, bookingId: string) =>
    request<BookingPolicies>(`/api/bookings/${type}/${bookingId}/policies`),
  acceptPolicies: (type: BookingType, bookingId: string) =>
    request<unknown>(`/api/bookings/${type}/${bookingId}/accept-policies`, { method: "POST" }),
  history: (type: BookingType, bookingId: string) =>
    request<BookingPaymentHistory>(`/api/bookings/${type}/${bookingId}/payments`),
  create: (type: BookingType, bookingId: string) =>
    request<PaymentInit>("/api/payments", { method: "POST", body: JSON.stringify({ bookingType: type, bookingId }) }),
  retry: (paymentId: string) => request<PaymentInit>(`/api/payments/${paymentId}/retry`, { method: "POST" }),
  /** The backend re-checks Stripe when the payment is still pending, so polling this is safe. */
  get: (paymentId: string) => request<PaymentRecord>(`/api/payments/${paymentId}`),
  refund: (refundId: string) => request<RefundRecord>(`/api/refunds/${refundId}`),
};
