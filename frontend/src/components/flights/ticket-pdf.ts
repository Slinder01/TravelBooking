import {
  PDFDocument,
  PDFFont,
  PDFPage,
  RGB,
  StandardFonts,
  rgb,
} from "pdf-lib";
import { OFFICIAL_AIRPORTS } from "@/lib/airports-data";
import type { ETicketCardProps } from "./e-ticket-card";

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN_X = 40;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 515

// Voya Editorial Palette (calibrated for crisp screen & print output)
const COLORS = {
  midnight: rgb(0.082, 0.086, 0.137), // #151623
  ink: rgb(0.0, 0.051, 0.063), // #000d10
  terracotta: rgb(0.737, 0.443, 0.333), // #bc7155
  terracottaBg: rgb(0.976, 0.945, 0.933), // #f9f1ee
  cloudBlue: rgb(0.827, 0.89, 0.949), // #d3e3f2
  confirmed: rgb(0.122, 0.306, 0.275), // #1f4e46
  confirmedBg: rgb(0.918, 0.949, 0.941), // #eaf2f0
  muted: rgb(0.43, 0.44, 0.48), // #6e707a (high-contrast print muted)
  softMuted: rgb(0.62, 0.65, 0.71), // muted text on dark midnight
  rule: rgb(0.835, 0.827, 0.831), // #d5d3d4
  lightRule: rgb(0.9, 0.905, 0.915),
  panel: rgb(0.965, 0.969, 0.976), // #f6f7f9
  zebra: rgb(0.982, 0.984, 0.988),
  white: rgb(1, 1, 1),
};

const HEX_BY_RGB = new Map<RGB, string>([
  [COLORS.midnight, "#151623"],
  [COLORS.ink, "#000d10"],
  [COLORS.terracotta, "#bc7155"],
  [COLORS.confirmed, "#1f4e46"],
  [COLORS.muted, "#6e707a"],
  [COLORS.softMuted, "#9ea6b5"],
  [COLORS.cloudBlue, "#d3e3f2"],
  [COLORS.white, "#ffffff"],
]);

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  mono: PDFFont;
  monoBold: PDFFont;
}

interface ResolvedAirportMeta {
  city: string;
  airportName: string;
}

function resolveAirportMeta(iata: string, explicitCity?: string): ResolvedAirportMeta {
  const normalized = (iata || "").trim().toUpperCase();
  const match = OFFICIAL_AIRPORTS.find((a) => a.iataCode === normalized);
  return {
    city: explicitCity?.trim() || match?.city || "",
    airportName: match?.name || "",
  };
}

function formatReadableDate(dateStr: string): string {
  const clean = (dateStr || "").trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(clean);
  if (!match) return clean || "-";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(dt.getTime())) return clean;
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

function formatCabinLabel(cabin: string): string {
  if (!cabin) return "Economy";
  return cabin
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function isWinAnsiSafe(text: string): boolean {
  return /^[\x20-\x7e\xA0-\xFF]*$/.test(text);
}

/**
 * Draws text with WinAnsi precision and automatic high-DPI canvas fallback for
 * Unicode names (Arabic, CJK, extended Latin, etc.).
 */
async function drawTextSafe(
  pdf: PDFDocument,
  page: PDFPage,
  text: string,
  opts: {
    x: number;
    y: number;
    size: number;
    font: PDFFont;
    color?: RGB;
    maxWidth?: number;
    align?: "left" | "center" | "right";
    bold?: boolean;
    mono?: boolean;
  }
) {
  const safeText = (text ?? "").toString();
  if (!safeText) return;

  const color = opts.color ?? COLORS.ink;
  const align = opts.align ?? "left";
  const maxWidth = opts.maxWidth ?? CONTENT_W;

  if (isWinAnsiSafe(safeText)) {
    const rawW = opts.font.widthOfTextAtSize(safeText, opts.size);
    const fitSize = rawW > maxWidth && rawW > 0 ? opts.size * (maxWidth / rawW) : opts.size;
    const finalW = opts.font.widthOfTextAtSize(safeText, fitSize);

    let drawX = opts.x;
    if (align === "right") drawX = opts.x - finalW;
    else if (align === "center") drawX = opts.x - finalW / 2;

    page.drawText(safeText, {
      x: drawX,
      y: opts.y,
      font: opts.font,
      size: fitSize,
      color,
    });
    return;
  }

  // High-DPI browser canvas fallback for non-WinAnsi Unicode characters
  if (typeof document === "undefined") return;
  const scale = 3;
  const canvasW = Math.max(24, Math.ceil(maxWidth));
  const canvasH = Math.max(16, Math.ceil(opts.size * 2.1));
  const canvas = document.createElement("canvas");
  canvas.width = canvasW * scale;
  canvas.height = canvasH * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.scale(scale, scale);
  const weight = opts.bold ? "700" : "400";
  const family = opts.mono
    ? '"Courier New", monospace'
    : 'system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.font = `${weight} ${opts.size}px ${family}`;
  ctx.fillStyle = HEX_BY_RGB.get(color) ?? "#000d10";
  ctx.textBaseline = "alphabetic";

  let textX = 0;
  if (align === "right") {
    ctx.textAlign = "right";
    textX = canvasW;
  } else if (align === "center") {
    ctx.textAlign = "center";
    textX = canvasW / 2;
  } else {
    ctx.textAlign = "left";
  }

  const baselineY = opts.size * 1.45;
  ctx.fillText(safeText, textX, baselineY, canvasW);

  const image = await pdf.embedPng(canvas.toDataURL("image/png"));
  let imgX = opts.x;
  if (align === "right") imgX = opts.x - canvasW;
  else if (align === "center") imgX = opts.x - canvasW / 2;

  page.drawImage(image, {
    x: imgX,
    y: opts.y - (canvasH - baselineY),
    width: canvasW,
    height: canvasH,
  });
}

function drawDashedLine(
  page: PDFPage,
  x1: number,
  y: number,
  x2: number,
  color: RGB,
  thickness = 0.8,
  dash = 4,
  gap = 3
) {
  let cursor = x1;
  while (cursor < x2) {
    const end = Math.min(cursor + dash, x2);
    page.drawLine({
      start: { x: cursor, y },
      end: { x: end, y },
      thickness,
      color,
    });
    cursor = end + gap;
  }
}

/**
 * Draws a crisp right-pointing vector airplane silhouette centered on (cx, cy).
 */
function drawAirplaneGlyph(page: PDFPage, cx: number, cy: number, color: RGB) {
  // Clean symmetrical vector airplane in 18x18 coordinates, pointed right (+X)
  const path =
    "M 16 9 C 16 8.35 15.1 7.9 13.7 7.9 L 10.6 7.9 L 7.1 2.2 L 5.4 2.2 L 7.2 7.9 L 3.8 7.9 L 2.2 5.7 L 1.0 5.7 L 1.9 9 L 1.0 12.3 L 2.2 12.3 L 3.8 10.1 L 7.2 10.1 L 5.4 15.8 L 7.1 15.8 L 10.6 10.1 L 13.7 10.1 C 15.1 10.1 16 9.65 16 9 Z";
  page.drawSvgPath(path, {
    x: cx - 8.5,
    y: cy + 9,
    scale: 1,
    color,
  });
}

/**
 * Draws a crisp deterministic vector barcode derived from the booking reference
 * and e-ticket code (100% vector rectangles, razor-sharp at any print zoom).
 */
function drawVectorBarcode(
  page: PDFPage,
  payload: string,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const seedStr = payload || "VOYA-ETICKET";
  // Code-128 style quiet framing bars + deterministic weighted module stream
  const weights: number[] = [2, 1, 1, 2, 1, 4]; // start guard

  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
    const v = (seedStr.charCodeAt(i) * 37 + (h & 0xff)) % 64;
    // Emit 3 bar/space pairs per character (sum = 9..11 modules)
    weights.push(
      1 + (v & 3),
      1 + ((v >> 2) & 1),
      1 + ((v >> 3) & 2),
      1 + ((v >> 4) & 1),
      1 + ((v >> 5) & 1),
      1 + (i % 2)
    );
  }
  // Ensure visually dense bar array even for short codes
  while (weights.length < 78) {
    h = Math.imul(h ^ 0x9e3779b9, 2654435761) >>> 0;
    weights.push(1 + (h & 2), 1 + ((h >> 3) & 1));
  }
  weights.push(2, 3, 1, 1, 1, 2); // stop guard

  const totalUnits = weights.reduce((sum, w) => sum + w, 0);
  const unitW = width / totalUnits;

  let cursor = x;
  for (let i = 0; i < weights.length; i += 1) {
    const segW = weights[i] * unitW;
    if (i % 2 === 0) {
      page.drawRectangle({
        x: cursor,
        y,
        width: Math.max(0.55, segW),
        height,
        color: COLORS.ink,
      });
    }
    cursor += segW;
  }
}

async function drawTopHeader(
  pdf: PDFDocument,
  page: PDFPage,
  fonts: Fonts,
  ticket: ETicketCardProps
): Promise<number> {
  const headerH = 104;
  const headerBottom = PAGE_H - headerH;

  // Full-bleed Midnight header band
  page.drawRectangle({
    x: 0,
    y: headerBottom,
    width: PAGE_W,
    height: headerH,
    color: COLORS.midnight,
  });

  // Signature Terracotta accent strip at the top edge
  page.drawRectangle({
    x: 0,
    y: PAGE_H - 3.5,
    width: PAGE_W,
    height: 3.5,
    color: COLORS.terracotta,
  });

  // Left: VOYA brand mark & document title
  page.drawText("VOYA", {
    x: MARGIN_X,
    y: PAGE_H - 42,
    font: fonts.bold,
    size: 21,
    color: COLORS.white,
  });

  page.drawLine({
    start: { x: MARGIN_X + 68, y: PAGE_H - 44 },
    end: { x: MARGIN_X + 68, y: PAGE_H - 25 },
    thickness: 0.9,
    color: COLORS.softMuted,
  });

  page.drawText("ELECTRONIC TICKET", {
    x: MARGIN_X + 78,
    y: PAGE_H - 34,
    font: fonts.bold,
    size: 8.5,
    color: COLORS.cloudBlue,
  });
  page.drawText("ITINERARY & BOARDING SUMMARY", {
    x: MARGIN_X + 78,
    y: PAGE_H - 45,
    font: fonts.regular,
    size: 7.5,
    color: COLORS.softMuted,
  });

  // Airline name + Confirmed pill
  await drawTextSafe(pdf, page, ticket.airlineName || "Premier Carrier", {
    x: MARGIN_X,
    y: headerBottom + 20,
    size: 11,
    font: fonts.bold,
    color: COLORS.white,
    maxWidth: 220,
    bold: true,
  });

  const airlineTextW = isWinAnsiSafe(ticket.airlineName || "")
    ? Math.min(220, fonts.bold.widthOfTextAtSize(ticket.airlineName || "Premier Carrier", 11))
    : 140;
  const confirmedLabel = "CONFIRMED";
  const confirmedW = fonts.bold.widthOfTextAtSize(confirmedLabel, 7.5);
  const badgeW = confirmedW + 18;
  const badgeX = MARGIN_X + airlineTextW + 12;
  const badgeY = headerBottom + 17;
  page.drawRectangle({
    x: badgeX,
    y: badgeY,
    width: badgeW,
    height: 15,
    color: COLORS.confirmed,
  });
  page.drawText(confirmedLabel, {
    x: badgeX + (badgeW - confirmedW) / 2,
    y: badgeY + 4.8,
    font: fonts.bold,
    size: 7.5,
    color: COLORS.white,
  });

  // Right: Booking Reference architectural box
  const refBoxW = 166;
  const refBoxH = 54;
  const refBoxX = PAGE_W - MARGIN_X - refBoxW;
  const refBoxY = headerBottom + 22;

  page.drawRectangle({
    x: refBoxX,
    y: refBoxY,
    width: refBoxW,
    height: refBoxH,
    color: rgb(0.118, 0.125, 0.192),
    borderColor: rgb(0.24, 0.255, 0.34),
    borderWidth: 0.9,
  });

  page.drawText("BOOKING REFERENCE", {
    x: refBoxX + 12,
    y: refBoxY + 37,
    font: fonts.bold,
    size: 7,
    color: COLORS.softMuted,
  });

  await drawTextSafe(pdf, page, ticket.bookingReference, {
    x: refBoxX + 12,
    y: refBoxY + 15,
    size: 14,
    font: fonts.monoBold,
    color: COLORS.cloudBlue,
    maxWidth: refBoxW - 24,
    bold: true,
    mono: true,
  });

  // Secondary Metadata Verification Strip directly under header
  const metaH = 38;
  const metaBottom = headerBottom - metaH;

  page.drawRectangle({
    x: 0,
    y: metaBottom,
    width: PAGE_W,
    height: metaH,
    color: COLORS.panel,
  });
  page.drawLine({
    start: { x: 0, y: metaBottom },
    end: { x: PAGE_W, y: metaBottom },
    thickness: 0.9,
    color: COLORS.rule,
  });

  const cols = [
    {
      x: MARGIN_X,
      label: "E-TICKET NUMBER",
      value: ticket.eTicketCode,
      mono: true,
      maxW: 190,
    },
    {
      x: MARGIN_X + 205,
      label: "JOURNEY",
      value: ticket.returnFlight ? "Round-Trip" : "One-Way",
      mono: false,
      maxW: 90,
    },
    {
      x: MARGIN_X + 305,
      label: "TRAVELERS",
      value: `${ticket.passengers.length} ${
        ticket.passengers.length === 1 ? "Passenger" : "Passengers"
      }`,
      mono: false,
      maxW: 95,
    },
    {
      x: MARGIN_X + 412,
      label: "CABIN",
      value:
        ticket.returnFlight?.cabinClass &&
        ticket.returnFlight.cabinClass.toLowerCase() !== ticket.cabinClass.toLowerCase()
          ? `${formatCabinLabel(ticket.cabinClass)} / ${formatCabinLabel(
              ticket.returnFlight.cabinClass
            )}`
          : formatCabinLabel(ticket.cabinClass),
      mono: false,
      maxW: 103,
    },
  ];

  for (const col of cols) {
    page.drawText(col.label, {
      x: col.x,
      y: metaBottom + 23,
      font: fonts.bold,
      size: 6.8,
      color: COLORS.muted,
    });
    await drawTextSafe(pdf, page, col.value, {
      x: col.x,
      y: metaBottom + 10,
      size: col.mono ? 9.5 : 9.5,
      font: col.mono ? fonts.monoBold : fonts.bold,
      color: COLORS.ink,
      maxWidth: col.maxW,
      bold: true,
      mono: col.mono,
    });
  }

  return metaBottom - 20;
}

interface FlightLegRenderData {
  tag: string;
  accent: RGB;
  airlineName: string;
  flightNumber: string;
  originIata: string;
  originCity?: string;
  destinationIata: string;
  destinationCity?: string;
  departureDate: string;
  departureTime: string;
  arrivalTime: string;
  cabinClass: string;
}

async function drawFlightLegCard(
  pdf: PDFDocument,
  page: PDFPage,
  fonts: Fonts,
  leg: FlightLegRenderData,
  topY: number
): Promise<number> {
  const cardH = 114;
  const cardBottom = topY - cardH;
  const stripH = 26;
  const stripBottom = topY - stripH;

  // Outer card frame
  page.drawRectangle({
    x: MARGIN_X,
    y: cardBottom,
    width: CONTENT_W,
    height: cardH,
    color: COLORS.white,
    borderColor: COLORS.rule,
    borderWidth: 0.9,
  });

  // Top leg metadata strip
  page.drawRectangle({
    x: MARGIN_X + 0.5,
    y: stripBottom,
    width: CONTENT_W - 1,
    height: stripH - 0.5,
    color: COLORS.panel,
  });
  page.drawLine({
    start: { x: MARGIN_X, y: stripBottom },
    end: { x: MARGIN_X + CONTENT_W, y: stripBottom },
    thickness: 0.75,
    color: COLORS.rule,
  });

  // Left directional accent spine
  page.drawRectangle({
    x: MARGIN_X,
    y: cardBottom,
    width: 3.5,
    height: cardH,
    color: leg.accent,
  });

  // Top strip content: Leg tag + Airline + Flight number (left) | Date + Cabin (right)
  page.drawText(leg.tag, {
    x: MARGIN_X + 14,
    y: stripBottom + 9.5,
    font: fonts.bold,
    size: 7.5,
    color: leg.accent,
  });

  const tagW = fonts.bold.widthOfTextAtSize(leg.tag, 7.5);
  const flightHeader = `${leg.airlineName}  ·  ${leg.flightNumber}`;
  await drawTextSafe(pdf, page, flightHeader, {
    x: MARGIN_X + 14 + tagW + 12,
    y: stripBottom + 9,
    size: 8.8,
    font: fonts.bold,
    color: COLORS.ink,
    maxWidth: 230,
    bold: true,
  });

  const rightMeta = `${formatReadableDate(leg.departureDate)}   ·   ${formatCabinLabel(
    leg.cabinClass
  )}`;
  await drawTextSafe(pdf, page, rightMeta, {
    x: MARGIN_X + CONTENT_W - 14,
    y: stripBottom + 9,
    size: 8.2,
    font: fonts.regular,
    color: COLORS.muted,
    maxWidth: 210,
    align: "right",
  });

  // Main Route Elevation Grid
  const originMeta = resolveAirportMeta(leg.originIata, leg.originCity);
  const destMeta = resolveAirportMeta(leg.destinationIata, leg.destinationCity);

  const innerLeft = MARGIN_X + 16;
  const innerRight = MARGIN_X + CONTENT_W - 16;
  const iataY = cardBottom + 47;
  const cityY = cardBottom + 32;
  const timeY = cardBottom + 13;

  // Origin block
  page.drawText(leg.originIata, {
    x: innerLeft,
    y: iataY,
    font: fonts.bold,
    size: 26,
    color: COLORS.ink,
  });

  const originSub = originMeta.airportName
    ? `${originMeta.city} · ${originMeta.airportName}`
    : originMeta.city;
  if (originSub) {
    await drawTextSafe(pdf, page, originSub, {
      x: innerLeft,
      y: cityY,
      size: 7.8,
      font: fonts.regular,
      color: COLORS.muted,
      maxWidth: 182,
    });
  }

  page.drawText(leg.departureTime || "--:--", {
    x: innerLeft,
    y: timeY,
    font: fonts.bold,
    size: 13.5,
    color: COLORS.ink,
  });
  const depW = fonts.bold.widthOfTextAtSize(leg.departureTime || "--:--", 13.5);
  page.drawText("DEPARTURE", {
    x: innerLeft + depW + 7,
    y: timeY + 2,
    font: fonts.bold,
    size: 6.5,
    color: COLORS.muted,
  });

  // Destination block (right-aligned)
  const destIataW = fonts.bold.widthOfTextAtSize(leg.destinationIata, 26);
  page.drawText(leg.destinationIata, {
    x: innerRight - destIataW,
    y: iataY,
    font: fonts.bold,
    size: 26,
    color: COLORS.ink,
  });

  const destSub = destMeta.airportName
    ? `${destMeta.city} · ${destMeta.airportName}`
    : destMeta.city;
  if (destSub) {
    await drawTextSafe(pdf, page, destSub, {
      x: innerRight,
      y: cityY,
      size: 7.8,
      font: fonts.regular,
      color: COLORS.muted,
      maxWidth: 182,
      align: "right",
    });
  }

  const arrText = leg.arrivalTime || "--:--";
  const arrW = fonts.bold.widthOfTextAtSize(arrText, 13.5);
  page.drawText(arrText, {
    x: innerRight - arrW,
    y: timeY,
    font: fonts.bold,
    size: 13.5,
    color: COLORS.ink,
  });
  const arrTagW = fonts.bold.widthOfTextAtSize("ARRIVAL", 6.5);
  page.drawText("ARRIVAL", {
    x: innerRight - arrW - arrTagW - 7,
    y: timeY + 2,
    font: fonts.bold,
    size: 6.5,
    color: COLORS.muted,
  });

  // Center Vector Flight Trajectory
  const trackY = cardBottom + 54;
  const trackLeft = MARGIN_X + 188;
  const trackRight = MARGIN_X + CONTENT_W - 188;
  const trackCx = (trackLeft + trackRight) / 2;

  // Origin ring node
  page.drawCircle({
    x: trackLeft,
    y: trackY,
    size: 3,
    color: COLORS.white,
    borderColor: COLORS.ink,
    borderWidth: 1.2,
  });

  // Dashed trajectory lines flanking the center airplane glyph
  drawDashedLine(page, trackLeft + 6, trackY, trackCx - 14, COLORS.rule, 0.9, 3.5, 3);
  drawDashedLine(page, trackCx + 14, trackY, trackRight - 6, COLORS.rule, 0.9, 3.5, 3);

  // Center vector airplane silhouette
  drawAirplaneGlyph(page, trackCx, trackY, leg.accent);

  // Destination solid node
  page.drawCircle({
    x: trackRight,
    y: trackY,
    size: 3,
    color: leg.accent,
  });

  // Flight number pill beneath trajectory
  const pillW = Math.max(54, fonts.monoBold.widthOfTextAtSize(leg.flightNumber, 8) + 16);
  const pillX = trackCx - pillW / 2;
  const pillY = cardBottom + 27;
  page.drawRectangle({
    x: pillX,
    y: pillY,
    width: pillW,
    height: 15,
    color: COLORS.panel,
    borderColor: COLORS.rule,
    borderWidth: 0.7,
  });
  await drawTextSafe(pdf, page, leg.flightNumber, {
    x: trackCx,
    y: pillY + 4.5,
    size: 8,
    font: fonts.monoBold,
    color: COLORS.ink,
    maxWidth: pillW - 6,
    align: "center",
    bold: true,
    mono: true,
  });

  return cardBottom - 12;
}

function drawBaggageGrid(
  page: PDFPage,
  fonts: Fonts,
  baggage: ETicketCardProps["baggageAllowance"],
  topY: number
): number {
  const sectionLabelY = topY - 4;
  page.drawText("BAGGAGE ALLOWANCE", {
    x: MARGIN_X,
    y: sectionLabelY,
    font: fonts.bold,
    size: 7.5,
    color: COLORS.muted,
  });

  const boxH = 48;
  const boxTop = sectionLabelY - 8;
  const boxBottom = boxTop - boxH;
  const gap = 10;
  const boxW = (CONTENT_W - gap * 2) / 3;

  const extraKg = baggage.extraBaggageKg ?? 0;
  const extraBags = baggage.extraBagsCount ?? 0;
  const totalCheckedKg = baggage.checkedBagAllowanceKg + extraKg;

  const tiles = [
    {
      label: "CABIN CARRY-ON",
      value: `${baggage.cabinBagAllowanceKg} kg`,
      sub: "Included per traveler",
      accent: false,
    },
    {
      label: "CHECKED BAGGAGE",
      value: `${totalCheckedKg} kg`,
      sub:
        extraKg > 0
          ? `${baggage.checkedBagAllowanceKg} kg base + ${extraKg} kg extra`
          : "Included per traveler",
      accent: false,
    },
    {
      label: "EXTRA BAGGAGE",
      value:
        extraBags > 0
          ? `+${extraBags} ${extraBags === 1 ? "bag" : "bags"}`
          : extraKg > 0
          ? `+${extraKg} kg`
          : "None added",
      sub:
        extraBags > 0 || extraKg > 0
          ? "Pre-paid on this booking"
          : "Standard fare allowance",
      accent: extraBags > 0 || extraKg > 0,
    },
  ];

  tiles.forEach((tile, idx) => {
    const bx = MARGIN_X + idx * (boxW + gap);
    page.drawRectangle({
      x: bx,
      y: boxBottom,
      width: boxW,
      height: boxH,
      color: tile.accent ? COLORS.terracottaBg : COLORS.panel,
      borderColor: tile.accent ? COLORS.terracotta : COLORS.rule,
      borderWidth: 0.8,
    });

    page.drawText(tile.label, {
      x: bx + 11,
      y: boxTop - 13,
      font: fonts.bold,
      size: 6.5,
      color: tile.accent ? COLORS.terracotta : COLORS.muted,
    });

    page.drawText(tile.value, {
      x: bx + 11,
      y: boxBottom + 18,
      font: fonts.bold,
      size: 13,
      color: tile.accent ? COLORS.terracotta : COLORS.ink,
    });

    page.drawText(tile.sub, {
      x: bx + 11,
      y: boxBottom + 7,
      font: fonts.regular,
      size: 7,
      color: COLORS.muted,
    });
  });

  return boxBottom - 20;
}

async function drawManifestHeader(
  page: PDFPage,
  fonts: Fonts,
  topY: number,
  passengerCount: number,
  continued = false
): Promise<number> {
  const titleY = topY - 4;
  page.drawText(
    continued ? "PASSENGER MANIFEST (CONTINUED)" : "PASSENGER MANIFEST & SEAT ASSIGNMENTS",
    {
      x: MARGIN_X,
      y: titleY,
      font: fonts.bold,
      size: 7.5,
      color: COLORS.muted,
    }
  );

  const countText = `${passengerCount} ${passengerCount === 1 ? "Traveler" : "Travelers"}`;
  const countW = fonts.bold.widthOfTextAtSize(countText, 7.5);
  page.drawText(countText, {
    x: MARGIN_X + CONTENT_W - countW,
    y: titleY,
    font: fonts.bold,
    size: 7.5,
    color: COLORS.ink,
  });

  const headH = 22;
  const headBottom = titleY - 8 - headH;

  page.drawRectangle({
    x: MARGIN_X,
    y: headBottom,
    width: CONTENT_W,
    height: headH,
    color: COLORS.midnight,
  });

  const headers = [
    { label: "#", x: MARGIN_X + 10 },
    { label: "PASSENGER", x: MARGIN_X + 32 },
    { label: "TYPE", x: MARGIN_X + 225 },
    { label: "PASSPORT", x: MARGIN_X + 286 },
    { label: "SEAT", x: MARGIN_X + 382 },
    { label: "EXTRA BAG", x: MARGIN_X + 452 },
  ];

  for (const h of headers) {
    page.drawText(h.label, {
      x: h.x,
      y: headBottom + 7.5,
      font: fonts.bold,
      size: 6.8,
      color: COLORS.cloudBlue,
    });
  }

  return headBottom;
}

async function drawPassengerTable(
  pdf: PDFDocument,
  initialPage: PDFPage,
  fonts: Fonts,
  ticket: ETicketCardProps,
  startY: number,
  stubReservedHeight: number
): Promise<{ page: PDFPage; cursorY: number }> {
  let page = initialPage;
  const rowH = 26;
  const minYWithStub = 46 + stubReservedHeight;

  let cursorY = await drawManifestHeader(
    page,
    fonts,
    startY,
    ticket.passengers.length,
    false
  );

  for (let i = 0; i < ticket.passengers.length; i += 1) {
    // Check if remaining rows + boarding stub fit; if not, spill cleanly onto a continuation page
    const isLast = i === ticket.passengers.length - 1;
    const requiredFloor = isLast ? minYWithStub : 60;
    if (cursorY - rowH < requiredFloor) {
      page = pdf.addPage([PAGE_W, PAGE_H]);
      page.drawRectangle({
        x: 0,
        y: PAGE_H - 3.5,
        width: PAGE_W,
        height: 3.5,
        color: COLORS.terracotta,
      });
      cursorY = await drawManifestHeader(
        page,
        fonts,
        PAGE_H - 42,
        ticket.passengers.length,
        true
      );
    }

    const rowBottom = cursorY - rowH;
    const p = ticket.passengers[i];
    const rowFill = i % 2 === 0 ? COLORS.white : COLORS.zebra;

    page.drawRectangle({
      x: MARGIN_X,
      y: rowBottom,
      width: CONTENT_W,
      height: rowH,
      color: rowFill,
    });
    // Left & right table framing hairlines
    page.drawLine({
      start: { x: MARGIN_X, y: cursorY },
      end: { x: MARGIN_X, y: rowBottom },
      thickness: 0.75,
      color: COLORS.rule,
    });
    page.drawLine({
      start: { x: MARGIN_X + CONTENT_W, y: cursorY },
      end: { x: MARGIN_X + CONTENT_W, y: rowBottom },
      thickness: 0.75,
      color: COLORS.rule,
    });
    page.drawLine({
      start: { x: MARGIN_X, y: rowBottom },
      end: { x: MARGIN_X + CONTENT_W, y: rowBottom },
      thickness: isLast ? 0.9 : 0.6,
      color: isLast ? COLORS.rule : COLORS.lightRule,
    });

    const textY = rowBottom + 9.5;

    // Row index
    page.drawText(String(i + 1).padStart(2, "0"), {
      x: MARGIN_X + 10,
      y: textY,
      font: fonts.mono,
      size: 8.5,
      color: COLORS.muted,
    });

    // Full name
    const fullName = `${p.firstName} ${p.lastName}`.trim() || `Traveler ${i + 1}`;
    await drawTextSafe(pdf, page, fullName, {
      x: MARGIN_X + 32,
      y: textY,
      size: 9.2,
      font: fonts.bold,
      color: COLORS.ink,
      maxWidth: 186,
      bold: true,
    });

    // Passenger type pill
    const typeLabel =
      p.passengerType === "infant"
        ? "INFANT"
        : p.passengerType === "child"
        ? "CHILD"
        : "ADULT";
    page.drawRectangle({
      x: MARGIN_X + 225,
      y: rowBottom + 6.5,
      width: 44,
      height: 13,
      color: COLORS.panel,
      borderColor: COLORS.rule,
      borderWidth: 0.6,
    });
    await drawTextSafe(pdf, page, typeLabel, {
      x: MARGIN_X + 247,
      y: rowBottom + 10.5,
      size: 6.5,
      font: fonts.bold,
      color: COLORS.muted,
      maxWidth: 40,
      align: "center",
      bold: true,
    });

    // Passport number
    await drawTextSafe(pdf, page, p.passportNumber || "-", {
      x: MARGIN_X + 286,
      y: textY,
      size: 8.5,
      font: fonts.mono,
      color: COLORS.ink,
      maxWidth: 88,
      mono: true,
    });

    // Seat assignment badge
    if (p.passengerType === "infant") {
      page.drawText("Lap", {
        x: MARGIN_X + 382,
        y: textY,
        font: fonts.regular,
        size: 8.2,
        color: COLORS.muted,
      });
    } else if (p.seatNumber || p.returnSeatNumber) {
      const seatLabel =
        p.seatNumber && p.returnSeatNumber
          ? `${p.seatNumber} / ${p.returnSeatNumber}`
          : p.seatNumber
          ? p.seatNumber
          : `Ret ${p.returnSeatNumber}`;
      const badgeW = Math.min(
        64,
        Math.max(30, fonts.monoBold.widthOfTextAtSize(seatLabel, 8) + 12)
      );
      page.drawRectangle({
        x: MARGIN_X + 382,
        y: rowBottom + 6,
        width: badgeW,
        height: 14,
        color: COLORS.midnight,
      });
      await drawTextSafe(pdf, page, seatLabel, {
        x: MARGIN_X + 382 + badgeW / 2,
        y: rowBottom + 10,
        size: 7.8,
        font: fonts.monoBold,
        color: COLORS.white,
        maxWidth: badgeW - 6,
        align: "center",
        bold: true,
        mono: true,
      });
    } else {
      page.drawText("At check-in", {
        x: MARGIN_X + 382,
        y: textY,
        font: fonts.regular,
        size: 7.8,
        color: COLORS.muted,
      });
    }

    // Extra baggage per traveler
    const extraParts: string[] = [];
    if ((p.extraBagsCount ?? 0) > 0) {
      extraParts.push(
        `+${p.extraBagsCount} ${p.extraBagsCount === 1 ? "bag" : "bags"}`
      );
    }
    if ((p.extraBaggageKg ?? 0) > 0) {
      extraParts.push(`+${p.extraBaggageKg} kg`);
    }
    const extraLabel = extraParts.length > 0 ? extraParts.join(", ") : "-";
    await drawTextSafe(pdf, page, extraLabel, {
      x: MARGIN_X + 452,
      y: textY,
      size: 8.2,
      font: extraParts.length > 0 ? fonts.bold : fonts.regular,
      color: extraParts.length > 0 ? COLORS.terracotta : COLORS.muted,
      maxWidth: 56,
      bold: extraParts.length > 0,
    });

    cursorY = rowBottom;
  }

  return { page, cursorY };
}

async function drawBoardingStub(
  pdf: PDFDocument,
  page: PDFPage,
  fonts: Fonts,
  ticket: ETicketCardProps,
  stubTopY: number
) {
  // Perforated tear line with iconic boarding-pass semi-notches
  drawDashedLine(page, MARGIN_X + 8, stubTopY, MARGIN_X + CONTENT_W - 8, COLORS.rule, 0.9, 5, 4);
  page.drawCircle({
    x: MARGIN_X,
    y: stubTopY,
    size: 5,
    color: COLORS.white,
    borderColor: COLORS.rule,
    borderWidth: 0.8,
  });
  page.drawCircle({
    x: MARGIN_X + CONTENT_W,
    y: stubTopY,
    size: 5,
    color: COLORS.white,
    borderColor: COLORS.rule,
    borderWidth: 0.8,
  });

  const boxH = 88;
  const boxTop = stubTopY - 12;
  const boxBottom = boxTop - boxH;

  page.drawRectangle({
    x: MARGIN_X,
    y: boxBottom,
    width: CONTENT_W,
    height: boxH,
    color: COLORS.panel,
    borderColor: COLORS.rule,
    borderWidth: 0.85,
  });

  // Left half: Vector barcode + human-readable ticket verification string
  const barcodeX = MARGIN_X + 16;
  const barcodeW = 216;
  const barcodeH = 44;
  const barcodeY = boxBottom + 24;

  // Clean white barcode backing plate for optimal scanner contrast
  page.drawRectangle({
    x: barcodeX - 6,
    y: boxBottom + 10,
    width: barcodeW + 12,
    height: boxH - 20,
    color: COLORS.white,
    borderColor: COLORS.lightRule,
    borderWidth: 0.7,
  });

  drawVectorBarcode(
    page,
    `${ticket.bookingReference}|${ticket.eTicketCode}|${ticket.flightNumber}`,
    barcodeX,
    barcodeY,
    barcodeW,
    barcodeH
  );

  await drawTextSafe(
    pdf,
    page,
    `${ticket.bookingReference}  ·  ${ticket.eTicketCode}`,
    {
      x: barcodeX + barcodeW / 2,
      y: boxBottom + 14.5,
      size: 7.2,
      font: fonts.monoBold,
      color: COLORS.ink,
      maxWidth: barcodeW,
      align: "center",
      bold: true,
      mono: true,
    }
  );

  // Vertical divider between barcode and travel guidance
  const divX = MARGIN_X + 250;
  page.drawLine({
    start: { x: divX, y: boxBottom + 12 },
    end: { x: divX, y: boxTop - 12 },
    thickness: 0.75,
    color: COLORS.rule,
  });

  // Right half: Concise authentic check-in & boarding notes
  const notesX = divX + 16;
  page.drawText("TRAVEL & CHECK-IN NOTICE", {
    x: notesX,
    y: boxTop - 19,
    font: fonts.bold,
    size: 7.2,
    color: COLORS.ink,
  });

  const notes = [
    "Present this electronic ticket with a valid passport matching the passenger manifest.",
    "All departure and arrival times are shown in local airport time.",
    "Check-in and bag drop close prior to scheduled departure; arrive early at the airport.",
  ];

  const maxW = CONTENT_W - (notesX - MARGIN_X) - 18;
  let noteY = boxTop - 34;

  notes.forEach((note) => {
    const words = note.split(" ");
    let line1 = "";
    let line2 = "";
    for (const w of words) {
      const candidate = line1 ? `${line1} ${w}` : w;
      if (!line2 && fonts.regular.widthOfTextAtSize(candidate, 7.2) <= maxW) {
        line1 = candidate;
      } else {
        line2 = line2 ? `${line2} ${w}` : w;
      }
    }

    page.drawCircle({
      x: notesX + 2.5,
      y: noteY + 2.4,
      size: 1.5,
      color: COLORS.terracotta,
    });
    page.drawText(line1, {
      x: notesX + 8,
      y: noteY,
      font: fonts.regular,
      size: 7.2,
      color: COLORS.muted,
    });
    if (line2) {
      page.drawText(line2, {
        x: notesX + 8,
        y: noteY - 9,
        font: fonts.regular,
        size: 7.2,
        color: COLORS.muted,
      });
      noteY -= 21;
    } else {
      noteY -= 13;
    }
  });
}

function drawPageFooters(pdf: PDFDocument, fonts: Fonts, bookingReference: string) {
  const pages = pdf.getPages();
  const total = pages.length;

  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: MARGIN_X, y: 36 },
      end: { x: MARGIN_X + CONTENT_W, y: 36 },
      thickness: 0.6,
      color: COLORS.lightRule,
    });

    p.drawText("Voya Travel  ·  Electronic Ticket & Itinerary Receipt", {
      x: MARGIN_X,
      y: 23,
      font: fonts.regular,
      size: 7.2,
      color: COLORS.muted,
    });

    const rightLabel = `Ref ${bookingReference}   ·   Page ${idx + 1} of ${total}`;
    const rightW = fonts.regular.widthOfTextAtSize(rightLabel, 7.2);
    p.drawText(rightLabel, {
      x: MARGIN_X + CONTENT_W - rightW,
      y: 23,
      font: fonts.regular,
      size: 7.2,
      color: COLORS.muted,
    });
  });
}

export async function buildTicketPdfBytes(ticket: ETicketCardProps): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Voya E-Ticket ${ticket.bookingReference}`);
  pdf.setSubject(`Electronic Ticket ${ticket.eTicketCode}`);
  pdf.setCreator("Voya Travel");

  const [regular, bold, mono, monoBold] = await Promise.all([
    pdf.embedFont(StandardFonts.Helvetica),
    pdf.embedFont(StandardFonts.HelveticaBold),
    pdf.embedFont(StandardFonts.Courier),
    pdf.embedFont(StandardFonts.CourierBold),
  ]);
  const fonts: Fonts = { regular, bold, mono, monoBold };

  const firstPage = pdf.addPage([PAGE_W, PAGE_H]);

  // 1. Header Band & Metadata Verification Bar
  let cursorY = await drawTopHeader(pdf, firstPage, fonts, ticket);

  // 2. Flight Leg Cards (Outbound + Optional Return)
  cursorY = await drawFlightLegCard(
    pdf,
    firstPage,
    fonts,
    {
      tag: ticket.returnFlight ? "OUTBOUND FLIGHT" : "FLIGHT ITINERARY",
      accent: COLORS.midnight,
      airlineName: ticket.airlineName || "Premier Carrier",
      flightNumber: ticket.flightNumber,
      originIata: ticket.originIata,
      originCity: ticket.originCity,
      destinationIata: ticket.destinationIata,
      destinationCity: ticket.destinationCity,
      departureDate: ticket.departureDate,
      departureTime: ticket.departureTime,
      arrivalTime: ticket.arrivalTime,
      cabinClass: ticket.cabinClass,
    },
    cursorY
  );

  if (ticket.returnFlight) {
    cursorY = await drawFlightLegCard(
      pdf,
      firstPage,
      fonts,
      {
        tag: "RETURN FLIGHT",
        accent: COLORS.terracotta,
        airlineName: ticket.returnFlight.airlineName || ticket.airlineName || "Premier Carrier",
        flightNumber: ticket.returnFlight.flightNumber,
        originIata: ticket.returnFlight.originIata,
        originCity: ticket.returnFlight.originCity,
        destinationIata: ticket.returnFlight.destinationIata,
        destinationCity: ticket.returnFlight.destinationCity,
        departureDate: ticket.returnFlight.departureDate,
        departureTime: ticket.returnFlight.departureTime,
        arrivalTime: ticket.returnFlight.arrivalTime,
        cabinClass: ticket.returnFlight.cabinClass || ticket.cabinClass,
      },
      cursorY
    );
  }

  cursorY -= 8;

  // 3. Baggage Specification Grid
  cursorY = drawBaggageGrid(firstPage, fonts, ticket.baggageAllowance, cursorY);

  // 4. Passenger Manifest Table (handles multi-page overflow automatically)
  const stubTotalHeight = 114;
  const { page: lastPage, cursorY: afterTableY } = await drawPassengerTable(
    pdf,
    firstPage,
    fonts,
    ticket,
    cursorY,
    stubTotalHeight
  );

  // 5. Perforated Boarding Pass Verification Stub anchored neatly near the bottom
  const stubTopY = Math.min(afterTableY - 18, 154);
  await drawBoardingStub(pdf, lastPage, fonts, ticket, stubTopY);

  // 6. Clean Footers on Every Page
  drawPageFooters(pdf, fonts, ticket.bookingReference);

  return pdf.save();
}

export async function downloadTicket(ticket: ETicketCardProps) {
  const bytes = await buildTicketPdfBytes(ticket);
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(bytes)], { type: "application/pdf" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `Voya-${ticket.bookingReference.replace(/[^A-Za-z0-9_-]/g, "-")}.pdf`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
