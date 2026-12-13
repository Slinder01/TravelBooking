import type { Metadata } from "next";
import { FavouritesClient } from "@/components/favourites/favourites-client";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";

export const metadata: Metadata = {
  title: "Saved & Favourites · Voya",
  robots: { index: false },
};

function FavouritesPageSkeleton() {
  return (
    <main className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-12 flex-1 w-full space-y-8 animate-pulse">
      <div className="h-14 w-72 bg-[var(--panel-gray)]" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="h-[360px] bg-[var(--panel-gray)] rounded-none rounded-br-[25px]"
          />
        ))}
      </div>
    </main>
  );
}

export default function FavouritesPage() {
  return (
    <PageTransition>
      <SuspenseReveal fallback={<FavouritesPageSkeleton />}>
        <FavouritesClient />
      </SuspenseReveal>
    </PageTransition>
  );
}
