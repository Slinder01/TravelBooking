import Link from "next/link";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { fetchUserHotelBookingsServer } from "@/lib/bookings-server";

async function HotelBookingsListLoader() {
  const bookings = await fetchUserHotelBookingsServer();

  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 flex-1 w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-6">
        <div className="space-y-1">
          <h1 className="text-3xl sm:text-4xl font-normal tracking-tight">
            My Hotel Bookings
          </h1>
          <p className="text-sm text-[var(--muted)] tabular-nums">
            {bookings.length} reservation(s)
          </p>
        </div>
        <Link
          href="/hotels"
          className="border border-[var(--rule)] px-5 py-2 text-sm rounded-full"
        >
          Search Hotels
        </Link>
      </div>

      {bookings.length === 0 ? (
        <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6">
          <p className="text-sm">
            No hotel reservations found yet. Sign in and select rooms on a
            hotel page to book.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const hotelLabel =
              typeof booking.hotelId === "object" && booking.hotelId?.name
                ? booking.hotelId.name
                : String(booking.hotelId);
            return (
              <article
                key={booking._id}
                className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 rounded-none rounded-br-[25px] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 tabular-nums"
              >
                <div className="space-y-1">
                  <h2 className="text-lg font-normal">{hotelLabel}</h2>
                  <p className="text-sm text-[var(--muted)]">
                    Ref #{booking._id} • Status: {booking.status}
                  </p>
                  <p className="text-sm">
                    {new Date(booking.checkInDate).toLocaleDateString()} →{" "}
                    {new Date(booking.checkOutDate).toLocaleDateString()}
                  </p>
                </div>

                <Link
                  href={`/hotel-bookings/${booking._id}`}
                  className="border border-[var(--rule)] px-5 py-2 text-sm rounded-full self-start sm:self-center"
                >
                  View Details
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function HotelBookingsPage() {
  return (
    <PageTransition>
      <SuspenseReveal fallback={<div className="p-10">Loading bookings...</div>}>
        <HotelBookingsListLoader />
      </SuspenseReveal>
    </PageTransition>
  );
}