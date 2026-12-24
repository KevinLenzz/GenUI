import type { Spec } from "@json-render/core";

const STORAGE_KEY = "genui.conversation";

export type AssistantKind = "chat" | "generate" | "operate";

export type ConversationMessage = {
  id: string;
  at: string;
  role: "user" | "assistant";
  text: string;
  kind: AssistantKind;
};

export type GenerationRecord = {
  id: string;
  at: string;
  prompt: string;
  specBefore: Spec | null;
  specAfter: Spec | null;
};

export type ConversationSnapshot = {
  messages: ConversationMessage[];
  generations: GenerationRecord[];
};

export type PanelNote = { role: "user" | "assistant"; text: string };

function emptySnapshot(): ConversationSnapshot {
  return { messages: [], generations: [] };
}

function load(): ConversationSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptySnapshot();
    const data = JSON.parse(raw) as Partial<ConversationSnapshot>;
    return {
      messages: Array.isArray(data.messages)
        ? data.messages.filter((message) => message && typeof message.text === "string")
        : [],
      generations: Array.isArray(data.generations)
        ? data.generations.filter((record) => record && typeof record.prompt === "string")
        : [],
    };
  } catch {
    return emptySnapshot();
  }
}

function copy<T>(value: T): T {
  return structuredClone(value);
}

const initial = load();

class ConversationStore {
  messages = $state.raw<ConversationMessage[]>(initial.messages);
  generations = $state.raw<GenerationRecord[]>(initial.generations);

  #persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshot()));
    } catch (error) {
      console.warn("Could not persist conversation context", error);
    }
  }

  snapshot(): ConversationSnapshot {
    return {
      messages: this.messages.map((message) => ({ ...message })),
      generations: this.generations.map((record) => ({
        ...record,
        specBefore: record.specBefore ? copy(record.specBefore) : null,
        specAfter: record.specAfter ? copy(record.specAfter) : null,
      })),
    };
  }

  restore(snapshot: ConversationSnapshot | null | undefined) {
    const next = snapshot ?? emptySnapshot();
    this.messages = Array.isArray(next.messages) ? copy(next.messages) : [];
    this.generations = Array.isArray(next.generations) ? copy(next.generations) : [];
    this.#persist();
  }

  clear() {
    this.messages = [];
    this.generations = [];
    this.#persist();
  }

  addExchange(userText: string, assistantText: string, kind: AssistantKind) {
    const at = new Date().toLocaleString();
    const user: ConversationMessage = {
      id: crypto.randomUUID(),
      at,
      role: "user",
      text: userText,
      kind,
    };
    const assistant: ConversationMessage = {
      id: crypto.randomUUID(),
      at,
      role: "assistant",
      text: assistantText,
      kind,
    };
    this.messages = [...this.messages, user, assistant];
    this.#persist();
  }

  addRecord(text: string, kind: AssistantKind = "operate"): string {
    const at = new Date().toLocaleString();
    const record: ConversationMessage = {
      id: crypto.randomUUID(),
      at,
      role: "assistant",
      text,
      kind,
    };
    this.messages = [...this.messages, record];
    this.#persist();
    return record.id;
  }

  removeRecord(id: string): boolean {
    if (!id) return false;
    const next = this.messages.filter((message) => message.id !== id);
    if (next.length === this.messages.length) return false;
    this.messages = next;
    this.#persist();
    return true;
  }

  recordGeneration(prompt: string, specBefore: Spec | null, specAfter: Spec, assistantText: string) {
    const at = new Date().toLocaleString();
    const user: ConversationMessage = {
      id: crypto.randomUUID(),
      at,
      role: "user",
      text: prompt,
      kind: "generate",
    };
    const assistant: ConversationMessage = {
      id: crypto.randomUUID(),
      at,
      role: "assistant",
      text: assistantText,
      kind: "generate",
    };
    const record: GenerationRecord = {
      id: crypto.randomUUID(),
      at,
      prompt,
      specBefore: specBefore ? copy(specBefore) : null,
      specAfter: copy(specAfter),
    };
    this.messages = [...this.messages, user, assistant];
    this.generations = [...this.generations, record];
    this.#persist();
  }

  lastGeneration(): GenerationRecord | null {
    return this.generations[this.generations.length - 1] ?? null;
  }

  popGeneration() {
    this.generations = this.generations.slice(0, -1);
    this.#persist();
  }

  toPrompt(limit = 16): string {
    const recent = this.messages.slice(-limit);
    return recent
      .map((message) => `${message.role === "user" ? "用户" : "助手"}：${message.text}`)
      .join("\n")
      .slice(-6000);
  }

  toPanelNotes(): PanelNote[] {
    return this.messages.map((message) => ({ role: message.role, text: message.text }));
  }
}

export const conversation = new ConversationStore();
