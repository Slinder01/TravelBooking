"use client";

import {
  createDatumGrid,
  createRadialDatum,
  createTangentConnector,
} from "@/lib/vector-craft";

/**
 * Plate 1: Instant Seat Holds
 * 3-seat cabin bay with center seat locked to a 15:00 countdown ring.
 */
export function SeatLockSchematic() {
  const width = 280;
  const height = 140;
  const bay = createDatumGrid({
    width: 170,
    height: 92,
    cols: 3,
    paddingX: 20,
    paddingY: 22,
    gap: 10,
  });

  const seats = [0, 1, 2].map((col) => bay.getCell(col));
  const lockedSeat = seats[1];

  const timerCx = 218;
  const timerCy = 70;
  const timerRadius = 25;
  const ticks = createRadialDatum({
    cx: timerCx,
    cy: timerCy,
    radius: timerRadius,
    count: 12,
  });
  const innerTicks = createRadialDatum({
    cx: timerCx,
    cy: timerCy,
    radius: timerRadius - 4,
    count: 12,
  });

  const lockConnector = createTangentConnector({
    from: { x: lockedSeat.centerX + 8, y: lockedSeat.y + 18 },
    to: { x: timerCx - 8, y: timerCy - timerRadius - 3 },
    lift: 22,
    arrowHeadSize: 4.5,
  });

  // 270-degree arc (representing 15-minute active window)
  const arcCircumference = 2 * Math.PI * timerRadius;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className="w-full h-auto block select-none tabular-nums"
    >
      {/* Layer 1: Cabin bay datum baseline */}
      <line
        x1="20"
        y1="106"
        x2="162"
        y2="106"
        stroke="var(--rule)"
        strokeWidth="1"
      />

      {/* Layer 2 & 3: 3-Seat Row Silhouettes */}
      {seats.map((seat, idx) => {
        const sx = seat.x + 8;
        const sy = seat.y + 22;
        const sw = seat.width;
        const sh = 42;
        const isLocked = idx === 1;

        return (
          <g key={seat.index}>
            <rect
              x={sx}
              y={sy}
              width={sw}
              height={sh}
              rx="3"
              fill={isLocked ? "var(--ink)" : "#ffffff"}
              stroke={isLocked ? "var(--ink)" : "var(--rule)"}
              strokeWidth="1.25"
            />
            {/* Backrest partition */}
            <line
              x1={sx + 5}
              y1={sy + 11}
              x2={sx + sw - 5}
              y2={sy + 11}
              stroke={isLocked ? "#ffffff" : "var(--rule)"}
              strokeOpacity={isLocked ? 0.35 : 0.9}
              strokeWidth="1"
            />
            {isLocked && (
              <circle
                cx={sx + sw / 2}
                cy={sy + 26}
                r="3.5"
                fill="var(--terracotta)"
              />
            )}
          </g>
        );
      })}

      {/* Layer 2: Polar Hold Timer Dial */}
      <circle
        cx={timerCx}
        cy={timerCy}
        r={timerRadius}
        fill="none"
        stroke="var(--rule)"
        strokeWidth="1"
      />
      {ticks.map((pt, i) => (
        <line
          key={pt.index}
          x1={innerTicks[i].x}
          y1={innerTicks[i].y}
          x2={pt.x}
          y2={pt.y}
          stroke="var(--ink)"
          strokeOpacity={i % 3 === 0 ? 0.55 : 0.2}
          strokeWidth="1"
        />
      ))}

      {/* Layer 4: Terracotta Active Hold Arc & Lock Connector */}
      <circle
        cx={timerCx}
        cy={timerCy}
        r={timerRadius}
        fill="none"
        stroke="var(--terracotta)"
        strokeWidth="1.75"
        strokeDasharray={`${(arcCircumference * 0.72).toFixed(2)} ${arcCircumference.toFixed(2)}`}
        transform={`rotate(-90 ${timerCx} ${timerCy})`}
      />
      <text
        x={timerCx}
        y={timerCy + 3.5}
        textAnchor="middle"
        fill="var(--ink)"
        fontSize="10"
        fontWeight="700"
      >
        15:00
      </text>

      <path
        d={lockConnector.pathD}
        fill="none"
        stroke="var(--terracotta)"
        strokeWidth="1.25"
        className="transition-opacity duration-300 opacity-85 group-hover:opacity-100"
      />
      <polygon points={lockConnector.arrowPoints} fill="var(--terracotta)" />
    </svg>
  );
}

/**
 * Plate 2: Locked Baggage Terms
 * Side-elevation cabin & checked luggage silhouettes with verified carrier seal.
 */
export function BaggageSpecSchematic() {
  const width = 280;
  const height = 140;
  const baseY = 108;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className="w-full h-auto block select-none tabular-nums"
    >
      {/* Layer 1: Platform Datum Baseline */}
      <line x1="28" y1={baseY} x2="252" y2={baseY} stroke="var(--rule)" strokeWidth="1" />

      {/* Layer 2: Checked Suitcase Elevation */}
      <rect
        x="60"
        y="46"
        width="44"
        height="56"
        rx="4"
        fill="var(--panel-gray)"
        stroke="var(--ink)"
        strokeWidth="1.25"
      />
      {/* Telescoping handle */}
      <path
        d="M 74 46 L 74 34 L 90 34 L 90 46"
        fill="none"
        stroke="var(--ink)"
        strokeWidth="1.25"
      />
      {/* Wheels */}
      <circle cx="69" cy="105" r="2.5" fill="var(--ink)" />
      <circle cx="95" cy="105" r="2.5" fill="var(--ink)" />

      {/* Layer 3: Vertical shell ribs */}
      <line x1="74" y1="54" x2="74" y2="94" stroke="var(--ink)" strokeOpacity="0.2" strokeWidth="1" />
      <line x1="90" y1="54" x2="90" y2="94" stroke="var(--ink)" strokeOpacity="0.2" strokeWidth="1" />

      {/* Layer 2: Cabin Carry-On Silhouette */}
      <rect
        x="116"
        y="64"
        width="30"
        height="38"
        rx="3"
        fill="#ffffff"
        stroke="var(--ink)"
        strokeOpacity="0.55"
        strokeWidth="1.25"
      />
      <path
        d="M 125 64 L 125 56 L 137 56 L 137 64"
        fill="none"
        stroke="var(--ink)"
        strokeOpacity="0.55"
        strokeWidth="1.1"
      />
      <circle cx="122" cy="105" r="2" fill="var(--ink)" fillOpacity="0.55" />
      <circle cx="140" cy="105" r="2" fill="var(--ink)" fillOpacity="0.55" />

      {/* Layer 4: Verified Allowance & Lock Seal (#1f4e46) */}
      <line
        x1="158"
        y1="72"
        x2="180"
        y2="72"
        stroke="#1f4e46"
        strokeWidth="1.25"
      />
      <rect
        x="182"
        y="52"
        width="64"
        height="40"
        rx="2"
        fill="#eaf2f0"
        stroke="#1f4e46"
        strokeWidth="1.25"
      />
      <text
        x="214"
        y="69"
        textAnchor="middle"
        fill="#1f4e46"
        fontSize="11"
        fontWeight="700"
      >
        23 kg
      </text>
      <text
        x="214"
        y="83"
        textAnchor="middle"
        fill="#1f4e46"
        fillOpacity="0.8"
        fontSize="9.5"
        fontWeight="600"
      >
        32 kg
      </text>
    </svg>
  );
}

/**
 * Plate 3: Global Timetable Fidelity
 * Polar meridian dial linked via C1 flight curve to arrival timezone node.
 */
export function TimetableMeridianSchematic() {
  const width = 280;
  const height = 140;
  const originCx = 74;
  const originCy = 70;
  const radius = 28;

  const outerTicks = createRadialDatum({
    cx: originCx,
    cy: originCy,
    radius,
    count: 12,
  });
  const innerTicks = createRadialDatum({
    cx: originCx,
    cy: originCy,
    radius: radius - 5,
    count: 12,
  });

  const destCx = 208;
  const destCy = 70;
  const flightArc = createTangentConnector({
    from: { x: originCx + radius + 6, y: originCy },
    to: { x: destCx - 22, y: destCy },
    lift: 28,
    arrowHeadSize: 5,
  });

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className="w-full h-auto block select-none tabular-nums"
    >
      {/* Layer 1: Equatorial baseline */}
      <line
        x1="24"
        y1={originCy}
        x2="256"
        y2={originCy}
        stroke="var(--rule)"
        strokeWidth="1"
      />

      {/* Layer 2: Origin Polar Meridian Dial */}
      <circle
        cx={originCx}
        cy={originCy}
        r={radius}
        fill="#ffffff"
        stroke="var(--ink)"
        strokeWidth="1.25"
      />
      {outerTicks.map((pt, i) => (
        <line
          key={pt.index}
          x1={innerTicks[i].x}
          y1={innerTicks[i].y}
          x2={pt.x}
          y2={pt.y}
          stroke="var(--ink)"
          strokeOpacity={i % 3 === 0 ? 0.8 : 0.3}
          strokeWidth="1"
        />
      ))}

      {/* Layer 3: Precision Clock Hands (08:30) */}
      <line
        x1={originCx}
        y1={originCy}
        x2={originCx - 10}
        y2={originCy + 9}
        stroke="var(--ink)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <line
        x1={originCx}
        y1={originCy}
        x2={originCx}
        y2={originCy + 18}
        stroke="var(--ink)"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <circle cx={originCx} cy={originCy} r="2.2" fill="var(--ink)" />

      {/* Departure label */}
      <text
        x={originCx}
        y={originCy + radius + 18}
        textAnchor="middle"
        fill="var(--ink)"
        fontSize="10"
        fontWeight="700"
      >
        08:30
      </text>

      {/* Layer 2: Arrival Meridian Ring */}
      <circle
        cx={destCx}
        cy={destCy}
        r="16"
        fill="#ffffff"
        stroke="var(--ink)"
        strokeWidth="1.25"
      />
      <circle cx={destCx} cy={destCy} r="4" fill="var(--ink)" />
      <text
        x={destCx}
        y={destCy + 34}
        textAnchor="middle"
        fill="var(--ink)"
        fontSize="10"
        fontWeight="700"
      >
        13:10
      </text>

      {/* Layer 4: Tangent Trajectory Arc */}
      <path
        d={flightArc.pathD}
        fill="none"
        stroke="var(--ink)"
        strokeWidth="1.35"
        className="transition-opacity duration-300 opacity-85 group-hover:opacity-100"
      />
      <polygon points={flightArc.arrowPoints} fill="var(--ink)" />
    </svg>
  );
}

/**
 * Plate 4: Automated Policy Refunds
 * Horizontal policy timeline with solid full-refund window and semantic dashed cutoff tier.
 */
export function RefundTimelineSchematic() {
  const width = 280;
  const height = 140;
  const trackY = 74;

  const grid = createDatumGrid({
    width,
    height,
    cols: 3,
    paddingX: 34,
    paddingY: 36,
    gap: 24,
  });

  const booked = grid.getCell(0);
  const cutoff = grid.getCell(1);
  const departure = grid.getCell(2);

  const fullSegment = createTangentConnector({
    from: { x: booked.centerX + 5, y: trackY },
    to: { x: cutoff.centerX - 6, y: trackY },
    lift: 0,
    arrowHeadSize: 4.5,
  });

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className="w-full h-auto block select-none tabular-nums"
    >
      {/* Layer 1: Full-width track baseline */}
      <line
        x1="28"
        y1={trackY}
        x2="252"
        y2={trackY}
        stroke="var(--rule)"
        strokeWidth="1"
      />

      {/* Layer 3: Policy Cutoff Partition Datum */}
      <line
        x1={cutoff.centerX}
        y1="38"
        x2={cutoff.centerX}
        y2="96"
        stroke="var(--ink)"
        strokeOpacity="0.25"
        strokeWidth="1"
      />

      {/* Layer 4: Solid Confirmed Refund Flow */}
      <path
        d={fullSegment.pathD}
        fill="none"
        stroke="#1f4e46"
        strokeWidth="1.75"
      />
      <polygon points={fullSegment.arrowPoints} fill="#1f4e46" />

      {/* Layer 4: Semantic Dashed Post-Cutoff Tier */}
      <line
        x1={cutoff.centerX + 5}
        y1={trackY}
        x2={departure.centerX - 5}
        y2={trackY}
        stroke="var(--terracotta)"
        strokeWidth="1.5"
        strokeDasharray="4 4"
      />

      {/* Layer 2: Milestone Nodes */}
      <circle cx={booked.centerX} cy={trackY} r="4.5" fill="#1f4e46" />
      <circle
        cx={cutoff.centerX}
        cy={trackY}
        r="4.5"
        fill="#ffffff"
        stroke="var(--ink)"
        strokeWidth="1.5"
      />
      <circle
        cx={departure.centerX}
        cy={trackY}
        r="4.5"
        fill="var(--terracotta)"
      />

      {/* Labels with >= 8px vertical clearance */}
      <text
        x={(booked.centerX + cutoff.centerX) / 2}
        y="52"
        textAnchor="middle"
        fill="#1f4e46"
        fontSize="10"
        fontWeight="700"
      >
        100%
      </text>
      <text
        x={(cutoff.centerX + departure.centerX) / 2}
        y="52"
        textAnchor="middle"
        fill="var(--terracotta)"
        fontSize="10"
        fontWeight="700"
      >
        Tiered
      </text>

      <text
        x={booked.centerX}
        y="106"
        textAnchor="middle"
        fill="var(--muted)"
        fontSize="9.5"
      >
        Booked
      </text>
      <text
        x={cutoff.centerX}
        y="114"
        textAnchor="middle"
        fill="var(--ink)"
        fontSize="9.5"
        fontWeight="600"
      >
        Cutoff
      </text>
      <text
        x={departure.centerX}
        y="106"
        textAnchor="middle"
        fill="var(--muted)"
        fontSize="9.5"
      >
        Departure
      </text>
    </svg>
  );
}
