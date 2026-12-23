<script lang="ts">
  import type { Spec } from "@json-render/core";
  import { Renderer } from "@json-render/svelte";
  import {
    SHADOW_ITEM_MARKER_PROPERTY_NAME,
    dragHandleZone,
    type DndEvent,
  } from "svelte-dnd-action";
  import { getKanbanRegistry } from "./context";
  import { columnClasses, columnsOf } from "./layout";
  import { kanban } from "../llm-store.svelte";

  type Item = { id: string; [SHADOW_ITEM_MARKER_PROPERTY_NAME]?: boolean };

  let { element }: { element: { props: { columns: 1 | 2 | 3 | 4 | null }; children?: string[] } } = $props();
  const registry = getKanbanRegistry();
  const board = $derived(kanban.preview ?? kanban.spec);

  let dragging = false;
  let items = $state.raw<Item[]>([]);

  const gridClass = $derived(columnClasses[columnsOf(element.props.columns)]);

  $effect(() => {
    const next = element.children ?? [];
    if (!dragging) items = toItems(next.filter(id => board?.elements[id]));
  });

  function toItems(ids: string[] | undefined): Item[] {
    return (ids ?? []).map((id) => ({ id }));
  }

  function isShadow(item: Item) {
    return item[SHADOW_ITEM_MARKER_PROPERTY_NAME] === true;
  }

  function gridKey(): string | null {
    const spec = kanban.spec;
    if (!spec) return null;
    const ids = new Set(element.children ?? []);
    for (const [key, entry] of Object.entries(spec.elements)) {
      if (entry.type !== "DashboardGrid" || !entry.children) continue;
      if (entry.children.length === ids.size && entry.children.every((id) => ids.has(id))) return key;
    }
    return null;
  }

  function childSpec(id: string): Spec | null {
    const spec = board;
    if (!spec?.elements[id]) return null;
    return { root: id, elements: spec.elements, state: spec.state };
  }

  function onConsider(event: CustomEvent<DndEvent<Item>>) {
    dragging = true;
    items = event.detail.items;
  }

  function onFinalize(event: CustomEvent<DndEvent<Item>>) {
    dragging = false;
    const next = event.detail.items.filter((item) => !isShadow(item));
    items = next;
    const key = gridKey();
    if (key) kanban.reorderChildren(key, next.map((item) => item.id));
  }
</script>

<div class="@container w-full">
  <div
    class={gridClass}
    use:dragHandleZone={{
      items,
      flipDurationMs: 0,
      useCursorForDetection: true,
      dragDisabled: kanban.streaming,
      dropTargetStyle: {},
    }}
    onconsider={onConsider}
    onfinalize={onFinalize}
  >
    {#each items as item (item.id)}
      {#if isShadow(item)}
        <div class="min-h-28 rounded-xl border border-dashed border-border"></div>
      {:else if childSpec(item.id)}
        <Renderer spec={childSpec(item.id)} {registry} loading={kanban.streaming} />
      {/if}
    {/each}
  </div>
</div>
