import crypto from "crypto";
import nodemailer from "nodemailer";

const CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes

function getSigningSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "dev-only-insecure-secret-change-me"
  );
}

export function generateVerificationCode(): string {
  return crypto.randomInt(100000, 999999).toString();
}

export function createVerificationToken(email: string, code: string): string {
  const normalizedEmail = email.trim().toLowerCase();
  const expiresAt = Date.now() + CODE_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({ email: normalizedEmail, code, expiresAt })
  ).toString("base64url");

  const signature = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

export function verifyCodeToken(
  token: string,
  email: string,
  code: string
): { valid: boolean; error?: string } {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, error: "Invalid verification token." };
  }

  const [payload, signature] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, error: "Invalid verification signature." };
  }

  let parsed: { email?: string; code?: string; expiresAt?: number };
  try {
    parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return { valid: false, error: "Malformed verification token." };
  }

  if (!parsed.expiresAt || Date.now() > parsed.expiresAt) {
    return { valid: false, error: "Verification code has expired. Request a new one." };
  }

  if (parsed.email !== email.trim().toLowerCase()) {
    return { valid: false, error: "Email does not match the verification code." };
  }

  if (parsed.code !== code.trim()) {
    return { valid: false, error: "Incorrect verification code." };
  }

  return { valid: true };
}

export async function sendVerificationEmail(to: string, code: string): Promise<void> {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || `"IdeaHub" <noreply@localhost>`;

  if (!host || !user || !pass) {
    console.log(`[DEV EMAIL VERIFICATION] Code for ${to}: ${code} (expires in 10m)`);
    return;
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from,
    to,
    subject: "Your IdeaHub Verification Code",
    text: `Your verification code is ${code}. It expires in 10 minutes.`,
    html: `<p>Your verification code is <strong>${code}</strong>. It expires in 10 minutes.</p>`,
  });
}