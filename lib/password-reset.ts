import crypto from "node:crypto";
import nodemailer from "nodemailer";
import type { RowDataPacket } from "mysql2/promise";
import { pool } from "@/lib/db";
import { findStoredUserByEmail, hashPassword } from "@/lib/store";

const RESET_TOKEN_TTL_MINUTES = 30;

interface ResetTokenRow extends RowDataPacket {
  id: number;
  user_id: string;
  expires_at: Date | string;
  used_at: Date | string | null;
}

function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function createMailTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  const port = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587;
  const secure =
    process.env.SMTP_SECURE === "true" ||
    (!process.env.SMTP_SECURE && port === 465);

  if (!host || !user || !pass) {
    throw new Error(
      "Missing SMTP configuration. Set SMTP_HOST, SMTP_USER, and SMTP_PASS."
    );
  }

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

async function sendPasswordResetEmail(
  toEmail: string,
  resetUrl: string,
  recipientName?: string
): Promise<void> {
  const transporter = createMailTransporter();
  const from =
    process.env.SMTP_FROM?.trim() ||
    process.env.SMTP_USER?.trim() ||
    "IdeaHub <no-reply@example.com>";

  const greeting = recipientName ? `Hi ${recipientName},` : "Hi,";

  await transporter.sendMail({
    from,
    to: toEmail,
    subject: "Reset your IdeaHub password",
    text: [
      greeting,
      "",
      "We received a request to reset the password for your IdeaHub account.",
      `Open this unique link within ${RESET_TOKEN_TTL_MINUTES} minutes to set a new password:`,
      resetUrl,
      "",
      "If you did not request this, you can safely ignore this email.",
    ].join("\n"),
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 520px; margin: 0 auto;">
        <h2 style="margin-bottom: 12px;">Reset your IdeaHub password</h2>
        <p>${greeting}</p>
        <p>We received a request to reset the password for your IdeaHub account. Click the link below within <strong>${RESET_TOKEN_TTL_MINUTES} minutes</strong> to choose a new password:</p>
        <p style="margin: 20px 0;">
          <a href="${resetUrl}" style="display: inline-block; padding: 10px 18px; text-decoration: none; border-radius: 8px; font-weight: 600;">
            Reset Password
          </a>
        </p>
        <p style="font-size: 13px; word-break: break-all;">Or copy and paste this URL into your browser:<br />${resetUrl}</p>
        <p style="font-size: 13px;">If you did not request a password reset, you can ignore this email.</p>
      </div>
    `,
  });
}

export async function requestPasswordReset(emailInput: string): Promise<void> {
  const normalizedEmail = emailInput.trim().toLowerCase();
  if (!normalizedEmail) return;

  const user = await findStoredUserByEmail(normalizedEmail);
  if (!user) {
    return;
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000);

  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    await conn.execute(
      `UPDATE password_reset_tokens
       SET used_at = UTC_TIMESTAMP()
       WHERE user_id = ? AND used_at IS NULL`,
      [user.id]
    );

    await conn.execute(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES (?, ?, ?)`,
      [user.id, tokenHash, expiresAt]
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  const baseUrl =
    process.env.APP_URL ||
    process.env.NEXTAUTH_URL ||
    "http://localhost:3000";
  const resetUrl = `${baseUrl.replace(/\/+$/, "")}/reset-password?token=${encodeURIComponent(rawToken)}`;

  await sendPasswordResetEmail(user.email, resetUrl, user.full_name);
}

export async function consumeResetTokenAndUpdatePassword(
  rawToken: string,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const trimmedToken = rawToken.trim();
  if (!trimmedToken) {
    return { ok: false, error: "Reset token is missing or invalid." };
  }

  const tokenHash = hashResetToken(trimmedToken);
  const passwordHash = hashPassword(newPassword);

  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [rows] = await conn.execute<ResetTokenRow[]>(
      `SELECT id, user_id, expires_at, used_at
       FROM password_reset_tokens
       WHERE token_hash = ?
       LIMIT 1
       FOR UPDATE`,
      [tokenHash]
    );

    const record = rows[0];
    if (!record || record.used_at !== null) {
      await conn.rollback();
      return {
        ok: false,
        error: "This reset link is invalid or has already been used.",
      };
    }

    const expiryTime = new Date(record.expires_at).getTime();
    if (Number.isNaN(expiryTime) || expiryTime <= Date.now()) {
      await conn.rollback();
      return {
        ok: false,
        error: "This reset link has expired. Please request a new one.",
      };
    }

    await conn.execute(
      `UPDATE users
       SET password_hash = ?
       WHERE id = ?`,
      [passwordHash, record.user_id]
    );

    await conn.execute(
      `UPDATE password_reset_tokens
       SET used_at = UTC_TIMESTAMP()
       WHERE id = ?`,
      [record.id]
    );

    await conn.commit();
    return { ok: true };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}