import Link from "next/link";
import { cn } from "@/lib/utils";

/** Shared Voya control styles (itineraries, payments) (DESIGN.md: pills, square inputs, no shadows). */
export const btnPrimary =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[var(--ink)] px-6 text-sm font-bold text-white transition-colors duration-300 hover:bg-[var(--ink-hover)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] cursor-pointer";
export const btnOutline =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[var(--rule)] bg-white px-5 text-sm font-semibold text-[var(--ink)] transition-colors duration-300 hover:border-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] cursor-pointer";
export const btnDanger =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[var(--status-alert)] bg-white px-5 text-sm font-semibold text-[var(--status-alert)] transition-colors duration-300 hover:bg-[var(--status-alert-bg)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";
export const btnIcon =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--rule)] bg-white text-[var(--ink)] transition-colors hover:border-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer";
export const inputClass =
  "block h-12 w-full border border-[var(--rule)] bg-white px-4 text-[15px] font-normal text-[var(--ink)] outline-none transition-colors placeholder:text-[var(--muted)] focus:border-[var(--ink)] disabled:bg-[var(--panel-gray)]";
export const labelClass = "block text-[13px] font-semibold text-[var(--ink)]";
export const pageInset = "mx-auto w-full max-w-[1440px] px-4 sm:px-12 lg:px-[60px]";

export function Notice({
  tone,
  children,
  className,
}: {
  tone: "error" | "success" | "info" | "hold";
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    error: "border-[var(--status-alert)] bg-[var(--status-alert-bg)] text-[var(--status-alert)]",
    success: "border-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)]",
    hold: "border-[var(--status-hold)] bg-[var(--status-hold-bg)] text-[var(--ink)]",
    info: "border-[var(--rule)] bg-[var(--panel-gray)] text-[var(--ink)]",
  };
  return (
    <p role={tone === "error" ? "alert" : "status"} className={cn("border px-4 py-3 text-sm", tones[tone], className)}>
      {children}
    </p>
  );
}

export function VisibilityTag({ visibility }: { visibility?: string }) {
  const isPublic = visibility === "public";
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full border px-2.5 text-[11px] font-semibold",
        isPublic
          ? "border-[var(--status-confirmed)] bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed)]"
          : "border-[var(--rule)] bg-white text-[var(--muted)]"
      )}
    >
      {isPublic ? "Public" : "Private"}
    </span>
  );
}

export function PageIntro({
  eyebrow,
  title,
  description,
  aside,
}: {
  eyebrow: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6 border-b border-[var(--ink)] pb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="mb-4 text-sm text-[var(--muted)]">{eyebrow}</p>
        <h1 className="text-[clamp(38px,4.39vw,63px)] font-bold leading-none tracking-[-0.02em] break-words">{title}</h1>
        {description && <p className="mt-4 max-w-xl text-[15px] leading-snug text-[var(--muted)]">{description}</p>}
      </div>
      {aside && <div className="shrink-0">{aside}</div>}
    </div>
  );
}

/** Client component: silently renews an expired session before asking the user to sign in. */
export { SignInPrompt } from "./sign-in-prompt";

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-none rounded-br-[25px] border border-[var(--rule)] px-6 py-12 text-center sm:px-12">
      <p className="text-[22px] font-bold tracking-[-0.01em]">{title}</p>
      {children && <div className="mx-auto mt-3 max-w-md text-sm leading-snug text-[var(--muted)]">{children}</div>}
    </div>
  );
}
