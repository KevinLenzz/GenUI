import { completeSimple, streamSimple, type Context, type JsonObject, type Message as PiMessage } from "@earendil-works/pi-ai/compat";
import { z } from "zod";
import { resolveModel, type PiSelection } from "./pi-models";
import { screenCapture, type ScreenFrame } from "./screen-capture.svelte";
import { m } from "$lib/paraglide/messages.js";
import { getLocale } from "$lib/paraglide/runtime.js";

type PageTool = {
  description?: string;
  inputSchema: z.ZodType;
  execute: (args: unknown) => Promise<unknown>;
};

type PageMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: Array<{
    id: string;
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
  name?: string;
};

export type PageLlmClient = {
  invoke(
    messages: PageMessage[],
    tools: Record<string, PageTool>,
    abortSignal?: AbortSignal,
    options?: { toolChoiceName?: string },
  ): Promise<{
    toolCall: { name: string; args: unknown };
    toolResult: unknown;
    usage: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      cachedTokens?: number;
    };
    rawResponse?: unknown;
  }>;
};

export function createProxyFetch(proxyURL: string): typeof fetch {
  const endpoint = new URL(proxyURL);
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const target = new URL(endpoint);
    target.searchParams.set("url", request.url);
    // Buffer the request body so it can be sent unchanged through the proxy.
    const body =
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : await request.arrayBuffer();
    return globalThis.fetch(target, {
      method: request.method,
      headers: new Headers(request.headers),
      body,
      signal: request.signal,
    });
  }) as typeof fetch;
}

function proxyFetchOption(selection: Pick<PiSelection, "proxyURL">) {
  const proxyURL = selection.proxyURL?.trim();
  return proxyURL ? { fetch: createProxyFetch(proxyURL) } : {};
}

const PAGE_AGENT_TIMEOUT_MS = 60_000;
const COMPLETE_TIMEOUT_MS = 45_000;
const CLASSIFY_TIMEOUT_MS = 20_000;
const TEST_TIMEOUT_MS = 25_000;
const STREAM_IDLE_TIMEOUT_MS = 60_000;
const STREAM_MAX_DURATION_MS = 90_000;

function createDeadline(parent: AbortSignal | undefined, ms: number) {
  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onParentAbort = () => controller.abort();
  if (parent) {
    if (parent.aborted) controller.abort();
    else parent.addEventListener("abort", onParentAbort, { once: true });
  }
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, ms);
  };
  arm();
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    touch: arm,
    dispose: () => {
      clearTimeout(timer);
      parent?.removeEventListener("abort", onParentAbort);
    },
  };
}

function timeoutError(label: string, ms: number): Error {
  return new Error(m.error_timeout({ label, seconds: Math.round(ms / 1000) }));
}

async function withDeadline<T>(
  parent: AbortSignal | undefined,
  ms: number,
  label: string,
  task: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const deadline = createDeadline(parent, ms);
  try {
    const value = await task(deadline.signal);
    if (deadline.timedOut()) throw timeoutError(label, ms);
    return value;
  } catch (error) {
    if (deadline.timedOut()) throw timeoutError(label, ms);
    throw error;
  } finally {
    deadline.dispose();
  }
}

function decodeXml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

function coerceXmlValue(raw: string): unknown {
  let value = decodeXml(raw);
  while (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
  ) {
    value = value.slice(1, -1).trim();
  }
  if (!value) return "";
  if (/^-?\d+(?:\.\d+)?$/.test(value)) return Number(value);
  if (/^(true|false)$/i.test(value)) return value.toLowerCase() === "true";
  if (/^null$/i.test(value)) return null;
  return value;
}

function parseAttributes(raw: string): Record<string, unknown> {
  const attrs: Record<string, unknown> = {};
  const re = /([a-zA-Z_][\w-]*)\s*=\s*["']([^"']*)["']/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(raw))) attrs[match[1]] = coerceXmlValue(match[2]);
  return attrs;
}

function parseActionXml(block: string): Record<string, unknown> | null {
  const raw = decodeXml(block);
  try {
    const json = JSON.parse(raw) as unknown;
    if (json && typeof json === "object" && !Array.isArray(json)) return json as Record<string, unknown>;
  } catch {
    // Not JSON, continue with XML parsing.
  }

  const fn = raw.match(/<function\s*=\s*["']?([a-zA-Z_][\w-]*)["']?\s*>([\s\S]*?)(?:<\/function>|$)/i);
  if (fn) {
    const body = fn[2].trim();
    let params: unknown = {};
    try {
      params = JSON.parse(body);
    } catch {
      const parsed: Record<string, unknown> = {};
      const field = /<([a-zA-Z_][\w-]*)([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g;
      let match: RegExpExecArray | null;
      while ((match = field.exec(body))) {
        parsed[match[1]] = match[3] !== undefined ? coerceXmlValue(match[3]) : true;
      }
      params = parsed;
    }
    return { [fn[1]]: params };
  }

  const selfClosing = raw.match(/<([a-zA-Z_][\w-]*)([^>]*?)\/>/);
  if (selfClosing) return { [selfClosing[1]]: parseAttributes(selfClosing[2]) };

  const action = raw.match(/<([a-zA-Z_][\w-]*)([^>]*)>([\s\S]*?)<\/\1>/);
  if (!action) return null;
  const actionName = action[1];
  const body = action[3].trim();
  if (body.startsWith("{")) {
    try {
      const json = JSON.parse(body) as unknown;
      if (json && typeof json === "object" && !Array.isArray(json)) {
        return { [actionName]: json };
      }
    } catch {
      // Continue with child-tag parsing.
    }
  }
  const params: Record<string, unknown> = parseAttributes(action[2]);
  const field = /<([a-zA-Z_][\w-]*)([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g;
  let match: RegExpExecArray | null;
  while ((match = field.exec(body))) {
    params[match[1]] = match[3] !== undefined ? coerceXmlValue(match[3]) : parseAttributes(match[2]);
  }
  const parameter = /<parameter\s+name\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/parameter>/gi;
  while ((match = parameter.exec(body))) params[match[1]] = coerceXmlValue(match[2]);
  return { [actionName]: params };
}

function parseAgentXml(text: string): unknown | null {
  const inner = text.match(/<AgentOutput[^>]*>([\s\S]*?)(?:<\/AgentOutput>|$)/i)?.[1] ?? text;
  const actionBlock = inner.match(/<action[^>]*>([\s\S]*?)(?:<\/action>|$)/i)?.[1];
  if (!actionBlock) return null;
  const action = parseActionXml(actionBlock);
  if (!action) return null;
  const tag = (name: string) =>
    decodeXml(inner.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)(?:<\\/${name}>|$)`, "i"))?.[1] ?? "");
  return {
    evaluation_previous_goal: tag("evaluation_previous_goal"),
    memory: tag("memory"),
    next_goal: tag("next_goal"),
    action,
  };
}

class MalformedToolCallError extends Error {}

function resolveToolCall(
  result: Awaited<ReturnType<typeof completeSimple>>,
  tools: Record<string, PageTool>,
  chosen: string | undefined,
): { name: string; args: unknown } {
  const targetName = chosen && tools[chosen] ? chosen : Object.keys(tools)[0];
  const target = targetName ? tools[targetName] : undefined;
  const call = result.content.find((block) => block.type === "toolCall");
  if (call && call.type === "toolCall") {
    const tool = tools[call.name];
    if (tool && !call.argumentsError) {
      const parsed = tool.inputSchema.safeParse(call.arguments);
      if (parsed.success) return { name: call.name, args: parsed.data };
    }
    if (target && targetName && call.name !== targetName && !call.argumentsError) {
      const wrapped = {
        evaluation_previous_goal: "",
        memory: "",
        next_goal: "",
        action: { [call.name]: call.arguments },
      };
      const parsed = target.inputSchema.safeParse(wrapped);
      if (parsed.success) return { name: targetName, args: parsed.data };
    }
    throw new MalformedToolCallError(m.tool_call_invalid_params());
  }

  const text = result.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("")
    .trim();
  if (!text) throw new MalformedToolCallError(m.tool_call_empty());
  if (!targetName || !target) throw new Error(m.tool_call_missing());

  let candidate: unknown = null;
  try {
    const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      const json = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
      if (json && typeof json === "object" && !Array.isArray(json) && "action" in json) candidate = json;
    }
  } catch {
    // Try XML below.
  }
  if (!candidate) candidate = parseAgentXml(text);
  if (candidate) {
    const parsed = target.inputSchema.safeParse(candidate);
    if (parsed.success) return { name: targetName, args: parsed.data };
    if (/<AgentOutput|<action\b|<function\s*=/i.test(text)) {
      throw new MalformedToolCallError(m.tool_call_unparseable());
    }
  }

  if (/<AgentOutput|<action\b|<function\s*=/i.test(text)) {
    throw new MalformedToolCallError(m.tool_call_unparseable());
  }
  const fallback = {
    evaluation_previous_goal: m.tool_call_text_done(),
    memory: "",
    next_goal: "",
    action: { done: { text, success: true } },
  };
  const parsed = target.inputSchema.safeParse(fallback);
  if (!parsed.success) throw new Error(m.tool_call_missing());
  return { name: targetName, args: parsed.data };
}

export function createPiLlmClient(selection: PiSelection): PageLlmClient {
  return {
    async invoke(messages, tools, abortSignal, options) {
      const model = requireModel(selection);
      let frame: ScreenFrame | null = null;
      if (screenCapture.active) {
        frame = await screenCapture.capture();
        if (!frame) throw new Error(m.vision_not_ready());
        if (!model.input.includes("image")) {
          throw new Error(m.vision_model_no_image({ model: model.name || model.id }));
        }
      }
      const chosen = options?.toolChoiceName;
      const selected = chosen && tools[chosen] ? { [chosen]: tools[chosen] } : tools;

      for (let attempt = 0; attempt < 2; attempt++) {
        abortSignal?.throwIfAborted();
        const requestMessages: PageMessage[] =
          attempt === 0
            ? messages
            : [
                ...messages,
                {
                  role: "user",
                  content:
                    m.tool_call_retry_prompt(),
                },
              ];
        const result = await withDeadline(abortSignal, PAGE_AGENT_TIMEOUT_MS, m.timeout_page_control(), (signal) =>
          completeSimple(
            model,
            { ...toContext(requestMessages, frame), tools: toPiTools(selected) },
            {
              apiKey: selection.apiKey || (selection.provider === "custom" ? "local" : undefined),
              // Page control steps are frequent DOM actions; keep reasoning off for low latency.
              reasoning: undefined,
              signal,
              toolChoice: "auto",
              ...proxyFetchOption(selection),
            },
          ),
        );
        if (result.stopReason === "aborted") throw new DOMException("Aborted", "AbortError");
        if (result.stopReason === "error") throw new Error(cleanConnectionError(result.errorMessage, model, selection));
        if (result.stopReason === "length") throw new Error(m.response_truncated());

        try {
          const resolved = resolveToolCall(result, tools, chosen);
          const tool = tools[resolved.name];
          if (!tool) throw new Error(m.tool_call_unknown({ name: resolved.name }));
          const parsed = tool.inputSchema.safeParse(resolved.args);
          if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
          return {
            toolCall: { name: resolved.name, args: parsed.data },
            toolResult: await tool.execute(parsed.data),
            usage: {
              promptTokens: result.usage.input,
              completionTokens: result.usage.output,
              totalTokens: result.usage.input + result.usage.output,
              cachedTokens: result.usage.cacheRead,
            },
            rawResponse: result,
          };
        } catch (error) {
          if (error instanceof MalformedToolCallError && attempt === 0) continue;
          throw error;
        }
      }
      throw new Error(m.tool_call_no_valid());
    },
  };
}

export async function completePiText(
  selection: PiSelection,
  system: string,
  prompt: string,
  signal?: AbortSignal,
  maxTokens = 400,
  options: { classify?: boolean } = {},
): Promise<string> {
  const model = requireModel(selection);
  const timeout = options.classify || maxTokens <= 16 ? CLASSIFY_TIMEOUT_MS : COMPLETE_TIMEOUT_MS;
  const result = await withDeadline(signal, timeout, m.timeout_model_reply(), (deadlineSignal) =>
    completeSimple(
      model,
      {
        systemPrompt: system,
        messages: [{ role: "user", content: prompt, timestamp: Date.now() }],
      },
      {
        apiKey: selection.apiKey || (selection.provider === "custom" ? "local" : undefined),
        maxTokens,
        reasoning: undefined,
        signal: deadlineSignal,
        ...proxyFetchOption(selection),
      },
    ),
  );
  if (result.stopReason === "aborted") throw new DOMException("Aborted", "AbortError");
  if (result.stopReason === "error") throw new Error(cleanConnectionError(result.errorMessage, model, selection));
  const text = result.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("")
    .trim();
  if (!text) throw new Error(m.model_no_text());
  return text;
}

export async function testPiConnection(selection: PiSelection, signal?: AbortSignal): Promise<void> {
  if (selection.provider !== "custom" && !selection.apiKey.trim()) throw new Error(m.api_key_required());
  const model = requireModel(selection);
  const result = await withDeadline(signal, TEST_TIMEOUT_MS, m.timeout_connection_test(), (deadlineSignal) =>
    completeSimple(
      model,
      { messages: [{ role: "user", content: "Reply with ok.", timestamp: Date.now() }] },
      {
        apiKey: selection.apiKey || "local",
        maxTokens: 16,
        signal: deadlineSignal,
        ...proxyFetchOption(selection),
      },
    ),
  );
  if (result.stopReason === "aborted") throw new DOMException("Aborted", "AbortError");
  if (result.stopReason === "error") throw new Error(cleanConnectionError(result.errorMessage, model, selection));
}

function cleanConnectionError(
  message: string | undefined,
  model?: { baseUrl?: string },
  selection?: Pick<PiSelection, "proxyURL">,
): string {
  const text = message?.replace(/^Connection error\.:\s*/i, "").trim() ?? "";
  if (/Error in input stream|premature close|terminated/i.test(text)) {
    return m.connection_stream_interrupted();
  }
  if (!text || /NetworkError|Failed to fetch|Load failed|CORS|跨源|状态码 \(null\)/i.test(text)) {
    const proxyURL = selection?.proxyURL?.trim();
    if (proxyURL) {
      return m.connection_proxy_failed({ url: proxyURL });
    }
    const endpoint = model?.baseUrl ? ` ${model.baseUrl}` : getLocale() === "en" ? "this endpoint" : "该接口";
    const origin = typeof window !== "undefined" ? ` ${window.location.origin}` : getLocale() === "en" ? "the current page" : "当前页面";
    return m.connection_cors({ endpoint, origin });
  }
  return text;
}

export async function streamPiText(
  selection: PiSelection,
  system: string,
  prompt: string,
  onText: (chunk: string) => void,
  signal: AbortSignal,
  onThinking?: (chunk: string) => void,
) {
  const model = requireModel(selection);
  const controller = new AbortController();
  let idleTimedOut = false;
  let maxTimedOut = false;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const onParentAbort = () => controller.abort();
  if (signal.aborted) controller.abort();
  else signal.addEventListener("abort", onParentAbort, { once: true });
  const touch = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      idleTimedOut = true;
      controller.abort();
    }, STREAM_IDLE_TIMEOUT_MS);
  };
  const maxTimer = setTimeout(() => {
    maxTimedOut = true;
    controller.abort();
  }, STREAM_MAX_DURATION_MS);
  touch();

  const timeoutMessage = (label: string, ms: number) => timeoutError(label, ms);
  try {
    const stream = streamSimple(
      model,
      { systemPrompt: system, messages: [{ role: "user", content: prompt, timestamp: Date.now() }] },
      {
        apiKey: selection.apiKey || (selection.provider === "custom" ? "local" : undefined),
        reasoning: selection.thinkingLevel === "off" ? undefined : selection.thinkingLevel,
        signal: controller.signal,
        ...proxyFetchOption(selection),
      },
    );
    for await (const event of stream) {
      touch();
      if (event.type === "text_delta") onText(event.delta);
      else if (event.type === "thinking_delta") onThinking?.(event.delta);
      if (event.type === "error") {
        if (maxTimedOut) throw new Error(m.timeout_generation());
        if (idleTimedOut) throw timeoutMessage(m.timeout_model_response(), STREAM_IDLE_TIMEOUT_MS);
        throw new Error(cleanConnectionError(event.error.errorMessage, model, selection));
      }
    }
    if (maxTimedOut) throw new Error(m.timeout_generation());
    if (idleTimedOut) throw timeoutMessage(m.timeout_model_response(), STREAM_IDLE_TIMEOUT_MS);
  } catch (error) {
    if (maxTimedOut) throw new Error(m.timeout_generation());
    if (idleTimedOut) throw timeoutMessage(m.timeout_model_response(), STREAM_IDLE_TIMEOUT_MS);
    throw error;
  } finally {
    clearTimeout(idleTimer);
    clearTimeout(maxTimer);
    signal.removeEventListener("abort", onParentAbort);
  }
}

function requireModel(selection: PiSelection) {
  const model = resolveModel(selection);
  if (!model) throw new Error(m.no_model_selected());
  if (selection.provider === "custom" && !selection.baseURL.trim()) throw new Error(m.custom_provider_needs_url());
  return model;
}

function toPiTools(tools: Record<string, PageTool>) {
  return Object.entries(tools).map(([name, tool]) => ({
    name,
    description: tool.description ?? name,
    parameters: z.toJSONSchema(tool.inputSchema),
  }));
}

function toContext(messages: PageMessage[], frame: ScreenFrame | null = null): Context {
  const system = messages
    .filter((message) => message.role === "system" && message.content)
    .map((message) => message.content)
    .join("\n\n");
  const converted: PiMessage[] = [];
  let lastUserIndex = -1;
  for (const message of messages) {
    if (message.role === "user") lastUserIndex = converted.length;
    if (message.role === "system") continue;
    if (message.role === "user") {
      converted.push({ role: "user", content: message.content ?? "", timestamp: Date.now() });
      continue;
    }
    if (message.role === "tool") {
      converted.push({
        role: "toolResult",
        toolCallId: message.tool_call_id ?? message.name ?? "tool",
        toolName: message.name ?? "tool",
        content: [{ type: "text", text: message.content ?? "" }],
        isError: false,
        timestamp: Date.now(),
      });
      continue;
    }
    converted.push({
      role: "assistant",
      content: (message.tool_calls ?? []).map((call) => ({
        type: "toolCall" as const,
        id: call.id,
        name: call.function.name,
        arguments: parseArgs(call.function.arguments),
      })),
      api: "openai-completions",
      provider: "openai",
      model: "page-agent",
      usage: emptyUsage(),
      stopReason: "toolUse",
      timestamp: Date.now(),
    });
  }
  if (frame && lastUserIndex >= 0) {
    const message = converted[lastUserIndex];
    if (message?.role === "user") {
      const text = typeof message.content === "string" ? message.content : "";
      converted[lastUserIndex] = {
        role: "user",
        content: [
          {
            type: "text",
            text: `${text}\n\n附：当前页面截图。截图用于理解页面布局；精确拖动和点击仍以页面上的元素文本及坐标为准。`,
          },
          { type: "image", data: frame.data, mimeType: frame.mimeType },
        ],
        timestamp: message.timestamp,
      };
    }
  }
  return { systemPrompt: system, messages: converted };
}

function parseArgs(value: string): JsonObject {
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as JsonObject) : {};
  } catch {
    return {};
  }
}

function emptyUsage() {
  return {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 0,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  };
}
