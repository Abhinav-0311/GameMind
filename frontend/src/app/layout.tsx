import type { Metadata } from "next";
import "./globals.css";
import DashboardLayout from "@/components/DashboardLayout";
import PublicShowcase from "@/components/PublicShowcase";

const showcaseOnly = process.env.VERCEL === "1" && !process.env.NEXT_PUBLIC_API_URL?.trim();

export const metadata: Metadata = {
  title: showcaseOnly ? "GameMind | CyberRakshak demo" : "GameMind Workspace",
  description: "Review cited quests and NPC dialogue, approve a handoff, and take a quest into Unity.",
  icons: {
    icon: "/brand/gamemind-icon.svg",
    apple: "/brand/gamemind-touch.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col bg-[var(--background)] text-[var(--foreground)]">
        {showcaseOnly ? <PublicShowcase /> : <DashboardLayout>{children}</DashboardLayout>}
      </body>
    </html>
  );
}
