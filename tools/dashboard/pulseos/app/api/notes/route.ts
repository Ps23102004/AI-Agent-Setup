import { NextResponse } from "next/server";

import { loadConfig } from "@/lib/config";
import { listRecentNotes } from "@/lib/notes";

// Always evaluate fresh — this scans the vault on each request.
export const dynamic = "force-dynamic";

export async function GET() {
  const config = loadConfig();
  const obsidian = config.obsidian ?? {};

  const vaultPath = typeof obsidian.vaultPath === "string" ? obsidian.vaultPath : undefined;
  const limit = typeof obsidian.recentNotesLimit === "number" ? obsidian.recentNotesLimit : 12;

  const result = listRecentNotes(vaultPath, limit);
  return NextResponse.json(result);
}
