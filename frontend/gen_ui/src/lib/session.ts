import { classifyIntent, isUndoLastGeneration, replyInChat, runPageIntent } from "./assistant";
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
  const decision = await classifyIntent(kanban.config, text, undefined, contextText);
  const intent = decision.intent;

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
  // `reset` starts a fresh board; every other edit request builds on the current Spec so unrelated
  // existing cards survive. The classifier infers this from intent instead of matching keywords.
  const baseSpec = decision.fresh ? null : kanban.spec;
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
