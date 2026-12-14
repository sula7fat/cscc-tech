import type { Metadata } from "next";
import React from "react";
import { Providers } from "./providers";
import "./globals.css";
import "./home.css";

export const metadata: Metadata = {
  title: "IdeaHub — CS Community Club",
  description: "Share, discuss, and build ideas with the CS Community Club.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}