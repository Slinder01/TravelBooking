"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/providers/auth-provider";
import StoryImages, { type StoryImage } from "../StoryImages";
type MyPost = {
  _id: string;
  title: string;
  status: "draft" | "published";
  createdAt: string;
  publishedAt?: string;
  likeCount: number;
  commentCount: number;
};

type PostDetails = MyPost & {
  body: string;
  tags: string[];
  images?: StoryImage[];
};

type PostsResponse = {
  data: MyPost[];
  total: number;
  page: number;
  totalPages: number;
};

export default function MyPostsPage() {
  const { user, isLoading } = useAuth();

  const [posts, setPosts] = useState<MyPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [selectedPost, setSelectedPost] =
    useState<PostDetails | null>(null);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
    const [editBody, setEditBody] = useState("");
    const [editTags, setEditTags] = useState("");
    const [saving, setSaving] = useState(false);
    const [actionError, setActionError] = useState("");
    const [deleting, setDeleting] = useState(false);
    const [imageBusy, setImageBusy] = useState(false);

  useEffect(() => {
    if (!user) return;

    const controller = new AbortController();

    async function fetchPosts() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `/api/posts/mine?page=${page}&limit=10`,
          {
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Unable to load your posts.");
        }

        const result: PostsResponse = await response.json();

        setPosts(result.data);
        setTotalPages(result.totalPages);
      } catch {
        if (!controller.signal.aborted) {
          setError("Unable to load your posts. Please try again.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchPosts();

    return () => controller.abort();
  }, [user, page]);

  function startEditing() {
  if (!selectedPost) return;

  setEditTitle(selectedPost.title);
  setEditBody(selectedPost.body);
  setEditTags(selectedPost.tags.join(", "));
  setActionError("");
  setPublishError("");
  setEditing(true);
}

async function saveChanges() {
  if (!selectedPost || saving) return;

  setActionError("");

  if (!editTitle.trim() || !editBody.trim()) {
    setActionError("Title and story are required.");
    return;
  }

  const tags = [
    ...new Set(
      editTags
        .split(",")
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean)
    ),
  ];

  if (tags.length > 5) {
    setActionError("Maximum 5 tags allowed.");
    return;
  }

  if (tags.some((tag) => tag.length > 30)) {
    setActionError("Each tag must be at most 30 characters.");
    return;
  }

  setSaving(true);

  try {
    const response = await fetch(
      `/api/posts/${selectedPost._id}`,
      {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: editTitle.trim(),
          body: editBody.trim(),
          tags,
        }),
      }
    );

    if (!response.ok) {
      throw new Error("Unable to update story.");
    }

    const updatedPost: PostDetails = await response.json();

    setSelectedPost(updatedPost);

    setPosts((previous) =>
      previous.map((post) =>
        post._id === updatedPost._id
          ? { ...post, ...updatedPost }
          : post
      )
    );

    setEditing(false);
  } catch {
    setActionError("Unable to save changes. Please try again.");
  } finally {
    setSaving(false);
  }
}

async function deletePost() {
  if (!selectedPost || deleting) return;

  const confirmed = window.confirm(
    "Permanently delete this story and its images, likes and comments?"
  );

  if (!confirmed) return;

  setDeleting(true);
  setActionError("");

  try {
    const response = await fetch(
      `/api/posts/${selectedPost._id}`,
      {
        method: "DELETE",
        credentials: "include",
      }
    );

    if (!response.ok) {
      throw new Error("Unable to delete story.");
    }

    window.location.reload();
  } catch {
    setActionError("Unable to delete story. Please try again.");
    setDeleting(false);
  }
}

  async function publishPost(id: string) {
  if (publishing) return;

  const confirmed = window.confirm(
    "Publish this story? It will be visible to everyone."
  );

  if (!confirmed) return;

  setPublishing(true);
  setPublishError("");

  try {
    const response = await fetch(`/api/posts/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({
        status: "published",
      }),
    });

    if (!response.ok) {
      throw new Error("Unable to publish this story.");
    }

    window.location.assign("/journal");
    } catch {
        setPublishError(
        "Could not publish your story. Please try again."
        );
        setPublishing(false);
    }
  }
  async function openPost(id: string) {
    setOpening(true);
    setOpenError("");
    setPublishError("");
    try {
      const response = await fetch(`/api/posts/${id}`, {
        credentials: "include",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Unable to open this story.");
      }

      const result: PostDetails = await response.json();

      setSelectedPost(result);
      window.scrollTo({ top: 0 });
    } catch {
      setOpenError("Unable to open this story. Please try again.");
    } finally {
      setOpening(false);
    }
  }

  if (isLoading) {
    return <p className="p-16 text-center">Loading...</p>;
  }

  if (!user) {
    return (
      <main className="text-center py-24 px-6">
        <h1 className="text-4xl font-bold">
          Your stories await.
        </h1>

        <p className="mt-4 text-[var(--muted)]">
          Sign in to access your posts and drafts.
        </p>

        <Link
          href="/login"
          className="inline-flex items-center mt-8 bg-[var(--ink)] text-white rounded-full h-12 px-8"
        >
          Sign In
        </Link>
      </main>
    );
  }

  if (selectedPost && editing) {
  return (
    <main className="w-full max-w-4xl mx-auto px-6 py-16">
      <h1 className="text-5xl font-bold tracking-tight">
        Edit Story
      </h1>

      <div className="mt-10 space-y-8">
        <div>
          <label className="block font-semibold mb-3">
            Story title
          </label>

          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            maxLength={150}
            disabled={saving}
            className="w-full border border-[var(--rule)] rounded-br-[25px] p-5 outline-none focus:border-[var(--ink)]"
          />
        </div>

        <div>
          <label className="block font-semibold mb-3">
            Your story
          </label>

          <textarea
            value={editBody}
            onChange={(e) => setEditBody(e.target.value)}
            rows={12}
            disabled={saving}
            className="w-full border border-[var(--rule)] rounded-br-[25px] p-5 outline-none focus:border-[var(--ink)]"
          />
        </div>

        <div>
          <label className="block font-semibold mb-3">
            Tags
          </label>

          <input
            type="text"
            value={editTags}
            onChange={(e) => setEditTags(e.target.value)}
            disabled={saving}
            className="w-full border border-[var(--rule)] rounded-br-[25px] p-5 outline-none focus:border-[var(--ink)]"
          />

          <p className="mt-2 text-sm text-[var(--muted)]">
            Separate tags with commas. Maximum 5 tags.
          </p>
        </div>

        {actionError && (
          <p className="text-red-700 text-sm" role="alert">
            {actionError}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-4 border-t border-[var(--rule)] pt-8">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setEditing(false);
              setActionError("");
            }}
            className="h-12 px-7 rounded-full border border-[var(--rule)] cursor-pointer font-semibold"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={saveChanges}
            disabled={saving}
            className="h-12 px-7 rounded-full bg-[#000d10] text-white font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </main>
  );
}

  if (selectedPost) {
    return (
      <main className="w-full max-w-4xl mx-auto px-6 py-16">
        <button
            type="button"
            onClick={() => setSelectedPost(null)}
            className="text-sm cursor-pointer hover:underline"
            disabled={imageBusy || publishing || deleting}
            >
            ← Back to My Posts
        </button>
        <p className="mt-10 text-sm capitalize text-[var(--muted)]">
          {selectedPost.status}
        </p>

        <h1 className="mt-4 text-5xl font-bold tracking-tight break-words">
          {selectedPost.title}
        </h1>

        <div className="flex flex-wrap gap-2 mt-6">
          {selectedPost.tags.map((tag) => (
            <span
              key={tag}
              className="bg-[var(--panel-gray)] rounded-full px-4 py-2 text-sm"
            >
              #{tag}
            </span>
          ))}
        </div>

        <p className="mt-10 text-lg leading-8 whitespace-pre-wrap break-words">
          {selectedPost.body}
        </p>

        <StoryImages
            key={selectedPost._id}
            postId={selectedPost._id}
            initialImages={selectedPost.images ?? []}
            disabled={publishing || deleting || imageBusy}
            onBusyChange={setImageBusy}
            onChange={(images) => {
                setSelectedPost((previous) =>
                previous ? { ...previous, images } : previous);
            }}
        />

        {actionError && (
  <p className="mt-6 text-red-700 text-sm" role="alert">
    {actionError}
  </p>
)}

<div className="flex flex-wrap gap-4 mt-10">
  <button
    type="button"
    onClick={startEditing}
    disabled={publishing || deleting || imageBusy}
    className="h-12 px-7 rounded-full border border-[var(--rule)] font-semibold cursor-pointer hover:bg-[var(--panel-gray)]"
  >
    Edit Story
  </button>

  <button
    type="button"
    onClick={deletePost}
    disabled={publishing || deleting || imageBusy}
    className="h-12 px-7 rounded-full border border-red-300 text-red-700 font-semibold cursor-pointer hover:bg-red-50"
  >
    {deleting ? "Deleting..." : "Delete Story"}
  </button>
</div>

        {publishError && (
  <p role="alert" className="mt-6 text-red-700 text-sm">
    {publishError}
  </p>
)}

{selectedPost.status === "draft" && (
  <div className="mt-12 pt-8 border-t border-[var(--rule)] flex justify-end">
    <button
      type="button"
      onClick={() => publishPost(selectedPost._id)}
      disabled={publishing || deleting || imageBusy}
      className="inline-flex items-center justify-center h-12 px-7 rounded-full bg-[var(--ink)] text-white font-semibold cursor-pointer hover:bg-[var(--ink-hover)] transition-colors disabled:opacity-50"
    >
      {publishing ? "Publishing..." : "Publish Story ↗"}
    </button>
    </div>
    )}
      </main>
    );
  }

  return (
    <main className="w-full max-w-6xl mx-auto px-6 py-16">
      <Link
        href="/journal"
        className="text-sm text-[var(--muted)] hover:text-[var(--ink)]"
      >
        ← Back to Journal
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-6 mt-8 mb-14">
        <div>
          <h1 className="text-5xl md:text-[64px] font-bold tracking-tight leading-none">
            My Posts
          </h1>

          <p className="mt-4 text-[var(--muted)]">
            Your published stories and private drafts.
          </p>
        </div>

        <a
          href="/journal/new"
          className="inline-flex items-center justify-center bg-[var(--ink)] text-white rounded-full h-12 px-7 font-semibold hover:bg-[var(--ink-hover)]"
        >
          Write a Story ↗
        </a>
      </div>

      {loading && <p>Loading your stories...</p>}

      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}

      {openError && (
        <p role="alert" className="text-red-700 mb-5">
          {openError}
        </p>
      )}

      {!loading && !error && posts.length === 0 && (
        <div className="border border-[var(--rule)] rounded-br-[25px] py-20 text-center">
          <h2 className="text-3xl font-bold">
            No stories yet.
          </h2>

          <p className="mt-3 text-[var(--muted)]">
            Start writing your first travel story.
          </p>
        </div>
      )}

      {!loading && !error && (
        <div>
          {posts.map((post) => (
            <article
              key={post._id}
              className="border-t border-[var(--rule)] py-8 flex flex-col md:flex-row md:items-center justify-between gap-6"
            >
              <div className="min-w-0">
                <span
                  className={`inline-block px-4 py-1.5 rounded-full text-xs font-semibold ${
                    post.status === "draft"
                      ? "bg-[#faf2ec] text-[#935535]"
                      : "bg-[#eaf2f0] text-[#1f4e46]"
                  }`}
                >
                  {post.status === "draft"
                    ? "Draft"
                    : "Published"}
                </span>

                <h2 className="mt-4 text-2xl font-bold tracking-tight break-words">
                  {post.title}
                </h2>

                <p className="mt-2 text-sm text-[var(--muted)]">
                  {new Date(post.createdAt).toLocaleDateString(
                    "en-GB",
                    {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    }
                  )}
                </p>

                <div className="mt-4 flex gap-5 text-sm">
                  <span>{post.likeCount} likes</span>
                  <span>{post.commentCount} comments</span>
                </div>
              </div>

              <button
                onClick={() => openPost(post._id)}
                disabled={opening}
                className="border border-[var(--rule)] rounded-full px-6 h-12 font-semibold cursor-pointer hover:bg-[var(--ink)] hover:text-white transition-colors disabled:opacity-50 shrink-0"
              >
                {post.status === "draft"
                  ? "Open Draft ↗"
                  : "View Story ↗"}
              </button>
            </article>
          ))}
        </div>
      )}

      {!loading && !error && totalPages > 1 && (
        <div className="flex items-center justify-center gap-6 mt-12">
          <button
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
            className="cursor-pointer disabled:opacity-30"
          >
            ← Previous
          </button>

          <span>
            {page} / {totalPages}
          </span>

          <button
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
            className="cursor-pointer disabled:opacity-30"
          >
            Next →
          </button>
        </div>
      )}
    </main>
  );
}