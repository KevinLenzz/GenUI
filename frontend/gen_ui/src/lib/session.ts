import type { Spec } from "@json-render/core";
import { classifyIntent, isUndoLastGeneration, looksLikeWidgetEdit, replyInChat, runPageIntent } from "./assistant";
import { conversation } from "./conversation.svelte";
import { kanban, type HistoryEntry } from "./llm-store.svelte";
import { m } from "$lib/paraglide/messages.js";

export type AssistantHooks = {
  setStatus?: (text: string) => void;
};

export type AssistantTaskResult = string | void | { action: "execute"; task: string };

function stripAgentCommand(text: string): string {
  return text
    .trim()
    .replace(
      /^(?:\/(?:控制|操作|agent)\s+|(?:控制页面|操作页面|页面控制)[\s:：,，]*|(?:control|operate|agent)\s+|(?:control page|operate page|page control)[\s:：,，-]*)/i,
      "",
    )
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
        text: m.restored_history_reply(),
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
  const fresh =
    /^(?:重新生成|再生成|重新创建|重新做|重做|重画|重建|重置看板|清空看板|清空重来|生成|创建|做一[个张份]|做个|画一[个张]|画张|给我生成)|^(?:regenerate|generate|create|make|build|draw|give me|reset|start over|from scratch|recreate|redo)\b/i.test(
      text,
    ) && !/^(?:make|build)\s+(?:the|these|those|all|my)\b/i.test(text);
  if (fresh) return null;
  // Any non-fresh generate request with an existing board is treated as an edit/follow-up of the
  // current Spec. This preserves unrelated cards (e.g. a line chart) when fixing or refining one
  // widget, instead of silently regenerating the whole dashboard from scratch.
  return spec;
}

export async function handleAssistantTask(
  task: string,
  hooks: AssistantHooks = {},
): Promise<AssistantTaskResult> {
  const text = task.trim();
  if (!text) return;
  kanban.error = null;

  if (isUndoLastGeneration(text)) {
    hooks.setStatus?.(m.status_undoing());
    const record = conversation.lastGeneration();
    if (!record) {
      const reply = m.undo_none();
      conversation.addExchange(text, reply, "generate");
      return reply;
    }
    const reply = m.undo_done();
    kanban.replaceSpec(record.specBefore);
    conversation.popGeneration();
    conversation.addExchange(text, reply, "generate");
    kanban.addHistory(m.undo_history_label({ prompt: record.prompt }), record.specBefore, conversation.snapshot());
    return reply;
  }

  const contextText = conversation.toPrompt();
  const intent = await classifyIntent(kanban.config, text, undefined, contextText);

  if (intent === "operate") {
    const result = runPageIntent(text);
    if (!result.handled) {
      const controlTask = stripAgentCommand(text);
      if (!controlTask) {
        const reply = m.need_control_task();
        conversation.addExchange(text, reply, "operate");
        return reply;
      }
      conversation.addExchange(text, m.handed_to_controller(), "operate");
      return { action: "execute", task: controlTask };
    }
    hooks.setStatus?.(m.status_operating());
    if (result.restoredHistory) restoreContextFromEntry(result.restoredHistory);
    conversation.addExchange(text, result.reply, "operate");
    return result.reply;
  }

  if (intent !== "generate") {
    hooks.setStatus?.(m.status_replying());
    try {
      const reply = await replyInChat(kanban.config, text, contextText);
      conversation.addExchange(text, reply, "chat");
      return reply;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      const reply = error instanceof Error ? error.message : m.reply_failed();
      conversation.addExchange(text, reply, "chat");
      return reply;
    }
  }

  hooks.setStatus?.(m.status_generating());
  const baseSpec = resolveBaseSpec(text, kanban.spec);
  const before = kanban.spec ? structuredClone(kanban.spec) : null;
  const result = await kanban.generate(text, { baseSpec, context: contextText });
  if (!result.ok || !result.spec) {
    const reply = result.error ?? m.error_generation_failed();
    conversation.addExchange(text, reply, "generate");
    return reply;
  }
  conversation.recordGeneration(text, before, result.spec, m.status_generated_widgets());
  kanban.addHistory(text, result.spec, conversation.snapshot());
  return undefined;
}
