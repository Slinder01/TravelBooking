import type { Metadata } from "next";
import Link from "next/link";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { ItineraryEditor } from "@/components/itineraries/itinerary-editor";
import { btnPrimary, Notice, pageInset, SignInPrompt } from "@/components/itineraries/itinerary-ui";
import { fetchOwnedItinerary } from "@/lib/itineraries-server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Itinerary editor · Voya",
  robots: { index: false },
};

/** Private itinerary editor: Dynamic SSR for the initial data, then a client component for editing. */
async function EditorLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await fetchOwnedItinerary(id);

  if (result.ok) return <ItineraryEditor initial={result.data} />;

  if (result.status === 401) {
    return <SignInPrompt returnTo={`/itineraries/${id}`} message="Sign in to open this itinerary." />;
  }

  const notFound = result.status === 403 || result.status === 404;
  return (
    <main className={cn(pageInset, "flex-1 py-20")}>
      <p className="mb-4 text-sm text-[var(--muted)]">Itineraries</p>
      <h1 className="max-w-2xl text-[clamp(38px,4.39vw,63px)] font-bold leading-none tracking-[-0.02em]">
        {notFound ? "This itinerary isn’t available." : "We couldn’t load this itinerary."}
      </h1>
      <Notice tone={notFound ? "info" : "error"} className="mt-6 max-w-xl">
        {notFound
          ? "It may have been deleted, or it belongs to another traveler. Private itineraries are only visible to their owners."
          : "The itinerary service didn’t respond. Please try again in a moment."}
      </Notice>
      <Link href="/itineraries/mine" className={cn(btnPrimary, "mt-8")}>Back to my itineraries</Link>
    </main>
  );
}

export default function ItineraryEditorPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <PageTransition>
      <SuspenseReveal
        fallback={
          <main className={cn(pageInset, "flex-1 animate-pulse py-14")}>
            <div className="h-10 w-40 bg-[var(--panel-gray)]" />
            <div className="mt-8 h-24 w-2/3 bg-[var(--panel-gray)]" />
            <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_360px]">
              <div className="space-y-5">
                <div className="h-64 bg-[var(--panel-gray)]" />
                <div className="h-64 bg-[var(--panel-gray)]" />
              </div>
              <div className="h-96 bg-[var(--panel-gray)]" />
            </div>
          </main>
        }
      >
        <EditorLoader params={params} />
      </SuspenseReveal>
    </PageTransition>
  );
}
