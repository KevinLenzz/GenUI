<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import XIcon from "@lucide/svelte/icons/x";
  import { Button } from "$lib/components/ui/button";
  import { Card } from "$lib/components/ui/card";
  import { Input } from "$lib/components/ui/input";
  import { Label } from "$lib/components/ui/label";
  import * as Select from "$lib/components/ui/select";
  import { kanban } from "./llm-store.svelte";
  import { testPiConnection } from "./pi-llm";
  import { listModels, listProviders, listThinkingLevels } from "./pi-models";

  let testing = $state(false);
  let testResult = $state<{ ok: boolean; text: string } | null>(null);
  let testAbort: AbortController | undefined;
  let anchorStyle = $state("right:16px;bottom:90px;width:min(420px, calc(100vw - 24px));");

  function reposition() {
    const button = document.querySelector('#page-agent-runtime_agent-panel [data-panel-button="config"]');
    const rect = button?.getBoundingClientRect();
    if (!rect) {
      anchorStyle = "right:16px;bottom:90px;width:min(420px, calc(100vw - 24px));";
      return;
    }
    const width = Math.min(420, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
    const bottom = Math.max(12, window.innerHeight - rect.top + 10);
    anchorStyle = `left:${Math.round(left)}px;bottom:${Math.round(bottom)}px;width:${Math.round(width)}px;`;
  }

  function setProvider(value: string | undefined) {
    if (!value) return;
    kanban.config.provider = value;
    const models = listModels(value);
    if (models.length > 0 && !models.includes(kanban.config.model)) kanban.config.model = models[0];
    const levels = listThinkingLevels(kanban.config);
    if (!levels.includes(kanban.config.thinkingLevel)) kanban.config.thinkingLevel = levels[0] ?? "off";
    kanban.persist();
  }

  function setModel(value: string | undefined) {
    if (!value) return;
    kanban.config.model = value;
    const levels = listThinkingLevels(kanban.config);
    if (!levels.includes(kanban.config.thinkingLevel)) kanban.config.thinkingLevel = levels[0] ?? "off";
    kanban.persist();
  }

  async function testConnection() {
    kanban.persist();
    testAbort?.abort();
    const controller = new AbortController();
    testAbort = controller;
    testing = true;
    testResult = null;
    try {
      await testPiConnection(kanban.config, controller.signal);
      if (testAbort === controller) testResult = { ok: true, text: "连接成功" };
    } catch (error) {
      if (controller.signal.aborted) return;
      const text = error instanceof Error ? error.message : "连接失败";
      testResult = { ok: false, text };
    } finally {
      if (testAbort === controller) testing = false;
    }
  }

  function onPointerDown(event: PointerEvent) {
    const target = event.target as Element | null;
    if (!target) return;
    if (target.closest("[data-model-config-popover]")) return;
    if (target.closest('[data-panel-button="config"]')) return;
    // Bits UI Select renders its popup in a portal outside the popover element.
    if (target.closest('[data-slot="select-content"]')) return;
    kanban.configOpen = false;
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") kanban.configOpen = false;
  }

  onMount(() => {
    reposition();
    requestAnimationFrame(reposition);
    window.addEventListener("resize", reposition);
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
  });

  onDestroy(() => {
    testAbort?.abort();
    window.removeEventListener("resize", reposition);
    document.removeEventListener("pointerdown", onPointerDown, true);
    window.removeEventListener("keydown", onKeyDown);
  });
</script>

<Card
  data-model-config-popover
  data-page-agent-ignore="true"
  data-browser-use-ignore="true"
  role="dialog"
  aria-label="模型配置"
  class="fixed z-[2147483643] max-h-[min(70vh,620px)] gap-2 overflow-auto rounded-xl p-3 text-sm shadow-[0_12px_36px_color-mix(in_srgb,var(--foreground)_16%,transparent)] ring-1 ring-border [--card-spacing:--spacing(3)]"
  style={anchorStyle}
>
  <div class="flex items-center justify-between gap-2 px-1">
    <span class="font-medium text-card-foreground">模型配置</span>
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label="关闭模型配置"
      onclick={() => (kanban.configOpen = false)}
    >
      <XIcon class="size-3.5" />
    </Button>
  </div>

  <div class="grid gap-2.5">
    <div class="grid grid-cols-2 gap-2">
      <div class="flex min-w-0 flex-col gap-1.5">
        <Label for="provider" class="font-normal">供应商</Label>
        <Select.Root type="single" value={kanban.config.provider} onValueChange={setProvider}>
          <Select.Trigger id="provider" class="w-full min-w-0 bg-background">
            <span class="truncate">
              {kanban.config.provider === "custom" ? "自定义兼容接口" : kanban.config.provider}
            </span>
          </Select.Trigger>
          <Select.Content>
            {#each listProviders() as provider (provider)}
              <Select.Item value={provider} label={provider === "custom" ? "自定义兼容接口" : provider}>
                {provider === "custom" ? "自定义兼容接口" : provider}
              </Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      </div>
      <div class="flex min-w-0 flex-col gap-1.5">
        <Label for="thinkingLevel" class="font-normal">思考强度</Label>
        <Select.Root
          type="single"
          value={kanban.config.thinkingLevel}
          onValueChange={(value) => {
            if (!value) return;
            kanban.config.thinkingLevel = value as typeof kanban.config.thinkingLevel;
            kanban.persist();
          }}
        >
          <Select.Trigger id="thinkingLevel" class="w-full min-w-0 bg-background">
            <span class="truncate">{kanban.config.thinkingLevel}</span>
          </Select.Trigger>
          <Select.Content>
            {#each listThinkingLevels(kanban.config) as level (level)}
              <Select.Item value={level} label={level}>{level}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      </div>
    </div>

    {#if kanban.config.provider === "custom"}
      <div class="flex flex-col gap-1.5">
        <Label for="baseURL" class="font-normal">接口地址</Label>
        <Input
          id="baseURL"
          name="baseURL"
          class="bg-background"
          bind:value={kanban.config.baseURL}
          onchange={() => kanban.persist()}
        />
      </div>
      <div class="flex flex-col gap-1.5">
        <Label for="model" class="font-normal">模型</Label>
        <Input
          id="model"
          name="model"
          class="bg-background"
          bind:value={kanban.config.model}
          onchange={() => kanban.persist()}
        />
      </div>
    {:else}
      <div class="flex flex-col gap-1.5">
        <Label for="model" class="font-normal">模型</Label>
        <Select.Root type="single" value={kanban.config.model} onValueChange={setModel}>
          <Select.Trigger id="model" class="w-full min-w-0 bg-background">
            <span class="truncate">{kanban.config.model}</span>
          </Select.Trigger>
          <Select.Content class="max-h-80">
            {#each listModels(kanban.config.provider) as model (model)}
              <Select.Item value={model} label={model}>{model}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      </div>
    {/if}

    <div class="flex flex-col gap-1.5">
      <Label for="proxyURL" class="font-normal">FastAPI 代理地址（可选）</Label>
      <Input
        id="proxyURL"
        name="proxyURL"
        type="url"
        placeholder="http://127.0.0.1:8000/proxy"
        class="bg-background"
        bind:value={kanban.config.proxyURL}
        onchange={() => kanban.persist()}
      />
    </div>

    <div class="flex flex-col gap-1.5">
      <Label for="apiKey" class="font-normal">API Key</Label>
      <Input
        id="apiKey"
        name="apiKey"
        type="password"
        class="bg-background"
        bind:value={kanban.config.apiKey}
        onchange={() => kanban.persist()}
      />
    </div>

    <div class="flex items-center justify-between gap-2">
      <Button variant="outline" size="sm" class="bg-background" disabled={testing || kanban.streaming} onclick={testConnection}>
        {testing ? "测试中" : "连接测试"}
      </Button>
      {#if testResult}
        <span class="min-w-0 text-right text-xs {testResult.ok ? 'text-[#448361]' : 'text-destructive'}">
          {testResult.text}
        </span>
      {/if}
    </div>

    <p class="text-[11px] leading-relaxed text-muted-foreground">
      仅显示支持 API Key 的供应商，密钥只保存在本机。思考强度仅用于生成控件；普通对话、意图分类和页面控制固定关闭推理。留空代理时浏览器直连（可能被 CORS 拦截），填写后经 FastAPI 原样转发。
    </p>
  </div>
</Card>
