import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import StoryInteractions from "../StoryInteractions";

type Story = {
  title: string;
  body: string;
  author: { _id: string; name: string } | null;  tags: string[];
  images?: { _id: string; url: string }[];
  publishedAt?: string;
  likeCount: number;
  commentCount: number;
};

type PageProps = {
  params: Promise<{ id: string }>;
};

async function StoryContent({ params }: PageProps) {
  const { id } = await params;

  if (!/^[a-f\d]{24}$/i.test(id)) notFound();

  const backend = process.env.BACKEND_URL || "http://localhost:3001";
  const response = await fetch(`${backend}/api/posts/${id}`, {
    cache: "no-store",
  });

  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Unable to load this story.");

  const story: Story = await response.json();
  const photos = story.images ?? [];

  return (
    <article>
      <header className="mt-8">
        <h1 className="break-words text-5xl font-bold leading-tight tracking-tight">
          {story.title}
        </h1>

        <p className="mt-4 text-sm">
         By {story.author ? (
            <Link href={`/journal/authors/${story.author._id}`} className="underline">
                {story.author.name}
            </Link>
        ) : "Traveler"}
          {story.publishedAt && (
            <time dateTime={story.publishedAt}>
              {" · "}
              {new Date(story.publishedAt).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
            </time>
          )}
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {story.tags.map((tag) => (
          <Link
            key={tag}
            href={`/journal?tag=${encodeURIComponent(tag)}`}
            className="rounded-full bg-[var(--panel-gray)] px-3 py-1 text-sm hover:underline"
            >
            #{tag}
         </Link>
    ))}
        </div>
      </header>

      {photos[0] && (
        <div className="relative mt-8 aspect-[16/9] overflow-hidden rounded-br-[25px]">
          <Image src={photos[0].url} alt={`Cover photo for ${story.title}`} fill unoptimized className="object-cover" />
        </div>
      )}

      <p className="my-8 whitespace-pre-wrap break-words text-lg leading-8">
        {story.body}
      </p>

      {photos.length > 1 && (
        <div className="mb-8 grid gap-4 sm:grid-cols-2">
          {photos.slice(1).map((photo, index) => (
            <div key={photo._id} className="relative aspect-[4/3] overflow-hidden rounded-br-[25px]">
              <Image src={photo.url} alt={`Photo ${index + 2} from ${story.title}`} fill unoptimized className="object-cover" />
            </div>
          ))}
        </div>
      )}

      <StoryInteractions postId={id} />
    </article>
  );
}

export default function StoryPage({ params }: PageProps) {
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-16">
      <Link href="/journal" className="text-sm hover:underline">
        ← Back to Journal
      </Link>

      <Suspense fallback={<p className="mt-8">Loading story…</p>}>
        <StoryContent params={params} />
      </Suspense>
    </main>
  );
}