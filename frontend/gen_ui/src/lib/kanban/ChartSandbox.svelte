<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { heightClasses, heightOf } from "./layout";
  import {
    sanitizeEChartsData,
    sanitizeEChartsOption,
    validateAdvancedChartCss,
    validateAdvancedChartHtml,
    validateAdvancedChartJs,
  } from "./echarts-option";
  import { readSharedPath, sharedData } from "../shared-data.svelte";
  import { theme } from "../theme.svelte";
  import { sandboxEmbeddedHtml } from "./sandbox-source";
  import { m } from "$lib/paraglide/messages.js";

  type Props = {
    mode: "option" | "advanced";
    title?: string | null;
    option?: Record<string, unknown> | null;
    html?: string | null;
    css?: string | null;
    js?: string | null;
    data?: Record<string, unknown> | null;
    heightPreset?: "sm" | "md" | "lg" | null;
  };

  let {
    mode,
    title = null,
    option = null,
    html: htmlCode = null,
    css: cssCode = null,
    js: jsCode = null,
    data = null,
    heightPreset = null,
  }: Props = $props();

  const RENDER_TIMEOUT_MS = 6000;
  let frame: HTMLIFrameElement | undefined = $state();
  let status = $state<"loading" | "ready" | "error">("loading");
  let errorMessage = $state("");
  let frameKey = $state(0);
  let sandboxReady = false;
  let activeDocId = "";
  let currentId = "";
  let blockedKey = "";
  let lastPayloadKey = "";
  let lastSentKey = "";
  let timer: ReturnType<typeof setTimeout> | undefined;
  const channel = (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`).trim();

  type PayloadResult =
    | {
        ok: true;
        key: string;
        payload: {
          mode: "option" | "advanced";
          title: string | null;
          option?: Record<string, unknown>;
          html?: string;
          css?: string;
          js?: string;
          data?: Record<string, unknown>;
          shared: Record<string, unknown>;
          theme: { id: string; vars: Record<string, string> };
        };
      }
    | { ok: false; key: string; error: string };

  function resolveSharedRefs(value: unknown, depth = 0): unknown {
    if (depth > 24) return value;
    if (Array.isArray(value)) return value.map((item) => resolveSharedRefs(item, depth + 1));
    if (value && typeof value === "object") {
      const record = value as Record<string, unknown>;
      const keys = Object.keys(record);
      if (keys.length === 1 && keys[0] === "$shared" && typeof record.$shared === "string") {
        return readSharedPath(sharedData.data, record.$shared) ?? null;
      }
      const result: Record<string, unknown> = {};
      for (const [key, item] of Object.entries(record)) {
        if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
        result[key] = resolveSharedRefs(item, depth + 1);
      }
      return result;
    }
    return value;
  }

  const payload = $derived.by((): PayloadResult => {
    const themePayload = theme.sandboxTheme;
    const palette = theme.chartPalette;
    const themeMessage = { id: themePayload.id, vars: { ...themePayload.vars } };
    const key = JSON.stringify([mode, title, option, htmlCode, cssCode, jsCode, data, themePayload.id]);
    const shared = sharedData.data;
    if (mode === "option") {
      const resolved = resolveSharedRefs(option ?? {});
      const clean = sanitizeEChartsOption(resolved, palette, themePayload.vars);
      if (!clean.ok) return { ok: false, key, error: clean.error };
      return {
        ok: true,
        key: JSON.stringify(["option", title, clean.option, themePayload.id]),
        payload: { mode: "option", title, option: clean.option, shared, theme: themeMessage },
      };
    }
    const htmlError = validateAdvancedChartHtml(htmlCode ?? "");
    if (htmlError) return { ok: false, key, error: htmlError };
    const cssError = validateAdvancedChartCss(cssCode);
    if (cssError) return { ok: false, key, error: cssError };
    const jsError = validateAdvancedChartJs(jsCode);
    if (jsError) return { ok: false, key, error: jsError };
    const cleanData = sanitizeEChartsData(data ?? {});
    if (!cleanData.ok) return { ok: false, key, error: cleanData.error };
    return {
      ok: true,
      key: JSON.stringify(["advanced", title, htmlCode, cssCode, jsCode, cleanData.option, themePayload.id]),
      payload: {
        mode: "advanced",
        title,
        html: htmlCode ?? "",
        css: cssCode ?? "",
        js: jsCode ?? "",
        data: cleanData.option,
        shared,
        theme: themeMessage,
      },
    };
  });

  const heightClass = $derived(heightClasses[heightOf(heightPreset)]);

  function clearTimer() {
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  function sendRender(result: Extract<PayloadResult, { ok: true }>) {
    if (!sandboxReady || !frame?.contentWindow) return;
    clearTimer();
    status = "loading";
    errorMessage = "";
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    currentId = id;
    lastSentKey = result.key;
    frame.contentWindow.postMessage({ type: "render", channel, id, ...result.payload }, "*");
    timer = setTimeout(() => {
      if (currentId !== id || status !== "loading") return;
      errorMessage = m.chart_timeout();
      status = "error";
      blockedKey = result.key;
      sandboxReady = false;
      frameKey += 1;
    }, RENDER_TIMEOUT_MS);
  }

  function handleSandboxReady(docId = "") {
    if (docId) {
      // A moved/reloaded iframe creates a fresh sandbox document; re-render into it.
      if (docId === activeDocId) return;
      activeDocId = docId;
      sandboxReady = true;
      clearTimer();
    } else {
      if (sandboxReady) return;
      sandboxReady = true;
      clearTimer();
    }
    if (!payload.ok) {
      status = "error";
      errorMessage = payload.error;
      return;
    }
    if (blockedKey && blockedKey === payload.key) return;
    sendRender(payload);
  }

  function onMessage(event: MessageEvent) {
    if (!frame || event.source !== frame.contentWindow) return;
    const message = event.data;
    if (!message || typeof message !== "object") return;
    if (message.type === "sandbox-ready") {
      handleSandboxReady(typeof message.docId === "string" ? message.docId : "");
      return;
    }
    if (message.channel !== channel || message.id !== currentId) return;
    if (message.type === "shared-set") {
      const error = sharedData.setValue(message.key, message.value);
      if (error) {
        console.warn("[chart-sandbox] shared-set rejected:", error);
        frame.contentWindow?.postMessage({ type: "shared-update", channel, shared: sharedData.data }, "*");
      }
      return;
    }
    if (message.type === "shared-patch") {
      const error = sharedData.patch(message.patch);
      if (error) {
        console.warn("[chart-sandbox] shared-patch rejected:", error);
        frame.contentWindow?.postMessage({ type: "shared-update", channel, shared: sharedData.data }, "*");
      }
      return;
    }
    if (message.type === "rendered") {
      clearTimer();
      status = "ready";
      errorMessage = "";
      return;
    }
    if (message.type === "render-error") {
      clearTimer();
      status = "error";
      errorMessage = typeof message.message === "string" ? message.message : m.advanced_chart_render_failed();
    }
  }

  function onFrameLoad() {
    frame?.contentWindow?.postMessage({ type: "ping" }, "*");
  }

  $effect(() => {
    const current = payload;
    if (current.key !== lastPayloadKey) {
      lastPayloadKey = current.key;
      blockedKey = "";
    }
    if (!current.ok) {
      status = "error";
      errorMessage = current.error;
      return;
    }
    if (sandboxReady && current.key !== lastSentKey) sendRender(current);
  });

  $effect(() => {
    const shared = sharedData.data;
    if (mode === "advanced" && sandboxReady && frame?.contentWindow) {
      frame.contentWindow.postMessage({ type: "shared-update", channel, shared }, "*");
    }
  });

  onMount(() => {
    window.addEventListener("message", onMessage);
  });

  onDestroy(() => {
    clearTimer();
    window.removeEventListener("message", onMessage);
  });
</script>

{#if mode === "advanced" && title}
  <h3 class="mb-2 px-1 text-sm font-medium text-card-foreground">{title}</h3>
{/if}
<div class="genui-chart-shell relative w-full {heightClass}">
  {#key frameKey}
    <iframe
      bind:this={frame}
      src={sandboxEmbeddedHtml ? undefined : "/sandbox.html"}
      srcdoc={sandboxEmbeddedHtml ?? undefined}
      sandbox="allow-scripts"
      referrerpolicy="no-referrer"
      title={m.chart_sandbox_title()}
      data-page-agent-ignore="true"
      class="block h-full w-full border-0 {status === 'error' ? 'invisible' : ''}"
      onload={onFrameLoad}
    ></iframe>
  {/key}
  {#if status === "loading"}
    <div class="absolute inset-0 flex items-center justify-center rounded-lg bg-muted/30 text-xs text-muted-foreground">
      {m.chart_rendering()}
    </div>
  {:else if status === "error"}
    <div class="absolute inset-0 flex items-center justify-center rounded-lg border border-destructive/20 bg-card/95 p-3 text-center text-xs text-destructive">
      {errorMessage || m.chart_render_failed()}
    </div>
  {/if}
</div>
