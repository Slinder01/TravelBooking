import Link from "next/link";
import type { BookingPaymentHistory } from "@/types/payments";
import { formatDateTime, formatPaymentAmount } from "@/lib/payment-format";
import { PaymentStatusTag, RefundStatusTag } from "./payment-ui";

/** PAY-01 / PAY-03: every payment attempt and refund for a booking. */
export function PaymentHistory({ history }: { history: BookingPaymentHistory }) {
  const { payments, refunds } = history;
  if (payments.length === 0 && refunds.length === 0) return null;

  return (
    <section className="border-t border-[var(--rule)] pt-6">
      <h2 className="text-[22px] font-bold tracking-[-0.01em]">Payment activity</h2>

      {payments.length > 0 && (
        <ul className="mt-4 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
          {payments.map((p) => (
            <li key={p._id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div className="min-w-0">
                <Link href={`/payments/status/${p._id}`} className="font-semibold tabular-nums hover:underline underline-offset-4">
                  {formatPaymentAmount(p.amount, p.currency)}
                </Link>
                <p className="text-xs text-[var(--muted)] tabular-nums">
                  {formatDateTime(p.paidAt || p.updatedAt || p.createdAt)}
                  {p.attempts && p.attempts > 1 ? ` · ${p.attempts} attempts` : ""}
                </p>
                {p.status === "failed" && p.failureReason && <p className="mt-1 text-xs text-[var(--status-alert)]">{p.failureReason}</p>}
              </div>
              {p.status === "refunded" && !refunds.some(r => r.paymentId === p._id && r.status === "succeeded")
                ? <span className="text-xs">See refund activity</span>
                : <PaymentStatusTag status={p.status} />}
            </li>
          ))}
        </ul>
      )}

      {refunds.length > 0 && (
        <>
          <h3 className="mt-6 text-[13px] font-semibold">Refunds</h3>
          <ul className="mt-2 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
            {refunds.map((r) => (
              <li key={r._id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <Link href={`/refunds/${r._id}`} className="font-semibold tabular-nums hover:underline underline-offset-4">
                    {formatPaymentAmount(r.amount, r.currency)}
                  </Link>
                  <p className="text-xs text-[var(--muted)] tabular-nums">
                    {r.refundPercent}% of the amount paid · {formatDateTime(r.createdAt)}
                  </p>
                </div>
                <RefundStatusTag status={r.status} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
