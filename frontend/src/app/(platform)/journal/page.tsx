import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";

type Post = {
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

type Results = {
  data: Post[];
  total: number;
  totalPages: number;
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const pill =
  "inline-flex h-12 items-center justify-center rounded-full px-7 font-semibold";

function journalUrl(q: string, tag: string, page = 1) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (tag) params.set("tag", tag);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/journal?${query}` : "/journal";
}

async function JournalResults({ searchParams }: PageProps) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const tag = typeof params.tag === "string" ? params.tag.trim().slice(0, 30) : "";
  const requestedPage = Number(params.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0
    ? requestedPage
    : 1;

  const query = new URLSearchParams({ page: String(page), limit: "10" });
  if (q) query.set("q", q);
  if (tag) query.set("tag", tag);

  let results: Results;
  try {
    const backend = process.env.BACKEND_URL || "http://localhost:3001";
    const response = await fetch(`${backend}/api/posts?${query}`, {
      cache: "no-store",
    });
    if (!response.ok) throw new Error();
    results = await response.json();
  } catch {
    return <p role="alert">Unable to load stories. Refresh the page to try again.</p>;
  }

  return (
    <>
      <form action="/journal" method="get" className="mb-5 flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-2 font-semibold">
          Search stories
          <input
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder="Title, tag or author"
            className="h-12 min-w-0 rounded-br-[25px] border border-[var(--rule)] px-4 font-normal"
          />
        </label>
        {tag && <input type="hidden" name="tag" value={tag} />}
        <button className={`${pill} bg-[var(--ink)] text-white`}>Search</button>
      </form>

      <div className="mb-8 flex flex-wrap items-center gap-4 text-sm">
        <span>{results.total} {results.total === 1 ? "story" : "stories"}</span>
        {tag && (
          <Link href={journalUrl(q, "")} className="rounded-full bg-[var(--panel-gray)] px-3 py-1">
            #{tag} ×
          </Link>
        )}
        {(q || tag) && <Link href="/journal" className="underline">Clear filters</Link>}
      </div>

      {results.data.length === 0 && (
        <div className="rounded-br-[25px] border border-[var(--rule)] p-10">
          <h2 className="text-2xl font-bold">
            {q || tag ? "No results." : page > 1 ? "No stories on this page." : "No stories yet."}
          </h2>
          {page > 1 && (
            <Link href={journalUrl(q, tag)} className="mt-4 inline-block underline">
              Back to page 1
            </Link>
          )}
        </div>
      )}

      <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
        {results.data.map((post) => (
          <article key={post._id} className="min-w-0 border-t border-[var(--ink)] py-6">
            {post.coverImage && (
              <Link href={`/journal/${post._id}`} className="relative mb-5 block aspect-[4/3] overflow-hidden rounded-br-[25px]">
                <Image src={post.coverImage} alt={post.title} fill unoptimized className="object-cover" />
              </Link>
            )}

            <div className="mb-4 flex flex-wrap gap-2">
              {post.tags.map((item) => (
                <Link key={item} href={journalUrl(q, item)}
                  className="rounded-full bg-[var(--panel-gray)] px-3 py-1 text-xs hover:underline">
                  #{item}
                </Link>
              ))}
            </div>

            <h2 className="break-words text-2xl font-bold">
              <Link href={`/journal/${post._id}`} className="hover:underline">{post.title}</Link>
            </h2>

            <p className="mt-3 text-sm">
              By {post.author ? (
                <Link href={`/journal/authors/${post.author._id}`} className="underline">
                  {post.author.name}
                </Link>
              ) : "Traveler"}
              {post.publishedAt && (
                <time dateTime={post.publishedAt}>
                  {" · "}
                  {new Date(post.publishedAt).toLocaleDateString("en-GB", {
                    dateStyle: "long", timeZone: "UTC",
                  })}
                </time>
              )}
            </p>

            <p className="mt-4 line-clamp-3 break-words">{post.excerpt}</p>
            <p className="mt-5 text-sm">{post.likeCount} likes · {post.commentCount} comments</p>
          </article>
        ))}
      </div>

      {results.totalPages > 1 && page <= results.totalPages && (
        <nav aria-label="Journal pages" className="mt-10 flex justify-center gap-5">
          {page > 1 && <Link href={journalUrl(q, tag, page - 1)}>← Previous</Link>}
          <span>Page {page} of {results.totalPages}</span>
          {page < results.totalPages && <Link href={journalUrl(q, tag, page + 1)}>Next →</Link>}
        </nav>
      )}
    </>
  );
}

export default function JournalPage({ searchParams }: PageProps) {
  return (
    <main className="mx-auto w-full max-w-[1440px] px-6 py-16 sm:px-12 lg:px-[60px]">
      <h1 className="text-5xl font-bold leading-none tracking-tight md:text-[64px]">
        Travel Journal
      </h1>
      <p className="mt-5 text-lg text-[var(--muted)]">
        Discover stories, destinations and experiences from fellow travelers.
      </p>
      <div className="mb-12 mt-8 flex flex-wrap gap-4">
        <a href="/journal/new" className={`${pill} bg-[var(--ink)] text-white`}>Write a Story ↗</a>
        <Link href="/journal/my-posts" className={`${pill} border border-[var(--rule)]`}>My Posts</Link>
      </div>
      <Suspense fallback={<p>Loading stories…</p>}>
        <JournalResults searchParams={searchParams} />
      </Suspense>
    </main>
  );
}