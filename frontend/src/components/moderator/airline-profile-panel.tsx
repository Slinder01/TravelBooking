"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { AirlineLogo } from "@/components/airlines/airline-logo";
import { EditorialCheckbox } from "@/components/ui/editorial-checkbox";
import { AirlineRecord, PlatformRole } from "@/types/flights";
import { updateAirlineProfile, uploadAirlineLogo } from "@/lib/moderator-airline-api";
import {
  BaggagePolicyCard,
  CancellationPolicyCard,
} from "./airline-policy-cards";

interface AirlineProfilePanelProps {
  airline: AirlineRecord;
  onAirlineUpdated: (updated: AirlineRecord) => void;
  currentUserRole: PlatformRole;
}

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
  const [logoUrl, setLogoUrl] = useState(() => airline.logoUrl?.startsWith("/") ? "" : airline.logoUrl || "");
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
      toast.error("Only JPG and PNG logo images are allowed");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Logo image must be 5 MB or smaller");
      return;
    }

    setIsUploadingLogo(true);
    const res = await uploadAirlineLogo(airline._id, file);
    setIsUploadingLogo(false);

    if (res.success && res.airline) {
      setLogoUrl("");
      toast.success("Carrier logo uploaded");
      onUpdated(res.airline);
    } else {
      toast.error(res.error || "Failed to upload carrier logo");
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
      toast.success("Carrier profile updated successfully");
      onUpdated(res.airline);
    } else {
      toast.error(res.error || "Failed to update profile");
    }
  };

  return (
    <section className="rounded-none rounded-br-[25px] border border-[var(--rule)] bg-white p-6 sm:p-8 space-y-6">
      <div className="flex items-center justify-between border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="text-base font-bold text-[var(--ink)]">Carrier Profile</h2>
          <p className="text-xs text-[var(--muted)]">Manage registered brand identity and communication endpoints.</p>
        </div>
        <AirlineLogo
          airlineName={name || airline.name}
          iataCode={iataCode || airline.iataCode}
          logoUrl={logoUrl.trim() || airline.logoUrl}
          className="w-12 h-12"
        />
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="carrier-name" className="block text-xs font-semibold text-[var(--muted)] mb-1">Airline Name</label>
            <input id="carrier-name" type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-medium text-[var(--ink)]" />
          </div>
          <div>
            <label htmlFor="carrier-country" className="block text-xs font-semibold text-[var(--muted)] mb-1">Country of Registry</label>
            <input id="carrier-country" type="text" required value={country} onChange={(e) => setCountry(e.target.value)} className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-medium text-[var(--ink)]" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="carrier-email" className="block text-xs font-semibold text-[var(--muted)] mb-1">Contact Email</label>
            <input id="carrier-email" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="operations@carrier.com" className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-medium text-[var(--ink)]" />
          </div>
          <div>
            <label htmlFor="carrier-website" className="block text-xs font-semibold text-[var(--muted)] mb-1">Official Website</label>
            <input id="carrier-website" type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://www.carrier.com" className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-medium text-[var(--ink)]" />
          </div>
        </div>
        <div className="p-4 bg-[var(--panel-gray)]/55 border border-[var(--rule)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <label htmlFor="carrier-logo-upload" className="block text-xs font-semibold text-[var(--ink)]">
              Carrier Logo Image
            </label>
            <p className="text-[11px] text-[var(--muted)]">
              Upload a JPG or PNG file (max 5 MB). Replaces the previous uploaded logo.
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
              className="px-4 py-2 border border-[var(--ink)] bg-white text-[var(--ink)] text-xs font-semibold rounded-full hover:bg-[var(--ink)] hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isUploadingLogo ? "Uploading Logo..." : "Upload Logo (JPG / PNG)"}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="carrier-logo" className="block text-xs font-semibold text-[var(--muted)] mb-1">External Logo URL (optional)</label>
            <input id="carrier-logo" type="url" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://.../logo.png" className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-medium text-[var(--ink)]" />
          </div>
          <div>
            <label htmlFor="carrier-iata" className="block text-xs font-semibold text-[var(--muted)] mb-1">IATA Code</label>
            <input id="carrier-iata" type="text" minLength={2} maxLength={3} required value={iataCode} onChange={(e) => setIataCode(e.target.value.toUpperCase())} className="w-full h-11 px-3 text-xs bg-[var(--panel-gray)] border border-[var(--rule)] rounded-none font-semibold text-[var(--ink)] uppercase" />
          </div>
        </div>
        {isAdmin && (
          <div className="pt-2 border-t border-[var(--rule)]">
            <EditorialCheckbox
              id="carrier-active"
              checked={isActive}
              onChange={setIsActive}
            >
              <span className="font-semibold text-[var(--ink)]">Active Carrier Listing</span>
            </EditorialCheckbox>
          </div>
        )}
        <div className="pt-2">
          <button type="submit" disabled={isSaving} className="px-6 py-2.5 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors disabled:opacity-50">
            {isSaving ? "Saving Profile..." : "Save Carrier Profile"}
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
      <CarrierProfileCard airline={airline} onUpdated={onAirlineUpdated} isAdmin={isAdmin} />
      <BaggagePolicyCard airlineId={airline._id} policy={airline.baggagePolicy} onUpdated={onAirlineUpdated} />
      <CancellationPolicyCard airlineId={airline._id} policy={airline.cancellationPolicy} onUpdated={onAirlineUpdated} />
    </div>
  );
}
