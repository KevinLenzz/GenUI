import { arrangeFlowCanvas } from "./flow-layout";
import { kanban, type HistoryEntry } from "./llm-store.svelte";
import { completePiText } from "./pi-llm";
import type { PiSelection } from "./pi-models";

export type AssistantIntent = "chat" | "generate" | "operate";

const greeting =
  /^(?:你好|您好|嗨|哈喽|hi|hello|hey|在吗|在不在|谢谢|多谢|辛苦了|你是谁|你能做什么|你会什么|怎么用|帮助|help)[!！。.?？\s]*$/i;
const generateVerb = /生成|做一[个张份]|做个|画一[个张]|画张|加一[个张]|放一[个张]|新增|添加|删除|去掉|改成|换成|替换|调整这个|帮我做|(?:往|向|在).*?(?:画布|节点).*?(?:加|放|生成|添加)/;
const operateVerb = /时间范围|近\s*\d+\s*天|打开模型|关闭模型|模型配置|恢复上|上一个版本|控制页面|操作页面|\/控制|\/操作|\/agent|排版|排一下|整理|排列|拖动|缩放|平移|点击|滚动|切换|布局/;

export function detectIntent(text: string): AssistantIntent | null {
  const task = text.trim();
  if (!task || greeting.test(task)) return "chat";
  if (generateVerb.test(task)) return "generate";
  if (operateVerb.test(task)) return "operate";
  if (/[?？]$/.test(task)) return "chat";
  return null;
}

export function isUndoLastGeneration(text: string): boolean {
  const task = text.trim();
  if (!/(删除|删掉|移除|撤销|撤掉|回滚|去掉)/.test(task)) return false;
  return (
    /(?:上[一]?个|上一轮|上一步|上一次|刚才|刚刚|最后一次|上一要求).*(?:生成|要求|控件|内容|结果)?/.test(task) ||
    /^(撤销|回滚|撤回)(上一步|上一轮|上一次|刚才)?[。.!！\s]*$/.test(task)
  );
}

export async function classifyIntent(
  selection: PiSelection,
  text: string,
  signal?: AbortSignal,
  context = "",
): Promise<AssistantIntent> {
  const local = detectIntent(text);
  if (local) return local;
  try {
    const word = await completePiText(
      selection,
      "Classify one user message for a dashboard page. Reply with exactly one word: chat, generate, or operate. chat means greeting, question, or explanation. generate means create or edit widgets. operate means control the page: click, scroll, drag, arrange layout, or change existing controls and settings. If unsure, reply chat.",
      context ? `${context}\n用户：${text}` : text,
      signal,
      8,
    );
    const normalized = word.toLowerCase();
    if (normalized.includes("generate")) return "generate";
    if (normalized.includes("operate")) return "operate";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
  }
  return "chat";
}

export async function replyInChat(
  selection: PiSelection,
  text: string,
  history = "",
  signal?: AbortSignal,
): Promise<string> {
  const board = kanban.spec ? "已有看板" : "还没有看板";
  return completePiText(
    selection,
    [
      "你是这个生成式看板页面里的助手。用中文简短回答，只输出对话，不要输出 JSON、控件规格或补丁。",
      "普通问候、提问和解释都直接回答。只有用户明确要生成或修改控件时，才建议他们描述具体控件。",
      `当前时间范围是${periodLabel(kanban.period)}，${board}。`,
    ].join("\n"),
    history ? `${history}\n用户：${text}` : text,
    signal,
  );
}

export type PageIntentResult = {
  handled: boolean;
  reply: string;
  restoredHistory?: HistoryEntry;
};

export function runPageIntent(text: string): PageIntentResult {
  const days = text.match(/近?\s*(7|30|90)\s*天/);
  if (days) {
    const period = `${days[1]}d`;
    kanban.setPeriod(period);
    return { handled: true, reply: `已切换到${periodLabel(period)}。` };
  }
  if (/关闭模型/.test(text)) {
    kanban.configOpen = false;
    return { handled: true, reply: "已关闭模型配置。" };
  }
  if (/模型配置|打开模型/.test(text)) {
    kanban.configOpen = true;
    return { handled: true, reply: "已打开模型配置。" };
  }
  const previous = kanban.history[0];
  if (previous && /恢复|上一个版本/.test(text)) {
    const entry = kanban.restore(previous.id);
    return { handled: true, reply: `已恢复「${previous.label}」。`, restoredHistory: entry };
  }
  if (
    /(?:整理|排版|排一下|排列|对齐|布局|调整).*(?:画布|节点)|(?:画布|节点).*(?:整理|排版|排一下|排列|对齐|布局|调整)/.test(text)
  ) {
    const count = arrangeFlowCanvas();
    if (count > 0) return { handled: true, reply: "已自动整理无限画布节点布局。" };
  }
  return { handled: false, reply: "" };
}

function periodLabel(period: string): string {
  if (period === "7d") return "近 7 天";
  if (period === "90d") return "近 90 天";
  return "近 30 天";
}
