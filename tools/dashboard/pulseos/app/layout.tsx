import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PulseOS — AI Orchestration Dashboard",
  description: "Live status for the AI Operating System: agents, tasks, workflow, and system health.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>{children}</body>
    </html>
  );
}
