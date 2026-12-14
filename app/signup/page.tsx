"use client";

import React, { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useSiteTheme } from "../ThemeToggle";
import { HeaderMenu } from "../HeaderMenu";
import "../home.css";

export default function SignUpPage() {
  const [theme] = useSiteTheme();
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [isVerified, setIsVerified] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sendingCode, setSendingCode] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [githubLoading, setGithubLoading] = useState(false);

  const handleSendCode = async () => {
    setError(null);
    setStatusMessage(null);
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError("Enter your email first to receive a verification code.");
      return;
    }

    setSendingCode(true);
    try {
      const res = await fetch("/api/auth/send-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Could not send verification code.");
      } else {
        setVerificationToken(data.verificationToken);
        setIsVerified(false);
        setStatusMessage(
          data?.message || "Verification code sent! Check your inbox."
        );
      }
    } catch {
      setError("Network error while sending verification code.");
    } finally {
      setSendingCode(false);
    }
  };

  const handleVerifyCode = async () => {
    setError(null);
    setStatusMessage(null);
    if (!verificationToken) {
      setError("Please send a verification code first.");
      return;
    }
    if (!code.trim()) {
      setError("Enter the 6-digit verification code.");
      return;
    }

    setVerifyingCode(true);
    try {
      const res = await fetch("/api/auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code: code.trim(),
          verificationToken,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIsVerified(false);
        setError(data?.error || "Invalid verification code.");
      } else {
        setIsVerified(true);
        setStatusMessage("Email verified! You can now complete sign up.");
      }
    } catch {
      setError("Network error while verifying code.");
    } finally {
      setVerifyingCode(false);
    }
  };

  const handleGitHubSignIn = async () => {
    setError(null);
    setGithubLoading(true);
    try {
      await signIn("github", { callbackUrl: "/" });
    } catch {
      setError("Could not start GitHub sign in.");
      setGithubLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!isVerified || !verificationToken) {
      setError("Please send and verify the code sent to your email first.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          password,
          verificationCode: code.trim(),
          verificationToken,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Could not create account.");
        setLoading(false);
        return;
      }

      await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      });

      router.push("/");
      router.refresh();
    } catch {
      setError("Network error while creating account.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="blog-shell" data-theme={theme}>
      <header className="blog-topbar">
        <div className="blog-container flex items-center justify-end gap-4 py-4">
          <div className="flex items-center gap-3">
            <HeaderMenu
              items={[
                { id: "home", label: "Home", href: "/" },
                { id: "login", label: "Sign in", href: "/login" },
                { id: "account", label: "Account", href: "/account" },
              ]}
            />
            <Link href="/" className="blog-logo-wrapper">
              <span className="blog-logo-text">IdeaHub</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="blog-container py-12">
        <div className="blog-card mx-auto max-w-md space-y-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Create Member Account</h1>
            <p className="blog-muted mt-1 text-sm">
              Sign in directly with GitHub, or verify your email and register with a
              password.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/60 bg-red-500/15 px-3.5 py-2.5 text-xs">
              {error}
            </div>
          )}

          {statusMessage && (
            <div className="rounded-xl border border-[var(--brand-secondary-accent)] bg-[var(--brand-deep)]/40 px-3.5 py-2.5 text-xs">
              {statusMessage}
            </div>
          )}

          <button
            type="button"
            disabled={githubLoading || loading}
            onClick={handleGitHubSignIn}
            className="blog-btn-primary flex w-full items-center justify-center gap-2"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 fill-current"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
              />
            </svg>
            <span>
              {githubLoading
                ? "Redirecting to GitHub..."
                : "Sign in with GitHub (No Email or Password)"}
            </span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-current/15" />
            <span className="blog-muted mx-3 shrink-0 text-[11px] uppercase tracking-wider">
              or register with email
            </span>
            <div className="flex-grow border-t border-current/15" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="signup-name"
                className="blog-muted mb-1.5 block text-xs font-semibold"
              >
                Full Name
              </label>
              <input
                id="signup-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your name"
                className="blog-input"
              />
            </div>

            <div>
              <label
                htmlFor="signup-email"
                className="blog-muted mb-1.5 block text-xs font-semibold"
              >
                Email
              </label>
              <div className="flex gap-2">
                <input
                  id="signup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setIsVerified(false);
                    setVerificationToken(null);
                  }}
                  placeholder="you@example.com"
                  className="blog-input"
                />
                <button
                  type="button"
                  disabled={sendingCode}
                  onClick={handleSendCode}
                  className="blog-btn-secondary shrink-0"
                >
                  {sendingCode
                    ? "Sending..."
                    : verificationToken
                    ? "Resend Code"
                    : "Send Code"}
                </button>
              </div>
            </div>

            {verificationToken && (
              <div>
                <label
                  htmlFor="signup-code"
                  className="blog-muted mb-1.5 block text-xs font-semibold"
                >
                  Verification Code
                </label>
                <div className="flex gap-2">
                  <input
                    id="signup-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value);
                      setIsVerified(false);
                    }}
                    placeholder="6-digit code"
                    className="blog-input"
                  />
                  <button
                    type="button"
                    disabled={verifyingCode || isVerified}
                    onClick={handleVerifyCode}
                    className="blog-btn-secondary shrink-0"
                  >
                    {isVerified
                      ? "Verified ✓"
                      : verifyingCode
                      ? "Checking..."
                      : "Verify"}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="signup-password"
                className="blog-muted mb-1.5 block text-xs font-semibold"
              >
                Password
              </label>
              <input
                id="signup-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="blog-input"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !isVerified}
              className="blog-btn-secondary w-full"
            >
              {loading ? "Creating account..." : "Sign up with Email"}
            </button>
          </form>

          <p className="blog-muted text-center text-xs">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold underline">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}