"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { ThemeToggle } from "./ThemeToggle";

export interface HeaderMenuItem {
  id: string;
  label: string;
  href?: string;
  onClick?: () => void;
  active?: boolean;
  variant?: "primary" | "secondary" | "danger";
}

export interface BlogSearchControls {
  categories: string[];
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  authors: string[];
  selectedAuthor: string;
  onSelectAuthor: (author: string) => void;
  dates: string[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  minVotes: number;
  onSelectMinVotes: (votes: number) => void;
  sortBy?: "newest" | "votes";
  onSelectSortBy?: (sort: "newest" | "votes") => void;
  onResetFilters?: () => void;
}

interface HeaderMenuProps {
  items?: HeaderMenuItem[];
  onToggleWish?: () => void;
  wishOpen?: boolean;
  searchControls?: BlogSearchControls;
}

const DEFAULT_MENU_ITEMS: HeaderMenuItem[] = [
  { id: "home", label: "Home", href: "/" },
  { id: "login", label: "Login", href: "/login" },
  { id: "signup", label: "Sign Up", href: "/signup" },
  { id: "account", label: "Account", href: "/account" },
];

export function HeaderMenu({
  items,
  onToggleWish,
  wishOpen,
  searchControls,
}: HeaderMenuProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const resolvedItems: HeaderMenuItem[] =
    items && items.length > 0
      ? items
      : [
          ...DEFAULT_MENU_ITEMS,
          ...(onToggleWish
            ? [
                {
                  id: "wish",
                  label: wishOpen ? "Close Wish" : "Make a Wish",
                  onClick: onToggleWish,
                  active: Boolean(wishOpen),
                  variant: "primary" as const,
                },
              ]
            : []),
        ];

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const drawerContent =
    mounted && open
      ? createPortal(
          <div
            className="blog-sidebar-layer"
            role="dialog"
            aria-modal="true"
            aria-label="Menu and Blog Search"
          >
            <div
              className="blog-sidebar-backdrop"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />

            <aside className="blog-sidebar">
              <div className="blog-sidebar__header">
                <span className="blog-sidebar__title">Menu &amp; Search</span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close sidebar"
                  className="blog-btn-secondary blog-sidebar__close"
                >
                  ✕
                </button>
              </div>

              <div className="blog-sidebar__body">
                <div className="blog-sidebar__section blog-menu-panel__theme-row">
                  <span className="blog-menu-panel__label">Theme</span>
                  <ThemeToggle />
                </div>

                {searchControls && (
                  <div className="blog-sidebar__section space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="blog-sidebar__heading">
                        Categories &amp; Tags
                      </span>
                      {searchControls.onResetFilters && (
                        <button
                          type="button"
                          onClick={searchControls.onResetFilters}
                          className="cursor-pointer text-xs font-semibold underline opacity-85 hover:opacity-100"
                        >
                          Reset
                        </button>
                      )}
                    </div>

                    <div className="space-y-2">
                      <span className="blog-muted block text-xs font-semibold">
                        Categories
                      </span>
                      <div className="blog-sidebar__chips">
                        <button
                          type="button"
                          onClick={() => searchControls.onSelectCategory("all")}
                          className={`blog-tag-chip ${
                            searchControls.selectedCategory === "all"
                              ? "blog-tag-chip--active"
                              : ""
                          }`}
                        >
                          All Categories
                        </button>
                        {searchControls.categories.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() =>
                              searchControls.onSelectCategory(
                                searchControls.selectedCategory === cat ? "all" : cat
                              )
                            }
                            className={`blog-tag-chip ${
                              searchControls.selectedCategory === cat
                                ? "blog-tag-chip--active"
                                : ""
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="sidebar-author-search"
                        className="blog-muted block text-xs font-semibold"
                      >
                        Author Search
                      </label>
                      <input
                        id="sidebar-author-search"
                        type="text"
                        list="sidebar-authors-list"
                        value={searchControls.selectedAuthor}
                        onChange={(e) => searchControls.onSelectAuthor(e.target.value)}
                        placeholder="Search author..."
                        className="blog-input"
                      />
                      <datalist id="sidebar-authors-list">
                        {searchControls.authors.map((author) => (
                          <option key={author} value={author} />
                        ))}
                      </datalist>
                      {searchControls.authors.length > 0 && (
                        <div className="blog-sidebar__chips pt-1">
                          {searchControls.authors.map((author) => (
                            <button
                              key={author}
                              type="button"
                              onClick={() =>
                                searchControls.onSelectAuthor(
                                  searchControls.selectedAuthor === author ? "" : author
                                )
                              }
                              className={`blog-tag-chip ${
                                searchControls.selectedAuthor === author
                                  ? "blog-tag-chip--active"
                                  : ""
                              }`}
                            >
                              {author}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="sidebar-date-from"
                        className="blog-muted block text-xs font-semibold"
                      >
                        Date (From)
                      </label>
                      <input
                        id="sidebar-date-from"
                        type="date"
                        value={searchControls.selectedDate}
                        onChange={(e) => searchControls.onSelectDate(e.target.value)}
                        className="blog-input"
                      />
                      {searchControls.dates.length > 0 && (
                        <div className="blog-sidebar__chips pt-1">
                          {searchControls.dates.slice(0, 4).map((dt) => (
                            <button
                              key={dt}
                              type="button"
                              onClick={() =>
                                searchControls.onSelectDate(
                                  searchControls.selectedDate === dt ? "" : dt
                                )
                              }
                              className={`blog-tag-chip ${
                                searchControls.selectedDate === dt
                                  ? "blog-tag-chip--active"
                                  : ""
                              }`}
                            >
                              {dt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <span className="blog-muted block text-xs font-semibold">
                        Vote Tags
                      </span>
                      <div className="blog-sidebar__chips">
                        {[1, 3, 5, 10].map((threshold) => (
                          <button
                            key={threshold}
                            type="button"
                            onClick={() =>
                              searchControls.onSelectMinVotes(
                                searchControls.minVotes === threshold ? 0 : threshold
                              )
                            }
                            className={`blog-tag-chip ${
                              searchControls.minVotes === threshold
                                ? "blog-tag-chip--active"
                                : ""
                            }`}
                          >
                            {threshold}+ votes
                          </button>
                        ))}
                      </div>
                    </div>

                    {searchControls.onSelectSortBy && (
                      <div className="space-y-2">
                        <span className="blog-muted block text-xs font-semibold">
                          Sort By
                        </span>
                        <div className="blog-sidebar__chips">
                          <button
                            type="button"
                            onClick={() => searchControls.onSelectSortBy?.("newest")}
                            className={`blog-tag-chip ${
                              (searchControls.sortBy || "newest") === "newest"
                                ? "blog-tag-chip--active"
                                : ""
                            }`}
                          >
                            Newest
                          </button>
                          <button
                            type="button"
                            onClick={() => searchControls.onSelectSortBy?.("votes")}
                            className={`blog-tag-chip ${
                              searchControls.sortBy === "votes"
                                ? "blog-tag-chip--active"
                                : ""
                            }`}
                          >
                            Top Votes
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="blog-sidebar__section space-y-2">
                  <span className="blog-sidebar__heading">Navigation</span>
                  <div className="blog-menu-panel__list">
                    {resolvedItems.map((item) => {
                      const btnClass =
                        item.variant === "primary"
                          ? "blog-btn-primary blog-menu-item-btn"
                          : item.variant === "danger"
                          ? "blog-btn-danger blog-menu-item-btn"
                          : "blog-btn-secondary blog-menu-item-btn";

                      if (item.href) {
                        return (
                          <Link
                            key={item.id}
                            href={item.href}
                            onClick={() => {
                              item.onClick?.();
                              setOpen(false);
                            }}
                            className={`${btnClass} ${
                              item.active ? "blog-menu-item-btn--active" : ""
                            }`}
                          >
                            {item.label}
                          </Link>
                        );
                      }

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            item.onClick?.();
                            setOpen(false);
                          }}
                          className={`${btnClass} ${
                            item.active ? "blog-menu-item-btn--active" : ""
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </aside>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="blog-menu-dropdown">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="blog-btn-secondary blog-menu-trigger"
      >
        <span aria-hidden="true">☰</span>
        <span>Menu</span>
      </button>
      {drawerContent}
    </div>
  );
}