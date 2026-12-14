"use client";

import React, { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ThemeToggle, useSiteTheme } from "../ThemeToggle";
import "../home.css";

export default function LoginPage() {
  const [theme] = useSiteTheme();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [sendingReset, setSendingReset] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      });

      if (res?.error) {
        setError("Invalid email or password.");
        setLoading(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
      setLoading(false);
    }
  };

  const handleGitHubSignIn = async () => {
    setError(null);
    setLoading(true);

    try {
      await signIn("github", { callbackUrl: "/" });
    } catch {
      setError("Could not start GitHub sign-in.");
      setLoading(false);
    }
  };

  const handleToggleForgot = () => {
    setResetError(null);
    setResetMessage(null);
    setForgotOpen((prev) => {
      const next = !prev;
      if (next && !resetEmail && email.trim()) {
        setResetEmail(email.trim());
      }
      return next;
    });
  };

  const handleRequestReset = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setResetError(null);
    setResetMessage(null);

    const normalizedResetEmail = resetEmail.trim().toLowerCase();
    if (!normalizedResetEmail) {
      setResetError("Please enter your account email address.");
      return;
    }

    setSendingReset(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedResetEmail }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || data?.ok === false) {
        setResetError(data?.error || "Could not send password reset email.");
        return;
      }

      setResetMessage(
        data?.message ||
          "If an account exists for that email, a reset link has been sent."
      );
    } catch {
      setResetError("Network error while requesting password reset.");
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="blog-shell" data-theme={theme} suppressHydrationWarning>
      <header className="blog-topbar">
        <div className="blog-container flex items-center justify-between gap-4 py-4">
          <Link href="/" className="blog-logo-wrapper">
            <span className="blog-logo-text">IdeaHub</span>
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link href="/signup" className="blog-btn-secondary text-xs">
              Sign up
            </Link>
          </div>
        </div>
      </header>

      <main className="blog-container py-12">
        <div className="blog-card mx-auto max-w-md space-y-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
            <p className="blog-muted mt-1 text-sm">
              Sign in with your member credentials or GitHub to upvote, comment, and post ideas.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/60 bg-red-500/15 px-3.5 py-2.5 text-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="blog-muted mb-1.5 block text-xs font-semibold"
              >
                Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="blog-input"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="blog-muted mb-1.5 block text-xs font-semibold"
              >
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Your password"
                className="blog-input"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="blog-btn-primary w-full"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <button
            type="button"
            disabled={loading}
            onClick={handleGitHubSignIn}
            className="blog-btn-secondary w-full"
          >
            Continue with GitHub
          </button>

          <div className="space-y-2">
            <div className="flex justify-center">
              <button
                type="button"
                aria-expanded={forgotOpen}
                aria-controls="forgot-password-dropdown"
                onClick={handleToggleForgot}
                className="blog-muted cursor-pointer text-xs font-semibold underline hover:opacity-80"
              >
                {forgotOpen ? "Hide forgot password" : "Forgot password?"}
              </button>
            </div>

            <div
              className={`grid transition-all duration-300 ease-in-out ${
                forgotOpen
                  ? "grid-rows-[1fr] opacity-100"
                  : "grid-rows-[0fr] opacity-0 pointer-events-none"
              }`}
            >
              <div className="overflow-hidden">
                <form
                  id="forgot-password-dropdown"
                  onSubmit={handleRequestReset}
                  className="mt-1 space-y-3 rounded-xl border border-current/15 bg-[var(--bg-surface-1)]/60 p-3.5"
                >
                  <div>
                    <label
                      htmlFor="forgot-password-email"
                      className="blog-muted mb-1.5 block text-xs font-semibold"
                    >
                      Enter your email to receive a reset link
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="forgot-password-email"
                        type="email"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="blog-input"
                      />
                      <button
                        type="submit"
                        disabled={sendingReset}
                        className="blog-btn-secondary shrink-0 text-xs"
                      >
                        {sendingReset ? "Sending..." : "Send Link"}
                      </button>
                    </div>
                  </div>

                  {resetError && (
                    <p className="text-xs text-red-400">{resetError}</p>
                  )}

                  {resetMessage && (
                    <p className="text-xs text-emerald-400">{resetMessage}</p>
                  )}
                </form>
              </div>
            </div>
          </div>

          <p className="blog-muted text-center text-xs">
            Don&apos;t have an account?{" "}
            <Link href="/signup" className="font-semibold underline">
              Create member account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}