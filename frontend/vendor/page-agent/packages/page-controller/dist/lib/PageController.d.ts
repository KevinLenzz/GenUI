declare interface ActionResult {
    success: boolean;
    message: string;
}

/**
 * Structured browser state for LLM consumption
 */
export declare interface BrowserState {
    url: string;
    title: string;
    /** Page info + scroll position hint (e.g. "Page info: 1920x1080px...\n[Start of page]") */
    header: string;
    /** Simplified HTML of interactive elements */
    content: string;
    /** Page footer hint (e.g. "... 300 pixels below ..." or "[End of page]") */
    footer: string;
}

declare function cleanUpHighlights(): void;

/**
 * Simulate a full click following W3C Pointer Events + UI Events spec order:
 * pointerover/enter → mouseover/enter → pointerdown → mousedown → [focus] →
 * pointerup → mouseup → click
 *
 * @private Internal method, subject to change at any time.
 */
export declare function clickElement(element: HTMLElement): Promise<void>;

declare namespace dom {
    export {
        resolveViewportExpansion,
        getFlatTree,
        flatTreeToString,
        getSelectorMap,
        getElementTextMap,
        cleanUpHighlights,
        DomConfig,
        getAllTextTillNextClickableElement
    }
}

declare interface DomConfig {
    viewportExpansion?: number;
    interactiveBlacklist?: (Element | (() => Element))[];
    interactiveWhitelist?: (Element | (() => Element))[];
    includeAttributes?: string[];
    highlightOpacity?: number;
    highlightLabelOpacity?: number;
    /**
     * Preserve semantic landmark tags in dehydrated output even if not interactive
     * @note maybe confusing for LLM combining with page scrolling, use with caution
     **/
    keepSemanticTags?: boolean;
}

declare type DomNode = TextDomNode | ElementDomNode | InteractiveElementDomNode;

declare interface ElementDomNode {
    tagName: string;
    attributes?: Record<string, string>;
    xpath?: string;
    children?: string[];
    isVisible?: boolean;
    isTopElement?: boolean;
    isInViewport?: boolean;
    isNew?: boolean;
    isInteractive?: false;
    highlightIndex?: number;
    extra?: Record<string, any>;
    [key: string]: unknown;
}

declare interface FlatDomTree {
    rootId: string;
    map: Record<string, DomNode>;
}

/**
 * 对应 python 中的 views::clickable_elements_to_string,
 * 将 dom 信息处理成适合 llm 阅读的文本格式
 * @形如
 * ``` text
 * [0]<a aria-label=page-agent.js 首页 />
 * [1]<div >P />
 * [2]<div >page-agent.js
 * UI Agent in your webpage />
 * [3]<a >文档 />
 * [4]<a aria-label=查看源码（在新窗口打开）>源码 />
 * UI Agent in your webpage
 * 用户输入需求，AI 理解页面并自动操作。
 * [5]<a role=button>快速开始 />
 * [6]<a role=button>查看文档 />
 * 无需后端
 * ```
 * 其中可交互元素用序号标出，提示llm可以用序号操作。
 * 缩进代表父子关系。
 * 普通文本则直接列出来。
 *
 * @todo 数据脱敏过滤器
 */
declare function flatTreeToString(flatTree: FlatDomTree, includeAttributes?: string[], keepSemanticTags?: boolean): string;

declare const getAllTextTillNextClickableElement: (node: TreeNode, maxDepth?: number) => string;

/**
 * Get the HTMLElement by index from a selectorMap.
 * @private Internal method, subject to change at any time.
 */
export declare function getElementByIndex(selectorMap: Map<number, InteractiveElementDomNode>, index: number): HTMLElement;

declare function getElementTextMap(simplifiedHTML: string): Map<number, string>;

declare function getFlatTree(config: DomConfig): FlatDomTree;

declare function getSelectorMap(flatTree: FlatDomTree): Map<number, InteractiveElementDomNode>;

/**
 * @private Internal method, subject to change at any time.
 */
export declare function inputTextElement(element: HTMLElement, text: string): Promise<void>;

declare interface InteractiveElementDomNode {
    tagName: string;
    attributes?: Record<string, string>;
    xpath?: string;
    children?: string[];
    isVisible?: boolean;
    isTopElement?: boolean;
    isInViewport?: boolean;
    isInteractive: true;
    highlightIndex: number;
    /**
     * 可交互元素的 dom 引用
     */
    ref: HTMLElement;
    [key: string]: unknown;
}

/**
 * PageController manages DOM state and element interactions.
 * It provides async methods for all DOM operations, keeping state isolated.
 *
 * @lifecycle
 * - beforeUpdate: Emitted before the DOM tree is updated.
 * - afterUpdate: Emitted after the DOM tree is updated.
 */
export declare class PageController extends EventTarget {
    private config;
    /** Corresponds to eval_page in browser-use */
    private flatTree;
    /**
     * All highlighted index-mapped interactive elements
     * Corresponds to DOMState.selector_map in browser-use
     */
    private selectorMap;
    /** Index -> element text description mapping */
    private elementTextMap;
    /**
     * Simplified HTML for LLM consumption.
     * Corresponds to clickable_elements_to_string in browser-use
     */
    private simplifiedHTML;
    /** last time the tree was updated */
    private lastTimeUpdate;
    /** Whether the tree has been indexed at least once */
    private isIndexed;
    /** Visual mask overlay for blocking user interaction during automation */
    private mask;
    private maskReady;
    constructor(config?: PageControllerConfig);
    /**
     * Initialize mask asynchronously (dynamic import to avoid CSS loading in Node)
     */
    initMask(): void;
    /**
     * Get current page URL
     */
    getCurrentUrl(): Promise<string>;
    /**
     * Get last tree update timestamp
     */
    getLastUpdateTime(): Promise<number>;
    /**
     * Get structured browser state for LLM consumption.
     * Automatically calls updateTree() to refresh the DOM state.
     */
    getBrowserState(): Promise<BrowserState>;
    /**
     * Update DOM tree, returns simplified HTML for LLM.
     * This is the main method to refresh the page state.
     * Automatically bypasses mask during DOM extraction if enabled.
     */
    updateTree(): Promise<string>;
    /**
     * Clean up all element highlights
     */
    cleanUpHighlights(): Promise<void>;
    /**
     * Ensure the tree has been indexed before any index-based operation.
     * Throws if updateTree() hasn't been called yet.
     */
    private assertIndexed;
    /**
     * Click element by index
     */
    clickElement(index: number): Promise<ActionResult>;
    dragElement(index: number, offsetX: number, offsetY: number): Promise<ActionResult>;
    /**
     * Input text into element by index
     */
    inputText(index: number, text: string): Promise<ActionResult>;
    /**
     * Select dropdown option by index and option text
     */
    selectOption(index: number, optionText: string): Promise<ActionResult>;
    /**
     * Scroll vertically
     */
    scroll(options: {
        down: boolean;
        numPages: number;
        pixels?: number;
        index?: number;
    }): Promise<ActionResult>;
    /**
     * Scroll horizontally
     */
    scrollHorizontally(options: {
        right: boolean;
        pixels: number;
        index?: number;
    }): Promise<ActionResult>;
    /**
     * Execute arbitrary JavaScript on the page.
     * The optional `signal` is exposed to the script scope so cooperative code
     * can abort promptly when the task is stopped.
     */
    executeJavascript(script: string, signal?: AbortSignal): Promise<ActionResult>;
    /**
     * Show the visual mask overlay.
     * Only works after mask is setup.
     */
    showMask(): Promise<void>;
    /**
     * Hide the visual mask overlay.
     * Only works after mask is setup.
     */
    hideMask(): Promise<void>;
    /**
     * Dispose and clean up resources
     */
    dispose(): void;
}

/**
 * Configuration for PageController
 */
export declare interface PageControllerConfig extends dom.DomConfig {
    /** Enable visual mask overlay during operations (default: false) */
    enableMask?: boolean;
}

declare function resolveViewportExpansion(viewportExpansion?: number): number;

export declare function scrollHorizontally(scroll_amount: number, element?: HTMLElement | null): Promise<string>;

/**
 * @private Internal method, subject to change at any time.
 */
export declare function scrollIntoViewIfNeeded(element: Element): Promise<void>;

export declare function scrollVertically(scroll_amount: number, element?: HTMLElement | null): Promise<string>;

/**
 * @todo browser-use version is very complex and supports menu tags, need to follow up
 * @private Internal method, subject to change at any time.
 */
export declare function selectOptionElement(selectElement: HTMLSelectElement, optionText: string): Promise<void>;

declare interface TextDomNode {
    type: 'TEXT_NODE';
    text: string;
    isVisible: boolean;
    [key: string]: unknown;
}

/**
 * elementsToString 内部使用的类型
 */
declare interface TreeNode {
    type: 'text' | 'element';
    parent: TreeNode | null;
    children: TreeNode[];
    isVisible: boolean;
    text?: string;
    tagName?: string;
    attributes?: Record<string, string>;
    isInteractive?: boolean;
    isTopElement?: boolean;
    isNew?: boolean;
    highlightIndex?: number;
    extra?: Record<string, any>;
}

export { }
