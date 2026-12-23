<script lang="ts">
  import type { BaseComponentProps } from "@json-render/svelte";
  import TableView from "./TableView.svelte";
  import type { TableProps } from "./types";

  let { props }: BaseComponentProps<TableProps> = $props();
</script>

<TableView {props} />
