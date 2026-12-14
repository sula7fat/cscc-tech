import { NextRequest, NextResponse } from "next/server";
import { verifyCodeToken } from "@/lib/mailer";
import { createMemberAccount } from "@/lib/store";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));

    const fullName =
      typeof body.fullName === "string"
        ? body.fullName.trim()
        : typeof body.name === "string"
        ? body.name.trim()
        : "";
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const verificationCode =
      typeof body.verificationCode === "string"
        ? body.verificationCode.trim()
        : "";
    const verificationToken =
      typeof body.verificationToken === "string" ? body.verificationToken : "";

    if (!fullName) {
      return NextResponse.json(
        { ok: false, error: "Full name is required." },
        { status: 400 }
      );
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Valid email is required." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { ok: false, error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const codeCheck = verifyCodeToken(verificationToken, email, verificationCode);
    if (!codeCheck.valid) {
      return NextResponse.json(
        { ok: false, error: codeCheck.error || "Email verification failed." },
        { status: 400 }
      );
    }

    const created = await createMemberAccount({
      name: fullName,
      email,
      password,
    });

    if (!created.ok) {
      return NextResponse.json(
        { ok: false, error: created.error },
        { status: created.status }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        user: created.user,
        message: "Member account created.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Signup route error:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to create account." },
      { status: 500 }
    );
  }
}