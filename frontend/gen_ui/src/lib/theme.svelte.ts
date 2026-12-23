import { CHART_PALETTE } from "./kanban/echarts-option";
import { DEFAULT_SCHEME_ID, colorSchemes, findScheme, type ColorScheme } from "./tweakcn-themes";

const STORAGE_KEY = "genui.color-scheme";

function loadSchemeId(): string {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw && colorSchemes.some((scheme) => scheme.id === raw) ? raw : DEFAULT_SCHEME_ID;
  } catch {
    return DEFAULT_SCHEME_ID;
  }
}

function buildCssVars(scheme: ColorScheme): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(scheme.vars)) {
    if (typeof value === "string" && value.trim()) vars[`--${key}`] = value;
  }
  return vars;
}

function paletteFromVars(vars: Record<string, string>): string[] {
  const palette = ["--chart-1", "--chart-2", "--chart-3", "--chart-4", "--chart-5"]
    .map((key) => vars[key])
    .filter((value): value is string => Boolean(value));
  return palette.length ? palette : [...CHART_PALETTE];
}

class ThemeStore {
  selectedId = $state(loadSchemeId());
  scheme = $derived(findScheme(this.selectedId));
  cssVars = $derived(buildCssVars(this.scheme));
  chartPalette = $derived(paletteFromVars(this.cssVars));
  sandboxTheme = $derived({ id: this.scheme.id, vars: this.cssVars });

  select(id: string) {
    if (!colorSchemes.some((scheme) => scheme.id === id)) return;
    this.selectedId = id;
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch (error) {
      console.warn("Could not persist color scheme", error);
    }
    this.apply();
  }

  apply() {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    for (const [name, value] of Object.entries(this.cssVars)) {
      root.style.setProperty(name, value);
    }
    root.dataset.colorScheme = this.scheme.id;
    root.style.colorScheme = "light";
  }
}

export const theme = new ThemeStore();

if (typeof document !== "undefined") theme.apply();
