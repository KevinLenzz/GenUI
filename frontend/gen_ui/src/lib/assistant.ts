import { arrangeFlowCanvas } from "./flow-layout";
import { kanban, type HistoryEntry } from "./llm-store.svelte";
import { completePiText } from "./pi-llm";
import type { PiSelection } from "./pi-models";
import { m } from "$lib/paraglide/messages.js";
import { getLocale } from "$lib/paraglide/runtime.js";

export type AssistantIntent = "chat" | "generate" | "operate";
export type IntentDecision = { intent: AssistantIntent; fresh: boolean };

export function isUndoLastGeneration(text: string): boolean {
  const task = text.trim();
  if (!/(删除|删掉|移除|撤销|撤掉|回滚|去掉|\bundo\b|\brevert\b|\brollback\b)/i.test(task)) return false;
  return (
    /(?:上[一]?个|上一轮|上一步|上一次|刚才|刚刚|最后一次|上一要求).*(?:生成|要求|控件|内容|结果)?/.test(task) ||
    /^(撤销|回滚|撤回)(上一步|上一轮|上一次|刚才)?[。.!！\s]*$/.test(task) ||
    /\b(?:undo|revert|rollback)\b/i.test(task) ||
    /\b(?:remove|delete)\s+(?:the\s+)?(?:last|previous)\b/i.test(task)
  );
}

const CLASSIFIER_PROMPT = `You route requests for a generative dashboard assistant. Infer the user's real intent from the message meaning, the conversation context, and whether a dashboard already exists. Do not rely on literal keywords or fixed phrasing. Reply with exactly one word: chat, edit, reset, or operate.

- edit: The user wants to add, create, change, fix, restyle, re-arrange, link, or refine widgets/content on the dashboard (charts, tables, cards, data, colors, labels, interactions, layout, etc.). This includes implicit follow-ups and complaints that ask for a change. Editing existing content preserves everything the user did not ask to change. Creating or adding one widget while a dashboard exists is edit, not reset.
- reset: The user clearly wants to discard and replace the entire current dashboard and start over from scratch.
- operate: The user explicitly asks to directly control existing page controls or canvas nodes: changing time range or history, opening/closing model settings, clicking/scrolling/dragging/zooming, or arranging/moving nodes on an infinite canvas. Changing generated widget content is edit, never operate. Do not choose operate merely because the message mentions dragging, clicking, widgets, charts, colors, or a UI problem. Questions or complaints about controls not working are chat unless the user asks to change the widget or explicitly asks for a page action.
- chat: Greetings, questions, explanations, general conversation, or feedback/complaints that do not ask to change dashboard content or command page actions.

If there is no dashboard yet, both edit and reset mean generating a new dashboard. If a message is ambiguous between chat and changing content, choose chat for a pure question or complaint without a clear change request, and edit for a clear request to change existing content. Reply with only one word.`;

function parseIntentDecision(raw: string): IntentDecision {
  const normalized = raw.trim().toLowerCase();
  const token = normalized.match(/\b(chat|edit|reset|operate)\b/)?.[1];
  if (token === "reset") return { intent: "generate", fresh: true };
  if (token === "edit") return { intent: "generate", fresh: false };
  if (token === "operate") return { intent: "operate", fresh: false };
  if (token === "chat") return { intent: "chat", fresh: false };
  // Tolerate short synonyms from smaller models.
  if (/\b(?:reset|recreate|rebuild|start\s+over|from\s+scratch|new\s+dashboard|regenerate)\b/.test(normalized)) {
    return { intent: "generate", fresh: true };
  }
  if (/\b(?:edit|generate|update|modify|change|fix|create|add|build|draw)\b/.test(normalized)) {
    return { intent: "generate", fresh: false };
  }
  return { intent: "chat", fresh: false };
}

export async function classifyIntent(
  selection: PiSelection,
  text: string,
  signal?: AbortSignal,
  context = "",
): Promise<IntentDecision> {
  try {
    const stateLine = kanban.spec ? "A dashboard already exists." : "No dashboard exists yet.";
    const prompt = [stateLine, context ? `Conversation so far:\n${context}` : "", `User's new message:\n${text}`]
      .filter(Boolean)
      .join("\n\n");
    const answer = await completePiText(selection, CLASSIFIER_PROMPT, prompt, signal, 16);
    return parseIntentDecision(answer);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    return { intent: "chat", fresh: false };
  }
}

export async function replyInChat(
  selection: PiSelection,
  text: string,
  history = "",
  signal?: AbortSignal,
): Promise<string> {
  const english = getLocale() === "en";
  const period = periodLabel(kanban.period);
  const system = english
    ? [
        "You are the assistant on this generative dashboard page. Answer briefly in English. Output chat only; never output JSON, widget specs, or patches.",
        "Answer greetings, questions, explanations, and feedback directly. Only when the user explicitly asks to generate or edit widgets should you suggest describing the specific widget.",
        `The current time range is ${period}, and ${kanban.spec ? "a dashboard already exists" : "there is no dashboard yet"}.`,
      ].join("\n")
    : [
        "你是这个生成式看板页面里的助手。用中文简短回答，只输出对话，不要输出 JSON、控件规格或补丁。",
        "普通问候、提问、解释和问题反馈都直接回答。只有用户明确要生成或修改控件时，才建议他们描述具体控件。",
        `当前时间范围是${period}，${kanban.spec ? "已有看板" : "还没有看板"}。`,
      ].join("\n");
  return completePiText(
    selection,
    system,
    history ? `${history}\n${english ? "User" : "用户"}：${text}` : text,
    signal,
  );
}

export type PageIntentResult = {
  handled: boolean;
  reply: string;
  restoredHistory?: HistoryEntry;
};

export function runPageIntent(text: string): PageIntentResult {
  const days = text.match(/(?:近|last|past)?\s*(7|30|90)\s*(?:天|days?)/i);
  if (days) {
    const period = `${days[1]}d`;
    kanban.setPeriod(period);
    return { handled: true, reply: m.switched_period({ period: periodLabel(period) }) };
  }
  if (/关闭模型|close model(?: config(?:uration)?)?/i.test(text)) {
    kanban.configOpen = false;
    return { handled: true, reply: m.model_config_closed_reply() };
  }
  if (/模型配置|打开模型|open model(?: config(?:uration)?)?/i.test(text)) {
    kanban.configOpen = true;
    return { handled: true, reply: m.model_config_opened_reply() };
  }
  const previous = kanban.history[0];
  if (previous && /恢复|上一个版本|restore|previous version/i.test(text)) {
    const entry = kanban.restore(previous.id);
    return {
      handled: true,
      reply: m.restored_version_reply({ label: previous.label }),
      restoredHistory: entry,
    };
  }
  if (
    /(?:整理|排版|排一下|排列|对齐|布局|调整).*(?:画布|节点)|(?:画布|节点).*(?:整理|排版|排一下|排列|对齐|布局|调整)|(?:arrange|tidy|layout|align).*(?:canvas|nodes)|(?:canvas|nodes).*(?:arrange|tidy|layout|align)/i.test(
      text,
    )
  ) {
    const count = arrangeFlowCanvas();
    if (count > 0) return { handled: true, reply: m.arranged_canvas_reply() };
  }
  return { handled: false, reply: "" };
}

function periodLabel(period: string): string {
  if (period === "7d") return m.period_7d();
  if (period === "90d") return m.period_90d();
  return m.period_30d();
}
