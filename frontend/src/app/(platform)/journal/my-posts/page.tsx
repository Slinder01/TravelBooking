"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { EditorialConfirmDialog } from "@/components/ui/micro-interactions";
import { PageTransition } from "@/components/ui/page-transition";
import { useAuth } from "@/components/providers/auth-provider";
import {
  attachItineraryToPost,
  deletePostById,
  fetchMyPosts,
  fetchPostDetails,
  fetchUserItinerariesForPicker,
  parseStoryTags,
  publishPostById,
  updatePostContent,
  type MyPost,
  type PostDetails,
} from "@/lib/journal-api";
import type { ItinerarySummaryItem } from "@/types/itineraries";
import {
  MyPostDetailView,
  MyPostEditorView,
  MyPostsListView,
  MyPostsSignedOut,
} from "./MyPostsViews";

function validatePostEdits(title: string, body: string, rawTags: string): string | null {
  if (!title.trim() || !body.trim()) {
    return "Title and story are required.";
  }

  const tags = parseStoryTags(rawTags);
  if (tags.length > 5) {
    return "Maximum 5 tags allowed.";
  }

  if (tags.some((tag) => tag.length > 30)) {
    return "Each tag must be at most 30 characters.";
  }

  return null;
}

function MyPostsContent() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [posts, setPosts] = useState<MyPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [selectedPost, setSelectedPost] = useState<PostDetails | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [confirmMode, setConfirmMode] = useState<"delete" | "publish" | null>(null);
  const [openError, setOpenError] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editItineraryId, setEditItineraryId] = useState("");
  const [initialItineraryId, setInitialItineraryId] = useState("");
  const [itineraries, setItineraries] = useState<ItinerarySummaryItem[]>([]);
  const [itinerariesLoadedFor, setItinerariesLoadedFor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);

  useEffect(() => {
    if (!user) return;

    const controller = new AbortController();
    let active = true;

    fetchMyPosts(page, controller.signal)
      .then((result) => {
        if (!active || controller.signal.aborted) return;
        setPosts(result.data);
        setTotalPages(result.totalPages);
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        setError("Unable to load your posts. Please try again.");
      })
      .finally(() => {
        setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [user, page]);

  const loadingItineraries = Boolean(user) && itinerariesLoadedFor !== user?.id;

  useEffect(() => {
    if (!user) return;
    let active = true;
    const uid = user.id;
    fetchUserItinerariesForPicker()
      .then((items) => {
        if (active) setItineraries(items);
      })
      .catch(() => {
        if (active) setItineraries([]);
      })
      .finally(() => {
        if (active) setItinerariesLoadedFor(uid);
      });
    return () => {
      active = false;
    };
  }, [user]);

  function handlePageChange(nextPage: number) {
    setLoading(true);
    setError("");
    setPage(nextPage);
  }

  function startEditing() {
    if (!selectedPost) return;
    const currentItineraryId = selectedPost.attachedItinerary?._id ?? "";
    setEditTitle(selectedPost.title);
    setEditBody(selectedPost.body);
    setEditTags(selectedPost.tags.join(", "));
    setEditItineraryId(currentItineraryId);
    setInitialItineraryId(currentItineraryId);
    setActionError("");
    setPublishError("");
    setEditing(true);
  }

  async function saveChanges() {
    if (!selectedPost || saving) return;

    setActionError("");
    const validationError = validatePostEdits(editTitle, editBody, editTags);
    if (validationError) {
      setActionError(validationError);
      return;
    }

    setSaving(true);
    try {
      await updatePostContent(selectedPost._id, {
        title: editTitle.trim(),
        body: editBody.trim(),
        tags: parseStoryTags(editTags),
      });
      if (editItineraryId !== initialItineraryId) {
        await attachItineraryToPost(selectedPost._id, editItineraryId || null);
      }
      const refreshedPost = await fetchPostDetails(selectedPost._id);
      setSelectedPost(refreshedPost);
      setPosts((previous) =>
        previous.map((post) =>
          post._id === refreshedPost._id ? { ...post, ...refreshedPost } : post
        )
      );
      setEditing(false);
      toast.success("Story updated.");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to save changes. Please try again.";
      setActionError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeletePost() {
    if (!selectedPost || deleting) return;
    const deletedId = selectedPost._id;

    setDeleting(true);
    setActionError("");
    try {
      await deletePostById(deletedId);
      setPosts((prev) => prev.filter((p) => p._id !== deletedId));
      setSelectedPost(null);
      setConfirmMode(null);
      toast.success("Story deleted.");
    } catch {
      setActionError("Unable to delete story. Please try again.");
      toast.error("Unable to delete story.");
    } finally {
      setDeleting(false);
    }
  }

  async function confirmPublishPost() {
    if (!selectedPost || publishing) return;

    setPublishing(true);
    setPublishError("");
    try {
      await publishPostById(selectedPost._id);
      setConfirmMode(null);
      toast.success("Story published.");
      router.push("/journal");
    } catch {
      setPublishError("Could not publish your story. Please try again.");
      toast.error("Could not publish your story.");
    } finally {
      setPublishing(false);
    }
  }

  async function openPost(id: string) {
    if (openingId) return;
    setOpeningId(id);
    setOpenError("");
    setPublishError("");
    try {
      const result = await fetchPostDetails(id);
      setSelectedPost(result);
      window.scrollTo({ top: 0 });
    } catch {
      setOpenError("Unable to open this story. Please try again.");
    } finally {
      setOpeningId(null);
    }
  }

  if (isLoading) {
    return <p className="p-16 text-center">Loading...</p>;
  }

  if (!user) {
    return <MyPostsSignedOut />;
  }

  if (selectedPost && editing) {
    return (
      <MyPostEditorView
        editTitle={editTitle}
        editBody={editBody}
        editTags={editTags}
        editItineraryId={editItineraryId}
        itineraries={itineraries}
        loadingItineraries={loadingItineraries}
        currentAttachedItinerary={selectedPost.attachedItinerary}
        saving={saving}
        actionError={actionError}
        onTitleChange={setEditTitle}
        onBodyChange={setEditBody}
        onTagsChange={setEditTags}
        onItineraryIdChange={setEditItineraryId}
        onCancel={() => {
          setEditing(false);
          setActionError("");
        }}
        onSave={saveChanges}
      />
    );
  }

  if (selectedPost) {
    return (
      <>
        <MyPostDetailView
          post={selectedPost}
          publishing={publishing}
          deleting={deleting}
          imageBusy={imageBusy}
          actionError={actionError}
          publishError={publishError}
          onBack={() => setSelectedPost(null)}
          onImagesChange={(images) => {
            setSelectedPost((previous) =>
              previous ? { ...previous, images } : previous
            );
          }}
          onImageBusyChange={setImageBusy}
          onEdit={startEditing}
          onDelete={() => setConfirmMode("delete")}
          onPublish={() => setConfirmMode("publish")}
        />
        <EditorialConfirmDialog
          isOpen={confirmMode === "delete"}
          title="Delete story permanently"
          description="This will remove the story along with its photos, likes, and comments. This cannot be undone."
          confirmLabel="Delete story"
          busyLabel="Deleting…"
          tone="danger"
          busy={deleting}
          error={actionError || undefined}
          onClose={() => setConfirmMode(null)}
          onConfirm={confirmDeletePost}
        />
        <EditorialConfirmDialog
          isOpen={confirmMode === "publish"}
          title="Publish story"
          description="Your story will become publicly visible on the Voya Travel Journal."
          confirmLabel="Publish story"
          busyLabel="Publishing…"
          tone="default"
          busy={publishing}
          error={publishError || undefined}
          onClose={() => setConfirmMode(null)}
          onConfirm={confirmPublishPost}
        />
      </>
    );
  }

  return (
    <MyPostsListView
      posts={posts}
      loading={loading}
      error={error}
      openError={openError}
      openingId={openingId}
      page={page}
      totalPages={totalPages}
      onOpenPost={openPost}
      onPageChange={handlePageChange}
    />
  );
}

export default function MyPostsPage() {
  return (
    <PageTransition>
      <MyPostsContent />
    </PageTransition>
  );
}
