"use client";

import { preload } from "react-dom";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AtmosphericHero } from "@/components/landing/atmospheric-hero";
import { PlatformShowcase } from "@/components/landing/platform-showcase";
import { OffsetExplanation } from "@/components/landing/offset-explanation";
import { EditorialFooter } from "@/components/landing/editorial-footer";
import { PageTransition } from "@/components/ui/page-transition";
import {
  buildFlightSearchQueryString,
  saveLastFlightSearch,
} from "@/lib/flight-search-persistence";
import { FlightSearchParams } from "@/types/flights";

const GlobalNetworkGlobe = dynamic(
  () =>
    import("@/components/landing/global-network-globe").then(
      (mod) => mod.GlobalNetworkGlobe
    ),
  {
    ssr: false,
    loading: () => (
      <section className="w-full bg-white py-20 sm:py-28 px-4 sm:px-12 lg:px-[60px] border-b border-[var(--rule)]">
        <div className="max-w-[1440px] mx-auto space-y-12">
          <div className="h-24 w-2/3 bg-[var(--panel-gray)] animate-pulse" />
          <div className="h-[580px] w-full bg-[var(--midnight)] rounded-none rounded-br-[40px] animate-pulse" />
        </div>
      </section>
    ),
  }
);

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
            tripType: "one-way",
            passengers: 1,
          }}
        />

        {/* 2. Interactive 3D Rotating Earth & Supported Global Gateways */}
        <GlobalNetworkGlobe />

        {/* 3. Unified Platform Capabilities (Flights, Stays, Itineraries, Journal) */}
        <PlatformShowcase />

        {/* 4. Verified Booking Guarantees & Parametric Schematics */}
        <OffsetExplanation />

        {/* 5. Shared Editorial Dark Footer */}
        <EditorialFooter />
      </div>
    </PageTransition>
  );
}
