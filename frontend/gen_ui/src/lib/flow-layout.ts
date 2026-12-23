import type { Spec } from "@json-render/core";
import { kanban } from "./llm-store.svelte";
import type { FlowCanvasProps, FlowEdge, FlowNode } from "./kanban/types";

const GAP_X = 72;
const GAP_Y = 48;
const MARGIN = 40;

function nodeWidth(node: FlowNode): number {
  return node.kind === "EChart" || node.kind === "Table" ? 380 : 260;
}

function nodeHeight(node: FlowNode): number {
  if (node.kind === "TextBlock") {
    const lines = Math.max(1, node.text.split("\n").length + Math.floor(node.text.length / 18));
    return Math.max(110, 96 + lines * 24);
  }
  if (node.kind === "KpiCard") return 130;
  if (node.kind === "EChart") {
    if (node.heightPreset === "sm") return 235;
    if (node.heightPreset === "lg") return 395;
    return 331;
  }
  return Math.min(560, 170 + node.rows.length * 38);
}

function layoutGraph(nodes: FlowNode[], edges: FlowEdge[]): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  const ids = new Set(nodes.map((node) => node.id));
  const validEdges = edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target) && edge.source !== edge.target);
  const index = new Map(nodes.map((node, i) => [node.id, i]));

  if (validEdges.length === 0) {
    const columns = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(nodes.length))));
    const rows: FlowNode[][] = [];
    for (let i = 0; i < nodes.length; i += columns) rows.push(nodes.slice(i, i + columns));
    const colWidths = Array.from({ length: columns }, (_, c) =>
      Math.max(0, ...rows.map((row) => (row[c] ? nodeWidth(row[c]) : 0))),
    );
    const colX: number[] = [];
    let x = MARGIN;
    for (let c = 0; c < columns; c++) {
      colX.push(x);
      x += colWidths[c] + GAP_X;
    }
    let y = MARGIN;
    for (const row of rows) {
      const rowHeight = Math.max(...row.map(nodeHeight));
      row.forEach((node, c) => positions.set(node.id, { x: colX[c], y }));
      y += rowHeight + GAP_Y;
    }
    return positions;
  }

  const outgoing = new Map<string, string[]>();
  for (const node of nodes) outgoing.set(node.id, []);
  for (const edge of validEdges) outgoing.get(edge.source)!.push(edge.target);
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const order: string[] = [];
  const dfs = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    visiting.add(id);
    for (const target of outgoing.get(id) ?? []) {
      if (!visiting.has(target)) dfs(target);
    }
    visiting.delete(id);
    order.push(id);
  };
  for (const node of nodes) dfs(node.id);
  order.reverse();
  const rank = new Map(order.map((id, i) => [id, i]));
  const depth = new Map<string, number>(nodes.map((node) => [node.id, 0]));
  for (const id of order) {
    for (const target of outgoing.get(id) ?? []) {
      // Back edges in cycles (such as a retry edge) are ignored for layering.
      if ((rank.get(target) ?? 0) <= (rank.get(id) ?? 0)) continue;
      depth.set(target, Math.max(depth.get(target) ?? 0, (depth.get(id) ?? 0) + 1));
    }
  }

  const columns: FlowNode[][] = [];
  for (const node of nodes) {
    const d = depth.get(node.id) ?? 0;
    (columns[d] ??= []).push(node);
  }
  for (let i = 0; i < columns.length; i++) {
    columns[i] ??= [];
    columns[i].sort((a, b) => {
      const ai = index.get(a.id) ?? 0;
      const bi = index.get(b.id) ?? 0;
      return ai - bi;
    });
  }

  const colHeights = columns.map((col) =>
    col.length === 0 ? 0 : col.reduce((sum, node) => sum + nodeHeight(node), 0) + GAP_Y * (col.length - 1),
  );
  const maxHeight = Math.max(...colHeights, 0);
  let x = MARGIN;
  for (let c = 0; c < columns.length; c++) {
    const col = columns[c];
    if (col.length === 0) continue;
    const width = Math.max(...col.map(nodeWidth));
    const totalHeight = colHeights[c];
    let y = MARGIN + Math.max(0, (maxHeight - totalHeight) / 2);
    // Center each column horizontally in its slot so incoming edges are visually balanced.
    for (const node of col) {
      positions.set(node.id, { x: x + (width - nodeWidth(node)) / 2, y });
      y += nodeHeight(node) + GAP_Y;
    }
    x += width + GAP_X;
  }
  return positions;
}

export function layoutFlowSpec(spec: Spec): { spec: Spec; count: number } {
  let count = 0;
  const elements: Spec["elements"] = { ...spec.elements };
  for (const [key, element] of Object.entries(spec.elements)) {
    if (!element || element.type !== "FlowCanvas") continue;
    const props = element.props as FlowCanvasProps;
    const nodes = Array.isArray(props.nodes) ? props.nodes : [];
    if (!nodes.length) continue;
    const edges = Array.isArray(props.edges) ? props.edges : [];
    const positions = layoutGraph(nodes, edges);
    elements[key] = {
      ...element,
      props: {
        ...props,
        nodes: nodes.map((node) => ({ ...node, ...(positions.get(node.id) ?? { x: node.x, y: node.y }) })),
      },
    };
    count += 1;
  }
  if (!count) return { spec, count: 0 };
  return { spec: { ...spec, elements }, count };
}

export function arrangeFlowCanvas(): number {
  if (!kanban.spec) return 0;
  const result = layoutFlowSpec(kanban.spec);
  if (result.count > 0) kanban.replaceSpec(result.spec);
  return result.count;
}
