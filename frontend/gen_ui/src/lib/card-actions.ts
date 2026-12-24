import type { Spec } from "@json-render/core";
import { m } from "$lib/paraglide/messages.js";
import { conversation } from "./conversation.svelte";
import { kanban, type HiddenCardState } from "./llm-store.svelte";

function textOf(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function truncate(value: string, max = 48): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function optionTitle(option: unknown): string {
  if (!option || typeof option !== "object" || Array.isArray(option)) return "";
  const record = option as Record<string, unknown>;
  const title = record.title;
  if (typeof title === "string") return textOf(title);
  if (title && typeof title === "object" && !Array.isArray(title)) {
    const text = (title as Record<string, unknown>).text;
    if (typeof text === "string") return textOf(text);
  }
  const series = record.series;
  if (Array.isArray(series) && series.length) {
    const first = series[0];
    if (first && typeof first === "object" && !Array.isArray(first)) {
      const name = (first as Record<string, unknown>).name;
      if (typeof name === "string") return textOf(name);
    }
  }
  return "";
}

function htmlHeading(html: unknown): string {
  if (typeof html !== "string") return "";
  const match = html.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i);
  if (!match) return "";
  return textOf(match[1].replace(/<[^>]+>/g, " "));
}

export function cardDisplayName(spec: Spec | null, cardId: string): string {
  const card = spec?.elements?.[cardId];
  if (!card) return m.card_unnamed();
  const cardProps = card.props ?? {};
  const explicit = textOf(cardProps.title);
  if (explicit) return truncate(explicit);

  for (const childId of card.children ?? []) {
    const body = spec?.elements?.[childId];
    if (!body) continue;
    const props = body.props ?? {};
    const propTitle = textOf(props.title);
    if (propTitle) return truncate(propTitle);

    if (body.type === "KpiCard") {
      const label = textOf(props.label);
      if (label) return truncate(label);
    } else if (body.type === "TextBlock") {
      const text = textOf(props.text).replace(/^#{1,6}\s*/, "");
      if (text) return truncate(text);
    } else if (body.type === "Table") {
      const columns = Array.isArray(props.columns) ? props.columns : [];
      const first = textOf(columns[0]);
      return truncate(first || m.card_fallback_table());
    } else if (body.type === "EChart") {
      return truncate(optionTitle(props.option) || m.card_fallback_chart());
    } else if (body.type === "AdvancedChart") {
      return truncate(htmlHeading(props.html) || m.card_fallback_chart());
    } else if (body.type === "AdvancedTable") {
      return truncate(htmlHeading(props.html) || m.card_fallback_table());
    } else if (body.type === "FlowCanvas") {
      return m.card_fallback_canvas();
    }
  }
  return m.card_unnamed();
}

export function closeCard(cardId: string): string | null {
  if (kanban.streaming) return null;
  const spec = kanban.spec;
  if (!spec) return null;
  const name = cardDisplayName(spec, cardId);
  if (!kanban.removeCard(cardId)) return null;
  const record = m.card_closed_record({ name });
  conversation.addRecord(record, "operate");
  return record;
}

export function hideCard(cardId: string, width: number, height: number): string | null {
  if (kanban.streaming) return null;
  const spec = kanban.spec;
  if (!spec || !spec.elements[cardId] || kanban.hiddenCards[cardId]) return null;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  const name = cardDisplayName(spec, cardId);
  const recordId = conversation.addRecord(m.card_hidden_record({ name }), "operate");
  kanban.setHiddenCard(cardId, { width, height, recordId });
  return recordId;
}

export function unhideCard(cardId: string): HiddenCardState | null {
  if (kanban.streaming) return null;
  const hidden = kanban.hiddenCards[cardId];
  if (!hidden) return null;
  conversation.removeRecord(hidden.recordId);
  return kanban.restoreHiddenCard(cardId);
}
