import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

export const metadata = {
  title: "New Member | IdeaHub",
  description: "Create a new CSC Club member account.",
};

export default async function NewUserPage() {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;

  if (!session?.user) {
    redirect("/login");
  }

  if (role !== "admin") {
    redirect("/");
  }

  return (
    <main className="blog-container py-12">
      <div className="blog-card mx-auto max-w-md space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">New Member</h1>
            <p className="blog-muted mt-1 text-sm">
              Use the verified member registration flow to provision new accounts.
            </p>
          </div>
          <Link href="/" className="blog-btn-secondary">
            Back
          </Link>
        </div>

        <p className="blog-muted text-sm">
          Member sign-up with email verification is handled at{" "}
          <Link href="/signup" className="font-semibold underline">
            /signup
          </Link>
          .
        </p>
      </div>
    </main>
  );
}