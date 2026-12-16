"use client";

import { useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { AirlineKpiStrip, WorkspaceHeader } from "./workspace-header";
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
import {
  AirplaneIcon,
  DocumentTextIcon,
  PlusIcon,
  UsersIcon,
} from "@/components/ui/icons";
import { KINETIC_EASE, TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { cn } from "@/lib/utils";

interface AirlineModeratorWorkspaceProps {
  initialManaged: ManagedFlightsResponse;
  initialAirlines: AirlineRecord[];
  initialAirports: Airport[];
  currentUser: SessionUser;
}

type TabType = "flights" | "manifests" | "profile";

export function AirlineModeratorWorkspace({
  initialManaged,
  initialAirlines,
  initialAirports,
  currentUser,
}: AirlineModeratorWorkspaceProps) {
  const isAdmin = currentUser.role === "ADMINISTRATOR";
  const [airline, setAirline] = useState<AirlineRecord | null>(initialManaged.airline);
  const [activeTab, setActiveTab] = useState<TabType>(
    initialManaged.airline ? "flights" : "profile"
  );
  const [flights, setFlights] = useState<FlightDetail[]>(initialManaged.flights);
  const [airlines, setAirlines] = useState<AirlineRecord[]>(initialAirlines);
  const [isSwitching, setIsSwitching] = useState(false);

  const [selectedFlightForCabins, setSelectedFlightForCabins] =
    useState<FlightDetail | null>(null);
  const [selectedFlightForManifestId, setSelectedFlightForManifestId] = useState<
    string | undefined
  >(undefined);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [isCabinEditorOpen, setIsCabinEditorOpen] = useState(false);

  const handleSwitchAirline = async (airlineId: string) => {
    setIsSwitching(true);
    try {
      const result = await fetchManagedFlightsClient(airlineId);
      if (result.airline) {
        setSelectedFlightForManifestId(undefined);
        setSelectedFlightForCabins(null);
        setAirline(result.airline);
        setFlights(result.flights);
      }
    } finally {
      setIsSwitching(false);
    }
  };

  const tabs: Array<{
    id: TabType;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: "flights",
      label: "Flights & Cabins",
      icon: <AirplaneIcon className="w-4 h-4 shrink-0" />,
      badge: flights.length,
    },
    {
      id: "manifests",
      label: "Bookings & Manifests",
      icon: <UsersIcon className="w-4 h-4 shrink-0" />,
    },
    {
      id: "profile",
      label: "Profile & Policies",
      icon: <DocumentTextIcon className="w-4 h-4 shrink-0" />,
    },
  ];

  return (
    <div className="w-full min-w-0 max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 sm:py-14 space-y-8">
      <WorkspaceHeader
        airline={airline}
        airlines={airlines}
        isAdmin={isAdmin}
        isSwitching={isSwitching}
        onSwitchAirline={handleSwitchAirline}
        onOpenDialog={() => setIsCreateOpen(true)}
      />

      {airline && <AirlineKpiStrip airline={airline} flights={flights} />}

      <nav
        role="tablist"
        aria-label="Airline operations sections"
        className="flex flex-wrap items-center gap-6 sm:gap-9 border-b border-[var(--rule)]"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "relative pb-4 text-sm font-semibold transition-colors inline-flex items-center gap-2 cursor-pointer",
                active
                  ? "text-[var(--ink)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              )}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {typeof tab.badge === "number" && (
                <span className="px-2 py-0.5 text-[11px] rounded-full bg-[var(--panel-gray)] font-bold text-[var(--ink)] tabular-nums">
                  {tab.badge}
                </span>
              )}
              {active && (
                <m.span
                  layoutId="airlineWorkspaceTabIndicator"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--ink)]"
                  transition={{ type: "spring", stiffness: 450, damping: 34 }}
                />
              )}
            </button>
          );
        })}
      </nav>

      <div
        className={cn(
          "transition-opacity duration-200",
          isSwitching && "opacity-55 pointer-events-none"
        )}
      >
        {airline ? (
          <AnimatePresence mode="wait" initial={false}>
            {activeTab === "flights" && (
              <m.div
                key={`flights-${airline._id}`}
                role="tabpanel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: KINETIC_EASE }}
                className="space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold tracking-[-0.015em] text-[var(--ink)]">
                      Flight Operations
                    </h2>
                    <p className="text-sm text-[var(--muted)] mt-0.5">
                      Manage scheduled departures, local timetables, and cabin seat allocations.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsScheduleOpen(true)}
                    className={cn(
                      "h-11 px-6 bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-white text-sm font-semibold rounded-full inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0",
                      TACTILE_BUTTON
                    )}
                  >
                    <PlusIcon className="w-4 h-4" />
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
                    setIsCabinEditorOpen(true);
                  }}
                  onViewManifest={(f) => {
                    setSelectedFlightForManifestId(f._id);
                    setActiveTab("manifests");
                  }}
                />
              </m.div>
            )}

            {activeTab === "manifests" && (
              <m.div
                key={`manifests-${airline._id}`}
                role="tabpanel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: KINETIC_EASE }}
              >
                <FlightManifestPanel
                  key={airline._id}
                  flights={flights}
                  initialFlightId={selectedFlightForManifestId}
                  airlineName={airline.name}
                />
              </m.div>
            )}

            {activeTab === "profile" && (
              <m.div
                key={`profile-${airline._id}`}
                role="tabpanel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: KINETIC_EASE }}
              >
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
              </m.div>
            )}
          </AnimatePresence>
        ) : (
          <div className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-12 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] mx-auto flex items-center justify-center text-[var(--ink)]">
              <AirplaneIcon className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-[var(--ink)]">No Carrier Configured</h2>
            <p className="text-sm text-[var(--muted)] max-w-sm mx-auto">
              {isAdmin
                ? "Create the first airline to begin scheduling flights and managing inventory."
                : "No carrier is linked to this moderator account. Contact your administrator."}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className={cn(
                  "h-11 px-6 bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-white text-sm font-semibold rounded-full transition-colors cursor-pointer",
                  TACTILE_BUTTON
                )}
              >
                Create First Airline
              </button>
            )}
          </div>
        )}
      </div>

      <CreateAirlineDialog
        isOpen={isCreateOpen}
        onAirlineCreated={(newA) => {
          setAirlines((prev) => [...prev, newA]);
          if (!airline) {
            setAirline(newA);
            setActiveTab("flights");
          }
        }}
        onClose={() => setIsCreateOpen(false)}
      />

      {airline && (
        <ScheduleFlightDialog
          isOpen={isScheduleOpen}
          airlineId={airline._id}
          airports={initialAirports}
          onFlightCreated={(newF) => setFlights((prev) => [newF, ...prev])}
          onClose={() => setIsScheduleOpen(false)}
        />
      )}

      <CabinEditorDialog
        isOpen={isCabinEditorOpen}
        flight={selectedFlightForCabins}
        onFlightUpdated={(updF) => {
          setFlights((prev) => prev.map((f) => (f._id === updF._id ? updF : f)));
          setSelectedFlightForCabins(updF);
        }}
        onClose={() => setIsCabinEditorOpen(false)}
      />
    </div>
  );
}
