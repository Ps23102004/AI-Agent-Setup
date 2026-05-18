import { NextResponse } from "next/server";

import { bootstrapCollectors } from "@/lib/server/collector";
import { buildGraph } from "@/lib/server/graph";

// Always evaluate fresh — this reflects live adapter status.
export const dynamic = "force-dynamic";

export function GET() {
  bootstrapCollectors();
  return NextResponse.json(buildGraph());
}
