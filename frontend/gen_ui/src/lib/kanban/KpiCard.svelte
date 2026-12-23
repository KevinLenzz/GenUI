<script lang="ts">
  import type { BaseComponentProps } from "@json-render/svelte";
  import KpiView from "./KpiView.svelte";
  import type { KpiProps } from "./types";

  let { props }: BaseComponentProps<KpiProps> = $props();
</script>

<KpiView {props} />
