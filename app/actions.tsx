"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { auth } from "@/auth";
import { pool } from "@/lib/db";

interface UserRoleRow extends RowDataPacket {
  id: string;
  role: string;
  fullName?: string | null;
  username?: string | null;
}

interface OwnerRow extends RowDataPacket {
  id: string;
  ownerId?: string | null;
  status?: string;
}

interface UpvoteCheckRow extends RowDataPacket {
  userId: string;
}

async function ensureEngagementTables() {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS comments (
      id varchar(64) NOT NULL PRIMARY KEY,
      idea_id varchar(64) NOT NULL,
      user_id varchar(64) NOT NULL,
      content text NOT NULL,
      status enum('pending','approved','rejected') NOT NULL DEFAULT 'approved',
      created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_comments_idea_id (idea_id),
      INDEX idx_comments_user_id (user_id)
    )
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS idea_upvotes (
      idea_id varchar(64) NOT NULL,
      user_id varchar(64) NOT NULL,
      created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (idea_id, user_id)
    )
  `);
}

async function resolveSessionUser(fallbackUserId?: string): Promise<{
  id: string;
  role: "admin" | "member";
}> {
  const session = await auth();
  const sessionUser = session?.user as
    | { id?: string; email?: string | null; role?: string }
    | undefined;

  if (sessionUser?.id && String(sessionUser.id).trim()) {
    const id = String(sessionUser.id).trim();
    const [rows] = await pool.query<UserRoleRow[]>(
      `SELECT id, role FROM users WHERE id = ? LIMIT 1`,
      [id]
    );
    const dbRole = rows[0]?.role || sessionUser.role;
    return {
      id,
      role: dbRole === "admin" ? "admin" : "member",
    };
  }

  if (sessionUser?.email && String(sessionUser.email).trim()) {
    const [rows] = await pool.query<UserRoleRow[]>(
      `SELECT id, role FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1`,
      [String(sessionUser.email).trim()]
    );
    if (rows[0]?.id) {
      return {
        id: String(rows[0].id),
        role: rows[0].role === "admin" ? "admin" : "member",
      };
    }
  }

  if (fallbackUserId && fallbackUserId.trim()) {
    const cleanId = fallbackUserId.trim();
    const [rows] = await pool.query<UserRoleRow[]>(
      `SELECT id, role FROM users WHERE id = ? LIMIT 1`,
      [cleanId]
    );
    if (rows[0]?.id) {
      return {
        id: String(rows[0].id),
        role: rows[0].role === "admin" ? "admin" : "member",
      };
    }
  }

  throw new Error("Sign in required.");
}

async function resolveAdminId(explicitAdminId?: string): Promise<string> {
  const session = await auth();
  const sessionUser = session?.user as
    | { id?: string; email?: string | null; role?: string }
    | undefined;

  const candidateId =
    (sessionUser?.id && String(sessionUser.id).trim()) ||
    (explicitAdminId && explicitAdminId.trim()) ||
    "";

  if (candidateId) {
    const [rows] = await pool.query<UserRoleRow[]>(
      `SELECT id, role FROM users WHERE id = ? LIMIT 1`,
      [candidateId]
    );
    const dbUser = rows[0];
    if (dbUser?.id && dbUser.role === "admin") {
      return String(dbUser.id);
    }
  }

  if (sessionUser?.email && String(sessionUser.email).trim()) {
    const [rows] = await pool.query<UserRoleRow[]>(
      `SELECT id, role FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1`,
      [String(sessionUser.email).trim()]
    );
    const dbUser = rows[0];
    if (dbUser?.id && dbUser.role === "admin") {
      return String(dbUser.id);
    }
  }

  throw new Error("adminId not set or current user is not an admin.");
}

export async function submitIdeaAction(formData: FormData) {
  const fallbackUserId = String(formData.get("userId") || "");
  const actor = await resolveSessionUser(fallbackUserId);

  const title = String(formData.get("title") || "").trim();
  const category = String(formData.get("category") || "Development").trim();
  const description = String(
    formData.get("summary") || formData.get("description") || ""
  ).trim();

  if (!title || !description) {
    throw new Error("Title and description are required.");
  }

  const ideaId = crypto.randomUUID();
  const status = actor.role === "admin" ? "approved" : "pending";

  await pool.execute(
    `INSERT INTO ideas (
      id,
      user_id,
      title,
      description,
      category,
      status,
      is_featured,
      pinned,
      created_at,
      published_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, UTC_TIMESTAMP(), ?, UTC_TIMESTAMP())`,
    [
      ideaId,
      actor.id,
      title,
      description,
      category,
      status,
      status === "approved" ? new Date() : null,
    ]
  );

  revalidatePath("/");
  revalidatePath("/account");
}

export async function submitCommentAction(
  ideaId: string,
  userId: string,
  content: string
) {
  await ensureEngagementTables();
  const actor = await resolveSessionUser(userId);
  const trimmedIdeaId = String(ideaId || "").trim();
  const trimmedContent = String(content || "").trim();

  if (!trimmedIdeaId) {
    throw new Error("Idea ID is required.");
  }
  if (!trimmedContent) {
    throw new Error("Comment text cannot be empty.");
  }

  const [ideaRows] = await pool.query<OwnerRow[]>(
    `SELECT id, status FROM ideas WHERE id = ? LIMIT 1`,
    [trimmedIdeaId]
  );
  if (!ideaRows[0]) {
    throw new Error("Idea not found.");
  }

  const [userRows] = await pool.query<UserRoleRow[]>(
    `SELECT id, full_name AS fullName, username FROM users WHERE id = ? LIMIT 1`,
    [actor.id]
  );
  const authorName =
    userRows[0]?.fullName?.trim() ||
    userRows[0]?.username?.trim() ||
    "Member";

  const commentId = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  await pool.execute(
    `INSERT INTO comments (id, idea_id, user_id, content, status, created_at)
     VALUES (?, ?, ?, ?, 'approved', UTC_TIMESTAMP())`,
    [commentId, trimmedIdeaId, actor.id, trimmedContent]
  );

  revalidatePath("/");
  revalidatePath("/account");

  return {
    id: commentId,
    ideaId: trimmedIdeaId,
    authorId: actor.id,
    authorName,
    content: trimmedContent,
    status: "approved" as const,
    createdAt,
  };
}

export async function approveIdeaAction(ideaId: string, adminId?: string) {
  await resolveAdminId(adminId);
  const trimmedIdeaId = String(ideaId || "").trim();
  if (!trimmedIdeaId) {
    throw new Error("Idea ID is required.");
  }

  await pool.execute(
    `UPDATE ideas
     SET status = 'approved', published_at = COALESCE(published_at, UTC_TIMESTAMP()), updated_at = UTC_TIMESTAMP()
     WHERE id = ?`,
    [trimmedIdeaId]
  );

  revalidatePath("/");
  revalidatePath("/account");
}

export async function deleteIdeaAction(ideaId: string, actorUserId?: string) {
  const actor = await resolveSessionUser(actorUserId);
  const trimmedIdeaId = String(ideaId || "").trim();
  if (!trimmedIdeaId) {
    throw new Error("Idea ID is required.");
  }

  const [rows] = await pool.query<OwnerRow[]>(
    `SELECT id, user_id AS ownerId FROM ideas WHERE id = ? LIMIT 1`,
    [trimmedIdeaId]
  );
  const idea = rows[0];
  if (!idea) {
    throw new Error("Idea not found.");
  }

  const isOwner = Boolean(idea.ownerId && String(idea.ownerId) === actor.id);
  if (actor.role !== "admin" && !isOwner) {
    throw new Error("You can only delete your own ideas.");
  }

  await pool.execute(`DELETE FROM ideas WHERE id = ?`, [trimmedIdeaId]);

  revalidatePath("/");
  revalidatePath("/account");
}

export async function approveCommentAction(commentId: string, adminId?: string) {
  await ensureEngagementTables();
  await resolveAdminId(adminId);
  const trimmedCommentId = String(commentId || "").trim();
  if (!trimmedCommentId) {
    throw new Error("Comment ID is required.");
  }

  await pool.execute(
    `UPDATE comments SET status = 'approved' WHERE id = ?`,
    [trimmedCommentId]
  );

  revalidatePath("/");
}

export async function deleteCommentAction(
  _ideaId: string,
  commentId: string,
  actorUserId?: string
) {
  await ensureEngagementTables();
  const actor = await resolveSessionUser(actorUserId);
  const trimmedCommentId = String(commentId || "").trim();
  if (!trimmedCommentId) {
    throw new Error("Comment ID is required.");
  }

  const [rows] = await pool.query<OwnerRow[]>(
    `SELECT id, user_id AS ownerId FROM comments WHERE id = ? LIMIT 1`,
    [trimmedCommentId]
  );
  const comment = rows[0];
  if (!comment) {
    throw new Error("Comment not found.");
  }

  const isOwner = Boolean(comment.ownerId && String(comment.ownerId) === actor.id);
  if (actor.role !== "admin" && !isOwner) {
    throw new Error("You can only remove your own comments.");
  }

  await pool.execute(`DELETE FROM comments WHERE id = ?`, [trimmedCommentId]);

  revalidatePath("/");
}

export async function deleteForumAction(forumId: string, actorUserId?: string) {
  const actor = await resolveSessionUser(actorUserId);
  const trimmedForumId = String(forumId || "").trim();
  if (!trimmedForumId) {
    throw new Error("Forum ID is required.");
  }

  const [rows] = await pool.query<OwnerRow[]>(
    `SELECT id, author_id AS ownerId FROM forum_threads WHERE id = ? LIMIT 1`,
    [trimmedForumId]
  );
  const forum = rows[0];
  if (!forum) {
    throw new Error("Forum not found.");
  }

  const isOwner = Boolean(forum.ownerId && String(forum.ownerId) === actor.id);
  if (actor.role !== "admin" && !isOwner) {
    throw new Error("You can only remove your own forums.");
  }

  await pool.execute(`DELETE FROM forum_thread_members WHERE thread_id = ?`, [
    trimmedForumId,
  ]);
  await pool.execute(`DELETE FROM forum_replies WHERE thread_id = ?`, [
    trimmedForumId,
  ]);
  await pool.execute(`DELETE FROM forum_threads WHERE id = ?`, [
    trimmedForumId,
  ]);

  revalidatePath("/");
  revalidatePath("/forums");
}

export async function toggleUpvoteAction(ideaId: string, userId?: string) {
  await ensureEngagementTables();
  const actor = await resolveSessionUser(userId);
  const trimmedIdeaId = String(ideaId || "").trim();

  if (!trimmedIdeaId) {
    throw new Error("Idea ID is required.");
  }

  const [ideaRows] = await pool.query<OwnerRow[]>(
    `SELECT id FROM ideas WHERE id = ? LIMIT 1`,
    [trimmedIdeaId]
  );
  if (!ideaRows[0]) {
    throw new Error("Idea not found.");
  }

  const [existing] = await pool.query<UpvoteCheckRow[]>(
    `SELECT user_id AS userId FROM idea_upvotes WHERE idea_id = ? AND user_id = ? LIMIT 1`,
    [trimmedIdeaId, actor.id]
  );

  let upvoted = false;
  if (existing.length > 0) {
    await pool.execute(
      `DELETE FROM idea_upvotes WHERE idea_id = ? AND user_id = ?`,
      [trimmedIdeaId, actor.id]
    );
    upvoted = false;
  } else {
    await pool.execute(
      `INSERT INTO idea_upvotes (idea_id, user_id, created_at) VALUES (?, ?, UTC_TIMESTAMP())`,
      [trimmedIdeaId, actor.id]
    );
    upvoted = true;
  }

  revalidatePath("/");
  revalidatePath("/account");

  return { ideaId: trimmedIdeaId, userId: actor.id, upvoted };
}

export async function toggleBanUserAction(targetUserId: string, adminId?: string) {
  const resolvedAdmin = await resolveAdminId(adminId);
  const trimmedTargetId = String(targetUserId || "").trim();
  if (!trimmedTargetId || trimmedTargetId === resolvedAdmin) {
    throw new Error("Invalid target user.");
  }

  const [rows] = await pool.query<UserRoleRow[]>(
    `SELECT id, role FROM users WHERE id = ? LIMIT 1`,
    [trimmedTargetId]
  );
  if (!rows[0]) {
    throw new Error("User not found.");
  }

  const nextRole = rows[0].role === "visitor" ? "member" : "visitor";
  await pool.execute(`UPDATE users SET role = ? WHERE id = ?`, [
    nextRole,
    trimmedTargetId,
  ]);

  revalidatePath("/");
}

export async function deleteUserAccountAction(
  targetUserId: string,
  adminId?: string
) {
  const resolvedAdmin = await resolveAdminId(adminId);
  const trimmedTargetId = String(targetUserId || "").trim();
  if (!trimmedTargetId || trimmedTargetId === resolvedAdmin) {
    throw new Error("Cannot delete this user account.");
  }

  await pool.execute(`DELETE FROM users WHERE id = ?`, [trimmedTargetId]);

  revalidatePath("/");
}