import React, { Suspense } from "react";
import type { RowDataPacket } from "mysql2/promise";
import { auth } from "@/auth";
import { pool } from "@/lib/db";
import type { Role } from "@/lib/board-types";
import ForumsBoard, {
  ForumDirectoryUser,
  ForumReplyItem,
  ForumThreadItem,
} from "./ForumsBoard";
import "../home.css";

interface ThreadRow extends RowDataPacket {
  id: string;
  authorId: string;
  authorName: string | null;
  title: string;
  body: string;
  visibility: "public" | "private";
  createdAt: Date | string;
}

interface MemberRow extends RowDataPacket {
  threadId: string;
  userId: string;
}

interface ReplyRow extends RowDataPacket {
  id: string;
  threadId: string;
  authorId: string;
  authorName: string | null;
  content: string;
  createdAt: Date | string;
}

interface DirectoryUserRow extends RowDataPacket {
  id: string;
  fullName: string | null;
  username: string | null;
  role: string;
}

function normalizeRole(value: unknown): Exclude<Role, "visitor"> {
  return value === "admin" ? "admin" : "member";
}

function toIsoString(value: Date | string | null | undefined): string {
  if (!value) return "";
  return value instanceof Date ? value.toISOString() : String(value);
}

async function ForumsLoader() {
  const session = await auth();
  const sessionUser = session?.user as
    | { id?: string; name?: string | null; email?: string | null; role?: string }
    | undefined;

  const currentUserId = sessionUser?.id ? String(sessionUser.id) : "";
  const currentRole =
    sessionUser?.role === "admin"
      ? "admin"
      : sessionUser?.role === "member"
      ? "member"
      : "visitor";
  const isAdmin = currentRole === "admin";

  let threadRows: ThreadRow[] = [];
  let memberRows: MemberRow[] = [];
  let replyRows: ReplyRow[] = [];
  let userRows: DirectoryUserRow[] = [];

  try {
    const [uRows] = await pool.query<DirectoryUserRow[]>(
      `SELECT id, full_name AS fullName, username, role FROM users`
    );
    userRows = uRows;
  } catch {
    userRows = [];
  }

  try {
    if (isAdmin) {
      const [tRows] = await pool.query<ThreadRow[]>(
        `SELECT
          t.id,
          t.author_id AS authorId,
          COALESCE(u.full_name, u.username, 'Member') AS authorName,
          t.title,
          t.body,
          t.visibility,
          t.created_at AS createdAt
         FROM forum_threads t
         LEFT JOIN users u ON u.id = t.author_id
         ORDER BY t.created_at DESC`
      );
      threadRows = tRows;
    } else if (currentUserId) {
      const [tRows] = await pool.query<ThreadRow[]>(
        `SELECT
          t.id,
          t.author_id AS authorId,
          COALESCE(u.full_name, u.username, 'Member') AS authorName,
          t.title,
          t.body,
          t.visibility,
          t.created_at AS createdAt
         FROM forum_threads t
         LEFT JOIN users u ON u.id = t.author_id
         WHERE t.visibility = 'public'
            OR t.author_id = ?
            OR EXISTS (
              SELECT 1
              FROM forum_thread_members m
              WHERE m.thread_id = t.id AND m.user_id = ?
            )
         ORDER BY t.created_at DESC`,
        [currentUserId, currentUserId]
      );
      threadRows = tRows;
    } else {
      const [tRows] = await pool.query<ThreadRow[]>(
        `SELECT
          t.id,
          t.author_id AS authorId,
          COALESCE(u.full_name, u.username, 'Member') AS authorName,
          t.title,
          t.body,
          t.visibility,
          t.created_at AS createdAt
         FROM forum_threads t
         LEFT JOIN users u ON u.id = t.author_id
         WHERE t.visibility = 'public'
         ORDER BY t.created_at DESC`
      );
      threadRows = tRows;
    }

    const [mRows] = await pool.query<MemberRow[]>(
      `SELECT thread_id AS threadId, user_id AS userId FROM forum_thread_members`
    );
    memberRows = mRows;

    const [rRows] = await pool.query<ReplyRow[]>(
      `SELECT
        r.id,
        r.thread_id AS threadId,
        r.user_id AS authorId,
        COALESCE(u.full_name, u.username, 'Member') AS authorName,
        r.content,
        r.created_at AS createdAt
       FROM forum_replies r
       LEFT JOIN users u ON u.id = r.user_id
       ORDER BY r.created_at ASC`
    );
    replyRows = rRows;
  } catch {
    threadRows = [];
    memberRows = [];
    replyRows = [];
  }

  const invitesByThread = new Map<string, string[]>();
  for (const m of memberRows) {
    const key = String(m.threadId);
    const list = invitesByThread.get(key) ?? [];
    list.push(String(m.userId));
    invitesByThread.set(key, list);
  }

  const repliesByThread = new Map<string, ForumReplyItem[]>();
  for (const r of replyRows) {
    const key = String(r.threadId);
    const list = repliesByThread.get(key) ?? [];
    list.push({
      id: String(r.id),
      threadId: key,
      authorId: String(r.authorId),
      authorName: String(r.authorName || "Member"),
      content: String(r.content),
      createdAt: toIsoString(r.createdAt),
    });
    repliesByThread.set(key, list);
  }

  const initialThreads: ForumThreadItem[] = threadRows.map((t) => {
    const id = String(t.id);
    return {
      id,
      authorId: String(t.authorId),
      authorName: String(t.authorName || "Member"),
      title: String(t.title),
      body: String(t.body),
      visibility: t.visibility === "private" ? "private" : "public",
      createdAt: toIsoString(t.createdAt),
      invitedUserIds: invitesByThread.get(id) ?? [],
      replies: repliesByThread.get(id) ?? [],
    };
  });

  const directoryUsers: ForumDirectoryUser[] = userRows.map((u) => ({
    id: String(u.id),
    name: String(u.fullName || u.username || "Member"),
    role:
      u.role === "admin"
        ? "admin"
        : u.role === "visitor"
        ? "visitor"
        : "member",
  }));

  const boardSessionUser =
    sessionUser && (currentRole === "member" || currentRole === "admin")
      ? {
          id: currentUserId,
          name: sessionUser.name || "",
          email: sessionUser.email || "",
          role: normalizeRole(currentRole),
        }
      : null;

  return (
    <ForumsBoard
      initialThreads={initialThreads}
      users={directoryUsers}
      sessionUser={boardSessionUser}
    />
  );
}

export default function ForumsPage() {
  return (
    <Suspense
      fallback={
        <div className="blog-container py-12 text-sm">Loading Forums...</div>
      }
    >
      <ForumsLoader />
    </Suspense>
  );
}