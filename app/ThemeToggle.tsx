"use client";

import React, { useEffect, useState } from "react";

export const THEME_STORAGE_KEY = "cscclubs_theme_v1";
const THEME_CHANGE_EVENT = "cscclubs-theme-change";

function SunMoonIcon({ theme }: { theme: "dark" | "light" }) {
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-1">
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ opacity: theme === "light" ? 1 : 0.55 }}
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </svg>
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ opacity: theme === "dark" ? 1 : 0.55 }}
      >
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
      </svg>
    </span>
  );
}

function readThemeFromDomOrStorage(): "dark" | "light" {
  if (typeof window === "undefined") return "dark";
  const attr = document.documentElement.getAttribute("data-theme");
  if (attr === "light" || attr === "dark") return attr;
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function useSiteTheme(): ["dark" | "light", () => void] {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    setTheme(readThemeFromDomOrStorage());

    const handleThemeEvent = (event: Event) => {
      const customEvent = event as CustomEvent<"dark" | "light">;
      if (customEvent.detail === "dark" || customEvent.detail === "light") {
        setTheme(customEvent.detail);
      } else {
        setTheme(readThemeFromDomOrStorage());
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === THEME_STORAGE_KEY &&
        (event.newValue === "dark" || event.newValue === "light")
      ) {
        document.documentElement.setAttribute("data-theme", event.newValue);
        setTheme(event.newValue);
      }
    };

    window.addEventListener(THEME_CHANGE_EVENT, handleThemeEvent);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, handleThemeEvent);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const toggleTheme = () => {
    const current = readThemeFromDomOrStorage();
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
    setTheme(next);
    window.dispatchEvent(
      new CustomEvent<"dark" | "light">(THEME_CHANGE_EVENT, { detail: next })
    );
  };

  return [theme, toggleTheme];
}

export function ThemeToggle() {
  const [theme, toggleTheme] = useSiteTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const displayTheme: "dark" | "light" = mounted ? theme : "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${displayTheme === "dark" ? "light" : "dark"} theme`}
      aria-pressed={displayTheme === "light"}
      suppressHydrationWarning
      className="blog-theme-toggle"
    >
      <SunMoonIcon theme={displayTheme} />
      <span suppressHydrationWarning>
        {displayTheme === "dark" ? "Dark" : "Light"}
      </span>
    </button>
  );
}