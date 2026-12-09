"use client";

import { AirlineLogo } from "@/components/airlines/airline-logo";
import { AirlineRecord } from "@/types/flights";
import { BuildingsIcon, PlusIcon } from "@/components/ui/icons";

interface WorkspaceHeaderProps {
  airline: AirlineRecord | null;
  airlines: AirlineRecord[];
  isAdmin: boolean;
  isSwitching: boolean;
  onSwitchAirline: (id: string) => void;
  onOpenDialog: () => void;
}

export function WorkspaceHeader({
  airline,
  airlines,
  isAdmin,
  isSwitching,
  onSwitchAirline,
  onOpenDialog,
}: WorkspaceHeaderProps) {
  return (
    <header className="border-b border-[var(--rule)] pb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        {airline ? (
          <AirlineLogo airlineName={airline.name} iataCode={airline.iataCode} logoUrl={airline.logoUrl} className="w-14 h-14" />
        ) : (
          <div className="w-14 h-14 bg-[var(--panel-gray)] rounded-none rounded-br-[10px] flex items-center justify-center">
            <BuildingsIcon className="w-6 h-6 text-[var(--muted)]" />
          </div>
        )}
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-[var(--ink)] tracking-tight">{airline ? airline.name : "Airline Management"}</h1>
            {airline && <span className="px-2 py-0.5 text-[10px] font-bold bg-[var(--ink)] text-white rounded-none">{airline.iataCode}</span>}
            {airline && !airline.isActive && <span className="px-2 py-0.5 text-[10px] font-bold bg-[var(--status-hold-bg)] text-[var(--status-hold)] border border-[var(--status-hold)] rounded-none">Inactive</span>}
          </div>
          <p className="text-xs text-[var(--muted)]">{airline ? `${airline.country} · Operations Workspace` : "Configure carrier profile and flight network"}</p>
        </div>
      </div>

      {isAdmin && (
        <div className="flex items-center gap-3">
          {airlines.length > 0 && (
            <select
              aria-label="Switch Active Airline"
              value={airline?._id || ""}
              disabled={isSwitching}
              onChange={(e) => onSwitchAirline(e.target.value)}
              className="h-10 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] focus:outline-none focus:border-[var(--ink)]"
            >
              {airlines.map((a) => (
                <option key={a._id} value={a._id}>{a.name} ({a.iataCode})</option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={onOpenDialog}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>New Airline</span>
          </button>
        </div>
      )}
    </header>
  );
}
