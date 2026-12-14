import { NextRequest, NextResponse } from "next/server";
import { verifyCodeToken } from "@/lib/mailer";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const token =
      typeof body.verificationToken === "string" ? body.verificationToken : "";

    if (!email || !code || !token) {
      return NextResponse.json(
        { error: "Email, verification code, and token are required." },
        { status: 400 }
      );
    }

    const result = verifyCodeToken(token, email, code);
    if (!result.valid) {
      return NextResponse.json(
        { error: result.error || "Invalid verification code." },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, verified: true });
  } catch {
    return NextResponse.json(
      { error: "Unable to verify code." },
      { status: 500 }
    );
  }
}