import {
  buildUserPrompt,
  createSpecStreamCompiler,
  resolveElementProps,
  type Spec,
} from "@json-render/core";
import { catalog, systemPrompt } from "./kanban/catalog";
import { streamPiText } from "./pi-llm";
import { listModels, listProviders, type ThinkingLevel } from "./pi-models";
import {
  sanitizeEChartsData,
  sanitizeEChartsOption,
  validateAdvancedChartCss,
  validateAdvancedChartHtml,
  validateAdvancedChartJs,
} from "./kanban/echarts-option";
import type { ConversationSnapshot } from "./conversation.svelte";
import { sharedData } from "./shared-data.svelte";
import { m } from "$lib/paraglide/messages.js";

const STORAGE_KEY = "genui.kanban";
const MAX_GENERATION_CHARS = 120_000;

export type LlmConfig = {
  provider: string;
  baseURL: string;
  apiKey: string;
  model: string;
  thinkingLevel: ThinkingLevel;
  proxyURL: string;
};

export type HistoryEntry = {
  id: string;
  at: string;
  label: string;
  spec: Spec | null;
  context?: ConversationSnapshot | null;
};

export type GenerateOptions = {
  baseSpec?: Spec | null;
  context?: string;
};

export type GenerateResult = {
  ok: boolean;
  spec?: Spec;
  error?: string;
};

function copySpec(spec: Spec | null): Spec | null {
  return spec ? structuredClone(spec) : null;
}

export type CardSize = { width: number; height: number };
export type HiddenCardState = { width: number; height: number; recordId: string };

type Persisted = {
  config: LlmConfig;
  spec: Spec | null;
  history: HistoryEntry[];
  prompt: string;
  period: string;
  cardSizes?: Record<string, CardSize>;
  hiddenCards?: Record<string, HiddenCardState>;
};

const defaultConfig: LlmConfig = {
  provider: "custom",
  baseURL: "http://localhost:11434/v1",
  apiKey: "",
  model: "qwen3:8b",
  thinkingLevel: "off",
  proxyURL: "",
};

function load(): Partial<Persisted> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<Persisted>) : {};
  } catch {
    return {};
  }
}

function loadCardSizes(value: unknown): Record<string, CardSize> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, CardSize> = {};
  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const size = raw as Record<string, unknown>;
    if (typeof size.width !== "number" || !Number.isFinite(size.width)) continue;
    if (typeof size.height !== "number" || !Number.isFinite(size.height)) continue;
    if (size.width <= 0 || size.height <= 0) continue;
    result[id] = { width: size.width, height: size.height };
  }
  return result;
}

function loadHiddenCards(value: unknown): Record<string, HiddenCardState> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, HiddenCardState> = {};
  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const item = raw as Record<string, unknown>;
    if (typeof item.width !== "number" || !Number.isFinite(item.width) || item.width <= 0) continue;
    if (typeof item.height !== "number" || !Number.isFinite(item.height) || item.height <= 0) continue;
    if (typeof item.recordId !== "string" || !item.recordId) continue;
    result[id] = { width: item.width, height: item.height, recordId: item.recordId };
  }
  return result;
}

function isSpec(value: unknown): value is Spec {
  if (!value || typeof value !== "object") return false;
  const spec = value as Spec;
  return typeof spec.root === "string" && !!spec.elements && typeof spec.elements === "object";
}

function looksLikeRichMarkdown(text: string): boolean {
  const value = text.trim();
  if (!value || !value.includes("\n")) return false;
  if (/^#{1,6}\s+\S/m.test(value)) return true;
  if (/```/.test(value)) return true;
  if (/\$\$[\s\S]+?\$\$/.test(value)) return true;
  if (/^\s*[-*+]\s+\S/m.test(value)) return true;
  if (/^\s*\d+[.)]\s+\S/m.test(value)) return true;
  if (/^\s*>\s+\S/m.test(value)) return true;
  if (/^\s*\|.+\|\s*$/m.test(value)) return true;
  if (/\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]/.test(value)) return true;
  return false;
}

function looksLikeTextTable(text: string): boolean {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const pipeLines = lines.filter((line) => line.includes("|") && line.split("|").length >= 3);
  const borderLine = lines.some((line) => /^[+\-|:\s]{5,}$/.test(line) && /[-+]/.test(line));
  return borderLine || pipeLines.length >= 2;
}

function tableCell(value: unknown): string | number {
  if (typeof value === "number" || typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

function normalizeTable(props: Record<string, unknown>) {
  props.title ??= null;
  if (!Array.isArray(props.columns) && Array.isArray(props.headers)) props.columns = props.headers;
  if (!Array.isArray(props.rows) && Array.isArray(props.data)) props.rows = props.data;
  let columns = Array.isArray(props.columns) ? props.columns.map((column) => String(column ?? "")) : [];
  let rows = Array.isArray(props.rows) ? props.rows : [];
  if (!columns.length && rows[0] && typeof rows[0] === "object" && !Array.isArray(rows[0])) {
    columns = Object.keys(rows[0]);
  }
  props.columns = columns;
  props.rows = rows.map((row: unknown) => {
    if (Array.isArray(row)) return row.map(tableCell);
    if (row && typeof row === "object") {
      const record = row as Record<string, unknown>;
      const values = columns.map((column) => record[column]);
      return (values.some((value) => value !== undefined) ? values : Object.values(record)).map(tableCell);
    }
    return [];
  });
}

const BODY_TYPES = ["TextBlock", "KpiCard", "EChart", "AdvancedChart", "AdvancedTable", "Table", "FlowCanvas"];

const FLOW_KIND_ALIASES: Record<string, string> = {
  text: "TextBlock",
  textblock: "TextBlock",
  kpi: "KpiCard",
  kpicard: "KpiCard",
  chart: "EChart",
  echart: "EChart",
  table: "Table",
};

function dateText(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toISOString().slice(0, 10);
  }
  return typeof value === "string" ? value : "";
}

function normalizeEChartProps(props: Record<string, unknown>) {
  props.title ??= null;
  props.option ??= {};
  props.heightPreset ??= "md";
}

function normalizeAdvancedChartProps(props: Record<string, unknown>) {
  props.title ??= null;
  props.html ??= "";
  props.css ??= null;
  props.js ??= null;
  props.data ??= {};
  props.heightPreset ??= "md";
}

function validateEChartPayload(option: unknown, key: string) {
  const result = sanitizeEChartsOption(option);
  if (!result.ok) throw new Error(m.error_chart_safe({ key, error: result.error }));
}

function validateAdvancedPayload(
  html: unknown,
  css: unknown,
  js: unknown,
  data: unknown,
  key: string,
) {
  const htmlError = validateAdvancedChartHtml(html);
  if (htmlError) throw new Error(m.error_advanced_field({ key, message: htmlError }));
  const cssError = validateAdvancedChartCss(css);
  if (cssError) throw new Error(m.error_advanced_field({ key, message: cssError }));
  const jsError = validateAdvancedChartJs(js);
  if (jsError) throw new Error(m.error_advanced_field({ key, message: jsError }));
  const dataResult = sanitizeEChartsData(data ?? {});
  if (!dataResult.ok) throw new Error(m.error_advanced_data_invalid({ key, error: dataResult.error }));
}

function normalizeFlowNode(raw: unknown, index: number): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const node = raw as Record<string, unknown>;
  const position = node.position && typeof node.position === "object" ? (node.position as Record<string, unknown>) : {};
  const rawKind =
    typeof node.kind === "string" ? node.kind : typeof node.type === "string" ? node.type : "";
  const kind = FLOW_KIND_ALIASES[rawKind.toLowerCase()] ?? rawKind;
  const next: Record<string, unknown> = { ...node, kind };
  delete next.type;
  delete next.position;
  next.id ??= `node-${index + 1}`;
  if (typeof next.x !== "number") next.x = typeof position.x === "number" ? position.x : (index % 2) * 360;
  if (typeof next.y !== "number") next.y = typeof position.y === "number" ? position.y : Math.floor(index / 2) * 280;
  if (kind === "TextBlock") {
    if (typeof next.text !== "string") next.text = String(next.text ?? next.label ?? "");
  } else if (kind === "KpiCard") {
    next.hint ??= null;
    if (typeof next.value === "number") next.value = String(next.value);
    if (next.label == null) next.label = next.title ?? "";
  } else if (kind === "EChart") {
    next.mode = next.mode === "advanced" ? "advanced" : "option";
    next.title ??= null;
    next.option ??= null;
    next.html ??= null;
    next.css ??= null;
    next.js ??= null;
    next.data ??= null;
    next.heightPreset ??= "sm";
  } else if (kind === "Table") {
    normalizeTable(next);
  }
  return next;
}

function normalizeFlowCanvas(props: Record<string, unknown>) {
  props.heightPreset ??= "md";
  props.nodes = Array.isArray(props.nodes) ? props.nodes.map(normalizeFlowNode) : [];
  props.edges = Array.isArray(props.edges)
    ? props.edges.map((edge: unknown, index: number) => {
        if (!edge || typeof edge !== "object") return edge;
        const item = edge as Record<string, unknown>;
        return {
          ...item,
          id: item.id ?? `edge-${index + 1}`,
          source: item.source ?? item.from,
          target: item.target ?? item.to,
          label: item.label ?? null,
        };
      })
    : null;
}

function normalizeBoard(raw: Spec): Spec {
  const spec = structuredClone(raw);
  for (const element of Object.values(spec.elements)) {
    if (!element || typeof element !== "object") continue;
    const props = element.props ??= {};
    element.children ??= [];
    if (element.type === "DashboardGrid") {
      props.columns ??= Math.min(4, element.children.length || 1);
    } else if (element.type === "DashboardCard") {
      props.title ??= null;
      props.colSpan ??= 1;
      props.rowSpan ??= 1;
    } else if (element.type === "KpiCard") {
      props.hint ??= null;
      if (typeof props.value === "number") props.value = String(props.value);
    } else if (element.type === "EChart") {
      normalizeEChartProps(props);
    } else if (element.type === "AdvancedChart" || element.type === "AdvancedTable") {
      normalizeAdvancedChartProps(props);
    } else if (element.type === "Table") {
      normalizeTable(props);
    } else if (element.type === "FlowCanvas") {
      normalizeFlowCanvas(props);
    }
  }
  return spec;
}

function validateBoard(spec: Spec, prompt: string) {
  const grid = spec.elements[spec.root];
  const cards = grid?.children;
  if (grid?.type !== "DashboardGrid" || grid.repeat || !Array.isArray(cards) || !cards.length || new Set(cards).size !== cards.length)
    throw new Error(m.error_invalid_grid());
  const poem = /一句诗|一行诗/.test(prompt) && !/图表|指标|以及|同时|添加|追加/.test(prompt);
  for (const id of cards) {
    const card = spec.elements[id];
    if (card?.type !== "DashboardCard" || card.repeat || !Array.isArray(card.children) || !card.children.length || new Set(card.children).size !== card.children.length)
      throw new Error(m.error_empty_card_layout());
    for (const key of card.children) {
      const body = spec.elements[key];
      if (!body || body.repeat || !BODY_TYPES.includes(body.type) || body.children?.length)
        throw new Error(m.error_incomplete_card());
      if (poem && (cards.length !== 1 || card.children.length !== 1 || body.type !== "TextBlock" || card.props.title))
        throw new Error(m.error_poem_only());
      if (body.type === "TextBlock") {
        const props = resolveElementProps(body.props, { stateModel: spec.state ?? {} });
        if (typeof props.text === "string" && looksLikeTextTable(props.text))
          throw new Error(m.error_table_ascii());
        if (typeof props.text === "string" && looksLikeRichMarkdown(props.text))
          throw new Error(m.error_text_use_cherry_markdown());
      }
      if (body.type === "Table") {
        const props = resolveElementProps(body.props, { stateModel: spec.state ?? {} });
        if (Array.isArray(props.rows) && props.rows.length > 200) {
          throw new Error(m.error_table_too_many({ key, count: props.rows.length }));
        }
        const parsed = catalog.data.components.Table.props.safeParse(props);
        if (!parsed.success)
          throw new Error(m.error_table_schema({ key, path: parsed.error.issues[0].path.join("."), message: parsed.error.issues[0].message }));
        if (parsed.data.rows.some((row) => row.length !== parsed.data.columns.length))
          throw new Error(m.error_table_columns({ key }));
      }
      if (body.type === "EChart") {
        const props = resolveElementProps(body.props, { stateModel: spec.state ?? {} });
        const parsed = catalog.data.components.EChart.props.safeParse(props);
        if (!parsed.success) throw new Error(m.error_chart_option({ key, path: parsed.error.issues[0].path.join(".") }));
        validateEChartPayload(parsed.data.option, key);
      }
      if (body.type === "AdvancedChart" || body.type === "AdvancedTable") {
        const props = resolveElementProps(body.props, { stateModel: spec.state ?? {} });
        const component = body.type === "AdvancedTable" ? catalog.data.components.AdvancedTable : catalog.data.components.AdvancedChart;
        const parsed = component.props.safeParse(props);
        if (!parsed.success) {
          throw new Error(m.error_advanced_props({ key, path: parsed.error.issues[0].path.join(".") }));
        }
        validateAdvancedPayload(parsed.data.html, parsed.data.css, parsed.data.js, parsed.data.data, key);
      }
      if (body.type === "FlowCanvas") {
        const props = resolveElementProps(body.props, { stateModel: spec.state ?? {} });
        const parsed = catalog.data.components.FlowCanvas.props.safeParse(props);
        if (!parsed.success)
          throw new Error(m.error_canvas_schema({ key, path: parsed.error.issues[0].path.join(".") }));
        const nodeIds = new Set<string>();
        for (const node of parsed.data.nodes) {
          if (nodeIds.has(node.id)) throw new Error(m.error_canvas_duplicate_node({ key, id: node.id }));
          nodeIds.add(node.id);
          if (node.kind === "EChart") {
            const label = `${key} / ${node.id}`;
            if (node.mode === "advanced") validateAdvancedPayload(node.html, node.css, node.js, node.data, label);
            else validateEChartPayload(node.option, label);
          }
          if (node.kind === "Table" && node.rows.some((row) => row.length !== node.columns.length)) {
            throw new Error(m.error_canvas_table_columns({ key, node: node.id }));
          }
        }
        for (const edge of parsed.data.edges ?? []) {
          if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target))
            throw new Error(m.error_canvas_edge({ key, edge: edge.id }));
        }
      }
    }
  }
  const checked = catalog.validate(spec);
  if (!checked.success) {
    const issue = checked.error?.issues[0];
    throw new Error(m.error_widget_validation({ path: issue?.path.join(".") || m.error_board_structure(), message: issue?.message ?? m.error_check_fields() }));
  }
}

const saved = load();

function initialConfig(): { config: LlmConfig; migrated: boolean } {
  const config: LlmConfig = { ...defaultConfig, ...saved.config };
  let migrated = false;
  if (!listProviders().includes(config.provider)) {
    config.provider = "custom";
    if (!config.model.trim()) config.model = defaultConfig.model;
    if (!config.baseURL.trim()) config.baseURL = defaultConfig.baseURL;
    config.thinkingLevel = "off";
    migrated = true;
  }
  if (config.provider !== "custom") {
    const models = listModels(config.provider);
    if (models.length > 0 && !models.includes(config.model)) {
      config.model = models[0];
      migrated = true;
    }
  }
  return { config, migrated };
}

const bootConfig = initialConfig();

class KanbanStore {
  config = $state<LlmConfig>(bootConfig.config);
  spec = $state.raw<Spec | null>(isSpec(saved.spec) ? saved.spec : null);
  cardSizes = $state.raw<Record<string, CardSize>>(loadCardSizes(saved.cardSizes));
  hiddenCards = $state.raw<Record<string, HiddenCardState>>(loadHiddenCards(saved.hiddenCards));
  preview = $state.raw<Spec | null>(null);
  history = $state.raw<HistoryEntry[]>(Array.isArray(saved.history) ? saved.history : []);
  prompt = $state(saved.prompt ?? "");
  period = $state(saved.period ?? "30d");
  streaming = $state(false);
  progress = $state({ attempt: 1, chars: 0, thinking: 0, ready: 0, total: 0 });
  error = $state<string | null>(null);
  configOpen = $state(false);

  #abort: AbortController | null = null;

  constructor() {
    if (bootConfig.migrated) this.persist();
  }

  persist() {
    const data: Persisted = {
      config: this.config,
      spec: this.spec,
      history: this.history,
      prompt: this.prompt,
      period: this.period,
      cardSizes: this.cardSizes,
      hiddenCards: this.hiddenCards,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  cancel() {
    if (this.streaming) this.#abort?.abort();
  }

  setPeriod(period: string) {
    this.period = period;
    if (this.spec) {
      this.spec = { ...this.spec, state: { ...this.spec.state, period } };
    }
    this.persist();
  }

  setCardSize(id: string, width: number, height: number) {
    if (!Number.isFinite(width) || !Number.isFinite(height)) return;
    this.cardSizes = {
      ...this.cardSizes,
      [id]: { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) },
    };
    this.persist();
  }

  setHiddenCard(cardId: string, state: HiddenCardState) {
    this.hiddenCards = { ...this.hiddenCards, [cardId]: state };
    this.persist();
  }

  restoreHiddenCard(cardId: string): HiddenCardState | null {
    const hidden = this.hiddenCards[cardId];
    if (!hidden) return null;
    const hiddenCards = { ...this.hiddenCards };
    delete hiddenCards[cardId];
    this.hiddenCards = hiddenCards;
    this.cardSizes = {
      ...this.cardSizes,
      [cardId]: { width: Math.max(1, Math.round(hidden.width)), height: Math.max(1, Math.round(hidden.height)) },
    };
    this.persist();
    return hidden;
  }

  removeCard(cardId: string): boolean {
    const spec = this.spec;
    if (!spec) return false;
    const grid = spec.elements[spec.root];
    if (
      grid?.type !== "DashboardGrid" ||
      !Array.isArray(grid.children) ||
      !grid.children.includes(cardId)
    ) {
      return false;
    }
    const card = spec.elements[cardId];
    const elements = { ...spec.elements };
    delete elements[cardId];
    for (const childId of card?.children ?? []) delete elements[childId];
    const nextChildren = grid.children.filter((id) => id !== cardId);
    elements[spec.root] = { ...grid, children: nextChildren };
    if (this.cardSizes[cardId]) {
      const sizes = { ...this.cardSizes };
      delete sizes[cardId];
      this.cardSizes = sizes;
    }
    if (this.hiddenCards[cardId]) {
      const hidden = { ...this.hiddenCards };
      delete hidden[cardId];
      this.hiddenCards = hidden;
    }
    this.spec = nextChildren.length ? { ...spec, elements } : null;
    this.persist();
    return true;
  }

  reorderChildren(key: string, childIds: string[]) {
    if (!this.spec?.elements[key]) return;
    this.spec = {
      ...this.spec,
      elements: {
        ...this.spec.elements,
        [key]: { ...this.spec.elements[key], children: childIds },
      },
    };
    this.persist();
  }

  restore(id: string): HistoryEntry | undefined {
    const entry = this.history.find((item) => item.id === id);
    if (!entry) return undefined;
    this.preview = null;
    this.spec = copySpec(entry.spec);
    const period = entry.spec?.state?.period;
    if (typeof period === "string") this.setPeriod(period);
    else this.persist();
    return entry;
  }

  replaceSpec(spec: Spec | null) {
    this.preview = null;
    this.spec = copySpec(spec);
    this.error = null;
    this.persist();
  }

  addHistory(label: string, spec: Spec | null, context?: ConversationSnapshot | null): HistoryEntry {
    const entry: HistoryEntry = {
      id: crypto.randomUUID(),
      at: new Date().toLocaleString(),
      label: label.slice(0, 80),
      spec: copySpec(spec),
      context: context ? structuredClone(context) : null,
    };
    this.history = [entry, ...this.history].slice(0, 12);
    this.persist();
    return entry;
  }

  async generate(task: string, options: GenerateOptions = {}): Promise<GenerateResult> {
    if (this.streaming) return { ok: false, error: m.error_generation_busy() };
    this.prompt = task;
    const prompt = task.trim();
    if (!prompt) {
      this.error = m.error_prompt_required();
      return { ok: false, error: this.error };
    }
    if (!this.config.model.trim() || (this.config.provider === "custom" && !this.config.baseURL.trim())) {
      this.error = m.error_provider_model_required();
      this.configOpen = true;
      return { ok: false, error: this.error };
    }

    this.#abort?.abort();
    const controller = new AbortController();
    this.#abort = controller;
    this.streaming = true;
    this.error = null;

    const previous = this.spec;
    const base = options.baseSpec ?? null;
    const context = options.context?.trim();
    const withContext = (text: string) =>
      context ? `对话上下文（仅用于理解指代，不要重复历史输出）：\n${context}\n\n当前请求：${text}` : text;
    // Clear stale cross-card shared data BEFORE the fresh preview mounts. Clearing after preview
    // cards have initialized would broadcast an empty update and can wipe linked charts.
    const previousShared = !base ? sharedData.snapshot() : null;
    const previousCardSizes = !base ? this.cardSizes : null;
    const previousHiddenCards = !base ? this.hiddenCards : null;
    if (!base) {
      sharedData.clear();
      this.cardSizes = {};
      this.hiddenCards = {};
      this.spec = null;
    }
    this.preview = null;
    let feedback = "";
    let overflowed = false;
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        this.progress = { attempt: attempt + 1, chars: 0, thinking: 0, ready: 0, total: 0 };
        const compiler = createSpecStreamCompiler<Spec>(structuredClone(base ?? {}));
        let output = "";
        await streamPiText(
          this.config, systemPrompt,
          buildUserPrompt({ prompt: withContext(prompt + feedback), currentSpec: base }),
          (chunk) => {
            output += chunk;
            this.progress.chars += chunk.length;
            if (output.length > MAX_GENERATION_CHARS) {
              overflowed = true;
              controller.abort();
              throw new Error(m.error_output_too_long());
            }
            const { result, newPatches } = compiler.push(chunk);
            if (!newPatches.length || !isSpec(result)) return;
            const grid = result.elements[result.root];
            if (grid?.type !== "DashboardGrid" || !Array.isArray(grid.children)) return;
            this.progress.total = base ? 0 : grid.children.length;
            this.progress.ready = 0;
            const preview = normalizeBoard(result);
            const elements: Spec["elements"] = {};
            const ready: string[] = [];
            for (const id of grid.children) {
              const card = preview.elements[id];
              if (!Array.isArray(card?.children) || !card.children.every(key => preview.elements[key])) continue;
              const group = Object.fromEntries([id, ...card.children].map(key => [key, preview.elements[key]]));
              const root = { ...preview.elements[result.root], children: [id] };
              try {
                validateBoard({ ...preview, elements: { ...group, [result.root]: root } }, prompt);
              } catch { continue; }
              ready.push(id);
              Object.assign(elements, group);
            }
            this.progress.ready = ready.length;
            if (!ready.length || new Set(ready).size !== ready.length) return;
            elements[result.root] = { ...preview.elements[result.root], children: ready };
            preview.elements = elements;
            this.preview = preview;
          }, controller.signal,
          (thinking) => {
            this.progress.thinking += thinking.length;
          },
        );
        let raw = compiler.getResult();
        let finalSpec: Spec;
        try {
          if (!compiler.getPatches().length) {
            const json = output.trim().replace(/^```(?:json|jsonl)?\s*|\s*```$/gi, "");
            const value: unknown = JSON.parse(json);
            if (isSpec(value)) raw = value;
            else if (Array.isArray(value)) {
              for (const patch of value) compiler.push(JSON.stringify(patch) + "\n");
              raw = compiler.getResult();
              if (!compiler.getPatches().length) throw new Error(m.error_no_patches());
            } else throw new Error(m.error_invalid_jsonl());
          }
          if (!isSpec(raw)) throw new Error(m.error_missing_root());
          finalSpec = normalizeBoard(raw);
          validateBoard(finalSpec, prompt);
        } catch (error) {
          if (attempt) throw error;
          feedback = `\n上次输出无效：${String(error)}。请从原始输入重新输出完整的修正补丁。上次结果：${JSON.stringify(raw).slice(0, 4000)}`;
          this.preview = null;
          continue;
        }
        finalSpec.state = { ...finalSpec.state, period: this.period };
        this.spec = finalSpec;
        this.persist();
        return { ok: true, spec: finalSpec };
      }
      return { ok: false, error: m.error_generation_failed() };
    } catch (error) {
      this.spec = previous;
      if (previousShared) sharedData.restore(previousShared);
      if (previousCardSizes) {
        this.cardSizes = previousCardSizes;
        this.persist();
      }
      if (previousHiddenCards) {
        this.hiddenCards = previousHiddenCards;
        this.persist();
      }
      if (overflowed) {
        this.error = m.error_output_too_long_short();
        return { ok: false, error: this.error };
      }
      if (controller.signal.aborted) return { ok: false, error: m.error_cancelled() };
      this.error = error instanceof Error ? error.message : m.error_generation_failed();
      return { ok: false, error: this.error };
    } finally {
      this.preview = null;
      if (this.#abort === controller) this.streaming = false;
    }
  }
}

export const kanban = new KanbanStore();
