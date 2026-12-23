/** Complete class strings so Tailwind v4's scanner does not drop them. */
export const columnClasses = {
  1: "grid grid-cols-1 grid-flow-dense gap-4",
  2: "grid grid-cols-1 grid-flow-dense gap-4 @md:grid-cols-2",
  3: "grid grid-cols-1 grid-flow-dense gap-4 @md:grid-cols-2 @xl:grid-cols-3",
  4: "grid grid-cols-1 grid-flow-dense gap-4 @md:grid-cols-2 @xl:grid-cols-3 @4xl:grid-cols-4",
} as const;

export const colSpanClasses = {
  1: "@md:col-span-1",
  2: "@md:col-span-2",
  3: "@md:col-span-2 @xl:col-span-3",
  full: "col-span-full",
} as const;

export const rowSpanClasses = {
  1: "row-span-1",
  2: "@md:row-span-2",
} as const;

export const heightClasses = {
  sm: "h-40",
  md: "h-64",
  lg: "h-80",
} as const;

export type Columns = keyof typeof columnClasses;
export type ColSpan = keyof typeof colSpanClasses;
export type RowSpan = keyof typeof rowSpanClasses;
export type HeightPreset = keyof typeof heightClasses;

export function columnsOf(value: unknown): Columns {
  return value === 1 || value === 2 || value === 3 || value === 4 ? value : 4;
}

export function colSpanOf(value: unknown): ColSpan {
  return value === 1 || value === 2 || value === 3 || value === "full" ? value : 1;
}

export function rowSpanOf(value: unknown): RowSpan {
  return value === 2 ? 2 : 1;
}

export function heightOf(value: unknown): HeightPreset {
  return value === "sm" || value === "md" || value === "lg" ? value : "md";
}
