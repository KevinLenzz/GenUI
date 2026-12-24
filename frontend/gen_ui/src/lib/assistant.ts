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

const CLASSIFIER_PROMPT = `You route requests for a generative dashboard assistant. Infer the user's real intent from the message meaning, the conversation context, and whether a dashboard already exists. Do not rely on literal keywords or fixed phrasing. Reply with exactly one word: chat, edit, reset, or operate. Always reply with the English word, even if the user writes in Chinese.

- edit: The user wants to add, create, insert, change, fix, restyle, re-arrange, link, or refine widgets/content on the dashboard (charts, tables, cards, 3D scenes, data, colors, labels, interactions, layout, etc.), including adding or changing nodes/content inside an existing infinite canvas / FlowCanvas. This includes implicit follow-ups and complaints that ask for a change. Editing existing content preserves everything the user did not ask to change. Creating or adding one widget or one canvas node while a dashboard exists is edit, not reset.
- reset: The user clearly wants to discard and replace the entire current dashboard and start over from scratch.
- operate: The user explicitly asks to directly control existing page controls or existing canvas nodes: changing time range or history, opening/closing model settings, clicking/scrolling/dragging/zooming, or arranging/moving existing nodes on an infinite canvas. Adding/creating/modifying the content or a new node in an infinite canvas (for example putting a new 3D model node into the canvas) is edit, never operate. Changing generated widget content is edit, never operate. Do not choose operate merely because the message mentions dragging, clicking, widgets, charts, colors, or a UI problem. Questions or complaints about controls not working are chat unless the user asks to change the widget or explicitly asks for a page action.
- chat: Greetings, questions, explanations, general conversation, location questions such as "where is it?", or feedback/complaints that do not ask to change dashboard content or command page actions.

Examples:
- "往无限画布里面再放一个三维模型节点，里面放一个3D马" -> edit
- "add another 3D model node with a horse to the canvas" -> edit
- "整理无限画布里的节点布局" -> operate
- "在哪呢，我怎么没看到" (no request to change content) -> chat

If there is no dashboard yet, both edit and reset mean generating a new dashboard. If a message is ambiguous between chat and changing content, choose chat for a pure question or complaint without a clear change request, and edit for a clear request to change existing content. Reply with only one word.`;

function parseIntentDecision(raw: string): IntentDecision | null {
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/^```(?:text)?\s*|\s*```$/g, "")
    .trim();
  if (!normalized) return null;
  if (normalized.length > 200 || normalized.startsWith("{") || normalized.startsWith("[")) return null;
  const direct = normalized.match(/^[\s"'`*#>\-]*?(chat|edit|reset|operate)[\s"'`*.,!。！\-]*$/)?.[1];
  const token = direct ?? normalized.match(/\b(chat|edit|reset|operate)\b/)?.[1];
  if (token === "reset") return { intent: "generate", fresh: true };
  if (token === "edit") return { intent: "generate", fresh: false };
  if (token === "operate") return { intent: "operate", fresh: false };
  if (token === "chat") return { intent: "chat", fresh: false };

  // Tolerate short synonyms and Chinese labels from smaller models.
  const candidates: Array<{ intent: IntentDecision; index: number }> = [];
  const addMatches = (pattern: RegExp, intent: IntentDecision) => {
    for (const match of normalized.matchAll(pattern)) {
      const index = match.index ?? Number.MAX_SAFE_INTEGER;
      candidates.push({ intent, index });
    }
  };
  addMatches(/\b(?:reset|recreate|rebuild|start\s+over|from\s+scratch|new\s+dashboard|regenerate)\b|重置|重新生成整个|重建|从头开始|清空整个|重新开始/g, {
    intent: "generate",
    fresh: true,
  });
  addMatches(/\b(?:operate|page\s+control|arrange\s+(?:the\s+)?(?:canvas|nodes)|move\s+(?:the\s+)?nodes?)\b|页面控制|操控|操作页面|整理画布|排版|排列节点|移动节点|拖拽节点/g, {
    intent: "operate",
    fresh: false,
  });
  addMatches(/\b(?:edit|generate|update|modify|change|fix|create|add|insert|build|draw)\b|编辑|修改|添加|新增|加入|生成|创建|更新|调整|绘制/g, {
    intent: "generate",
    fresh: false,
  });
  addMatches(/\b(?:chat|reply|question|answer|conversation)\b|聊天|对话|闲聊|问答|回答/g, { intent: "chat", fresh: false });
  if (!candidates.length) return null;
  candidates.sort((a, b) => a.index - b.index);
  return candidates[0].intent;
}

function looksLikeEditRequest(text: string): boolean {
  const value = text.trim();
  if (!value) return false;
  if (/^(?:你好|您好|嗨|hi\b|hello\b|谢谢|thanks?\b|好的|ok\b)/i.test(value) && value.length < 20) return false;
  if (/^(?:为什么|为何|怎么|如何|哪里|在哪|是不是|能否解释|what|why|how|where|is\s+it|can\s+you\s+explain)/i.test(value) && !/(?:帮我|给我|请|please\s+(?:add|create|make|change|update|remove|delete|put))/i.test(value)) {
    return false;
  }
  return /(?:添加|新增|加入|再加|再放|再生成|再画|放一个|放个|添加一个|加一个|加个|生成|创建|制作|绘制|画一个|画个|修改|改成|改为|换成|换为|调整|更新|删除|移除|去掉|追加|插入|补充|放.*(?:模型|节点|卡片|图表|表格|画布)|(?:模型|节点|卡片|图表|表格|画布).*(?:放|加|生成|创建|修改|改|换)|(?:要|应该|需要).*(?:颜色|标题|数据|样式|高度|宽度|行数|排序|分页|联动))/i.test(value)
    || /(?:\b(?:add|create|make|generate|draw|insert|put|place|change|update|modify|fix|remove|delete|style|restyle|move)\b)/i.test(value);
}

function fallbackDecision(text: string): IntentDecision {
  if (looksLikeEditRequest(text)) return { intent: "generate", fresh: !kanban.spec };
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
    const answer = await completePiText(selection, CLASSIFIER_PROMPT, prompt, signal, 64, { classify: true });
    const parsed = parseIntentDecision(answer);
    if (parsed) return parsed;
    return fallbackDecision(text);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    return fallbackDecision(text);
  }
}

function boardSummary(): string {
  const spec = kanban.spec;
  if (!spec) return "";
  const parts: string[] = [];
  for (const element of Object.values(spec.elements)) {
    if (element.type === "DashboardCard") {
      const title = typeof element.props?.title === "string" ? element.props.title.trim() : "";
      if (title) parts.push(`卡片「${title}」`);
    } else if (element.type === "FlowCanvas") {
      const nodes = Array.isArray((element.props as Record<string, unknown>)?.nodes)
        ? ((element.props as Record<string, unknown>).nodes as Array<Record<string, unknown>>)
        : [];
      const names = nodes.map((node, index) => {
        const title = typeof node.title === "string" ? node.title.trim() : "";
        if (title) return title;
        if (typeof node.label === "string" && node.label.trim()) return node.label.trim();
        if (typeof node.text === "string" && node.text.trim()) return node.text.trim().slice(0, 16);
        return `节点${index + 1}`;
      });
      parts.push(`无限画布（共 ${nodes.length} 个节点：${names.join("、") || "无"}）`);
    }
  }
  return parts.length ? `当前看板内容：${parts.join("；")}。` : "";
}

export async function replyInChat(
  selection: PiSelection,
  text: string,
  history = "",
  signal?: AbortSignal,
): Promise<string> {
  const english = getLocale() === "en";
  const period = periodLabel(kanban.period);
  const summary = boardSummary();
  const system = english
    ? [
        "You are the assistant on this generative dashboard page. Answer briefly in English. Output chat only; never output JSON, widget specs, or patches.",
        "You can only chat. You cannot add, create, modify, move, hide, close, or delete cards, widgets, canvas nodes, or 3D models. Never claim that you performed any of those actions. Only describe items that actually exist in the current board summary below.",
        "Answer greetings, questions, explanations, location questions, and feedback directly using the board summary. If the user asks for a widget/content change, say you have not changed anything and ask them to submit the change request as a widget generation request.",
        `The current time range is ${period}, and ${kanban.spec ? "a dashboard already exists" : "there is no dashboard yet"}.${summary ? `\n${summary}` : ""}`,
      ].join("\n")
    : [
        "你是这个生成式看板页面里的助手。用中文简短回答，只输出对话，不要输出 JSON、控件规格或补丁。",
        "你只能进行文字对话，不能添加、创建、修改、移动、隐藏、关闭或删除任何卡片、控件、画布节点或三维模型。绝对不要声称你已经添加、生成、移动或修改了任何东西，也不要编造不存在的节点；只能描述下面当前看板摘要中真实存在的内容。",
        "普通问候、提问、解释、位置询问（如“在哪呢”）和问题反馈都直接根据当前看板摘要回答。如果用户要求生成或修改控件/画布节点，明确说明你还没有改动，并请用户把该需求作为控件生成请求提交。",
        `当前时间范围是${period}，${kanban.spec ? "已有看板" : "还没有看板"}。${summary ? `\n${summary}` : ""}`,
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
