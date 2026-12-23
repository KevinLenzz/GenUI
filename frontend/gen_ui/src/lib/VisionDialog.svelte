<script lang="ts">
  import { Button } from "$lib/components/ui/button";
  import { Card } from "$lib/components/ui/card";
  import { m } from "$lib/paraglide/messages.js";

  let {
    open = false,
    onCancel,
    onConfirm,
  }: {
    open?: boolean;
    onCancel: () => void;
    onConfirm: () => void;
  } = $props();

  function onKeyDown(event: KeyboardEvent) {
    if (open && event.key === "Escape") onCancel();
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
    <Card
      role="dialog"
      aria-modal="true"
      aria-labelledby="vision-dialog-title"
      aria-describedby="vision-dialog-desc"
      class="w-full max-w-md gap-3 rounded-xl p-4 text-sm shadow-[0_18px_48px_color-mix(in_srgb,var(--foreground)_22%,transparent)] ring-1 ring-border [--card-spacing:--spacing(4)]"
    >
      <h2 id="vision-dialog-title" class="text-base font-semibold text-card-foreground">{m.vision_dialog_title()}</h2>
      <p id="vision-dialog-desc" class="leading-relaxed text-muted-foreground">
        {m.vision_dialog_body()}
      </p>
      <div class="flex justify-end gap-2">
        <Button variant="outline" class="bg-background" onclick={onCancel}>{m.cancel()}</Button>
        <Button onclick={onConfirm}>{m.vision_continue()}</Button>
      </div>
    </Card>
  </div>
{/if}
