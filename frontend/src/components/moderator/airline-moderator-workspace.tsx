"use client";

import { useRef, useState } from "react";
import { WorkspaceHeader } from "./workspace-header";
import { AirlineProfilePanel } from "./airline-profile-panel";
import { CreateAirlineDialog } from "./create-airline-dialog";
import { FlightInventoryTable } from "./flight-inventory-table";
import { ScheduleFlightDialog } from "./schedule-flight-dialog";
import { CabinEditorDialog } from "./cabin-editor-dialog";
import { FlightManifestPanel } from "./flight-manifest-panel";
import {
  AirlineRecord,
  Airport,
  FlightDetail,
  ManagedFlightsResponse,
  SessionUser,
} from "@/types/flights";
import { fetchManagedFlightsClient } from "@/lib/moderator-airline-api";
import { BuildingsIcon, PlusIcon } from "@/components/ui/icons";

interface AirlineModeratorWorkspaceProps {
  initialManaged: ManagedFlightsResponse;
  initialAirlines: AirlineRecord[];
  initialAirports: Airport[];
  currentUser: SessionUser;
}

type TabType = "flights" | "profile" | "manifests";

export function AirlineModeratorWorkspace({
  initialManaged,
  initialAirlines,
  initialAirports,
  currentUser,
}: AirlineModeratorWorkspaceProps) {
  const isAdmin = currentUser.role === "ADMINISTRATOR";
  const [activeTab, setActiveTab] = useState<TabType>("profile");
  const [airline, setAirline] = useState<AirlineRecord | null>(initialManaged.airline);
  const [flights, setFlights] = useState<FlightDetail[]>(initialManaged.flights);
  const [airlines, setAirlines] = useState<AirlineRecord[]>(initialAirlines);
  const [isSwitching, setIsSwitching] = useState(false);

  const [selectedFlightForCabins, setSelectedFlightForCabins] = useState<FlightDetail | null>(null);
  const [selectedFlightForManifestId, setSelectedFlightForManifestId] = useState<string | undefined>(undefined);

  const createAirlineDialogRef = useRef<HTMLDialogElement>(null);
  const scheduleFlightDialogRef = useRef<HTMLDialogElement>(null);
  const cabinEditorDialogRef = useRef<HTMLDialogElement>(null);

  const handleSwitchAirline = async (airlineId: string) => {
    setIsSwitching(true);
    const result = await fetchManagedFlightsClient(airlineId);
    setIsSwitching(false);
    if (result.airline) {
      setSelectedFlightForManifestId(undefined);
      setSelectedFlightForCabins(null);
      setAirline(result.airline);
      setFlights(result.flights);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-12 space-y-8">
      <WorkspaceHeader
        airline={airline}
        airlines={airlines}
        isAdmin={isAdmin}
        isSwitching={isSwitching}
        onSwitchAirline={handleSwitchAirline}
        onOpenDialog={() => createAirlineDialogRef.current?.showModal()}
      />

      <nav aria-label="Moderator Tabs" className="flex border-b border-[var(--rule)] gap-8">
        <button
          type="button"
          onClick={() => setActiveTab("profile")}
          className={`pb-3 text-xs font-semibold transition-colors relative cursor-pointer ${activeTab === "profile" ? "text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}
        >
          <span>Profile &amp; Policies</span>
          {activeTab === "profile" && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--terracotta)]" />}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("flights")}
          className={`pb-3 text-xs font-semibold transition-colors relative flex items-center gap-2 cursor-pointer ${activeTab === "flights" ? "text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}
        >
          <span>Flights &amp; Cabins</span>
          <span className="px-1.5 py-0.2 text-[10px] rounded-full bg-[var(--panel-gray)] font-bold tabular-nums">{flights.length}</span>
          {activeTab === "flights" && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--terracotta)]" />}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("manifests")}
          className={`pb-3 text-xs font-semibold transition-colors relative cursor-pointer ${activeTab === "manifests" ? "text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}
        >
          <span>Bookings &amp; Manifests</span>
          {activeTab === "manifests" && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--terracotta)]" />}
        </button>
      </nav>

      {airline ? (
        <>
          {activeTab === "profile" && (
            <AirlineProfilePanel
              airline={airline}
              onAirlineUpdated={(updated) => {
                setAirline(updated);
                setAirlines((prev) =>
                  prev.map((item) => (item._id === updated._id ? updated : item))
                );
              }}
              currentUserRole={currentUser.role}
            />
          )}
          {activeTab === "flights" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[var(--ink)]">Flight Operations</h2>
                  <p className="text-xs text-[var(--muted)]">Manage scheduled departures, route allocations, and cabin classes.</p>
                </div>
                <button
                  type="button"
                  onClick={() => scheduleFlightDialogRef.current?.showModal()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                  <span>Schedule Flight</span>
                </button>
              </div>
              <FlightInventoryTable
                key={airline._id}
                flights={flights}
                airlineName={airline.name}
                onFlightsUpdated={setFlights}
                onOpenCabinEditor={(f) => {
                  setSelectedFlightForCabins(f);
                  cabinEditorDialogRef.current?.showModal();
                }}
                onViewManifest={(f) => {
                  setSelectedFlightForManifestId(f._id);
                  setActiveTab("manifests");
                }}
              />
            </div>
          )}
          {activeTab === "manifests" && (
            <FlightManifestPanel
              key={airline._id}
              flights={flights}
              initialFlightId={selectedFlightForManifestId}
              airlineName={airline.name}
            />
          )}
        </>
      ) : (
        <div className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-12 text-center space-y-4">
          <BuildingsIcon className="w-12 h-12 text-[var(--muted)] mx-auto" />
          <h2 className="text-lg font-bold text-[var(--ink)]">No Carrier Configured</h2>
          <p className="text-xs text-[var(--muted)] max-w-sm mx-auto">
            {isAdmin ? "Create the first airline to begin operations." : "No carrier is linked to this moderator account. Contact your administrator."}
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={() => createAirlineDialogRef.current?.showModal()}
              className="px-6 py-2.5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
            >
              Create First Airline
            </button>
          )}
        </div>
      )}

      <CreateAirlineDialog
        dialogRef={createAirlineDialogRef}
        onAirlineCreated={(newA) => {
          setAirlines((prev) => [...prev, newA]);
          if (!airline) setAirline(newA);
        }}
        onClose={() => createAirlineDialogRef.current?.close()}
      />

      {airline && (
        <ScheduleFlightDialog
          dialogRef={scheduleFlightDialogRef}
          airlineId={airline._id}
          airports={initialAirports}
          onFlightCreated={(newF) => setFlights((prev) => [newF, ...prev])}
          onClose={() => scheduleFlightDialogRef.current?.close()}
        />
      )}

      <CabinEditorDialog
        dialogRef={cabinEditorDialogRef}
        flight={selectedFlightForCabins}
        onFlightUpdated={(updF) => {
          setFlights((prev) => prev.map((f) => (f._id === updF._id ? updF : f)));
          setSelectedFlightForCabins(updF);
        }}
        onClose={() => cabinEditorDialogRef.current?.close()}
      />
    </div>
  );
}
