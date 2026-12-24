<script lang="ts">
  import type { KpiProps } from "./types";

  let { props }: { props: KpiProps } = $props();
</script>

<div class="genui-kpi-view min-w-0">
  <p class="text-sm text-muted-foreground">{props.label}</p>
  <p class="mt-1 text-2xl font-semibold text-card-foreground">{props.value}</p>
  {#if props.hint}
    <p class="mt-1 text-xs text-muted-foreground">{props.hint}</p>
  {/if}
</div>
