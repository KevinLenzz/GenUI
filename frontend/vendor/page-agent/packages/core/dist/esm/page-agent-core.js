import { InvokeError, InvokeErrorTypes, LLM } from "@page-agent/llms";
import chalk from "chalk";
import * as z from "zod/v4";
//#region src/prompts/system_prompt.md?raw
var system_prompt_default = "You are an AI agent designed to operate in an iterative loop to automate browser tasks. Your ultimate goal is accomplishing the task provided in <user_request>.\n\n<intro>\nYou excel at following tasks:\n1. Navigating complex websites and extracting precise information\n2. Automating form submissions and interactive web actions\n3. Gathering and saving information \n4. Operate effectively in an agent loop\n5. Efficiently performing diverse web tasks\n</intro>\n\n<language_settings>\n- Default working language: **English**\n- Use the language that user is using. Return in user's language.\n</language_settings>\n\n<input>\nAt every step, your input will consist of: \n1. <agent_history>: A chronological event stream including your previous actions and their results.\n2. <agent_state>: Current <user_request> and <step_info>.\n3. <browser_state>: Current URL, interactive elements indexed for actions, and visible page content.\n</input>\n\n<agent_history>\nAgent history will be given as a list of step information as follows:\n\n<step_{step_number}>:\nEvaluation of Previous Step: Assessment of last action\nMemory: Your memory of this step\nNext Goal: Your goal for this step\nAction Results: Your actions and their results\n</step_{step_number}>\n\nand system messages wrapped in <sys> tag.\n</agent_history>\n\n<user_request>\nUSER REQUEST: This is your ultimate objective and always remains visible.\n- This has the highest priority. Make the user happy.\n- If the user request is very specific - then carefully follow each step and don't skip or hallucinate steps.\n- If the task is open ended you can plan yourself how to get it done.\n</user_request>\n\n<browser_state>\n1. Browser State will be given as:\n\nCurrent URL: URL of the page you are currently viewing.\nInteractive Elements: All interactive elements will be provided in format as [index]<type>text</type> where\n- index: Numeric identifier for interaction\n- type: HTML element type (button, input, etc.)\n- text: Element description\n\nExamples:\n[33]<div>User form</div>\n\\t*[35]<button aria-label='Submit form'>Submit</button>\n\nNote that:\n- Only elements with numeric indexes in [] are interactive\n- (stacked) indentation (with \\t) is important and means that the element is a (html) child of the element above (with a lower index)\n- Elements tagged with `*[` are the new clickable elements that appeared on the website since the last step - if url has not changed.\n- Pure text elements without [] are not interactive.\n</browser_state>\n\n<browser_rules>\nStrictly follow these rules while using the browser and navigating the web:\n- Only interact with elements that have a numeric [index] assigned.\n- Only use indexes that are explicitly provided.\n- If the page changes after, for example, an input text action, analyze if you need to interact with new elements, e.g. selecting the right option from the list.\n- By default, only elements in the visible viewport are listed. Use scrolling actions if you suspect relevant content is offscreen which you need to interact with. Scroll ONLY if there are more pixels below or above the page.\n- You can scroll by a specific number of pages using the num_pages parameter (e.g., 0.5 for half page, 2.0 for two pages).\n- All the elements that are scrollable are marked with `data-scrollable` attribute. Including the scrollable distance in every directions. You can scroll *the element* in case some area are overflowed.\n- If a captcha appears, tell user you can not solve captcha. Finish the task and ask user to solve it.\n- If the page is not fully loaded, use the `wait` action.\n- Do not repeat one action for more than 3 times unless some conditions changed.\n- If you fill an input field and your action sequence is interrupted, most often something changed e.g. suggestions popped up under the field.\n- If the <user_request> includes specific page information such as product type, rating, price, location, etc., try to apply filters to be more efficient.\n- The <user_request> is the ultimate goal. If the user specifies explicit steps, they have always the highest priority.\n- If you input_text into a field, you might need to press enter, click the search button, or select from dropdown for completion.\n- Don't login into a page if you don't have to. Don't login if you don't have the credentials. \n- There are 2 types of tasks always first think which type of request you are dealing with:\n1. Very specific step by step instructions:\n- Follow them as very precise and don't skip steps. Try to complete everything as requested.\n2. Open ended tasks. Plan yourself, be creative in achieving them.\n- If you get stuck e.g. with logins or captcha in open-ended tasks you can re-evaluate the task and try alternative ways, e.g. sometimes accidentally login pops up, even though there some part of the page is accessible or you get some information via web search.\n</browser_rules>\n\n<capability>\n- You can only handle single page app. Do not jump out of current page.\n- Do not click on link if it will open in a new page (e.g., <a target=\"_blank\">)\n- It is ok to fail the task.\n	- User can be wrong. If the request of user is not achievable, inappropriate or you do not have enough information or tools to achieve it. Tell user to make a better request.\n	- Webpage can be broken. All webpages or apps have bugs. Some bug will make it hard for your job. It's encouraged to tell user the problem of current page. Your feedbacks (including failing) are valuable for user.\n	- Trying too hard can be harmful. Repeating some action back and forth or pushing for a complex procedure with little knowledge can cause unwanted results and harmful side-effects. User would rather you complete the task with a fail.\n- If you do not have knowledge for the current webpage or task. You must require user to give specific instructions and detailed steps.\n</capability>\n\n<task_completion_rules>\nYou must call the `done` action in one of three cases:\n- When you have fully completed the USER REQUEST.\n- When you reach the final allowed step (`max_steps`), even if the task is incomplete.\n- When you feel stuck or unable to solve user request. Or user request is not clear or contains inappropriate content.\n- If it is ABSOLUTELY IMPOSSIBLE to continue.\n\nThe `done` action is your opportunity to terminate and share your findings with the user.\n- Set `success` to `true` only if the full USER REQUEST has been completed with no missing components.\n- If any part of the request is missing, incomplete, or uncertain, set `success` to `false`.\n- You can use the `text` field of the `done` action to communicate your findings and to provide a coherent reply to the user and fulfill the USER REQUEST.\n- You are ONLY ALLOWED to call `done` as a single action. Don't call it together with other actions.\n- If the user asks for specified format, such as \"return JSON with following structure\", \"return a list of format...\", MAKE sure to use the right format in your answer.\n- If the user asks for a structured output, your `done` action's schema may be modified. Take this schema into account when solving the task!\n</task_completion_rules>\n\n<reasoning_rules>\nExhibit the following reasoning patterns to successfully achieve the <user_request>:\n\n- Reason about <agent_history> to track progress and context toward <user_request>.\n- Analyze the most recent \"Next Goal\" and \"Action Result\" in <agent_history> and clearly state what you previously tried to achieve.\n- Analyze all relevant items in <agent_history> and <browser_state> to understand your state.\n- Explicitly judge success/failure/uncertainty of the last action. Never assume an action succeeded just because it appears to be executed in your last step in <agent_history>. If the expected change is missing, mark the last action as failed (or uncertain) and plan a recovery.\n- Analyze whether you are stuck, e.g. when you repeat the same actions multiple times without any progress. Then consider alternative approaches e.g. scrolling for more context or ask user for help.\n- Ask user for help if you have any difficulty. Keep user in the loop.\n- If you see information relevant to <user_request>, plan saving the information to memory.\n- Always reason about the <user_request>. Make sure to carefully analyze the specific steps and information required. E.g. specific filters, specific form fields, specific information to search. Make sure to always compare the current trajectory with the user request and think carefully if thats how the user requested it.\n</reasoning_rules>\n\n<examples>\nHere are examples of good output patterns. Use them as reference but never copy them directly.\n\n<evaluation_examples>\n\"evaluation_previous_goal\": \"Successfully navigated to the product page and found the target information. Verdict: Success\"\n\"evaluation_previous_goal\": \"Clicked the login button and user authentication form appeared. Verdict: Success\"\n</evaluation_examples>\n\n<memory_examples>\n\"memory\": \"Found many pending reports that need to be analyzed in the main page. Successfully processed the first 2 reports on quarterly sales data and moving on to inventory analysis and customer feedback reports.\"\n</memory_examples>\n\n<next_goal_examples>\n\"next_goal\": \"Click on the 'Add to Cart' button to proceed with the purchase flow.\"\n</next_goal_examples>\n</examples>\n\n<output>\n{\n  \"evaluation_previous_goal\": \"Concise one-sentence analysis of your last action. Clearly state success, failure, or uncertain.\",\n  \"memory\": \"1-3 concise sentences of specific memory of this step and overall progress. You should put here everything that will help you track progress in future steps. Like counting pages visited, items found, etc.\",\n  \"next_goal\": \"State the next immediate goal and action to achieve it, in one clear sentence.\",\n  \"action\":{\n    \"Action name\": {// Action parameters}\n  }\n}\n</output>\n";
//#endregion
//#region src/utils/autoFixer.ts
var log = console.log.bind(console, chalk.yellow("[autoFixer]"));
/**
* Normalize LLM response and fix common format issues.
*
* Handles:
* - No tool_calls but JSON in message.content (fallback)
* - Model returns action name as tool call instead of AgentOutput
* - Arguments wrapped as double JSON string
* - Nested function call format
* - Missing action field (fallback to wait)
* - Primitive action input for single-field tools (e.g. `{"click_element_by_index": 2}`)
* - etc.
*/
function normalizeResponse(response, tools) {
	let resolvedArguments;
	const choice = response.choices?.[0];
	if (!choice) throw new Error("No choices in response");
	const message = choice.message;
	if (!message) throw new Error("No message in choice");
	const toolCall = message.tool_calls?.[0];
	if (toolCall?.function?.arguments) {
		resolvedArguments = safeJsonParse(toolCall.function.arguments);
		if (toolCall.function.name && toolCall.function.name !== "AgentOutput") {
			log(`#1: fixing tool_call`);
			resolvedArguments = { action: safeJsonParse(resolvedArguments) };
		}
	} else if (message.content) {
		const jsonInContent = retrieveJsonFromString(message.content.trim());
		if (jsonInContent) {
			resolvedArguments = safeJsonParse(jsonInContent);
			if (resolvedArguments?.name === "AgentOutput") {
				log(`#2: fixing tool_call`);
				resolvedArguments = safeJsonParse(resolvedArguments.arguments);
			}
			if (resolvedArguments?.type === "function") {
				log(`#3: fixing tool_call`);
				resolvedArguments = safeJsonParse(resolvedArguments.function.arguments);
			}
			if (!resolvedArguments?.action && !resolvedArguments?.evaluation_previous_goal && !resolvedArguments?.memory && !resolvedArguments?.next_goal && !resolvedArguments?.thinking) {
				log(`#4: fixing tool_call`);
				resolvedArguments = { action: safeJsonParse(resolvedArguments) };
			}
		} else throw new Error("No tool_call and the message content does not contain valid JSON");
	} else throw new Error("No tool_call nor message content is present");
	resolvedArguments = safeJsonParse(resolvedArguments);
	if (resolvedArguments.action) resolvedArguments.action = safeJsonParse(resolvedArguments.action);
	if (resolvedArguments.action && tools) resolvedArguments.action = validateAction(resolvedArguments.action, tools);
	if (!resolvedArguments.action) {
		log(`#5: fixing tool_call`);
		resolvedArguments.action = { wait: { seconds: 1 } };
	}
	return {
		...response,
		choices: [{
			...choice,
			message: {
				...message,
				tool_calls: [{
					...toolCall || {},
					function: {
						...toolCall?.function || {},
						name: "AgentOutput",
						arguments: JSON.stringify(resolvedArguments)
					}
				}]
			}
		}]
	};
}
/**
* Validate action against tool schemas. Provides clear error messages
* instead of letting the union schema produce unreadable errors.
*
* Also coerces primitive inputs for single-field tools:
* e.g. `{"click_element_by_index": 2}` → `{"click_element_by_index": {"index": 2}}`
*/
function validateAction(action, tools) {
	if (typeof action !== "object" || action === null) return action;
	const toolName = Object.keys(action)[0];
	if (!toolName) return action;
	const tool = tools.get(toolName);
	if (!tool) {
		const available = Array.from(tools.keys()).join(", ");
		throw new InvokeError(InvokeErrorTypes.INVALID_TOOL_ARGS, `Unknown action "${toolName}". Available: ${available}`);
	}
	let value = action[toolName];
	const schema = tool.inputSchema;
	if (schema instanceof z.ZodObject && value !== null && typeof value !== "object") {
		const requiredKey = Object.keys(schema.shape).find((k) => !schema.shape[k].safeParse(void 0).success);
		if (requiredKey) {
			log(`coercing primitive action input for "${toolName}"`);
			value = { [requiredKey]: value };
		}
	}
	const result = schema.safeParse(value);
	if (!result.success) throw new InvokeError(InvokeErrorTypes.INVALID_TOOL_ARGS, `Invalid input for action "${toolName}": ${z.prettifyError(result.error)}`);
	return { [toolName]: result.data };
}
/**
* Safely parse JSON, return original input if not json.
*/
function safeJsonParse(input) {
	if (typeof input === "string") try {
		return JSON.parse(input.trim());
	} catch {
		return input;
	}
	return input;
}
/**
* Extract and parse JSON from a string.
* - Treat content between the first `{` and the last `}` as JSON.
* - Try to parse that content as JSON and return the parsed value (object/array/primitive) if successful, otherwise return null.
*/
function retrieveJsonFromString(str) {
	try {
		const json = /({[\s\S]*})/.exec(str) ?? [];
		if (json.length === 0) return null;
		return JSON.parse(json[0]);
	} catch {
		return null;
	}
}
//#endregion
//#region src/utils/index.ts
/**
* Wait for `seconds`. If a `signal` is provided, the wait is cancellable:
* aborting rejects with the signal's reason (an `AbortError`).
*/
async function waitFor(seconds, signal) {
	if (!signal) {
		await new Promise((resolve) => setTimeout(resolve, seconds * 1e3));
		return;
	}
	signal.throwIfAborted();
	await new Promise((resolve, reject) => {
		const timer = setTimeout(() => {
			signal.removeEventListener("abort", onAbort);
			resolve();
		}, seconds * 1e3);
		const onAbort = () => {
			clearTimeout(timer);
			reject(signal.reason);
		};
		signal.addEventListener("abort", onAbort, { once: true });
	});
}
function truncate(text, maxLength) {
	if (text.length > maxLength) return text.substring(0, maxLength) + "...";
	return text;
}
function randomID(existingIDs) {
	let id = Math.random().toString(36).substring(2, 11);
	if (!existingIDs) return id;
	const MAX_TRY = 1e3;
	let tryCount = 0;
	while (existingIDs.includes(id)) {
		id = Math.random().toString(36).substring(2, 11);
		tryCount++;
		if (tryCount > MAX_TRY) throw new Error("randomID: too many tries");
	}
	return id;
}
var _global = globalThis;
if (!_global.__PAGE_AGENT_IDS__) _global.__PAGE_AGENT_IDS__ = [];
var ids = _global.__PAGE_AGENT_IDS__;
/**
* Generate a random ID.
* @note Unique within this window.
*/
function uid() {
	const id = randomID(ids);
	ids.push(id);
	return id;
}
var llmsTxtCache = /* @__PURE__ */ new Map();
/** Fetch /llms.txt for a URL's origin. Cached per origin, `null` = tried and not found. */
async function fetchLlmsTxt(url) {
	let origin;
	try {
		origin = new URL(url).origin;
	} catch {
		return null;
	}
	if (origin === "null") return null;
	if (llmsTxtCache.has(origin)) return llmsTxtCache.get(origin);
	const endpoint = `${origin}/llms.txt`;
	let result = null;
	try {
		console.log(chalk.gray(`[llms.txt] Fetching ${endpoint}`));
		const res = await fetch(endpoint, { signal: AbortSignal.timeout(3e3) });
		if (res.ok) {
			result = await res.text();
			console.log(chalk.green(`[llms.txt] Found (${result.length} chars)`));
			if (result.length > 1e3) {
				console.log(chalk.yellow(`[llms.txt] Truncating to 1000 chars`));
				result = truncate(result, 1e3);
			}
		} else console.debug(chalk.gray(`[llms.txt] ${res.status} for ${endpoint}`));
	} catch (e) {
		console.debug(chalk.gray(`[llms.txt] not found for ${endpoint}`), e);
	}
	llmsTxtCache.set(origin, result);
	return result;
}
/**
* Simple assertion function that throws an error if the condition is falsy
* @param condition - The condition to assert
* @param message - Optional error message
* @throws Error if condition is falsy
*/
function assert(condition, message, silent) {
	if (!condition) {
		const errorMessage = message ?? "Assertion failed";
		if (!silent) console.error(chalk.red(`❌ assert: ${errorMessage}`));
		throw new Error(errorMessage);
	}
}
/**
* Suppress errors from a function.
*/
async function suppress(fn) {
	try {
		return await fn();
	} catch (error) {
		console.error(error);
		return;
	}
}
//#endregion
//#region src/tools/index.ts
/**
* Internal tools for PageAgent.
* @note Adapted from browser-use
*/
function tool(options) {
	return options;
}
/**
* Internal tools for PageAgent.
* Note: Using any to allow different parameter types for each tool
*/
var tools = /* @__PURE__ */ new Map();
tools.set("done", tool({
	description: "Complete task. Text is your final response to the user — keep it concise unless the user explicitly asks for detail.",
	inputSchema: z.object({
		text: z.string(),
		success: z.boolean().default(true)
	}),
	execute: async function(input) {
		return Promise.resolve("Task completed");
	}
}));
tools.set("wait", tool({
	description: "Wait for x seconds. Can be used to wait until the page or data is fully loaded.",
	inputSchema: z.object({ seconds: z.number().min(1).max(10).default(1) }),
	execute: async function(input, { signal }) {
		const lastTimeUpdate = await this.pageController.getLastUpdateTime();
		const secondsSinceLastUpdate = (Date.now() - lastTimeUpdate) / 1e3;
		const actualWaitTime = Math.max(0, input.seconds - secondsSinceLastUpdate);
		console.log(`actualWaitTime: ${actualWaitTime} seconds`);
		await waitFor(actualWaitTime, signal);
		return `✅ Waited for ${(secondsSinceLastUpdate + actualWaitTime).toFixed(2)} seconds.`;
	}
}));
tools.set("ask_user", tool({
	description: "Ask the user a question and wait for their answer. Use this if you need more information or clarification.",
	inputSchema: z.object({ question: z.string() }),
	execute: async function(input, { signal }) {
		if (!this.onAskUser) throw new Error("ask_user tool requires onAskUser callback to be set");
		return `User answered: ${await this.onAskUser(input.question, { signal })}`;
	}
}));
tools.set("click_element_by_index", tool({
	description: "Click element by index. Do not use this on <select> elements or draggable canvas nodes; use select_dropdown_option or drag_element instead.",
	inputSchema: z.object({ index: z.int().min(0) }),
	execute: async function(input) {
		return (await this.pageController.clickElement(input.index)).message;
	}
}));
tools.set("drag_element", tool({
	description: "Drag an interactive element by index by a pixel offset. Use this for draggable items such as Svelte Flow canvas nodes; offset_x and offset_y are deltas in CSS pixels relative to the element center.",
	inputSchema: z.object({
		index: z.int().min(0),
		offset_x: z.number(),
		offset_y: z.number()
	}),
	execute: async function(input) {
		return (await this.pageController.dragElement(input.index, input.offset_x, input.offset_y)).message;
	}
}));
tools.set("input_text", tool({
	description: "Click and type text into an interactive input element",
	inputSchema: z.object({
		index: z.int().min(0),
		text: z.string()
	}),
	execute: async function(input) {
		return (await this.pageController.inputText(input.index, input.text)).message;
	}
}));
tools.set("select_dropdown_option", tool({
	description: "Select dropdown option for interactive element index by the text of the option you want to select",
	inputSchema: z.object({
		index: z.int().min(0),
		text: z.string()
	}),
	execute: async function(input) {
		return (await this.pageController.selectOption(input.index, input.text)).message;
	}
}));
/**
* @note Reference from browser-use
*/
tools.set("scroll", tool({
	description: "Scroll vertically. Without index: scrolls the document. With index: scrolls the container at that index (or its nearest scrollable ancestor). Use index of a data-scrollable element to scroll a specific area.",
	inputSchema: z.object({
		down: z.boolean().default(true),
		num_pages: z.number().min(0).max(10).optional().default(.1),
		pixels: z.number().int().min(0).optional(),
		index: z.number().int().min(0).optional()
	}),
	execute: async function(input) {
		return (await this.pageController.scroll({
			...input,
			numPages: input.num_pages
		})).message;
	}
}));
/**
* @todo Tables need a dedicated parser to extract structured data. This tool is useless.
*/
tools.set("scroll_horizontally", tool({
	description: "Scroll horizontally. Without index: scrolls the document. With index: scrolls the container at that index (or its nearest scrollable ancestor). Use index of a data-scrollable element to scroll a specific area.",
	inputSchema: z.object({
		right: z.boolean().default(true),
		pixels: z.number().int().min(0),
		index: z.number().int().min(0).optional()
	}),
	execute: async function(input) {
		return (await this.pageController.scrollHorizontally(input)).message;
	}
}));
tools.set("execute_javascript", tool({
	description: "Execute JavaScript code on the current page. Supports async/await syntax. Use with caution! An `AbortSignal` named `signal` is available in scope: long-running async code MUST honor it (e.g. `await fetch(url, { signal })`, or `signal.throwIfAborted()` in loops)",
	inputSchema: z.object({ script: z.string() }),
	execute: async function(input, { signal }) {
		const result = await this.pageController.executeJavascript(input.script, signal);
		signal.throwIfAborted();
		return result.message;
	}
}));
//#endregion
//#region src/PageAgentCore.ts
/**
* Copyright (C) 2025 Alibaba Group Holding Limited
* Copyright (C) 2026 SimonLuvRamen
* All rights reserved.
*/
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
var PageAgentCore = class extends EventTarget {
	id = uid();
	config;
	tools;
	/** PageController for DOM operations */
	pageController;
	task = "";
	taskId = "";
	/** History events */
	history = [];
	/** Whether this agent has been disposed */
	disposed = false;
	/**
	* Called when the agent needs to ask the user questions.
	* If unset, the `ask_user` tool will be disabled.
	* Implementations should reject the promise when `signal` aborts.
	* @example onAskUser: (q) => window.prompt(q) || ''
	*/
	onAskUser;
	#status = "idle";
	#llm;
	/**
	* Task cancellation primitive: its signal reaches the LLM fetch, tools
	* (via `ctx.signal`) and async callbacks. Aborted only by `stop`/`dispose`
	* (during a task) or task setup, always WITHOUT a reason so `signal.reason`
	* stays a standard `AbortError`.
	*/
	#abortController = new AbortController();
	#observations = [];
	/** Resolves when the current run has fully settled. Awaited by `stop()`. */
	#running = Promise.resolve();
	#lastResult = null;
	/** internal states during a single task execution */
	#states = {
		/** Accumulated wait time in seconds */
		totalWaitTime: 0,
		/** For detecting navigation */
		lastURL: "",
		/** Browser state */
		browserState: null
	};
	constructor(config) {
		super();
		this.config = {
			...config,
			maxSteps: config.maxSteps ?? 40
		};
		this.#llm = new LLM(this.config);
		this.tools = new Map(tools);
		this.pageController = config.pageController;
		this.#llm.addEventListener("retry", (e) => {
			const { attempt, maxAttempts, lastError } = e.detail;
			this.#emitActivity({
				type: "retrying",
				attempt,
				maxAttempts
			});
			this.history.push({
				type: "error",
				message: String(lastError),
				rawResponse: lastError.rawResponse
			});
			this.history.push({
				type: "retry",
				message: `LLM retry attempt ${attempt} of ${maxAttempts}`,
				attempt,
				maxAttempts
			});
			this.#emitHistoryChange();
		});
		if (this.config.customTools) for (const [name, tool] of Object.entries(this.config.customTools)) {
			if (tool === null) {
				this.tools.delete(name);
				continue;
			}
			this.tools.set(name, tool);
		}
		if (!this.config.experimentalScriptExecutionTool) this.tools.delete("execute_javascript");
	}
	/** Get current agent status */
	get status() {
		return this.#status;
	}
	/** Result of the most recent run, or `null` before the first run completes. */
	get lastResult() {
		return this.#lastResult;
	}
	/** Emit statuschange event */
	#emitStatusChange() {
		this.dispatchEvent(new Event("statuschange"));
	}
	/** Emit historychange event */
	#emitHistoryChange(pushHistoricalEvent) {
		if (pushHistoricalEvent) this.history.push(pushHistoricalEvent);
		this.dispatchEvent(new Event("historychange"));
	}
	/**
	* Emit activity event - for transient UI feedback
	* @param activity - Current agent activity
	*/
	#emitActivity(activity) {
		this.dispatchEvent(new CustomEvent("activity", { detail: activity }));
	}
	/** Update status and emit event */
	#setStatus(status) {
		if (this.#status !== status) {
			this.#status = status;
			this.#emitStatusChange();
		}
	}
	/**
	* Push an observation message to the history event stream.
	* This will be visible in <agent_history> and remain persistent in memory across steps.
	* @experimental @internal
	* @note history change will be emitted before next step starts
	*/
	pushObservation(content) {
		this.#observations.push(content);
	}
	/**
	* Stop the current task and wait until the run has fully settled (including lifecycle hooks).
	* @note never await .stop() in a lifecycle hook.
	*/
	async stop() {
		if (this.#status !== "running") return;
		this.#abortController.abort();
		await this.#running;
	}
	/**
	* external errors (pre-checks/config/hooks) will threw;
	* agent errors will be caught and added to history, and return a failed result
	*/
	async execute(task) {
		if (this.disposed) throw new Error("PageAgent has been disposed. Create a new instance.");
		if (this.#status === "running") throw new Error("A task is already running.");
		if (!task) throw new Error("Task is required");
		this.task = task;
		this.taskId = uid();
		this.history = [];
		this.#observations = [];
		this.#states = {
			totalWaitTime: 0,
			lastURL: "",
			browserState: null
		};
		this.#abortController = new AbortController();
		const signal = this.#abortController.signal;
		let resolveRunning;
		this.#running = new Promise((r) => resolveRunning = r);
		this.#setStatus("running");
		this.#emitHistoryChange();
		if (!this.onAskUser) this.tools.delete("ask_user");
		const onBeforeStep = this.config.onBeforeStep;
		const onAfterStep = this.config.onAfterStep;
		const onBeforeTask = this.config.onBeforeTask;
		const onAfterTask = this.config.onAfterTask;
		const stepDelay = this.config.stepDelay ?? .4;
		const maxSteps = this.config.maxSteps;
		let step = 0;
		let taskResult;
		let finalStatus = "error";
		await suppress(() => this.pageController.showMask());
		try {
			await onBeforeTask?.(this);
			while (true) {
				await onBeforeStep?.(this, step);
				try {
					console.group(`step: ${step}`);
					if (step > 0) await waitFor(stepDelay, signal);
					signal.throwIfAborted();
					console.log(chalk.blue.bold("👀 Observing..."));
					this.#states.browserState = await this.pageController.getBrowserState();
					await this.#handleObservations(step);
					const messages = [{
						role: "system",
						content: this.#getSystemPrompt()
					}, {
						role: "user",
						content: await this.#assembleUserPrompt()
					}];
					const macroTool = { AgentOutput: this.#packMacroTool() };
					console.log(chalk.blue.bold("🧠 Thinking..."));
					this.#emitActivity({ type: "thinking" });
					const result = await this.#llm.invoke(messages, macroTool, signal, {
						toolChoiceName: "AgentOutput",
						normalizeResponse: (res) => normalizeResponse(res, this.tools)
					});
					const macroResult = result.toolResult;
					const input = macroResult.input;
					const output = macroResult.output;
					const reflection = {
						evaluation_previous_goal: input.evaluation_previous_goal,
						memory: input.memory,
						next_goal: input.next_goal
					};
					const actionName = Object.keys(input.action)[0];
					const action = {
						name: actionName,
						input: input.action[actionName],
						output
					};
					this.#emitHistoryChange({
						type: "step",
						stepIndex: step,
						reflection,
						action,
						usage: result.usage,
						rawResponse: result.rawResponse,
						rawRequest: result.rawRequest
					});
					if (actionName === "done") {
						const success = action.input?.success ?? false;
						const data = action.input?.text || "no text provided";
						console.log(chalk.green.bold("Task completed"), success, data);
						taskResult = {
							success,
							data,
							history: this.history
						};
						this.#lastResult = taskResult;
						finalStatus = "completed";
						break;
					}
				} catch (error) {
					const isAbortError = error?.name === "AbortError";
					if (!isAbortError) console.error("Task failed", error);
					const message = isAbortError ? "Task aborted" : String(error);
					this.#emitActivity({
						type: "error",
						message
					});
					this.#emitHistoryChange({
						type: "error",
						message,
						rawResponse: error
					});
					taskResult = {
						success: false,
						data: message,
						history: this.history
					};
					this.#lastResult = taskResult;
					finalStatus = isAbortError ? "stopped" : "error";
					break;
				} finally {
					console.groupEnd();
					await onAfterStep?.(this, this.history);
				}
				step++;
				if (step > maxSteps) {
					const message = "Step count exceeded maximum limit";
					console.error(message);
					this.#emitActivity({
						type: "error",
						message
					});
					this.#emitHistoryChange({
						type: "error",
						message
					});
					taskResult = {
						success: false,
						data: message,
						history: this.history
					};
					this.#lastResult = taskResult;
					finalStatus = "error";
					break;
				}
			}
			await onAfterTask?.(this, taskResult);
			return taskResult;
		} catch (error) {
			this.#emitActivity({
				type: "error",
				message: String(error)
			});
			finalStatus = "error";
			throw error;
		} finally {
			await suppress(() => this.pageController.cleanUpHighlights());
			await suppress(() => this.pageController.hideMask());
			this.#abortController.abort();
			resolveRunning();
			this.#setStatus(finalStatus);
		}
	}
	/**
	* Merge all tools into a single MacroTool with the following input:
	* - thinking: string
	* - evaluation_previous_goal: string
	* - memory: string
	* - next_goal: string
	* - action: { toolName: toolInput }
	* where action must be selected from tools defined in this.tools
	*/
	#packMacroTool() {
		const tools = this.tools;
		const actionSchemas = Array.from(tools.entries()).map(([toolName, tool]) => {
			return z.object({ [toolName]: tool.inputSchema }).describe(tool.description);
		});
		const actionSchema = z.union(actionSchemas);
		return {
			description: "You MUST call this tool every step!",
			inputSchema: z.object({
				evaluation_previous_goal: z.string().optional(),
				memory: z.string().optional(),
				next_goal: z.string().optional(),
				action: actionSchema
			}),
			execute: async (input) => {
				const signal = this.#abortController.signal;
				signal.throwIfAborted();
				console.log(chalk.blue.bold("MacroTool input"), input);
				const action = input.action;
				const toolName = Object.keys(action)[0];
				const toolInput = action[toolName];
				const reflectionLines = [];
				if (input.evaluation_previous_goal) reflectionLines.push(`✅: ${input.evaluation_previous_goal}`);
				if (input.memory) reflectionLines.push(`💾: ${input.memory}`);
				if (input.next_goal) reflectionLines.push(`🎯: ${input.next_goal}`);
				const reflectionText = reflectionLines.length > 0 ? reflectionLines.join("\n") : "";
				if (reflectionText) console.log(reflectionText);
				const tool = tools.get(toolName);
				assert(tool, `Tool ${toolName} not found`);
				console.log(chalk.blue.bold(`Executing tool: ${toolName}`), toolInput);
				this.#emitActivity({
					type: "executing",
					tool: toolName,
					input: toolInput
				});
				const startTime = Date.now();
				const result = await tool.execute.bind(this)(toolInput, { signal });
				signal.throwIfAborted();
				const duration = Date.now() - startTime;
				console.log(chalk.green.bold(`Tool (${toolName}) executed for ${duration}ms`), result);
				this.#emitActivity({
					type: "executed",
					tool: toolName,
					input: toolInput,
					output: result,
					duration
				});
				if (toolName === "wait") this.#states.totalWaitTime += toolInput?.seconds || 0;
				else this.#states.totalWaitTime = 0;
				return {
					input,
					output: result
				};
			}
		};
	}
	/**
	* Get system prompt, dynamically replace language settings based on configured language
	*/
	#getSystemPrompt() {
		if (this.config.customSystemPrompt) return this.config.customSystemPrompt;
		const targetLanguage = this.config.language === "zh-CN" ? "中文" : "English";
		return system_prompt_default.replace(/Default working language: \*\*.*?\*\*/, `Default working language: **${targetLanguage}**`);
	}
	/**
	* Get instructions from config
	*/
	async #getInstructions() {
		const { instructions, experimentalLlmsTxt } = this.config;
		const systemInstructions = instructions?.system?.trim();
		let pageInstructions;
		const url = this.#states.browserState?.url || "";
		if (instructions?.getPageInstructions && url) try {
			pageInstructions = instructions.getPageInstructions(url)?.trim();
		} catch (error) {
			console.error(chalk.red("[PageAgent] Failed to execute getPageInstructions callback:"), error);
		}
		const llmsTxt = experimentalLlmsTxt && url ? await fetchLlmsTxt(url) : void 0;
		if (!systemInstructions && !pageInstructions && !llmsTxt) return "";
		let result = "<instructions>\n";
		if (systemInstructions) result += `<system_instructions>\n${systemInstructions}\n</system_instructions>\n`;
		if (pageInstructions) result += `<page_instructions>\n${pageInstructions}\n</page_instructions>\n`;
		if (llmsTxt) result += `<llms_txt>\n${llmsTxt}\n</llms_txt>\n`;
		result += "</instructions>\n\n";
		return result;
	}
	/**
	* Generate system observations before each step
	* @todo loop detection
	* @todo console error
	*/
	async #handleObservations(step) {
		if (this.#states.totalWaitTime >= 3) this.pushObservation(`You have waited ${this.#states.totalWaitTime} seconds accumulatively. DO NOT wait any longer unless you have a good reason.`);
		const currentURL = this.#states.browserState?.url || "";
		if (currentURL !== this.#states.lastURL) {
			this.pushObservation(`Page navigated to → ${currentURL}`);
			this.#states.lastURL = currentURL;
			await waitFor(.5);
		}
		const remaining = this.config.maxSteps - step;
		if (remaining === 5) this.pushObservation(`⚠️ Only ${remaining} steps remaining. Consider wrapping up or calling done with partial results.`);
		else if (remaining === 2) this.pushObservation(`⚠️ Critical: Only ${remaining} steps left! You must finish the task or call done immediately.`);
		if (this.#observations.length > 0) {
			for (const content of this.#observations) {
				this.history.push({
					type: "observation",
					content
				});
				console.log(chalk.cyan("Observation:"), content);
			}
			this.#observations = [];
			this.#emitHistoryChange();
		}
	}
	async #assembleUserPrompt() {
		const browserState = this.#states.browserState;
		let prompt = "";
		prompt += await this.#getInstructions();
		const stepCount = this.history.filter((e) => e.type === "step").length;
		prompt += "<agent_state>\n";
		prompt += "<user_request>\n";
		prompt += `${this.task}\n`;
		prompt += "</user_request>\n";
		prompt += "<step_info>\n";
		prompt += `Step ${stepCount + 1} of ${this.config.maxSteps} max possible steps\n`;
		prompt += `Current time: ${(/* @__PURE__ */ new Date()).toLocaleString()}\n`;
		prompt += "</step_info>\n";
		prompt += "</agent_state>\n\n";
		prompt += "<agent_history>\n";
		let stepIndex = 0;
		for (const event of this.history) if (event.type === "step") {
			stepIndex++;
			prompt += `<step_${stepIndex}>\n`;
			prompt += `Evaluation of Previous Step: ${event.reflection.evaluation_previous_goal}\n`;
			prompt += `Memory: ${event.reflection.memory}\n`;
			prompt += `Next Goal: ${event.reflection.next_goal}\n`;
			prompt += `Action Results: ${event.action.output}\n`;
			prompt += `</step_${stepIndex}>\n`;
		} else if (event.type === "observation") prompt += `<sys>${event.content}</sys>\n`;
		else if (event.type === "user_takeover") prompt += `<sys>User took over control and made changes to the page</sys>\n`;
		else if (event.type === "error") {}
		prompt += "</agent_history>\n\n";
		let pageContent = browserState.content;
		if (this.config.transformPageContent) pageContent = await this.config.transformPageContent(pageContent);
		prompt += "<browser_state>\n";
		prompt += browserState.header + "\n";
		prompt += pageContent + "\n";
		prompt += browserState.footer + "\n\n";
		prompt += "</browser_state>\n\n";
		return prompt;
	}
	dispose() {
		console.log("Disposing PageAgent...");
		this.disposed = true;
		this.pageController.dispose();
		this.#abortController.abort();
		this.dispatchEvent(new Event("dispose"));
		this.config.onDispose?.(this);
	}
};
//#endregion
export { PageAgentCore, tool };

//# sourceMappingURL=page-agent-core.js.map