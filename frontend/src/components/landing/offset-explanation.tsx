"use client";

import {
  SeatLockSchematic,
  BaggageSpecSchematic,
  TimetableMeridianSchematic,
  RefundTimelineSchematic,
} from "@/components/landing/assurance-schematics";

const ASSURANCE_PILLARS = [
  {
    title: "Instant Seat Holds",
    description:
      "Your selected seat locks the second you begin booking. No cart timeouts taking your place, no oversold cabins, and zero phantom fares.",
    Schematic: SeatLockSchematic,
  },
  {
    title: "Locked Baggage Terms",
    description:
      "Cabin allowances and excess baggage fees are verified directly with the carrier and immutably locked at checkout. No surprise airport gate fees.",
    Schematic: BaggageSpecSchematic,
  },
  {
    title: "Global Timetable Fidelity",
    description:
      "Flight schedules and crossing times synchronize with official airport time zones and UTC standards, ensuring exact arrival and connection timing.",
    Schematic: TimetableMeridianSchematic,
  },
  {
    title: "Automated Policy Refunds",
    description:
      "Eligible refund tiers and cancellation windows are calculated transparently against clear airline terms. You always know your rights before departing.",
    Schematic: RefundTimelineSchematic,
  },
];

export function OffsetExplanation() {
  return (
    <section
      id="assurance"
      className="w-full bg-white py-24 sm:py-32 lg:py-36 px-6 sm:px-12 lg:px-[60px] border-b border-[var(--rule)]"
    >
      <div className="max-w-[1440px] mx-auto">
        {/* Section Header: Monumental Headline on Left + Editorial Paragraph on Right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 pb-16 lg:pb-24 items-end">
          <div className="lg:col-span-7">
            <h2 className="text-[clamp(36px,4.5vw,62px)] font-bold leading-[0.95] tracking-[-0.03em] text-[var(--ink)]">
              Engineered for absolute certainty.
            </h2>
          </div>
          <div className="lg:col-span-5">
            <p className="text-[17px] sm:text-[19px] leading-[1.3] text-[var(--muted)] font-normal max-w-lg lg:ml-auto">
              Direct carrier synchronization across all scheduled departures. Guaranteed cabin placement, verified baggage terms, and automated policy refunds.
            </p>
          </div>
        </div>

        {/* Ruled Editorial Benefits Grid with Parametric Assurance Plates */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-10 xl:gap-x-12 gap-y-16">
          {ASSURANCE_PILLARS.map(({ title, description, Schematic }) => (
            <div
              key={title}
              className="border-t-2 border-[var(--ink)] pt-7 flex flex-col group"
            >
              <div className="w-full rounded-none rounded-br-[25px] border border-[var(--rule)] group-hover:border-[var(--ink)] bg-white overflow-hidden transition-colors duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] mb-7">
                <Schematic />
              </div>

              <h3 className="text-[22.5px] font-bold text-[var(--ink)] tracking-[-0.015em] leading-[1.1] min-h-[50px]">
                {title}
              </h3>
              <p className="text-[15.5px] text-[var(--muted)] leading-[1.4] mt-2 font-normal">
                {description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
