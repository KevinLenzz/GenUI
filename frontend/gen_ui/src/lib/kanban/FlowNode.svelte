<script lang="ts">
  import { Handle, Position, useInternalNode, useViewport, type NodeProps } from "@xyflow/svelte";
  import { Card } from "$lib/components/ui/card";
  import ChartSandbox from "./ChartSandbox.svelte";
  import KpiView from "./KpiView.svelte";
  import TableView from "./TableView.svelte";
  import type { FlowNode } from "./types";
  import { m } from "$lib/paraglide/messages.js";

  let { data, selected, id }: NodeProps = $props();
  const node = $derived(data as unknown as FlowNode);
  const internalNode = useInternalNode(() => ({ id }));
  const viewport = useViewport();
  const position = $derived(
    internalNode.current?.internals.positionAbsolute ?? { x: Number(node.x) || 0, y: Number(node.y) || 0 },
  );
  const screenPosition = $derived({
    x: position.x * viewport.current.zoom + viewport.current.x,
    y: position.y * viewport.current.zoom + viewport.current.y,
  });
  const label = $derived(
    node.kind === "TextBlock"
      ? m.flow_kind_text()
      : node.kind === "KpiCard"
        ? m.flow_kind_kpi()
        : node.kind === "EChart"
          ? m.flow_kind_chart()
          : m.flow_kind_table(),
  );
</script>

<Card
  class="w-full gap-2 p-3 text-card-foreground shadow-sm ring-1 [--card-spacing:--spacing(3)] {selected
    ? 'ring-2 ring-primary/30'
    : 'ring-border'}"
>
  <Handle type="target" position={Position.Left} />
  <Handle type="source" position={Position.Right} />
  <div class="mb-2 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
    <span aria-hidden="true">⠿</span>
    <span>{label}</span>
    <span class="ml-auto normal-case tracking-normal tabular-nums text-[10px] text-muted-foreground/80">
      x:{Math.round(screenPosition.x)} y:{Math.round(screenPosition.y)}
    </span>
  </div>
  <div class={node.kind === "TextBlock" ? "" : "nodrag nowheel"}>
    {#if node.kind === "TextBlock"}
      <p class="text-sm leading-relaxed whitespace-pre-wrap break-words">{node.text}</p>
    {:else if node.kind === "KpiCard"}
      <KpiView props={{ label: node.label, value: node.value, hint: node.hint ?? null }} />
    {:else if node.kind === "EChart"}
      <ChartSandbox
        mode={node.mode === "advanced" ? "advanced" : "option"}
        title={node.title ?? null}
        option={node.option ?? null}
        html={node.html ?? null}
        css={node.css ?? null}
        js={node.js ?? null}
        data={node.data ?? null}
        heightPreset={node.heightPreset ?? "sm"}
      />
    {:else if node.kind === "Table"}
      <TableView props={{ title: node.title ?? null, columns: node.columns, rows: node.rows }} />
    {/if}
  </div>
</Card>
