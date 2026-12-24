<script lang="ts">
  import BookOpenIcon from "@lucide/svelte/icons/book-open";
  import XIcon from "@lucide/svelte/icons/x";
  import { Button } from "$lib/components/ui/button";
  import { Card } from "$lib/components/ui/card";
  import { m } from "$lib/paraglide/messages.js";

  let { open = false, onClose }: { open?: boolean; onClose: () => void } = $props();

  function lines(text: string): string[] {
    return text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  }

  const sections = $derived([
    { title: m.manual_quick_start_title(), items: lines(m.manual_quick_start()) },
    { title: m.manual_stack_title(), items: lines(m.manual_stack()) },
    { title: m.manual_controls_title(), items: lines(m.manual_controls()) },
    { title: m.manual_assistant_title(), items: lines(m.manual_assistant()) },
    { title: m.manual_charts_title(), items: lines(m.manual_charts()) },
    { title: m.manual_tables_title(), items: lines(m.manual_tables()) },
    { title: m.manual_theme_model_title(), items: lines(m.manual_theme_model()) },
    { title: m.manual_safety_title(), items: lines(m.manual_safety()) },
    { title: m.manual_examples_title(), items: lines(m.manual_examples()) },
  ]);

  function onKeyDown(event: KeyboardEvent) {
    if (open && event.key === "Escape") onClose();
  }
</script>

<svelte:window onkeydown={onKeyDown} />

{#if open}
  <div
    class="fixed inset-0 z-[2147483645] flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]"
    role="presentation"
    data-page-agent-ignore="true"
    data-browser-use-ignore="true"
  >
    <button
      type="button"
      class="absolute inset-0 cursor-default"
      aria-label={m.manual_close()}
      onclick={onClose}
    ></button>
    <Card
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-dialog-title"
      class="relative z-10 flex max-h-[min(88vh,900px)] w-full max-w-4xl flex-col gap-0 overflow-hidden rounded-xl p-0 text-sm shadow-[0_18px_48px_color-mix(in_srgb,var(--foreground)_22%,transparent)] ring-1 ring-border [--card-spacing:--spacing(0)]"
    >
      <div class="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div class="min-w-0">
          <h2 id="manual-dialog-title" class="flex items-center gap-2 text-base font-semibold text-card-foreground">
            <BookOpenIcon class="size-4 shrink-0" />
            <span>{m.manual_title()}</span>
          </h2>
          <p class="mt-1 text-xs text-muted-foreground">{m.manual_subtitle()}</p>
        </div>
        <Button variant="outline" size="sm" class="shrink-0 gap-1.5" onclick={onClose}>
          <XIcon class="size-3.5" />
          {m.manual_close()}
        </Button>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <div class="grid gap-3 md:grid-cols-2">
          {#each sections as section (section.title)}
            <section class="rounded-lg border border-border bg-background/60 p-3.5">
              <h3 class="mb-2 text-sm font-semibold text-card-foreground">{section.title}</h3>
              <ul class="space-y-1.5 text-[13px] leading-relaxed text-muted-foreground">
                {#each section.items as item (item)}
                  <li class="flex gap-2">
                    <span class="mt-[0.48rem] size-1 shrink-0 rounded-full bg-primary" aria-hidden="true"></span>
                    <span>{item}</span>
                  </li>
                {/each}
              </ul>
            </section>
          {/each}
        </div>
        <p class="mt-4 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          {m.manual_footer()}
        </p>
      </div>
    </Card>
  </div>
{/if}
