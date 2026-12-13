"use client";

import { useMemo, useRef, useState } from "react";
import { HotelSelectDropdown } from "@/components/hotels/hotel-search-popovers";
import { AirplaneIcon, BuildingsIcon, CloseIcon, PlusIcon } from "@/components/ui/icons";
import { itinerariesApi } from "@/lib/itineraries-api";
import { formatMoney } from "@/lib/itinerary-format";
import { fetchWithSession } from "@/lib/session-refresh";
import { cn } from "@/lib/utils";
import type { HotelBookingRecord } from "@/types/bookings";
import type { FlightBookingRecord } from "@/types/flights";
import type { ItineraryDay, LinkedBooking } from "@/types/itineraries";
import type { RunAction } from "./day-card";
import { btnOutline, btnPrimary, labelClass, Notice } from "./itinerary-ui";

const ACTIVE_STATUS_RE = /^(confirmed|completed)$/i;

interface CandidateBooking {
  key: string;
  bookingType: "flight" | "hotel";
  bookingId: string;
  label: string;
  sublabel: string;
}

function normalizeArray<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === "object") {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec.items)) return rec.items as T[];
    if (Array.isArray(rec.data)) return rec.data as T[];
    if (Array.isArray(rec.bookings)) return rec.bookings as T[];
  }
  return [];
}

function formatFlightCandidate(b: FlightBookingRecord): CandidateBooking {
  const flight = typeof b.flightId === "object" && b.flightId ? b.flightId : null;
  const route =
    flight?.flightNumber && flight.departureAirportIata && flight.arrivalAirportIata
      ? `${flight.flightNumber} ${flight.departureAirportIata} -> ${flight.arrivalAirportIata}`
      : flight?.flightNumber || b.bookingReference || `Flight ${b._id.slice(-6).toUpperCase()}`;
  const amount = b.priceBreakdown?.totalPrice ?? 0;
  const currency = b.priceBreakdown?.currency ?? "EGP";
  const ref = b.bookingReference || `FLT-${b._id.slice(-6).toUpperCase()}`;
  return {
    key: `flight:${b._id}`,
    bookingType: "flight",
    bookingId: b._id,
    label: route,
    sublabel: `Flight · ${ref} · ${formatMoney(amount, currency)}`,
  };
}

function formatHotelCandidate(b: HotelBookingRecord): CandidateBooking {
  const hotel = typeof b.hotelId === "object" && b.hotelId ? b.hotelId : null;
  const name = hotel?.name || `Hotel ${b._id.slice(-6).toUpperCase()}`;
  const amount = b.totalPrice ?? 0;
  const currency = b.currency ?? "EGP";
  const ref = b.bookingReference || `HTL-${b._id.slice(-6).toUpperCase()}`;
  return {
    key: `hotel:${b._id}`,
    bookingType: "hotel",
    bookingId: b._id,
    label: name,
    sublabel: `Hotel · ${ref} · ${formatMoney(amount, currency)}`,
  };
}

/** Confirmed flight and hotel bookings linked to specific itinerary days. */
export function LinkedBookingsPanel({
  itineraryId,
  days,
  linkedBookings,
  busy,
  run,
}: {
  itineraryId: string;
  days: ItineraryDay[];
  linkedBookings: LinkedBooking[];
  busy: boolean;
  run: RunAction;
}) {
  const [open, setOpen] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<CandidateBooking[]>([]);
  const [selectedBookingKey, setSelectedBookingKey] = useState("");
  const [selectedDayId, setSelectedDayId] = useState(days[0]?._id ?? "");
  const loadSeqRef = useRef(0);

  const dayById = useMemo(
    () => new Map(days.map((d) => [d._id, d])),
    [days]
  );

  const alreadyLinkedKeys = useMemo(
    () => new Set(linkedBookings.map((l) => `${l.bookingType}:${l.bookingId}`)),
    [linkedBookings]
  );

  const availableCandidates = useMemo(
    () => candidates.filter((c) => !alreadyLinkedKeys.has(c.key)),
    [candidates, alreadyLinkedKeys]
  );

  const effectiveDayId = dayById.has(selectedDayId) ? selectedDayId : (days[0]?._id ?? "");
  const effectiveBookingKey = availableCandidates.some((c) => c.key === selectedBookingKey)
    ? selectedBookingKey
    : (availableCandidates[0]?.key ?? "");

  const openPicker = () => {
    setOpen(true);
    setLoadingBookings(true);
    setLoadError(null);
    const seq = ++loadSeqRef.current;

    Promise.all([
      fetchWithSession("/api/flight-bookings", { headers: { Accept: "application/json" } }),
      fetchWithSession("/api/hotel-bookings", { headers: { Accept: "application/json" } }),
    ])
      .then(async ([flightsRes, hotelsRes]) => {
        const flightsJson = flightsRes.ok ? await flightsRes.json().catch(() => []) : [];
        const hotelsJson = hotelsRes.ok ? await hotelsRes.json().catch(() => []) : [];
        if (!flightsRes.ok && !hotelsRes.ok) {
          throw new Error("Could not load your confirmed bookings.");
        }
        const flightList = normalizeArray<FlightBookingRecord>(flightsJson)
          .filter((b) => ACTIVE_STATUS_RE.test(String(b.status ?? "")))
          .map(formatFlightCandidate);
        const hotelList = normalizeArray<HotelBookingRecord>(hotelsJson)
          .filter((b) => ACTIVE_STATUS_RE.test(String(b.status ?? "")))
          .map(formatHotelCandidate);
        if (loadSeqRef.current === seq) {
          setCandidates([...flightList, ...hotelList]);
        }
      })
      .catch((err) => {
        if (loadSeqRef.current === seq) {
          setLoadError(err instanceof Error ? err.message : "Could not load your confirmed bookings.");
        }
      })
      .finally(() => {
        if (loadSeqRef.current === seq) setLoadingBookings(false);
      });
  };

  const dayOptions = useMemo(
    () =>
      days.map((d) => ({
        value: d._id,
        label: `Day ${d.dayNumber} · ${d.city}`,
      })),
    [days]
  );

  const bookingOptions = useMemo(
    () =>
      availableCandidates.map((c) => ({
        value: c.key,
        label: c.label,
        sublabel: c.sublabel,
      })),
    [availableCandidates]
  );

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = availableCandidates.find((c) => c.key === effectiveBookingKey);
    if (!chosen || !effectiveDayId) return;
    const ok = await run(
      () =>
        itinerariesApi.linkBooking(itineraryId, {
          bookingType: chosen.bookingType,
          bookingId: chosen.bookingId,
          dayId: effectiveDayId,
        }),
      "Booking linked to itinerary"
    );
    if (ok) {
      setOpen(false);
    }
  };

  return (
    <section className="border border-[var(--rule)] rounded-none rounded-br-[25px] bg-white overflow-visible">
      <header className="flex items-center justify-between border-b border-[var(--rule)] px-5 py-4">
        <h2 className="text-[17px] font-bold tracking-[-0.01em]">Linked bookings</h2>
        {!open && days.length > 0 && (
          <button
            type="button"
            onClick={openPicker}
            className="inline-flex items-center gap-1 text-[13px] font-semibold hover:underline underline-offset-4 cursor-pointer"
          >
            <PlusIcon className="h-3.5 w-3.5" /> Link
          </button>
        )}
      </header>

      <div className="px-5 py-4">
        {days.length === 0 && linkedBookings.length === 0 && (
          <p className="text-sm text-[var(--muted)]">
            Add a day first to link your confirmed flights or hotel stays.
          </p>
        )}

        {days.length > 0 && linkedBookings.length === 0 && !open && (
          <p className="text-sm text-[var(--muted)]">
            Attach confirmed flights or hotel stays so their live totals appear in your trip budget.
          </p>
        )}

        {linkedBookings.length > 0 && (
          <ul className="divide-y divide-[var(--rule)]">
            {linkedBookings.map((link) => {
              const day = dayById.get(link.dayId);
              const isFlight = link.bookingType === "flight";
              return (
                <li key={link._id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0 flex items-start gap-2.5">
                    <span className="mt-0.5 text-[var(--muted)] shrink-0" aria-hidden="true">
                      {isFlight ? (
                        <AirplaneIcon className="h-4 w-4" />
                      ) : (
                        <BuildingsIcon className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--ink)] break-words">{link.title}</p>
                      <p className="text-xs text-[var(--muted)] tabular-nums">
                        {day ? `Day ${day.dayNumber} · ${day.city}` : "Assigned day"} · {link.bookingReference}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {confirmRemoveId === link._id ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setConfirmRemoveId(null);
                            run(
                              () => itinerariesApi.unlinkBooking(itineraryId, link._id),
                              "Booking unlinked"
                            );
                          }}
                          className="text-xs font-semibold text-[var(--status-alert)] hover:underline underline-offset-4 cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(null)}
                          className="text-xs text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="tabular-nums">{formatMoney(link.amount, link.currency)}</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmRemoveId(link._id)}
                          className="text-[var(--muted)] hover:text-[var(--status-alert)] disabled:opacity-40 cursor-pointer"
                          aria-label={`Unlink ${link.title}`}
                        >
                          <CloseIcon className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {open && (
          <div className={cn(linkedBookings.length > 0 && "mt-4 border-t border-[var(--rule)] pt-4")}>
            {loadError && <Notice tone="error" className="mb-3">{loadError}</Notice>}
            {loadingBookings ? (
              <div className="space-y-2.5 animate-pulse">
                <div className="h-10 bg-[var(--panel-gray)]" />
                <div className="h-10 bg-[var(--panel-gray)]" />
              </div>
            ) : availableCandidates.length === 0 ? (
              <div className="space-y-3">
                <p className="text-sm text-[var(--muted)]">
                  No additional confirmed flight or hotel bookings are available to link.
                </p>
                <button type="button" onClick={() => setOpen(false)} className={cn(btnOutline, "h-10")}>
                  Close
                </button>
              </div>
            ) : (
              <form className="space-y-3" onSubmit={handleLink}>
                <div>
                  <span className={labelClass}>Confirmed booking</span>
                  <div className="mt-1.5">
                    <HotelSelectDropdown
                      ariaLabel="Select confirmed booking"
                      value={effectiveBookingKey}
                      options={bookingOptions}
                      placeholder="Choose a booking"
                      onChange={setSelectedBookingKey}
                    />
                  </div>
                </div>
                <div>
                  <span className={labelClass}>Itinerary day</span>
                  <div className="mt-1.5">
                    <HotelSelectDropdown
                      ariaLabel="Select itinerary day"
                      value={effectiveDayId}
                      options={dayOptions}
                      placeholder="Choose a day"
                      onChange={setSelectedDayId}
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={busy || !effectiveBookingKey || !effectiveDayId}
                    className={cn(btnPrimary, "h-10 px-5")}
                  >
                    {busy ? "Linking…" : "Link booking"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className={cn(btnOutline, "h-10")}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
