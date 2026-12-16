"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  HotelSelectDropdown,
  type VoyaSelectOption,
} from "@/components/hotels/hotel-search-popovers";
import {
  FlightBookingRecord,
  FlightBookingStatus,
  FlightDetail,
  FlightManifestResponse,
} from "@/types/flights";
import {
  downloadManifestCsv,
  fetchFlightBookings,
  fetchManifestJson,
} from "@/lib/moderator-airline-api";
import { AirplaneIcon } from "@/components/ui/icons";
import {
  ConfirmedPassengerManifestSection,
  FlightBookingsLedgerSection,
  FlightManifestSummaryCard,
  ManifestJsonDialog,
} from "./flight-manifest-sections";

interface FlightManifestPanelProps {
  flights: FlightDetail[];
  initialFlightId?: string;
  airlineName: string;
}

type BookingStatusFilter = "ALL" | FlightBookingStatus;

async function loadFlightManifestBundle(flightId: string) {
  const [manifestRes, bookingsRes] = await Promise.all([
    fetchManifestJson(flightId),
    fetchFlightBookings(flightId),
  ]);
  return { manifestRes, bookingsRes };
}

export function FlightManifestPanel({
  flights,
  initialFlightId,
  airlineName,
}: FlightManifestPanelProps) {
  const resolvedInitialId =
    initialFlightId && flights.some((f) => f._id === initialFlightId)
      ? initialFlightId
      : flights[0]?._id || "";
  const [selectedFlightId, setSelectedFlightId] = useState<string>(resolvedInitialId);
  const [manifest, setManifest] = useState<FlightManifestResponse | null>(null);
  const [bookings, setBookings] = useState<FlightBookingRecord[]>([]);
  const [bookingStatusFilter, setBookingStatusFilter] =
    useState<BookingStatusFilter>("ALL");
  const [bookingsPage, setBookingsPage] = useState(1);
  const [manifestPage, setManifestPage] = useState(1);
  const [isLoading, setIsLoading] = useState(() => Boolean(resolvedInitialId));
  const [isDownloading, setIsDownloading] = useState(false);
  const [isJsonModalOpen, setIsJsonModalOpen] = useState(false);

  useEffect(() => {
    if (!selectedFlightId) return;
    let isCancelled = false;
    loadFlightManifestBundle(selectedFlightId)
      .then(({ manifestRes, bookingsRes }) => {
        if (isCancelled) return;
        setManifest(manifestRes.success && manifestRes.manifest ? manifestRes.manifest : null);
        setBookings(bookingsRes.success ? bookingsRes.bookings : []);
      })
      .finally(() => {
        setIsLoading(false);
      });
    return () => {
      isCancelled = true;
    };
  }, [selectedFlightId]);

  const selectedFlight = flights.find((f) => f._id === selectedFlightId);

  const handleSelectFlight = (flightId: string) => {
    setSelectedFlightId(flightId);
    setBookingStatusFilter("ALL");
    setBookingsPage(1);
    setManifestPage(1);
    if (flightId) setIsLoading(true);
  };

  const handleDownloadCsv = async () => {
    if (!selectedFlight || isDownloading) return;
    setIsDownloading(true);
    try {
      const res = await downloadManifestCsv(
        selectedFlight._id,
        `manifest-${selectedFlight.flightNumber}.csv`
      );
      if (res.success) {
        toast.success("Passenger manifest CSV downloaded");
      } else {
        toast.error(res.error || "Failed to download CSV");
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const handleOpenJson = () => {
    setIsJsonModalOpen(true);
  };

  const handleCopyJson = () => {
    if (!manifest) return;
    navigator.clipboard.writeText(JSON.stringify(manifest, null, 2));
    toast.success("Manifest JSON copied to clipboard");
  };

  if (flights.length === 0) {
    return (
      <div className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-12 text-center space-y-3">
        <AirplaneIcon className="w-10 h-10 text-[var(--muted)] mx-auto" />
        <h2 className="text-base font-bold text-[var(--ink)]">No Flights Scheduled</h2>
        <p className="text-xs text-[var(--muted)] max-w-sm mx-auto">
          Schedule flights for {airlineName} to view bookings, passenger manifests, and export passenger records.
        </p>
      </div>
    );
  }

  const confirmedBookingsCount = bookings.filter((b) => b.status === "CONFIRMED").length;
  const cancelledBookingsCount = bookings.filter((b) => b.status === "CANCELLED").length;
  const passengers = manifest?.passengers || [];
  const flightOptions: VoyaSelectOption[] = flights.map((f) => ({
    value: f._id,
    label: `${f.flightNumber} · ${f.departureAirportIata} → ${f.arrivalAirportIata}`,
    sublabel: f.departureDateLocal || "Scheduled",
  }));

  return (
    <div className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-6 sm:p-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="text-base font-bold text-[var(--ink)]">
            Flight Bookings &amp; Passenger Manifests
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Review confirmed and cancelled bookings, inspect passenger manifests, and export records.
          </p>
        </div>
        <div className="w-full sm:w-[290px] shrink-0">
          <HotelSelectDropdown
            ariaLabel="Select Flight"
            value={selectedFlightId}
            options={flightOptions}
            onChange={handleSelectFlight}
            placeholder="Select flight"
          />
        </div>
      </div>

      {selectedFlight && (
        <FlightManifestSummaryCard
          selectedFlight={selectedFlight}
          isLoading={isLoading}
          isDownloading={isDownloading}
          confirmedBookingsCount={confirmedBookingsCount}
          cancelledBookingsCount={cancelledBookingsCount}
          manifest={manifest}
          onOpenJson={handleOpenJson}
          onDownloadCsv={() => void handleDownloadCsv()}
        />
      )}

      <FlightBookingsLedgerSection
        bookings={bookings}
        bookingStatusFilter={bookingStatusFilter}
        bookingsPage={bookingsPage}
        isLoading={isLoading}
        onSelectFilter={(nextFilter) => {
          setBookingStatusFilter(nextFilter);
          setBookingsPage(1);
        }}
        onPageChange={setBookingsPage}
      />

      <ConfirmedPassengerManifestSection
        passengers={passengers}
        manifestPage={manifestPage}
        isLoading={isLoading}
        onPageChange={setManifestPage}
      />

      <ManifestJsonDialog
        isOpen={isJsonModalOpen}
        onClose={() => setIsJsonModalOpen(false)}
        flightNumber={selectedFlight?.flightNumber}
        manifest={manifest}
        onCopyJson={handleCopyJson}
      />
    </div>
  );
}
