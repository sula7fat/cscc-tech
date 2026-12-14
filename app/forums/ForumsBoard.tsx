"use client";

import React, { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Role } from "@/lib/board-types";
import {
  createForumThreadAction,
  deleteForumAction,
  inviteMemberToThreadAction,
  submitForumReplyAction,
} from "./actions";
import { useSiteTheme } from "../ThemeToggle";

export interface ForumReplyItem {
  id: string;
  threadId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface ForumThreadItem {
  id: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  visibility: "public" | "private";
  createdAt: string;
  invitedUserIds: string[];
  replies: ForumReplyItem[];
}

export interface ForumDirectoryUser {
  id: string;
  name: string;
  role: Role;
}

interface ForumsBoardProps {
  initialThreads: ForumThreadItem[];
  users: ForumDirectoryUser[];
  sessionUser: {
    id: string;
    name: string;
    email: string;
    role: Exclude<Role, "visitor">;
  } | null;
}

export default function ForumsBoard({
  initialThreads,
  users,
  sessionUser,
}: ForumsBoardProps) {
  const [theme] = useSiteTheme();
  const [threads, setThreads] = useState<ForumThreadItem[]>(initialThreads);
  const [filterVisibility, setFilterVisibility] = useState<
    "all" | "public" | "private"
  >("all");
  const [visibilityDraft, setVisibilityDraft] = useState<"public" | "private">(
    "public"
  );
  const [selectedInvites, setSelectedInvites] = useState<string[]>([]);
  const [inviteTargetByThread, setInviteTargetByThread] = useState<
    Record<string, string>
  >({});
  const [replyDraftByThread, setReplyDraftByThread] = useState<
    Record<string, string>
  >({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isSignedInMember =
    Boolean(sessionUser) &&
    (sessionUser?.role === "member" || sessionUser?.role === "admin");
  const isAdmin = sessionUser?.role === "admin";

  const canDeleteForumThread = (thread: ForumThreadItem) =>
    Boolean(sessionUser) &&
    (isAdmin || (Boolean(thread.authorId) && thread.authorId === sessionUser?.id));

  const userNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) {
      map.set(u.id, u.name);
    }
    if (sessionUser) {
      map.set(sessionUser.id, sessionUser.name);
    }
    return map;
  }, [users, sessionUser]);

  const invitableUsers = useMemo(
    () => users.filter((u) => u.id !== sessionUser?.id),
    [users, sessionUser?.id]
  );

  const visibleThreads = useMemo(() => {
    if (filterVisibility === "all") return threads;
    return threads.filter((t) => t.visibility === filterVisibility);
  }, [threads, filterVisibility]);

  const toggleInviteSelection = (userId: string) => {
    setSelectedInvites((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleCreateThread = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isSignedInMember) return;

    const form = e.currentTarget;
    const formData = new FormData(form);
    formData.set("visibility", visibilityDraft);
    formData.delete("invitedUserIds");
    if (visibilityDraft === "private") {
      for (const id of selectedInvites) {
        formData.append("invitedUserIds", id);
      }
    }

    startTransition(async () => {
      try {
        const created = await createForumThreadAction(formData);
        setThreads((prev) => [created, ...prev]);
        form.reset();
        setVisibilityDraft("public");
        setSelectedInvites([]);
        setFeedback(
          created.visibility === "private"
            ? "Private forum created. Invited members and admins have access."
            : "Public forum created."
        );
      } catch (err) {
        setFeedback(
          err instanceof Error ? err.message : "Could not create forum thread."
        );
      }
    });
  };

  const handleDeleteThread = (threadId: string) => {
    startTransition(async () => {
      try {
        await deleteForumAction(threadId, sessionUser?.id);
        setThreads((prev) => prev.filter((t) => t.id !== threadId));
        setFeedback("Forum removed.");
      } catch (err) {
        setFeedback(
          err instanceof Error ? err.message : "Could not remove forum."
        );
      }
    });
  };

  const handleInviteMember = (threadId: string) => {
    const targetId = inviteTargetByThread[threadId];
    if (!targetId) return;

    startTransition(async () => {
      try {
        const res = await inviteMemberToThreadAction(threadId, targetId);
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  invitedUserIds: Array.from(
                    new Set([...t.invitedUserIds, res.userId])
                  ),
                }
              : t
          )
        );
        setInviteTargetByThread((prev) => ({ ...prev, [threadId]: "" }));
        setFeedback(`Invited ${res.userName} to the private forum.`);
      } catch (err) {
        setFeedback(
          err instanceof Error ? err.message : "Could not invite member."
        );
      }
    });
  };

  const handleReplySubmit = (
    e: React.FormEvent<HTMLFormElement>,
    threadId: string
  ) => {
    e.preventDefault();
    if (!isSignedInMember || !sessionUser) return;

    const draft = (replyDraftByThread[threadId] || "").trim();
    if (!draft) return;

    const tempId = `temp-reply-${Date.now()}`;
    const optimisticReply: ForumReplyItem = {
      id: tempId,
      threadId,
      authorId: sessionUser.id,
      authorName: sessionUser.name || "Member",
      content: draft,
      createdAt: new Date().toISOString(),
    };

    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId ? { ...t, replies: [...t.replies, optimisticReply] } : t
      )
    );
    setReplyDraftByThread((prev) => ({ ...prev, [threadId]: "" }));

    startTransition(async () => {
      try {
        const saved = await submitForumReplyAction(threadId, draft);
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  replies: t.replies.map((r) => (r.id === tempId ? saved : r)),
                }
              : t
          )
        );
        setFeedback("Reply posted.");
      } catch (err) {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadId
              ? { ...t, replies: t.replies.filter((r) => r.id !== tempId) }
              : t
          )
        );
        setFeedback(err instanceof Error ? err.message : "Failed to post reply.");
      }
    });
  };

  return (
    <div className="blog-shell" data-theme={theme} suppressHydrationWarning>
      <header className="blog-topbar">
        <div className="blog-container flex flex-wrap items-center justify-between gap-4 py-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="blog-btn-secondary text-xs">
              Back to Idea Board
            </Link>
            <span className="blog-badge">
              {sessionUser ? `${sessionUser.name} (${sessionUser.role})` : "Visitor"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterVisibility("all")}
              className={
                filterVisibility === "all"
                  ? "blog-btn-primary text-xs"
                  : "blog-btn-secondary text-xs"
              }
            >
              All ({threads.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterVisibility("public")}
              className={
                filterVisibility === "public"
                  ? "blog-btn-primary text-xs"
                  : "blog-btn-secondary text-xs"
              }
            >
              Public
            </button>
            <button
              type="button"
              onClick={() => setFilterVisibility("private")}
              className={
                filterVisibility === "private"
                  ? "blog-btn-primary text-xs"
                  : "blog-btn-secondary text-xs"
              }
            >
              Private
            </button>
          </div>
        </div>
      </header>

      <main className="blog-container space-y-6 py-8">
        <section className="blog-card space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">Standalone Forums</h1>
          <p className="blog-muted text-sm">
            Any member can start a standalone public forum or a private forum for
            invited members. Admins can view and participate in all forums.
          </p>
        </section>

        {feedback && (
          <div
            role="status"
            className="flex items-center justify-between rounded-xl border border-[var(--brand-secondary-accent)] bg-[var(--brand-deep)]/50 px-4 py-3 text-sm"
          >
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="ml-4 cursor-pointer text-xs underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {isSignedInMember ? (
          <section className="blog-card space-y-4">
            <h2 className="text-xl font-bold">Start a Standalone Forum</h2>
            <form onSubmit={handleCreateThread} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <input
                    name="title"
                    type="text"
                    required
                    disabled={isPending}
                    placeholder="Forum topic headline..."
                    className="blog-input"
                  />
                </div>
                <div>
                  <select
                    value={visibilityDraft}
                    disabled={isPending}
                    onChange={(e) =>
                      setVisibilityDraft(
                        e.target.value === "private" ? "private" : "public"
                      )
                    }
                    className="blog-select"
                  >
                    <option value="public">Public Forum</option>
                    <option value="private">Private Forum (Invited + Admins)</option>
                  </select>
                </div>
              </div>

              <textarea
                name="body"
                rows={3}
                required
                disabled={isPending}
                placeholder="Open the discussion..."
                className="blog-textarea"
              />

              {visibilityDraft === "private" && (
                <div className="space-y-2 rounded-xl border border-current/15 p-3.5">
                  <p className="text-xs font-semibold">
                    Invite Members (you and admins are automatically included):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {invitableUsers.map((u) => {
                      const checked = selectedInvites.includes(u.id);
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => toggleInviteSelection(u.id)}
                          className={`cursor-pointer rounded-full border px-3 py-1 text-xs transition ${
                            checked
                              ? "border-amber-400 bg-amber-400/20 font-semibold"
                              : "border-current/20 opacity-80 hover:opacity-100"
                          }`}
                        >
                          {checked ? "✓ " : "+ "}
                          {u.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isPending}
                  className="blog-btn-primary"
                >
                  {isPending ? "Creating..." : "Create Forum Thread"}
                </button>
              </div>
            </form>
          </section>
        ) : (
          <section className="blog-card text-sm">
            <Link href="/login" className="font-semibold underline">
              Sign in as a member
            </Link>{" "}
            to create public or private forums, invite members, and post replies.
          </section>
        )}

        <section className="space-y-4">
          {visibleThreads.length === 0 ? (
            <div className="blog-card text-center text-sm">
              <p className="blog-muted">No forum threads available in this view.</p>
            </div>
          ) : (
            visibleThreads.map((thread) => {
              const canInvite =
                Boolean(sessionUser) &&
                thread.visibility === "private" &&
                (isAdmin || thread.authorId === sessionUser?.id);
              const canDeleteThread = canDeleteForumThread(thread);

              return (
                <article key={thread.id} className="blog-card space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="blog-badge capitalize">
                          {thread.visibility}
                        </span>
                        <h2 className="text-lg font-bold">{thread.title}</h2>
                      </div>
                      <p className="blog-muted text-xs">
                        Started by <strong>{thread.authorName}</strong> ·{" "}
                        {thread.createdAt}
                      </p>
                    </div>

                    {canDeleteThread && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDeleteThread(thread.id)}
                        className="blog-btn-danger px-2.5 py-1 text-xs"
                      >
                        Delete Forum
                      </button>
                    )}
                  </div>

                  <p className="text-sm leading-relaxed">{thread.body}</p>

                  {thread.visibility === "private" && (
                    <div className="space-y-2 rounded-xl border border-current/10 p-3 text-xs">
                      <p className="font-semibold">
                        Invited Members &amp; Access:{" "}
                        <span className="blog-muted font-normal">
                          Admins +{" "}
                          {thread.invitedUserIds.length > 0
                            ? thread.invitedUserIds
                                .map((id) => userNameMap.get(id) || id)
                                .join(", ")
                            : thread.authorName}
                        </span>
                      </p>

                      {canInvite && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <select
                            value={inviteTargetByThread[thread.id] || ""}
                            onChange={(e) =>
                              setInviteTargetByThread((prev) => ({
                                ...prev,
                                [thread.id]: e.target.value,
                              }))
                            }
                            className="blog-select max-w-xs text-xs"
                          >
                            <option value="">Select member to invite...</option>
                            {invitableUsers
                              .filter(
                                (u) => !thread.invitedUserIds.includes(u.id)
                              )
                              .map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.name} ({u.role})
                                </option>
                              ))}
                          </select>
                          <button
                            type="button"
                            disabled={isPending || !inviteTargetByThread[thread.id]}
                            onClick={() => handleInviteMember(thread.id)}
                            className="blog-btn-secondary text-xs"
                          >
                            Invite
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-2.5 border-t border-current/10 pt-3">
                    {thread.replies.map((reply) => (
                      <div
                        key={reply.id}
                        className="rounded-xl border border-current/10 bg-[var(--bg-surface-1)]/50 px-3.5 py-2.5 text-xs"
                      >
                        <div className="mb-1 flex items-center gap-2">
                          <span className="font-semibold">{reply.authorName}</span>
                          <span className="blog-muted">{reply.createdAt}</span>
                        </div>
                        <p className="leading-relaxed">{reply.content}</p>
                      </div>
                    ))}

                    {isSignedInMember ? (
                      <form
                        onSubmit={(e) => handleReplySubmit(e, thread.id)}
                        className="flex gap-2 pt-1"
                      >
                        <input
                          type="text"
                          disabled={isPending}
                          value={replyDraftByThread[thread.id] || ""}
                          onChange={(e) =>
                            setReplyDraftByThread((prev) => ({
                              ...prev,
                              [thread.id]: e.target.value,
                            }))
                          }
                          placeholder="Write a reply..."
                          className="blog-input text-xs"
                        />
                        <button
                          type="submit"
                          disabled={isPending}
                          className="blog-btn-secondary shrink-0 text-xs"
                        >
                          Reply
                        </button>
                      </form>
                    ) : (
                      <p className="blog-muted text-xs">
                        <Link href="/login" className="font-semibold underline">
                          Sign in
                        </Link>{" "}
                        to reply in this thread.
                      </p>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>
      </main>
    </div>
  );
}