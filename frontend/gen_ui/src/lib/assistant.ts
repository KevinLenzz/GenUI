import { arrangeFlowCanvas } from "./flow-layout";
import { kanban, type HistoryEntry } from "./llm-store.svelte";
import { completePiText } from "./pi-llm";
import type { PiSelection } from "./pi-models";
import { m } from "$lib/paraglide/messages.js";
import { getLocale } from "$lib/paraglide/runtime.js";

export type AssistantIntent = "chat" | "generate" | "operate";

const greeting =
  /^(?:你好|您好|嗨|哈喽|hi|hello|hey|在吗|在不在|谢谢|多谢|辛苦了|你是谁|你能做什么|你会什么|怎么用|帮助|help|good morning|good evening|thanks|thank you|who are you|what can you do)[!！。.?？\s]*$/i;
const generateVerb =
  /生成|做一[个张份]|做个|画一[个张]|画张|加一[个张]|放一[个张]|新增|添加|删除|去掉|改成|换成|替换|调整这个|帮我做|(?:往|向|在).*?(?:画布|节点).*?(?:加|放|生成|添加)|\b(?:generate|create|make|draw|build|add|append|insert|remove|delete|change|replace|adjust|update|edit)\b/i;
const operateVerb =
  /时间范围|近\s*\d+\s*天|打开模型|关闭模型|模型配置|恢复上|上一个版本|控制页面|操作页面|\/控制|\/操作|\/agent|排版|排一下|整理|排列|拖动|缩放|平移|点击|滚动|切换|布局|\b(?:time range|last \d+ days|open model|close model|model config(?:uration)?|restore|previous version|control page|operate page|arrange|tidy|layout|drag|zoom|pan|click|scroll|switch)\b/i;

// Requests that edit generated UI content (colors, titles, data, labels, sizes, styles...) must go
// through widget generation, even when they don't contain an explicit verb like "生成" or "改成".
const widgetContent =
  /折线图|柱状图|条形图|饼图|环形图|散点图|雷达图|面积图|图表|图形|表格|卡片|控件|组件|看板|仪表盘|指标|标题|图例|坐标轴|标签|颜色|配色|色系|色调|色彩|五颜六色|多彩|样式|字体|线型|高度|宽度|大小|布局|蓝色|红色|绿色|黄色|紫色|粉色|黑色|白色|灰色|橙色|青色|金色|银色|彩色|深色|浅色|亮色|暗色|上色|着色|染色|变色|换色|charts?|\blines?\b|\bbars?\b|\bpie\b|scatter|radar|table|cards?|widgets?|dashboard|colou?rs?|palette|colorful|colourful|styles?|font|title|legend|axis|data/i;
const contentEditVerb =
  /改|换|变|调|不同|统一|要|需要|应该|弄|让|设|设置|显示|隐藏|加|删|去|增|减|分|各自|每个|全部|都|重新|重画|重做|太|更|好看|漂亮|协调|搭配|上色|着色|染色|变色|换色|一点|一些|different|change|update|set|make|use|should|need|want|recolor|redesign/i;
// Explicit page control actions that should still reach PageAgent even when widget words appear.
const explicitPageAction =
  /\/控制|\/操作|\/agent|控制页面|操作页面|时间范围|近\s*\d+\s*天|打开模型|关闭模型|模型配置|恢复上|恢复.*(?:历史|版本)|历史版本|上一个版本|(?:整理|排版|排一下|排列|对齐|布局|调整).*(?:画布|节点|页面)|(?:画布|节点).*(?:整理|排版|排一下|排列|对齐|布局|调整)|拖动|缩放|平移|点击|滚动|(?:\b(?:time range|last \d+ days|open model|close model|model config(?:uration)?|restore|previous version|control page|operate page|arrange|tidy|layout|align|drag|zoom|pan|click|scroll)\b)/i;
// Complaints like "完全拖不动 / 没反应" are feedback/questions, not commands to control the page.
const dragComplaint =
  /拖不动|拖不了|拖拽不动|拖拽没反应|拖动没反应|无法拖动|不能拖动|拉不动|移不动|移动不了|点不动|点击没反应|操作没反应|(?:(?:can'?t|cannot|unable to|won'?t)\s+(?:drag|move|click)|\b(?:drag(?:ging)?|click(?:ing)?|move(?:ment)?)\s+(?:is\s+)?(?:not working|doesn'?t work|no response))\b/i;

const tableCountIssue =
  /只(?:给(?:我)?|我)?(?:生成了?|显示了?|渲染了?|展示了?|有|放)?\s*\d+\s*行|\d+\s*行.*(?:不够|少了|不对|不全)|(?:行数|总行数).*(?:不对|不够|太少|少)/i;

export function looksLikeWidgetEdit(text: string): boolean {
  const task = text.trim();
  if (!task) return false;
  if (explicitPageAction.test(task)) return false;
  if (tableCountIssue.test(task)) return true;
  return widgetContent.test(task) && contentEditVerb.test(task);
}

export function detectIntent(text: string): AssistantIntent | null {
  const task = text.trim();
  if (!task || greeting.test(task)) return "chat";
  if (generateVerb.test(task)) return "generate";
  if (looksLikeWidgetEdit(task)) return "generate";
  if (dragComplaint.test(task)) return "chat";
  if (operateVerb.test(task)) return "operate";
  if (/[?？]$/.test(task)) return "chat";
  return null;
}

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
      "Classify one user message for a generative dashboard page. Reply with exactly one word: chat, generate, or operate. chat means greeting, question, explanation, or complaints such as something cannot be dragged/clicked/is not responding. generate means create or edit dashboard widgets/charts/tables/cards, including changing their colors, palettes, data, labels, text, sizes, styles, or interactions. operate means only an explicit request to directly control existing page controls: changing time range or history version, toggling model settings, clicking/scrolling/dragging/zooming a node, or arranging infinite-canvas nodes. Editing generated UI colors/content/styles/interactions is ALWAYS generate, never operate. Reports that dragging or clicking does not work are chat (or generate if explicitly asking to fix the widget), never operate. If unsure, reply chat.",
      context ? `${context}\nUser: ${text}` : text,
      signal,
      8,
    );
    const normalized = word.toLowerCase();
    if (looksLikeWidgetEdit(text)) return "generate";
    if (dragComplaint.test(text)) return "chat";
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
  const english = getLocale() === "en";
  const period = periodLabel(kanban.period);
  const system = english
    ? [
        "You are the assistant on this generative dashboard page. Answer briefly in English. Output chat only; never output JSON, widget specs, or patches.",
        "Greetings, questions, and explanations should be answered directly. Only when the user explicitly asks to generate or edit widgets should you suggest describing the specific widget.",
        `The current time range is ${period}, and ${kanban.spec ? "a dashboard already exists" : "there is no dashboard yet"}.`,
      ].join("\n")
    : [
        "你是这个生成式看板页面里的助手。用中文简短回答，只输出对话，不要输出 JSON、控件规格或补丁。",
        "普通问候、提问和解释都直接回答。只有用户明确要生成或修改控件时，才建议他们描述具体控件。",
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
