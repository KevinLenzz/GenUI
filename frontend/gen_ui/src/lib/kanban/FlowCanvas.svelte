<script lang="ts">
  import "@xyflow/svelte/style.css";
  import {
    Background,
    Controls,
    MiniMap,
    SvelteFlow,
    type Edge,
    type Node,
    type NodeTypes,
  } from "@xyflow/svelte";
  import type { BaseComponentProps } from "@json-render/svelte";
  import FlowNode from "./FlowNode.svelte";
  import FlowViewportSync from "./FlowViewportSync.svelte";
  import type { FlowCanvasProps, FlowEdge, FlowNode as FlowNodeData } from "./types";

  let { props }: BaseComponentProps<FlowCanvasProps> = $props();

  const nodeTypes: NodeTypes = { control: FlowNode };
  const heights = {
    sm: "h-[420px]",
    md: "h-[560px]",
    lg: "h-[720px]",
  } as const;

  function toFlowNodes(input: FlowNodeData[] | null | undefined): Node[] {
    return (Array.isArray(input) ? input : []).map((node) => ({
      id: node.id,
      type: "control",
      position: { x: Number(node.x) || 0, y: Number(node.y) || 0 },
      data: { ...node } as Record<string, unknown>,
      style: `width: ${node.kind === "EChart" || node.kind === "Table" ? 380 : 260}px;`,
    }));
  }

  function toFlowEdges(input: FlowEdge[] | null | undefined): Edge[] {
    return (Array.isArray(input) ? input : []).map((edge, index) => ({
      id: edge.id || `edge-${index + 1}`,
      source: edge.source,
      target: edge.target,
      label: edge.label ?? undefined,
      type: "smoothstep",
    }));
  }

  // svelte-ignore state_referenced_locally
  let nodes = $state.raw<Node[]>(toFlowNodes(props.nodes));
  // svelte-ignore state_referenced_locally
  let edges = $state.raw<Edge[]>(toFlowEdges(props.edges));
  // svelte-ignore state_referenced_locally
  let previousNodes = props.nodes;
  // svelte-ignore state_referenced_locally
  let previousEdges = props.edges;
  let fitKey = $state(0);

  $effect(() => {
    if (props.nodes !== previousNodes) {
      previousNodes = props.nodes;
      nodes = toFlowNodes(props.nodes);
      fitKey += 1;
    }
    if (props.edges !== previousEdges) {
      previousEdges = props.edges;
      edges = toFlowEdges(props.edges);
    }
  });

  const heightClass = $derived(heights[props.heightPreset ?? "md"]);
</script>

<div class="genui-flow-shell w-full overflow-hidden rounded-xl border border-border bg-background {heightClass}">
  <SvelteFlow
    bind:nodes
    bind:edges
    {nodeTypes}
    fitView
    fitViewOptions={{ padding: 0.18 }}
    minZoom={0.2}
    maxZoom={2}
    nodesConnectable={false}
    proOptions={{ hideAttribution: true }}
  >
    <Background gap={18} size={1.2} bgColor="var(--background)" patternColor="var(--border)" />
    <FlowViewportSync {fitKey} />
    <Controls showLock={false} />
    <MiniMap pannable zoomable />
  </SvelteFlow>
</div>
