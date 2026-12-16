import Link from "next/link";
import { notFound } from "next/navigation";
import { HotelBookingPanel } from "@/components/hotels/hotel-booking-panel";
import { HotelDateRangeBar } from "@/components/hotels/hotel-date-range-bar";
import { HotelPhotoGallery } from "@/components/hotels/hotel-photo-gallery";
import { HotelReviewsSection } from "@/components/hotels/hotel-reviews-section";
import {
  ArrowLeftIcon,
  BedIcon,
  ClockIcon,
  DocumentTextIcon,
  HotelAmenityIcon,
  MapPinIcon,
  StarIcon,
} from "@/components/ui/icons";
import { FavouriteButton } from "@/components/ui/favourite-button";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { resolveHotelImages } from "@/lib/hotel-media";
import {
  fetchAvailableRoomsServer,
  fetchHotelByIdServer,
} from "@/lib/hotels-server";
import { fetchHotelReviewsServer } from "@/lib/reviews";
import type { HotelItem, HotelRoom } from "@/types/hotels";

type RawParams = { id: string };
type RawSearchParams = Record<string, string | string[] | undefined>;

function readParam(params: RawSearchParams, key: string): string | undefined {
  const val = params[key];
  return Array.isArray(val) ? val[0] : val;
}

function selectRoomsToDisplay(
  hotel: HotelItem,
  availableRooms: HotelRoom[],
  hasDateFilter: boolean
): HotelRoom[] {
  if (hasDateFilter) return availableRooms;
  return availableRooms.length > 0 ? availableRooms : hotel.rooms ?? [];
}

function HotelHeader({
  hotel,
  averageRating,
  reviewCount,
}: {
  hotel: HotelItem;
  averageRating: number | null;
  reviewCount: number;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[var(--rule)] pb-6">
      <div className="space-y-2.5">
        <Link
          href="/hotels"
          transitionTypes={["nav-back"]}
          className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors group"
        >
          <span className="w-8 h-8 rounded-full border border-[var(--rule)] group-hover:border-[var(--ink)] flex items-center justify-center transition-colors">
            <ArrowLeftIcon className="w-4 h-4" />
          </span>
          <span>Back to Hotels</span>
        </Link>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.025em] text-[var(--ink)]">
            {hotel.name}
          </h1>
          {typeof hotel.starRating === "number" && (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] text-xs font-semibold text-[var(--ink)] tabular-nums">
              <StarIcon className="w-3.5 h-3.5 text-[var(--terracotta)]" />
              <span>{hotel.starRating}-Star Property</span>
            </span>
          )}
        </div>
        <p className="text-sm text-[var(--muted)] flex items-center gap-1.5">
          <MapPinIcon className="w-4 h-4 shrink-0" />
          <span>
            {[hotel.address, hotel.city, hotel.country].filter(Boolean).join(", ")}
          </span>
        </p>
      </div>

      <div className="flex flex-wrap items-center sm:items-end gap-4">
        {averageRating !== null && averageRating > 0 && reviewCount > 0 && (
          <div className="text-left sm:text-right space-y-1 tabular-nums">
            <div className="inline-flex items-center gap-1.5 text-lg font-bold text-[var(--ink)]">
              <StarIcon className="w-4 h-4 text-[var(--ink)]" />
              <span>{averageRating.toFixed(1)} / 5</span>
            </div>
            <p className="text-xs text-[var(--muted)]">
              {reviewCount} {reviewCount === 1 ? "guest review" : "guest reviews"}
            </p>
          </div>
        )}
        <FavouriteButton itemType="hotel" itemId={hotel._id} />
      </div>
    </div>
  );
}

function formatCancellationSummary(hotel: HotelItem): string | null {
  const tiers = hotel.policies?.cancellationTiers;
  if (tiers && tiers.length > 0) {
    const fullRefundTier = [...tiers]
      .filter((t) => t.refundPercentage === 100)
      .sort((a, b) => (a.hoursBefore ?? (a.daysBefore ?? 0) * 24) - (b.hoursBefore ?? (b.daysBefore ?? 0) * 24))[0];
    if (fullRefundTier) {
      const days =
        fullRefundTier.daysBefore ??
        fullRefundTier.daysBeforeCheckIn ??
        (fullRefundTier.hoursBefore ? Math.round(fullRefundTier.hoursBefore / 24) : undefined);
      if (days && days > 0) {
        return `Free cancellation up to ${days} ${days === 1 ? "day" : "days"} before check-in`;
      }
    }
  }
  const freeHours = hotel.policies?.freeCancellationHours;
  if (typeof freeHours === "number" && freeHours > 0) {
    if (freeHours >= 24 && freeHours % 24 === 0) {
      const days = freeHours / 24;
      return `Free cancellation up to ${days} ${days === 1 ? "day" : "days"} before check-in`;
    }
    return `Free cancellation up to ${freeHours}h before check-in`;
  }
  return null;
}

function HotelOverviewCard({ hotel }: { hotel: HotelItem }) {
  const checkInTime =
    hotel.policies?.checkInTime ?? hotel.checkInTime;
  const checkOutTime =
    hotel.policies?.checkOutTime ?? hotel.checkOutTime;
  const cancellationSummary = formatCancellationSummary(hotel);
  const hasAmenities = Boolean(hotel.amenities && hotel.amenities.length > 0);
  if (!hotel.description && !hasAmenities && !checkInTime && !checkOutTime && !cancellationSummary) {
    return null;
  }

  return (
    <div className="border border-[var(--rule)] bg-white p-6 sm:p-7 rounded-none rounded-br-[25px] space-y-6">
      {hotel.description && (
        <p className="text-[15px] sm:text-base leading-relaxed text-[var(--ink)]/90 max-w-4xl">
          {hotel.description}
        </p>
      )}

      {(hasAmenities || checkInTime || checkOutTime || cancellationSummary) && (
        <div className="pt-5 border-t border-[var(--rule)] flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
          {hasAmenities && (
            <div className="flex flex-wrap items-center gap-2.5">
              {hotel.amenities!.map((amenity) => (
                <span
                  key={amenity}
                  className="inline-flex items-center gap-2 px-3.5 py-2 border border-[var(--rule)] bg-[var(--panel-gray)]/45 text-xs font-semibold text-[var(--ink)]"
                >
                  <HotelAmenityIcon
                    amenity={amenity}
                    className="w-4 h-4 text-[var(--ink)]/80 shrink-0"
                  />
                  <span>{amenity}</span>
                </span>
              ))}
            </div>
          )}

          {(checkInTime || checkOutTime || cancellationSummary) && (
            <div className="flex flex-col sm:flex-row lg:flex-col sm:items-center lg:items-end gap-2.5 text-xs font-medium text-[var(--muted)] tabular-nums shrink-0">
              {(checkInTime || checkOutTime) && (
                <div className="inline-flex items-center gap-2 text-[var(--ink)]">
                  <ClockIcon className="w-4 h-4 text-[var(--ink)] shrink-0" />
                  <span>
                    {[
                      checkInTime ? `Check-in ${checkInTime}` : "",
                      checkOutTime ? `Check-out ${checkOutTime}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
              )}
              {cancellationSummary && (
                <div className="inline-flex items-center gap-2 text-[var(--muted)]">
                  <DocumentTextIcon className="w-4 h-4 text-[var(--status-confirmed)] shrink-0" />
                  <span>{cancellationSummary}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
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

  const hasFullDateRange = Boolean(checkIn && checkOut);
  const [hotel, availableRooms] = await Promise.all([
    fetchHotelByIdServer(id),
    hasFullDateRange
      ? fetchAvailableRoomsServer(id, checkIn, checkOut)
      : Promise.resolve([] as HotelRoom[]),
  ]);

  if (!hotel) {
    notFound();
  }

  const reviewSummary = await fetchHotelReviewsServer(
    hotel._id || id,
    hotel.averageRating,
    hotel.reviewCount
  );

  const roomsToDisplay = selectRoomsToDisplay(
    hotel,
    availableRooms,
    hasFullDateRange
  );
  const galleryImages = resolveHotelImages(hotel.images, hotel.city);

  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 flex-1 w-full space-y-8">
      <HotelHeader
        hotel={hotel}
        averageRating={reviewSummary.averageRating}
        reviewCount={reviewSummary.reviewCount}
      />

      <HotelPhotoGallery
        hotelName={hotel.name}
        images={galleryImages}
        heroTransitionName={`hotel-hero-${hotel._id}`}
      />

      <HotelOverviewCard hotel={hotel} />

      <HotelDateRangeBar
        hotelId={hotel._id || id}
        initialCheckIn={checkIn}
        initialCheckOut={checkOut}
      />

      <div className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-2xl font-bold tracking-tight text-[var(--ink)] inline-flex items-center gap-2.5">
            <BedIcon className="w-5 h-5 text-[var(--ink)]" />
            <span>{hasFullDateRange ? "Available Rooms" : "Rooms"}</span>
          </h2>
          {roomsToDisplay.length > 0 && (
            <span className="text-xs font-medium text-[var(--muted)] tabular-nums">
              {roomsToDisplay.length} {roomsToDisplay.length === 1 ? "room" : "rooms"}
            </span>
          )}
        </div>

        {roomsToDisplay.length === 0 ? (
          <div className="border border-[var(--rule)] bg-white p-8 rounded-none rounded-br-[25px]">
            <p className="text-sm text-[var(--muted)]">
              No rooms available for the selected dates. Try different dates or
              clear the date filter above.
            </p>
          </div>
        ) : (
          <HotelBookingPanel
            hotelId={hotel._id || id}
            hotelName={hotel.name}
            hotelImages={galleryImages}
            checkIn={checkIn}
            checkOut={checkOut}
            rooms={roomsToDisplay}
          />
        )}
      </div>

      <HotelReviewsSection
        initialReviews={reviewSummary.reviews}
        initialAverageRating={reviewSummary.averageRating}
        initialReviewCount={reviewSummary.reviewCount}
      />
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
