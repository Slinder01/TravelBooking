"use client";

import { useEffect, useMemo, useState } from "react";
import { m } from "motion/react";
import { toast } from "sonner";
import {
  ArrowRightIcon,
  CheckIcon,
  ChildPassengerIcon,
  CloseIcon,
  InfantCareIcon,
  RestartIcon,
  SeatIcon,
  UserIcon,
} from "@/components/ui/icons";
import {
  SlidingTabIndicator,
  TACTILE_BUTTON,
} from "@/components/ui/micro-interactions";
import {
  AircraftCabinDeck,
  AircraftSeatGlyph,
} from "@/components/bookings/aircraft-cabin-deck";
import {
  ApiError,
  fetchFlightSeatMap,
  selectFlightSeats,
} from "@/lib/flight-bookings-api";
import {
  FlightBookingRecord,
  FlightSeatMapResponse,
  PopulatedFlightSummary,
  SeatAssignmentInput,
} from "@/types/flights";
import { cn } from "@/lib/utils";

interface SeatMapPickerProps {
  booking: FlightBookingRecord;
  onSaved: (updated: FlightBookingRecord) => void | Promise<void>;
  onSkip?: () => void;
  onBack?: () => void;
  mode?: "checkout" | "modal";
  disabled?: boolean;
}

type LegKey = "outbound" | "return";

function extractFlightId(
  flight: string | PopulatedFlightSummary | undefined
): string | null {
  if (!flight) return null;
  return typeof flight === "string" ? flight : flight._id;
}

interface LegDisplayMeta {
  originIata: string | null;
  destinationIata: string | null;
  flightNumber: string | null;
  fallbackLabel: string;
}

function extractLegMeta(
  flight: string | PopulatedFlightSummary | undefined,
  fallbackLabel: string
): LegDisplayMeta {
  if (flight && typeof flight === "object") {
    return {
      originIata: flight.departureAirportIata || null,
      destinationIata: flight.arrivalAirportIata || null,
      flightNumber: flight.flightNumber || null,
      fallbackLabel,
    };
  }
  return {
    originIata: null,
    destinationIata: null,
    flightNumber: null,
    fallbackLabel,
  };
}

export function SeatMapPicker({
  booking,
  onSaved,
  onSkip,
  onBack,
  mode = "checkout",
  disabled = false,
}: SeatMapPickerProps) {
  const outboundFlightId = extractFlightId(booking.flightId);
  const returnFlightId = extractFlightId(booking.returnFlightId);
  const isRoundTrip = Boolean(returnFlightId);
  const passengers = useMemo(() => booking.passengers ?? [], [booking.passengers]);

  const firstSeatedIndex = useMemo(() => {
    const idx = passengers.findIndex((p) => p.passengerType !== "infant");
    return idx >= 0 ? idx : 0;
  }, [passengers]);

  const [activeLeg, setActiveLeg] = useState<LegKey>("outbound");
  const [activePassengerIdx, setActivePassengerIdx] = useState<number>(firstSeatedIndex);

  const [draftOutbound, setDraftOutbound] = useState<Record<number, string | null>>(() => {
    const map: Record<number, string | null> = {};
    passengers.forEach((p, idx) => {
      if (p.passengerType !== "infant") {
        map[idx] = p.seatNumber ?? null;
      }
    });
    return map;
  });

  const [draftReturn, setDraftReturn] = useState<Record<number, string | null>>(() => {
    const map: Record<number, string | null> = {};
    passengers.forEach((p, idx) => {
      if (p.passengerType !== "infant") {
        map[idx] = p.returnSeatNumber ?? null;
      }
    });
    return map;
  });

  const [seatMaps, setSeatMaps] = useState<Partial<Record<LegKey, FlightSeatMapResponse>>>({});
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  // Seats currently saved on THIS booking on the server (so they can be deselected/swapped)
  const initialOwnedOutbound = useMemo(
    () =>
      new Set(
        passengers
          .map((p) => p.seatNumber)
          .filter((s): s is string => typeof s === "string" && s.length > 0)
      ),
    [passengers]
  );

  const initialOwnedReturn = useMemo(
    () =>
      new Set(
        passengers
          .map((p) => p.returnSeatNumber)
          .filter((s): s is string => typeof s === "string" && s.length > 0)
      ),
    [passengers]
  );

  const activeFlightId = activeLeg === "outbound" ? outboundFlightId : returnFlightId;
  const activeCabinClass =
    activeLeg === "outbound"
      ? booking.cabinClass
      : booking.returnCabinClass || booking.cabinClass;
  const requestKey = `${activeLeg}:${activeFlightId ?? ""}:${activeCabinClass}:${refreshTick}`;

  useEffect(() => {
    if (!activeFlightId) return;
    let cancelled = false;

    fetchFlightSeatMap(activeFlightId, activeCabinClass)
      .then((map) => {
        if (!cancelled) {
          setSeatMaps((prev) => ({ ...prev, [activeLeg]: map }));
          const occupiedSeats = new Set<string>();
          map.rows.forEach((row) => {
            row.seats.forEach((cell) => {
              if (cell.occupied) occupiedSeats.add(cell.seatNumber);
            });
          });
          const ownedSet =
            activeLeg === "outbound" ? initialOwnedOutbound : initialOwnedReturn;
          const setDraftForLeg =
            activeLeg === "outbound" ? setDraftOutbound : setDraftReturn;
          setDraftForLeg((prev) => {
            let changed = false;
            const next: Record<number, string | null> = { ...prev };
            Object.entries(prev).forEach(([idxStr, seat]) => {
              if (seat && occupiedSeats.has(seat) && !ownedSet.has(seat)) {
                next[Number(idxStr)] = null;
                changed = true;
              }
            });
            return changed ? next : prev;
          });
          setLoadError(null);
          setLoadedKey(requestKey);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "Could not load cabin seat map"
          );
          setLoadedKey(requestKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeLeg, activeFlightId, activeCabinClass, requestKey, initialOwnedOutbound, initialOwnedReturn]);

  const isLoadingActiveLeg = Boolean(activeFlightId) && loadedKey !== requestKey;
  const triggerReloadSeatMap = () => {
    setLoadError(null);
    setRefreshTick((t) => t + 1);
  };

  const currentMap = seatMaps[activeLeg];
  const currentDraft = activeLeg === "outbound" ? draftOutbound : draftReturn;
  const setCurrentDraft = activeLeg === "outbound" ? setDraftOutbound : setDraftReturn;
  const initiallyOwned =
    activeLeg === "outbound" ? initialOwnedOutbound : initialOwnedReturn;

  const seatOwnerByCode = useMemo(() => {
    const owner = new Map<number, string>();
    const bySeat = new Map<string, number>();
    Object.entries(currentDraft).forEach(([idxStr, seat]) => {
      const idx = Number(idxStr);
      if (seat) {
        owner.set(idx, seat);
        bySeat.set(seat, idx);
      }
    });
    return { owner, bySeat };
  }, [currentDraft]);

  const handleSeatClick = (seatNumber: string, occupiedByOthers: boolean) => {
    if (disabled || isSaving || occupiedByOthers) return;
    const activePassenger = passengers[activePassengerIdx];
    if (!activePassenger || activePassenger.passengerType === "infant") return;

    const currentHolderIdx = seatOwnerByCode.bySeat.get(seatNumber);
    if (currentHolderIdx === activePassengerIdx) {
      // Clicking the active traveler's current seat deselects it
      setCurrentDraft((prev) => ({ ...prev, [activePassengerIdx]: null }));
      return;
    }

    if (currentHolderIdx !== undefined && currentHolderIdx !== activePassengerIdx) {
      const holder = passengers[currentHolderIdx];
      const holderName = holder
        ? `${holder.firstName} ${holder.lastName}`.trim()
        : `Traveler ${currentHolderIdx + 1}`;
      toast.info(`Seat ${seatNumber} is currently assigned to ${holderName}.`, {
        id: "seat-map-status",
      });
      return;
    }

    setCurrentDraft((prev) => ({ ...prev, [activePassengerIdx]: seatNumber }));

    // Advance focus smoothly to the next unassigned seated traveler
    const nextUnassigned = passengers.findIndex(
      (p, idx) =>
        idx > activePassengerIdx &&
        p.passengerType !== "infant" &&
        !currentDraft[idx]
    );
    if (nextUnassigned >= 0) {
      setActivePassengerIdx(nextUnassigned);
    }
  };

  const handleClearSeat = (passengerIdx: number, leg: LegKey) => {
    if (disabled || isSaving) return;
    if (leg === "outbound") {
      setDraftOutbound((prev) => ({ ...prev, [passengerIdx]: null }));
    } else {
      setDraftReturn((prev) => ({ ...prev, [passengerIdx]: null }));
    }
  };

  const hasChanges = useMemo(() => {
    return passengers.some((p, idx) => {
      if (p.passengerType === "infant") return false;
      const outChanged = (draftOutbound[idx] ?? null) !== (p.seatNumber ?? null);
      const retChanged =
        isRoundTrip &&
        (draftReturn[idx] ?? null) !== (p.returnSeatNumber ?? null);
      return outChanged || retChanged;
    });
  }, [passengers, draftOutbound, draftReturn, isRoundTrip]);

  const handleSave = async () => {
    if (disabled || isSaving) return;

    const assignments: SeatAssignmentInput[] = [];
    passengers.forEach((p, idx) => {
      if (p.passengerType === "infant") return;
      const nextOut = draftOutbound[idx] ?? null;
      const nextRet = draftReturn[idx] ?? null;
      const outChanged = nextOut !== (p.seatNumber ?? null);
      const retChanged = isRoundTrip && nextRet !== (p.returnSeatNumber ?? null);
      if (outChanged || retChanged) {
        assignments.push({
          passengerIndex: idx,
          ...(outChanged ? { seatNumber: nextOut } : {}),
          ...(retChanged ? { returnSeatNumber: nextRet } : {}),
        });
      }
    });

    if (assignments.length === 0) {
      if (mode === "checkout" && onSkip) {
        onSkip();
      } else {
        await onSaved(booking);
      }
      return;
    }

    setIsSaving(true);
    try {
      const updated = await selectFlightSeats(booking._id, assignments);
      toast.success("Seat selection saved", { id: "seat-map-status" });
      await onSaved(updated);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Could not save seat selection";
      toast.error(msg, { id: "seat-map-status" });
      if (err instanceof ApiError && err.status === 409) {
        triggerReloadSeatMap();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const activeCabinLabel =
    activeLeg === "outbound"
      ? booking.cabinClass
      : booking.returnCabinClass || booking.cabinClass;

  const seatedPassengerCount = useMemo(
    () => passengers.filter((p) => p.passengerType !== "infant").length,
    [passengers]
  );

  const legTabs = useMemo(() => {
    const countAssigned = (draft: Record<number, string | null>) =>
      Object.values(draft).filter(
        (seat): seat is string => typeof seat === "string" && seat.length > 0
      ).length;

    return [
      {
        key: "outbound" as LegKey,
        title: "Outbound",
        meta: extractLegMeta(booking.flightId, "Leg 1"),
        cabin: booking.cabinClass,
        assignedCount: countAssigned(draftOutbound),
        accentClass: "bg-[var(--ink)]",
      },
      {
        key: "return" as LegKey,
        title: "Return",
        meta: extractLegMeta(booking.returnFlightId, "Leg 2"),
        cabin: booking.returnCabinClass || booking.cabinClass,
        assignedCount: countAssigned(draftReturn),
        accentClass: "bg-[var(--terracotta)]",
      },
    ];
  }, [
    booking.flightId,
    booking.returnFlightId,
    booking.cabinClass,
    booking.returnCabinClass,
    draftOutbound,
    draftReturn,
  ]);

  const hasMixedCabins =
    Boolean(booking.returnCabinClass) &&
    booking.returnCabinClass !== booking.cabinClass;

  return (
    <div
      className={cn(
        "bg-white tabular-nums space-y-6",
        mode === "checkout" &&
          "border border-[var(--rule)] rounded-none rounded-br-[25px] p-6 sm:p-8"
      )}
    >
      <div className="space-y-1 pb-5 border-b border-[var(--rule)]">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] flex items-center justify-center text-[var(--ink)]">
            <SeatIcon className="w-4 h-4" />
          </span>
          <h2 className="text-xl sm:text-2xl font-bold text-[var(--ink)] tracking-[-0.02em]">
            Choose your seats
          </h2>
        </div>
        <p className="text-xs text-[var(--muted)]">
          {activeCabinLabel} cabin · Select a traveler below, then pick an available seat.
        </p>
      </div>

      {isRoundTrip && (
        <div
          role="tablist"
          aria-label="Flight legs"
          className="grid grid-cols-1 sm:grid-cols-2 border border-[var(--rule)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--rule)] bg-white"
        >
          {legTabs.map((leg) => {
            const isActive = activeLeg === leg.key;
            const allAssigned =
              seatedPassengerCount > 0 &&
              leg.assignedCount >= seatedPassengerCount;
            const someAssigned = leg.assignedCount > 0 && !allAssigned;

            return (
              <button
                key={leg.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveLeg(leg.key)}
                className={cn(
                  "relative px-4 py-3.5 text-left transition-colors cursor-pointer flex flex-col gap-1.5 rounded-none",
                  TACTILE_BUTTON,
                  isActive
                    ? "bg-[var(--panel-gray)]/55 text-[var(--ink)]"
                    : "bg-white text-[var(--muted)] hover:bg-[var(--panel-gray)]/25 hover:text-[var(--ink)]"
                )}
              >
                {isActive && (
                  <SlidingTabIndicator
                    layoutId="seat-map-leg-underline"
                    className={cn(
                      "absolute inset-x-0 bottom-0 h-[2.5px]",
                      leg.accentClass
                    )}
                  />
                )}

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={cn(
                        "text-[10px] font-bold uppercase tracking-[0.09em]",
                        isActive
                          ? leg.key === "return"
                            ? "text-[var(--terracotta)]"
                            : "text-[var(--ink)]"
                          : "text-[var(--muted)]"
                      )}
                    >
                      {leg.title}
                    </span>
                    {leg.meta.flightNumber && (
                      <span className="text-[11px] font-semibold text-[var(--muted)]">
                        {leg.meta.flightNumber}
                      </span>
                    )}
                  </div>

                  {seatedPassengerCount > 0 && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 text-[11px] font-semibold flex-shrink-0",
                        allAssigned
                          ? "text-[var(--status-confirmed)]"
                          : someAssigned
                          ? "text-[var(--terracotta)]"
                          : "text-[var(--muted)]"
                      )}
                    >
                      {allAssigned && <CheckIcon className="w-3.5 h-3.5" />}
                      <span>
                        {leg.assignedCount}/{seatedPassengerCount}{" "}
                        {seatedPassengerCount === 1 ? "seat" : "seats"}
                      </span>
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  {leg.meta.originIata && leg.meta.destinationIata ? (
                    <span
                      className={cn(
                        "inline-flex items-center gap-2 text-base font-bold tracking-[-0.02em]",
                        isActive ? "text-[var(--ink)]" : "text-[var(--ink)]/70"
                      )}
                    >
                      <span>{leg.meta.originIata}</span>
                      <ArrowRightIcon className="w-3.5 h-3.5 text-[var(--muted)]" />
                      <span>{leg.meta.destinationIata}</span>
                    </span>
                  ) : (
                    <span className="text-sm font-bold text-[var(--ink)]">
                      {leg.meta.fallbackLabel}
                    </span>
                  )}

                  {hasMixedCabins && (
                    <span className="text-[11px] text-[var(--muted)]">
                      {leg.cabin}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Traveler selector strip */}
      <div className="space-y-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          Travelers
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {passengers.map((p, idx) => {
            const isInfant = p.passengerType === "infant";
            const isSelected = !isInfant && activePassengerIdx === idx;
            const assignedSeat = isInfant
              ? null
              : activeLeg === "outbound"
              ? draftOutbound[idx]
              : draftReturn[idx];
            const fullName =
              `${p.firstName} ${p.lastName}`.trim() || `Traveler ${idx + 1}`;

            if (isInfant) {
              return (
                <div
                  key={`pax-seat-${idx}-${p.passportNumber}`}
                  className="p-3 border border-dashed border-[var(--rule)] bg-[var(--panel-gray)]/40 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <InfantCareIcon className="w-4 h-4 text-[var(--muted)] flex-shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--ink)] truncate">
                        {fullName}
                      </div>
                      <div className="text-[11px] text-[var(--muted)]">
                        Lap infant — no seat required
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={`pax-seat-${idx}-${p.passportNumber}`}
                className={cn(
                  "p-3 border transition-colors flex items-center justify-between gap-2",
                  isSelected
                    ? "border-[var(--ink)] bg-[var(--panel-gray)]/60"
                    : "border-[var(--rule)] bg-white hover:border-[var(--ink)]/50"
                )}
              >
                <button
                  type="button"
                  onClick={() => setActivePassengerIdx(idx)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  {p.passengerType === "child" ? (
                    <ChildPassengerIcon className="w-4 h-4 text-[var(--ink)] flex-shrink-0" />
                  ) : (
                    <UserIcon className="w-4 h-4 text-[var(--ink)] flex-shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--ink)] truncate">
                      {fullName}
                    </div>
                    <div className="text-[11px] text-[var(--muted)]">
                      {assignedSeat ? `Seat ${assignedSeat}` : "No seat chosen"}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {assignedSeat && (
                    <>
                      <span className="px-2 py-0.5 text-[11px] font-bold bg-[var(--ink)] text-white">
                        {assignedSeat}
                      </span>
                      <button
                        type="button"
                        disabled={disabled || isSaving}
                        onClick={() => handleClearSeat(idx, activeLeg)}
                        aria-label={`Clear seat ${assignedSeat} for ${fullName}`}
                        className="p-1 text-[var(--muted)] hover:text-[var(--status-alert)] transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <CloseIcon className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-[var(--muted)] py-2.5 border-y border-[var(--rule)]">
        <span className="inline-flex items-center gap-2">
          <AircraftSeatGlyph state="available" compact />
          Available
        </span>
        <span className="inline-flex items-center gap-2">
          <AircraftSeatGlyph state="selected" compact />
          Selected
        </span>
        <span className="inline-flex items-center gap-2">
          <AircraftSeatGlyph state="other" compact />
          Other traveler
        </span>
        <span className="inline-flex items-center gap-2">
          <AircraftSeatGlyph state="occupied" compact />
          Occupied
        </span>
      </div>

      {/* Cabin seat grid */}
      <div className="min-h-[240px]">
        {isLoadingActiveLeg && !currentMap ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-[var(--muted)]">
            <RestartIcon className="w-5 h-5 animate-spin text-[var(--ink)]" />
            <span>Loading cabin seat map...</span>
          </div>
        ) : loadError && !currentMap ? (
          <div className="py-10 text-center space-y-3 border border-[var(--status-alert)] bg-[var(--status-alert-bg)] p-5">
            <p className="text-xs font-medium text-[var(--status-alert)]">
              {loadError}
            </p>
            <button
              type="button"
              onClick={triggerReloadSeatMap}
              className="px-4 py-1.5 rounded-full bg-[var(--ink)] text-white text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : currentMap ? (
          <AircraftCabinDeck
            seatMap={currentMap}
            activePassengerIdx={activePassengerIdx}
            initiallyOwned={initiallyOwned}
            seatOwnerByCode={seatOwnerByCode.bySeat}
            disabled={disabled || isSaving}
            mode={mode}
            onSeatClick={handleSeatClick}
          />
        ) : null}
      </div>

      {/* Footer actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--rule)]">
        <div className="flex items-center gap-2.5">
          {onBack && (
            <button
              type="button"
              disabled={isSaving}
              onClick={onBack}
              className="h-11 px-5 border border-[var(--rule)] text-xs font-semibold text-[var(--ink)] rounded-full hover:border-[var(--ink)] hover:bg-[var(--panel-gray)]/50 transition-colors cursor-pointer disabled:opacity-50"
            >
              Edit passengers
            </button>
          )}
          {onSkip && (
            <button
              type="button"
              disabled={isSaving}
              onClick={onSkip}
              className="h-11 px-5 border border-[var(--rule)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--ink)] rounded-full transition-colors cursor-pointer disabled:opacity-50"
            >
              Skip seat selection
            </button>
          )}
        </div>

        <m.button
          type="button"
          disabled={disabled || isSaving}
          whileTap={disabled || isSaving ? undefined : { scale: 0.98 }}
          onClick={handleSave}
          className="h-11 px-6 bg-[var(--ink)] text-white text-xs sm:text-sm font-bold rounded-full hover:bg-[var(--ink-hover)] transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {isSaving ? (
            <>
              <RestartIcon className="w-4 h-4 animate-spin" />
              <span>Saving seats...</span>
            </>
          ) : mode === "checkout" ? (
            <>
              <span>
                {hasChanges
                  ? "Save seats & continue to payment"
                  : "Continue to payment"}
              </span>
              <ArrowRightIcon className="w-4 h-4" />
            </>
          ) : (
            <span>{hasChanges ? "Save seat changes" : "Done"}</span>
          )}
        </m.button>
      </div>
    </div>
  );
}
