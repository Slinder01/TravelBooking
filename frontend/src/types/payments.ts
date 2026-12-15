export type BookingType = "flight" | "hotel";
export type PaymentStatus = "pending" | "processing" | "succeeded" | "failed" | "refund_pending" | "refund_failed" | "refunded";
export type RefundStatus = "pending" | "succeeded" | "failed" | "not_applicable";

export interface PaymentRecord {
  _id: string;
  bookingType: BookingType;
  bookingId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  failureReason?: string;
  paidAt?: string;
  attempts?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface RefundRecord {
  _id: string;
  paymentId: string;
  bookingId: string;
  bookingType: BookingType;
  amount: number;
  currency: string;
  refundPercent: number;
  status: RefundStatus;
  policyApplied?: Record<string, unknown> & {
    reason?: string;
    tiers?: Array<{
      hoursBefore: number;
      refundPercent?: number;
      refundPercentage?: number;
    }>;
    freeCancellationHours?: number;
    refundPercentage?: number;
  };
  createdAt?: string;
}

export interface PaymentInit {
  payment: PaymentRecord;
  clientSecret?: string | null;
}

/** GET /bookings/:type/:id/policies */
export interface FlightPolicies {
  policySnapshot?: {
    cabinBagAllowanceKg?: number;
    checkedBagAllowanceKg?: number;
    excessBagFeePerKg?: number;
    extraBagPrice?: number | null;
    freeCancellationHours?: number;
    refundPercentage?: number;
    tiers?: Array<{
      hoursBefore: number;
      daysBefore?: number;
      refundPercentage?: number;
      refundPercent?: number;
    }>;
  };
  freeCancellationHours?: number;
  refundPercentage?: number;
}

export interface HotelPolicies {
  cancellationPolicy?: Array<{ hoursBefore: number; refundPercent: number }>;
  policySummary?: string;
}

export type BookingPolicies = FlightPolicies & HotelPolicies;

/** GET /bookings/:type/:id/payments */
export interface BookingPaymentHistory {
  bookingType: BookingType;
  bookingId: string;
  bookingStatus: string;
  policiesAcceptedAt: string | null;
  payments: PaymentRecord[];
  refunds: RefundRecord[];
}

/** What the payment page shows about the booking being paid for. */
export interface PaymentBookingSummary {
  type: BookingType;
  id: string;
  status: string;
  title: string;
  lines: Array<{ label: string; value: string }>;
  total?: { amount: number; currency: string };
  holdExpiresAt?: string;
  reference?: string;
}
