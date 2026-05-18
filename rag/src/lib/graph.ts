import type { NoteMeta } from "./types.js";

/**
 * The note link graph built from [[wikilinks]] (GraphRAG). Wikilink targets
 * are matched to note titles, the way Obsidian resolves them.
 */
export class NoteGraph {
  private readonly byTitle = new Map<string, NoteMeta>();
  private readonly outLinks = new Map<string, Set<string>>();
  private readonly inLinks = new Map<string, Set<string>>();

  constructor(notes: NoteMeta[]) {
    for (const note of notes) this.byTitle.set(note.title.toLowerCase(), note);
    for (const note of notes) {
      const outs = new Set<string>();
      for (const link of note.links) {
        const target = this.byTitle.get(link.toLowerCase());
        if (target && target.relPath !== note.relPath) {
          outs.add(target.relPath);
          if (!this.inLinks.has(target.relPath)) this.inLinks.set(target.relPath, new Set());
          this.inLinks.get(target.relPath)?.add(note.relPath);
        }
      }
      this.outLinks.set(note.relPath, outs);
    }
  }

  /** Notes one hop away (linked from or to the given notes). */
  neighbors(relPaths: string[]): string[] {
    const seeds = new Set(relPaths);
    const out = new Set<string>();
    for (const rp of relPaths) {
      for (const t of this.outLinks.get(rp) ?? []) out.add(t);
      for (const s of this.inLinks.get(rp) ?? []) out.add(s);
    }
    for (const seed of seeds) out.delete(seed);
    return [...out];
  }

  /** Outgoing and incoming links of one note. */
  links(relPath: string): { outgoing: string[]; incoming: string[] } {
    return {
      outgoing: [...(this.outLinks.get(relPath) ?? [])],
      incoming: [...(this.inLinks.get(relPath) ?? [])],
    };
  }
}
