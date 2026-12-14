"use server";

import { revalidatePath } from "next/cache";
import { pool } from "@/lib/db";

export async function submitIdeaAction(formData: FormData) {
  const userId = String(formData.get("userId") || "");
  const title = String(formData.get("title") || "").trim();
  const summary = String(formData.get("summary") || "").trim();
  const category = String(formData.get("category") || "General").trim();

  const [rows] = await pool.execute<any[]>(
    "SELECT id, name, role, banned FROM users WHERE id = ? LIMIT 1",
    [userId]
  );
  const user = rows[0];
  if (!user) throw new Error("Account not found.");
  if (user.banned) throw new Error("Your account has been banned.");
  if (!title || !summary) throw new Error("Title and description are required.");

  const status = user.role === "admin" ? "approved" : "pending";
  const createdAt = new Date().toISOString().split("T")[0];

  await pool.execute(
    `INSERT INTO ideas (id, title, summary, category, author_id, author_name, created_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [`idea-${Date.now()}`, title, summary, category, user.id, user.name, createdAt, status]
  );

  revalidatePath("/");
}

export async function toggleUpvoteAction(ideaId: string, userId: string) {
  const [userRows] = await pool.execute<any[]>(
    "SELECT id, banned FROM users WHERE id = ? LIMIT 1",
    [userId]
  );
  if (!userRows[0] || userRows[0].banned) {
    throw new Error("Member account required to vote.");
  }

  const [existing] = await pool.execute<any[]>(
    "SELECT 1 FROM idea_upvotes WHERE idea_id = ? AND user_id = ? LIMIT 1",
    [ideaId, userId]
  );

  if (existing.length > 0) {
    await pool.execute(
      "DELETE FROM idea_upvotes WHERE idea_id = ? AND user_id = ?",
      [ideaId, userId]
    );
  } else {
    await pool.execute(
      "INSERT INTO idea_upvotes (idea_id, user_id) VALUES (?, ?)",
      [ideaId, userId]
    );
  }

  revalidatePath("/");
}

export async function approveIdeaAction(ideaId: string, adminId: string) {
  const [adminRows] = await pool.execute<any[]>(
    "SELECT role, banned FROM users WHERE id = ? LIMIT 1",
    [adminId]
  );
  if (!adminRows[0] || adminRows[0].banned || adminRows[0].role !== "admin") {
    throw new Error("Admin privileges required.");
  }

  await pool.execute(
    "UPDATE ideas SET status = 'approved' WHERE id = ?",
    [ideaId]
  );
  revalidatePath("/");
}

export async function deleteIdeaAction(ideaId: string, adminId: string) {
  const [adminRows] = await pool.execute<any[]>(
    "SELECT role, banned FROM users WHERE id = ? LIMIT 1",
    [adminId]
  );
  if (!adminRows[0] || adminRows[0].banned || adminRows[0].role !== "admin") {
    throw new Error("Admin privileges required.");
  }

  await pool.execute("DELETE FROM ideas WHERE id = ?", [ideaId]);
  revalidatePath("/");
}

export async function toggleBanUserAction(targetUserId: string, adminId: string) {
  if (targetUserId === adminId) throw new Error("You cannot ban your own account.");

  const [adminRows] = await pool.execute<any[]>(
    "SELECT role, banned FROM users WHERE id = ? LIMIT 1",
    [adminId]
  );
  if (!adminRows[0] || adminRows[0].banned || adminRows[0].role !== "admin") {
    throw new Error("Admin privileges required.");
  }

  await pool.execute(
    "UPDATE users SET banned = NOT banned WHERE id = ?",
    [targetUserId]
  );
  revalidatePath("/");
}

export async function deleteUserAccountAction(targetUserId: string, adminId: string) {
  if (targetUserId === adminId) throw new Error("You cannot delete your own account.");

  const [adminRows] = await pool.execute<any[]>(
    "SELECT role, banned FROM users WHERE id = ? LIMIT 1",
    [adminId]
  );
  if (!adminRows[0] || adminRows[0].banned || adminRows[0].role !== "admin") {
    throw new Error("Admin privileges required.");
  }

  await pool.execute("DELETE FROM users WHERE id = ?", [targetUserId]);
  revalidatePath("/");
}