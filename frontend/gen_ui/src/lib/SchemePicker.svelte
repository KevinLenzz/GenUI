<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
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
  let menuStyle = $state("");
  let menuGridMaxHeight = $state<number | undefined>(undefined);
  const MENU_GAP = 8;
  const VIEWPORT_PADDING = 16;

  function updatePosition() {
    if (!root) return;
    const trigger = root.querySelector<HTMLElement>("[data-color-scheme-trigger]");
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.min(440, Math.max(200, viewportWidth - VIEWPORT_PADDING * 2));
    const maxLeft = Math.max(VIEWPORT_PADDING, viewportWidth - width - VIEWPORT_PADDING);
    const left = Math.min(Math.max(VIEWPORT_PADDING, rect.right - width), maxLeft);
    const topBelow = rect.bottom + MENU_GAP;
    const spaceBelow = viewportHeight - topBelow - VIEWPORT_PADDING;
    const spaceAbove = rect.top - MENU_GAP - VIEWPORT_PADDING;
    const openAbove = spaceBelow < 240 && spaceAbove > spaceBelow;
    const available = Math.max(120, openAbove ? spaceAbove : spaceBelow);
    menuGridMaxHeight = Math.max(
      100,
      Math.min(Math.round(viewportHeight * 0.52), 420, Math.round(available - 170)),
    );
    if (openAbove) {
      menuStyle = `position: fixed; left: ${Math.round(left)}px; bottom: ${Math.round(
        viewportHeight - rect.top + MENU_GAP,
      )}px; width: ${Math.round(width)}px; max-height: ${Math.round(available)}px;`;
    } else {
      menuStyle = `position: fixed; left: ${Math.round(left)}px; top: ${Math.round(
        topBelow,
      )}px; width: ${Math.round(width)}px; max-height: ${Math.round(available)}px;`;
    }
  }

  async function toggleMenu() {
    if (open) {
      open = false;
      return;
    }
    updatePosition();
    open = true;
    await tick();
    updatePosition();
  }

  $effect(() => {
    if (!open) return;
    updatePosition();
    const onViewportChange = () => updatePosition();
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, { passive: true });
    window.visualViewport?.addEventListener("resize", onViewportChange);
    window.visualViewport?.addEventListener("scroll", onViewportChange);
    return () => {
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange);
      window.visualViewport?.removeEventListener("resize", onViewportChange);
      window.visualViewport?.removeEventListener("scroll", onViewportChange);
    };
  });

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
    data-color-scheme-trigger="true"
    aria-haspopup="dialog"
    aria-expanded={open}
    title={m.current_color_scheme({ name: schemeTitle(theme.scheme) })}
    onclick={toggleMenu}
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
      style={menuStyle}
      class="fixed z-[2147483644] gap-3 overflow-x-hidden overflow-y-auto rounded-xl p-3 text-sm shadow-[0_12px_36px_color-mix(in_srgb,var(--foreground)_16%,transparent)] ring-1 ring-border [--card-spacing:--spacing(3)]"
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

      <div
        class="grid max-h-[min(52vh,420px)] grid-cols-1 gap-2 overflow-y-auto pe-1 sm:grid-cols-2"
        style:max-height={menuGridMaxHeight ? `${menuGridMaxHeight}px` : undefined}
      >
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
