"use client";

import { useMemo, useState } from "react";
import { EditorialDatePicker } from "@/components/ui/editorial-date-picker";
import { ChartIcon } from "@/components/ui/icons";
import { PaginationControls } from "@/components/ui/pagination-controls";
import {
  dateLabel,
  getAnalyticsPresetRange,
  type AdminAnalyticsFilters,
  type AdminAnalyticsProviderRow,
  type AdminAnalyticsProviderType,
  type AdminAnalyticsResponse,
  type AdminAnalyticsTimeSeriesPoint,
} from "@/lib/admin-api";
import { cn } from "@/lib/utils";

const PERIOD_PRESETS = [
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
] as const;

const PROVIDER_SEGMENTS: { value: AdminAnalyticsProviderType; label: string }[] = [
  { value: "all", label: "All" },
  { value: "airline", label: "Airlines" },
  { value: "hotel", label: "Hotels" },
];

const EGP_FORMATTER = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function formatEgp(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? "-" : "";
  return `${sign}EGP ${EGP_FORMATTER.format(Math.abs(safe))}`;
}

function formatCompactAxis(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `${sign}${Math.round(abs)}`;
}

function formatShortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(d);
}

function ProviderRevenueBarChart({ rows }: { rows: AdminAnalyticsProviderRow[] }) {
  const displayRows = rows.slice(0, 10);

  if (displayRows.length === 0) {
    return (
      <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[25px] p-6 flex flex-col justify-between min-h-[320px]">
        <div className="border-b border-[var(--rule)] pb-4">
          <h3 className="text-lg font-bold text-[var(--ink)]">Net Revenue by Provider</h3>
          <p className="mt-1 text-xs text-[var(--muted)]">Ranked highest to lowest in EGP</p>
        </div>
        <p className="py-12 text-center text-sm text-[var(--muted)]">
          No provider activity recorded for this period.
        </p>
      </div>
    );
  }

  const maxAbs = Math.max(1, ...displayRows.map((r) => Math.abs(r.netRevenue)));
  const rowHeight = 34;
  const topPad = 10;
  const bottomPad = 14;
  const leftLabelW = 148;
  const rightValueW = 108;
  const viewW = 560;
  const barAreaW = viewW - leftLabelW - rightValueW;
  const viewH = topPad + displayRows.length * rowHeight + bottomPad;

  return (
    <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[25px] p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--rule)] pb-4">
        <div>
          <h3 className="text-lg font-bold text-[var(--ink)]">Net Revenue by Provider</h3>
          <p className="mt-1 text-xs text-[var(--muted)]">Ranked by net revenue on current page</p>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-[var(--ink)] inline-block" />
            Airline
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-[var(--terracotta)] inline-block" />
            Hotel
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${viewW} ${viewH}`}
        role="img"
        aria-label="Horizontal bar chart of net revenue per provider in EGP"
        className="w-full h-auto block"
      >
        {/* Baseline rule */}
        <line
          x1={leftLabelW}
          y1={topPad}
          x2={leftLabelW}
          y2={viewH - bottomPad}
          stroke="var(--rule)"
          strokeWidth="1"
        />

        {displayRows.map((row, idx) => {
          const y = topPad + idx * rowHeight;
          const barW = Math.max(
            row.netRevenue === 0 ? 0 : 3,
            (Math.abs(row.netRevenue) / maxAbs) * (barAreaW - 12)
          );
          const barColor =
            row.netRevenue < 0
              ? "var(--status-alert)"
              : row.providerType === "airline"
                ? "var(--ink)"
                : "var(--terracotta)";
          const label =
            row.providerName.length > 20
              ? `${row.providerName.slice(0, 19)}…`
              : row.providerName;

          return (
            <g key={`${row.providerType}-${row.providerId}`}>
              <title>
                {row.providerName} ({row.providerType}): {formatEgp(row.netRevenue)}
              </title>
              <text
                x={leftLabelW - 10}
                y={y + 20}
                textAnchor="end"
                fill="var(--ink)"
                fontSize="11.5"
                fontWeight="600"
              >
                {label}
              </text>
              <rect
                x={leftLabelW + 1}
                y={y + 8}
                width={barAreaW - 12}
                height={16}
                fill="var(--panel-gray)"
                opacity="0.55"
              />
              {barW > 0 && (
                <rect
                  x={leftLabelW + 1}
                  y={y + 8}
                  width={barW}
                  height={16}
                  fill={barColor}
                />
              )}
              <text
                x={viewW - 4}
                y={y + 20}
                textAnchor="end"
                fill={row.netRevenue < 0 ? "var(--status-alert)" : "var(--ink)"}
                fontSize="11"
                fontWeight="600"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {formatEgp(row.netRevenue)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function DailyRevenueTrendChart({ series }: { series: AdminAnalyticsTimeSeriesPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chart = useMemo(() => {
    const viewW = 560;
    const viewH = 260;
    const padL = 56;
    const padR = 16;
    const padT = 18;
    const padB = 34;
    const plotW = viewW - padL - padR;
    const plotH = viewH - padT - padB;

    if (series.length === 0) {
      return { viewW, viewH, padL, padR, padT, padB, plotW, plotH, points: [], yTicks: [] as { y: number; value: number }[], zeroY: padT + plotH };
    }

    const values = series.flatMap((d) => [d.grossRevenue, d.netRevenue, 0]);
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const span = rawMax - rawMin || 1;
    const minVal = rawMin < 0 ? rawMin - span * 0.08 : 0;
    const maxVal = rawMax > 0 ? rawMax + span * 0.1 : 100;
    const range = maxVal - minVal || 1;

    const toX = (i: number) =>
      series.length === 1 ? padL + plotW / 2 : padL + (i / (series.length - 1)) * plotW;
    const toY = (v: number) => padT + ((maxVal - v) / range) * plotH;

    const points = series.map((item, idx) => ({
      ...item,
      x: toX(idx),
      netY: toY(item.netRevenue),
      grossY: toY(item.grossRevenue),
    }));

    const zeroY = toY(0);
    const yTickCount = 4;
    const yTicks = Array.from({ length: yTickCount + 1 }, (_, i) => {
      const value = minVal + ((maxVal - minVal) * (yTickCount - i)) / yTickCount;
      return { value, y: toY(value) };
    });

    return { viewW, viewH, padL, padR, padT, padB, plotW, plotH, points, yTicks, zeroY };
  }, [series]);

  const activePoint =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < chart.points.length
      ? chart.points[hoveredIdx]
      : null;

  const netLinePath = chart.points
    .map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.netY.toFixed(1)}`)
    .join(" ");

  const grossLinePath = chart.points
    .map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.grossY.toFixed(1)}`)
    .join(" ");

  const netAreaPath =
    chart.points.length >= 2
      ? `${netLinePath} L${chart.points[chart.points.length - 1].x.toFixed(1)},${chart.zeroY.toFixed(1)} L${chart.points[0].x.toFixed(1)},${chart.zeroY.toFixed(1)} Z`
      : "";

  const xTickIndices = useMemo(() => {
    if (series.length === 0) return [];
    if (series.length === 1) return [0];
    if (series.length <= 5) return series.map((_, i) => i);
    const mid = Math.floor((series.length - 1) / 2);
    const q1 = Math.floor((series.length - 1) / 4);
    const q3 = Math.floor(((series.length - 1) * 3) / 4);
    return [...new Set([0, q1, mid, q3, series.length - 1])];
  }, [series]);

  return (
    <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[25px] p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--rule)] pb-4">
        <div>
          <h3 className="text-lg font-bold text-[var(--ink)]">Daily Revenue Trend</h3>
          <p className="mt-1 text-xs text-[var(--muted)] tabular-nums">
            {activePoint
              ? `${formatShortDate(activePoint.date)} · Net ${formatEgp(activePoint.netRevenue)} · Gross ${formatEgp(activePoint.grossRevenue)} · ${activePoint.bookings} ${activePoint.bookings === 1 ? "booking" : "bookings"}`
              : "Hover over any day to inspect daily revenue and bookings"}
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-[var(--ink)] inline-block" />
            Net
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 border-t-2 border-dashed border-[var(--sea-blue)] inline-block" />
            Gross
          </span>
        </div>
      </div>

      {series.length === 0 ? (
        <p className="py-12 text-center text-sm text-[var(--muted)]">
          No daily points available for this date range.
        </p>
      ) : (
        <svg
          viewBox={`0 0 ${chart.viewW} ${chart.viewH}`}
          role="img"
          aria-label="Daily gross and net revenue trend chart in EGP"
          className="w-full h-auto block"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {/* Horizontal gridlines & Y-axis labels */}
          {chart.yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={chart.padL}
                y1={tick.y}
                x2={chart.viewW - chart.padR}
                y2={tick.y}
                stroke="var(--rule)"
                strokeDasharray="2 3"
                strokeWidth="1"
              />
              <text
                x={chart.padL - 8}
                y={tick.y + 3.5}
                textAnchor="end"
                fill="var(--muted)"
                fontSize="10"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {formatCompactAxis(tick.value)}
              </text>
            </g>
          ))}

          {/* Zero baseline */}
          <line
            x1={chart.padL}
            y1={chart.zeroY}
            x2={chart.viewW - chart.padR}
            y2={chart.zeroY}
            stroke="var(--rule)"
            strokeWidth="1.25"
          />

          {/* Subtle shaded area under net revenue */}
          {netAreaPath && <path d={netAreaPath} fill="var(--cloud-blue)" opacity="0.35" />}

          {/* Gross revenue dashed line */}
          {grossLinePath && (
            <path
              d={grossLinePath}
              fill="none"
              stroke="var(--sea-blue)"
              strokeWidth="1.75"
              strokeDasharray="4 3"
              strokeLinejoin="round"
            />
          )}

          {/* Net revenue solid line */}
          {netLinePath && (
            <path
              d={netLinePath}
              fill="none"
              stroke="var(--ink)"
              strokeWidth="2.25"
              strokeLinejoin="round"
            />
          )}

          {/* Single-day dot fallback */}
          {chart.points.length === 1 && (
            <circle cx={chart.points[0].x} cy={chart.points[0].netY} r="4" fill="var(--ink)" />
          )}

          {/* Active hover marker */}
          {activePoint && (
            <g>
              <line
                x1={activePoint.x}
                y1={chart.padT}
                x2={activePoint.x}
                y2={chart.viewH - chart.padB}
                stroke="var(--ink)"
                strokeWidth="1"
                strokeDasharray="2 2"
                opacity="0.45"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.grossY}
                r="3.5"
                fill="white"
                stroke="var(--sea-blue)"
                strokeWidth="2"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.netY}
                r="4"
                fill="var(--ink)"
                stroke="white"
                strokeWidth="1.5"
              />
            </g>
          )}

          {/* X-axis ticks */}
          {xTickIndices.map((idx) => {
            const pt = chart.points[idx];
            if (!pt) return null;
            return (
              <text
                key={pt.date}
                x={pt.x}
                y={chart.viewH - 10}
                textAnchor={
                  idx === 0
                    ? "start"
                    : idx === chart.points.length - 1
                      ? "end"
                      : "middle"
                }
                fill="var(--muted)"
                fontSize="10"
              >
                {formatShortDate(pt.date)}
              </text>
            );
          })}

          {/* Invisible vertical hover hit strips */}
          {chart.points.map((pt, idx) => {
            const step = chart.points.length > 1 ? chart.plotW / (chart.points.length - 1) : chart.plotW;
            const stripX = Math.max(chart.padL, pt.x - step / 2);
            const stripW = Math.min(chart.viewW - chart.padR - stripX, step);
            return (
              <rect
                key={`hit-${pt.date}`}
                x={stripX}
                y={chart.padT}
                width={Math.max(4, stripW)}
                height={chart.plotH}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(idx)}
              />
            );
          })}
        </svg>
      )}
    </div>
  );
}

export function AdminAnalyticsTab({
  analytics,
  loading,
  filters,
  onChangeFilters,
  onPageChange,
}: {
  analytics: AdminAnalyticsResponse | null;
  loading: boolean;
  filters: AdminAnalyticsFilters;
  onChangeFilters: (next: AdminAnalyticsFilters) => void;
  onPageChange: (nextPage: number) => void;
}) {
  const activePresetDays = useMemo(() => {
    for (const preset of PERIOD_PRESETS) {
      const range = getAnalyticsPresetRange(preset.days);
      if (range.from === filters.from && range.to === filters.to) {
        return preset.days;
      }
    }
    return null;
  }, [filters.from, filters.to]);

  const summary = analytics?.summary;
  const byProvider = analytics?.byProvider;

  return (
    <section className="space-y-8">
      {/* Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-[var(--ink)]">
            <ChartIcon className="w-5 h-5" />
            <h2 className="text-2xl font-bold tracking-tight">Revenue &amp; Bookings</h2>
          </div>
          <p className="text-sm text-[var(--muted)] tabular-nums">
            {analytics
              ? `${dateLabel(analytics.period.from)} to ${dateLabel(analytics.period.to)} · Settled amounts in EGP`
              : "Settled payments, refunds, and provider performance in EGP"}
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {/* Period presets */}
          <div className="flex items-center gap-1.5" role="group" aria-label="Date range presets">
            {PERIOD_PRESETS.map((preset) => {
              const active = activePresetDays === preset.days;
              return (
                <button
                  key={preset.days}
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      ...getAnalyticsPresetRange(preset.days),
                    })
                  }
                  className={cn(
                    "h-10 px-4 rounded-full text-xs font-semibold border transition-colors cursor-pointer",
                    active
                      ? "bg-[var(--ink)] border-[var(--ink)] text-white"
                      : "bg-white border-[var(--rule)] text-[var(--ink)] hover:border-[var(--ink)]"
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Custom date pickers */}
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="min-w-[178px]">
              <label
                htmlFor="analytics-date-from"
                className="block text-xs font-medium text-[var(--muted)] mb-1"
              >
                From (UTC)
              </label>
              <EditorialDatePicker
                id="analytics-date-from"
                allowPastDates
                label="From"
                placeholder="Start date"
                value={filters.from}
                onChange={(val) =>
                  onChangeFilters({
                    ...filters,
                    from: val,
                    ...(filters.to && val && val > filters.to ? { to: val } : {}),
                  })
                }
              />
            </div>
            <div className="min-w-[178px]">
              <label
                htmlFor="analytics-date-to"
                className="block text-xs font-medium text-[var(--muted)] mb-1"
              >
                To (UTC)
              </label>
              <EditorialDatePicker
                id="analytics-date-to"
                allowPastDates
                label="To"
                placeholder="End date"
                value={filters.to}
                minDate={filters.from || undefined}
                onChange={(val) => onChangeFilters({ ...filters, to: val })}
              />
            </div>
          </div>

          {/* Provider type segmented control */}
          <div
            role="group"
            aria-label="Provider type filter"
            className="inline-flex h-10 border border-[var(--rule)] bg-white p-0.5"
          >
            {PROVIDER_SEGMENTS.map((seg) => {
              const active = filters.providerType === seg.value;
              return (
                <button
                  key={seg.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeFilters({ ...filters, providerType: seg.value })}
                  className={cn(
                    "px-3.5 text-xs font-semibold transition-colors cursor-pointer",
                    active
                      ? "bg-[var(--ink)] text-white"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  )}
                >
                  {seg.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Loading skeleton on initial fetch */}
      {loading && !analytics ? (
        <div className="space-y-6 animate-pulse">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {["a", "b", "c", "d"].map((k) => (
              <div key={k} className="h-28 bg-[var(--panel-gray)]" />
            ))}
          </div>
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="h-72 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
            <div className="h-72 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
          </div>
        </div>
      ) : (
        <div className={cn("space-y-8 transition-opacity", loading && "opacity-60")}>
          {/* 4 KPI cards in EGP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[var(--rule)] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[var(--rule)]">
            <div className="p-5 sm:p-6">
              <p className="text-xs font-medium text-[var(--muted)]">Net Revenue</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
                {formatEgp(summary?.netRevenue ?? 0)}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">After settled refunds</p>
            </div>
            <div className="p-5 sm:p-6">
              <p className="text-xs font-medium text-[var(--muted)]">Gross Revenue</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
                {formatEgp(summary?.grossRevenue ?? 0)}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">Succeeded payments</p>
            </div>
            <div className="p-5 sm:p-6">
              <p className="text-xs font-medium text-[var(--muted)]">Refunded</p>
              <p
                className={cn(
                  "mt-2 text-2xl sm:text-3xl font-bold tracking-tight tabular-nums",
                  (summary?.refundedAmount ?? 0) > 0
                    ? "text-[var(--status-alert)]"
                    : "text-[var(--ink)]"
                )}
              >
                {formatEgp(summary?.refundedAmount ?? 0)}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">Completed customer refunds</p>
            </div>
            <div className="p-5 sm:p-6">
              <p className="text-xs font-medium text-[var(--muted)]">Total Bookings</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
                {(summary?.totalBookings ?? 0).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)] tabular-nums">
                {(summary?.confirmedBookings ?? 0).toLocaleString()} confirmed ·{" "}
                {(summary?.cancelledBookings ?? 0).toLocaleString()} cancelled
              </p>
            </div>
          </div>

          {/* Responsive SVG Charts */}
          <div className="grid lg:grid-cols-2 gap-8">
            <ProviderRevenueBarChart rows={byProvider?.items ?? []} />
            <DailyRevenueTrendChart series={analytics?.timeSeries ?? []} />
          </div>

          {/* Paginated Provider Breakdown Table */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[var(--ink)]">Provider Breakdown</h3>
              <span className="text-xs text-[var(--muted)] tabular-nums">
                {(byProvider?.total ?? 0).toLocaleString()}{" "}
                {(byProvider?.total ?? 0) === 1 ? "provider" : "providers"}
              </span>
            </div>

            <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[25px] overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--rule)] bg-[var(--panel-gray)]/40 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                    <th className="py-3.5 px-5">Provider</th>
                    <th className="py-3.5 px-4">Type</th>
                    <th className="py-3.5 px-4 text-right">Bookings</th>
                    <th className="py-3.5 px-4 text-right">Confirmed</th>
                    <th className="py-3.5 px-4 text-right">Cancelled</th>
                    <th className="py-3.5 px-4 text-right">Gross (EGP)</th>
                    <th className="py-3.5 px-4 text-right">Refunded (EGP)</th>
                    <th className="py-3.5 px-5 text-right">Net (EGP)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rule)]">
                  {(byProvider?.items ?? []).map((row) => (
                    <tr
                      key={`${row.providerType}-${row.providerId}`}
                      className="hover:bg-[var(--panel-gray)]/25 transition-colors"
                    >
                      <td className="py-4 px-5">
                        <strong className="block font-semibold text-[var(--ink)]">
                          {row.providerName}
                        </strong>
                        {row.code && (
                          <span className="text-xs text-[var(--muted)]">{row.code}</span>
                        )}
                      </td>
                      <td className="py-4 px-4 capitalize text-[var(--muted)]">
                        {row.providerType}
                      </td>
                      <td className="py-4 px-4 text-right text-[var(--ink)]">
                        {row.totalBookings.toLocaleString()}
                      </td>
                      <td className="py-4 px-4 text-right text-[var(--status-confirmed)] font-medium">
                        {row.confirmedBookings.toLocaleString()}
                      </td>
                      <td className="py-4 px-4 text-right text-[var(--muted)]">
                        {row.cancelledBookings.toLocaleString()}
                      </td>
                      <td className="py-4 px-4 text-right text-[var(--ink)]">
                        {formatEgp(row.grossRevenue)}
                      </td>
                      <td className="py-4 px-4 text-right text-[var(--status-alert)]">
                        {row.refundedAmount > 0 ? formatEgp(row.refundedAmount) : "—"}
                      </td>
                      <td
                        className={cn(
                          "py-4 px-5 text-right font-bold",
                          row.netRevenue < 0 ? "text-[var(--status-alert)]" : "text-[var(--ink)]"
                        )}
                      >
                        {formatEgp(row.netRevenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {(byProvider?.items ?? []).length === 0 && (
                <p className="py-12 text-center text-sm text-[var(--muted)]">
                  No providers had bookings or settled revenue in this period.
                </p>
              )}
            </div>

            {byProvider && (
              <PaginationControls
                currentPage={byProvider.page}
                totalPages={byProvider.totalPages}
                totalItems={byProvider.total}
                pageSize={10}
                itemLabel="providers"
                onPageChange={onPageChange}
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
