"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { m, AnimatePresence } from "motion/react";
import {
  ArrowsLeftRightIcon,
  ArrowUpRightIcon,
  CaretDownIcon,
  UserIcon,
  UsersIcon,
} from "@/components/ui/icons";
import { TravelersPopover } from "@/components/flights/travelers-popover";
import {
  ActiveSearchPopover,
  DateBays,
  HubBay,
} from "@/components/flights/flight-search-bays";
import { OFFICIAL_AIRPORTS, resolveAirportImageUrl } from "@/lib/airports-data";
import { CABIN_LABELS } from "@/lib/flights";
import { addIsoDays, formatTravelerSummary, getDefaultFlightDates } from "@/lib/flight-search-persistence";
import { filterAirportsByQuery, resolvePreviewAirport } from "@/lib/flights-search-utils";
import { Airport, CabinClass, FlightSearchParams } from "@/types/flights";
import { cn } from "@/lib/utils";

interface FlightSearchBarProps {
  initialValues?: Partial<FlightSearchParams>;
  airports?: Airport[];
  onSearch?: (params: FlightSearchParams) => void;
  travelersPlacement?: "top" | "bottom";
  className?: string;
}

const COMPACT_CABIN_LABELS: Record<CabinClass, string> = {
  ECONOMY: "Economy",
  PREMIUM_ECONOMY: "Prem. Econ",
  BUSINESS: "Business",
  FIRST: "First",
};

function SearchSubmitButton() {
  return (
    <div className="w-full pt-4 md:pt-0 md:pl-4 md:col-span-2 flex items-center justify-center">
      <button
        type="submit"
        className="w-full h-12 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white font-bold text-[15px] px-6 flex items-center justify-center gap-2 transition-colors cursor-pointer group whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2"
      >
        <span className="whitespace-nowrap">Search Flights</span>
        <ArrowUpRightIcon className="w-4 h-4 text-white transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </button>
    </div>
  );
}

function TripTypeSwitcher({
  tripType,
  onSelect,
}: {
  tripType: "one-way" | "round-trip";
  onSelect: (type: "one-way" | "round-trip") => void;
}) {
  const options: { id: "round-trip" | "one-way"; label: string }[] = [
    { id: "round-trip", label: "Round Trip" },
    { id: "one-way", label: "One Way" },
  ];

  return (
    <div className="relative flex items-center bg-[var(--panel-gray)] p-0.5 sm:p-1 rounded-full border border-[var(--rule)] flex-shrink-0">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          onClick={() => onSelect(option.id)}
          className={cn(
            "relative z-10 px-2.5 sm:px-4 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-1",
            tripType === option.id ? "text-white" : "text-[var(--muted)] hover:text-[var(--ink)]"
          )}
        >
          {tripType === option.id && (
            <m.div
              layoutId="tripTypeActivePill"
              className="absolute inset-0 bg-[var(--ink)] rounded-full -z-10"
              transition={{ type: "spring", stiffness: 450, damping: 32 }}
            />
          )}
          {option.label}
        </button>
      ))}
    </div>
  );
}

function useFlightSearchState({
  initialValues,
  airports,
  onSearch,
}: FlightSearchBarProps) {
  const [clientAirports, setClientAirports] = useState<Airport[] | null>(null);
  const availableAirports =
    airports && airports.length > 0 ? airports : clientAirports || OFFICIAL_AIRPORTS;
  const [tripType, setTripType] = useState<"one-way" | "round-trip">(
    initialValues?.tripType || "round-trip"
  );
  const [origin, setOrigin] = useState(initialValues?.origin || "CAI");
  const [destination, setDestination] = useState(initialValues?.destination || "DXB");
  const [departureDate, setDepartureDate] = useState(
    initialValues?.departureDate || ""
  );
  const [returnDate, setReturnDate] = useState(
    initialValues?.returnDate || ""
  );
  const [adults, setAdults] = useState(
    initialValues?.adults ?? initialValues?.passengers ?? 1
  );
  const [childrenCount, setChildrenCount] = useState(
    initialValues?.children ?? 0
  );
  const [infants, setInfants] = useState(initialValues?.infants ?? 0);
  const passengers = adults + childrenCount;
  const totalTravelers = passengers + infants;
  const [cabinClass, setCabinClass] = useState<CabinClass>(
    initialValues?.cabinClass || "ECONOMY"
  );
  const [activePopover, setActivePopover] = useState<ActiveSearchPopover>(null);
  const [airportQuery, setAirportQuery] = useState("");
  const [hoveredIata, setHoveredIata] = useState<string | null>(null);
  const [swapRotation, setSwapRotation] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialValues?.departureDate) return;
    const timer = setTimeout(() => {
      const defaults = getDefaultFlightDates(1, 7);
      setDepartureDate((prev) => (!prev || prev < defaults.todayIso ? defaults.departureDate : prev));
      setReturnDate((prev) => (!prev || prev <= defaults.todayIso ? defaults.returnDate : prev));
    }, 0);
    return () => clearTimeout(timer);
  }, [initialValues?.departureDate]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (containerRef.current && containerRef.current.contains(target)) return;
      if (target.closest('[data-search-portal="true"], [role="dialog"]')) return;

      setActivePopover(null);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActivePopover(null);
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  const handleSwap = () => {
    setSwapRotation((r) => r + 180);
    setOrigin(destination);
    setDestination(origin);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActivePopover(null);
    const defaults = getDefaultFlightDates(1, 7);
    const effectiveDep = departureDate || defaults.departureDate;
    const effectiveRet =
      returnDate && returnDate >= effectiveDep
        ? returnDate
        : addIsoDays(effectiveDep, 7);
    onSearch?.({
      origin,
      destination,
      departureDate: effectiveDep,
      returnDate: tripType === "round-trip" ? effectiveRet : undefined,
      passengers,
      adults,
      children: childrenCount,
      infants,
      cabinClass,
      tripType,
    });
  };

  const originAirport = useMemo(
    () => availableAirports.find((a) => a.iataCode === origin) || availableAirports[0] || OFFICIAL_AIRPORTS[0],
    [availableAirports, origin]
  );
  const destAirport = useMemo(
    () => availableAirports.find((a) => a.iataCode === destination) || availableAirports[1] || OFFICIAL_AIRPORTS[1],
    [availableAirports, destination]
  );

  const filteredAirports = useMemo(
    () => filterAirportsByQuery(availableAirports, airportQuery),
    [airportQuery, availableAirports]
  );

  const getPreviewAirport = (selectedIata: string): Airport | undefined =>
    resolvePreviewAirport(filteredAirports, availableAirports, selectedIata, hoveredIata);

  const openHubPopover = (target: "origin" | "destination", currentIata: string) => {
    setAirportQuery("");
    setHoveredIata(currentIata);
    setActivePopover(activePopover === target ? null : target);
    if (!airports && !clientAirports) {
      fetch("/api/airports")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data) && data.length > 0) {
            const mapped: Airport[] = data
              .filter((item) => Boolean(item.iataCode))
              .map((item) => ({
                iataCode: item.iataCode.toUpperCase(),
                name: item.name || item.iataCode,
                city: item.city || item.iataCode,
                country: item.country || "",
                timezone: item.timeZone || item.timezone || "UTC",
                imageUrl: resolveAirportImageUrl(item.iataCode, item.imageUrl),
              }));
            setClientAirports(mapped);
          }
        })
        .catch(() => {});
    }
  };

  return {
    tripType,
    setTripType,
    origin,
    setOrigin,
    destination,
    setDestination,
    departureDate,
    setDepartureDate,
    returnDate,
    setReturnDate,
    adults,
    setAdults,
    childrenCount,
    setChildrenCount,
    infants,
    setInfants,
    passengers,
    totalTravelers,
    cabinClass,
    setCabinClass,
    activePopover,
    setActivePopover,
    airportQuery,
    setAirportQuery,
    setHoveredIata,
    swapRotation,
    containerRef,
    handleSwap,
    handleSearchSubmit,
    originAirport,
    destAirport,
    filteredAirports,
    getPreviewAirport,
    openHubPopover,
  };
}

export function FlightSearchBar(props: FlightSearchBarProps) {
  const { travelersPlacement = "top", className } = props;
  const {
    tripType,
    setTripType,
    origin,
    setOrigin,
    destination,
    setDestination,
    departureDate,
    setDepartureDate,
    returnDate,
    setReturnDate,
    adults,
    setAdults,
    childrenCount,
    setChildrenCount,
    infants,
    setInfants,
    totalTravelers,
    cabinClass,
    setCabinClass,
    activePopover,
    setActivePopover,
    airportQuery,
    setAirportQuery,
    setHoveredIata,
    swapRotation,
    containerRef,
    handleSwap,
    handleSearchSubmit,
    originAirport,
    destAirport,
    filteredAirports,
    getPreviewAirport,
    openHubPopover,
  } = useFlightSearchState(props);

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative w-full bg-white/95 backdrop-blur-xl border border-[var(--rule)] rounded-none md:rounded-br-[25px] p-4 sm:p-6 transition-colors tabular-nums",
        activePopover !== null ? "z-40" : "z-20",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-[var(--rule)]">
        <TripTypeSwitcher
          tripType={tripType}
          onSelect={(type) => {
            setTripType(type);
            if (type === "round-trip") {
              const effectiveDep = departureDate || getDefaultFlightDates(1, 7).departureDate;
              if (!returnDate || returnDate < effectiveDep) {
                setReturnDate(addIsoDays(effectiveDep, 7));
              }
            }
            if (activePopover === "dates") setActivePopover(null);
          }}
        />

        <div className="relative flex-shrink min-w-0">
          <button
            type="button"
            onClick={() => setActivePopover(activePopover === "travelers" ? null : "travelers")}
            className={cn(
              "flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-medium border transition-colors cursor-pointer max-w-full min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2",
              activePopover === "travelers"
                ? "bg-[var(--ink)] text-white border-[var(--ink)]"
                : "bg-[var(--panel-gray)] text-[var(--ink)] border-[var(--rule)] hover:border-[var(--ink)]"
            )}
          >
            {totalTravelers === 1 ? (
              <UserIcon className="w-3.5 h-3.5 opacity-70 flex-shrink-0" />
            ) : (
              <UsersIcon className="w-3.5 h-3.5 opacity-70 flex-shrink-0" />
            )}
            <span className="sm:hidden font-semibold truncate max-w-[105px]">
              {formatTravelerSummary({ adults, children: childrenCount, infants }, true)} · {COMPACT_CABIN_LABELS[cabinClass]}
            </span>
            <span className="hidden sm:inline whitespace-nowrap">
              {formatTravelerSummary({ adults, children: childrenCount, infants })}
            </span>
            <span className="hidden sm:inline opacity-35">/</span>
            <span className="hidden sm:inline font-semibold truncate">
              {CABIN_LABELS[cabinClass]}
            </span>
            <m.div
              animate={{ rotate: activePopover === "travelers" ? 180 : 0 }}
              transition={{ duration: 0.2 }}
              className="flex-shrink-0"
            >
              <CaretDownIcon className="w-3.5 h-3.5 opacity-60" />
            </m.div>
          </button>

          <AnimatePresence>
            {activePopover === "travelers" && (
              <TravelersPopover
                adults={adults}
                childrenCount={childrenCount}
                infants={infants}
                cabinClass={cabinClass}
                travelersPlacement={travelersPlacement}
                onCountsChange={({ adults: nextA, childrenCount: nextC, infants: nextI }) => {
                  setAdults(nextA);
                  setChildrenCount(nextC);
                  setInfants(nextI);
                }}
                onCabinSelect={setCabinClass}
                onClose={() => setActivePopover(null)}
              />
            )}
          </AnimatePresence>
        </div>
      </div>

      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-col md:grid md:grid-cols-12 gap-0 pt-4 items-stretch"
      >
        <HubBay
          label="From"
          airport={originAirport}
          isOpen={activePopover === "origin"}
          filteredAirports={filteredAirports}
          previewAirport={getPreviewAirport(origin)}
          airportQuery={airportQuery}
          onOpen={() => openHubPopover("origin", origin)}
          onQueryChange={setAirportQuery}
          onHoverAirport={setHoveredIata}
          onSelectAirport={(iata) => {
            if (iata === destination) setDestination(origin);
            setOrigin(iata);
            setActivePopover(null);
          }}
          onSwap={handleSwap}
          swapRotation={swapRotation}
          containerClassName="relative w-full py-2.5 md:py-2 md:col-span-3 md:pr-6 md:border-r border-[var(--rule)]"
        />

        <div className="relative py-1 md:hidden flex items-center justify-center my-1">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[var(--rule)]" />
          </div>
          <button
            type="button"
            onClick={handleSwap}
            title="Swap departure and destination"
            aria-label="Swap departure and arrival hubs"
            className="relative z-10 w-9 h-9 rounded-full border border-[var(--rule)] bg-white hover:border-[var(--ink)] hover:bg-[var(--panel-gray)] text-[var(--ink)] flex items-center justify-center transition-colors active:scale-90 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2"
          >
            <m.div
              animate={{ rotate: swapRotation }}
              transition={{ duration: 0.35, ease: [0.34, 1.56, 0.64, 1] }}
            >
              <ArrowsLeftRightIcon className="w-3.5 h-3.5 rotate-90" />
            </m.div>
          </button>
        </div>

        <HubBay
          label="To"
          airport={destAirport}
          isOpen={activePopover === "destination"}
          filteredAirports={filteredAirports}
          previewAirport={getPreviewAirport(destination)}
          airportQuery={airportQuery}
          onOpen={() => openHubPopover("destination", destination)}
          onQueryChange={setAirportQuery}
          onHoverAirport={setHoveredIata}
          onSelectAirport={(iata) => {
            if (iata === origin) setOrigin(destination);
            setDestination(iata);
            setActivePopover(null);
          }}
          containerClassName="relative w-full py-2.5 md:py-2 border-b md:border-b-0 md:border-r border-[var(--rule)] md:col-span-3 md:pl-6 md:pr-4"
        />

        <DateBays
          departureDate={departureDate}
          returnDate={returnDate}
          tripType={tripType}
          isDatesOpen={activePopover === "dates"}
          onToggleDates={() => setActivePopover(activePopover === "dates" ? null : "dates")}
          onOpenReturnDates={() => {
            if (tripType === "one-way") {
              setTripType("round-trip");
              const effectiveDep = departureDate || getDefaultFlightDates(1, 7).departureDate;
              if (!returnDate || returnDate < effectiveDep) {
                setReturnDate(addIsoDays(effectiveDep, 7));
              }
            }
            setActivePopover(activePopover === "dates" ? null : "dates");
          }}
          onSelectDeparture={setDepartureDate}
          onSelectReturn={setReturnDate}
          onCloseDates={() => setActivePopover(null)}
        />

        <SearchSubmitButton />
      </form>
    </div>
  );
}
