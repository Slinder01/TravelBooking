import Link from "next/link";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { AirlineModeratorWorkspace } from "@/components/moderator/airline-moderator-workspace";
import {
  fetchAllAirlinesServer,
  fetchManagedFlightsServer,
  fetchSessionUserServer,
} from "@/lib/moderator-airline-server";
import { fetchAirportsServer } from "@/lib/airports-server";
import { ShieldCheckIcon } from "@/components/ui/icons";

interface ModeratorAirlinePageProps {
  searchParams: Promise<{ airlineId?: string }>;
}

async function ModeratorContent({ searchParams }: ModeratorAirlinePageProps) {
  const sessionUser = await fetchSessionUserServer();

  if (
    !sessionUser ||
    (sessionUser.role !== "AIRLINE_MODERATOR" && sessionUser.role !== "ADMINISTRATOR")
  ) {
    return (
      <div className="max-w-md mx-auto my-24 p-8 border border-[var(--rule)] rounded-none rounded-br-[25px] bg-white text-center space-y-4">
        <ShieldCheckIcon className="w-12 h-12 text-[var(--terracotta)] mx-auto" />
        <h1 className="text-xl font-bold text-[var(--ink)]">Partner Access Required</h1>
        <p className="text-xs text-[var(--muted)] leading-relaxed">
          The Airline Operations Workspace is reserved for verified airline moderators and platform administrators.
        </p>
        <div className="pt-2 flex flex-col gap-2">
          <Link
            href={`/login?returnTo=${encodeURIComponent("/moderator/airline")}`}
            transitionTypes={["nav-forward"]}
            className="inline-block px-8 py-3 bg-[var(--ink)] text-white text-xs font-semibold rounded-full hover:bg-[var(--ink-hover)] transition-colors"
          >
            Sign In with Partner Credentials
          </Link>
          <Link
            href="/"
            transitionTypes={["nav-back"]}
            className="text-xs text-[var(--muted)] hover:text-[var(--ink)] transition-colors underline pt-2"
          >
            Return to Voya Homepage
          </Link>
        </div>
      </div>
    );
  }

  const { airlineId } = await searchParams;
  const [managedData, airports, airlines] = await Promise.all([
    fetchManagedFlightsServer(airlineId),
    fetchAirportsServer(),
    sessionUser.role === "ADMINISTRATOR"
      ? fetchAllAirlinesServer()
      : Promise.resolve([]),
  ]);

  return (
    <AirlineModeratorWorkspace
      initialManaged={managedData}
      initialAirlines={airlines}
      initialAirports={airports}
      currentUser={sessionUser}
    />
  );
}

function ModeratorSkeleton() {
  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-14 space-y-8 animate-pulse flex-1 w-full">
      <div className="h-14 bg-[var(--panel-gray)] w-80" />
      <div className="h-10 bg-[var(--panel-gray)] w-full" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="h-72 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
        <div className="h-72 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
        <div className="h-72 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
      </div>
    </div>
  );
}

export default function ModeratorAirlinePage({ searchParams }: ModeratorAirlinePageProps) {
  return (
    <PageTransition>
      <main className="flex-1">
        <SuspenseReveal fallback={<ModeratorSkeleton />}>
          <ModeratorContent searchParams={searchParams} />
        </SuspenseReveal>
      </main>
    </PageTransition>
  );
}
