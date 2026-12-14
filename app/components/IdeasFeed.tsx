"use client";

import React, { useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import type { Idea } from "@/lib/store";
import { sortIdeasWithPinnedFirst } from "@/lib/store";

interface IdeasFeedProps {
  initialIdeas: Idea[];
}

export default function IdeasFeed({ initialIdeas }: IdeasFeedProps) {
  const { data: session } = useSession();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const isAdmin = role === "admin";

  const [ideas, setIdeas] = useState<Idea[]>(initialIdeas);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const orderedIdeas = useMemo(() => sortIdeasWithPinnedFirst(ideas), [ideas]);

  const handleTogglePin = async (idea: Idea) => {
    if (!isAdmin) return;
    setError(null);
    const nextPinned = !idea.pinned;
    setBusyId(idea.id);

    try {
      const res = await fetch(`/api/ideas/${encodeURIComponent(idea.id)}/pin`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: nextPinned }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        setError(data.error || "Could not update pinned status.");
        return;
      }

      setIdeas((prev) =>
        prev.map((item) =>
          item.id === idea.id ? { ...item, pinned: nextPinned } : item
        )
      );
    } catch {
      setError("Network error while updating pin status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteIdea = async (idea: Idea) => {
    if (!isAdmin) return;
    setError(null);
    setDeletingId(idea.id);

    try {
      const res = await fetch(`/api/ideas/${encodeURIComponent(idea.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || data.ok === false) {
        setError(data.error || "Could not delete idea.");
        return;
      }

      setIdeas((prev) => prev.filter((item) => item.id !== idea.id));
    } catch {
      setError("Network error while deleting idea.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-red-500/60 bg-red-500/15 px-3.5 py-2.5 text-xs">
          {error}
        </div>
      )}

      {orderedIdeas.length === 0 ? (
        <div className="blog-card blog-muted text-sm">No ideas posted yet.</div>
      ) : (
        orderedIdeas.map((idea) => {
          const isPinning = busyId === idea.id;
          const isDeleting = deletingId === idea.id;
          const isDisabled = isPinning || isDeleting;

          return (
            <article key={idea.id} className="blog-card space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {idea.pinned && (
                      <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                        Pinned
                      </span>
                    )}
                    <span className="blog-muted text-xs font-medium">
                      {idea.category}
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold leading-snug">
                    {idea.title}
                  </h2>
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => handleTogglePin(idea)}
                      className="blog-btn-secondary text-xs"
                    >
                      {isPinning
                        ? "Saving..."
                        : idea.pinned
                        ? "Unpin"
                        : "Pin"}
                    </button>

                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => handleDeleteIdea(idea)}
                      className="blog-btn-secondary border-red-500/40 text-xs text-red-400 hover:bg-red-500/15"
                    >
                      {isDeleting ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                )}
              </div>

              <p className="text-sm leading-relaxed">{idea.description}</p>

              <div className="blog-muted flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <span>By {idea.authorName}</span>
                <span>{idea.createdAt}</span>
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}