"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FlightDetail, FlightManifestResponse } from "@/types/flights";
import { downloadManifestCsv, fetchManifestJson } from "@/lib/moderator-airline-api";
import { useDialogLenisLock } from "@/lib/use-dialog-lenis-lock";
import { DownloadIcon, UsersIcon } from "@/components/ui/icons";

interface FlightManifestPanelProps {
  flights: FlightDetail[];
  initialFlightId?: string;
  airlineName: string;
}

export function FlightManifestPanel({
  flights,
  initialFlightId,
  airlineName,
}: FlightManifestPanelProps) {
  const [selectedFlightId, setSelectedFlightId] = useState<string>(
    initialFlightId || flights[0]?._id || ""
  );
  const [manifest, setManifest] = useState<FlightManifestResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const jsonDialogRef = useRef<HTMLDialogElement>(null);
  useDialogLenisLock(jsonDialogRef);

  useEffect(() => {
    if (!selectedFlightId) return;
    let isCancelled = false;
    const load = async () => {
      setIsLoading(true);
      const res = await fetchManifestJson(selectedFlightId);
      if (!isCancelled) {
        setIsLoading(false);
        if (res.success && res.manifest) {
          setManifest(res.manifest);
        } else {
          setManifest(null);
        }
      }
    };
    load();
    return () => {
      isCancelled = true;
    };
  }, [selectedFlightId]);

  const selectedFlight = flights.find((f) => f._id === selectedFlightId);

  const handleDownloadCsv = async () => {
    if (!selectedFlight) return;
    setIsDownloading(true);
    const res = await downloadManifestCsv(
      selectedFlight._id,
      `manifest-${selectedFlight.flightNumber}.csv`
    );
    setIsDownloading(false);
    if (res.success) {
      toast.success("Passenger manifest CSV downloaded");
    } else {
      toast.error(res.error || "Failed to download CSV");
    }
  };

  const handleOpenJson = () => {
    jsonDialogRef.current?.showModal();
  };

  const handleCopyJson = () => {
    if (!manifest) return;
    navigator.clipboard.writeText(JSON.stringify(manifest, null, 2));
    toast.success("Manifest JSON copied to clipboard");
  };

  if (flights.length === 0) {
    return (
      <div className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-12 text-center space-y-3">
        <UsersIcon className="w-10 h-10 text-[var(--muted)] mx-auto" />
        <h2 className="text-base font-bold text-[var(--ink)]">No Flights Scheduled</h2>
        <p className="text-xs text-[var(--muted)] max-w-sm mx-auto">
          Schedule flights for {airlineName} to view passenger manifests and export passenger records.
        </p>
      </div>
    );
  }

  const passengers = manifest?.passengers || [];

  return (
    <div className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-6 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="text-base font-bold text-[var(--ink)]">Passenger Manifests & Manifest Export</h2>
          <p className="text-xs text-[var(--muted)]">Inspect verified passenger manifests, booking references, and export legal manifests.</p>
        </div>
        <div className="flex items-center gap-3">
          <label htmlFor="flight-manifest-select" className="sr-only">Select Flight</label>
          <select
            id="flight-manifest-select"
            value={selectedFlightId}
            onChange={(e) => setSelectedFlightId(e.target.value)}
            className="h-9 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] focus:outline-none focus:border-[var(--ink)]"
          >
            {flights.map((f) => (
              <option key={f._id} value={f._id}>
                {f.flightNumber} · {f.departureAirportIata} → {f.arrivalAirportIata} ({f.departureDateLocal || "Scheduled"})
              </option>
            ))}
          </select>
        </div>
      </div>

      {selectedFlight && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-none rounded-br-[18px] bg-[var(--panel-gray)] border border-[var(--rule)]">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold text-[var(--ink)] tracking-tight">{selectedFlight.flightNumber}</span>
              <span className="text-xs font-semibold text-[var(--ink)]">{selectedFlight.departureAirportIata} → {selectedFlight.arrivalAirportIata}</span>
              <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full border bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)] border-[var(--status-confirmed)] tabular-nums">
                {manifest ? `${manifest.totalPassengers} Confirmed Passengers` : "Loading..."}
              </span>
            </div>
            <p className="text-xs text-[var(--muted)] tabular-nums">
              Departure: {selectedFlight.departureDateLocal} at {selectedFlight.departureTimeLocal} (Local)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isLoading || !manifest}
              onClick={handleOpenJson}
              className="px-3.5 py-1.5 text-xs font-semibold bg-white border border-[var(--rule)] text-[var(--ink)] rounded-full hover:bg-[var(--panel-gray)] transition-colors disabled:opacity-50"
            >
              Export JSON
            </button>
            <button
              type="button"
              disabled={isDownloading || isLoading}
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors disabled:opacity-50"
            >
              <DownloadIcon className="w-3.5 h-3.5" />
              <span>{isDownloading ? "Downloading..." : "Download CSV"}</span>
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="py-12 text-center">
          <p className="text-xs font-semibold text-[var(--muted)]">Loading flight manifest...</p>
        </div>
      ) : passengers.length === 0 ? (
        <div className="py-12 text-center space-y-2 border border-dashed border-[var(--rule)] rounded-none rounded-br-[18px]">
          <UsersIcon className="w-8 h-8 text-[var(--muted)] mx-auto" />
          <h3 className="text-sm font-bold text-[var(--ink)]">No confirmed passengers on this flight yet</h3>
          <p className="text-xs text-[var(--muted)] max-w-sm mx-auto">
            Confirmed passenger bookings will automatically appear in this manifest with passport details and e-tickets.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-[var(--rule)] rounded-none rounded-br-[18px]">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="bg-[var(--panel-gray)] border-b border-[var(--rule)] text-[11px] font-bold text-[var(--muted)]">
              <tr>
                <th className="py-2.5 px-3">Passenger Name</th>
                <th className="py-2.5 px-3">Passport / ID</th>
                <th className="py-2.5 px-3">Date of Birth</th>
                <th className="py-2.5 px-3">Nationality</th>
                <th className="py-2.5 px-3">Cabin</th>
                <th className="py-2.5 px-3">Booking Ref</th>
                <th className="py-2.5 px-3">E-Ticket</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)] bg-white">
              {passengers.map((p) => (
                <tr key={`${p.bookingReference}-${p.passportNumber}-${p.firstName}`} className="hover:bg-[var(--panel-gray)]/50 transition-colors">
                  <td className="py-2.5 px-3 font-semibold text-[var(--ink)]">{p.firstName} {p.lastName}</td>
                  <td className="py-2.5 px-3 text-[var(--muted)]">{p.passportNumber || "—"}</td>
                  <td className="py-2.5 px-3 text-[var(--muted)]">{p.dateOfBirth || "—"}</td>
                  <td className="py-2.5 px-3 text-[var(--muted)]">{p.nationality || "—"}</td>
                  <td className="py-2.5 px-3 font-medium text-[var(--ink)]">{p.cabinClass}</td>
                  <td className="py-2.5 px-3 font-bold text-[var(--ink)] tracking-wider">{p.bookingReference}</td>
                  <td className="py-2.5 px-3 text-[var(--muted)]">{p.eTicketCode || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <dialog
        ref={jsonDialogRef}
        aria-labelledby="manifest-json-title"
        data-lenis-prevent
        className="backdrop:bg-black/60 p-0 border border-[var(--ink)] rounded-none rounded-br-[25px] bg-white max-w-2xl w-full m-auto"
      >
        <div className="p-6 sm:p-8 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--rule)] pb-3">
            <h2 id="manifest-json-title" className="text-base font-bold text-[var(--ink)]">
              Manifest JSON Payload — {selectedFlight?.flightNumber}
            </h2>
            <button
              type="button"
              onClick={() => jsonDialogRef.current?.close()}
              className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
            >
              Close
            </button>
          </div>
          <div className="max-h-80 overflow-y-auto bg-[var(--panel-gray)] p-4 rounded-none text-[11px] leading-relaxed text-[var(--ink)] whitespace-pre-wrap select-all">
            {manifest ? JSON.stringify(manifest, null, 2) : "No data available."}
          </div>
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleCopyJson}
              className="px-4 py-2 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
            >
              Copy JSON
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
