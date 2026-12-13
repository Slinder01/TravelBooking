import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AttachedItineraryCard } from "@/components/journal/attached-itinerary-card";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import { HotelPhotoGallery } from "@/components/hotels/hotel-photo-gallery";
import type { AttachedItinerary } from "@/lib/journal-api";
import StoryInteractions from "../StoryInteractions";

type Story = {
  title: string;
  body: string;
  author: { _id: string; name: string } | null;
  tags: string[];
  images?: { _id: string; url: string }[];
  publishedAt?: string;
  likeCount: number;
  commentCount: number;
  attachedItinerary?: AttachedItinerary | null;
};

type PageProps = {
  params: Promise<{ id: string }>;
};

function authorInitials(name?: string): string {
  const s = (name || "T").trim();
  const parts = s.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return s.slice(0, 2).toUpperCase();
}

async function StoryContent({ params }: PageProps) {
  const { id } = await params;

  if (!/^[a-f\d]{24}$/i.test(id)) notFound();

  const incomingHeaders = await headers();
  const cookie = incomingHeaders.get("cookie");
  const backend = process.env.BACKEND_URL || "http://localhost:3001";
  const response = await fetch(`${backend}/api/posts/${id}`, {
    cache: "no-store",
    headers: cookie ? { Cookie: cookie } : undefined,
  });

  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Unable to load this story.");

  const story: Story = await response.json();
  const photoUrls = (story.images ?? []).map((p) => p.url).filter(Boolean);

  return (
    <article className="space-y-8">
      <header className="space-y-5 border-b border-[var(--rule)] pb-8">
        {story.tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {story.tags.map((tag) => (
              <Link
                key={tag}
                href={`/journal?tag=${encodeURIComponent(tag)}`}
                className="px-3 py-1 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] transition-colors"
              >
                #{tag}
              </Link>
            ))}
          </div>
        )}

        <h1 className="break-words text-4xl sm:text-5xl font-bold leading-[1.08] tracking-[-0.025em] text-[var(--ink)]">
          {story.title}
        </h1>

        <div className="flex items-center gap-3 pt-1">
          <span className="w-10 h-10 rounded-full bg-[var(--ink)] text-white text-xs font-bold flex items-center justify-center shrink-0">
            {authorInitials(story.author?.name)}
          </span>
          <div className="text-sm">
            <div className="font-semibold text-[var(--ink)]">
              {story.author ? (
                <Link
                  href={`/journal/authors/${story.author._id}`}
                  className="hover:underline underline-offset-4"
                >
                  {story.author.name}
                </Link>
              ) : (
                "Traveler"
              )}
            </div>
            {story.publishedAt && (
              <time
                dateTime={story.publishedAt}
                className="text-xs text-[var(--muted)]"
              >
                {new Date(story.publishedAt).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "UTC",
                })}
              </time>
            )}
          </div>
        </div>
      </header>

      {photoUrls.length > 0 && (
        <HotelPhotoGallery
          hotelName={story.title}
          images={photoUrls}
          heroTransitionName={`story-hero-${id}`}
        />
      )}

      <div className="max-w-[68ch] whitespace-pre-wrap break-words text-lg leading-[1.85] text-[var(--ink)]/90">
        {story.body}
      </div>

      {story.attachedItinerary && (
        <AttachedItineraryCard itinerary={story.attachedItinerary} />
      )}

      <StoryInteractions postId={id} />
    </article>
  );
}

export default function StoryPage({ params }: PageProps) {
  return (
    <PageTransition>
      <main className="mx-auto w-full max-w-4xl flex-1 bg-white px-4 py-12 sm:px-8 sm:py-16 space-y-8">
        <Link
          href="/journal"
          transitionTypes={["nav-back"]}
          className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors group"
        >
          <span className="w-8 h-8 rounded-full border border-[var(--rule)] group-hover:border-[var(--ink)] flex items-center justify-center transition-colors">
            <ArrowLeftIcon className="w-4 h-4" />
          </span>
          <span>Back to Journal</span>
        </Link>

        <SuspenseReveal
          fallback={
            <div className="space-y-6 animate-pulse">
              <div className="h-14 w-3/4 bg-[var(--panel-gray)]" />
              <div className="h-80 bg-[var(--panel-gray)] rounded-none rounded-br-[32px]" />
              <div className="h-40 bg-[var(--panel-gray)]" />
            </div>
          }
        >
          <StoryContent params={params} />
        </SuspenseReveal>
      </main>
    </PageTransition>
  );
}
