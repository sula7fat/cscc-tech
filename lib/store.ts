import crypto from "crypto";
import { pool } from "@/lib/db";
import type { Role } from "@/lib/board-types";

export type { Role, UserAccount, IdeaComment, Idea } from "@/lib/board-types";
export { sortIdeasWithPinnedFirst } from "@/lib/board-types";

export interface StoredUserRecord {
  id: string;
  username: string;
  full_name: string;
  email: string;
  role: Role;
  password_hash: string | null;
  created_at?: string | Date;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(":");
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export async function findStoredUserByEmail(
  email: string
): Promise<StoredUserRecord | null> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;

  const [rows] = await pool.execute<any[]>(
    `SELECT id, username, full_name, email, role, password_hash
     FROM users
     WHERE LOWER(email) = ?
     LIMIT 1`,
    [normalizedEmail]
  );

  const row = Array.isArray(rows)
    ? (rows[0] as StoredUserRecord | undefined)
    : undefined;
  return row ?? null;
}

async function buildUniqueUsername(
  email: string,
  fullName: string
): Promise<string> {
  const base =
    (email.split("@")[0] || fullName)
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "") || "member";

  const [rows] = await pool.execute<any[]>(
    `SELECT username FROM users WHERE LOWER(username) = ? OR LOWER(username) LIKE ?`,
    [base, `${base}_%`]
  );

  const taken = new Set(
    (Array.isArray(rows) ? rows : [])
      .map((r) =>
        typeof r?.username === "string" ? r.username.toLowerCase() : ""
      )
      .filter(Boolean)
  );

  if (!taken.has(base)) return base;

  let suffix = 1;
  while (taken.has(`${base}_${suffix}`)) {
    suffix += 1;
  }
  return `${base}_${suffix}`;
}

export async function createMemberAccount(input: {
  name: string;
  email: string;
  password?: string | null;
}): Promise<
  | {
      ok: true;
      user: {
        id: string;
        username: string;
        name: string;
        email: string;
        role: Role;
        joinedAt: string;
      };
    }
  | { ok: false; error: string; status: number }
> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const trimmedName = input.name.trim() || "Member";

  const existing = await findStoredUserByEmail(normalizedEmail);
  if (existing) {
    return {
      ok: false,
      error: "An account with this email already exists.",
      status: 409,
    };
  }

  const id = crypto.randomUUID();
  const username = await buildUniqueUsername(normalizedEmail, trimmedName);
  const role: Role = "member";
  const passwordHash = input.password ? hashPassword(input.password) : null;
  const joinedAt = new Date().toISOString().slice(0, 10);

  await pool.execute(
    `INSERT INTO users (id, username, full_name, email, role, password_hash)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [id, username, trimmedName, normalizedEmail, role, passwordHash]
  );

  return {
    ok: true,
    user: {
      id,
      username,
      name: trimmedName,
      email: normalizedEmail,
      role,
      joinedAt,
    },
  };
}

export async function findOrCreateGitHubUser(input: {
  githubId?: string | number | null;
  name?: string | null;
  email?: string | null;
  login?: string | null;
}): Promise<StoredUserRecord> {
  const fallbackHandle =
    String(input.login || input.githubId || "github_member")
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_") || "github_member";

  const normalizedEmail =
    input.email && input.email.trim()
      ? input.email.trim().toLowerCase()
      : `${fallbackHandle}@users.noreply.github.com`;

  const displayName =
    input.name && input.name.trim()
      ? input.name.trim()
      : input.login && input.login.trim()
      ? input.login.trim()
      : "GitHub Member";

  const existing = await findStoredUserByEmail(normalizedEmail);
  if (existing) {
    return existing;
  }

  const created = await createMemberAccount({
    name: displayName,
    email: normalizedEmail,
    password: null,
  });

  if (created.ok) {
    return {
      id: created.user.id,
      username: created.user.username,
      full_name: created.user.name,
      email: created.user.email,
      role: created.user.role,
      password_hash: null,
    };
  }

  const retryExisting = await findStoredUserByEmail(normalizedEmail);
  if (retryExisting) {
    return retryExisting;
  }

  throw new Error(created.error || "Could not provision GitHub account.");
}

export async function setIdeaPinned(
  ideaId: string,
  pinned: boolean
): Promise<{ ok: boolean; error?: string }> {
  const trimmedId = decodeURIComponent(String(ideaId || "")).trim();
  if (!trimmedId) {
    return { ok: false, error: "Idea ID is required." };
  }

  const [existingRows] = await pool.execute<any[]>(
    `SELECT id, pinned FROM ideas WHERE id = ? LIMIT 1`,
    [trimmedId]
  );

  const existing = Array.isArray(existingRows) ? existingRows[0] : undefined;
  if (!existing) {
    return { ok: false, error: "Idea not found." };
  }

  const targetValue = pinned ? 1 : 0;
  await pool.execute(
    `UPDATE ideas SET pinned = ? WHERE id = ?`,
    [targetValue, trimmedId]
  );

  return { ok: true };
}