<script lang="ts">
  import { tick } from "svelte";
  import type { Spec } from "@json-render/core";
  import { Renderer } from "@json-render/svelte";
  import { onDestroy } from "svelte";
  import { getKanbanRegistry } from "./context";
  import { CARD_GAP, HIDDEN_CARD_SIZE, MIN_CARD_HEIGHT, MIN_CARD_WIDTH, colSpanOf, columnsOf, responsiveColumns } from "./layout";
  import { kanban } from "../llm-store.svelte";
  import { cardDisplayName, closeCard, hideCard, unhideCard } from "../card-actions";
  import { m } from "$lib/paraglide/messages.js";

  type DragState = {
    id: string;
    pointerId: number;
    handle: HTMLElement;
    originalOrder: string[];
    currentOrder: string[];
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
    startRect: DOMRect;
  };

  let { element }: { element: { props: { columns: 1 | 2 | 3 | 4 | null }; children?: string[] } } = $props();
  const registry = getKanbanRegistry();
  const board = $derived(kanban.preview ?? kanban.spec);

  let gridEl: HTMLDivElement | undefined = $state();
  // Cards stay in this stable DOM order; CSS `order` handles the visible/persisted order so iframes never move in the DOM.
  let stableIds = $state<string[]>([...(element.children ?? [])]);
  let draggingId = $state<string | null>(null);
  let previewOrder = $state<string[]>([]);
  let dragX = $state(0);
  let dragY = $state(0);
  let dragState: DragState | null = null;
  type ResizeState = {
    id: string;
    pointerId: number;
    handle: HTMLElement;
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
  };
  let resizeState: ResizeState | null = null;
  let liveResize = $state<{ id: string; width: number; height: number } | null>(null);
  type CardTransition = {
    id: string;
    kind: "hiding" | "unhiding";
    phase: "fading" | "shrink" | "pre" | "expanding";
    width: number;
    height: number;
  };
  let cardTransition = $state<CardTransition | null>(null);
  let transitionToken = 0;
  const transitionAnimations = new Set<Animation>();
  let gridWidth = $state(0);
  let orderUpdateToken = 0;
  const slotAnimations = new Map<string, Animation>();
  const REORDER_ANIMATION_MS = 160;
  const REORDER_EASING = "cubic-bezier(0.2, 0, 0, 1)";
  const HIDE_FADE_MS = 170;
  const HIDE_SHRINK_MS = 240;
  const UNHIDE_EXPAND_MS = 280;
  const UNHIDE_CONTENT_FADE_MS = 190;
  const UNHIDE_BUTTON_FADE_MS = 110;
  // The pointer must be at least this much closer (in CSS pixels) to a neighbor's layout cell than
  // to the dragged card's current cell before reordering. This creates a dead zone around boundaries
  // so slow drags near an edge do not flip back and forth.
  const REORDER_HYSTERESIS = 12;

  function prefersReducedMotion() {
    return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  }

  function trackTransitionAnimation(animation: Animation) {
    transitionAnimations.add(animation);
    animation.finished
      .then(() => transitionAnimations.delete(animation))
      .catch(() => transitionAnimations.delete(animation));
    return animation;
  }

  function cancelTransitionAnimations() {
    for (const animation of transitionAnimations) {
      try {
        animation.cancel();
      } catch {
        // Ignore animations already removed by the browser.
      }
    }
    transitionAnimations.clear();
  }

  async function waitAnimation(animation: Animation | null | undefined) {
    if (!animation) return;
    await animation.finished.catch(() => {});
  }

  function cancelAnimationsExcept(exceptId?: string) {
    for (const [id, animation] of slotAnimations) {
      if (id === exceptId) continue;
      animation.cancel();
      slotAnimations.delete(id);
    }
  }

  function cancelAllSlotAnimations() {
    for (const animation of slotAnimations.values()) animation.cancel();
    slotAnimations.clear();
  }

  function trackAnimation(id: string, animation: Animation) {
    slotAnimations.set(id, animation);
    animation.finished
      .then(() => {
        if (slotAnimations.get(id) === animation) slotAnimations.delete(id);
      })
      .catch(() => {});
  }

  function captureSlotRects(exceptId?: string) {
    const rects = new Map<string, { left: number; top: number }>();
    if (!gridEl) return rects;
    for (const child of Array.from(gridEl.children)) {
      const slot = child as HTMLElement;
      const id = slot.dataset.cardSlot;
      if (!id || id === exceptId) continue;
      const rect = slot.getBoundingClientRect();
      rects.set(id, { left: rect.left, top: rect.top });
    }
    return rects;
  }

  function animateLayoutChange(
    before: Map<string, { left: number; top: number }>,
    exceptId?: string,
  ) {
    if (prefersReducedMotion()) {
      cancelAnimationsExcept(exceptId);
      return;
    }
    // Cancel any previous FLIP animation; its current visual position was already captured in `before`.
    cancelAnimationsExcept(exceptId);
    for (const [id, old] of before) {
      if (id === exceptId) continue;
      const slot = getSlot(id);
      if (!slot) continue;
      const next = slot.getBoundingClientRect();
      const dx = old.left - next.left;
      const dy = old.top - next.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      const animation = slot.animate(
        [
          { transform: `translate3d(${dx}px, ${dy}px, 0)` },
          { transform: "translate3d(0, 0, 0)" },
        ],
        { duration: REORDER_ANIMATION_MS, easing: REORDER_EASING },
      );
      trackAnimation(id, animation);
    }
  }

  const configuredColumns = $derived(columnsOf(element.props.columns));
  const effectiveColumns = $derived(responsiveColumns(configuredColumns, gridWidth));
  const resizingId = $derived(liveResize?.id ?? null);
  const specOrder = $derived((element.children ?? []).filter((id) => Boolean(board?.elements[id])));
  const visualOrder = $derived(draggingId ? previewOrder : specOrder);

  function isHiddenCard(id: string) {
    return Boolean(board?.elements[id] && kanban.hiddenCards[id]);
  }

  function transitionFor(id: string) {
    return cardTransition?.id === id ? cardTransition : null;
  }

  function isHidingTransition(id: string) {
    return transitionFor(id)?.kind === "hiding";
  }

  function cardSizeFor(id: string) {
    if (liveResize?.id === id) return liveResize;
    return kanban.cardSizes[id];
  }

  function fixedContentSize(id: string): { width: number; height: number } | null {
    const transition = transitionFor(id);
    if (transition) return { width: transition.width, height: transition.height };
    if (isHiddenCard(id)) {
      const hidden = kanban.hiddenCards[id];
      if (hidden) return { width: hidden.width, height: hidden.height };
    }
    return null;
  }

  function contentOpacityHidden(id: string) {
    const transition = transitionFor(id);
    if (transition) {
      if (transition.kind === "hiding") return false;
      return transition.phase === "pre";
    }
    return isHiddenCard(id);
  }

  function contentIsInactive(id: string) {
    return Boolean(isHiddenCard(id) || transitionFor(id));
  }

  function showHiddenButton(id: string) {
    return Boolean(isHiddenCard(id) || transitionFor(id));
  }

  function hiddenButtonFaded(id: string) {
    const transition = transitionFor(id);
    if (!transition) return false;
    if (transition.kind === "hiding") return true;
    return transition.phase === "expanding";
  }

  function contentWrapperClass(id: string) {
    const fixed = fixedContentSize(id);
    return `genui-card-render min-w-0 ${
      fixed ? "absolute left-0 top-0 z-10" : "relative z-10 h-full w-full"
    } ${contentOpacityHidden(id) ? "opacity-0" : ""} ${
      contentIsInactive(id) ? "pointer-events-none" : ""
    } ${isHiddenCard(id) && !transitionFor(id) ? "invisible" : ""}`;
  }

  function contentWrapperWidth(id: string): string | undefined {
    const fixed = fixedContentSize(id);
    return fixed ? `${fixed.width}px` : undefined;
  }

  function contentWrapperHeight(id: string): string | undefined {
    const fixed = fixedContentSize(id);
    return fixed ? `${fixed.height}px` : undefined;
  }

  function maxCardWidth() {
    return gridEl?.clientWidth || gridWidth || 0;
  }

  function defaultCardWidth(colSpanValue: unknown) {
    if (gridWidth <= 0) return null;
    const cols = effectiveColumns;
    const spanValue = colSpanOf(colSpanValue);
    const span = spanValue === "full" ? cols : Math.min(cols, Number(spanValue) || 1);
    const colWidth = (gridWidth - CARD_GAP * (cols - 1)) / cols;
    return Math.max(0, colWidth * span + CARD_GAP * (span - 1));
  }

  function cardWidthStyle(id: string, colSpanValue: unknown): string {
    const maxWidth = maxCardWidth();
    if (isHidingTransition(id) && cardTransition) return `${cardTransition.width}px`;
    if (isHiddenCard(id)) {
      const size = maxWidth > 0 ? Math.min(HIDDEN_CARD_SIZE, maxWidth) : HIDDEN_CARD_SIZE;
      return `${size}px`;
    }
    if (maxWidth <= 0) return "100%";
    const custom = cardSizeFor(id);
    if (custom) {
      const minWidth = Math.min(MIN_CARD_WIDTH, maxWidth);
      const width = Math.min(maxWidth, Math.max(minWidth, custom.width));
      return `${width}px`;
    }
    const defaultWidth = defaultCardWidth(colSpanValue);
    return defaultWidth == null ? "100%" : `${defaultWidth}px`;
  }

  function cardHeightStyle(id: string): string | undefined {
    if (isHidingTransition(id) && cardTransition) return `${cardTransition.height}px`;
    if (isHiddenCard(id)) return `${HIDDEN_CARD_SIZE}px`;
    const custom = cardSizeFor(id);
    if (!custom) return undefined;
    return `${Math.max(MIN_CARD_HEIGHT, custom.height)}px`;
  }

  const renderSlots = $derived.by(() => {
    const spec = board;
    if (!spec) return [];
    const ids = stableIds.filter((id) => Boolean(spec.elements[id]));
    return ids.map((id) => ({
      id,
      spec: { root: id, elements: spec.elements, state: spec.state } satisfies Spec,
      props: spec.elements[id].props ?? {},
    }));
  });

  $effect(() => {
    const ids = specOrder;
    const present = new Set(ids);
    const next = stableIds.filter((id) => present.has(id));
    const known = new Set(next);
    for (const id of ids) {
      if (!known.has(id)) {
        next.push(id);
        known.add(id);
      }
    }
    if (next.length !== stableIds.length || next.some((id, index) => id !== stableIds[index])) {
      stableIds = next;
    }
  });

  function getSlot(id: string): HTMLElement | undefined {
    if (!gridEl) return undefined;
    for (const child of Array.from(gridEl.children)) {
      const el = child as HTMLElement;
      if (el.dataset.cardSlot === id) return el;
    }
    return undefined;
  }

  function gridKey(): string | null {
    const spec = kanban.spec;
    if (!spec) return null;
    const ids = new Set(element.children ?? []);
    for (const [key, entry] of Object.entries(spec.elements)) {
      if (entry.type !== "DashboardGrid" || !entry.children) continue;
      if (entry.children.length === ids.size && entry.children.every((id) => ids.has(id))) return key;
    }
    return null;
  }

  function sameOrder(a: string[], b: string[]) {
    return a.length === b.length && a.every((id, index) => id === b[index]);
  }

  // FLIP animations move neighbors with transforms. Hit-testing must use their untransformed grid
  // layout rects, otherwise an animating card sliding out from under the pointer re-triggers a
  // reorder and the grid visibly twitches.
  function layoutRectOf(slot: HTMLElement): DOMRect {
    const rect = slot.getBoundingClientRect();
    const transform = getComputedStyle(slot).transform;
    if (!transform || transform === "none") return rect;
    try {
      const matrix = new DOMMatrixReadOnly(transform);
      return new DOMRect(rect.left - matrix.m41, rect.top - matrix.m42, rect.width, rect.height);
    } catch {
      return rect;
    }
  }

  function distanceToRect(x: number, y: number, rect: DOMRect): number {
    const dx = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
    const dy = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
    return Math.hypot(dx, dy);
  }

  function gridLayoutBounds(): { left: number; top: number; right: number; bottom: number } | null {
    if (!gridEl) return null;
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const child of Array.from(gridEl.children)) {
      const slot = child as HTMLElement;
      if (!slot.dataset.cardSlot) continue;
      const rect = layoutRectOf(slot);
      left = Math.min(left, rect.left);
      top = Math.min(top, rect.top);
      right = Math.max(right, rect.right);
      bottom = Math.max(bottom, rect.bottom);
    }
    if (!Number.isFinite(left)) return null;
    return { left, top, right, bottom };
  }

  function clamp(value: number, min: number, max: number) {
    return Math.min(Math.max(value, min), max);
  }

  function pointerTargetOrder(state: DragState, clientX: number, clientY: number): string[] {
    const draggedSlot = getSlot(state.id);
    const bounds = gridLayoutBounds();
    if (!draggedSlot || !bounds) return state.currentOrder;

    // Clamp the pointer into the grid's layout bounds so dragging around the outside of the grid
    // (past cards, above/below a row, or around a 2D grid) still resolves to the nearest row/column
    // instead of requiring the pointer to be inside a card's rectangle.
    const px = clamp(clientX, bounds.left, bounds.right);
    const py = clamp(clientY, bounds.top, bounds.bottom);
    const draggedDistance = distanceToRect(px, py, layoutRectOf(draggedSlot));

    let targetId: string | null = null;
    let targetDistance = Infinity;
    for (const id of state.currentOrder) {
      if (id === state.id) continue;
      const slot = getSlot(id);
      if (!slot) continue;
      const distance = distanceToRect(px, py, layoutRectOf(slot));
      if (distance < targetDistance) {
        targetDistance = distance;
        targetId = id;
      }
    }
    if (!targetId) return state.currentOrder;
    if (targetDistance + REORDER_HYSTERESIS >= draggedDistance) return state.currentOrder;

    const withoutDragged = state.currentOrder.filter((itemId) => itemId !== state.id);
    const targetIndex = Math.min(state.currentOrder.indexOf(targetId), withoutDragged.length);
    const next = [...withoutDragged];
    next.splice(targetIndex, 0, state.id);
    return next;
  }

  async function onDragPointerMove(event: PointerEvent) {
    const state = dragState;
    if (!state || event.pointerId !== state.pointerId) return;
    event.preventDefault();
    state.currentX = event.clientX;
    state.currentY = event.clientY;

    const slot = getSlot(state.id);
    if (!slot) return;
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    const rect = slot.getBoundingClientRect();
    const baseLeft = rect.left - dragX;
    const baseTop = rect.top - dragY;
    dragX = state.startRect.left + dx - baseLeft;
    dragY = state.startRect.top + dy - baseTop;

    const nextOrder = pointerTargetOrder(state, event.clientX, event.clientY);
    if (!sameOrder(nextOrder, state.currentOrder)) {
      const token = ++orderUpdateToken;
      const before = captureSlotRects(state.id);
      state.currentOrder = nextOrder;
      previewOrder = nextOrder;
      await tick();
      if (dragState !== state || token !== orderUpdateToken) return;
      animateLayoutChange(before, state.id);
      const updatedSlot = getSlot(state.id);
      if (!updatedSlot) return;
      const updatedRect = updatedSlot.getBoundingClientRect();
      const updatedBaseLeft = updatedRect.left - dragX;
      const updatedBaseTop = updatedRect.top - dragY;
      dragX = state.startRect.left + (state.currentX - state.startX) - updatedBaseLeft;
      dragY = state.startRect.top + (state.currentY - state.startY) - updatedBaseTop;
    }
  }

  function removeDragListeners(state: DragState) {
    window.removeEventListener("pointermove", onDragPointerMove);
    window.removeEventListener("pointerup", onDragPointerUp);
    window.removeEventListener("pointercancel", onDragPointerCancel);
    window.removeEventListener("keydown", onDragKeyDown);
    try {
      if (state.handle.hasPointerCapture?.(state.pointerId)) state.handle.releasePointerCapture(state.pointerId);
    } catch {
      // Synthetic pointer events (for example PageAgent drag_element) have no active pointer capture.
    }
  }

  function finishDrag(commit: boolean) {
    const state = dragState;
    if (!state) return;
    dragState = null;
    orderUpdateToken += 1;
    removeDragListeners(state);

    const finalOrder = commit ? state.currentOrder : state.originalOrder;
    const key = gridKey();
    const changed = !sameOrder(finalOrder, specOrder);
    const slot = getSlot(state.id);
    const fromTransform = `translate3d(${dragX}px, ${dragY}px, 0)`;
    const before = commit ? null : captureSlotRects();

    draggingId = null;
    dragX = 0;
    dragY = 0;
    previewOrder = [];
    if (commit && key && changed) kanban.reorderChildren(key, finalOrder);
    if (commit) {
      if (slot && typeof slot.animate === "function" && !prefersReducedMotion()) {
        const animation = slot.animate(
          [{ transform: fromTransform }, { transform: "translate3d(0, 0, 0)" }],
          { duration: 170, easing: REORDER_EASING },
        );
        trackAnimation(state.id, animation);
      }
    } else if (before) {
      void tick().then(() => animateLayoutChange(before));
    }
  }

  function onDragPointerUp(event: PointerEvent) {
    if (!dragState || event.pointerId !== dragState.pointerId) return;
    finishDrag(true);
  }

  function onDragPointerCancel(event: PointerEvent) {
    if (!dragState || event.pointerId !== dragState.pointerId) return;
    finishDrag(false);
  }

  function onDragKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && dragState) {
      event.preventDefault();
      finishDrag(false);
    }
  }

  function startDrag(event: PointerEvent, handle: HTMLElement, slot: HTMLElement, id: string) {
    const order = [...specOrder];
    if (!order.includes(id) || order.length < 2) return;
    const running = slotAnimations.get(id);
    if (running) {
      running.cancel();
      slotAnimations.delete(id);
    }
    const state: DragState = {
      id,
      pointerId: event.pointerId,
      handle,
      originalOrder: order,
      currentOrder: order,
      startX: event.clientX,
      startY: event.clientY,
      currentX: event.clientX,
      currentY: event.clientY,
      startRect: slot.getBoundingClientRect(),
    };
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events have no active pointer capture; window listeners still handle the drag.
    }
    dragState = state;
    previewOrder = order;
    draggingId = id;
    dragX = 0;
    dragY = 0;
    window.addEventListener("pointermove", onDragPointerMove, { passive: false });
    window.addEventListener("pointerup", onDragPointerUp);
    window.addEventListener("pointercancel", onDragPointerCancel);
    window.addEventListener("keydown", onDragKeyDown);
  }

  function removeResizeListeners(state: ResizeState) {
    window.removeEventListener("pointermove", onResizePointerMove);
    window.removeEventListener("pointerup", onResizePointerUp);
    window.removeEventListener("pointercancel", onResizePointerCancel);
    window.removeEventListener("keydown", onResizeKeyDown);
    try {
      if (state.handle.hasPointerCapture?.(state.pointerId)) state.handle.releasePointerCapture(state.pointerId);
    } catch {
      // Synthetic pointer events may not have pointer capture.
    }
  }

  function onResizePointerMove(event: PointerEvent) {
    const state = resizeState;
    if (!state || event.pointerId !== state.pointerId) return;
    event.preventDefault();
    const maxWidth = Math.max(1, maxCardWidth());
    const minWidth = Math.min(MIN_CARD_WIDTH, maxWidth);
    const width = clamp(state.startWidth + (event.clientX - state.startX), minWidth, maxWidth);
    const height = Math.max(MIN_CARD_HEIGHT, state.startHeight + (event.clientY - state.startY));
    liveResize = { id: state.id, width, height };
  }

  function finishResize(commit: boolean) {
    const state = resizeState;
    if (!state) return;
    const finalSize = liveResize?.id === state.id ? liveResize : null;
    resizeState = null;
    removeResizeListeners(state);
    liveResize = null;
    if (commit && finalSize) {
      const maxWidth = Math.max(1, maxCardWidth());
      const minWidth = Math.min(MIN_CARD_WIDTH, maxWidth);
      kanban.setCardSize(
        state.id,
        clamp(finalSize.width, minWidth, maxWidth),
        Math.max(MIN_CARD_HEIGHT, finalSize.height),
      );
    }
  }

  function onResizePointerUp(event: PointerEvent) {
    if (!resizeState || event.pointerId !== resizeState.pointerId) return;
    finishResize(true);
  }

  function onResizePointerCancel(event: PointerEvent) {
    if (!resizeState || event.pointerId !== resizeState.pointerId) return;
    finishResize(false);
  }

  function onResizeKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && resizeState) {
      event.preventDefault();
      finishResize(false);
    }
  }

  function startResize(event: PointerEvent, handle: HTMLElement, slot: HTMLElement, id: string) {
    const rect = slot.getBoundingClientRect();
    const maxWidth = maxCardWidth();
    const startWidth = maxWidth > 0 ? Math.min(rect.width, maxWidth) : rect.width;
    const state: ResizeState = {
      id,
      pointerId: event.pointerId,
      handle,
      startX: event.clientX,
      startY: event.clientY,
      startWidth,
      startHeight: rect.height,
    };
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events may not have pointer capture.
    }
    resizeState = state;
    liveResize = { id, width: startWidth, height: rect.height };
    window.addEventListener("pointermove", onResizePointerMove, { passive: false });
    window.addEventListener("pointerup", onResizePointerUp);
    window.addEventListener("pointercancel", onResizePointerCancel);
    window.addEventListener("keydown", onResizeKeyDown);
  }

  function onGridPointerDown(event: PointerEvent) {
    if (kanban.streaming || dragState || resizeState || cardTransition) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as Element | null;
    const resizeHandle = target?.closest<HTMLElement>("[data-card-resize-handle]");
    if (resizeHandle) {
      const resizeSlot = resizeHandle.closest<HTMLElement>("[data-card-slot]");
      const resizeId = resizeSlot?.dataset.cardSlot;
      if (!resizeSlot || !resizeId) return;
      event.preventDefault();
      event.stopPropagation();
      startResize(event, resizeHandle, resizeSlot, resizeId);
      return;
    }
    const handle = target?.closest<HTMLElement>("[data-card-drag-handle]");
    if (!handle) return;
    const slot = handle.closest<HTMLElement>("[data-card-slot]");
    const id = slot?.dataset.cardSlot;
    if (!slot || !id) return;
    event.preventDefault();
    event.stopPropagation();
    startDrag(event, handle, slot, id);
  }

  async function hideCardWithAnimation(id: string, slot: HTMLElement) {
    if (cardTransition || kanban.streaming || dragState || resizeState) return;
    const rect = slot.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const token = ++transitionToken;
    cancelTransitionAnimations();
    if (prefersReducedMotion()) {
      hideCard(id, rect.width, rect.height);
      return;
    }
    cardTransition = {
      id,
      kind: "hiding",
      phase: "fading",
      width: rect.width,
      height: rect.height,
    };
    const recorded = hideCard(id, rect.width, rect.height);
    if (!recorded) {
      cardTransition = null;
      return;
    }
    await tick();
    if (token !== transitionToken) return;
    let nextSlot = getSlot(id);
    let wrapper = nextSlot?.querySelector<HTMLElement>(".genui-card-render");
    if (!nextSlot || !wrapper) {
      cardTransition = null;
      return;
    }
    const fade = trackTransitionAnimation(
      wrapper.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: HIDE_FADE_MS,
        easing: "ease-out",
        fill: "both",
      }),
    );
    await waitAnimation(fade);
    if (token !== transitionToken) {
      fade.cancel();
      return;
    }
    cardTransition = { id, kind: "hiding", phase: "shrink", width: rect.width, height: rect.height };
    await tick();
    if (token !== transitionToken) {
      fade.cancel();
      return;
    }
    nextSlot = getSlot(id);
    if (!nextSlot) {
      cardTransition = null;
      fade.cancel();
      return;
    }
    const ghost = nextSlot.querySelector<HTMLElement>("[data-card-shrink-ghost]");
    const hiddenButton = nextSlot.querySelector<HTMLElement>("[data-card-hidden-card]");
    const shrink = trackTransitionAnimation(
      nextSlot.animate(
        [
          { width: `${rect.width}px`, height: `${rect.height}px` },
          { width: `${HIDDEN_CARD_SIZE}px`, height: `${HIDDEN_CARD_SIZE}px` },
        ],
        { duration: HIDE_SHRINK_MS, easing: REORDER_EASING, fill: "both" },
      ),
    );
    const ghostAnim = ghost
      ? trackTransitionAnimation(
          ghost.animate([{ borderRadius: "16px" }, { borderRadius: "8px" }], {
            duration: HIDE_SHRINK_MS,
            easing: REORDER_EASING,
            fill: "both",
          }),
        )
      : null;
    const buttonAnim = hiddenButton
      ? trackTransitionAnimation(
          hiddenButton.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 110,
            delay: Math.max(0, HIDE_SHRINK_MS - 140),
            easing: "ease-out",
            fill: "both",
          }),
        )
      : null;
    await waitAnimation(shrink);
    if (token !== transitionToken) {
      fade.cancel();
      shrink.cancel();
      ghostAnim?.cancel();
      buttonAnim?.cancel();
      return;
    }
    cardTransition = null;
    await tick();
    if (token !== transitionToken) return;
    fade.cancel();
    shrink.cancel();
    ghostAnim?.cancel();
    buttonAnim?.cancel();
  }

  async function unhideCardWithAnimation(id: string) {
    if (cardTransition || kanban.streaming || dragState || resizeState) return;
    const hidden = kanban.hiddenCards[id];
    if (!hidden) return;
    const token = ++transitionToken;
    cancelTransitionAnimations();
    if (prefersReducedMotion()) {
      unhideCard(id);
      return;
    }
    const restored = unhideCard(id);
    if (!restored) return;
    cardTransition = {
      id,
      kind: "unhiding",
      phase: "pre",
      width: restored.width,
      height: restored.height,
    };
    await tick();
    if (token !== transitionToken) return;
    const slot = getSlot(id);
    if (!slot) {
      cardTransition = null;
      return;
    }
    const target = slot.getBoundingClientRect();
    const targetWidth = target.width > 0 ? target.width : restored.width;
    const targetHeight = target.height > 0 ? target.height : restored.height;
    const wrapper = slot.querySelector<HTMLElement>(".genui-card-render");
    const ghost = slot.querySelector<HTMLElement>("[data-card-shrink-ghost]");
    const hiddenButton = slot.querySelector<HTMLElement>("[data-card-hidden-card]");
    const expand = trackTransitionAnimation(
      slot.animate(
        [
          { width: `${HIDDEN_CARD_SIZE}px`, height: `${HIDDEN_CARD_SIZE}px` },
          { width: `${targetWidth}px`, height: `${targetHeight}px` },
        ],
        { duration: UNHIDE_EXPAND_MS, easing: REORDER_EASING, fill: "both" },
      ),
    );
    const contentAnim = wrapper
      ? trackTransitionAnimation(
          wrapper.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: UNHIDE_CONTENT_FADE_MS,
            easing: "ease-out",
            fill: "both",
          }),
        )
      : null;
    const ghostAnim = ghost
      ? trackTransitionAnimation(
          ghost.animate([{ borderRadius: "8px" }, { borderRadius: "16px" }], {
            duration: UNHIDE_EXPAND_MS,
            easing: REORDER_EASING,
            fill: "both",
          }),
        )
      : null;
    const buttonAnim = hiddenButton
      ? trackTransitionAnimation(
          hiddenButton.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: UNHIDE_BUTTON_FADE_MS,
            easing: "ease-out",
            fill: "both",
          }),
        )
      : null;
    cardTransition = {
      id,
      kind: "unhiding",
      phase: "expanding",
      width: restored.width,
      height: restored.height,
    };
    await waitAnimation(expand);
    if (token !== transitionToken) {
      expand.cancel();
      contentAnim?.cancel();
      ghostAnim?.cancel();
      buttonAnim?.cancel();
      return;
    }
    cardTransition = null;
    await tick();
    if (token !== transitionToken) return;
    expand.cancel();
    contentAnim?.cancel();
    ghostAnim?.cancel();
    buttonAnim?.cancel();
  }

  async function onGridClick(event: MouseEvent) {
    if (kanban.streaming || cardTransition) return;
    const target = event.target as Element | null;
    const hiddenCard = target?.closest<HTMLElement>("[data-card-hidden-card]");
    if (hiddenCard) {
      const slot = hiddenCard.closest<HTMLElement>("[data-card-slot]");
      const id = slot?.dataset.cardSlot;
      if (!slot || !id) return;
      event.preventDefault();
      event.stopPropagation();
      void unhideCardWithAnimation(id);
      return;
    }
    const closeHandle = target?.closest<HTMLElement>("[data-card-close-handle]");
    if (closeHandle) {
      const slot = closeHandle.closest<HTMLElement>("[data-card-slot]");
      const id = slot?.dataset.cardSlot;
      if (!id) return;
      event.preventDefault();
      event.stopPropagation();
      closeCard(id);
      return;
    }
    const hideHandle = target?.closest<HTMLElement>("[data-card-hide-handle]");
    if (!hideHandle) return;
    const slot = hideHandle.closest<HTMLElement>("[data-card-slot]");
    const id = slot?.dataset.cardSlot;
    if (!slot || !id) return;
    event.preventDefault();
    event.stopPropagation();
    void hideCardWithAnimation(id, slot);
  }

  function onGridKeyDown(event: KeyboardEvent) {
    if (kanban.streaming || draggingId || cardTransition) return;
    const target = event.target as Element | null;
    const handle = target?.closest<HTMLElement>("[data-card-drag-handle]");
    if (!handle) return;
    if (!["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"].includes(event.key)) return;
    const slot = handle.closest<HTMLElement>("[data-card-slot]");
    const id = slot?.dataset.cardSlot;
    if (!slot || !id) return;
    event.preventDefault();
    const order = [...specOrder];
    const index = order.indexOf(id);
    if (index < 0 || order.length < 2) return;
    const delta = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
    const nextIndex = Math.max(0, Math.min(order.length - 1, index + delta));
    if (nextIndex === index) return;
    order.splice(index, 1);
    order.splice(nextIndex, 0, id);
    const key = gridKey();
    if (key) kanban.reorderChildren(key, order);
    requestAnimationFrame(() => handle.focus());
  }

  onDestroy(() => {
    transitionToken += 1;
    cardTransition = null;
    cancelTransitionAnimations();
    if (dragState) {
      const state = dragState;
      dragState = null;
      removeDragListeners(state);
    }
    if (resizeState) {
      const state = resizeState;
      resizeState = null;
      removeResizeListeners(state);
    }
    cancelAllSlotAnimations();
  });
</script>

<div class="@container w-full">
  <div
    bind:this={gridEl}
    bind:clientWidth={gridWidth}
    class="genui-card-grid flex w-full flex-wrap items-start gap-4 {draggingId ? 'is-dragging' : ''} {resizingId
      ? 'is-resizing'
      : ''}"
    onpointerdown={onGridPointerDown}
    onclick={onGridClick}
    onkeydown={onGridKeyDown}
  >
    {#each renderSlots as slot (slot.id)}
      <div
        class="min-w-0 max-w-full shrink-0 {draggingId === slot.id || resizingId === slot.id
          ? 'relative z-30'
          : ''} {contentIsInactive(slot.id) ? 'relative overflow-hidden' : ''}"
        style:width={cardWidthStyle(slot.id, slot.props.colSpan)}
        style:height={cardHeightStyle(slot.id)}
        style:order={Math.max(0, visualOrder.indexOf(slot.id))}
        style:transform={draggingId === slot.id ? `translate3d(${dragX}px, ${dragY}px, 0)` : undefined}
        data-card-slot={slot.id}
        data-card-resized={cardSizeFor(slot.id) ? "true" : undefined}
        data-card-hidden={isHiddenCard(slot.id) ? "true" : undefined}
        data-card-transition={transitionFor(slot.id)?.kind}
      >
        {#if transitionFor(slot.id)}
          <div
            class="pointer-events-none absolute inset-0 z-0 rounded-2xl border border-border bg-card shadow-[0_3px_12px_color-mix(in_srgb,var(--foreground)_4%,transparent)]"
            data-card-shrink-ghost="true"
          ></div>
        {/if}
        <div
          class={contentWrapperClass(slot.id)}
          style:width={contentWrapperWidth(slot.id)}
          style:height={contentWrapperHeight(slot.id)}
          data-card-content={slot.id}
        >
          <Renderer spec={slot.spec} {registry} loading={kanban.streaming} />
        </div>
        {#if showHiddenButton(slot.id)}
          <button
            type="button"
            data-card-hidden-card="true"
            class="absolute left-0 top-0 z-20 flex h-[28px] w-[28px] items-center justify-center rounded-lg border border-border bg-card text-muted-foreground shadow-[0_2px_8px_color-mix(in_srgb,var(--foreground)_8%,transparent)] transition-colors hover:border-primary/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 {hiddenButtonFaded(
              slot.id,
            )
              ? 'opacity-0'
              : 'opacity-100'} {transitionFor(slot.id) ? 'pointer-events-none' : ''}"
            aria-label={m.unhide_card_label({ title: cardDisplayName(board, slot.id) })}
            title={m.unhide_card()}
          >
            <svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M1.7 8S3.9 4.2 8 4.2 14.3 8 14.3 8 12.1 11.8 8 11.8 1.7 8 1.7 8Z" />
              <circle cx="8" cy="8" r="1.9" />
            </svg>
          </button>
        {/if}
      </div>
    {/each}
  </div>
</div>
