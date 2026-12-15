import Link from "next/link";
import { ArrowUpRightIcon } from "@/components/ui/icons";
import { PageTransition, SuspenseReveal } from "@/components/ui/page-transition";
import {
  JournalEmptyState,
  JournalFilterSummary,
  JournalLeadFeature,
  JournalPagination,
  JournalSearchBar,
  JournalSkeleton,
  JournalStoryCard,
  type JournalResultsData,
} from "./JournalGridSections";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function parseJournalParams(params: Record<string, string | string[] | undefined>) {
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const tag = typeof params.tag === "string" ? params.tag.trim().slice(0, 30) : "";
  const requestedPage = Number(params.page);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  return { q, tag, page };
}

async function fetchJournalPosts(
  q: string,
  tag: string,
  page: number
): Promise<JournalResultsData | null> {
  const query = new URLSearchParams({ page: String(page), limit: "10" });
  if (q) query.set("q", q);
  if (tag) query.set("tag", tag);

  try {
    const backend = process.env.BACKEND_URL || "http://localhost:3001";
    const response = await fetch(`${backend}/api/posts?${query}`, {
      cache: "no-store",
    });
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  }
}

async function JournalResults({ searchParams }: PageProps) {
  const { q, tag, page } = parseJournalParams(await searchParams);
  const results = await fetchJournalPosts(q, tag, page);

  if (!results) {
    return (
      <div
        role="alert"
        className="border border-[var(--status-alert)] bg-[var(--status-alert-bg)] px-5 py-4 text-sm text-[var(--status-alert)]"
      >
        Unable to load stories right now. Refresh the page to try again.
      </div>
    );
  }

  const showLeadFeature = page === 1 && !q && !tag && results.data.length > 0;
  const leadPost = showLeadFeature ? results.data[0] : null;
  const gridPosts = showLeadFeature ? results.data.slice(1) : results.data;

  return (
    <div className="space-y-8">
      <JournalSearchBar key={`${q}|${tag}`} q={q} tag={tag} />
      <JournalFilterSummary total={results.total} q={q} tag={tag} />

      {results.data.length === 0 ? (
        <JournalEmptyState q={q} tag={tag} page={page} />
      ) : (
        <>
          {leadPost && <JournalLeadFeature post={leadPost} q={q} />}

          {gridPosts.length > 0 && (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {gridPosts.map((post) => (
                <JournalStoryCard key={post._id} post={post} q={q} />
              ))}
            </div>
          )}
        </>
      )}

      <JournalPagination
        page={page}
        totalPages={results.totalPages}
        q={q}
        tag={tag}
      />
    </div>
  );
}

export default function JournalPage({ searchParams }: PageProps) {
  return (
    <PageTransition>
      <main className="mx-auto w-full max-w-[1440px] flex-1 bg-white px-4 py-12 sm:px-12 lg:px-[60px] sm:py-16 space-y-10">
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[var(--ink)] pb-8">
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              Community Dispatches
            </p>
            <h1 className="text-4xl sm:text-6xl font-bold leading-none tracking-[-0.025em] text-[var(--ink)]">
              Travel Journal
            </h1>
            <p className="text-base sm:text-lg text-[var(--muted)] max-w-xl">
              Field notes, city guides, and route stories shared by fellow Voya travelers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/journal/my-posts"
              transitionTypes={["nav-forward"]}
              className="h-11 px-6 rounded-full border border-[var(--rule)] hover:border-[var(--ink)] text-sm font-semibold text-[var(--ink)] inline-flex items-center transition-[transform,border-color,color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]"
            >
              My Posts
            </Link>
            <Link
              href="/journal/new"
              transitionTypes={["nav-forward"]}
              className="h-11 px-6 rounded-full bg-[var(--ink)] hover:bg-[#303131] text-white text-sm font-bold inline-flex items-center gap-2 transition-[transform,background-color] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] group"
            >
              <span>Write a Story</span>
              <ArrowUpRightIcon className="w-4 h-4 text-white transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>
        </header>

        <SuspenseReveal fallback={<JournalSkeleton />}>
          <JournalResults searchParams={searchParams} />
        </SuspenseReveal>
      </main>
    </PageTransition>
  );
}
