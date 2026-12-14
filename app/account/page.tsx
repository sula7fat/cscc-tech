"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { ThemeToggle, useSiteTheme } from "../ThemeToggle";
import "../home.css";

const PFP_STORAGE_PREFIX = "ideahub_pfp_";
const LEGACY_PFP_MAP_KEY = "cscclubs_user_pfps_v1";

interface AccountProfile {
  id: string;
  username: string;
  name: string;
  email?: string;
  role: string;
  joinedAt: string;
}

interface AccountIdeaItem {
  id: string;
  title: string;
  description: string;
  category: string;
  authorId: string;
  authorName: string;
  createdAt: string;
  status: "pending" | "approved" | "rejected";
  pinned: boolean;
  upvoteCount: number;
}

function readStoredAvatar(userId: string): string {
  if (!userId || typeof window === "undefined") return "";
  try {
    const direct = window.localStorage.getItem(`${PFP_STORAGE_PREFIX}${userId}`);
    if (direct) return direct;

    const legacyRaw = window.localStorage.getItem(LEGACY_PFP_MAP_KEY);
    if (legacyRaw) {
      const legacyMap = JSON.parse(legacyRaw) as Record<string, string>;
      if (legacyMap[userId]) return legacyMap[userId];
    }
  } catch {
    // Ignore storage errors
  }
  return "";
}

function writeStoredAvatar(userId: string, url: string) {
  if (!userId || typeof window === "undefined") return;
  try {
    if (url) {
      window.localStorage.setItem(`${PFP_STORAGE_PREFIX}${userId}`, url);
    } else {
      window.localStorage.removeItem(`${PFP_STORAGE_PREFIX}${userId}`);
    }

    const legacyRaw = window.localStorage.getItem(LEGACY_PFP_MAP_KEY);
    const legacyMap = legacyRaw
      ? (JSON.parse(legacyRaw) as Record<string, string>)
      : {};
    if (url) {
      legacyMap[userId] = url;
    } else {
      delete legacyMap[userId];
    }
    window.localStorage.setItem(LEGACY_PFP_MAP_KEY, JSON.stringify(legacyMap));
  } catch {
    // Ignore storage errors
  }
}

function AccountPageInner() {
  const [theme] = useSiteTheme();
  const { data: session, status } = useSession();
  const searchParams = useSearchParams();
  const viewedUserIdParam = (searchParams.get("userId") || "").trim();

  const sessionUser = session?.user as
    | { id?: string; name?: string | null; email?: string | null; role?: string }
    | undefined;

  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [postedIdeas, setPostedIdeas] = useState<AccountIdeaItem[]>([]);
  const [isOwnAccount, setIsOwnAccount] = useState<boolean>(false);
  const [loadingAccount, setLoadingAccount] = useState<boolean>(true);
  const [accountError, setAccountError] = useState<string | null>(null);

  const [pfpUrl, setPfpUrl] = useState<string>("");
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [imageError, setImageError] = useState<boolean>(false);

  useEffect(() => {
    let active = true;

    async function loadAccountData() {
      setLoadingAccount(true);
      setAccountError(null);

      try {
        const query = viewedUserIdParam
          ? `?userId=${encodeURIComponent(viewedUserIdParam)}`
          : "";
        const res = await fetch(`/api/account${query}`, { cache: "no-store" });
        const data = await res.json().catch(() => ({}));

        if (!active) return;

        if (!res.ok || data.ok === false) {
          setAccountError(data.error || "Unable to load account.");
          setProfile(null);
          setPostedIdeas([]);
          return;
        }

        if (data.profile) {
          setProfile(data.profile as AccountProfile);
          setPostedIdeas(
            Array.isArray(data.ideas) ? (data.ideas as AccountIdeaItem[]) : []
          );
          setIsOwnAccount(Boolean(data.isOwnAccount));
          const avatarKey = String(data.profile.id);
          const stored = readStoredAvatar(avatarKey);
          setPfpUrl(stored);
          setImageError(false);
        } else if (sessionUser?.email || sessionUser?.name) {
          const fallbackId = sessionUser.id || sessionUser.email || "member-session";
          setProfile({
            id: fallbackId,
            username: (sessionUser.email || "member").split("@")[0],
            name: sessionUser.name || "CSC Club Member",
            email: sessionUser.email || undefined,
            role: sessionUser.role || "member",
            joinedAt: "",
          });
          setPostedIdeas([]);
          setIsOwnAccount(true);
          setPfpUrl(readStoredAvatar(fallbackId));
          setImageError(false);
        } else {
          setProfile(null);
          setPostedIdeas([]);
          setIsOwnAccount(false);
        }
      } catch {
        if (!active) return;
        setAccountError("Network error while loading account.");
      } finally {
        if (active) setLoadingAccount(false);
      }
    }

    loadAccountData();
    return () => {
      active = false;
    };
  }, [viewedUserIdParam, sessionUser?.id, sessionUser?.name, sessionUser?.email, sessionUser?.role]);

  const handleSaveProfile = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isOwnAccount || !profile) return;
    setSavedNotice(null);
    const trimmed = pfpUrl.trim();
    setPfpUrl(trimmed);
    setImageError(false);

    try {
      writeStoredAvatar(profile.id, trimmed);
      setSavedNotice("Profile picture preferences saved.");
    } catch {
      setSavedNotice("Could not save preference in browser storage.");
    }
  };

  const handleClearPicture = () => {
    if (!isOwnAccount || !profile) return;
    setPfpUrl("");
    setImageError(false);
    setSavedNotice(null);
    writeStoredAvatar(profile.id, "");
    setSavedNotice("Profile picture cleared.");
  };

  const displayName = profile?.name || sessionUser?.name || "CSC Club Member";
  const displayEmail =
    profile?.email ||
    (isOwnAccount ? sessionUser?.email || "Not signed in" : `@${profile?.username || "member"}`);
  const displayRole =
    profile?.role ||
    sessionUser?.role ||
    (status === "authenticated" ? "member" : "visitor");
  const initials =
    displayName
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "C";

  return (
    <div className="blog-shell" data-theme={theme}>
      <header className="blog-topbar">
        <div className="blog-container flex items-center justify-between gap-4 py-4">
          <Link href="/" className="blog-btn-secondary">
            Back to Blog
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link href="/" className="blog-logo-wrapper">
              <span className="blog-logo-text">IdeaHub</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="blog-container py-10">
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold tracking-tight">
              {isOwnAccount || !viewedUserIdParam
                ? "Account Settings"
                : `${displayName}'s Profile`}
            </h1>
            <p className="blog-muted text-sm">
              {isOwnAccount || !viewedUserIdParam
                ? "Manage your member identity, profile avatar, active session, and published ideas."
                : `Browse blogs and ideas posted by ${displayName}.`}
            </p>
          </div>

          {accountError && (
            <div className="rounded-xl border border-red-500/60 bg-red-500/15 px-4 py-3 text-xs">
              {accountError}
            </div>
          )}

          <section className="blog-card space-y-5">
            {loadingAccount ? (
              <p className="blog-muted text-sm">Loading account...</p>
            ) : (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  {pfpUrl && !imageError ? (
                    <img
                      src={pfpUrl}
                      alt={`${displayName} avatar`}
                      onError={() => setImageError(true)}
                      className="h-16 w-16 rounded-full object-cover ring-1 ring-white/15"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white/10 text-lg font-bold"
                    >
                      {initials}
                    </div>
                  )}

                  <div className="space-y-1">
                    <h2 className="text-lg font-semibold leading-snug">
                      {displayName}
                    </h2>
                    <p className="blog-muted text-sm">{displayEmail}</p>
                    <p className="blog-muted text-xs uppercase tracking-wider">
                      Role: {displayRole}
                      {profile?.joinedAt ? ` · Joined ${profile.joinedAt}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {status === "authenticated" && isOwnAccount ? (
                    <button
                      type="button"
                      onClick={() => signOut({ callbackUrl: "/login" })}
                      className="blog-btn-secondary"
                    >
                      Sign out
                    </button>
                  ) : !viewedUserIdParam ? (
                    <>
                      <Link href="/login" className="blog-btn-secondary">
                        Sign in
                      </Link>
                      <Link href="/signup" className="blog-btn-primary">
                        Sign up
                      </Link>
                    </>
                  ) : null}
                </div>
              </div>
            )}
          </section>

          {isOwnAccount && profile && (
            <section className="blog-card space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">Profile Picture</h2>
                <p className="blog-muted text-xs">
                  Paste an image URL to customize how your avatar appears on your
                  profile.
                </p>
              </div>

              {savedNotice && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                  {savedNotice}
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="account-pfp-url"
                    className="blog-muted block text-xs font-semibold"
                  >
                    Avatar Image URL
                  </label>
                  <input
                    id="account-pfp-url"
                    type="url"
                    value={pfpUrl}
                    onChange={(e) => {
                      setPfpUrl(e.target.value);
                      setImageError(false);
                    }}
                    placeholder="https://example.com/avatar.png"
                    className="blog-input"
                  />
                  {imageError && (
                    <p className="text-xs text-red-400">
                      That image URL could not be loaded. Showing initials
                      fallback instead.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button type="submit" className="blog-btn-primary">
                    Save Avatar
                  </button>
                  {pfpUrl && (
                    <button
                      type="button"
                      onClick={handleClearPicture}
                      className="blog-btn-secondary"
                    >
                      Remove Avatar
                    </button>
                  )}
                </div>
              </form>
            </section>
          )}

          <section className="blog-card space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">
                Posted Blogs &amp; Ideas ({postedIdeas.length})
              </h2>
            </div>

            {loadingAccount ? (
              <p className="blog-muted text-sm">Loading posts...</p>
            ) : postedIdeas.length === 0 ? (
              <p className="blog-muted text-sm">
                No blogs or ideas posted by {displayName} yet.
              </p>
            ) : (
              <div className="space-y-3">
                {postedIdeas.map((post) => (
                  <article
                    key={post.id}
                    className={`rounded-xl border p-4 ${
                      post.pinned
                        ? "border-amber-400/70 bg-amber-500/10"
                        : "border-current/15 bg-[var(--bg-surface-1)]/60"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        {post.pinned && (
                          <span className="blog-badge">📌 Pinned</span>
                        )}
                        <span className="blog-badge">{post.category}</span>
                        {post.status !== "approved" && (
                          <span className="blog-badge capitalize">
                            {post.status}
                          </span>
                        )}
                      </div>
                      <span className="blog-muted">
                        ▲ {post.upvoteCount} · {post.createdAt}
                      </span>
                    </div>

                    <h3 className="mt-2 text-base font-bold">{post.title}</h3>
                    <p className="blog-muted mt-1 text-sm leading-relaxed">
                      {post.description}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <div className="blog-shell">
          <div className="blog-container py-10">
            <p className="blog-muted text-sm">Loading account...</p>
          </div>
        </div>
      }
    >
      <AccountPageInner />
    </Suspense>
  );
}