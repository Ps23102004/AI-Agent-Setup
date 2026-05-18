// Read-only Observer data endpoint.
//
// Serves the PulseObserverSource payload (Hub state + validated event log) for
// the Phase 1 Observer. This is the seam Phase 2 live slices feed into.
//
// Read-only by construction: GET only — no POST/PUT/DELETE handler exists, so
// the route cannot mutate anything. No query parameters are read (no
// query-driven file paths). No secrets are in the payload. Same-origin local
// dashboard use only. See docs/ai-os/pulseos/10-phase-2-collectors.md §3.

import { NextResponse } from "next/server";

import { loadObserverPayloadLive } from "@/lib/server/observer-source";

// Evaluate fresh on every request; never cached.
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  return NextResponse.json(await loadObserverPayloadLive());
}
