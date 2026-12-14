import React, { Suspense } from "react";
import { connection } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import { auth } from "@/auth";
import { pool } from "@/lib/db";
import IdeaBoard from "./IdeaBoard";
import "./home.css";

interface IdeaRow extends RowDataPacket {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  status: string;
  isFeatured: number | boolean;
  rejectionReason: string | null;
  createdAt: Date | string;
  publishedAt: Date | string | null;
  updatedAt: Date | string;
  pinned: number | boolean;
  authorName: string | null;
}

interface UserRow extends RowDataPacket {
  id: string;
  username: string;
  email: string;
  fullName: string;
  bio: string | null;
  avatarUrl: string | null;
  role: string;
  createdAt: Date | string;
}

interface CommentRow extends RowDataPacket {
  id: string;
  ideaId: string;
  authorId: string;
  authorName: string | null;
  content: string;
  status: string | null;
  createdAt: Date | string;
}

interface UpvoteRow extends RowDataPacket {
  ideaId: string;
  userId: string;
}

interface ForumPreviewRow extends RowDataPacket {
  id: string;
  title: string;
  body: string;
  visibility: "public" | "private";
  createdAt: Date | string;
}

function normalizeRole(value: unknown): "member" | "admin" {
  return value === "admin" ? "admin" : "member";
}

function normalizeStatus(value: unknown): "approved" | "pending" | "rejected" {
  if (value === "approved" || value === "pending" || value === "rejected") {
    return value;
  }
  return "pending";
}

function normalizeCommentStatus(
  value: unknown
): "pending" | "approved" | "rejected" {
  if (value === "pending" || value === "approved" || value === "rejected") {
    return value;
  }
  return "approved";
}

function toIsoString(value: Date | string | null | undefined): string {
  if (!value) return "";
  return value instanceof Date ? value.toISOString() : String(value);
}

async function IdeaBoardLoader() {
  await connection();
  const session = await auth();

  const [ideaRows] = await pool.query<IdeaRow[]>(
    `SELECT
      i.id,
      i.user_id AS userId,
      i.title,
      i.description,
      i.category,
      i.status,
      i.is_featured AS isFeatured,
      i.rejection_reason AS rejectionReason,
      i.created_at AS createdAt,
      i.published_at AS publishedAt,
      i.updated_at AS updatedAt,
      i.pinned,
      COALESCE(u.full_name, u.username, '') AS authorName
     FROM ideas i
     LEFT JOIN users u ON u.id = i.user_id
     ORDER BY COALESCE(i.pinned, 0) DESC, i.created_at DESC`
  );

  const [userRows] = await pool.query<UserRow[]>(
    `SELECT
      id,
      username,
      email,
      full_name AS fullName,
      bio,
      avatar_url AS avatarUrl,
      role,
      created_at AS createdAt
     FROM users`
  );

  let commentRows: CommentRow[] = [];
  try {
    const [rows] = await pool.query<CommentRow[]>(
      `SELECT
        c.id,
        c.idea_id AS ideaId,
        c.user_id AS authorId,
        COALESCE(u.full_name, u.username, 'Member') AS authorName,
        c.content,
        c.status,
        c.created_at AS createdAt
       FROM comments c
       LEFT JOIN users u ON u.id = c.user_id
       ORDER BY c.created_at ASC`
    );
    commentRows = rows;
  } catch {
    commentRows = [];
  }

  let upvoteRows: UpvoteRow[] = [];
  try {
    const [rows] = await pool.query<UpvoteRow[]>(
      `SELECT idea_id AS ideaId, user_id AS userId FROM idea_upvotes`
    );
    upvoteRows = rows;
  } catch {
    upvoteRows = [];
  }

  const sessionUser = session?.user
    ? {
        id: String((session.user as { id?: string }).id || ""),
        name: session.user.name || "",
        email: session.user.email || "",
        role: normalizeRole((session.user as { role?: string }).role),
      }
    : null;

  let forumRows: ForumPreviewRow[] = [];
  try {
    if (sessionUser?.role === "admin") {
      const [rows] = await pool.query<ForumPreviewRow[]>(
        `SELECT
          t.id,
          t.title,
          t.body,
          t.visibility,
          t.created_at AS createdAt
         FROM forum_threads t
         ORDER BY t.created_at DESC`
      );
      forumRows = rows;
    } else if (sessionUser?.id) {
      const [rows] = await pool.query<ForumPreviewRow[]>(
        `SELECT
          t.id,
          t.title,
          t.body,
          t.visibility,
          t.created_at AS createdAt
         FROM forum_threads t
         WHERE t.visibility = 'public'
            OR t.author_id = ?
            OR EXISTS (
              SELECT 1
              FROM forum_thread_members m
              WHERE m.thread_id = t.id AND m.user_id = ?
            )
         ORDER BY t.created_at DESC`,
        [sessionUser.id, sessionUser.id]
      );
      forumRows = rows;
    } else {
      const [rows] = await pool.query<ForumPreviewRow[]>(
        `SELECT
          t.id,
          t.title,
          t.body,
          t.visibility,
          t.created_at AS createdAt
         FROM forum_threads t
         WHERE t.visibility = 'public'
         ORDER BY t.created_at DESC`
      );
      forumRows = rows;
    }
  } catch {
    forumRows = [];
  }

  const forumPreviews = forumRows.map((t) => ({
    id: String(t.id),
    name: String(t.title ?? ""),
    dateStarted: toIsoString(t.createdAt),
    firstIdea: String(t.body ?? ""),
    visibility:
      t.visibility === "private" ? ("private" as const) : ("public" as const),
  }));

  const commentsByIdea = new Map<
    string,
    Array<{
      id: string;
      ideaId: string;
      authorId: string;
      authorName: string;
      content: string;
      status: "pending" | "approved" | "rejected";
      createdAt: string;
    }>
  >();

  for (const c of commentRows) {
    const key = String(c.ideaId ?? "");
    const list = commentsByIdea.get(key) ?? [];
    list.push({
      id: String(c.id),
      ideaId: key,
      authorId: String(c.authorId ?? ""),
      authorName: String(c.authorName ?? "Member"),
      content: String(c.content ?? ""),
      status: normalizeCommentStatus(c.status),
      createdAt: toIsoString(c.createdAt),
    });
    commentsByIdea.set(key, list);
  }

  const upvotesByIdea = new Map<string, string[]>();
  for (const v of upvoteRows) {
    const key = String(v.ideaId ?? "");
    const list = upvotesByIdea.get(key) ?? [];
    const uid = String(v.userId ?? "");
    if (uid && !list.includes(uid)) {
      list.push(uid);
    }
    upvotesByIdea.set(key, list);
  }

  const ideas = ideaRows.map((row) => {
    const id = String(row.id);
    const text = String(row.description ?? "");
    const authorId = String(row.userId ?? "");
    return {
      id,
      userId: authorId,
      authorId,
      title: String(row.title ?? ""),
      description: text,
      category: String(row.category ?? ""),
      authorName: String(row.authorName ?? ""),
      status: normalizeStatus(row.status),
      isFeatured: Boolean(row.isFeatured),
      rejectionReason: row.rejectionReason ? String(row.rejectionReason) : null,
      createdAt: toIsoString(row.createdAt),
      publishedAt: row.publishedAt ? toIsoString(row.publishedAt) : null,
      updatedAt: toIsoString(row.updatedAt),
      pinned: Boolean(row.pinned),
      upvotes: upvotesByIdea.get(id) ?? [],
      comments: commentsByIdea.get(id) ?? [],
    };
  });

  const users = userRows.map((row) => {
    const fullName = String(row.fullName ?? "");
    const username = String(row.username ?? "");
    const displayName = fullName || username;
    return {
      id: String(row.id),
      username,
      name: displayName,
      fullName,
      email: String(row.email ?? ""),
      bio: row.bio ? String(row.bio) : "",
      avatarUrl: row.avatarUrl ? String(row.avatarUrl) : "",
      role: normalizeRole(row.role),
      joinedAt: toIsoString(row.createdAt),
    };
  });

  return (
    <IdeaBoard
      ideas={ideas}
      users={users}
      sessionUser={sessionUser}
      forumPreviews={forumPreviews}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="blog-container py-12 text-sm">Loading IdeaHub...</div>
      }
    >
      <IdeaBoardLoader />
    </Suspense>
  );
}