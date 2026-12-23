export type ChartHeightPreset = "sm" | "md" | "lg";

export type EChartProps = {
  title: string | null;
  option: Record<string, unknown>;
  heightPreset: ChartHeightPreset | null;
};

export type AdvancedChartProps = {
  title: string | null;
  html: string;
  css: string | null;
  js: string | null;
  data: Record<string, unknown> | null;
  heightPreset: ChartHeightPreset | null;
};

export type AdvancedTableProps = AdvancedChartProps;

export type Cell = string | number;

export type TableProps = {
  title: string | null;
  columns: string[];
  rows: Cell[][];
};

export type KpiProps = {
  label: string;
  value: string | number;
  hint: string | null;
};

export type FlowNode =
  | { id: string; x: number; y: number; kind: "TextBlock"; text: string }
  | {
      id: string;
      x: number;
      y: number;
      kind: "KpiCard";
      label: string;
      value: string | number;
      hint: string | null;
    }
  | {
      id: string;
      x: number;
      y: number;
      kind: "EChart";
      mode?: "option" | "advanced" | null;
      title: string | null;
      option?: Record<string, unknown> | null;
      html?: string | null;
      css?: string | null;
      js?: string | null;
      data?: Record<string, unknown> | null;
      heightPreset: ChartHeightPreset | null;
    }
  | {
      id: string;
      x: number;
      y: number;
      kind: "Table";
      title: string | null;
      columns: string[];
      rows: Cell[][];
    };

export type FlowEdge = {
  id: string;
  source: string;
  target: string;
  label?: string | null;
};

export type FlowCanvasProps = {
  heightPreset?: ChartHeightPreset | null;
  nodes: FlowNode[];
  edges?: FlowEdge[] | null;
};
