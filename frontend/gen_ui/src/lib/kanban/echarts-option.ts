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
  "backgroundColor",
  "calendar",
  "color",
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
  "textStyle",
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
  "colors",
  "shadowBlur",
  "shadowOffsetX",
  "shadowOffsetY",
  "textShadowBlur",
]);

// Color-bearing style containers keep only their color fields; non-color styling (font sizes,
// widths, dash patterns, etc.) stays controlled by the theme. Colors inside them accept any valid
// CSS color or theme token, or an ECharts gradient object.
const COLOR_STYLE_CONTAINERS = new Set([
  "itemStyle",
  "lineStyle",
  "areaStyle",
  "textStyle",
  "labelLine",
  "axisLine",
  "axisTick",
  "splitLine",
  "splitArea",
  "inRange",
  "outOfRange",
]);
const COLOR_KEYS = new Set([
  "color",
  "borderColor",
  "backgroundColor",
  "shadowColor",
  "textBorderColor",
  "textShadowColor",
  "inactiveColor",
  "inactiveBorderColor",
]);

// Theme tokens are optional: when present they resolve against the active color scheme and follow
// theme switches. Any other CSS color string is preserved verbatim so users can pick any color.
const THEME_COLOR_RE = /^(?:var\(\s*(--[a-zA-Z0-9_-]+)\s*\)|(--[a-zA-Z0-9_-]+)|(chart-[1-5]))$/;
const CSS_COLOR_FALLBACK_RE =
  /^(?:#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix)\([\s\S]+\)|[a-z]+)$/i;

function isCssColorString(value: string): boolean {
  if (!value || value.length > 128) return false;
  if (/^(?:inherit|initial|unset|revert|revert-layer|currentcolor)$/i.test(value)) return false;
  if (typeof CSS !== "undefined" && typeof CSS.supports === "function") {
    try {
      if (CSS.supports("color", value)) return true;
    } catch {
      // fall through to the syntax check
    }
  }
  return CSS_COLOR_FALLBACK_RE.test(value);
}

function resolveColorString(
  value: string,
  palette: readonly string[],
  vars?: Record<string, string>,
): string | undefined {
  const raw = value.trim();
  if (!raw || raw.length > 200) return undefined;
  const themeMatch = raw.match(THEME_COLOR_RE);
  if (themeMatch) {
    const bare = themeMatch[2] ?? themeMatch[3];
    const name = themeMatch[1] ?? (bare?.startsWith("chart-") ? `--${bare}` : bare);
    if (!name) return undefined;
    const chartMatch = name.match(/^--chart-([1-5])$/);
    if (chartMatch) {
      const index = Number(chartMatch[1]) - 1;
      return palette[index] ?? CHART_PALETTE[index];
    }
    const resolved = vars?.[name];
    return typeof resolved === "string" && resolved.trim() ? resolved.trim() : undefined;
  }
  return isCssColorString(raw) ? raw : undefined;
}

function resolveGradientColor(
  value: Record<string, unknown>,
  palette: readonly string[],
  vars?: Record<string, string>,
): Record<string, unknown> | undefined {
  const type = value.type;
  if (type !== "linear" && type !== "radial") return undefined;
  const rawStops = value.colorStops;
  if (!Array.isArray(rawStops) || !rawStops.length) return undefined;
  const colorStops: Array<{ offset: number; color: string }> = [];
  for (const stop of rawStops.slice(0, 32)) {
    if (!isPlainObject(stop)) continue;
    const color = typeof stop.color === "string" ? resolveColorString(stop.color, palette, vars) : undefined;
    if (!color) continue;
    const offsetRaw = stop.offset;
    const offset =
      typeof offsetRaw === "number" && Number.isFinite(offsetRaw) ? Math.min(1, Math.max(0, offsetRaw)) : 0;
    colorStops.push({ offset, color });
  }
  if (!colorStops.length) return undefined;
  const result: Record<string, unknown> = { type, colorStops };
  for (const key of ["x", "y", "x2", "y2", "r", "rotation"]) {
    const raw = value[key];
    if (typeof raw === "number" && Number.isFinite(raw)) result[key] = raw;
  }
  if (typeof value.global === "boolean") result.global = value.global;
  return result;
}

function resolveColorValue(
  value: unknown,
  palette: readonly string[],
  vars?: Record<string, string>,
): string | string[] | Record<string, unknown> | undefined {
  if (typeof value === "string") return resolveColorString(value, palette, vars);
  if (Array.isArray(value)) {
    const colors: string[] = [];
    for (const item of value) {
      if (typeof item !== "string") continue;
      const color = resolveColorString(item, palette, vars);
      if (color) colors.push(color);
    }
    return colors.length ? colors : undefined;
  }
  if (isPlainObject(value)) return resolveGradientColor(value, palette, vars);
  return undefined;
}

const FORBIDDEN_KEYS = new Set(["renderItem", "__proto__", "constructor", "prototype"]);

type SanitizeResult =
  | { ok: true; option: Record<string, unknown> }
  | { ok: false; error: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

type CleanResult = { ok: true; value: unknown } | { ok: false; error: string };

function isEmptyValue(value: unknown): boolean {
  if (value === undefined) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (isPlainObject(value)) return Object.keys(value).length === 0;
  return false;
}

function cleanColorContainer(
  value: unknown,
  palette: readonly string[],
  vars: Record<string, string> | undefined,
  depth: number,
): CleanResult {
  if (depth > MAX_DEPTH) return { ok: false, error: m.option_depth_too_deep() };
  if (typeof value === "string") {
    return { ok: true, value: resolveColorString(value, palette, vars) };
  }
  if (Array.isArray(value)) {
    if (value.length > MAX_ARRAY_LENGTH) return { ok: false, error: m.option_array_too_long() };
    const result: unknown[] = [];
    for (const item of value) {
      const resolved = resolveColorValue(item, palette, vars);
      if (resolved !== undefined) result.push(resolved);
    }
    return { ok: true, value: result.length ? result : undefined };
  }
  if (!isPlainObject(value)) return { ok: true, value: undefined };
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(key)) return { ok: false, error: m.option_forbidden_key({ key }) };
    if (COLOR_KEYS.has(key)) {
      const color = resolveColorValue(item, palette, vars);
      if (color !== undefined) result[key] = color;
      continue;
    }
    if (COLOR_STYLE_CONTAINERS.has(key)) {
      const nested = cleanColorContainer(item, palette, vars, depth + 1);
      if (!nested.ok) return nested;
      if (!isEmptyValue(nested.value)) result[key] = nested.value;
    }
  }
  return { ok: true, value: Object.keys(result).length ? result : undefined };
}

function cleanValue(
  value: unknown,
  depth: number,
  palette: readonly string[],
  vars?: Record<string, string>,
): CleanResult {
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
      const cleaned = cleanValue(item, depth + 1, palette, vars);
      if (!cleaned.ok) return cleaned;
      result.push(cleaned.value);
    }
    return { ok: true, value: result };
  }
  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(key)) return { ok: false, error: m.option_forbidden_key({ key }) };
      if (COLOR_STYLE_CONTAINERS.has(key)) {
        const cleaned = cleanColorContainer(item, palette, vars, depth + 1);
        if (!cleaned.ok) return cleaned;
        if (!isEmptyValue(cleaned.value)) result[key] = cleaned.value;
        continue;
      }
      if (REMOVED_STYLE_KEYS.has(key)) continue;
      if (COLOR_KEYS.has(key)) {
        const color = resolveColorValue(item, palette, vars);
        if (color !== undefined) result[key] = color;
        continue;
      }
      const cleaned = cleanValue(item, depth + 1, palette, vars);
      if (!cleaned.ok) return cleaned;
      result[key] = cleaned.value;
    }
    return { ok: true, value: result };
  }
  return { ok: false, error: m.option_only_json() };
}

export function sanitizeEChartsOption(
  input: unknown,
  palette: readonly string[] = CHART_PALETTE,
  vars?: Record<string, string>,
): SanitizeResult {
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

  const cleaned = cleanValue(input, 0, palette, vars);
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

  const basePalette = palette.length ? palette : CHART_PALETTE;
  const explicitColors = Array.isArray(option.color)
    ? option.color.filter((color): color is string => typeof color === "string")
    : typeof option.color === "string"
      ? [option.color]
      : [];
  const finalPalette: string[] = [...explicitColors];
  const seen = new Set(finalPalette);
  for (const color of basePalette) {
    if (!seen.has(color)) {
      finalPalette.push(color);
      seen.add(color);
    }
  }
  option.color = finalPalette;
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
