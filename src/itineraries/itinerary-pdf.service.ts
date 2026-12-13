import { Injectable } from '@nestjs/common';
import { existsSync } from 'fs';
import { join } from 'path';
import PDFDocument from 'pdfkit';

export interface ItineraryBudgetSummary {
  currency: string;
  rateDate?: string | null;
  byCategory: Record<string, number>;
  byCity: Record<string, number>;
  intercityTransport: number;
  linkedBookingsTotal: number;
  grandTotal: number;
}

export interface RenderItineraryPdfOptions {
  includeLinkedBookings: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  food: 'Food & Dining',
  accommodation: 'Accommodation',
  local_transport: 'Local Transport',
  activities: 'Activities',
};

const COLORS = {
  ink: '#111111',
  body: '#2B2B2B',
  muted: '#666666',
  rule: '#D4D4D4',
  panel: '#F5F5F5',
};

function formatDate(value?: Date | string): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatMoney(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${currency.toUpperCase()} ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCategory(key: string): string {
  return CATEGORY_LABELS[key] ?? key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

@Injectable()
export class ItineraryPdfService {
  private resolveFontPath(filename: string): string | null {
    const candidates: string[] = [];
    if (typeof __dirname === 'string') {
      candidates.push(join(__dirname, 'assets', filename));
    }
    candidates.push(
      join(process.cwd(), 'dist', 'itineraries', 'assets', filename),
      join(process.cwd(), 'src', 'itineraries', 'assets', filename),
    );
    for (const candidate of candidates) {
      if (existsSync(candidate)) return candidate;
    }
    return null;
  }

  renderItineraryPdf(
    itinerary: any,
    summary: ItineraryBudgetSummary,
    options: RenderItineraryPdfOptions,
  ): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const title = String(itinerary?.title ?? 'Travel Itinerary').trim() || 'Travel Itinerary';
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 48, bottom: 56, left: 48, right: 48 },
        bufferPages: true,
        info: {
          Title: title,
          Author: 'Voya Travel',
          Subject: 'Travel Itinerary',
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err: Error) => reject(err));

      try {
        const regularFontPath = this.resolveFontPath('DejaVuSans.ttf');
        const boldFontPath = this.resolveFontPath('DejaVuSans-Bold.ttf');
        let regularFont = 'Helvetica';
        let boldFont = 'Helvetica-Bold';

        if (regularFontPath) {
          doc.registerFont('VoyaRegular', regularFontPath);
          regularFont = 'VoyaRegular';
        }
        if (boldFontPath) {
          doc.registerFont('VoyaBold', boldFontPath);
          boldFont = 'VoyaBold';
        } else if (regularFontPath) {
          boldFont = regularFont;
        }

        const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
        const left = doc.page.margins.left;
        const bottomLimit = () => doc.page.height - doc.page.margins.bottom - 18;

        const ensureSpace = (needed: number) => {
          if (doc.y + needed > bottomLimit()) {
            doc.addPage();
          }
        };

        const drawRule = (color = COLORS.rule, width = 0.75) => {
          doc
            .save()
            .moveTo(left, doc.y)
            .lineTo(left + contentWidth, doc.y)
            .strokeColor(color)
            .lineWidth(width)
            .stroke()
            .restore();
        };

        const days: any[] = Array.isArray(itinerary?.days) ? itinerary.days : [];
        const countriesLabel =
          Array.isArray(itinerary?.countries) && itinerary.countries.length > 0
            ? itinerary.countries.join(', ')
            : String(itinerary?.country ?? '').trim();
        const startLabel = formatDate(itinerary?.startDate);
        const lastDay = days.length > 0 ? days[days.length - 1] : null;
        const endLabel = lastDay ? formatDate(lastDay.date) : '';
        const tripDuration = `${days.length} ${days.length === 1 ? 'day' : 'days'}`;

        // ---- Header ----
        doc.font(boldFont).fontSize(9).fillColor(COLORS.muted).text('VOYA ITINERARY', left, doc.y);
        doc.moveDown(0.3);
        doc.font(boldFont).fontSize(22).fillColor(COLORS.ink).text(title, { width: contentWidth });
        doc.moveDown(0.35);

        const metaParts = [
          countriesLabel,
          tripDuration,
          startLabel && endLabel && endLabel !== startLabel ? `${startLabel} – ${endLabel}` : startLabel,
        ].filter(Boolean);

        if (metaParts.length > 0) {
          doc.font(regularFont).fontSize(10).fillColor(COLORS.muted).text(metaParts.join('  ·  '), {
            width: contentWidth,
          });
        }

        doc.moveDown(0.75);
        drawRule(COLORS.ink, 1.25);
        doc.moveDown(1);

        // ---- Owner-only linked bookings lookup ----
        const linkedByDay = new Map<string, any[]>();
        const ungroupedLinks: any[] = [];
        if (options.includeLinkedBookings && Array.isArray(itinerary?.linkedBookings)) {
          const dayIds = new Set(days.map((d) => String(d?._id ?? '')));
          for (const link of itinerary.linkedBookings) {
            const key = String(link?.dayId ?? '');
            if (key && dayIds.has(key)) {
              const bucket = linkedByDay.get(key) ?? [];
              bucket.push(link);
              linkedByDay.set(key, bucket);
            } else {
              ungroupedLinks.push(link);
            }
          }
        }

        // ---- Day-by-Day Plan ----
        doc.font(boldFont).fontSize(13).fillColor(COLORS.ink).text('Day-by-Day Plan');
        doc.moveDown(0.5);

        if (days.length === 0) {
          doc.font(regularFont).fontSize(10).fillColor(COLORS.muted).text('No days planned yet.');
          doc.moveDown(0.8);
        } else {
          for (const day of days) {
            ensureSpace(88);

            const dayHeading = `Day ${day.dayNumber ?? ''} · ${String(day.city ?? '').trim()}`;
            const dayDate = formatDate(day.date);

            const bandY = doc.y;
            doc.save().rect(left, bandY, contentWidth, 24).fill(COLORS.panel).restore();
            doc.font(boldFont).fontSize(11).fillColor(COLORS.ink).text(dayHeading, left + 10, bandY + 6, {
              width: contentWidth * 0.65,
              lineBreak: false,
              ellipsis: true,
            });
            if (dayDate) {
              doc.font(regularFont).fontSize(9.5).fillColor(COLORS.muted).text(dayDate, left + 10, bandY + 7, {
                width: contentWidth - 20,
                align: 'right',
                lineBreak: false,
              });
            }
            doc.y = bandY + 32;

            const activities: any[] = Array.isArray(day.activities) ? day.activities : [];
            if (activities.length === 0) {
              doc
                .font(regularFont)
                .fontSize(9.5)
                .fillColor(COLORS.muted)
                .text('No activities scheduled.', left + 10, doc.y, { width: contentWidth - 10 });
              doc.moveDown(0.4);
            } else {
              for (const act of activities) {
                ensureSpace(44);
                const prefix = act.startTime ? `${act.startTime}  ·  ` : '';
                const locationSuffix = act.location ? `  (${act.location})` : '';
                doc
                  .font(boldFont)
                  .fontSize(10)
                  .fillColor(COLORS.ink)
                  .text(`${prefix}${String(act.title ?? '').trim()}${locationSuffix}`, left + 10, doc.y, {
                    width: contentWidth - 10,
                  });
                if (act.description) {
                  doc
                    .font(regularFont)
                    .fontSize(9)
                    .fillColor(COLORS.body)
                    .text(String(act.description).trim(), left + 18, doc.y + 1, {
                      width: contentWidth - 18,
                    });
                }
                doc.moveDown(0.35);
              }
            }

            // Owner-only linked bookings attached to this day
            const dayLinks = options.includeLinkedBookings ? linkedByDay.get(String(day?._id ?? '')) ?? [] : [];
            if (dayLinks.length > 0) {
              ensureSpace(32);
              doc
                .font(boldFont)
                .fontSize(9)
                .fillColor(COLORS.muted)
                .text('Linked Bookings', left + 10, doc.y + 2);
              for (const link of dayLinks) {
                ensureSpace(22);
                const tag = link.bookingType === 'flight' ? 'FLIGHT' : 'HOTEL';
                const ref = link.bookingReference ? ` · Ref ${link.bookingReference}` : '';
                const cost =
                  typeof link.amount === 'number'
                    ? ` · ${formatMoney(link.amount, String(link.currency ?? summary.currency))}`
                    : '';
                doc
                  .font(regularFont)
                  .fontSize(9)
                  .fillColor(COLORS.body)
                  .text(`[${tag}] ${String(link.title ?? '').trim()}${ref}${cost}`, left + 18, doc.y + 1, {
                    width: contentWidth - 18,
                  });
              }
              doc.moveDown(0.35);
            }

            // Planned daily budgets
            const budgets: any[] = Array.isArray(day.budgets) ? day.budgets : [];
            if (budgets.length > 0) {
              ensureSpace(28);
              doc
                .font(boldFont)
                .fontSize(9)
                .fillColor(COLORS.muted)
                .text('Planned Expenses', left + 10, doc.y + 2);
              for (const b of budgets) {
                ensureSpace(18);
                const notePart = b.note ? ` — ${b.note}` : '';
                doc
                  .font(regularFont)
                  .fontSize(9)
                  .fillColor(COLORS.body)
                  .text(
                    `${formatCategory(String(b.category ?? ''))}: ${formatMoney(Number(b.amount ?? 0), String(b.currency ?? summary.currency))}${notePart}`,
                    left + 18,
                    doc.y + 1,
                    { width: contentWidth - 18 },
                  );
              }
              doc.moveDown(0.35);
            }

            doc.moveDown(0.45);
          }
        }

        // ---- Ungrouped Owner-Only Linked Bookings (if any) ----
        if (options.includeLinkedBookings && ungroupedLinks.length > 0) {
          ensureSpace(64);
          doc.font(boldFont).fontSize(13).fillColor(COLORS.ink).text('Linked Bookings', left);
          doc.moveDown(0.4);
          for (const link of ungroupedLinks) {
            ensureSpace(20);
            const tag = link.bookingType === 'flight' ? 'FLIGHT' : 'HOTEL';
            const ref = link.bookingReference ? ` · Ref ${link.bookingReference}` : '';
            const cost =
              typeof link.amount === 'number'
                ? ` · ${formatMoney(link.amount, String(link.currency ?? summary.currency))}`
                : '';
            doc
              .font(regularFont)
              .fontSize(9.5)
              .fillColor(COLORS.body)
              .text(`[${tag}] ${String(link.title ?? '').trim()}${ref}${cost}`, left + 8, doc.y, {
                width: contentWidth - 8,
              });
          }
          doc.moveDown(0.8);
        }

        // ---- Intercity Transport Costs ----
        const transports: any[] = Array.isArray(itinerary?.transportCosts) ? itinerary.transportCosts : [];
        if (transports.length > 0) {
          ensureSpace(72);
          doc.font(boldFont).fontSize(13).fillColor(COLORS.ink).text('Intercity Transport', left);
          doc.moveDown(0.4);
          for (const tc of transports) {
            ensureSpace(22);
            const y = doc.y;
            const route = `${String(tc.fromCity ?? '').trim()} -> ${String(tc.toCity ?? '').trim()}`;
            const mode = String(tc.mode ?? '').trim();
            doc
              .font(regularFont)
              .fontSize(9.5)
              .fillColor(COLORS.body)
              .text(mode ? `${route} (${mode})` : route, left + 8, y, {
                width: contentWidth * 0.68,
              });
            const afterRouteY = doc.y;
            doc
              .font(boldFont)
              .fontSize(9.5)
              .fillColor(COLORS.ink)
              .text(formatMoney(Number(tc.amount ?? 0), String(tc.currency ?? summary.currency)), left, y, {
                width: contentWidth - 8,
                align: 'right',
              });
            doc.y = Math.max(afterRouteY, doc.y);
            doc.moveDown(0.3);
          }
          doc.moveDown(0.7);
        }

        // ---- Budget Summary Table ----
        ensureSpace(170);
        drawRule(COLORS.rule, 0.75);
        doc.moveDown(0.8);
        doc
          .font(boldFont)
          .fontSize(13)
          .fillColor(COLORS.ink)
          .text(`Budget Summary (${summary.currency.toUpperCase()})`, left);
        if (summary.rateDate) {
          doc
            .font(regularFont)
            .fontSize(8.5)
            .fillColor(COLORS.muted)
            .text(`Converted using exchange rates as of ${summary.rateDate}`, left);
        }
        doc.moveDown(0.5);

        const drawSummaryRow = (label: string, value: string, bold = false) => {
          ensureSpace(22);
          const y = doc.y;
          doc
            .font(bold ? boldFont : regularFont)
            .fontSize(bold ? 10.5 : 9.5)
            .fillColor(bold ? COLORS.ink : COLORS.body)
            .text(label, left + 8, y, { width: contentWidth * 0.65 });
          const afterLabelY = doc.y;
          doc
            .font(bold ? boldFont : regularFont)
            .fontSize(bold ? 10.5 : 9.5)
            .fillColor(COLORS.ink)
            .text(value, left, y, { width: contentWidth - 8, align: 'right' });
          doc.y = Math.max(afterLabelY, doc.y);
          doc.moveDown(0.35);
        };

        for (const [cat, amount] of Object.entries(summary.byCategory ?? {})) {
          drawSummaryRow(formatCategory(cat), formatMoney(amount, summary.currency));
        }
        drawSummaryRow('Intercity Transport', formatMoney(summary.intercityTransport ?? 0, summary.currency));

        if (options.includeLinkedBookings && (summary.linkedBookingsTotal ?? 0) > 0) {
          drawSummaryRow(
            'Includes Linked Bookings',
            formatMoney(summary.linkedBookingsTotal, summary.currency),
          );
        }

        doc.moveDown(0.2);
        drawRule(COLORS.ink, 1);
        doc.moveDown(0.45);
        drawSummaryRow('Grand Total', formatMoney(summary.grandTotal ?? 0, summary.currency), true);

        const cityEntries = Object.entries(summary.byCity ?? {});
        if (cityEntries.length > 0) {
          doc.moveDown(0.6);
          ensureSpace(50);
          doc.font(boldFont).fontSize(10.5).fillColor(COLORS.ink).text('By City', left);
          doc.moveDown(0.3);
          for (const [city, amount] of cityEntries) {
            drawSummaryRow(city, formatMoney(amount, summary.currency));
          }
        }

        // ---- Page Footers ----
        const range = doc.bufferedPageRange();
        for (let i = 0; i < range.count; i++) {
          doc.switchToPage(range.start + i);
          const savedBottom = doc.page.margins.bottom;
          doc.page.margins.bottom = 0;
          const footerY = doc.page.height - 34;
          doc
            .font(regularFont)
            .fontSize(8)
            .fillColor(COLORS.muted)
            .text('Voya · Travel Itinerary', left, footerY, { lineBreak: false });
          doc
            .font(regularFont)
            .fontSize(8)
            .fillColor(COLORS.muted)
            .text(`Page ${i + 1} of ${range.count}`, left, footerY, {
              width: contentWidth,
              align: 'right',
              lineBreak: false,
            });
          doc.page.margins.bottom = savedBottom;
        }

        doc.end();
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }
}
