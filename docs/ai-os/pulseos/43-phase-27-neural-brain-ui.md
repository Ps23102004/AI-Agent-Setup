# PulseOS — Phase 27: Neural-Brain UI Foundation

**Status:** built · **real foundation + design** (read-only prototype, no fake
state) · gated by `codex-review-phases-24-27.md`.

Phase 20 gave PulseOS the 8 tentacles as a flat list. Phase 27 builds the
**foundation** for a neural-brain view — a graph the operator can read as a
brain/network — and the **design + visual roadmap** for the final aesthetic.
Per Codex this is *planning/prototype only*: the foundation ships now; the
polished visuals are a separate, separately-approved phase.

## What shipped

| Piece | What it is |
|-------|-----------|
| `lib/pulse/neural-brain.ts` | The pure graph model — `deriveBrainGraph` builds a deterministic core + 8 tentacles + 2 gates layout with flowing edges. |
| `NeuralBrain` component | A read-only SVG visualization — nodes, capability rings, flowing edges, live halos. Commandless. |
| This doc | The information architecture + the visual roadmap for the final aesthetic phase. |

## The honesty rule — no fake live state

- Every node carries a `capability` badge ring — **real** (emerald) or
  **simulated** (amber, dashed). Rendered verbatim; never guessed.
- Every edge `flowing` is **derived from a real activity count**. An edge
  pulses only when the append-only records that back it exist. A simulated
  node's edges never flow. A live node's halo is derived, not decorative.
- The layout is pure and deterministic — the same `BrainActivity` always
  yields the same graph. No randomness; no time-based motion in the *data*
  (the SVG dash animation is cosmetic and runs only on already-flowing edges).
- Phase 27 corrected a stale Phase 20 tag: the **memory** tentacle is now
  `real` — Phase 22 shipped semantic retrieval. Marking a shipped capability
  `simulated` is dishonest in the other direction.

## Information architecture

The neural-brain graph is the read-across surface for the whole stack. Each
domain Codex named maps to a node/edge:

| Domain | In the graph |
|--------|--------------|
| **Council rails** | The 8 tentacles ring the core; each carries its `councilRail` as its cluster. |
| **Feedback quality** | The `critic → planner` **feedback edge** — flows when Phase 24 `LocalModelFeedback` records exist. |
| **Live provider posture** | The `core → coder/critic` **model-call pulses** — flow on local model invocations or Phase 25 web calls. |
| **Phone posture** | The `approval-gate → notifier` edge — flows on phone-send records. |
| **Approvals** | The **Approval Gate** node + its edges — live on Phase 18 grant activity. |
| **Controlled actions** | The **Action Gate** node + `action-gate → validator` — live on Phase 19 control results. |
| **Memory** | The `core → memory` **retrieval pulse** — flows on the Phase 22 index size. |
| **Octogent** | Rendered as the tentacle/terminal overlay in the existing `NeuralRails` + `OctogentPanel`; the brain graph links to it via the `visualizer` tentacle. |

### Node + edge vocabulary

- **Nodes:** `core` (the brain centre) · `tentacle` ×8 · `gate` ×2.
- **Edges:** `handoff` (sky) · `model-call` (emerald pulse) · `memory` (violet
  pulse) · `feedback` (amber loop) · `gate` (pink).
- **State:** capability ring (real/simulated) · `live` halo · `flowing` dash.

## Visual roadmap — the final aesthetic phase (deferred)

Phase 27 ships the **foundation**. A future, separately-approved phase polishes
it. The roadmap, so the foundation is built toward it:

1. **Organic layout** — replace the fixed radial layout with a force-directed
   / dendritic layout so the graph reads as neural tissue, not a wheel.
2. **Synapse edges** — curved bezier "axons" with travelling-pulse particles
   instead of dashed lines; pulse density scaled to activity volume.
3. **Cluster membranes** — soft translucent hulls around each council-rail
   cluster (the "lobes" of the brain).
4. **Depth + glow** — layered glow/bloom on live nodes; a parallax core.
5. **Octogent overlay** — real Octogent terminals as sub-nodes budding off the
   `visualizer` tentacle when the API is reachable.
6. **Time scrubbing** — a read-only timeline to replay how the graph lit up
   across a council run (still observe-only — no scrubbing *into* a live run).
7. **Accessibility** — a non-animated, high-contrast mode; the graph stays
   legible without motion.

Every roadmap item stays **read-only**: the final aesthetic adds no action
control, no run button, no dispatch — the commandless-observatory rule holds.

## Stop lines (carried from the Codex review)

No action controls in the UI · no model/run/send buttons · no Octogent
write/WebSocket attach · no browser execution · no public sharing/deploy · no
live data mutation from the UI.

## Tests

`lib/pulse/neural-brain.test.ts` (12) + the updated `neural-ui.test.ts`. They
cover: the deterministic 11-node / 15-edge layout; every node inside the
viewbox; the honesty rule (zero activity ⇒ only inherent nodes/edges flow;
researcher simulated + never flows; each pulse goes idle when its backing count
hits zero); payload compatibility; and — by source assertion — that the
`NeuralBrain` component is **commandless** (no `onClick`, `<button>`, `<input>`,
`fetch`, `dispatch`, or client state). **500 tests pass; `npm run build` clean.**

## Real / mock / blocked

- **Real:** the brain-graph foundation, the read-only SVG visualization, the
  honest capability badges + derived pulses, this design doc + visual roadmap.
- **Mock:** none — the graph derives entirely from real payload counts.
- **Blocked / deferred:** the final neural aesthetic (the 7-item roadmap above)
  is a separate, separately-approved phase. No action controls — ever — on this
  surface.
