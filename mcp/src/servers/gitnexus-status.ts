import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { envOr, repoRoot } from "../lib/paths.js";
import { getJson, probe } from "../lib/probe.js";
import { NO_ARGS, type ServerDef } from "../lib/types.js";

const SERVE = envOr("GITNEXUS_SERVE_URL", "http://localhost:4747");

export const server: ServerDef = {
  name: "gitnexus-status",
  version: "0.1.0",
  tools: [
    {
      name: "gitnexus-status.index",
      kind: "read-only",
      description:
        "GitNexus graph-server health and on-disk repo index freshness (symbol/relation counts, indexed commit).",
      inputSchema: NO_ARGS,
      handler: async () => {
        const health = await probe(`${SERVE}/api/health`);
        const info = health.ok ? await getJson<{ version?: string }>(`${SERVE}/api/info`) : null;
        const metaPath = join(repoRoot(), ".gitnexus", "meta.json");
        let index: unknown = { present: false };
        if (existsSync(metaPath)) {
          try {
            const meta = JSON.parse(readFileSync(metaPath, "utf8")) as Record<string, unknown>;
            index = {
              present: true,
              indexedAt: meta.indexedAt,
              lastCommit: meta.lastCommit,
              stats: meta.stats,
            };
          } catch {
            index = { present: false, error: "meta.json unreadable" };
          }
        }
        return {
          serve: {
            state: health.ok ? "healthy" : health.error === "timeout" ? "hung" : "down",
            url: SERVE,
            version: info?.version,
          },
          index,
        };
      },
    },
    {
      name: "gitnexus-status.repos",
      kind: "read-only",
      description: "Repositories indexed by the GitNexus graph server.",
      inputSchema: NO_ARGS,
      handler: async () => {
        const repos = await getJson<unknown>(`${SERVE}/api/repos`);
        return { reachable: repos !== null, repos: repos ?? [] };
      },
    },
  ],
};
