<script lang="ts">
  import type { BaseComponentProps } from "@json-render/svelte";
  import { Card } from "$lib/components/ui/card";
  import { m } from "$lib/paraglide/messages.js";

  type CardProps = {
    title: string | null;
    colSpan: 1 | 2 | 3 | "full" | null;
    rowSpan: 1 | 2 | null;
  };

  let { props, children }: BaseComponentProps<CardProps> = $props();

</script>

<div class="group relative flex h-full w-full min-w-0 flex-col overflow-hidden">
  <Card
    class="h-full gap-3.5 rounded-2xl border border-border px-5 shadow-[0_3px_12px_color-mix(in_srgb,var(--foreground)_4%,transparent)] ring-0 [--card-spacing:--spacing(5)]"
  >
    {#if props.title}
      <h2 class="pl-[4.5rem] pr-7 text-base font-semibold text-card-foreground">{props.title}</h2>
    {/if}
    <div class="genui-card-content min-w-0">
      {@render children?.()}
    </div>
  </Card>
  <button
    type="button"
    data-card-close-handle="true"
    data-page-agent-ignore="true"
    class="pointer-events-none absolute left-1.5 top-1.5 z-20 flex h-7 w-7 items-center justify-center rounded-md border border-border/70 bg-card/90 text-muted-foreground/70 opacity-0 shadow-sm backdrop-blur-sm transition-opacity hover:border-destructive/40 hover:text-destructive focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 group-hover:pointer-events-auto group-hover:opacity-100"
    aria-label={props.title ? m.close_card_label({ title: props.title }) : m.close_card()}
    title={m.close_card()}
  >
    <svg viewBox="0 0 16 16" class="size-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  </button>
  <button
    type="button"
    data-card-hide-handle="true"
    data-page-agent-ignore="true"
    class="pointer-events-none absolute left-10 top-1.5 z-20 flex h-7 w-7 items-center justify-center rounded-md border border-border/70 bg-card/90 text-muted-foreground/70 opacity-0 shadow-sm backdrop-blur-sm transition-opacity hover:text-foreground focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 group-hover:pointer-events-auto group-hover:opacity-100"
    aria-label={props.title ? m.hide_card_label({ title: props.title }) : m.hide_card()}
    title={m.hide_card()}
  >
    <svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M1.7 8S3.9 4.2 8 4.2 14.3 8 14.3 8 12.1 11.8 8 11.8 1.7 8 1.7 8Z" />
      <circle cx="8" cy="8" r="1.9" />
    </svg>
  </button>
  <button
    type="button"
    data-card-resize-handle="true"
    class="pointer-events-none absolute bottom-1.5 right-1.5 z-20 flex h-6 w-6 cursor-nwse-resize touch-none items-center justify-center rounded-md border border-border/70 bg-card/90 text-muted-foreground/65 opacity-0 shadow-sm backdrop-blur-sm transition-opacity hover:text-foreground focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 active:cursor-nwse-resize group-hover:pointer-events-auto group-hover:opacity-100"
    aria-label={props.title ? m.resize_card_label({ title: props.title }) : m.resize_card()}
    title={m.resize_card()}
  >
    <svg viewBox="0 0 12 12" class="size-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
      <path d="M11 5 5 11M11 9l-2 2" />
    </svg>
  </button>
  <div
    role="button"
    tabindex="0"
    data-card-drag-handle="true"
    class="absolute right-1.5 top-1.5 z-10 flex h-7 w-7 cursor-grab touch-none items-center justify-center rounded-md border border-border/70 bg-card/90 text-muted-foreground/70 opacity-0 shadow-sm backdrop-blur-sm transition-opacity hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 active:cursor-grabbing group-hover:pointer-events-auto group-hover:opacity-100 pointer-events-none"
    aria-label={props.title ? m.drag_reorder_label({ title: props.title }) : m.drag_reorder()}
    title={m.drag_reorder()}
  >
    <span aria-hidden="true" class="text-base leading-none">⠿</span>
  </div>
</div>
