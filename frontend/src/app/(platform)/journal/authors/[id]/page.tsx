import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

type Profile = {
  author: { id: string; name: string; joinedAt: string };
  posts: {
    data: { _id: string; title: string; excerpt: string }[];
    totalPages: number;
  };
  publicItineraries: { _id: string; title: string; country?: string }[];
};

async function ProfileContent({ params, searchParams }: Props) {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) notFound();

  const query = await searchParams;
  const requestedPage = Number(query.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0
    ? requestedPage
    : 1;

  const backend = process.env.BACKEND_URL || "http://localhost:3001";
  const response = await fetch(`${backend}/api/authors/${id}?page=${page}&limit=10`, {
    cache: "no-store",
  });

  if (response.status === 404) notFound();
  if (!response.ok) return <p role="alert">Unable to load this author. Refresh to try again.</p>;

  const profile: Profile = await response.json();
  const { author, posts, publicItineraries } = profile;

  return (
    <>
      <h1 className="mt-8 text-5xl font-bold tracking-tight">{author.name}</h1>
      <p className="mt-3 text-sm">
        Joined {new Date(author.joinedAt).toLocaleDateString("en-GB", {
          dateStyle: "long", timeZone: "UTC",
        })}
      </p>

      <section className="mt-12">
        <h2 className="mb-5 text-2xl font-bold">Published stories</h2>
        {posts.data.length === 0 && <p>No published stories on this page.</p>}
        {posts.data.map((post) => (
          <article key={post._id} className="border-t border-[var(--rule)] py-5">
            <Link href={`/journal/${post._id}`} className="text-xl font-semibold hover:underline">
              {post.title}
            </Link>
            <p className="mt-2 break-words">{post.excerpt}</p>
          </article>
        ))}
        <nav aria-label="Author story pages" className="mt-3 flex gap-5">
          {page > 1 && <Link href={`?page=${page - 1}`}>← Previous</Link>}
          {page < posts.totalPages && <Link href={`?page=${page + 1}`}>Next →</Link>}
        </nav>
      </section>

      <section className="mt-12">
        <h2 className="mb-5 text-2xl font-bold">Public itineraries</h2>
        {publicItineraries.length === 0 && <p>No public itineraries yet.</p>}
        <ul>
          {publicItineraries.map((trip) => (
            <li key={trip._id} className="border-t border-[var(--rule)] py-4">
              <strong>{trip.title}</strong>{trip.country && ` · ${trip.country}`}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export default function AuthorPage(props: Props) {
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-16">
      <Link href="/journal" className="text-sm hover:underline">← Back to Journal</Link>
      <Suspense fallback={<p className="mt-8">Loading author…</p>}>
        <ProfileContent {...props} />
      </Suspense>
    </main>
  );
}