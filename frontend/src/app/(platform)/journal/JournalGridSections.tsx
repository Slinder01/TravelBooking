import { ViewTransition } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  ChatIcon,
  CloseIcon,
  HeartIcon,
  NotebookIcon,
  SearchIcon,
} from "@/components/ui/icons";
import { resolveCityFallbackImage } from "@/lib/hotel-media";
import { journalUrl } from "@/lib/journal-api";

export type JournalPost = {
  _id: string;
  title: string;
  excerpt: string;
  tags: string[];
  publishedAt?: string;
  coverImage?: string;
  likeCount: number;
  commentCount: number;
  author: { _id: string; name: string } | null;
};

export type JournalResultsData = {
  data: JournalPost[];
  total: number;
  totalPages: number;
};

const JOURNAL_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const JOURNAL_SKELETON_IDS = ["journal-skel-1", "journal-skel-2", "journal-skel-3"];

function authorInitials(name?: string): string {
  const s = (name || "T").trim();
  const parts = s.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return s.slice(0, 2).toUpperCase();
}

function resolvePostCover(post: JournalPost): string {
  if (
    post.coverImage &&
    (post.coverImage.startsWith("http") || post.coverImage.startsWith("/"))
  ) {
    return post.coverImage;
  }
  const haystack = `${post.title} ${post.tags.join(" ")}`.toLowerCase();
  if (haystack.includes("luxor")) return resolveCityFallbackImage("Luxor");
  if (haystack.includes("dubai")) return resolveCityFallbackImage("Dubai");
  if (haystack.includes("london")) return resolveCityFallbackImage("London");
  return resolveCityFallbackImage("Cairo");
}

function formatDate(iso?: string): string | null {
  if (!iso) return null;
  return JOURNAL_DATE_FORMATTER.format(new Date(iso));
}

export function JournalSearchBar({ q, tag }: { q: string; tag: string }) {
  return (
    <form
      action="/journal"
      method="get"
      className="bg-white border border-[var(--rule)] rounded-none rounded-br-[28px] p-4 sm:p-5 shadow-[0_12px_36px_rgba(32,33,33,0.05)] flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
    >
      <label className="relative flex-1 block">
        <span className="sr-only">Search stories</span>
        <SearchIcon className="w-4 h-4 text-[var(--muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          name="q"
          defaultValue={q}
          maxLength={100}
          placeholder="Search stories by title, destination, tag, or author..."
          className="w-full h-11 pl-11 pr-4 border border-[var(--rule)] focus:border-[var(--ink)] focus:outline-none bg-white text-sm text-[var(--ink)] placeholder:text-[var(--muted)] rounded-none"
        />
      </label>
      {tag && <input type="hidden" name="tag" value={tag} />}
      <button
        type="submit"
        className="h-11 px-7 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer group shrink-0"
      >
        <span>Search</span>
        <ArrowUpRightIcon className="w-4 h-4 text-white transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </button>
    </form>
  );
}

export function JournalFilterSummary({
  total,
  q,
  tag,
}: {
  total: number;
  q: string;
  tag: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm tabular-nums">
      <span className="text-[var(--muted)]">
        {total} {total === 1 ? "published story" : "published stories"}
      </span>
      {(q || tag) && (
        <div className="flex flex-wrap items-center gap-2.5">
          {tag && (
            <Link
              href={journalUrl(q, "")}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--ink)] text-white text-xs font-semibold"
            >
              <span>#{tag}</span>
              <CloseIcon className="w-3 h-3" />
            </Link>
          )}
          <Link
            href="/journal"
            className="text-xs font-semibold text-[var(--ink)] underline underline-offset-4 hover:opacity-75"
          >
            Clear filters
          </Link>
        </div>
      )}
    </div>
  );
}

export function JournalEmptyState({
  q,
  tag,
  page,
}: {
  q: string;
  tag: string;
  page: number;
}) {
  const hasFilter = Boolean(q || tag);
  let heading = "No stories published yet";
  if (hasFilter) heading = "No matching stories found";
  else if (page > 1) heading = "No stories on this page";

  return (
    <div className="border border-[var(--rule)] bg-white rounded-none rounded-br-[28px] p-12 text-center space-y-3">
      <div className="w-12 h-12 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] mx-auto flex items-center justify-center text-[var(--ink)]">
        <NotebookIcon className="w-5 h-5" />
      </div>
      <h2 className="text-2xl font-bold text-[var(--ink)]">{heading}</h2>
      <p className="text-sm text-[var(--muted)]">
        {hasFilter
          ? "Try broadening your search keyword or clearing active tag filters."
          : "Be the first traveler to share a field note or route guide."}
      </p>
      {page > 1 && (
        <Link
          href={journalUrl(q, tag)}
          className="inline-flex h-10 items-center px-5 rounded-full border border-[var(--ink)] text-xs font-bold text-[var(--ink)] mt-2"
        >
          Back to page 1
        </Link>
      )}
    </div>
  );
}

function JournalAuthorRow({
  author,
  publishedAt,
  likeCount,
  commentCount,
  compact = false,
}: {
  author: JournalPost["author"];
  publishedAt?: string;
  likeCount: number;
  commentCount: number;
  compact?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={
            compact
              ? "w-7 h-7 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] text-[var(--ink)] text-[11px] font-bold flex items-center justify-center shrink-0"
              : "w-8 h-8 rounded-full bg-[var(--ink)] text-white text-xs font-bold flex items-center justify-center shrink-0"
          }
        >
          {authorInitials(author?.name)}
        </span>
        <div className="min-w-0 text-xs">
          <div className="font-semibold text-[var(--ink)] truncate">
            {author ? (
              <Link href={`/journal/authors/${author._id}`} className="hover:underline">
                {author.name}
              </Link>
            ) : (
              "Traveler"
            )}
          </div>
          {publishedAt && (
            <time dateTime={publishedAt} className="text-[var(--muted)]">
              {formatDate(publishedAt)}
            </time>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 text-xs font-semibold text-[var(--muted)] tabular-nums shrink-0">
        <span className="inline-flex items-center gap-1">
          <HeartIcon className="w-3.5 h-3.5 text-[var(--terracotta)]" />
          {likeCount}
        </span>
        <span className="inline-flex items-center gap-1">
          <ChatIcon className="w-3.5 h-3.5 text-[var(--ink)]" />
          {commentCount}
        </span>
      </div>
    </div>
  );
}

export function JournalLeadFeature({ post, q }: { post: JournalPost; q: string }) {
  return (
    <article className="border border-[var(--rule)] hover:border-[var(--ink)] bg-white rounded-none rounded-br-[35px] overflow-hidden transition-colors grid grid-cols-1 lg:grid-cols-12 group">
      <ViewTransition name={`story-hero-${post._id}`} share="vt-morph" default="none">
        <Link
          href={`/journal/${post._id}`}
          transitionTypes={["nav-forward"]}
          className="lg:col-span-7 relative h-[260px] sm:h-[360px] lg:h-auto lg:min-h-[400px] overflow-hidden bg-[var(--panel-gray)] block"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolvePostCover(post)}
            alt={post.title}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        </Link>
      </ViewTransition>

      <div className="lg:col-span-5 p-7 sm:p-10 flex flex-col justify-between gap-6">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {post.tags.slice(0, 5).map((item) => (
              <Link
                key={item}
                href={journalUrl(q, item)}
                className="px-2.5 py-0.5 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-medium text-[var(--ink)] transition-colors"
              >
                #{item}
              </Link>
            ))}
          </div>

          <h2 className="text-3xl sm:text-4xl font-bold leading-[1.08] tracking-[-0.02em] text-[var(--ink)] line-clamp-3 break-words">
            <Link
              href={`/journal/${post._id}`}
              transitionTypes={["nav-forward"]}
              className="hover:underline underline-offset-4"
            >
              {post.title}
            </Link>
          </h2>

          <p className="text-sm sm:text-base leading-relaxed text-[var(--muted)] line-clamp-4 break-words">
            {post.excerpt}
          </p>
        </div>

        <div className="pt-5 border-t border-[var(--rule)] space-y-4">
          <JournalAuthorRow
            author={post.author}
            publishedAt={post.publishedAt}
            likeCount={post.likeCount}
            commentCount={post.commentCount}
          />

          <Link
            href={`/journal/${post._id}`}
            transitionTypes={["nav-forward"]}
            className="inline-flex items-center gap-2 text-sm font-bold text-[var(--ink)] group/read"
          >
            <span>Read full story</span>
            <ArrowUpRightIcon className="w-4 h-4 transition-transform group-hover/read:translate-x-0.5 group-hover/read:-translate-y-0.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function JournalStoryCard({ post, q }: { post: JournalPost; q: string }) {
  return (
    <article className="border border-[var(--rule)] hover:border-[var(--ink)] bg-white rounded-none rounded-br-[25px] overflow-hidden flex flex-col justify-between transition-colors group">
      <div>
        <ViewTransition name={`story-hero-${post._id}`} share="vt-morph" default="none">
          <Link
            href={`/journal/${post._id}`}
            transitionTypes={["nav-forward"]}
            className="relative block aspect-[16/10] overflow-hidden bg-[var(--panel-gray)]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={resolvePostCover(post)}
              alt={post.title}
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            />
          </Link>
        </ViewTransition>

        <div className="p-6 pb-0 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {post.tags.slice(0, 3).map((item) => (
              <Link
                key={item}
                href={journalUrl(q, item)}
                className="px-2.5 py-0.5 rounded-full bg-[var(--panel-gray)] border border-[var(--rule)] hover:border-[var(--ink)] text-[11px] font-medium text-[var(--ink)] transition-colors"
              >
                #{item}
              </Link>
            ))}
          </div>

          <h2 className="text-xl font-bold leading-snug tracking-tight text-[var(--ink)] line-clamp-2 break-words">
            <Link
              href={`/journal/${post._id}`}
              transitionTypes={["nav-forward"]}
              className="hover:underline underline-offset-4"
            >
              {post.title}
            </Link>
          </h2>

          <p className="text-sm text-[var(--muted)] leading-relaxed line-clamp-3 break-words">
            {post.excerpt}
          </p>
        </div>
      </div>

      <div className="p-6 pt-5 mt-5 border-t border-[var(--rule)]">
        <JournalAuthorRow
          author={post.author}
          publishedAt={post.publishedAt}
          likeCount={post.likeCount}
          commentCount={post.commentCount}
          compact
        />
      </div>
    </article>
  );
}

export function JournalPagination({
  page,
  totalPages,
  q,
  tag,
}: {
  page: number;
  totalPages: number;
  q: string;
  tag: string;
}) {
  if (totalPages <= 1 || page > totalPages) return null;

  return (
    <nav
      aria-label="Journal pages"
      className="pt-4 flex items-center justify-between border-t border-[var(--rule)] text-sm tabular-nums"
    >
      <span className="text-xs text-[var(--muted)]">
        Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-2.5">
        {page > 1 && (
          <Link
            href={journalUrl(q, tag, page - 1)}
            className="h-10 px-5 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeftIcon className="w-3.5 h-3.5" />
            <span>Previous</span>
          </Link>
        )}
        {page < totalPages && (
          <Link
            href={journalUrl(q, tag, page + 1)}
            className="h-10 px-5 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Next</span>
            <ArrowRightIcon className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>
    </nav>
  );
}

export function JournalSkeleton() {
  return (
    <div className="space-y-8 animate-pulse">
      <div className="h-20 bg-[var(--panel-gray)] rounded-none rounded-br-[28px]" />
      <div className="h-80 bg-[var(--panel-gray)] rounded-none rounded-br-[35px]" />
      <div className="grid gap-6 md:grid-cols-3">
        {JOURNAL_SKELETON_IDS.map((id) => (
          <div
            key={id}
            className="h-80 bg-[var(--panel-gray)] rounded-none rounded-br-[25px]"
          />
        ))}
      </div>
    </div>
  );
}
