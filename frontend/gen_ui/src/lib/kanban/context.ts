import type { ComponentRegistry } from "@json-render/svelte";
import { getContext, setContext } from "svelte";

const KEY = Symbol("kanban-registry");

export function setKanbanRegistry(registry: ComponentRegistry) {
  setContext(KEY, registry);
}

export function getKanbanRegistry(): ComponentRegistry {
  const registry = getContext<ComponentRegistry>(KEY);
  if (!registry) throw new Error("看板注册表尚未初始化");
  return registry;
}
