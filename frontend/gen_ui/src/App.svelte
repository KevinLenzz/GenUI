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
  import { m } from "$lib/paraglide/messages.js";
  import { getLocale, setLocale } from "$lib/paraglide/runtime.js";
  import BookOpenIcon from "@lucide/svelte/icons/book-open";
  import ModelConfigPopover from "./lib/ModelConfigPopover.svelte";
  import UserManualDialog from "./lib/UserManualDialog.svelte";
  import SchemePicker from "./lib/SchemePicker.svelte";
  import VisionDialog from "./lib/VisionDialog.svelte";

  setKanbanRegistry(registry);
  const board = $derived(kanban.preview ?? kanban.spec);
  const progress = $derived(kanban.progress);

  let agent: PageAgent | undefined;
  let historyValue = $state("");
  let visionDialogOpen = $state(false);
  let manualOpen = $state(false);
  const currentLocale = getLocale();
  const periods = [
    { value: "7d", get label() { return m.period_7d(); } },
    { value: "30d", get label() { return m.period_30d(); } },
    { value: "90d", get label() { return m.period_90d(); } },
  ] as const;

  if (typeof document !== "undefined") {
    document.documentElement.lang = currentLocale === "en" ? "en" : "zh-CN";
    document.title = m.app_title();
  }

  function periodLabel(period: string) {
    return periods.find((item) => item.value === period)?.label ?? m.period_30d();
  }

  async function changeLocale(value: string | undefined) {
    if (!value || value === currentLocale) return;
    await setLocale(value as typeof currentLocale);
  }
  async function startVisionCapture() {
    try {
      await screenCapture.start();
    } catch (error) {
      let message = error instanceof Error ? error.message : m.vision_start_failed();
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        message = m.vision_denied();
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
      language: currentLocale === "en" ? "en-US" : "zh-CN",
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
      externalNotes: true,
      onOpenConfig: () => {
        kanban.configOpen = !kanban.configOpen;
      },
      onToggleVision: async () => {
        await toggleVision();
        agent?.panel.setVisionActive(screenCapture.active);
      },
      instructions: {
        system: (currentLocale === "en"
          ? [
              "Operate page controls only when the user's actual intent is to interact with the current page (time range, history, settings) or with existing infinite-canvas nodes. Infer intent from the message and conversation context instead of matching keywords.",
              "Never use clicks or page actions to modify generated widget content such as chart colors, data, labels, titles, or styles. If that is what the user wants, call done immediately and tell them to submit the request to the widget generator input.",
              "Only use arrange_canvas or drag_element when the user clearly wants canvas nodes arranged or moved and the page actually has a canvas with nodes. Do not invoke canvas tools just because the message mentions dragging or reports that something is not responding. Questions, complaints, or feedback about widget behavior are not page-control tasks: call done and direct the user back to the assistant input.",
              "drag_element uses the canvas screen coordinates x/y shown in node text; offset_x = target x - current x, offset_y = target y - current y. Do not apply zoom scaling. Check coordinates after each drag.",
              "「Open assistant」 only shows/hides the assistant panel and 「Model configuration」 only toggles model settings; neither modifies the dashboard or canvas nodes.",
              "To change time range or history, use the time range and history dropdowns; for <select> use select_dropdown_option, not click_element_by_index.",
              "Every step must call the AgentOutput tool with an action and reflection. Do not simulate tool calls with plain text or tags. Call action.done when finished and explain the result.",
              "If there are no directly operable elements or the task cannot be completed, call done and explain why; do not repeatedly click an unchanged button.",
            ]
          : [
              "只有当用户的真实意图是操作当前页面控件（时间范围、历史版本、设置等）或已有无限画布节点时，才执行页面操作；要结合用户消息和对话上下文判断意图，不要按固定关键词机械匹配。",
              "不要通过点击页面或页面操控来修改生成控件的内容（图表颜色、数据、标题、标签、样式等）；如果用户意图是修改控件内容，立即调用 done 并说明应把需求提交给控件生成输入框。",
              "只有当页面确实存在画布节点且用户明确想整理或移动画布节点时，才使用 arrange_canvas 或 drag_element；不要因为消息提到拖动或反馈某处没反应就调用画布工具。关于控件行为的问题、抱怨或反馈不属于页面操控任务：调用 done 并引导用户回到助手输入框处理。",
              "使用 drag_element 时，节点文本中显示的是画布内屏幕坐标 x/y；拖动时 offset_x 直接等于目标坐标 x 减当前坐标 x，offset_y 直接等于目标坐标 y 减当前坐标 y，不要乘以或除以缩放比例。每次拖动后观察节点坐标变化确认结果。",
              "「打开助手」只用于显示/隐藏助手面板，「模型配置」只用于显示/隐藏模型配置面板；它们不会修改看板或画布节点。",
              "需要调整时间范围或历史版本时，分别使用页面上的时间范围下拉框和历史版本下拉框；遇到 <select> 使用 select_dropdown_option，不要用 click_element_by_index。",
              "每一步都必须调用 AgentOutput 工具返回动作和反思，必须使用工具调用，不要用普通文本或标签模拟工具调用；任务完成时调用 action.done 并说明结果。",
              "如果页面没有可直接操作的元素或无法完成，调用 done 并说明原因，不要重复点击同一个没有变化的按钮。",
            ]
        ).join("\n"),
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

  $effect(() => {
    const notes = conversation.toPanelNotes();
    agent?.panel.setNotes(notes);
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
    agent?.panel.setStatus(m.context_cleared());
  }

  function onPanelConfigEvent() {
    kanban.configOpen = !kanban.configOpen;
  }

  async function onPanelVisionEvent() {
    await toggleVision();
    agent?.panel.setVisionActive(screenCapture.active);
  }

  function connectAgentAfterLoad() {
    connectAgent();
  }

  onMount(() => {
    window.addEventListener("page-agent:panel-config", onPanelConfigEvent);
    window.addEventListener("page-agent:panel-vision", onPanelVisionEvent);
    if (document.readyState === "complete") connectAgentAfterLoad();
    else window.addEventListener("load", connectAgentAfterLoad, { once: true });
  });
  onDestroy(() => {
    window.removeEventListener("load", connectAgentAfterLoad);
    window.removeEventListener("page-agent:panel-config", onPanelConfigEvent);
    window.removeEventListener("page-agent:panel-vision", onPanelVisionEvent);
    screenCapture.stop();
    agent?.dispose();
  });
</script>

<div class="mx-auto flex min-h-svh w-full max-w-6xl flex-col gap-6 px-5 py-8">
  <header class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h1 class="text-xl font-semibold">{m.app_title()}</h1>
      <div class="flex flex-wrap items-center gap-2">
        <div class="flex items-center gap-1.5" data-page-agent-ignore="true">
          <span id="language-label" class="whitespace-pre text-sm font-normal text-foreground">{"switch language: "}</span>
          <Select.Root type="single" value={currentLocale} onValueChange={changeLocale}>
            <Select.Trigger id="language" class="h-9 w-28 bg-card" aria-label="switch language" aria-labelledby="language-label">
              <span class="truncate">{currentLocale === "en" ? "English" : "中文"}</span>
            </Select.Trigger>
            <Select.Content>
              <Select.Item value="zh" label="中文">中文</Select.Item>
              <Select.Item value="en" label="English">English</Select.Item>
            </Select.Content>
          </Select.Root>
        </div>
        <SchemePicker />
        <Button variant="outline" size="lg" class="gap-2 bg-card px-4" data-page-agent-ignore="true" onclick={() => (manualOpen = true)}>
          <BookOpenIcon class="size-4" />
          {m.manual_open()}
        </Button>
        <Button variant="outline" size="lg" class="bg-card px-4" data-page-agent-ignore="true" onclick={connectAgent}>
          {m.open_assistant()}
        </Button>
      </div>
    </div>

    <div class="flex flex-wrap items-end gap-4">
      <div class="flex flex-col gap-1.5">
        <Label for="period" class="font-normal">{m.time_range()}</Label>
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
        <Label for="history" class="font-normal">{m.history_versions()}</Label>
        <Select.Root type="single" bind:value={historyValue} onValueChange={chooseHistory}>
          <Select.Trigger id="history" class="w-56 bg-card" disabled={kanban.streaming}>
            <span class="truncate">{m.restore_history()}</span>
          </Select.Trigger>
          <Select.Content class="max-w-[min(420px,calc(100vw-2rem))]">
            {#if kanban.history.length === 0}
              <Select.Item value="__empty" label={m.history_empty()} disabled>{m.history_empty()}</Select.Item>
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
        {m.clear_context()}
      </Button>
    </div>

    {#if kanban.streaming}
      <div class="text-sm text-primary">
        <div class="flex flex-wrap items-center gap-2">
          <span class="size-4 rounded-full border-2 border-primary/25 border-t-primary motion-safe:animate-spin"></span>
          <span role="status">
            {progress.attempt > 1
              ? m.fixing_format()
              : progress.chars
                ? m.receiving_widgets()
                : progress.thinking
                  ? m.model_thinking()
                  : m.waiting_model()}
          </span>
          {#if progress.chars}
            <span class="tabular-nums">{m.received_chars({ count: progress.chars })}</span>
          {:else if progress.thinking}
            <span class="tabular-nums">{m.thought_chars({ count: progress.thinking })}</span>
          {/if}
          <div class="ml-auto flex items-center gap-2">
            {#if progress.total}
              <span class="tabular-nums">{m.validated_cards({ ready: progress.ready, total: progress.total })}</span>
            {/if}
            <Button variant="outline" size="sm" class="h-7 bg-card px-2.5 text-xs" onclick={() => kanban.cancel()}>
              {m.cancel_generation()}
            </Button>
          </div>
        </div>
        {#if progress.total && progress.ready < progress.total}
          <Progress value={(100 * progress.ready) / progress.total} max={100} aria-label={m.card_validation_progress()} class="mt-2 h-1" />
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

  <UserManualDialog open={manualOpen} onClose={() => (manualOpen = false)} />

  <main class="min-w-0 flex-1 pb-40">
    {#if board}
      <JsonUIProvider initialState={board.state}>
        <Renderer spec={board} {registry} loading={kanban.streaming} />
      </JsonUIProvider>
    {:else}
      <p class="rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center text-sm text-muted-foreground">{m.empty_board_hint()}</p>
    {/if}
  </main>
</div>
