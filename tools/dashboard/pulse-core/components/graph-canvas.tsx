"use client";

import { useMemo, useState } from "react";

import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";

import { useEventStream } from "@/hooks/use-event-stream";
import { useGraph } from "@/hooks/use-graph";
import type { GraphNode } from "@/lib/types";

import { DetailPanel } from "./detail-panel";
import { EventLog } from "./event-log";
import { Header } from "./header";
import { ObservatoryPanel } from "./observatory-panel";
import { SystemNode } from "./system-node";

// Defined at module scope so React Flow does not warn about a new object each render.
const nodeTypes = { system: SystemNode };

export function GraphCanvas() {
  const { graph, error } = useGraph(5000);
  const { events, hotNodes, connected } = useEventStream();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const rfNodes: Node[] = useMemo(() => {
    if (!graph) return [];
    return graph.nodes.map((n) => ({
      id: n.id,
      type: "system",
      position: n.position,
      draggable: false,
      data: { ...n, hot: hotNodes.has(n.id) } as unknown as Record<string, unknown>,
    }));
  }, [graph, hotNodes]);

  const rfEdges: Edge[] = useMemo(() => {
    if (!graph) return [];
    return graph.edges.map((e) => {
      // An edge animates ONLY when its source node emitted a real event recently.
      const hot = hotNodes.has(e.source);
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        animated: hot,
        style: {
          stroke: hot ? "#5b8cff" : e.kind === "telemetry" ? "#2f3650" : "#222636",
          strokeWidth: hot ? 2.4 : 1.3,
          opacity: hot ? 1 : e.kind === "telemetry" ? 0.75 : 0.42,
        },
      };
    });
  }, [graph, hotNodes]);

  const selected: GraphNode | null = useMemo(
    () => graph?.nodes.find((n) => n.id === selectedId) ?? null,
    [graph, selectedId],
  );

  return (
    <div className="relative h-screen w-screen">
      <Header connected={connected} nodeCount={graph?.nodes.length ?? 0} error={error} />
      <ObservatoryPanel graph={graph} eventCount={events.length} />
      <EventLog events={events} connected={connected} />
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        colorMode="dark"
        fitView
        fitViewOptions={{ padding: 0.22 }}
        minZoom={0.4}
        maxZoom={1.6}
        nodesConnectable={false}
        edgesFocusable={false}
        onNodeClick={(_, node) => setSelectedId(node.id)}
        onPaneClick={() => setSelectedId(null)}
      >
        <Background variant={BackgroundVariant.Dots} gap={28} size={1} color="#1b1f2e" />
        <Controls showInteractive={false} />
        <MiniMap pannable zoomable nodeColor="#5b8cff" maskColor="rgba(7,8,16,0.85)" />
      </ReactFlow>
      <DetailPanel node={selected} events={events} onClose={() => setSelectedId(null)} />
    </div>
  );
}
