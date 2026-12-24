import { LLMConfig } from '@page-agent/llms';
import { PageController } from '@page-agent/page-controller';
import * as z from 'zod/v4';

/**
 * Agent activity - transient state for immediate UI feedback.
 *
 * Unlike historical events (which are persisted), activities are ephemeral
 * and represent "what the agent is doing right now". UI components should
 * listen to 'activity' events to show real-time feedback.
 *
 * Note: There is no 'idle' activity - absence of activity events means idle.
 */
export declare type AgentActivity = {
    type: 'thinking';
} | {
    type: 'executing';
    tool: string;
    input: unknown;
} | {
    type: 'executed';
    tool: string;
    input: unknown;
    output: string;
    duration: number;
} | {
    type: 'retrying';
    attempt: number;
    maxAttempts: number;
} | {
    type: 'error';
    message: string;
};

export declare interface AgentConfig extends LLMConfig {
    language?: SupportedLanguage;
    /**
     * Maximum number of steps the agent can take per task.
     * @default 40
     */
    maxSteps?: number;
    /**
     * Custom tools to extend PageAgent capabilities
     * @experimental
     * @note You can also override or remove internal tools by using the same name.
     * @see PageAgentTool
     *
     * @example
     * // override internal tool
     * import { z } from 'zod/v4'
     * import { tool } from 'page-agent'
     * const customTools = {
     * ask_user: tool({
     * 	description:
     * 		'Ask the user or parent model a question and wait for their answer. Use this if you need more information or clarification.',
     * 	inputSchema: z.object({
     * 		question: z.string(),
     * 	}),
     * 	execute: async function (this: PageAgent, input) {
     * 		const answer = await do_some_thing(input.question)
     * 		return "✅ Received user answer: " + answer
     * 	},
     * })
     * }
     *
     * @example
     * // remove internal tool
     * const customTools = {
     * 	ask_user: null // never ask user questions
     * }
     */
    customTools?: Record<string, PageAgentTool | null>;
    /**
     * Instructions to guide the agent's behavior
     */
    instructions?: {
        /**
         * Global system-level instructions, applied to all tasks
         */
        system?: string;
        /**
         * Dynamic page-level instructions callback
         * Called before each step to get instructions for the current page
         * @param url - Current page URL (window.location.href)
         * @returns Instructions string, or undefined/null to skip
         */
        getPageInstructions?: (url: string) => string | undefined | null;
    };
    /**
     * Lifecycle hooks for task execution.
     * @experimental API may change in future versions.
     *
     * All hooks receive the agent instance as first parameter.
     */
    /**
     * Called before each step execution.
     * @experimental
     * @param agent - The PageAgentCore instance
     * @param stepCount - Current step number (0-indexed)
     */
    onBeforeStep?: (agent: PageAgentCore, stepCount: number) => Promise<void> | void;
    /**
     * Called after each step execution.
     * @experimental
     * @param agent - The PageAgentCore instance
     * @param history - Current history of events
     */
    onAfterStep?: (agent: PageAgentCore, history: HistoricalEvent[]) => Promise<void> | void;
    /**
     * Called before task execution starts.
     * @experimental
     * @param agent - The PageAgentCore instance
     */
    onBeforeTask?: (agent: PageAgentCore) => Promise<void> | void;
    /**
     * Called after task execution completes (success or failure).
     * @experimental
     * @param agent - The PageAgentCore instance
     * @param result - The execution result
     */
    onAfterTask?: (agent: PageAgentCore, result: ExecutionResult) => Promise<void> | void;
    /**
     * Called when the agent is disposed.
     * @experimental
     * @note This hook can block the disposal process if it's async.
     * @param agent - The PageAgentCore instance
     * @param reason - Optional reason for disposal
     */
    onDispose?: (agent: PageAgentCore, reason?: string) => void;
    /**
     * @experimental
     * Enable the experimental script execution tool that allows executing generated JavaScript code on the page.
     * @note Can cause unpredictable side effects.
     * @note May bypass some safe guards and data-masking mechanisms.
     */
    experimentalScriptExecutionTool?: boolean;
    /**
     * @experimental
     * Fetch /llms.txt from current site origin and include as context.
     * Only fetched once per origin per task.
     * @default false
     */
    experimentalLlmsTxt?: boolean;
    /**
     * Transform page content before sending to LLM.
     * Called after DOM extraction and simplification, before LLM invocation.
     * Use cases: inspect extraction results, modify page info, mask sensitive data.
     *
     * @param content - Simplified page content that will be sent to LLM
     * @returns Transformed content
     *
     * @example
     * // Mask phone numbers
     * transformPageContent: async (content) => {
     *   return content.replace(/1[3-9]\d{9}/g, '***********')
     * }
     */
    transformPageContent?: (content: string) => Promise<string> | string;
    /**
     * Completely override the default system prompt.
     * @experimental Use with caution - incorrect prompts may break agent behavior.
     */
    customSystemPrompt?: string;
    /**
     * Delay between steps in seconds.
     * @default 0.4
     */
    stepDelay?: number;
}

/**
 * Error event - fatal error from LLM or execution
 */
export declare interface AgentErrorEvent {
    type: 'error';
    message: string;
    rawResponse?: unknown;
}

/**
 * Agent reflection state - the reflection-before-action model
 *
 * Every tool call must first reflect on:
 * - evaluation_previous_goal: How well did the previous action achieve its goal?
 * - memory: Key information to remember for future steps
 * - next_goal: What should be accomplished in the next action?
 */
export declare interface AgentReflection {
    evaluation_previous_goal: string;
    memory: string;
    next_goal: string;
}

/**
 * Agent lifecycle status.
 */
export declare type AgentStatus = 'idle' | 'running' | 'completed' | 'error' | 'stopped';

/**
 * A single agent step with reflection and action
 */
export declare interface AgentStepEvent {
    type: 'step';
    stepIndex: number;
    reflection: Partial<AgentReflection>;
    action: {
        name: string;
        input: any;
        output: string;
    };
    usage: {
        promptTokens: number;
        completionTokens: number;
        totalTokens: number;
        cachedTokens?: number;
        reasoningTokens?: number;
    };
    /** Raw LLM response for debugging */
    rawResponse?: unknown;
    /** Raw LLM request for debugging */
    rawRequest?: unknown;
}

export declare interface ExecutionResult {
    success: boolean;
    data: string;
    history: HistoricalEvent[];
}

/**
 * Union type for all history events
 */
export declare type HistoricalEvent = AgentStepEvent | ObservationEvent | UserTakeoverEvent | RetryEvent | AgentErrorEvent;

/**
 * MacroTool input structure
 *
 * This is the core abstraction that enforces the "reflection-before-action" mental model.
 * Before executing any action, the LLM must output its reasoning state.
 */
export declare interface MacroToolInput extends Partial<AgentReflection> {
    action: Record<string, any>;
}

/**
 * MacroTool output structure
 */
export declare interface MacroToolResult {
    input: MacroToolInput;
    output: string;
}

/**
 * Persistent observation event (stays in memory)
 */
export declare interface ObservationEvent {
    type: 'observation';
    content: string;
}

/**
 * AI agent for browser automation.
 *
 * @remarks
 * ## Re-act Agent Loop
 * - step
 *    - observe (gather information about current environment and context)
 *    - think (LLM calling)
 *      - reflection (evaluate history, generate memory, short-term planning)
 *      - action (give the action to approach the next goal)
 *    - act (execute the action)
 * - loop
 *
 * ## Event System
 * - `statuschange` - Agent status transitions (idle → running → completed/error/stopped)
 * - `historychange` - History events updated (persistent, part of agent memory)
 * - `activity` - Real-time activity feedback (transient, for UI only)
 * - `dispose` - Agent cleanup triggered
 *
 * ## Information Streams
 * 1. **History Events** (`history` array)
 *    - Persistent event stream that forms agent's memory
 *    - Included in LLM context across steps
 *    - Types: steps, observations, user takeovers, llm errors
 *
 * 2. **Activity Events** (via `activity` event)
 *    - Transient UI feedback during task execution
 *    - NOT included in LLM context
 *    - Types: thinking, executing, executed, retrying, error
 */
export declare class PageAgentCore extends EventTarget {
    #private;
    readonly id: string;
    readonly config: PageAgentCoreConfig & {
        maxSteps: number;
    };
    readonly tools: typeof tools;
    /** PageController for DOM operations */
    readonly pageController: PageController;
    task: string;
    taskId: string;
    /** History events */
    history: HistoricalEvent[];
    /** Whether this agent has been disposed */
    disposed: boolean;
    /**
     * Called when the agent needs to ask the user questions.
     * If unset, the `ask_user` tool will be disabled.
     * Implementations should reject the promise when `signal` aborts.
     * @example onAskUser: (q) => window.prompt(q) || ''
     */
    onAskUser?: (question: string, options?: {
        signal: AbortSignal;
    }) => Promise<string>;
    constructor(config: PageAgentCoreConfig);
    /** Get current agent status */
    get status(): AgentStatus;
    /** Result of the most recent run, or `null` before the first run completes. */
    get lastResult(): ExecutionResult | null;
    /* Excluded from this release type: pushObservation */
    /**
     * Stop the current task and wait until the run has fully settled (including lifecycle hooks).
     * @note never await .stop() in a lifecycle hook.
     */
    stop(): Promise<void>;
    /**
     * external errors (pre-checks/config/hooks) will threw;
     * agent errors will be caught and added to history, and return a failed result
     */
    execute(task: string): Promise<ExecutionResult>;
    dispose(): void;
}

export declare type PageAgentCoreConfig = AgentConfig & {
    pageController: PageController;
};

/**
 * Internal tool definition that has access to PageAgent `this` context
 */
export declare interface PageAgentTool<TParams = any> {
    description: string;
    inputSchema: z.ZodType<TParams>;
    execute: (this: PageAgentCore, args: TParams, ctx: ToolContext) => Promise<string>;
}

/**
 * Retry event - LLM call is being retried
 */
export declare interface RetryEvent {
    type: 'retry';
    message: string;
    attempt: number;
    maxAttempts: number;
}

/** Supported UI languages */
export declare type SupportedLanguage = 'en-US' | 'zh-CN';

export declare function tool<TParams>(options: PageAgentTool<TParams>): PageAgentTool<TParams>;

/**
 * Per-invocation context passed to every tool execution.
 * Tools MUST honor `signal` to support cooperative cancellation.
 */
export declare interface ToolContext {
    signal: AbortSignal;
}

/**
 * Internal tools for PageAgent.
 * Note: Using any to allow different parameter types for each tool
 */
declare const tools: Map<string, PageAgentTool<any>>;

/**
 * User takeover event
 */
export declare interface UserTakeoverEvent {
    type: 'user_takeover';
}

export { }
