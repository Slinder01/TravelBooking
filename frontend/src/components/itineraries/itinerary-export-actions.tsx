"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useCurrency } from "@/components/providers/currency-provider";
import { DownloadIcon, PrinterIcon } from "@/components/ui/icons";
import { itinerariesApi } from "@/lib/itineraries-api";
import { cn } from "@/lib/utils";
import { btnOutline } from "./itinerary-ui";

function buildFallbackFilename(title?: string): string {
  const slug = (title ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return `itinerary-${slug || "trip"}.pdf`;
}

export function ItineraryExportActions({
  itineraryId,
  title,
  currency: currencyProp,
  disabled = false,
  size = "md",
  className,
}: {
  itineraryId: string;
  title?: string;
  currency?: string;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const { currency: activeCurrency } = useCurrency();
  const [exporting, setExporting] = useState(false);

  const buttonClass =
    size === "sm"
      ? "inline-flex h-9 shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-full border border-[var(--rule)] bg-white px-3.5 text-xs font-semibold text-[var(--ink)] transition-[transform,color,background-color,border-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-[var(--ink)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] cursor-pointer"
      : btnOutline;

  const iconClass = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";

  const handleExportPdf = async () => {
    if (exporting || disabled) return;
    setExporting(true);
    try {
      const targetCurrency = (currencyProp || activeCurrency || "EGP").toUpperCase();
      const { blob, filename } = await itinerariesApi.exportPdf(itineraryId, targetCurrency);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename || buildFallbackFilename(title);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not export itinerary PDF.");
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className={cn("inline-flex flex-wrap items-center gap-2 print:hidden", className)}>
      <button
        type="button"
        onClick={handleExportPdf}
        disabled={disabled || exporting}
        className={buttonClass}
      >
        <DownloadIcon className={iconClass} aria-hidden="true" />
        {exporting ? "Exporting..." : "Export PDF"}
      </button>
      <button
        type="button"
        onClick={handlePrint}
        disabled={disabled}
        className={buttonClass}
      >
        <PrinterIcon className={iconClass} aria-hidden="true" />
        Print
      </button>
    </div>
  );
}
