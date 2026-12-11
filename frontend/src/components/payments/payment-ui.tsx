import { cn } from "@/lib/utils";
import type { PaymentStatus, RefundStatus } from "@/types/payments";

const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  pending: "Awaiting payment",
  processing: "Processing",
  succeeded: "Paid",
  failed: "Failed",
  refunded: "Refunded",
};

const REFUND_LABELS: Record<RefundStatus, string> = {
  pending: "Refund pending",
  succeeded: "Refunded",
  failed: "Refund failed",
  not_applicable: "No refund due",
};

const TONES = {
  hold: "border-[var(--status-hold)] bg-[var(--status-hold-bg)] text-[var(--status-hold)]",
  confirmed: "border-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)]",
  alert: "border-[var(--status-alert)] bg-[var(--status-alert-bg)] text-[var(--status-alert)]",
  neutral: "border-[var(--rule)] bg-white text-[var(--muted)]",
};

export function PaymentStatusTag({ status, className }: { status: PaymentStatus; className?: string }) {
  const tone = status === "succeeded" ? "confirmed" : status === "failed" ? "alert" : status === "refunded" ? "neutral" : "hold";
  return <Tag tone={tone} className={className}>{PAYMENT_LABELS[status] ?? status}</Tag>;
}

export function RefundStatusTag({ status, className }: { status: RefundStatus; className?: string }) {
  const tone = status === "succeeded" ? "confirmed" : status === "failed" ? "alert" : status === "not_applicable" ? "neutral" : "hold";
  return <Tag tone={tone} className={className}>{REFUND_LABELS[status] ?? status}</Tag>;
}

function Tag({ tone, className, children }: { tone: keyof typeof TONES; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-[11px] font-semibold", TONES[tone], className)}>
      {children}
    </span>
  );
}

export function formatPaymentAmount(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export function formatDateTime(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? ""
    : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);
}
