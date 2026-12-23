import { m } from "$lib/paraglide/messages.js";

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
  if (depth > MAX_DEPTH) return { ok: false, error: m.option_depth_too_deep() };
  if (typeof value === "string") {
    if (value.length > MAX_STRING_LENGTH) return { ok: false, error: m.option_string_too_long() };
    if (/^\s*(?:https?:)?\/\//i.test(value) || /^\s*image:\/\//i.test(value)) {
      return { ok: false, error: m.option_external_url() };
    }
    return { ok: true, value };
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return { ok: false, error: m.option_invalid_number() };
    return { ok: true, value };
  }
  if (typeof value === "boolean" || value === null) return { ok: true, value };
  if (Array.isArray(value)) {
    if (value.length > MAX_ARRAY_LENGTH) return { ok: false, error: m.option_array_too_long() };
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
      if (FORBIDDEN_KEYS.has(key)) return { ok: false, error: m.option_forbidden_key({ key }) };
      if (REMOVED_STYLE_KEYS.has(key)) continue;
      const cleaned = cleanValue(item, depth + 1);
      if (!cleaned.ok) return cleaned;
      result[key] = cleaned.value;
    }
    return { ok: true, value: result };
  }
  return { ok: false, error: m.option_only_json() };
}

export function sanitizeEChartsOption(input: unknown, palette: readonly string[] = CHART_PALETTE): SanitizeResult {
  if (!isPlainObject(input)) return { ok: false, error: m.option_must_be_object() };
  let size = 0;
  try {
    size = JSON.stringify(input).length;
  } catch {
    return { ok: false, error: m.option_serialize_failed() };
  }
  if (size > MAX_JSON_LENGTH) return { ok: false, error: m.option_too_large() };

  for (const key of Object.keys(input)) {
    if (REMOVED_STYLE_KEYS.has(key)) continue;
    if (!ALLOWED_TOP_KEYS.has(key)) {
      return { ok: false, error: m.option_top_key_not_allowed({ key }) };
    }
  }

  const cleaned = cleanValue(input, 0);
  if (!cleaned.ok) return cleaned;
  const option = cleaned.value as Record<string, unknown>;

  const rawSeries = option.series;
  const seriesList = Array.isArray(rawSeries) ? rawSeries : isPlainObject(rawSeries) ? [rawSeries] : [];
  if (!seriesList.length) return { ok: false, error: m.option_series_required() };
  for (const item of seriesList) {
    if (!isPlainObject(item) || typeof item.type !== "string") {
      return { ok: false, error: m.option_series_type_required() };
    }
    if (!ALLOWED_SERIES_TYPES.has(item.type)) {
      return { ok: false, error: m.option_series_type_unsupported({ type: item.type }) };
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
  if (depth > MAX_DEPTH) return { ok: false, error: m.data_depth_too_deep() };
  if (typeof value === "string") {
    if (value.length > MAX_STRING_LENGTH) return { ok: false, error: m.data_string_too_long() };
    return { ok: true, value };
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return { ok: false, error: m.data_invalid_number() };
    return { ok: true, value };
  }
  if (typeof value === "boolean" || value === null) return { ok: true, value };
  if (Array.isArray(value)) {
    if (value.length > MAX_ARRAY_LENGTH) return { ok: false, error: m.data_array_too_long() };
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
        return { ok: false, error: m.data_forbidden_key() };
      }
      const cleaned = cleanJson(item, depth + 1);
      if (!cleaned.ok) return cleaned;
      result[key] = cleaned.value;
    }
    return { ok: true, value: result };
  }
  return { ok: false, error: m.data_only_json() };
}

export function sanitizeEChartsData(input: unknown): SanitizeResult {
  if (input === null || input === undefined) return { ok: true, option: {} };
  if (!isPlainObject(input)) return { ok: false, error: m.data_must_be_object() };
  try {
    if (JSON.stringify(input).length > 100_000) return { ok: false, error: m.data_too_large() };
  } catch {
    return { ok: false, error: m.data_serialize_failed() };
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
  if (typeof html !== "string" || !html.trim()) return m.adv_html_required();
  if (html.length > 30_000) return m.adv_html_too_long();
  if (/<(?:script|iframe|object|embed)\b/i.test(html)) {
    return m.adv_html_forbidden_tag();
  }
  if (/<[^>]*\son[a-z]+\s*=/i.test(html)) {
    return m.adv_html_inline_handler();
  }
  if (/\b(?:href|src)\s*=\s*["']\s*(?:javascript:|(?:https?:)?\/\/)/i.test(html)) {
    return m.adv_html_external_link();
  }
  return null;
}

export function validateAdvancedChartCss(css: unknown): string | null {
  if (css === null || css === undefined) return null;
  if (typeof css !== "string") return m.adv_css_type();
  if (css.length > 20_000) return m.adv_css_too_long();
  if (/@import\b/i.test(css)) return m.adv_css_import();
  if (/url\(\s*["']?\s*(?:https?:)?\/\//i.test(css)) return m.adv_css_external();
  return null;
}

export function validateAdvancedChartJs(js: unknown): string | null {
  if (js === null || js === undefined) return null;
  if (typeof js !== "string") return m.adv_js_type();
  if (js.length > 30_000) return m.adv_js_too_long();
  for (const [pattern, label] of FORBIDDEN_JS_PATTERNS) {
    if (pattern.test(js)) return m.adv_js_forbidden({ label });
  }
  return null;
}
