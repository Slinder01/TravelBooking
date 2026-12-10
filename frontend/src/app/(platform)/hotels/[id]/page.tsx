import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import {
  fetchAvailableRoomsServer,
  fetchHotelByIdServer,
} from "@/lib/hotels-server";
import { HotelRoom } from "@/types/hotels";

type RawParams = { id: string };
type RawSearchParams = Record<string, string | string[] | undefined>;

function readParam(params: RawSearchParams, key: string): string | undefined {
  const val = params[key];
  return Array.isArray(val) ? val[0] : val;
}

function getRoomLabel(room: HotelRoom, index: number): string {
  return room.name || room.roomType || `Room ${index + 1}`;
}

function getRoomOccupancy(room: HotelRoom): number | undefined {
  return room.maxOccupancy ?? room.capacity;
}

async function HotelDetailLoader({
  params,
  searchParams,
}: {
  params: Promise<RawParams>;
  searchParams: Promise<RawSearchParams>;
}) {
  const [{ id }, resolvedQuery] = await Promise.all([params, searchParams]);
  const checkIn = readParam(resolvedQuery, "checkIn");
  const checkOut = readParam(resolvedQuery, "checkOut");

  const [hotel, availableRooms] = await Promise.all([
    fetchHotelByIdServer(id),
    fetchAvailableRoomsServer(id, checkIn, checkOut),
  ]);

  if (!hotel) {
    notFound();
  }

  const roomsToDisplay =
    availableRooms.length > 0 ? availableRooms : hotel.rooms ?? [];

  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 flex-1 w-full space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-6">
        <div className="space-y-1.5">
          <Link
            href="/hotels"
            className="text-sm text-[var(--muted)] inline-block"
          >
            Back to Hotels Search
          </Link>
          <h1 className="text-3xl sm:text-4xl font-normal tracking-tight">
            {hotel.name}
          </h1>
          <p className="text-sm text-[var(--muted)]">
            {[hotel.address, hotel.city, hotel.country].filter(Boolean).join(", ")}
          </p>
        </div>

        <div className="text-left sm:text-right space-y-1 tabular-nums">
          {typeof hotel.averageRating === "number" && (
            <p className="text-sm">Rating: {hotel.averageRating.toFixed(1)} / 5</p>
          )}
          {typeof hotel.starRating === "number" && (
            <p className="text-sm text-[var(--muted)]">
              {hotel.starRating}-Star Property
            </p>
          )}
        </div>
      </div>

      {hotel.description && (
        <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6">
          <p className="text-base leading-relaxed">{hotel.description}</p>
        </div>
      )}

      <form
        method="GET"
        className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 flex flex-col sm:flex-row sm:items-end gap-4"
      >
        <label className="flex flex-col gap-1.5 text-sm">
          <span>Check-in Date</span>
          <input
            type="date"
            name="checkIn"
            defaultValue={checkIn ?? ""}
            className="border border-[var(--rule)] bg-transparent px-3 py-2 rounded-none tabular-nums"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span>Check-out Date</span>
          <input
            type="date"
            name="checkOut"
            defaultValue={checkOut ?? ""}
            className="border border-[var(--rule)] bg-transparent px-3 py-2 rounded-none tabular-nums"
          />
        </label>

        <button
          type="submit"
          className="border border-[var(--rule)] px-6 py-2.5 text-sm rounded-full cursor-pointer"
        >
          Check Room Availability
        </button>
      </form>

      <div className="space-y-4">
        <h2 className="text-2xl font-normal">
          {checkIn || checkOut ? "Available Rooms" : "Rooms"}
        </h2>

        {roomsToDisplay.length === 0 ? (
          <div className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6">
            <p className="text-sm">
              No rooms available for the selected dates. Try different dates or
              reset the date filter.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {roomsToDisplay.map((room, index) => {
              const occupancy = getRoomOccupancy(room);
              return (
                <article
                  key={room._id || `${getRoomLabel(room, index)}-${index}`}
                  className="border border-[var(--rule)] bg-[var(--panel-gray)] p-6 rounded-none rounded-br-[25px] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                >
                  <div className="space-y-1">
                    <h3 className="text-lg font-normal">
                      {getRoomLabel(room, index)}
                    </h3>
                    {room.description && (
                      <p className="text-sm text-[var(--muted)]">
                        {room.description}
                      </p>
                    )}
                    {typeof occupancy === "number" && (
                      <p className="text-sm tabular-nums">
                        Max Guests: {occupancy}
                      </p>
                    )}
                  </div>

                  <div className="text-left sm:text-right tabular-nums">
                    <p className="text-lg">
                      ${Number(room.pricePerNight).toLocaleString()} / night
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function HotelDetailSkeleton() {
  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 flex-1 w-full space-y-6 animate-pulse">
      <div className="h-12 w-80 bg-[var(--panel-gray)]" />
      <div className="h-32 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
      <div className="h-44 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
    </div>
  );
}

export default function HotelDetailPage({
  params,
  searchParams,
}: {
  params: Promise<RawParams>;
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <PageTransition>
      <SuspenseReveal fallback={<HotelDetailSkeleton />}>
        <HotelDetailLoader params={params} searchParams={searchParams} />
      </SuspenseReveal>
    </PageTransition>
  );
}