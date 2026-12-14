"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ThemeToggle, useSiteTheme } from "../ThemeToggle";
import "../home.css";

function ResetPasswordForm() {
  const [theme] = useSiteTheme();
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") || "").trim();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!token) {
      setError("Invalid or missing reset token in the link.");
      return;
    }

    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || data?.ok === false) {
        setError(data?.error || "Could not reset password.");
        return;
      }

      setNewPassword("");
      setConfirmPassword("");
      setSuccessMessage(
        data?.message || "Password updated! You can now sign in."
      );
    } catch {
      setError("Network error while resetting password.");
    } finally {
      setSubmitting(false);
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
            <Link href="/login" className="blog-btn-secondary text-xs">
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="blog-container py-12">
        <div className="blog-card mx-auto max-w-md space-y-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Reset Password</h1>
            <p className="blog-muted mt-1 text-sm">
              Enter a new password for your IdeaHub account.
            </p>
          </div>

          {!token && (
            <div className="rounded-xl border border-red-500/60 bg-red-500/15 px-3.5 py-2.5 text-xs">
              Missing reset token. Please request a fresh reset link from the login page.
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/60 bg-red-500/15 px-3.5 py-2.5 text-xs">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="rounded-xl border border-[var(--brand-secondary-accent)] bg-[var(--brand-deep)]/40 px-3.5 py-2.5 text-xs">
              {successMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="reset-new-password"
                className="blog-muted mb-1.5 block text-xs font-semibold"
              >
                New Password
              </label>
              <input
                id="reset-new-password"
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="blog-input"
              />
            </div>

            <div>
              <label
                htmlFor="reset-confirm-password"
                className="blog-muted mb-1.5 block text-xs font-semibold"
              >
                Confirm New Password
              </label>
              <input
                id="reset-confirm-password"
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="blog-input"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !token}
              className="blog-btn-primary w-full"
            >
              {submitting ? "Updating password..." : "Update Password"}
            </button>
          </form>

          <p className="blog-muted text-center text-xs">
            Back to{" "}
            <Link href="/login" className="font-semibold underline">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="blog-container py-12 text-sm">Loading...</div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}