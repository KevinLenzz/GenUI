<script lang="ts">
  import { JsonUIProvider, Renderer } from "@json-render/svelte";
  import { Button } from "$lib/components/ui/button";
  import { Label } from "$lib/components/ui/label";
  import { Progress } from "$lib/components/ui/progress";
  import * as Select from "$lib/components/ui/select";
  import type { PageAgentConfig } from "page-agent";
  import { PageAgent } from "page-agent";
  import { onDestroy, onMount } from "svelte";
  import { z } from "zod";
  import { arrangeFlowCanvas } from "./lib/flow-layout";
  import { setKanbanRegistry } from "./lib/kanban/context";
  import { registry } from "./lib/kanban/registry";
  import { kanban } from "./lib/llm-store.svelte";
  import { conversation } from "./lib/conversation.svelte";
  import { clearConversationContext, handleAssistantTask, restoreHistoryVersion } from "./lib/session";
  import { createPiLlmClient } from "./lib/pi-llm";
  import { screenCapture } from "./lib/screen-capture.svelte";
  import ModelConfigPopover from "./lib/ModelConfigPopover.svelte";
  import SchemePicker from "./lib/SchemePicker.svelte";
  import VisionDialog from "./lib/VisionDialog.svelte";

  setKanbanRegistry(registry);
  const board = $derived(kanban.preview ?? kanban.spec);
  const progress = $derived(kanban.progress);

  let agent: PageAgent | undefined;
  let historyValue = $state("");
  let visionDialogOpen = $state(false);
  const periods = [
    { value: "7d", label: "近 7 天" },
    { value: "30d", label: "近 30 天" },
    { value: "90d", label: "近 90 天" },
  ] as const;

  function periodLabel(period: string) {
    return periods.find((item) => item.value === period)?.label ?? "近 30 天";
  }
  async function startVisionCapture() {
    try {
      await screenCapture.start();
    } catch (error) {
      let message = error instanceof Error ? error.message : "无法开启视觉捕获";
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        message = "未获得屏幕捕获权限，请重新点击“开启视觉”；若浏览器不再弹出提示，请刷新页面。";
      }
      agent?.panel.setStatus(message);
      console.warn(message, error);
    } finally {
      agent?.panel.setVisionActive(screenCapture.active);
    }
  }

  async function toggleVision() {
    if (screenCapture.active) {
      screenCapture.stop();
      agent?.panel.setVisionActive(false);
      return;
    }
    visionDialogOpen = true;
  }

  async function confirmVisionCapture() {
    visionDialogOpen = false;
    await startVisionCapture();
  }

  function connectAgent() {
    kanban.persist();
    if (agent) return agent.panel.show();
    agent = new PageAgent({
      baseURL: kanban.config.baseURL.trim() || "https://pi.local/v1",
      apiKey: kanban.config.apiKey || undefined,
      model: kanban.config.model.trim() || "unselected",
      client: createPiLlmClient(kanban.config),
      language: "zh-CN",
      maxRetries: 0,
      customTools: {
        arrange_canvas: {
          description:
            "Automatically arrange all nodes in the infinite canvas into a clean non-overlapping layout, using a deterministic DAG/grid layout with proper node widths, heights and gaps. Use this instead of dragging every node when the user asks to tidy or arrange the whole canvas.",
          inputSchema: z.object({}),
          execute: async () => {
            const count = arrangeFlowCanvas();
            return count > 0
              ? `✅ Arranged ${count} infinite canvas(es) with a clean non-overlapping layout.`
              : "No infinite canvas found on the page.";
          },
        },
      },
      onSubmitTask: (task: string) =>
        handleAssistantTask(task, {
          setStatus: (status) => agent?.panel.setStatus(status),
        }),
      onOpenConfig: () => {
        kanban.configOpen = !kanban.configOpen;
      },
      onToggleVision: async () => {
        await toggleVision();
        agent?.panel.setVisionActive(screenCapture.active);
      },
      instructions: {
        system: [
          "仅操作当前看板的时间范围、历史版本和无限画布中的控件。",
          "用户要求整理、排版或调整整个无限画布布局时，优先直接调用 arrange_canvas 工具一次完成无重叠自动布局，不要逐个拖动节点。只有用户明确要求移动某个指定节点或微调局部位置时，才使用 drag_element 拖动单个节点。",
          "使用 drag_element 时，节点文本中显示的是画布内屏幕坐标 x/y；拖动时 offset_x 直接等于目标坐标 x 减当前坐标 x，offset_y 直接等于目标坐标 y 减当前坐标 y，不要乘以或除以缩放比例。每次拖动后观察节点坐标变化确认结果。",
          "「打开助手」只用于显示/隐藏助手面板，「模型配置」只用于显示/隐藏模型配置面板；它们不会修改看板或画布节点，不要点击它们来排版或寻找画布工具。",
          "需要调整时间范围或历史版本时，分别使用页面上的时间范围下拉框和历史版本下拉框；遇到 <select> 使用 select_dropdown_option，不要用 click_element_by_index。",
          "每一步都必须调用 AgentOutput 工具返回动作和反思，必须使用工具调用，不要用普通文本或标签模拟工具调用；任务完成时调用 action.done 并说明结果。",
          "如果页面没有可直接操作的元素或无法完成，调用 done 并说明原因，不要重复点击同一个没有变化的按钮。",
        ].join("\n"),
      },
    } as PageAgentConfig);
    agent.panel.show();
    agent.panel.setNotes(conversation.toPanelNotes());
    agent.panel.setVisionActive(screenCapture.active);
    agent.panel.setConfigOpen(kanban.configOpen);
  }

  $effect(() => {
    const active = screenCapture.active;
    agent?.panel.setVisionActive(active);
  });

  $effect(() => {
    const open = kanban.configOpen;
    agent?.panel.setConfigOpen(open);
  });

  function chooseHistory(id: string | undefined) {
    if (!id) return;
    restoreHistoryVersion(id);
    agent?.panel.setNotes(conversation.toPanelNotes());
    historyValue = "";
  }

  function clearContext() {
    clearConversationContext();
    agent?.panel.setNotes([]);
    agent?.panel.setStatus("已清除对话上下文");
  }

  function onPanelConfigEvent() {
    kanban.configOpen = !kanban.configOpen;
  }

  async function onPanelVisionEvent() {
    await toggleVision();
    agent?.panel.setVisionActive(screenCapture.active);
  }

  onMount(() => {
    window.addEventListener("page-agent:panel-config", onPanelConfigEvent);
    window.addEventListener("page-agent:panel-vision", onPanelVisionEvent);
    connectAgent();
  });
  onDestroy(() => {
    window.removeEventListener("page-agent:panel-config", onPanelConfigEvent);
    window.removeEventListener("page-agent:panel-vision", onPanelVisionEvent);
    screenCapture.stop();
    agent?.dispose();
  });
</script>

<div class="mx-auto flex min-h-svh w-full max-w-6xl flex-col gap-6 px-5 py-8">
  <header class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h1 class="text-xl font-semibold">生成式看板</h1>
      <div class="flex flex-wrap items-center gap-2">
        <SchemePicker />
        <Button variant="outline" size="lg" class="bg-card px-4" data-page-agent-ignore="true" onclick={connectAgent}>
          打开助手
        </Button>
      </div>
    </div>

    <div class="flex flex-wrap items-end gap-4">
      <div class="flex flex-col gap-1.5">
        <Label for="period" class="font-normal">时间范围</Label>
        <Select.Root
          type="single"
          value={kanban.period}
          onValueChange={(value) => {
            if (value) kanban.setPeriod(value);
          }}
        >
          <Select.Trigger id="period" class="w-36 bg-card" disabled={kanban.streaming}>
            <span class="truncate">{periodLabel(kanban.period)}</span>
          </Select.Trigger>
          <Select.Content>
            {#each periods as item (item.value)}
              <Select.Item value={item.value} label={item.label}>{item.label}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      </div>

      <div class="flex flex-col gap-1.5">
        <Label for="history" class="font-normal">历史版本</Label>
        <Select.Root type="single" bind:value={historyValue} onValueChange={chooseHistory}>
          <Select.Trigger id="history" class="w-56 bg-card" disabled={kanban.streaming}>
            <span class="truncate">恢复历史与上下文</span>
          </Select.Trigger>
          <Select.Content class="max-w-[min(420px,calc(100vw-2rem))]">
            {#if kanban.history.length === 0}
              <Select.Item value="__empty" label="还没有历史版本" disabled>还没有历史版本</Select.Item>
            {:else}
              {#each kanban.history as entry (entry.id)}
                <Select.Item value={entry.id} label={`${entry.at} · ${entry.label}`} title={`${entry.at} · ${entry.label}`}>
                  <span class="block max-w-[360px] truncate text-sm">{entry.at} · {entry.label}</span>
                </Select.Item>
              {/each}
            {/if}
          </Select.Content>
        </Select.Root>
      </div>

      <Button variant="outline" size="lg" class="bg-card px-4" disabled={kanban.streaming} onclick={clearContext}>
        清除上下文
      </Button>
    </div>

    {#if kanban.streaming}
      <div class="text-sm text-primary">
        <div class="flex flex-wrap items-center gap-2">
          <span class="size-4 rounded-full border-2 border-primary/25 border-t-primary motion-safe:animate-spin"></span>
          <span role="status">
            {progress.attempt > 1
              ? "正在修正格式（第 2 次）"
              : progress.chars
                ? "正在接收控件"
                : progress.thinking
                  ? "模型思考中…"
                  : "等待模型响应"}
          </span>
          {#if progress.chars}
            <span class="tabular-nums">已接收 {progress.chars} 字符</span>
          {:else if progress.thinking}
            <span class="tabular-nums">已思考 {progress.thinking} 字符</span>
          {/if}
          <div class="ml-auto flex items-center gap-2">
            {#if progress.total}
              <span class="tabular-nums">已校验 {progress.ready} / {progress.total} 张卡片</span>
            {/if}
            <Button variant="outline" size="sm" class="h-7 bg-card px-2.5 text-xs" onclick={() => kanban.cancel()}>
              取消生成
            </Button>
          </div>
        </div>
        {#if progress.total && progress.ready < progress.total}
          <Progress value={(100 * progress.ready) / progress.total} max={100} aria-label="卡片校验进度" class="mt-2 h-1" />
        {/if}
      </div>
    {/if}
    {#if kanban.error}
      <p class="text-sm text-destructive">{kanban.error}</p>
    {/if}
  </header>

  {#if kanban.configOpen}
    <ModelConfigPopover />
  {/if}

  <VisionDialog
    open={visionDialogOpen}
    onCancel={() => (visionDialogOpen = false)}
    onConfirm={confirmVisionCapture}
  />

  <main class="min-w-0 flex-1 pb-40">
    {#if board}
      <JsonUIProvider initialState={board.state}>
        <Renderer spec={board} {registry} loading={kanban.streaming} />
      </JsonUIProvider>
    {:else}
      <p class="rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center text-sm text-muted-foreground">在下方助手里可以直接对话。只有明确要生成或修改控件时，才会改看板。</p>
    {/if}
  </main>
</div>
