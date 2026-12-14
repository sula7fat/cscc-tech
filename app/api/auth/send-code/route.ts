import { NextRequest, NextResponse } from "next/server";
import {
  createVerificationToken,
  generateVerificationCode,
  sendVerificationEmail,
} from "@/lib/mailer";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const code = generateVerificationCode();
    const verificationToken = createVerificationToken(email, code);

    await sendVerificationEmail(email, code);

    return NextResponse.json({
      ok: true,
      verificationToken,
      message: "Verification code sent to your email.",
    });
  } catch (err) {
    console.error("Send verification code error:", err);
    return NextResponse.json(
      { error: "Failed to send verification code." },
      { status: 500 }
    );
  }
}