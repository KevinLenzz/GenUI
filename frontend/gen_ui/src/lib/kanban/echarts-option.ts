export const CHART_PALETTE = ["#337ea9", "#448361", "#d9730d", "#9065b0", "#0f7b6c"] as const;

const MAX_JSON_LENGTH = 200_000;
const MAX_DEPTH = 24;
const MAX_ARRAY_LENGTH = 5_000;
const MAX_STRING_LENGTH = 20_000;

const ALLOWED_TOP_KEYS = new Set([
  "animation",
  "animationThreshold",
  "animationDuration",
  "animationDurationUpdate",
  "animationEasing",
  "animationEasingUpdate",
  "animationDelay",
  "animationDelayUpdate",
  "aria",
  "calendar",
  "dataset",
  "dataZoom",
  "grid",
  "legend",
  "parallel",
  "parallelAxis",
  "polar",
  "radiusAxis",
  "angleAxis",
  "radar",
  "series",
  "singleAxis",
  "title",
  "tooltip",
  "visualMap",
  "xAxis",
  "yAxis",
]);

const ALLOWED_SERIES_TYPES = new Set([
  "line",
  "chord",
  "bar",
  "pie",
  "scatter",
  "effectScatter",
  "radar",
  "tree",
  "treemap",
  "sunburst",
  "boxplot",
  "candlestick",
  "heatmap",
  "graph",
  "lines",
  "parallel",
  "sankey",
  "funnel",
  "gauge",
  "pictorialBar",
  "themeRiver",
]);

const REMOVED_STYLE_KEYS = new Set([
  "color",
  "colors",
  "backgroundColor",
  "borderColor",
  "shadowColor",
  "shadowBlur",
  "shadowOffsetX",
  "shadowOffsetY",
  "textStyle",
  "textBorderColor",
  "textShadowColor",
  "textShadowBlur",
  "itemStyle",
  "lineStyle",
  "areaStyle",
  "labelLine",
  "axisLine",
  "axisTick",
  "splitLine",
  "splitArea",
  "inactiveColor",
  "inactiveBorderColor",
  "inRange",
  "outOfRange",
]);

const FORBIDDEN_KEYS = new Set(["renderItem", "__proto__", "constructor", "prototype"]);

type SanitizeResult =
  | { ok: true; option: Record<string, unknown> }
  | { ok: false; error: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function cleanValue(value: unknown, depth: number): { ok: true; value: unknown } | { ok: false; error: string } {
  if (depth > MAX_DEPTH) return { ok: false, error: "option 嵌套层级过深" };
  if (typeof value === "string") {
    if (value.length > MAX_STRING_LENGTH) return { ok: false, error: "option 字符串过长" };
    if (/^\s*(?:https?:)?\/\//i.test(value) || /^\s*image:\/\//i.test(value)) {
      return { ok: false, error: "option 不允许引用外部 URL 或图片资源" };
    }
    return { ok: true, value };
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return { ok: false, error: "option 包含非法数字" };
    return { ok: true, value };
  }
  if (typeof value === "boolean" || value === null) return { ok: true, value };
  if (Array.isArray(value)) {
    if (value.length > MAX_ARRAY_LENGTH) return { ok: false, error: "option 数组过长" };
    const result: unknown[] = [];
    for (const item of value) {
      const cleaned = cleanValue(item, depth + 1);
      if (!cleaned.ok) return cleaned;
      result.push(cleaned.value);
    }
    return { ok: true, value: result };
  }
  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(key)) return { ok: false, error: `option 包含被禁止的字段 ${key}` };
      if (REMOVED_STYLE_KEYS.has(key)) continue;
      const cleaned = cleanValue(item, depth + 1);
      if (!cleaned.ok) return cleaned;
      result[key] = cleaned.value;
    }
    return { ok: true, value: result };
  }
  return { ok: false, error: "option 只能包含 JSON 数据" };
}

export function sanitizeEChartsOption(input: unknown, palette: readonly string[] = CHART_PALETTE): SanitizeResult {
  if (!isPlainObject(input)) return { ok: false, error: "option 必须是 JSON 对象" };
  let size = 0;
  try {
    size = JSON.stringify(input).length;
  } catch {
    return { ok: false, error: "option 无法序列化" };
  }
  if (size > MAX_JSON_LENGTH) return { ok: false, error: "option 数据过大" };

  for (const key of Object.keys(input)) {
    if (REMOVED_STYLE_KEYS.has(key)) continue;
    if (!ALLOWED_TOP_KEYS.has(key)) {
      return { ok: false, error: `option 包含不允许的顶层字段 ${key}` };
    }
  }

  const cleaned = cleanValue(input, 0);
  if (!cleaned.ok) return cleaned;
  const option = cleaned.value as Record<string, unknown>;

  const rawSeries = option.series;
  const seriesList = Array.isArray(rawSeries) ? rawSeries : isPlainObject(rawSeries) ? [rawSeries] : [];
  if (!seriesList.length) return { ok: false, error: "option 缺少非空的 series 数组" };
  for (const item of seriesList) {
    if (!isPlainObject(item) || typeof item.type !== "string") {
      return { ok: false, error: "option.series 的每一项都需要字符串 type" };
    }
    if (!ALLOWED_SERIES_TYPES.has(item.type)) {
      return { ok: false, error: `option.series 不支持类型 ${item.type}` };
    }
  }

  if (isPlainObject(option.tooltip)) {
    const tooltip = option.tooltip as Record<string, unknown>;
    tooltip.renderMode = "richText";
    if (tooltip.formatter !== undefined && typeof tooltip.formatter !== "string") {
      delete tooltip.formatter;
    }
  }

  option.color = [...(palette.length ? palette : CHART_PALETTE)];
  return { ok: true, option };
}

function cleanJson(value: unknown, depth: number): { ok: true; value: unknown } | { ok: false; error: string } {
  if (depth > MAX_DEPTH) return { ok: false, error: "data 嵌套层级过深" };
  if (typeof value === "string") {
    if (value.length > MAX_STRING_LENGTH) return { ok: false, error: "data 字符串过长" };
    return { ok: true, value };
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return { ok: false, error: "data 包含非法数字" };
    return { ok: true, value };
  }
  if (typeof value === "boolean" || value === null) return { ok: true, value };
  if (Array.isArray(value)) {
    if (value.length > MAX_ARRAY_LENGTH) return { ok: false, error: "data 数组过长" };
    const result: unknown[] = [];
    for (const item of value) {
      const cleaned = cleanJson(item, depth + 1);
      if (!cleaned.ok) return cleaned;
      result.push(cleaned.value);
    }
    return { ok: true, value: result };
  }
  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (key === "__proto__" || key === "constructor" || key === "prototype") {
        return { ok: false, error: "data 包含禁止的字段名" };
      }
      const cleaned = cleanJson(item, depth + 1);
      if (!cleaned.ok) return cleaned;
      result[key] = cleaned.value;
    }
    return { ok: true, value: result };
  }
  return { ok: false, error: "data 只能包含 JSON 数据" };
}

export function sanitizeEChartsData(input: unknown): SanitizeResult {
  if (input === null || input === undefined) return { ok: true, option: {} };
  if (!isPlainObject(input)) return { ok: false, error: "data 必须是 JSON 对象" };
  try {
    if (JSON.stringify(input).length > 100_000) return { ok: false, error: "data 数据过大（大数据请在 js 中程序化生成，不要内联全部行）" };
  } catch {
    return { ok: false, error: "data 无法序列化" };
  }
  const cleaned = cleanJson(input, 0);
  if (!cleaned.ok) return cleaned;
  return { ok: true, option: cleaned.value as Record<string, unknown> };
}

const FORBIDDEN_JS_PATTERNS: Array<[RegExp, string]> = [
  [/\bfetch\s*\(/, "fetch"],
  [/\bXMLHttpRequest\b/, "XMLHttpRequest"],
  [/\bWebSocket\b/, "WebSocket"],
  [/\bEventSource\b/, "EventSource"],
  [/\bsendBeacon\b/, "sendBeacon"],
  [/\bimport\s*\(/, "dynamic import"],
  [/^\s*import\b/m, "import"],
  [/\bimportScripts\b/, "importScripts"],
  [/\beval\s*\(/, "eval"],
  [/\bnew\s+Function\b/, "new Function"],
  [/\blocalStorage\b/, "localStorage"],
  [/\bsessionStorage\b/, "sessionStorage"],
  [/\bdocument\.cookie\b/, "document.cookie"],
  [/(?:^|[^\w$.])(?:window\s*\.\s*)?parent\s*\.\s*(?:document|location|window|frames|postMessage)\b/, "parent access"],
  [/(?:^|[^\w$.])(?:window\s*\.\s*)?top\s*\.\s*(?:document|location|window|frames|postMessage)\b/, "top access"],
];

export function validateAdvancedChartHtml(html: unknown): string | null {
  if (typeof html !== "string" || !html.trim()) return "高级图表需要非空的 html";
  if (html.length > 30_000) return "高级图表 html 过长（最多 30000 字符）";
  if (/<(?:script|iframe|object|embed)\b/i.test(html)) {
    return "高级图表 html 不能包含 script/iframe/object/embed 标签，交互脚本请写入 js";
  }
  if (/<[^>]*\son[a-z]+\s*=/i.test(html)) {
    return "高级图表 html 不要写内联事件处理器，请在 js 中绑定事件";
  }
  if (/\b(?:href|src)\s*=\s*["']\s*(?:javascript:|(?:https?:)?\/\/)/i.test(html)) {
    return "高级图表 html 不允许外部 URL 或 javascript: 链接";
  }
  return null;
}

export function validateAdvancedChartCss(css: unknown): string | null {
  if (css === null || css === undefined) return null;
  if (typeof css !== "string") return "高级图表 css 必须是字符串";
  if (css.length > 20_000) return "高级图表 css 过长（最多 20000 字符）";
  if (/@import\b/i.test(css)) return "高级图表 css 不允许 @import 外部样式";
  if (/url\(\s*["']?\s*(?:https?:)?\/\//i.test(css)) return "高级图表 css 不允许引用外部 URL 资源";
  return null;
}

export function validateAdvancedChartJs(js: unknown): string | null {
  if (js === null || js === undefined) return null;
  if (typeof js !== "string") return "高级图表 js 必须是字符串";
  if (js.length > 30_000) return "高级图表 js 过长（最多 30000 字符）";
  for (const [pattern, label] of FORBIDDEN_JS_PATTERNS) {
    if (pattern.test(js)) return `高级图表 js 不允许访问 ${label}`;
  }
  return null;
}
