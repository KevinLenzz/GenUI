(function() {	try {		if (typeof document != "undefined") {			var elementStyle = document.createElement("style");			elementStyle.appendChild(document.createTextNode("._wrapper_1ooyb_1 {\n	position: fixed;\n	inset: 0;\n	z-index: 2147483641; /* 确保在所有元素之上，除了 panel */\n	cursor: wait;\n	overflow: hidden;\n\n	display: none;\n}\n\n._wrapper_1ooyb_1._visible_1ooyb_11 {\n	display: block;\n}\n/* AI 光标样式 */\n._cursor_1dgwb_2 {\n	position: absolute;\n	width: var(--cursor-size, 75px);\n	height: var(--cursor-size, 75px);\n	pointer-events: none;\n	z-index: 10000;\n}\n\n._cursorBorder_1dgwb_10 {\n	position: absolute;\n	width: 100%;\n	height: 100%;\n	background: linear-gradient(45deg, rgb(57, 182, 255), rgb(189, 69, 251));\n	mask-image: url(\"data:image/svg+xml,%3csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20100%20100'%20fill='none'%3e%3cg%3e%3cpath%20d='M%2015%2042%20L%2015%2036.99%20Q%2015%2031.99%2023.7%2031.99%20L%2028.05%2031.99%20Q%2032.41%2031.99%2032.41%2021.99%20L%2032.41%2017%20Q%2032.41%2012%2041.09%2016.95%20L%2076.31%2037.05%20Q%2085%2042%2076.31%2046.95%20L%2041.09%2067.05%20Q%2032.41%2072%2032.41%2062.01%20L%2032.41%2057.01%20Q%2032.41%2052.01%2023.7%2052.01%20L%2019.35%2052.01%20Q%2015%2052.01%2015%2047.01%20Z'%20fill='none'%20stroke='%23000000'%20stroke-width='6'%20stroke-miterlimit='10'%20style='stroke:%20light-dark(rgb(0,%200,%200),%20rgb(255,%20255,%20255));'/%3e%3c/g%3e%3c/svg%3e\");\n	mask-size: 100% 100%;\n	mask-repeat: no-repeat;\n\n	transform-origin: center;\n	transform: rotate(-135deg) scale(1.2);\n	margin-left: -10px;\n	margin-top: -18px;\n}\n\n._cursorFilling_1dgwb_25 {\n	position: absolute;\n	width: 100%;\n	height: 100%;\n	background: url(\"data:image/svg+xml,%3csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20100%20100'%3e%3cdefs%3e%3c/defs%3e%3cg%20xmlns='http://www.w3.org/2000/svg'%20style='filter:%20drop-shadow(light-dark(rgba(0,%200,%200,%200.4),%20rgba(237,%20237,%20237,%200.4))%203px%204px%204px);'%3e%3cpath%20d='M%2015%2042%20L%2015%2036.99%20Q%2015%2031.99%2023.7%2031.99%20L%2028.05%2031.99%20Q%2032.41%2031.99%2032.41%2021.99%20L%2032.41%2017%20Q%2032.41%2012%2041.09%2016.95%20L%2076.31%2037.05%20Q%2085%2042%2076.31%2046.95%20L%2041.09%2067.05%20Q%2032.41%2072%2032.41%2062.01%20L%2032.41%2057.01%20Q%2032.41%2052.01%2023.7%2052.01%20L%2019.35%2052.01%20Q%2015%2052.01%2015%2047.01%20Z'%20fill='%23ffffff'%20stroke='none'%20style='fill:%20%23ffffff;'/%3e%3c/g%3e%3c/svg%3e\");\n	background-size: 100% 100%;\n	background-repeat: no-repeat;\n\n	transform-origin: center;\n	transform: rotate(-135deg) scale(1.2);\n	margin-left: -10px;\n	margin-top: -18px;\n}\n\n._cursorRipple_1dgwb_39 {\n	position: absolute;\n	width: 100%;\n	height: 100%;\n	pointer-events: none;\n	margin-left: -50%;\n	margin-top: -50%;\n\n	&::after {\n		content: '';\n		opacity: 0;\n		position: absolute;\n		inset: 0;\n		border: 4px solid rgba(57, 182, 255, 1);\n		border-radius: 50%;\n	}\n}\n\n._cursor_1dgwb_2._clicking_1dgwb_57 ._cursorRipple_1dgwb_39::after {\n	animation: _cursor-ripple_1dgwb_1 300ms ease-out forwards;\n}\n\n@keyframes _cursor-ripple_1dgwb_1 {\n	0% {\n		transform: scale(0);\n		opacity: 1;\n	}\n	100% {\n		transform: scale(2);\n		opacity: 0;\n	}\n}"));			document.head.appendChild(elementStyle);		}	} catch (e) {		console.error("vite-plugin-css-injected-by-js", e);	}})();
import { Motion } from "ai-motion";
//#region src/mask/checkDarkMode.ts
/**
* A comprehensive function to determine if the page is currently in a dark theme.
* Heuristic check. Only work for common patterns. Return false by default.
*/
function isPageDark() {
	try {
		if (hasDarkModeClass()) return true;
		if (hasDarkModeDataAttribute()) return true;
		if (isColorSchemeDark()) return true;
		if (isBackgroundDark()) return true;
		if (isMainContentBackgroundDark()) return true;
		if (isTextColorLight()) return true;
		return false;
	} catch (error) {
		console.warn("Error determining if page is dark:", error);
		return false;
	}
}
/**
* Checks for common dark mode CSS classes on the html or body elements.
*/
function hasDarkModeClass() {
	const DEFAULT_DARK_MODE_CLASSES = [
		"dark",
		"dark-mode",
		"theme-dark",
		"night",
		"night-mode"
	];
	const htmlElement = document.documentElement;
	const bodyElement = document.body || document.documentElement;
	for (const className of DEFAULT_DARK_MODE_CLASSES) if (htmlElement.classList.contains(className) || bodyElement?.classList.contains(className)) return true;
	return false;
}
/**
* Some UI frameworks use data attributes to indicate theme
*/
function hasDarkModeDataAttribute() {
	const htmlElement = document.documentElement;
	const bodyElement = document.body || document.documentElement;
	for (const attr of [
		"data-theme",
		"data-color-mode",
		"data-bs-theme",
		"data-mui-color-scheme"
	]) {
		const bodyValue = bodyElement?.getAttribute(attr);
		const htmlValue = htmlElement.getAttribute(attr);
		if (bodyValue?.toLowerCase() === "dark" || htmlValue?.toLowerCase() === "dark") return true;
	}
	return false;
}
/**
* Checks the CSS `color-scheme` property and `<meta name="color-scheme">` tag.
* Only "dark"/"only dark" counts as dark; "light dark" is ambiguous and ignored.
*/
function isColorSchemeDark() {
	const metaContent = document.querySelector("meta[name=\"color-scheme\"]")?.content.toLowerCase();
	if (metaContent === "dark" || metaContent === "only dark") return true;
	const colorScheme = window.getComputedStyle(document.documentElement).getPropertyValue("color-scheme").trim().toLowerCase();
	return colorScheme === "dark" || colorScheme === "only dark";
}
/**
* Checks the background color of the body element to determine if the page is dark.
*/
function isBackgroundDark() {
	const htmlStyle = window.getComputedStyle(document.documentElement);
	const bodyStyle = window.getComputedStyle(document.body || document.documentElement);
	const htmlBgColor = htmlStyle.backgroundColor;
	const bodyBgColor = bodyStyle.backgroundColor;
	if (isColorDark(bodyBgColor)) return true;
	else if (bodyBgColor === "transparent" || bodyBgColor.startsWith("rgba(0, 0, 0, 0)")) return isColorDark(htmlBgColor);
	return false;
}
/**
* Checks if the text color on the body is light, which implies a dark background.
*/
function isTextColorLight() {
	/** Luminance (0-255) above which body text is considered light */
	const LIGHT_TEXT_LUMINANCE = 200;
	const luminance = getLuminance(window.getComputedStyle(document.body || document.documentElement).color);
	return luminance !== null && luminance > LIGHT_TEXT_LUMINANCE;
}
/**
* Checks the background color of major layout elements (#app, #root, etc.).
* Many SPAs render into a container that may have its own dark background while
* <body> remains transparent.
*/
function isMainContentBackgroundDark() {
	const { innerWidth: vw, innerHeight: vh } = window;
	const minArea = vw * vh * .5;
	for (const selector of [
		"#app",
		"#root",
		"#__next"
	]) {
		const el = document.querySelector(selector);
		if (!el) continue;
		const rect = el.getBoundingClientRect();
		if (rect.width * rect.height < minArea) continue;
		if (isColorDark(window.getComputedStyle(el).backgroundColor)) return true;
	}
	return false;
}
/**
* Parses an RGB or RGBA color string and returns an object with r, g, b properties.
* @param {string} colorString - e.g., "rgb(34, 34, 34)" or "rgba(0, 0, 0, 0.5)"
* @returns {{r: number, g: number, b: number}|null}
*/
function parseRgbColor(colorString) {
	const rgbMatch = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(colorString);
	if (!rgbMatch) return null;
	return {
		r: parseInt(rgbMatch[1]),
		g: parseInt(rgbMatch[2]),
		b: parseInt(rgbMatch[3])
	};
}
/**
* Calculates the perceived luminance (0-255) of a CSS color string.
* @param {string} colorString - e.g., "rgb(50, 50, 50)" or "rgba(0, 0, 0, 0.5)"
* @returns {number|null} - The luminance, or null if the color is transparent or unparseable.
*/
function getLuminance(colorString) {
	if (!colorString || colorString === "transparent" || colorString.startsWith("rgba(0, 0, 0, 0)")) return null;
	const rgb = parseRgbColor(colorString);
	if (!rgb) return null;
	return .299 * rgb.r + .587 * rgb.g + .114 * rgb.b;
}
/**
* Determines if a color is "dark" based on its calculated luminance.
* @param {string} colorString - The CSS color string (e.g., "rgb(50, 50, 50)").
* @param {number} threshold - A value between 0 and 255. Colors with luminance below this will be considered dark. Default is 128.
*/
function isColorDark(colorString, threshold = 128) {
	const luminance = getLuminance(colorString);
	return luminance !== null && luminance < threshold;
}
var SimulatorMask_module_default = {
	wrapper: "_wrapper_1ooyb_1",
	visible: "_visible_1ooyb_11"
};
var cursor_module_default = {
	cursor: "_cursor_1dgwb_2",
	cursorBorder: "_cursorBorder_1dgwb_10",
	cursorFilling: "_cursorFilling_1dgwb_25",
	cursorRipple: "_cursorRipple_1dgwb_39",
	clicking: "_clicking_1dgwb_57",
	"cursor-ripple": "_cursor-ripple_1dgwb_1"
};
//#endregion
//#region src/mask/SimulatorMask.ts
var SimulatorMask = class extends EventTarget {
	shown = false;
	wrapper = document.createElement("div");
	motion = null;
	#disposed = false;
	#cursor = document.createElement("div");
	#currentCursorX = 0;
	#currentCursorY = 0;
	#targetCursorX = 0;
	#targetCursorY = 0;
	constructor() {
		super();
		this.wrapper.id = "page-agent-runtime_simulator-mask";
		this.wrapper.className = SimulatorMask_module_default.wrapper;
		this.wrapper.setAttribute("data-browser-use-ignore", "true");
		this.wrapper.setAttribute("data-page-agent-ignore", "true");
		try {
			const motion = new Motion({
				mode: isPageDark() ? "dark" : "light",
				styles: {
					position: "absolute",
					inset: "0"
				}
			});
			this.motion = motion;
			this.wrapper.appendChild(motion.element);
			motion.autoResize(this.wrapper);
		} catch (e) {
			console.warn("[SimulatorMask] Motion overlay unavailable:", e);
		}
		this.wrapper.addEventListener("click", (e) => {
			e.stopPropagation();
			e.preventDefault();
		});
		this.wrapper.addEventListener("mousedown", (e) => {
			e.stopPropagation();
			e.preventDefault();
		});
		this.wrapper.addEventListener("mouseup", (e) => {
			e.stopPropagation();
			e.preventDefault();
		});
		this.wrapper.addEventListener("mousemove", (e) => {
			e.stopPropagation();
			e.preventDefault();
		});
		this.wrapper.addEventListener("wheel", (e) => {
			e.stopPropagation();
			e.preventDefault();
		});
		this.wrapper.addEventListener("keydown", (e) => {
			e.stopPropagation();
			e.preventDefault();
		});
		this.wrapper.addEventListener("keyup", (e) => {
			e.stopPropagation();
			e.preventDefault();
		});
		this.#createCursor();
		document.body.appendChild(this.wrapper);
		this.#moveCursorToTarget();
		const movePointerToListener = (event) => {
			const { x, y } = event.detail;
			this.setCursorPosition(x, y);
		};
		const clickPointerListener = () => {
			this.triggerClickAnimation();
		};
		const enablePassThroughListener = () => {
			this.wrapper.style.pointerEvents = "none";
		};
		const disablePassThroughListener = () => {
			this.wrapper.style.pointerEvents = "auto";
		};
		window.addEventListener("PageAgent::MovePointerTo", movePointerToListener);
		window.addEventListener("PageAgent::ClickPointer", clickPointerListener);
		window.addEventListener("PageAgent::EnablePassThrough", enablePassThroughListener);
		window.addEventListener("PageAgent::DisablePassThrough", disablePassThroughListener);
		this.addEventListener("dispose", () => {
			window.removeEventListener("PageAgent::MovePointerTo", movePointerToListener);
			window.removeEventListener("PageAgent::ClickPointer", clickPointerListener);
			window.removeEventListener("PageAgent::EnablePassThrough", enablePassThroughListener);
			window.removeEventListener("PageAgent::DisablePassThrough", disablePassThroughListener);
		});
	}
	#createCursor() {
		this.#cursor.className = cursor_module_default.cursor;
		const rippleContainer = document.createElement("div");
		rippleContainer.className = cursor_module_default.cursorRipple;
		this.#cursor.appendChild(rippleContainer);
		const fillingLayer = document.createElement("div");
		fillingLayer.className = cursor_module_default.cursorFilling;
		this.#cursor.appendChild(fillingLayer);
		const borderLayer = document.createElement("div");
		borderLayer.className = cursor_module_default.cursorBorder;
		this.#cursor.appendChild(borderLayer);
		this.wrapper.appendChild(this.#cursor);
	}
	#moveCursorToTarget() {
		if (this.#disposed) return;
		const newX = this.#currentCursorX + (this.#targetCursorX - this.#currentCursorX) * .2;
		const newY = this.#currentCursorY + (this.#targetCursorY - this.#currentCursorY) * .2;
		const xDistance = Math.abs(newX - this.#targetCursorX);
		if (xDistance > 0) {
			if (xDistance < 2) this.#currentCursorX = this.#targetCursorX;
			else this.#currentCursorX = newX;
			this.#cursor.style.left = `${this.#currentCursorX}px`;
		}
		const yDistance = Math.abs(newY - this.#targetCursorY);
		if (yDistance > 0) {
			if (yDistance < 2) this.#currentCursorY = this.#targetCursorY;
			else this.#currentCursorY = newY;
			this.#cursor.style.top = `${this.#currentCursorY}px`;
		}
		requestAnimationFrame(() => this.#moveCursorToTarget());
	}
	setCursorPosition(x, y) {
		if (this.#disposed) return;
		this.#targetCursorX = x;
		this.#targetCursorY = y;
	}
	triggerClickAnimation() {
		if (this.#disposed) return;
		this.#cursor.classList.remove(cursor_module_default.clicking);
		this.#cursor.getBoundingClientRect();
		this.#cursor.classList.add(cursor_module_default.clicking);
	}
	show() {
		if (this.shown || this.#disposed) return;
		this.shown = true;
		this.motion?.start();
		this.motion?.fadeIn();
		this.wrapper.classList.add(SimulatorMask_module_default.visible);
		this.#currentCursorX = window.innerWidth / 2;
		this.#currentCursorY = window.innerHeight / 2;
		this.#targetCursorX = this.#currentCursorX;
		this.#targetCursorY = this.#currentCursorY;
		this.#cursor.style.left = `${this.#currentCursorX}px`;
		this.#cursor.style.top = `${this.#currentCursorY}px`;
	}
	hide() {
		if (!this.shown || this.#disposed) return;
		this.shown = false;
		this.motion?.fadeOut();
		this.motion?.pause();
		this.#cursor.classList.remove(cursor_module_default.clicking);
		setTimeout(() => {
			this.wrapper.classList.remove(SimulatorMask_module_default.visible);
		}, 800);
	}
	dispose() {
		this.#disposed = true;
		this.motion?.dispose();
		this.wrapper.remove();
		this.dispatchEvent(new Event("dispose"));
	}
};
//#endregion
export { SimulatorMask };

//# sourceMappingURL=SimulatorMask-Dq2GJqJc.js.map