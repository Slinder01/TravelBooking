import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  ChatIcon,
  HeartIcon,
  MapPinIcon,
} from "@/components/ui/icons";
import { PageTransition } from "@/components/ui/page-transition";
import { resolveCityFallbackImage } from "@/lib/hotel-media";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

type AuthorPost = {
  _id: string;
  title: string;
  excerpt: string;
  coverImage?: string;
  tags?: string[];
  publishedAt?: string;
  likeCount?: number;
  commentCount?: number;
};

type Profile = {
  author: { id: string; name: string; joinedAt: string };
  posts: {
    data: AuthorPost[];
    total?: number;
    totalPages: number;
  };
  publicItineraries: { _id: string; title: string; country?: string }[];
};

function authorInitials(name?: string): string {
  const s = (name || "T").trim();
  const parts = s.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return s.slice(0, 2).toUpperCase();
}

async function ProfileContent({ params, searchParams }: Props) {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) notFound();

  const query = await searchParams;
  const requestedPage = Number(query.page);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const backend = process.env.BACKEND_URL || "http://localhost:3001";
  const response = await fetch(`${backend}/api/authors/${id}?page=${page}&limit=10`, {
    cache: "no-store",
  });

  if (response.status === 404) notFound();
  if (!response.ok) {
    return (
      <div
        role="alert"
        className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-5 py-4 text-sm text-[var(--status-alert)]"
      >
        Unable to load this author profile right now. Refresh to try again.
      </div>
    );
  }

  const profile: Profile = await response.json();
  const { author, posts, publicItineraries } = profile;

  return (
    <div className="space-y-12">
      {/* Author Dossier Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-[var(--ink)] pb-8">
        <div className="flex items-start gap-5">
          <div className="w-16 h-16 rounded-none rounded-br-[18px] bg-[var(--ink)] text-white text-xl font-bold flex items-center justify-center shrink-0">
            {authorInitials(author.name)}
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              Voya Contributor
            </p>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.025em] text-[var(--ink)] leading-none">
              {author.name}
            </h1>
            <p className="text-sm text-[var(--muted)]">
              Member since{" "}
              {new Date(author.joinedAt).toLocaleDateString("en-GB", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6 text-sm tabular-nums">
          <div>
            <div className="text-2xl font-bold text-[var(--ink)]">
              {posts.total ?? posts.data.length}
            </div>
            <div className="text-xs text-[var(--muted)]">Stories</div>
          </div>
          <div className="h-8 w-px bg-[var(--rule)]" />
          <div>
            <div className="text-2xl font-bold text-[var(--ink)]">
              {publicItineraries.length}
            </div>
            <div className="text-xs text-[var(--muted)]">Public Itineraries</div>
          </div>
        </div>
      </header>

      {/* Published Stories */}
      <section className="space-y-5">
        <h2 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
          Published stories
        </h2>

        {posts.data.length === 0 ? (
          <div className="border border-[var(--rule)] bg-white p-8 rounded-none rounded-br-[25px] text-sm text-[var(--muted)]">
            No published stories on this page.
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {posts.data.map((post) => {
              const cover =
                post.coverImage &&
                (post.coverImage.startsWith("http") || post.coverImage.startsWith("/"))
                  ? post.coverImage
                  : resolveCityFallbackImage("Cairo");
              return (
                <article
                  key={post._id}
                  className="border border-[var(--rule)] hover:border-[var(--ink)] bg-white rounded-none rounded-br-[25px] overflow-hidden flex flex-col justify-between transition-colors group"
                >
                  <div>
                    <Link
                      href={`/journal/${post._id}`}
                      transitionTypes={["nav-forward"]}
                      className="block relative aspect-[16/9] overflow-hidden bg-[var(--panel-gray)]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={cover}
                        alt={post.title}
                        loading="lazy"
                        className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    </Link>

                    <div className="p-6 pb-0 space-y-2.5">
                      {post.tags && post.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {post.tags.slice(0, 3).map((tag) => (
                            <Link
                              key={tag}
                              href={`/journal?tag=${encodeURIComponent(tag)}`}
                              className="px-2.5 py-0.5 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] text-[11px] font-medium text-[var(--ink)]"
                            >
                              #{tag}
                            </Link>
                          ))}
                        </div>
                      )}
                      <h3 className="text-xl font-bold leading-snug text-[var(--ink)] line-clamp-2 break-words">
                        <Link
                          href={`/journal/${post._id}`}
                          className="hover:underline underline-offset-4"
                        >
                          {post.title}
                        </Link>
                      </h3>
                      <p className="text-sm text-[var(--muted)] line-clamp-3 break-words">
                        {post.excerpt}
                      </p>
                    </div>
                  </div>

                  <div className="p-6 pt-4 mt-4 border-t border-[var(--rule)] flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
                    <span>
                      {post.publishedAt
                        ? new Date(post.publishedAt).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            timeZone: "UTC",
                          })
                        : "Published"}
                    </span>
                    <div className="flex items-center gap-3 font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <HeartIcon className="w-3.5 h-3.5 text-[var(--terracotta)]" />
                        {post.likeCount ?? 0}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ChatIcon className="w-3.5 h-3.5 text-[var(--ink)]" />
                        {post.commentCount ?? 0}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {posts.totalPages > 1 && (
          <nav
            aria-label="Author story pages"
            className="pt-2 flex items-center gap-3 text-xs font-semibold"
          >
            {page > 1 && (
              <Link
                href={`?page=${page - 1}`}
                className="h-9 px-4 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] inline-flex items-center gap-1.5"
              >
                <ArrowLeftIcon className="w-3.5 h-3.5" />
                <span>Previous</span>
              </Link>
            )}
            {page < posts.totalPages && (
              <Link
                href={`?page=${page + 1}`}
                className="h-9 px-4 rounded-full bg-[var(--ink)] text-white inline-flex items-center gap-1.5"
              >
                <span>Next</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            )}
          </nav>
        )}
      </section>

      {/* Clickable Public Itineraries */}
      <section className="space-y-5">
        <h2 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
          Public itineraries
        </h2>
        {publicItineraries.length === 0 ? (
          <div className="border border-[var(--rule)] bg-white p-8 rounded-none rounded-br-[25px] text-sm text-[var(--muted)]">
            No public itineraries shared yet.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {publicItineraries.map((trip) => (
              <Link
                key={trip._id}
                href={`/itineraries/public/${trip._id}`}
                className="border border-[var(--rule)] hover:border-[var(--ink)] bg-white p-5 rounded-none rounded-br-[22px] flex items-center justify-between gap-4 transition-colors group"
              >
                <div className="min-w-0">
                  <div className="font-bold text-base text-[var(--ink)] truncate group-hover:underline underline-offset-4">
                    {trip.title}
                  </div>
                  {trip.country && (
                    <div className="mt-1 text-xs text-[var(--muted)] inline-flex items-center gap-1">
                      <MapPinIcon className="w-3.5 h-3.5" />
                      <span>{trip.country}</span>
                    </div>
                  )}
                </div>
                <ArrowUpRightIcon className="w-4 h-4 text-[var(--ink)] shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function AuthorPage(props: Props) {
  return (
    <PageTransition>
      <main className="mx-auto w-full max-w-5xl flex-1 bg-white px-4 py-12 sm:px-8 sm:py-16 space-y-8">
        <Link
          href="/journal"
          className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors group"
        >
          <span className="w-8 h-8 rounded-full border border-[var(--rule)] group-hover:border-[var(--ink)] flex items-center justify-center transition-colors">
            <ArrowLeftIcon className="w-4 h-4" />
          </span>
          <span>Back to Journal</span>
        </Link>

        <Suspense
          fallback={
            <div className="space-y-6 animate-pulse">
              <div className="h-24 bg-[var(--panel-gray)]" />
              <div className="grid gap-6 md:grid-cols-2">
                <div className="h-64 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
                <div className="h-64 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]" />
              </div>
            </div>
          }
        >
          <ProfileContent {...props} />
        </Suspense>
      </main>
    </PageTransition>
  );
}
