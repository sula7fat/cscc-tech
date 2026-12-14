"use client";

import React, { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  Idea,
  IdeaComment,
  Role,
  UserAccount,
  sortIdeasWithPinnedFirst,
} from "@/lib/board-types";
import {
  approveCommentAction,
  approveIdeaAction,
  deleteCommentAction,
  deleteForumAction,
  deleteIdeaAction,
  deleteUserAccountAction,
  submitCommentAction,
  submitIdeaAction,
  toggleBanUserAction,
  toggleUpvoteAction,
} from "./actions";
import { useSiteTheme } from "./ThemeToggle";
import { HeaderMenu, HeaderMenuItem } from "./HeaderMenu";

type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Exclude<Role, "visitor">;
  avatarUrl?: string;
} | null;

export interface ForumOverviewItem {
  id: string;
  name: string;
  dateStarted: string;
  firstIdea: string;
  visibility: "public" | "private";
  authorId?: string;
}

interface IdeaBoardProps {
  ideas: Idea[];
  users: UserAccount[];
  sessionUser: SessionUser;
  forumPreviews?: ForumOverviewItem[];
}

const CLUB_CATEGORIES = [
  "Robotics",
  "Cyber Security",
  "Communications",
  "Development",
] as const;

const TRACK_DESCRIPTIONS: Record<string, string> = {
  Robotics:
    "Dedicated Robotics blog stream: autonomous hardware, sensors, embedded control, and competition builds.",
  "Cyber Security":
    "Dedicated Cyber Security blog stream: threat defense, penetration testing, cryptography, and CTF writeups.",
  Communications:
    "Dedicated Communications blog stream: networks, protocols, signal systems, and club outreach.",
  Development:
    "Dedicated Development blog stream: full-stack apps, tooling, architecture, and open-source projects.",
};

const CSC_LOGO_PUBLIC_PATH = "/csc-logo.png";
const CSC_LOGO_BG_URL = `url("${CSC_LOGO_PUBLIC_PATH}")`;
const PFP_STORAGE_KEY = "cscclubs_user_pfps_v1";

function getInitials(name: string): string {
  const parts = (name || "U").trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

function UserAvatar({
  name,
  src,
  size = "sm",
}: {
  name: string;
  src?: string;
  size?: "sm" | "md" | "lg";
}) {
  const [imgError, setImgError] = useState(false);
  const sizeClass =
    size === "lg"
      ? "blog-avatar--lg"
      : size === "md"
      ? "blog-avatar--md"
      : "blog-avatar--sm";

  return (
    <span className={`blog-avatar ${sizeClass}`} title={name}>
      {src && !imgError ? (
        <img
          src={src}
          alt={`${name}'s profile picture`}
          className="blog-avatar-img"
          onError={() => setImgError(true)}
        />
      ) : (
        <span>{getInitials(name)}</span>
      )}
    </span>
  );
}

function LogoArtwork({ className = "blog-logo-img" }: { className?: string }) {
  return (
    <img
      src={CSC_LOGO_PUBLIC_PATH}
      alt="CSC Club Logo"
      className={className}
    />
  );
}

function IdeaHubLogoMark() {
  return (
    <span className="blog-logo-circle">
      <LogoArtwork />
    </span>
  );
}

export default function IdeaBoard({
  ideas,
  users,
  sessionUser,
  forumPreviews = [],
}: IdeaBoardProps) {
  const [theme] = useSiteTheme();

  const [activeTab, setActiveTab] = useState<"feed" | "admin" | "account">("feed");
  const [isWishOpen, setIsWishOpen] = useState<boolean>(false);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [extraComments, setExtraComments] = useState<Record<string, IdeaComment[]>>({});
  const [removedCommentIds, setRemovedCommentIds] = useState<Record<string, boolean>>({});
  const [removedIdeaIds, setRemovedIdeaIds] = useState<Record<string, boolean>>({});
  const [removedForumIds, setRemovedForumIds] = useState<Record<string, boolean>>({});
  const [upvoteOverrides, setUpvoteOverrides] = useState<Record<string, string[]>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pinOverrides, setPinOverrides] = useState<Record<string, boolean>>({});
  const [pinningId, setPinningId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [customAvatars, setCustomAvatars] = useState<Record<string, string>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(PFP_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });
  const [pfpUrlDraft, setPfpUrlDraft] = useState<string>("");

  const [categoryTag, setCategoryTag] = useState<string>("all");
  const [userTag, setUserTag] = useState<string>("");
  const [dateTag, setDateTag] = useState<string>("");
  const [minVotesTag, setMinVotesTag] = useState<number>(0);
  const [sortBy, setSortBy] = useState<"newest" | "votes">("newest");

  const safeIdeas = useMemo(() => {
    const base = Array.isArray(ideas) ? ideas : [];
    return base
      .filter((idea) => !removedIdeaIds[idea.id])
      .map((idea) => {
        const baseComments = Array.isArray(idea.comments) ? idea.comments : [];
        const added = extraComments[idea.id] ?? [];
        const existingIds = new Set(baseComments.map((c) => c.id));
        const mergedComments = [
          ...baseComments,
          ...added.filter((c) => !existingIds.has(c.id)),
        ].filter((c) => !removedCommentIds[c.id]);

        const mergedUpvotes = Object.prototype.hasOwnProperty.call(
          upvoteOverrides,
          idea.id
        )
          ? upvoteOverrides[idea.id]
          : Array.isArray(idea.upvotes)
          ? idea.upvotes
          : [];

        return {
          ...idea,
          pinned: Object.prototype.hasOwnProperty.call(pinOverrides, idea.id)
            ? Boolean(pinOverrides[idea.id])
            : Boolean(idea.pinned),
          upvotes: mergedUpvotes,
          comments: mergedComments,
        };
      });
  }, [ideas, pinOverrides, extraComments, removedCommentIds, removedIdeaIds, upvoteOverrides]);

  const visibleForums = useMemo(
    () =>
      (Array.isArray(forumPreviews) ? forumPreviews : []).filter(
        (f) => !removedForumIds[f.id]
      ),
    [forumPreviews, removedForumIds]
  );

  const safeUsers = Array.isArray(users) ? users : [];

  const activeUser = sessionUser;
  const effectiveRole: Role = activeUser ? activeUser.role : "visitor";
  const isAdmin = effectiveRole === "admin";
  const canSetPfp = effectiveRole === "member" || effectiveRole === "admin";
  const currentTab: "feed" | "admin" | "account" =
    activeTab === "admin" && !isAdmin
      ? "feed"
      : activeTab === "account" && !canSetPfp
      ? "feed"
      : activeTab;

  const isDedicatedTrackView = categoryTag !== "all";

  const canDeleteOwnOrAdmin = (authorId?: string) =>
    Boolean(activeUser) &&
    (isAdmin || (Boolean(authorId) && activeUser?.id === authorId));

  const getUserAvatar = (userId: string, fallbackName?: string): string | undefined => {
    if (customAvatars[userId]) return customAvatars[userId];
    const matched = safeUsers.find((u) => u.id === userId);
    const serverAvatar = (matched as (UserAccount & { avatarUrl?: string }) | undefined)
      ?.avatarUrl;
    if (serverAvatar) return serverAvatar;
    if (activeUser && activeUser.id === userId && activeUser.avatarUrl) {
      return activeUser.avatarUrl;
    }
    if (fallbackName) {
      const byName = safeUsers.find((u) => u.name === fallbackName);
      if (byName && customAvatars[byName.id]) return customAvatars[byName.id];
    }
    return undefined;
  };

  const persistAvatars = (next: Record<string, string>) => {
    setCustomAvatars(next);
    try {
      window.localStorage.setItem(PFP_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleSavePfpUrl = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!activeUser || !canSetPfp) return;
    const trimmed = pfpUrlDraft.trim();
    if (!trimmed) return;
    const next = { ...customAvatars, [activeUser.id]: trimmed };
    persistAvatars(next);
    setPfpUrlDraft("");
    setFeedback("Profile picture updated across the site!");
  };

  const handleUploadPfpFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!activeUser || !canSetPfp) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        const next = { ...customAvatars, [activeUser.id]: reader.result };
        persistAvatars(next);
        setFeedback("Uploaded new profile picture across the site!");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePfp = () => {
    if (!activeUser || !canSetPfp) return;
    const next = { ...customAvatars };
    delete next[activeUser.id];
    persistAvatars(next);
    setPfpUrlDraft("");
    setFeedback("Removed custom profile picture.");
  };

  const handleTogglePin = async (idea: Idea) => {
    if (!isAdmin) return;
    const nextPinned = !idea.pinned;
    setPinningId(idea.id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/ideas/${encodeURIComponent(idea.id)}/pin`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: nextPinned, adminId: activeUser?.id }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        setFeedback(
          data.error || `Could not update pinned status (${res.status}).`
        );
        return;
      }

      setPinOverrides((prev) => ({ ...prev, [idea.id]: nextPinned }));
      setFeedback(
        nextPinned
          ? "Idea pinned to the top of the blog."
          : "Idea unpinned from the top."
      );
    } catch {
      setFeedback("Network error while updating pin status.");
    } finally {
      setPinningId(null);
    }
  };

  const handleDeleteIdea = (ideaId: string) => {
    startTransition(async () => {
      try {
        await deleteIdeaAction(ideaId, activeUser?.id);
        setRemovedIdeaIds((prev) => ({ ...prev, [ideaId]: true }));
        setFeedback("Idea deleted.");
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : "Failed to delete idea.");
      }
    });
  };

  const handleDeleteComment = (ideaId: string, commentId: string) => {
    startTransition(async () => {
      try {
        await deleteCommentAction(ideaId, commentId, activeUser?.id);
        setRemovedCommentIds((prev) => ({ ...prev, [commentId]: true }));
        setFeedback("Comment removed.");
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : "Failed to remove comment.");
      }
    });
  };

  const handleDeleteForum = (forumId: string) => {
    startTransition(async () => {
      try {
        await deleteForumAction(forumId, activeUser?.id);
        setRemovedForumIds((prev) => ({ ...prev, [forumId]: true }));
        setFeedback("Forum removed.");
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : "Could not remove forum.");
      }
    });
  };

  const approvedIdeas = useMemo(
    () => sortIdeasWithPinnedFirst(safeIdeas.filter((idea) => idea.status === "approved")),
    [safeIdeas]
  );

  const categoryOptions = useMemo(() => {
    const found = approvedIdeas.map((idea) => idea.category).filter(Boolean);
    return Array.from(new Set([...CLUB_CATEGORIES, ...found]));
  }, [approvedIdeas]);

  const userOptions = useMemo(() => {
    return Array.from(
      new Set(approvedIdeas.map((idea) => idea.authorName).filter(Boolean))
    );
  }, [approvedIdeas]);

  const dateOptions = useMemo(() => {
    return Array.from(
      new Set(approvedIdeas.map((idea) => idea.createdAt).filter(Boolean))
    ).sort((a, b) => b.localeCompare(a));
  }, [approvedIdeas]);

  const filteredIdeas = useMemo(() => {
    const normalizedUserQuery = userTag.trim().toLowerCase();

    const matching = approvedIdeas.filter((idea) => {
      const upvotes = Array.isArray(idea.upvotes) ? idea.upvotes : [];

      if (categoryTag !== "all" && idea.category !== categoryTag) {
        return false;
      }

      if (
        normalizedUserQuery &&
        !idea.authorName.toLowerCase().includes(normalizedUserQuery)
      ) {
        return false;
      }

      if (dateTag && idea.createdAt < dateTag) {
        return false;
      }

      if (minVotesTag > 0 && upvotes.length < minVotesTag) {
        return false;
      }

      return true;
    });

    if (sortBy === "votes") {
      return [...matching].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        const aVotes = Array.isArray(a.upvotes) ? a.upvotes.length : 0;
        const bVotes = Array.isArray(b.upvotes) ? b.upvotes.length : 0;
        if (bVotes !== aVotes) return bVotes - aVotes;
        return b.createdAt.localeCompare(a.createdAt);
      });
    }

    return sortIdeasWithPinnedFirst(matching);
  }, [approvedIdeas, categoryTag, userTag, dateTag, minVotesTag, sortBy]);

  const hasActiveFilters =
    categoryTag !== "all" ||
    userTag.trim() !== "" ||
    dateTag !== "" ||
    minVotesTag > 0 ||
    sortBy !== "newest";

  const resetFilters = () => {
    setCategoryTag("all");
    setUserTag("");
    setDateTag("");
    setMinVotesTag(0);
    setSortBy("newest");
  };

  const pendingIdeas = safeIdeas.filter((idea) => idea.status === "pending");
  const pendingComments = safeIdeas.flatMap((idea) =>
    (Array.isArray(idea.comments) ? idea.comments : [])
      .filter((c) => c.status === "pending")
      .map((c) => ({ ...c, ideaTitle: idea.title }))
  );

  const totalPendingCount = pendingIdeas.length + pendingComments.length;

  const handleCreateIdea = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!activeUser) return;

    const form = e.currentTarget;
    const formData = new FormData(form);
    formData.set("userId", activeUser.id);

    startTransition(async () => {
      try {
        await submitIdeaAction(formData);
        form.reset();
        setIsWishOpen(false);
        setFeedback(
          isAdmin
            ? "Idea published immediately."
            : "Idea submitted! An admin will review and approve it before it goes public."
        );
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : "Failed to submit idea.");
      }
    });
  };

  const handleUpvote = (ideaId: string) => {
    if (!activeUser) return;
    const currentIdea = safeIdeas.find((i) => i.id === ideaId);
    const currentVotes = Array.isArray(currentIdea?.upvotes)
      ? currentIdea.upvotes
      : [];
    const alreadyVoted = currentVotes.includes(activeUser.id);
    const optimisticVotes = alreadyVoted
      ? currentVotes.filter((id) => id !== activeUser.id)
      : [...currentVotes, activeUser.id];

    setUpvoteOverrides((prev) => ({ ...prev, [ideaId]: optimisticVotes }));

    startTransition(async () => {
      try {
        const res = await toggleUpvoteAction(ideaId, activeUser.id);
        setUpvoteOverrides((prev) => {
          const base = prev[ideaId] ?? currentVotes;
          const next = res.upvoted
            ? Array.from(new Set([...base, activeUser.id]))
            : base.filter((id) => id !== activeUser.id);
          return { ...prev, [ideaId]: next };
        });
      } catch (err) {
        setUpvoteOverrides((prev) => ({ ...prev, [ideaId]: currentVotes }));
        setFeedback(err instanceof Error ? err.message : "Could not record vote.");
      }
    });
  };

  const handleCommentSubmit = (e: React.FormEvent<HTMLFormElement>, ideaId: string) => {
    e.preventDefault();
    if (!activeUser) return;

    const draft = (commentDrafts[ideaId] || "").trim();
    if (!draft) return;

    const tempId = `temp-comment-${Date.now()}`;
    const optimisticComment: IdeaComment = {
      id: tempId,
      ideaId,
      authorId: activeUser.id,
      authorName: activeUser.name || activeUser.email || "Member",
      content: draft,
      status: "approved",
      createdAt: new Date().toISOString(),
    };

    setExtraComments((prev) => ({
      ...prev,
      [ideaId]: [...(prev[ideaId] ?? []), optimisticComment],
    }));
    setCommentDrafts((prev) => ({ ...prev, [ideaId]: "" }));

    startTransition(async () => {
      try {
        const saved = await submitCommentAction(ideaId, activeUser.id, draft);
        setExtraComments((prev) => ({
          ...prev,
          [ideaId]: (prev[ideaId] ?? []).map((c) => (c.id === tempId ? saved : c)),
        }));
        setFeedback("Comment published.");
      } catch (err) {
        setExtraComments((prev) => ({
          ...prev,
          [ideaId]: (prev[ideaId] ?? []).filter((c) => c.id !== tempId),
        }));
        setFeedback(err instanceof Error ? err.message : "Failed to post comment.");
      }
    });
  };

  const menuItems: HeaderMenuItem[] = activeUser
    ? [
        {
          id: "feed",
          label: `Public Blog (${approvedIdeas.length})`,
          onClick: () => setActiveTab("feed"),
          active: currentTab === "feed",
          variant: currentTab === "feed" ? "primary" : "secondary",
        },
        ...(canSetPfp
          ? [
              {
                id: "account-tab",
                label: "My Account & PFP",
                onClick: () => setActiveTab("account"),
                active: currentTab === "account",
                variant:
                  currentTab === "account"
                    ? ("primary" as const)
                    : ("secondary" as const),
              },
            ]
          : []),
        {
          id: "account-page",
          label: "Full Account Page",
          href: "/account",
        },
        ...(isAdmin
          ? [
              {
                id: "admin-tab",
                label: `Admin Control (${totalPendingCount} pending)`,
                onClick: () => setActiveTab("admin"),
                active: currentTab === "admin",
                variant:
                  currentTab === "admin"
                    ? ("primary" as const)
                    : ("secondary" as const),
              },
            ]
          : []),
      ]
    : [
        {
          id: "login",
          label: "Sign in",
          href: "/login",
          variant: "secondary",
        },
        {
          id: "signup",
          label: "Create Member Account",
          href: "/signup",
          variant: "primary",
        },
      ];

  return (
    <div
      className="blog-shell"
      data-theme={theme}
      suppressHydrationWarning
      style={
        {
          "--csc-bg-logo": CSC_LOGO_BG_URL,
        } as React.CSSProperties
      }
    >
      <header className="blog-topbar">
        <div className="blog-container flex flex-wrap items-center justify-between gap-4 py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {activeUser ? (
              <span className="blog-muted inline-flex items-center gap-2 text-xs">
                <UserAvatar
                  name={activeUser.name}
                  src={getUserAvatar(activeUser.id)}
                  size="sm"
                />
                <span>
                  Signed in as <strong className="font-semibold">{activeUser.name}</strong>
                </span>
              </span>
            ) : (
              <span className="blog-muted text-xs">Browsing as Visitor</span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <HeaderMenu
              items={menuItems}
              searchControls={{
                categories: categoryOptions,
                selectedCategory: categoryTag,
                onSelectCategory: setCategoryTag,
                authors: userOptions,
                selectedAuthor: userTag,
                onSelectAuthor: setUserTag,
                dates: dateOptions,
                selectedDate: dateTag,
                onSelectDate: setDateTag,
                minVotes: minVotesTag,
                onSelectMinVotes: setMinVotesTag,
                sortBy,
                onSelectSortBy: setSortBy,
                onResetFilters: resetFilters,
              }}
            />

            <span className="blog-badge capitalize">{effectiveRole}</span>

            <Link href="/" aria-label="IdeaHub Logo" className="blog-logo-wrapper">
              <span className="blog-logo-text">IdeaHub</span>
              <IdeaHubLogoMark />
            </Link>
          </div>
        </div>
      </header>

      <main className="blog-container py-8">
        <div className="blog-body-hero">
          <div className="blog-hero-top-row">
            <span className="blog-hero-glow-title blog-glow--welcome">welcome</span>
            <span className="blog-hero-glow-title blog-glow--to">to</span>
            <span className="blog-hero-glow-title blog-glow--cscclubs">cscclub&apos;s</span>
          </div>
          <div className="blog-hero-orbit">
            <span className="blog-hero-glow-title blog-hero-side--left blog-glow--official">
              official
            </span>
            <span className="blog-hero-center-logo" aria-hidden="true">
              <LogoArtwork />
            </span>
            <span className="blog-hero-glow-title blog-hero-side--right blog-glow--blogspot">
              blog spot
            </span>
          </div>
          <span className="blog-hero-glow-title blog-glow--website">website</span>
        </div>

        <section className="blog-card mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="blog-logo-text text-xl">
                {isDedicatedTrackView ? categoryTag : "IdeaHub"}
              </span>
              <span className="blog-badge">Est. 2012 · Blida 1</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight">
              {isDedicatedTrackView
                ? `${categoryTag} Blog Page`
                : "IdeaHub Community Blog"}
            </h1>
            <p className="text-sm leading-relaxed">
              {isDedicatedTrackView
                ? TRACK_DESCRIPTIONS[categoryTag] ||
                  `Dedicated blog view for ${categoryTag} ideas and discussions.`
                : "We are the most loved, number one club in Universite of Saad Dahlab Blida 1, mostly known as Computer Science Community Club, founded in 2012 by a collection of talented and hard working students looking to build a foundation on multiple real life cases of various criteria."}
            </p>
            {!isDedicatedTrackView && (
              <p className="blog-muted text-xs leading-relaxed">
                {effectiveRole === "visitor"
                  ? "Visitor view: browse published ideas. Create an account or sign in to become a member, upvote, comment, and post ideas."
                  : effectiveRole === "member"
                  ? "Member view: set your PFP in My Account, upvote ideas, join discussions with instant comments, and submit proposals for admin approval."
                  : "Admin view: set your PFP, publish ideas, moderate pending ideas, pin posts, and manage member accounts."}
              </p>
            )}
          </div>
        </section>

        {feedback && (
          <div
            role="status"
            className="mb-6 flex items-center justify-between rounded-xl border border-[var(--brand-secondary-accent)] bg-[var(--brand-deep)]/50 px-4 py-3 text-sm"
          >
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="ml-4 cursor-pointer text-xs underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeUser && canSetPfp && currentTab === "account" && (
          <section className="blog-card mb-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-current/10 pb-4">
              <div className="flex items-center gap-4">
                <UserAvatar
                  name={activeUser.name}
                  src={getUserAvatar(activeUser.id)}
                  size="lg"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold">{activeUser.name}</h2>
                    <span className="blog-badge capitalize">{activeUser.role}</span>
                  </div>
                  <p className="blog-muted text-xs">
                    {activeUser.email} · Your PFP appears on your ideas, comments, and
                    account entries across the site.
                  </p>
                </div>
              </div>
              <Link href="/account" className="blog-btn-secondary text-xs">
                Open Full Account Page
              </Link>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label
                  htmlFor="pfp-file-upload"
                  className="blog-muted mb-2 block text-xs font-semibold uppercase tracking-wider"
                >
                  Upload PFP Image
                </label>
                <input
                  id="pfp-file-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleUploadPfpFile}
                  className="blog-input text-xs"
                />
              </div>

              <form onSubmit={handleSavePfpUrl} className="space-y-2">
                <label
                  htmlFor="pfp-url-input"
                  className="blog-muted block text-xs font-semibold uppercase tracking-wider"
                >
                  Or Paste Image URL
                </label>
                <div className="flex gap-2">
                  <input
                    id="pfp-url-input"
                    type="url"
                    value={pfpUrlDraft}
                    onChange={(e) => setPfpUrlDraft(e.target.value)}
                    placeholder="https://example.com/avatar.png"
                    className="blog-input"
                  />
                  <button type="submit" className="blog-btn-primary shrink-0">
                    Save PFP
                  </button>
                </div>
              </form>
            </div>

            {getUserAvatar(activeUser.id) && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleRemovePfp}
                  className="blog-btn-danger"
                >
                  Remove Custom PFP
                </button>
              </div>
            )}
          </section>
        )}

        {activeUser && currentTab === "feed" && (
          <div className="mb-8">
            <div className="flex justify-center">
              <button
                type="button"
                aria-expanded={isWishOpen}
                aria-controls="make-a-wish-panel"
                onClick={() => setIsWishOpen((prev) => !prev)}
                className="blog-btn-primary tracking-wide"
              >
                <span>MAKE A WISH</span>
                <span aria-hidden="true" className="text-xs">
                  {isWishOpen ? "▲" : "▼"}
                </span>
              </button>
            </div>

            <div
              className={`blog-wish-collapse ${
                isWishOpen ? "blog-wish-collapse--open" : ""
              }`}
            >
              <div className="blog-wish-collapse__inner">
                <section
                  id="make-a-wish-panel"
                  className="blog-card blog-wish-center mt-3"
                >
                  <h2 className="text-center text-lg font-semibold">Write a New Idea</h2>
                  <p className="blog-muted mt-0.5 text-center text-xs">
                    {isAdmin
                      ? "As an admin, your idea will be published directly to the blog."
                      : "Your idea will be reviewed by an admin before becoming publicly visible."}
                  </p>

                  <form onSubmit={handleCreateIdea} className="mt-4 space-y-3.5">
                    <div className="grid gap-3.5 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <input
                          name="title"
                          type="text"
                          required
                          disabled={isPending}
                          placeholder="Idea headline..."
                          className="blog-input"
                        />
                      </div>
                      <div>
                        <select
                          name="category"
                          disabled={isPending}
                          defaultValue={
                            isDedicatedTrackView ? categoryTag : "Robotics"
                          }
                          className="blog-select"
                        >
                          <option value="Robotics">Robotics</option>
                          <option value="Cyber Security">Cyber Security</option>
                          <option value="Communications">Communications</option>
                          <option value="Development">Development</option>
                        </select>
                      </div>
                    </div>

                    <textarea
                      name="summary"
                      rows={3}
                      required
                      disabled={isPending}
                      placeholder="Write out your idea in detail..."
                      className="blog-textarea"
                    />

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => setIsWishOpen(false)}
                        className="blog-btn-secondary"
                      >
                        Cancel
                      </button>
                      <button type="submit" disabled={isPending} className="blog-btn-primary">
                        {isPending
                          ? "Submitting..."
                          : isAdmin
                          ? "Publish Idea"
                          : "Submit for Approval"}
                      </button>
                    </div>
                  </form>
                </section>
              </div>
            </div>
          </div>
        )}

        {currentTab === "feed" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <aside className="min-w-0 space-y-4">
              <div className="blog-card space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold">Forums Overview</h2>
                  <Link href="/forums" className="text-xs font-semibold underline">
                    Open Forums
                  </Link>
                </div>

                {visibleForums.length === 0 ? (
                  <Link
                    href="/forums"
                    className="block rounded-xl border border-current/15 p-3 text-xs transition hover:border-current/35"
                  >
                    <p className="blog-muted">
                      No forums yet. Click to open the Forums page.
                    </p>
                  </Link>
                ) : (
                  <div className="space-y-2.5">
                    {visibleForums.map((forum) => {
                      const canRemoveForum = canDeleteOwnOrAdmin(forum.authorId);
                      return (
                        <div
                          key={forum.id}
                          className="rounded-xl border border-current/15 p-3 transition hover:border-current/35"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <Link href="/forums" className="text-sm font-bold hover:underline">
                              {forum.name}
                            </Link>
                            <div className="flex items-center gap-2">
                              <span className="blog-badge capitalize">
                                {forum.visibility}
                              </span>
                              {canRemoveForum && (
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleDeleteForum(forum.id)}
                                  className="blog-btn-danger px-2 py-0.5 text-[11px]"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          </div>
                          <Link href="/forums" className="block">
                            <p className="blog-muted mt-1 text-xs">
                              Started: {forum.dateStarted}
                            </p>
                            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed">
                              {forum.firstIdea}
                            </p>
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </aside>

            <div className="min-w-0 space-y-4">
              {isDedicatedTrackView && (
                <section className="blog-track-page-banner flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="blog-badge mb-2">Dedicated Category Blog</span>
                    <h2 className="text-2xl font-bold tracking-tight">{categoryTag}</h2>
                    <p className="blog-muted mt-1 text-sm">
                      {TRACK_DESCRIPTIONS[categoryTag] ||
                        `Showing posts exclusively for ${categoryTag}.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCategoryTag("all")}
                    className="blog-btn-secondary"
                  >
                    Back to All Categories
                  </button>
                </section>
              )}

              {hasActiveFilters && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="blog-muted">
                    Showing <strong className="font-semibold">{filteredIdeas.length}</strong>{" "}
                    of {approvedIdeas.length} ideas
                  </span>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="cursor-pointer font-semibold underline hover:opacity-80"
                  >
                    Clear filters
                  </button>
                </div>
              )}

              <section className="space-y-4">
                {filteredIdeas.length === 0 ? (
                  <div className="blog-card text-center">
                    <p className="blog-muted text-sm">
                      {approvedIdeas.length === 0
                        ? "No published ideas yet."
                        : isDedicatedTrackView
                        ? `No published ideas in ${categoryTag} yet.`
                        : "No ideas match the active category, author, date, or vote filters."}
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="blog-btn-secondary mt-3"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                ) : (
                  filteredIdeas.map((idea) => {
                    const upvotes = Array.isArray(idea.upvotes) ? idea.upvotes : [];
                    const comments = Array.isArray(idea.comments) ? idea.comments : [];
                    const hasVoted = activeUser ? upvotes.includes(activeUser.id) : false;
                    const isPinBusy = pinningId === idea.id;
                    const canDeleteIdea = canDeleteOwnOrAdmin(idea.authorId);

                    return (
                      <article
                        key={idea.id}
                        className={`blog-card flex items-start gap-4 transition-colors ${
                          idea.pinned
                            ? "border-2 border-amber-400/80 bg-amber-500/10 shadow-[0_0_24px_rgba(251,191,36,0.16)]"
                            : ""
                        }`}
                      >
                        {activeUser ? (
                          <button
                            type="button"
                            disabled={isPending || isPinBusy}
                            onClick={() => handleUpvote(idea.id)}
                            aria-label={`Upvote ${idea.title}`}
                            aria-pressed={hasVoted}
                            className={`upvote-pill upvote-pill--interactive ${
                              hasVoted ? "upvote-pill--active" : ""
                            }`}
                          >
                            <span className="text-base leading-none">▲</span>
                            <span className="mt-1 text-xs">{upvotes.length}</span>
                          </button>
                        ) : (
                          <div className="upvote-pill" aria-label={`${upvotes.length} votes`}>
                            <span className="text-base leading-none">▲</span>
                            <span className="mt-1 text-xs">{upvotes.length}</span>
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {idea.pinned && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/70 bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                                  Pinned
                                </span>
                              )}
                              <h2 className="text-lg font-bold leading-snug">{idea.title}</h2>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <span className="blog-badge">{idea.category}</span>
                              {isAdmin && (
                                <button
                                  type="button"
                                  disabled={isPending || isPinBusy}
                                  onClick={() => handleTogglePin(idea)}
                                  className="blog-btn-secondary px-2.5 py-1 text-xs"
                                >
                                  {isPinBusy
                                    ? "Saving..."
                                    : idea.pinned
                                    ? "Unpin"
                                    : "Pin"}
                                </button>
                              )}
                              {canDeleteIdea && (
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleDeleteIdea(idea.id)}
                                  className="blog-btn-danger px-2.5 py-1 text-xs"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-sm leading-relaxed">{idea.description}</p>

                          <div className="blog-muted flex flex-wrap items-center gap-2 text-xs">
                            <UserAvatar
                              name={idea.authorName}
                              src={getUserAvatar(idea.authorId, idea.authorName)}
                              size="sm"
                            />
                            <span>
                              By{" "}
                              <Link
                                href={`/account?userId=${encodeURIComponent(idea.authorId)}`}
                                className="font-semibold underline hover:opacity-80"
                              >
                                {idea.authorName}
                              </Link>
                            </span>
                            <span>·</span>
                            <span>{idea.createdAt}</span>
                            <span>·</span>
                            <span>
                              {comments.length}{" "}
                              {comments.length === 1 ? "comment" : "comments"}
                            </span>
                          </div>

                          <div className="space-y-2.5 border-t border-current/10 pt-3">
                            {comments.map((comment) => {
                              const canDeleteComment = canDeleteOwnOrAdmin(comment.authorId);
                              return (
                                <div
                                  key={comment.id}
                                  className="rounded-xl border border-current/10 bg-[var(--bg-surface-1)]/50 px-3.5 py-2.5 text-xs"
                                >
                                  <div className="mb-1 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <UserAvatar
                                        name={comment.authorName}
                                        src={getUserAvatar(
                                          comment.authorId,
                                          comment.authorName
                                        )}
                                        size="sm"
                                      />
                                      <span className="font-semibold">
                                        {comment.authorName}
                                      </span>
                                      <span className="blog-muted">{comment.createdAt}</span>
                                    </div>

                                    {canDeleteComment && (
                                      <button
                                        type="button"
                                        disabled={isPending}
                                        onClick={() =>
                                          handleDeleteComment(idea.id, comment.id)
                                        }
                                        className="cursor-pointer text-[11px] text-red-400 hover:underline"
                                      >
                                        Remove
                                      </button>
                                    )}
                                  </div>
                                  <p className="leading-relaxed">{comment.content}</p>
                                </div>
                              );
                            })}

                            {activeUser ? (
                              <form
                                onSubmit={(e) => handleCommentSubmit(e, idea.id)}
                                className="flex gap-2 pt-1"
                              >
                                <input
                                  type="text"
                                  disabled={isPending}
                                  value={commentDrafts[idea.id] || ""}
                                  onChange={(e) =>
                                    setCommentDrafts((prev) => ({
                                      ...prev,
                                      [idea.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Write a comment..."
                                  className="blog-input text-xs"
                                />
                                <button
                                  type="submit"
                                  disabled={isPending}
                                  className="blog-btn-secondary shrink-0 text-xs"
                                >
                                  Post Comment
                                </button>
                              </form>
                            ) : (
                              <p className="blog-muted text-xs">
                                <Link href="/login" className="font-semibold underline">
                                  Sign in
                                </Link>{" "}
                                to post a comment.
                              </p>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </section>
            </div>
          </div>
        )}

        {isAdmin && currentTab === "admin" && (
          <section className="space-y-6">
            <div className="blog-card space-y-4">
              <h2 className="text-xl font-bold">
                Pending Ideas ({pendingIdeas.length})
              </h2>
              {pendingIdeas.length === 0 ? (
                <p className="blog-muted text-sm">No pending ideas to review.</p>
              ) : (
                <div className="space-y-3">
                  {pendingIdeas.map((idea) => (
                    <div
                      key={idea.id}
                      className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-current/15 p-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold">{idea.title}</h3>
                          <span className="blog-badge">{idea.category}</span>
                        </div>
                        <p className="text-sm">{idea.description}</p>
                        <p className="blog-muted text-xs">
                          By {idea.authorName} · {idea.createdAt}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              await approveIdeaAction(idea.id, activeUser?.id);
                              setFeedback("Idea approved and published.");
                            })
                          }
                          className="blog-btn-primary text-xs"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDeleteIdea(idea.id)}
                          className="blog-btn-danger text-xs"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="blog-card space-y-4">
              <h2 className="text-xl font-bold">
                Pending Comments ({pendingComments.length})
              </h2>
              {pendingComments.length === 0 ? (
                <p className="blog-muted text-sm">No pending comments.</p>
              ) : (
                <div className="space-y-3">
                  {pendingComments.map((comment) => (
                    <div
                      key={comment.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-current/15 p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold">
                          {comment.authorName} on{" "}
                          <span className="underline">{comment.ideaTitle}</span>
                        </p>
                        <p className="mt-1">{comment.content}</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              await approveCommentAction(comment.id, activeUser?.id);
                              setFeedback("Comment approved.");
                            })
                          }
                          className="blog-btn-primary px-2.5 py-1 text-xs"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDeleteComment("", comment.id)}
                          className="blog-btn-danger px-2.5 py-1 text-xs"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="blog-card space-y-4">
              <h2 className="text-xl font-bold">Members ({safeUsers.length})</h2>
              <div className="space-y-2.5">
                {safeUsers.map((u) => {
                  const isBanned = Boolean(
                    (u as UserAccount & { banned?: boolean }).banned
                  );
                  return (
                    <div
                      key={u.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-current/15 p-3 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <UserAvatar
                          name={u.name}
                          src={getUserAvatar(u.id, u.name)}
                          size="sm"
                        />
                        <div>
                          <span className="font-semibold">{u.name}</span>{" "}
                          <span className="blog-muted">({u.email})</span>
                          <span className="blog-badge ml-2 capitalize">{u.role}</span>
                        </div>
                      </div>

                      {u.id !== activeUser?.id && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              startTransition(async () => {
                                await toggleBanUserAction(u.id, activeUser?.id);
                                setFeedback(
                                  isBanned ? "User unbanned." : "User banned."
                                );
                              })
                            }
                            className="blog-btn-secondary px-2.5 py-1 text-xs"
                          >
                            {isBanned ? "Unban" : "Ban"}
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              startTransition(async () => {
                                await deleteUserAccountAction(u.id, activeUser?.id);
                                setFeedback("User account deleted.");
                              })
                            }
                            className="blog-btn-danger px-2.5 py-1 text-xs"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}