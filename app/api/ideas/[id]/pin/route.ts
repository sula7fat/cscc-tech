import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, updateTag } from "next/cache";
import { auth } from "@/auth";
import { pool } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    const sessionUser = session?.user as
      | { id?: string; email?: string | null; role?: string }
      | undefined;

    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Sign in required to pin ideas." },
        { status: 401 }
      );
    }

    let role = sessionUser.role;
    if (role !== "admin" && sessionUser.email) {
      const [userRows] = await pool.execute<any[]>(
        "SELECT role FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1",
        [sessionUser.email.trim().toLowerCase()]
      );
      if (Array.isArray(userRows) && userRows[0]?.role === "admin") {
        role = "admin";
      }
    }

    if (role !== "admin") {
      return NextResponse.json(
        { ok: false, error: "Admin role required to pin ideas." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const rawId = decodeURIComponent(String(id || "")).trim();
    if (!rawId) {
      return NextResponse.json(
        { ok: false, error: "Missing idea ID in request URL." },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const pinnedValue = body?.pinned ? 1 : 0;

    const [rows] = await pool.execute<any[]>(
      "SELECT id FROM ideas WHERE id = ? OR TRIM(id) = ? LIMIT 1",
      [rawId, rawId]
    );

    const matchedRow = Array.isArray(rows) ? rows[0] : undefined;
    if (!matchedRow?.id) {
      return NextResponse.json(
        {
          ok: false,
          error: `Idea "${rawId}" was not found in the ideas table.`,
        },
        { status: 404 }
      );
    }

    const canonicalId = String(matchedRow.id);
    await pool.execute(
      "UPDATE ideas SET pinned = ? WHERE id = ?",
      [pinnedValue, canonicalId]
    );

    try {
      updateTag("board-data");
    } catch {
      // Ignore if outside cache tag context
    }
    revalidatePath("/");

    return NextResponse.json({
      ok: true,
      id: canonicalId,
      pinned: Boolean(pinnedValue),
    });
  } catch (err: any) {
    console.error("Pin idea route error:", err);
    const message =
      typeof err?.sqlMessage === "string"
        ? err.sqlMessage
        : typeof err?.message === "string"
        ? err.message
        : "Database error while pinning idea.";

    return NextResponse.json(
      { ok: false, error: message },
      { status: 500 }
    );
  }
}