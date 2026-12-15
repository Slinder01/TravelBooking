import { PaymentHistory } from "@/components/payments/payment-history";
import { fetchPaymentHistory } from "@/lib/payments-server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingCancelButton } from "@/components/hotels/booking-cancel-button";
import { BookingReviewPanel } from "@/components/hotels/booking-review-panel";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { SignInPrompt } from "@/components/ui/sign-in-prompt";
import { fetchHotelBookingByIdServer } from "@/lib/bookings-server";
import { BookingPrice } from "./booking-price";

async function BookingDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await fetchHotelBookingByIdServer(id);

  if (!result.ok) {
    if (result.status === 401) {
      return (
        <SignInPrompt
          returnTo={`/hotel-bookings/${id}`}
          eyebrow="Hotel Bookings"
          message="Sign in to view this hotel reservation."
        />
      );
    }
    notFound();
  }

  const booking = result.data;

  const history = await fetchPaymentHistory("hotel", id);
  const hotelName =
    typeof booking.hotelId === "object" && booking.hotelId?.name
      ? booking.hotelId.name
      : String(booking.hotelId);

  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 flex-1 w-full space-y-6">
      <div className="space-y-2.5 border-b border-[var(--rule)] pb-6">
        <Link
          href="/hotel-bookings"
          className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors group"
        >
          <span className="w-8 h-8 rounded-full border border-[var(--rule)] group-hover:border-[var(--ink)] flex items-center justify-center transition-colors">
            <ArrowLeftIcon className="w-4 h-4" />
          </span>
          <span>Back to My Hotel Bookings</span>
        </Link>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ink)]">
            {hotelName}
          </h1>
          <span className="px-3 py-1 rounded-full border border-[var(--rule)] bg-[var(--panel-gray)] text-xs font-semibold text-[var(--ink)]">
            {booking.status}
          </span>
        </div>
        <p className="text-xs text-[var(--muted)] tabular-nums">
          Reservation #{booking.bookingReference ?? booking._id}
        </p>
      </div>

      <div className="border border-[var(--rule)] bg-white p-6 rounded-none rounded-br-[25px] space-y-3 tabular-nums">
        <p className="text-sm">
          Check-in:{" "}
          {new Date(booking.checkInDate).toLocaleDateString("en-GB", {
            timeZone: "UTC",
          })}
        </p>
        <p className="text-sm">
          Check-out:{" "}
          {new Date(booking.checkOutDate).toLocaleDateString("en-GB", {
            timeZone: "UTC",
          })}
        </p>

        {booking.rooms?.map(room => <p key={room.roomNumber}>
          Room {room.roomNumber} · {room.adults} {room.adults === 1 ? "adult" : "adults"} · {room.children} {room.children === 1 ? "child" : "children"}
        </p>)}
        {booking.totalPrice !== undefined && (
          <p className="text-sm font-semibold text-[var(--ink)]">
            Total{" "}
            <BookingPrice
              amount={booking.totalPrice}
              baseCurrency={booking.currency}
            />
          </p>
        )}
        <div className="pt-4">
          {booking.status.toUpperCase() === "PENDING_PAYMENT" && (
            <Link href={`/payments/hotel/${booking._id}`} className="inline-flex rounded-full bg-[var(--ink)] px-6 py-3 text-white">
              Continue to payment
            </Link>
          )}
          <BookingCancelButton
            bookingId={booking._id}
            status={booking.status}
            checkIn={booking.checkInDate}
            total={booking.totalPrice}
            currency={booking.currency}
            policy={booking.cancellationPolicy}
          />
        </div>
      </div>

      {history.ok && <PaymentHistory history={history.data} />}
      <BookingReviewPanel
        bookingId={booking._id}
        initialReview={booking.review}
        bookingStatus={booking.status}
        checkOutDate={booking.checkOutDate}
      />
    </section>
  );
}

export default function HotelBookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <PageTransition>
      <SuspenseReveal
        fallback={<div className="p-10">Loading reservation...</div>}
      >
        <BookingDetailLoader params={params} />
      </SuspenseReveal>
    </PageTransition>
  );
}