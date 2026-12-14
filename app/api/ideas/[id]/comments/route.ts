import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { auth } from "@/auth";
import { pool } from "@/lib/db";

interface IdeaExistsRow extends RowDataPacket {
  id: string;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    const sessionUser = session?.user as
      | { id?: string; name?: string | null; email?: string | null; role?: string }
      | undefined;

    if (!sessionUser?.id) {
      return NextResponse.json(
        { ok: false, error: "Sign in required to comment." },
        { status: 401 }
      );
    }

    const { id: rawId } = await context.params;
    const ideaId = decodeURIComponent(rawId).trim();
    if (!ideaId) {
      return NextResponse.json(
        { ok: false, error: "Invalid idea ID." },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const text = typeof body?.body === "string"
      ? body.body.trim()
      : typeof body?.text === "string"
      ? body.text.trim()
      : "";

    if (!text) {
      return NextResponse.json(
        { ok: false, error: "Comment text cannot be empty." },
        { status: 400 }
      );
    }

    const [ideaRows] = await pool.query<IdeaExistsRow[]>(
      `SELECT id FROM ideas WHERE id = ? OR TRIM(id) = ? LIMIT 1`,
      [ideaId, ideaId]
    );

    if (!ideaRows[0]) {
      return NextResponse.json(
        { ok: false, error: "Idea not found." },
        { status: 404 }
      );
    }

    const resolvedIdeaId = String(ideaRows[0].id);
    const commentId = crypto.randomUUID();
    const authorName =
      sessionUser.name?.trim() ||
      sessionUser.email?.split("@")[0] ||
      "Member";

    await pool.execute(
      `INSERT INTO comments (id, idea_id, user_id, author_name, body, created_at)
       VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
      [commentId, resolvedIdeaId, String(sessionUser.id), authorName, text]
    );

    revalidatePath("/");

    return NextResponse.json(
      {
        ok: true,
        comment: {
          id: commentId,
          ideaId: resolvedIdeaId,
          authorId: String(sessionUser.id),
          authorName,
          body: text,
          createdAt: new Date().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Failed to publish comment:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to publish comment." },
      { status: 500 }
    );
  }
}