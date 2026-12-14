import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import Credentials from "next-auth/providers/credentials";
import {
  findOrCreateGitHubUser,
  findStoredUserByEmail,
  verifyPassword,
} from "@/lib/store";

const githubClientId = (
  process.env.AUTH_GITHUB_ID ??
  process.env.GITHUB_ID ??
  ""
).trim();

const githubClientSecret = (
  process.env.AUTH_GITHUB_SECRET ??
  process.env.GITHUB_SECRET ??
  ""
).trim();

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers: [
    GitHub({
      clientId: githubClientId,
      clientSecret: githubClientSecret,
    }),
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email =
          typeof credentials?.email === "string"
            ? credentials.email.trim().toLowerCase()
            : "";
        const password =
          typeof credentials?.password === "string" ? credentials.password : "";

        if (!email || !password) return null;

        const user = await findStoredUserByEmail(email);
        if (!user || !user.password_hash) return null;

        const valid = verifyPassword(password, user.password_hash);
        if (!valid) return null;

        return {
          id: String(user.id),
          name: String(user.full_name),
          email: String(user.email),
          role: String(user.role || "member"),
        };
      },
    }),
  ],
  pages: {
    signIn: "/login",
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "github") {
        try {
          const dbUser = await findOrCreateGitHubUser({
            githubId: account.providerAccountId,
            name: user.name ?? (profile?.name as string | undefined),
            email: user.email ?? (profile?.email as string | undefined),
            login: (profile as { login?: string } | undefined)?.login,
          });

          user.id = String(dbUser.id);
          user.name = String(dbUser.full_name);
          user.email = String(dbUser.email);
          (user as { role?: string }).role = String(dbUser.role || "member");
        } catch (err) {
          console.error("[auth][github signIn error]:", err);
          return false;
        }
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = String(user.id);
        token.name = user.name;
        token.email = user.email;
        token.role = String((user as { role?: string }).role || "member");
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id?: string }).id = String(token.id || token.sub || "");
        session.user.name = String(token.name || session.user.name || "");
        session.user.email = String(token.email || session.user.email || "");
        (session.user as { role?: string }).role = String(
          token.role || "member"
        );
      }
      return session;
    },
  },
});