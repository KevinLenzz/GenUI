const STORAGE_KEY = "genui.shared-data";
const MAX_KEY_LENGTH = 120;
const MAX_JSON_SIZE = 200_000;
const MAX_DEPTH = 20;
const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isValidJson(value: unknown, depth = 0): boolean {
  if (depth > MAX_DEPTH) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every((item) => isValidJson(item, depth + 1));
  if (isPlainObject(value)) {
    return Object.entries(value).every(([key, item]) => {
      if (BLOCKED_KEYS.has(key)) return false;
      return isValidJson(item, depth + 1);
    });
  }
  return false;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function load(): Record<string, JsonValue> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainObject(parsed) || JSON.stringify(parsed).length > MAX_JSON_SIZE) return {};
    return isValidJson(parsed) ? (parsed as Record<string, JsonValue>) : {};
  } catch {
    return {};
  }
}

function parseSharedPath(path: unknown): string[] | null {
  if (typeof path !== "string" || !path || path.length > MAX_KEY_LENGTH) return null;
  const segments = path.startsWith("/")
    ? path
        .slice(1)
        .split("/")
        .map((segment) => segment.replace(/~1/g, "/").replace(/~0/g, "~"))
    : [path];
  if (!segments.length || segments.some((segment) => !segment || BLOCKED_KEYS.has(segment))) return null;
  return segments;
}

export function readSharedPath(data: Record<string, unknown>, path: unknown): unknown {
  const segments = parseSharedPath(path);
  if (!segments) return undefined;
  let current: unknown = data;
  for (const segment of segments) {
    if (Array.isArray(current)) {
      const index = Number(segment);
      if (!Number.isInteger(index) || index < 0 || index >= current.length) return undefined;
      current = current[index];
      continue;
    }
    if (isPlainObject(current) && Object.prototype.hasOwnProperty.call(current, segment)) {
      current = current[segment];
      continue;
    }
    return undefined;
  }
  return current;
}

function setSharedPath(
  base: Record<string, JsonValue>,
  path: unknown,
  value: JsonValue,
): { ok: true; data: Record<string, JsonValue> } | { ok: false; error: string } {
  const segments = parseSharedPath(path);
  if (!segments) return { ok: false, error: "共享数据 key 必须是非空字符串且不能包含危险字段" };
  const next = clone(base) as Record<string, JsonValue>;
  let current: Record<string, JsonValue> = next;
  for (let index = 0; index < segments.length - 1; index += 1) {
    const segment = segments[index];
    const existing = current[segment];
    if (isPlainObject(existing)) {
      current = existing as Record<string, JsonValue>;
    } else {
      const child: Record<string, JsonValue> = {};
      current[segment] = child;
      current = child;
    }
  }
  current[segments[segments.length - 1]] = value;
  return { ok: true, data: next };
}

class SharedDataStore {
  data = $state.raw<Record<string, JsonValue>>(load());

  #persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch (error) {
      console.warn("Could not persist shared data", error);
    }
  }

  #validateTotal(next: Record<string, JsonValue>): string | null {
    if (!isValidJson(next)) return "共享数据只能包含有限数字、字符串、布尔值、数组、对象或 null";
    try {
      if (JSON.stringify(next).length > MAX_JSON_SIZE) return "共享数据总量过大";
    } catch {
      return "共享数据无法序列化";
    }
    return null;
  }

  setValue(key: unknown, value: unknown): string | null {
    if (!isValidJson(value)) return "共享数据值必须是合法 JSON 数据";
    const result = setSharedPath(this.data, key, clone(value) as JsonValue);
    if (!result.ok) return result.error;
    const error = this.#validateTotal(result.data);
    if (error) return error;
    this.data = result.data;
    this.#persist();
    return null;
  }

  patch(patch: unknown): string | null {
    if (!isPlainObject(patch)) return "patchShared 需要对象";
    let next = clone(this.data) as Record<string, JsonValue>;
    for (const [key, value] of Object.entries(patch)) {
      if (!isValidJson(value)) return `共享数据 ${key} 必须是合法 JSON 数据`;
      const result = setSharedPath(next, key, clone(value) as JsonValue);
      if (!result.ok) return result.error;
      next = result.data;
    }
    const error = this.#validateTotal(next);
    if (error) return error;
    this.data = next;
    this.#persist();
    return null;
  }

  clear() {
    this.data = {};
    this.#persist();
  }

  snapshot(): Record<string, JsonValue> {
    return clone(this.data);
  }

  restore(snapshot: Record<string, JsonValue> | null | undefined) {
    const next = snapshot && isPlainObject(snapshot) ? (clone(snapshot) as Record<string, JsonValue>) : {};
    if (this.#validateTotal(next)) return;
    this.data = next;
    this.#persist();
  }
}

export const sharedData = new SharedDataStore();
