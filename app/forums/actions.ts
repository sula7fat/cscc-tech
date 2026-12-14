"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { auth } from "@/auth";
import { pool } from "@/lib/db";

interface UserRow extends RowDataPacket {
  id: string;
  role: string;
  fullName: string | null;
  username: string | null;
}

interface ThreadAccessRow extends RowDataPacket {
  id: string;
  authorId: string;
  visibility: "public" | "private";
  isInvited: number;
}

interface ForumDeleteRow extends RowDataPacket {
  id: string;
  authorId: string;
}

async function ensureForumTables() {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS forum_threads (
      id varchar(64) NOT NULL PRIMARY KEY,
      author_id varchar(64) NOT NULL,
      title varchar(255) NOT NULL,
      body text NOT NULL,
      visibility enum('public', 'private') NOT NULL DEFAULT 'public',
      created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_forum_threads_visibility (visibility),
      INDEX idx_forum_threads_author_id (author_id),
      INDEX idx_forum_threads_created_at (created_at)
    )
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS forum_thread_members (
      thread_id varchar(64) NOT NULL,
      user_id varchar(64) NOT NULL,
      invited_by varchar(64) NOT NULL,
      created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (thread_id, user_id),
      INDEX idx_forum_thread_members_user_id (user_id)
    )
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS forum_replies (
      id varchar(64) NOT NULL PRIMARY KEY,
      thread_id varchar(64) NOT NULL,
      user_id varchar(64) NOT NULL,
      content text NOT NULL,
      created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_forum_replies_thread_id (thread_id),
      INDEX idx_forum_replies_user_id (user_id)
    )
  `);
}

async function getCurrentMember(fallbackUserId?: string): Promise<{
  id: string;
  role: string;
  displayName: string;
}> {
  const session = await auth();
  const sessionUser = session?.user as
    | { id?: string; email?: string | null; name?: string | null }
    | undefined;

  if (!sessionUser?.id && !sessionUser?.email && !fallbackUserId?.trim()) {
    throw new Error("Sign in required.");
  }

  const [rows] = await pool.query<UserRow[]>(
    sessionUser?.id
      ? `SELECT id, role, full_name AS fullName, username FROM users WHERE id = ? LIMIT 1`
      : sessionUser?.email
      ? `SELECT id, role, full_name AS fullName, username FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1`
      : `SELECT id, role, full_name AS fullName, username FROM users WHERE id = ? LIMIT 1`,
    [sessionUser?.id || sessionUser?.email || fallbackUserId!.trim()]
  );

  const user = rows[0];
  if (!user?.id) {
    throw new Error("User account not found.");
  }

  if (user.role !== "member" && user.role !== "admin") {
    throw new Error("Member or admin role required.");
  }

  const displayName =
    user.fullName?.trim() ||
    user.username?.trim() ||
    sessionUser?.name?.trim() ||
    "Member";

  return {
    id: String(user.id),
    role: String(user.role),
    displayName,
  };
}

async function canAccessThread(
  threadId: string,
  userId: string,
  userRole: string
): Promise<ThreadAccessRow | null> {
  const [rows] = await pool.query<ThreadAccessRow[]>(
    `SELECT
      t.id,
      t.author_id AS authorId,
      t.visibility,
      EXISTS(
        SELECT 1
        FROM forum_thread_members m
        WHERE m.thread_id = t.id AND m.user_id = ?
      ) AS isInvited
     FROM forum_threads t
     WHERE t.id = ?
     LIMIT 1`,
    [userId, threadId]
  );

  const thread = rows[0];
  if (!thread) return null;

  const allowed =
    thread.visibility === "public" ||
    userRole === "admin" ||
    String(thread.authorId) === userId ||
    Boolean(thread.isInvited);

  return allowed ? thread : null;
}

export async function createForumThreadAction(formData: FormData) {
  await ensureForumTables();
  const actor = await getCurrentMember();

  const title = String(formData.get("title") || "").trim();
  const body = String(formData.get("body") || "").trim();
  const rawVisibility = String(formData.get("visibility") || "public").trim();
  const visibility: "public" | "private" =
    rawVisibility === "private" ? "private" : "public";

  const invitedUserIds = Array.from(
    new Set(
      formData
        .getAll("invitedUserIds")
        .map((v) => String(v || "").trim())
        .filter((id) => id && id !== actor.id)
    )
  );

  if (!title || !body) {
    throw new Error("Title and discussion body are required.");
  }

  const threadId = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  await pool.execute(
    `INSERT INTO forum_threads (id, author_id, title, body, visibility, created_at)
     VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
    [threadId, actor.id, title, body, visibility]
  );

  if (visibility === "private") {
    await pool.execute(
      `INSERT IGNORE INTO forum_thread_members (thread_id, user_id, invited_by, created_at)
       VALUES (?, ?, ?, UTC_TIMESTAMP())`,
      [threadId, actor.id, actor.id]
    );

    for (const targetId of invitedUserIds) {
      const [exists] = await pool.query<UserRow[]>(
        `SELECT id, role, full_name AS fullName, username FROM users WHERE id = ? LIMIT 1`,
        [targetId]
      );
      if (exists[0]?.id) {
        await pool.execute(
          `INSERT IGNORE INTO forum_thread_members (thread_id, user_id, invited_by, created_at)
           VALUES (?, ?, ?, UTC_TIMESTAMP())`,
          [threadId, String(exists[0].id), actor.id]
        );
      }
    }
  }

  revalidatePath("/");
  revalidatePath("/forums");

  return {
    id: threadId,
    authorId: actor.id,
    authorName: actor.displayName,
    title,
    body,
    visibility,
    createdAt,
    invitedUserIds:
      visibility === "private" ? [actor.id, ...invitedUserIds] : [],
    replies: [],
  };
}

export async function inviteMemberToThreadAction(
  threadId: string,
  targetUserId: string
) {
  await ensureForumTables();
  const actor = await getCurrentMember();

  const cleanThreadId = String(threadId || "").trim();
  const cleanTargetId = String(targetUserId || "").trim();
  if (!cleanThreadId || !cleanTargetId) {
    throw new Error("Thread and member are required.");
  }

  const thread = await canAccessThread(cleanThreadId, actor.id, actor.role);
  if (!thread) {
    throw new Error("Thread not found or access denied.");
  }
  if (thread.visibility !== "private") {
    throw new Error("Invites only apply to private forums.");
  }

  const canManageInvites =
    actor.role === "admin" || String(thread.authorId) === actor.id;
  if (!canManageInvites) {
    throw new Error("Only the thread creator or an admin can invite members.");
  }

  const [targetRows] = await pool.query<UserRow[]>(
    `SELECT id, role, full_name AS fullName, username FROM users WHERE id = ? LIMIT 1`,
    [cleanTargetId]
  );
  if (!targetRows[0]?.id) {
    throw new Error("Selected user does not exist.");
  }

  await pool.execute(
    `INSERT IGNORE INTO forum_thread_members (thread_id, user_id, invited_by, created_at)
     VALUES (?, ?, ?, UTC_TIMESTAMP())`,
    [cleanThreadId, String(targetRows[0].id), actor.id]
  );

  revalidatePath("/forums");

  return {
    threadId: cleanThreadId,
    userId: String(targetRows[0].id),
    userName:
      targetRows[0].fullName?.trim() ||
      targetRows[0].username?.trim() ||
      "Member",
  };
}

export async function submitForumReplyAction(threadId: string, content: string) {
  await ensureForumTables();
  const actor = await getCurrentMember();

  const cleanThreadId = String(threadId || "").trim();
  const cleanContent = String(content || "").trim();

  if (!cleanThreadId) {
    throw new Error("Thread ID is required.");
  }
  if (!cleanContent) {
    throw new Error("Reply cannot be empty.");
  }

  const thread = await canAccessThread(cleanThreadId, actor.id, actor.role);
  if (!thread) {
    throw new Error("You do not have access to this forum thread.");
  }

  const replyId = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  await pool.execute(
    `INSERT INTO forum_replies (id, thread_id, user_id, content, created_at)
     VALUES (?, ?, ?, ?, UTC_TIMESTAMP())`,
    [replyId, cleanThreadId, actor.id, cleanContent]
  );

  revalidatePath("/forums");

  return {
    id: replyId,
    threadId: cleanThreadId,
    authorId: actor.id,
    authorName: actor.displayName,
    content: cleanContent,
    createdAt,
  };
}

export async function deleteForumAction(forumId: string, actorUserId?: string) {
  await ensureForumTables();
  const actor = await getCurrentMember(actorUserId);

  const cleanForumId = String(forumId || "").trim();
  if (!cleanForumId) {
    throw new Error("Forum ID is required.");
  }

  const [rows] = await pool.query<ForumDeleteRow[]>(
    `SELECT id, author_id AS authorId FROM forum_threads WHERE id = ? LIMIT 1`,
    [cleanForumId]
  );
  const thread = rows[0];
  if (!thread) {
    throw new Error("Forum not found.");
  }

  const isOwner = Boolean(thread.authorId && String(thread.authorId) === actor.id);
  if (actor.role !== "admin" && !isOwner) {
    throw new Error("You can only remove your own forums.");
  }

  await pool.execute(`DELETE FROM forum_thread_members WHERE thread_id = ?`, [
    cleanForumId,
  ]);
  await pool.execute(`DELETE FROM forum_replies WHERE thread_id = ?`, [
    cleanForumId,
  ]);
  await pool.execute(`DELETE FROM forum_threads WHERE id = ?`, [cleanForumId]);

  revalidatePath("/");
  revalidatePath("/forums");
}