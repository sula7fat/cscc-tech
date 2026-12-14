"use server";

import bcrypt from "bcryptjs";
import { pool } from "@/lib/db";

function buildBaseUsername(name: string, email: string): string {
  const fromName = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (fromName.length >= 3) return fromName.slice(0, 48);

  const prefix = email.split("@")[0] || "member";
  return (
    prefix
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 48) || "member"
  );
}

export async function registerUserAction(input: {
  name: string;
  email: string;
  password: string;
}) {
  const fullName = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (!fullName || !email || password.length < 8) {
    return {
      ok: false as const,
      error: "Please provide your name, a valid email, and an 8+ character password.",
    };
  }

  const [existing] = await pool.execute<any[]>(
    "SELECT id FROM users WHERE email = ? LIMIT 1",
    [email]
  );

  if (existing.length > 0) {
    return {
      ok: false as const,
      error: "An account with that email already exists.",
    };
  }

  const baseUsername = buildBaseUsername(fullName, email);
  let username = baseUsername;

  for (let attempt = 0; attempt < 5; attempt++) {
    const [usernameRows] = await pool.execute<any[]>(
      "SELECT id FROM users WHERE username = ? LIMIT 1",
      [username]
    );
    if (usernameRows.length === 0) break;
    username = `${baseUsername}_${Math.floor(1000 + Math.random() * 9000)}`;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const id = `member-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  await pool.execute(
    `INSERT INTO users (id, username, email, password_hash, full_name, role)
     VALUES (?, ?, ?, ?, ?, 'member')`,
    [id, username, email, passwordHash, fullName]
  );

  return { ok: true as const };
}