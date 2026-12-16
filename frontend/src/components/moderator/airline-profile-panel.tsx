"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { AirlineLogo } from "@/components/airlines/airline-logo";
import { EditorialCheckbox } from "@/components/ui/editorial-checkbox";
import { TACTILE_BUTTON } from "@/components/ui/micro-interactions";
import { GalleryIcon, RestartIcon } from "@/components/ui/icons";
import { AirlineRecord, PlatformRole } from "@/types/flights";
import { updateAirlineProfile, uploadAirlineLogo } from "@/lib/moderator-airline-api";
import { cn } from "@/lib/utils";
import {
  BaggagePolicyCard,
  CancellationPolicyCard,
} from "./airline-policy-cards";

interface AirlineProfilePanelProps {
  airline: AirlineRecord;
  onAirlineUpdated: (updated: AirlineRecord) => void;
  currentUserRole: PlatformRole;
}

const INPUT_CLASS =
  "w-full h-11 px-3.5 text-sm bg-white border border-[var(--rule)] rounded-none font-medium text-[var(--ink)] placeholder:text-[var(--muted)]/60 focus:border-[var(--ink)] focus:outline-none transition-colors";

function CarrierProfileCard({
  airline,
  onUpdated,
  isAdmin,
}: {
  airline: AirlineRecord;
  onUpdated: (a: AirlineRecord) => void;
  isAdmin: boolean;
}) {
  const [name, setName] = useState(() => airline.name);
  const [country, setCountry] = useState(() => airline.country);
  const [contactEmail, setContactEmail] = useState(() => airline.contactEmail || "");
  const [website, setWebsite] = useState(() => airline.website || "");
  // Keep local defaults out of the URL input and PATCH unless a replacement is supplied.
  const [logoUrl, setLogoUrl] = useState(() =>
    airline.logoUrl?.startsWith("/") ? "" : airline.logoUrl || ""
  );
  const [iataCode, setIataCode] = useState(() => airline.iataCode);
  const [isActive, setIsActive] = useState(() => airline.isActive);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const allowedTypes = new Set(["image/jpeg", "image/png"]);
    if (!allowedTypes.has(file.type)) {
      toast.error("Only JPG and PNG logo images are allowed", {
        id: "airline-profile-status",
      });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Logo image must be 5 MB or smaller", {
        id: "airline-profile-status",
      });
      return;
    }

    setIsUploadingLogo(true);
    const res = await uploadAirlineLogo(airline._id, file);
    setIsUploadingLogo(false);

    if (res.success && res.airline) {
      setLogoUrl("");
      toast.success("Carrier logo uploaded", { id: "airline-profile-status" });
      onUpdated(res.airline);
    } else {
      toast.error(res.error || "Failed to upload carrier logo", {
        id: "airline-profile-status",
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    const res = await updateAirlineProfile(
      airline._id,
      {
        name: name.trim(),
        country: country.trim(),
        iataCode: iataCode.trim().toUpperCase(),
        contactEmail: contactEmail.trim() || undefined,
        website: website.trim() || undefined,
        logoUrl: logoUrl.trim() || undefined,
        ...(isAdmin ? { isActive } : {}),
      },
      !isAdmin
    );
    setIsSaving(false);
    if (res.success && res.airline) {
      toast.success("Carrier profile updated", { id: "airline-profile-status" });
      onUpdated(res.airline);
    } else {
      toast.error(res.error || "Failed to update profile", {
        id: "airline-profile-status",
      });
    }
  };

  return (
    <section className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-6 sm:p-8 space-y-6">
      <div className="flex items-center justify-between gap-4 border-b border-[var(--rule)] pb-5">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[var(--ink)]">
            Carrier Profile
          </h2>
          <p className="text-sm text-[var(--muted)] mt-0.5">
            Manage registered brand identity, IATA code, logo, and contact channels.
          </p>
        </div>
        <AirlineLogo
          airlineName={name || airline.name}
          iataCode={iataCode || airline.iataCode}
          logoUrl={logoUrl.trim() || airline.logoUrl}
          className="w-14 h-14 shrink-0"
        />
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="carrier-name"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              Airline Name
            </label>
            <input
              id="carrier-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label
              htmlFor="carrier-country"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              Country of Registry
            </label>
            <input
              id="carrier-country"
              type="text"
              required
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="carrier-email"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              Contact Email
            </label>
            <input
              id="carrier-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="operations@carrier.com"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label
              htmlFor="carrier-website"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              Official Website
            </label>
            <input
              id="carrier-website"
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://www.carrier.com"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="p-4 bg-[var(--panel-gray)]/55 border border-[var(--rule)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <label
              htmlFor="carrier-logo-upload"
              className="block text-sm font-semibold text-[var(--ink)]"
            >
              Carrier Logo Image
            </label>
            <p className="text-xs text-[var(--muted)]">
              Upload a JPG or PNG file (max 5 MB). Replaces the current logo across flight search and tickets.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <input
              ref={fileInputRef}
              id="carrier-logo-upload"
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              onChange={handleLogoFileChange}
              disabled={isUploadingLogo}
              className="sr-only"
            />
            <button
              type="button"
              disabled={isUploadingLogo}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "inline-flex items-center gap-2 h-10 px-4 border border-[var(--ink)] bg-white text-[var(--ink)] text-xs font-semibold rounded-full hover:bg-[var(--ink)] hover:text-white disabled:opacity-50 cursor-pointer",
                TACTILE_BUTTON
              )}
            >
              {isUploadingLogo ? (
                <RestartIcon className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <GalleryIcon className="w-3.5 h-3.5" />
              )}
              <span>
                {isUploadingLogo ? "Uploading Logo..." : "Upload Logo (JPG / PNG)"}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="carrier-logo"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              External Logo URL (optional)
            </label>
            <input
              id="carrier-logo"
              type="url"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://.../logo.png"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label
              htmlFor="carrier-iata"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              IATA Code
            </label>
            <input
              id="carrier-iata"
              type="text"
              minLength={2}
              maxLength={3}
              required
              value={iataCode}
              onChange={(e) => setIataCode(e.target.value.toUpperCase())}
              className={cn(INPUT_CLASS, "font-semibold uppercase tracking-wider")}
            />
          </div>
        </div>

        {isAdmin && (
          <div className="pt-3 border-t border-[var(--rule)]">
            <EditorialCheckbox
              id="carrier-active"
              checked={isActive}
              onChange={setIsActive}
            >
              <span className="font-semibold text-[var(--ink)]">
                Active Carrier Listing
              </span>
            </EditorialCheckbox>
          </div>
        )}

        <div className="pt-2">
          <button
            type="submit"
            disabled={isSaving}
            className={cn(
              "inline-flex items-center gap-2 h-11 px-6 bg-[var(--ink)] text-white text-sm font-semibold rounded-full hover:bg-[var(--ink-hover)] disabled:opacity-50 cursor-pointer",
              TACTILE_BUTTON
            )}
          >
            {isSaving && <RestartIcon className="w-4 h-4 animate-spin" />}
            <span>{isSaving ? "Saving Profile..." : "Save Carrier Profile"}</span>
          </button>
        </div>
      </form>
    </section>
  );
}

export function AirlineProfilePanel({
  airline,
  onAirlineUpdated,
  currentUserRole,
}: AirlineProfilePanelProps) {
  const isAdmin = currentUserRole === "ADMINISTRATOR";

  return (
    <div className="space-y-8" key={airline._id}>
      <CarrierProfileCard
        airline={airline}
        onUpdated={onAirlineUpdated}
        isAdmin={isAdmin}
      />
      <BaggagePolicyCard
        airlineId={airline._id}
        policy={airline.baggagePolicy}
        onUpdated={onAirlineUpdated}
      />
      <CancellationPolicyCard
        airlineId={airline._id}
        policy={airline.cancellationPolicy}
        onUpdated={onAirlineUpdated}
      />
    </div>
  );
}
