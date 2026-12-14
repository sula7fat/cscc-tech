import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { pool } from "@/lib/db";

function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "";
  if (value instanceof Date) {
    return value.toISOString().split("T")[0];
  }
  return String(value).split("T")[0].split(" ")[0];
}

export async function GET(req: NextRequest) {
  try {
    const requestedUserId = (
      req.nextUrl.searchParams.get("userId") || ""
    ).trim();

    const session = await auth();
    const sessionUser = session?.user as
      | { id?: string; email?: string | null; role?: string }
      | undefined;

    let currentSessionUser: {
      id: string;
      email: string;
      role: string;
    } | null = null;

    if (sessionUser?.email) {
      const [sessRows] = await pool.execute<any[]>(
        "SELECT id, email, role FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1",
        [sessionUser.email.trim().toLowerCase()]
      );
      if (Array.isArray(sessRows) && sessRows[0]) {
        currentSessionUser = {
          id: String(sessRows[0].id),
          email: String(sessRows[0].email),
          role: String(sessRows[0].role || "member"),
        };
      }
    }

    const targetId = requestedUserId || currentSessionUser?.id || "";

    if (!targetId) {
      return NextResponse.json({
        ok: true,
        profile: null,
        ideas: [],
        isOwnAccount: false,
        canViewPending: false,
      });
    }

    const [userRows] = await pool.execute<any[]>(
      `SELECT id, username, full_name, email, role, created_at
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [targetId]
    );

    const dbUser = Array.isArray(userRows) ? userRows[0] : undefined;
    if (!dbUser) {
      return NextResponse.json(
        { ok: false, error: "Account not found." },
        { status: 404 }
      );
    }

    const isOwnAccount = Boolean(
      currentSessionUser && currentSessionUser.id === String(dbUser.id)
    );
    const isAdmin = currentSessionUser?.role === "admin";
    const canViewPending = isOwnAccount || isAdmin;

    const statusClause = canViewPending
      ? "i.status IN ('approved', 'pending')"
      : "i.status = 'approved'";

    const [ideaRows] = await pool.execute<any[]>(
      `SELECT
         i.id,
         i.title,
         i.description,
         i.category,
         i.user_id,
         u.full_name AS author_name,
         i.created_at,
         i.status,
         COALESCE(i.pinned, 0) AS pinned,
         COUNT(v.id) AS upvote_count
       FROM ideas i
       INNER JOIN users u ON u.id = i.user_id
       LEFT JOIN votes v ON v.idea_id = i.id
       WHERE i.user_id = ? AND ${statusClause}
       GROUP BY i.id, i.title, i.description, i.category, i.user_id, u.full_name, i.created_at, i.status, i.pinned
       ORDER BY COALESCE(i.pinned, 0) DESC, i.created_at DESC`,
      [String(dbUser.id)]
    );

    const postedIdeas = (Array.isArray(ideaRows) ? ideaRows : []).map((row) => ({
      id: String(row.id),
      title: String(row.title),
      description: String(row.description),
      category: String(row.category),
      authorId: String(row.user_id),
      authorName: String(row.author_name),
      createdAt: formatDate(row.created_at),
      status: String(row.status),
      pinned: Boolean(row.pinned),
      upvoteCount: Number(row.upvote_count || 0),
    }));

    return NextResponse.json({
      ok: true,
      profile: {
        id: String(dbUser.id),
        username: String(dbUser.username),
        name: String(dbUser.full_name),
        email: isOwnAccount || isAdmin ? String(dbUser.email) : undefined,
        role: String(dbUser.role),
        joinedAt: formatDate(dbUser.created_at),
      },
      ideas: postedIdeas,
      isOwnAccount,
      canViewPending,
    });
  } catch (err: any) {
    console.error("Account lookup route error:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to load account profile and posts." },
      { status: 500 }
    );
  }
}