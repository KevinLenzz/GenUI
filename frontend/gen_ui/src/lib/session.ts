import type { Spec } from "@json-render/core";
import { classifyIntent, isUndoLastGeneration, replyInChat, runPageIntent } from "./assistant";
import { conversation } from "./conversation.svelte";
import { kanban, type HistoryEntry } from "./llm-store.svelte";

export type AssistantHooks = {
  setStatus?: (text: string) => void;
};

export type AssistantTaskResult = string | void | { action: "execute"; task: string };

function stripAgentCommand(text: string): string {
  return text
    .trim()
    .replace(/^(?:\/(?:控制|操作|agent)\s+|(?:控制页面|操作页面|页面控制)[\s:：,，]*)/i, "")
    .trim();
}

function restoreContextFromEntry(entry: HistoryEntry) {
  if (entry.context) {
    conversation.restore(entry.context);
    return;
  }
  const at = new Date().toLocaleString();
  conversation.restore({
    messages: [
      {
        id: crypto.randomUUID(),
        at,
        role: "user",
        text: entry.label,
        kind: "generate",
      },
      {
        id: crypto.randomUUID(),
        at,
        role: "assistant",
        text: "已恢复该历史版本。",
        kind: "generate",
      },
    ],
    generations: [],
  });
}

export function restoreHistoryVersion(id: string): boolean {
  const entry = kanban.restore(id);
  if (!entry) return false;
  restoreContextFromEntry(entry);
  return true;
}

export function clearConversationContext() {
  conversation.clear();
}

export function resolveBaseSpec(task: string, spec: Spec | null): Spec | null {
  if (!spec) return null;
  const text = task.trim();
  const fresh = /^(重新生成|再生成|生成|创建|做一[个张份]|做个|画一[个张]|画张|给我生成)/.test(text);
  if (fresh) return null;
  const hasCanvas = Object.values(spec.elements).some((element) => element?.type === "FlowCanvas");
  const edit =
    /^(追加|再加|添加|新增|修改|调整|改成|换成|把|将|删除|去掉|替换|给|在此基础|在.*基础|基于)/.test(text) ||
    /(?:往|向|在).*?(?:画布|节点).*?(?:加|放|生成|添加|新增|删|去掉|改|换|调整)/.test(text) ||
    (hasCanvas &&
      /(?:画布|节点)/.test(text) &&
      /(?:加|放|生成|添加|新增|删除|去掉|改|换|调整)/.test(text));
  return edit ? spec : null;
}

export async function handleAssistantTask(
  task: string,
  hooks: AssistantHooks = {},
): Promise<AssistantTaskResult> {
  const text = task.trim();
  if (!text) return;
  kanban.error = null;

  if (isUndoLastGeneration(text)) {
    hooks.setStatus?.("正在撤销…");
    const record = conversation.lastGeneration();
    if (!record) {
      const reply = "没有可撤销的控件生成记录。";
      conversation.addExchange(text, reply, "generate");
      return reply;
    }
    const reply = "已删除上一轮生成的控件，并恢复到生成前的看板。";
    kanban.replaceSpec(record.specBefore);
    conversation.popGeneration();
    conversation.addExchange(text, reply, "generate");
    kanban.addHistory(`撤销：${record.prompt}`, record.specBefore, conversation.snapshot());
    return reply;
  }

  const contextText = conversation.toPrompt();
  const intent = await classifyIntent(kanban.config, text, undefined, contextText);

  if (intent === "operate") {
    const result = runPageIntent(text);
    if (!result.handled) {
      const controlTask = stripAgentCommand(text);
      if (!controlTask) {
        const reply = "请告诉我要怎么控制页面。";
        conversation.addExchange(text, reply, "operate");
        return reply;
      }
      conversation.addExchange(text, "已交给页面控制器执行。", "operate");
      return { action: "execute", task: controlTask };
    }
    hooks.setStatus?.("正在操作…");
    if (result.restoredHistory) restoreContextFromEntry(result.restoredHistory);
    conversation.addExchange(text, result.reply, "operate");
    return result.reply;
  }

  if (intent !== "generate") {
    hooks.setStatus?.("正在回复…");
    try {
      const reply = await replyInChat(kanban.config, text, contextText);
      conversation.addExchange(text, reply, "chat");
      return reply;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      const reply = error instanceof Error ? error.message : "回复失败";
      conversation.addExchange(text, reply, "chat");
      return reply;
    }
  }

  hooks.setStatus?.("正在生成…");
  const baseSpec = resolveBaseSpec(text, kanban.spec);
  const before = kanban.spec ? structuredClone(kanban.spec) : null;
  const result = await kanban.generate(text, { baseSpec, context: contextText });
  if (!result.ok || !result.spec) {
    const reply = result.error ?? "生成失败";
    conversation.addExchange(text, reply, "generate");
    return reply;
  }
  conversation.recordGeneration(text, before, result.spec, "已根据这条需求生成控件");
  kanban.addHistory(text, result.spec, conversation.snapshot());
  return undefined;
}
