import { getSupportedThinkingLevels, type Model } from "@earendil-works/pi-ai";
import { builtinProviders, getBuiltinModel, getBuiltinModels } from "@earendil-works/pi-ai/providers/all";

export const THINKING_LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];

export type PiSelection = {
  provider: string;
  model: string;
  apiKey: string;
  baseURL: string;
  thinkingLevel: ThinkingLevel;
  proxyURL: string;
};

const apiKeyProviders = builtinProviders()
  .filter((provider) => {
    const auth = provider.auth as {
      apiKey?: { name?: string };
      oauth?: { isSubscription?: boolean };
    };
    if (!auth.apiKey || !provider.baseUrl || provider.getModels().length === 0) return false;
    // Subscription OAuth providers that do not expose a normal "API key" auth are not usable here.
    if (auth.oauth?.isSubscription && !/api key/i.test(auth.apiKey.name ?? "")) return false;
    return true;
  })
  .map((provider) => provider.id);

export function listProviders(): string[] {
  return ["custom", ...apiKeyProviders];
}

export function listModels(provider: string): string[] {
  if (provider === "custom") return [];
  try {
    return getBuiltinModels(provider as never).map((model) => model.id);
  } catch {
    return [];
  }
}

export function listThinkingLevels(selection: Pick<PiSelection, "provider" | "model" | "baseURL">): ThinkingLevel[] {
  const model = resolveModel(selection);
  if (!model) return ["off"];
  const supported = getSupportedThinkingLevels(model);
  const levels = supported.length > 0 ? supported : ["off"];
  return levels.filter((level): level is ThinkingLevel =>
    (THINKING_LEVELS as readonly string[]).includes(level),
  );
}

export function resolveModel(selection: Pick<PiSelection, "provider" | "model" | "baseURL">): Model<string> | null {
  if (!selection.model.trim()) return null;
  if (selection.provider === "custom") {
    return {
      id: selection.model.trim(),
      name: selection.model.trim(),
      api: "openai-completions",
      provider: "openai",
      baseUrl: selection.baseURL.trim().replace(/\/$/, ""),
      input: ["text", "image"],
      reasoning: true,
      contextWindow: 128000,
      maxTokens: 8192,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    };
  }
  try {
    return getBuiltinModel(selection.provider as never, selection.model as never);
  } catch {
    return null;
  }
}
