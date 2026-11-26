"use client";

import { preload } from "react-dom";
import { useRouter } from "next/navigation";
import { AtmosphericHero } from "@/components/landing/atmospheric-hero";
import { OffsetExplanation } from "@/components/landing/offset-explanation";
import { EditorialFooter } from "@/components/landing/editorial-footer";
import { PageTransition } from "@/components/ui/page-transition";
import {
  buildFlightSearchQueryString,
  saveLastFlightSearch,
} from "@/lib/flight-search-persistence";
import { FlightSearchParams } from "@/types/flights";

export default function LandingPage() {
  preload("/models/a350-voya.glb", { as: "fetch", crossOrigin: "anonymous" });
  const router = useRouter();

  const handleSearch = (params: FlightSearchParams) => {
    saveLastFlightSearch(params);
    const qs = buildFlightSearchQueryString(params);
    router.push(`/flights?${qs}`, {
      transitionTypes: ["nav-forward"],
    });
  };

  return (
    <PageTransition>
      <div className="min-h-screen bg-white flex flex-col antialiased selection:bg-[var(--terracotta)] selection:text-white">
        {/* 1. Atmospheric Identity Opening Hero with Horizon-Docked Search Console */}
        <AtmosphericHero
          onSearch={handleSearch}
          initialSearchValues={{
            origin: "CAI",
            destination: "DXB",
            departureDate: "2026-12-01",
            returnDate: "2026-12-08",
            tripType: "one-way",
            passengers: 1,
          }}
        />

        {/* 2. Platform Architecture & Verified Guarantees */}
        <OffsetExplanation />

        {/* 3. Shared Editorial Dark Footer */}
        <EditorialFooter />
      </div>
    </PageTransition>
  );
}
