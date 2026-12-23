<script lang="ts">
  import type { BaseComponentProps } from "@json-render/svelte";
  import ChartSandbox from "./ChartSandbox.svelte";
  import type { AdvancedChartProps } from "./types";

  let { props }: BaseComponentProps<AdvancedChartProps> = $props();
</script>

<ChartSandbox
  mode="advanced"
  title={props.title ?? null}
  html={props.html ?? ""}
  css={props.css ?? null}
  js={props.js ?? null}
  data={props.data ?? null}
  heightPreset={props.heightPreset ?? "md"}
/>
