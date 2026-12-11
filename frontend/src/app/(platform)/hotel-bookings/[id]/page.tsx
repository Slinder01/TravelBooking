import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingCancelButton } from "@/components/hotels/booking-cancel-button";
import { BookingReviewPanel } from "@/components/hotels/booking-review-panel";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { fetchHotelBookingByIdServer } from "@/lib/bookings-server";

async function BookingDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const booking = await fetchHotelBookingByIdServer(id);

  if (!booking) {
    notFound();
  }

  const hotelName =
    typeof booking.hotelId === "object" && booking.hotelId?.name
      ? booking.hotelId.name
      : String(booking.hotelId);

  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 flex-1 w-full space-y-6">
      <div className="space-y-1.5 border-b border-[var(--rule)] pb-6">
        <Link
          href="/hotel-bookings"
          className="text-sm text-[var(--muted)] inline-block"
        >
          Back to My Hotel Bookings
        </Link>
        <h1 className="text-3xl sm:text-4xl font-normal tracking-tight">
          Reservation #{booking._id}
        </h1>
        <p className="text-sm text-[var(--muted)] tabular-nums">
          Property: {hotelName} • Status: {booking.status}
        </p>
      </div>

      <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 rounded-none rounded-br-[25px] space-y-3 tabular-nums">
        <p className="text-sm">
          Check-in: {new Date(booking.checkInDate).toLocaleDateString()}
        </p>
        <p className="text-sm">
          Check-out: {new Date(booking.checkOutDate).toLocaleDateString()}
        </p>

        <div className="pt-4">
          <BookingCancelButton
            bookingId={booking._id}
            status={booking.status}
          />
        </div>
      </div>

      <BookingReviewPanel
        bookingId={booking._id}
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