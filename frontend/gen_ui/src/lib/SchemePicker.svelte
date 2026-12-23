<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import CheckIcon from "@lucide/svelte/icons/check";
  import ExternalLinkIcon from "@lucide/svelte/icons/external-link";
  import PaletteIcon from "@lucide/svelte/icons/palette";
  import SearchIcon from "@lucide/svelte/icons/search";
  import XIcon from "@lucide/svelte/icons/x";
  import { Button } from "$lib/components/ui/button";
  import { Card } from "$lib/components/ui/card";
  import { Input } from "$lib/components/ui/input";
  import { theme } from "$lib/theme.svelte";
  import { colorSchemes } from "$lib/tweakcn-themes";
  import { m } from "$lib/paraglide/messages.js";

  function schemeTitle(scheme: (typeof colorSchemes)[number]): string {
    return scheme.source === "default" ? m.default_scheme_title() : scheme.title;
  }

  let open = $state(false);
  let search = $state("");
  let root: HTMLDivElement | undefined = $state();

  const filtered = $derived.by(() => {
    const query = search.trim().toLowerCase();
    if (!query) return colorSchemes;
    return colorSchemes.filter(
      (scheme) =>
        schemeTitle(scheme).toLowerCase().includes(query) ||
        scheme.title.toLowerCase().includes(query) ||
        scheme.id.toLowerCase().includes(query) ||
        (scheme.source === "default" ? `${m.scheme_default().toLowerCase()} notion` : "tweakcn").includes(query),
    );
  });

  function onPointerDown(event: PointerEvent) {
    if (!open) return;
    const target = event.target as Node | null;
    if (target && root?.contains(target)) return;
    open = false;
  }

  function onKeyDown(event: KeyboardEvent) {
    if (open && event.key === "Escape") open = false;
  }

  onMount(() => {
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
  });

  onDestroy(() => {
    document.removeEventListener("pointerdown", onPointerDown, true);
    window.removeEventListener("keydown", onKeyDown);
  });
</script>

<div class="relative" bind:this={root} data-page-agent-ignore="true">
  <Button
    variant="outline"
    size="lg"
    class="gap-2 bg-card px-4"
    aria-haspopup="dialog"
    aria-expanded={open}
    title={m.current_color_scheme({ name: schemeTitle(theme.scheme) })}
    onclick={() => (open = !open)}
  >
    <PaletteIcon class="size-4" />
    <span>{m.color_scheme()}</span>
    <span
      class="size-3 rounded-full border border-border"
      style={`background: ${theme.cssVars["--primary"] ?? "var(--primary)"}`}
      aria-hidden="true"
    ></span>
  </Button>

  {#if open}
    <Card
      data-page-agent-ignore="true"
      role="dialog"
      aria-label={m.color_scheme()}
      class="absolute right-0 top-full z-50 mt-2 w-[min(440px,calc(100vw-2rem))] gap-3 overflow-hidden rounded-xl p-3 text-sm shadow-[0_12px_36px_color-mix(in_srgb,var(--foreground)_16%,transparent)] ring-1 ring-border [--card-spacing:--spacing(3)]"
    >
      <div class="flex items-center justify-between gap-2 px-1">
        <div class="min-w-0">
          <div class="font-medium text-card-foreground">{m.color_scheme()}</div>
          <div class="text-xs text-muted-foreground">{m.color_scheme_subtitle()}</div>
        </div>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={m.close_color_scheme()}
          onclick={() => (open = false)}
        >
          <XIcon class="size-3.5" />
        </Button>
      </div>

      <div class="relative">
        <SearchIcon class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          bind:value={search}
          class="h-8 bg-background ps-8"
          placeholder={m.search_scheme_placeholder()}
          aria-label={m.search_scheme_label()}
        />
      </div>

      <div class="grid max-h-[min(52vh,420px)] grid-cols-1 gap-2 overflow-y-auto pe-1 sm:grid-cols-2">
        {#each filtered as scheme (scheme.id)}
          <button
            type="button"
            class="flex min-w-0 flex-col gap-2 rounded-lg border p-2.5 text-left transition-colors {theme.selectedId === scheme.id
              ? 'border-primary bg-muted/60 ring-2 ring-primary/25'
              : 'border-border bg-background/70 hover:bg-muted/50'}"
            aria-pressed={theme.selectedId === scheme.id}
            onclick={() => theme.select(scheme.id)}
          >
            <span class="flex items-center gap-1.5" aria-hidden="true">
              {#each ["background", "primary", "accent", "chart-1", "chart-2"] as token (token)}
                <span
                  class="size-4 rounded-full border border-border/80"
                  style={`background: ${scheme.vars[token] ?? "var(--muted)"}`}
                ></span>
              {/each}
              {#if theme.selectedId === scheme.id}
                <span class="ml-auto flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <CheckIcon class="size-3" />
                </span>
              {/if}
            </span>
            <span class="flex min-w-0 items-center gap-1.5">
              <span class="truncate text-xs font-medium text-foreground">{schemeTitle(scheme)}</span>
              <span class="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground">
                {scheme.source === "default" ? m.scheme_default() : "tweakcn"}
              </span>
            </span>
          </button>
        {:else}
          <p class="col-span-full px-1 py-6 text-center text-xs text-muted-foreground">{m.scheme_no_match()}</p>
        {/each}
      </div>

      <div class="flex items-center justify-between gap-2 border-t border-border px-1 pt-2 text-xs text-muted-foreground">
        <span>{m.scheme_source_footer()}</span>
        <a
          class="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
          href="https://tweakcn.com/themes"
          target="_blank"
          rel="noreferrer"
        >
          {m.browse_themes()}
          <ExternalLinkIcon class="size-3" />
        </a>
      </div>
    </Card>
  {/if}
</div>
