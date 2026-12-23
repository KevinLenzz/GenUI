<script lang="ts">
  import type { BaseComponentProps } from "@json-render/svelte";
  import ChartSandbox from "./ChartSandbox.svelte";
  import type { EChartProps } from "./types";

  let { props }: BaseComponentProps<EChartProps> = $props();
</script>

<ChartSandbox
  mode="option"
  title={props.title ?? null}
  option={props.option ?? {}}
  heightPreset={props.heightPreset ?? "md"}
/>
