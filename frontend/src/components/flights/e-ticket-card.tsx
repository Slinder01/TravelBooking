"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AirplaneIcon, CheckIcon, ChildPassengerIcon, DownloadIcon, InfantCareIcon, LuggageIcon, PrinterIcon, QrCodeIcon, RestartIcon, SeatIcon, TicketIcon, UserIcon, UsersIcon } from "@/components/ui/icons";
import { CopyButton, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { AirlineLogo } from "@/components/airlines/airline-logo";
import { PassengerType } from "@/types/flights";
import { cn } from "@/lib/utils";

export interface ETicketCardProps {
  bookingReference: string;
  eTicketCode: string;
  passengers: Array<{
    firstName: string;
    lastName: string;
    passportNumber: string;
    passengerType?: PassengerType;
    extraBagsCount?: number;
    extraBaggageKg?: number;
    seatNumber?: string;
    returnSeatNumber?: string;
  }>;
  flightNumber: string;
  airlineName: string;
  airlineLogoUrl?: string;
  originIata: string;
  originCity: string;
  destinationIata: string;
  destinationCity: string;
  departureDate: string;
  departureTime: string;
  arrivalTime: string;
  cabinClass: string;
  baggageAllowance: {
    cabinBagAllowanceKg: number;
    checkedBagAllowanceKg: number;
    extraBaggageKg?: number;
    extraBagsCount?: number;
  };
  returnFlight?: {
    flightNumber: string;
    airlineName?: string;
    airlineLogoUrl?: string;
    originIata: string;
    originCity: string;
    destinationIata: string;
    destinationCity: string;
    departureDate: string;
    departureTime: string;
    arrivalTime: string;
    cabinClass?: string;
  } | null;
  className?: string;
}

function LegRow({
  flightNumber,
  originIata,
  originCity,
  destinationIata,
  destinationCity,
  departureTime,
  arrivalTime,
  label,
}: {
  flightNumber: string;
  originIata: string;
  originCity: string;
  destinationIata: string;
  destinationCity: string;
  departureTime: string;
  arrivalTime: string;
  label?: string;
}) {
  return (
    <div className="py-4 border-b border-dashed border-[var(--rule)]">
      {label && <div className="text-[11px] font-bold text-[var(--muted)] mb-2">{label}</div>}
      <div className="flex items-center justify-between">
        <div>
          <span className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">{originIata}</span>
          <p className="text-[11px] text-[var(--muted)]">{originCity}</p>
          <p className="text-sm sm:text-base font-bold text-[var(--ink)] mt-1">{departureTime}</p>
        </div>
        <div className="flex flex-col items-center px-4 flex-1">
          <AirplaneIcon className="w-4 h-4 text-[var(--ink)] rotate-90 mb-1" />
          <div className="w-full border-t border-dashed border-[var(--ink)]/40" />
          <span className="text-[11px] font-semibold text-[var(--muted)] mt-1">{flightNumber}</span>
        </div>
        <div className="text-right">
          <span className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">{destinationIata}</span>
          <p className="text-[11px] text-[var(--muted)]">{destinationCity}</p>
          <p className="text-sm sm:text-base font-bold text-[var(--ink)] mt-1">{arrivalTime}</p>
        </div>
      </div>
    </div>
  );
}

export function ETicketCard(props: ETicketCardProps) {
  const {
    bookingReference,
    eTicketCode,
    passengers,
    flightNumber,
    airlineName,
    airlineLogoUrl,
    originIata,
    originCity,
    destinationIata,
    destinationCity,
    departureDate,
    departureTime,
    arrivalTime,
    cabinClass,
    baggageAllowance,
    returnFlight,
    className,
  } = props;
  const [saving, setSaving] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);
  async function saveTicket() {
    setSaving(true);
    try {
      const { downloadTicket } = await import("./ticket-pdf");
      await downloadTicket(props);
      setSavedOnce(true);
      toast.success("E-Ticket PDF saved.");
      window.setTimeout(() => setSavedOnce(false), 2000);
    } catch {
      toast.error("Could not download the ticket. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={cn("w-full max-w-2xl mx-auto bg-white rounded-none rounded-br-[25px] border border-[var(--rule)] overflow-hidden tabular-nums print:border-none print:max-w-full", className)}>
      <div className="bg-[var(--midnight)] text-white p-5 sm:p-6 flex items-center justify-between gap-3 print:bg-black">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 flex-shrink-0">
            <AirlineLogo airlineName={airlineName} iataCode={flightNumber.slice(0, 2)} logoUrl={airlineLogoUrl} className="w-full h-full" />
          </div>
          <div>
            <h3 className="font-bold text-base leading-tight">{airlineName}</h3>
            <span className="text-[11px] text-white/65">Electronic Boarding Pass</span>
          </div>
        </div>
        <div className="text-right flex-shrink-0">
          <span className="text-[11px] text-white/65 block">Booking Reference</span>
          <div className="inline-flex items-center gap-1.5 mt-0.5">
            <span className="text-sm sm:text-base font-bold text-[var(--cloud-blue)]">{bookingReference}</span>
            <CopyButton
              value={bookingReference}
              ariaLabel="Copy booking reference"
              toastMessage="Booking reference copied."
              className="p-1 rounded-full text-white/70 hover:text-white hover:bg-white/10 print:hidden"
            />
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-7 space-y-4">
        <LegRow
          label={returnFlight ? "Outbound Flight" : undefined}
          flightNumber={flightNumber}
          originIata={originIata}
          originCity={originCity}
          destinationIata={destinationIata}
          destinationCity={destinationCity}
          departureTime={departureTime}
          arrivalTime={arrivalTime}
        />

        {returnFlight && (
          <LegRow
            label="Return Flight"
            flightNumber={returnFlight.flightNumber}
            originIata={returnFlight.originIata}
            originCity={returnFlight.originCity}
            destinationIata={returnFlight.destinationIata}
            destinationCity={returnFlight.destinationCity}
            departureTime={returnFlight.departureTime}
            arrivalTime={returnFlight.arrivalTime}
          />
        )}

        <div className="py-4 border-b border-dashed border-[var(--rule)] space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
            <UsersIcon className="w-3.5 h-3.5 text-[var(--muted)]" />
            <span>Passenger Manifest ({passengers.length})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {passengers.map((p) => {
              const itemKey = `manifest-p-${p.passportNumber || p.firstName}`;
              const typeLabel =
                p.passengerType === "infant"
                  ? "INFANT"
                  : p.passengerType === "child"
                  ? "CHILD"
                  : "ADULT";
              return (
                <div key={itemKey} className="p-2.5 bg-[var(--panel-gray)] border border-[var(--rule)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {p.passengerType === "infant" ? (
                      <InfantCareIcon className="w-3.5 h-3.5 text-[var(--muted)] flex-shrink-0" />
                    ) : p.passengerType === "child" ? (
                      <ChildPassengerIcon className="w-3.5 h-3.5 text-[var(--muted)] flex-shrink-0" />
                    ) : (
                      <UserIcon className="w-3.5 h-3.5 text-[var(--muted)] flex-shrink-0" />
                    )}
                    <span className="font-bold text-[var(--ink)] truncate">{p.firstName} {p.lastName}</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 bg-white border border-[var(--rule)] text-[var(--muted)] flex-shrink-0">
                      {typeLabel}
                    </span>
                    {(p.extraBagsCount ?? 0) > 0 && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-white border border-[var(--terracotta)]/40 text-[var(--terracotta)] flex-shrink-0">
                        +{p.extraBagsCount} {p.extraBagsCount === 1 ? "bag" : "bags"}
                      </span>
                    )}
                    {(p.extraBaggageKg ?? 0) > 0 && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-white border border-[var(--terracotta)]/40 text-[var(--terracotta)] flex-shrink-0">
                        +{p.extraBaggageKg} kg
                      </span>
                    )}
                    {(p.seatNumber || p.returnSeatNumber) && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 bg-[var(--midnight)] text-white flex-shrink-0">
                        <SeatIcon className="w-2.5 h-2.5" />
                        <span>
                          {p.seatNumber && p.returnSeatNumber
                            ? `${p.seatNumber} / ${p.returnSeatNumber}`
                            : p.seatNumber
                            ? p.seatNumber
                            : `Return ${p.returnSeatNumber}`}
                        </span>
                      </span>
                    )}
                  </div>
                  <span className="text-[var(--muted)] flex-shrink-0">{p.passportNumber}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-b border-dashed border-[var(--rule)] text-left text-xs">
          <div>
            <span className="text-[var(--muted)]">{returnFlight ? "Outbound Date" : "Departure Date"}</span>
            <p className="font-bold text-[var(--ink)] mt-0.5">{departureDate}</p>
            {returnFlight?.departureDate && (
              <p className="text-[11px] text-[var(--muted)] mt-0.5">
                Return: <span className="font-semibold text-[var(--ink)]">{returnFlight.departureDate}</span>
              </p>
            )}
          </div>
          <div>
            <span className="text-[var(--muted)]">Cabin Class</span>
            <p className="font-bold text-[var(--ink)] mt-0.5 capitalize">{cabinClass.toLowerCase()}</p>
            {returnFlight?.cabinClass &&
              returnFlight.cabinClass.toLowerCase() !== cabinClass.toLowerCase() && (
                <p className="text-[11px] text-[var(--muted)] mt-0.5 capitalize">
                  Return: <span className="font-semibold text-[var(--ink)]">{returnFlight.cabinClass.toLowerCase()}</span>
                </p>
              )}
          </div>
          <div><span className="text-[var(--muted)]">Cabin Baggage</span><p className="font-bold text-[var(--ink)] mt-0.5">{baggageAllowance.cabinBagAllowanceKg} kg / traveler</p></div>
          <div><span className="text-[var(--muted)]">Checked Baggage</span><p className="font-bold text-[var(--ink)] mt-0.5">{baggageAllowance.checkedBagAllowanceKg} kg / traveler</p></div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
          <div className="flex items-center gap-2 text-xs text-[var(--ink)] bg-[var(--panel-gray)] px-3 py-1.5 border border-[var(--rule)]">
            <LuggageIcon className="w-4 h-4 text-[var(--muted)]" />
            <span>
              {(baggageAllowance.extraBagsCount ?? 0) > 0 && (baggageAllowance.extraBaggageKg ?? 0) > 0
                ? `Extra Baggage: +${baggageAllowance.extraBagsCount} ${baggageAllowance.extraBagsCount === 1 ? "bag" : "bags"}, +${baggageAllowance.extraBaggageKg} kg`
                : (baggageAllowance.extraBagsCount ?? 0) > 0
                ? `Extra Baggage: +${baggageAllowance.extraBagsCount} ${baggageAllowance.extraBagsCount === 1 ? "bag" : "bags"}`
                : `Extra Baggage: +${baggageAllowance.extraBaggageKg || 0} kg`}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-[var(--panel-gray)] border border-[var(--rule)] flex items-center justify-center">
              <QrCodeIcon className="w-7 h-7 text-[var(--ink)]" />
            </div>
            <div className="text-left">
              <span className="text-[10px] text-[var(--muted)] flex items-center gap-1">
                <TicketIcon className="w-3 h-3" />
                <span>E-Ticket Code</span>
              </span>
              <div className="inline-flex items-center gap-1.5">
                <span className="text-xs font-bold text-[var(--ink)]">{eTicketCode}</span>
                <CopyButton
                  value={eTicketCode}
                  ariaLabel="Copy e-ticket code"
                  toastMessage="E-Ticket code copied."
                  className="p-1 rounded-full text-[var(--muted)] hover:text-[var(--ink)] print:hidden"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-[var(--panel-gray)] p-4 sm:px-6 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] border border-[var(--status-confirmed)]">
          <CheckIcon className="w-3.5 h-3.5" />
          <span>Confirmed & Issued</span>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className={cn(
              "h-9 px-4 rounded-full border border-[var(--rule)] bg-white hover:border-[var(--ink)] text-xs font-bold text-[var(--ink)] flex items-center gap-1.5 cursor-pointer",
              TACTILE_BUTTON
            )}
          >
            <PrinterIcon className="w-3.5 h-3.5" />
            <span>Print Pass</span>
          </button>
          <button
            type="button"
            onClick={saveTicket}
            disabled={saving}
            className={cn(
              "h-9 px-4 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60",
              TACTILE_BUTTON
            )}
          >
            {saving ? (
              <RestartIcon className="w-3.5 h-3.5 animate-spin" />
            ) : savedOnce ? (
              <CheckIcon className="w-3.5 h-3.5 text-[var(--status-confirmed)]" />
            ) : (
              <DownloadIcon className="w-3.5 h-3.5" />
            )}
            <span>{saving ? "Saving…" : savedOnce ? "Saved" : "Save PDF"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
