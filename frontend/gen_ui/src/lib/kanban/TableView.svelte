<script lang="ts">
  import * as Table from "$lib/components/ui/table";
  import type { TableProps } from "./types";

  let { props }: { props: TableProps } = $props();

  const title = $derived(typeof props.title === "string" ? props.title : "");
  const columns = $derived(Array.isArray(props.columns) ? props.columns : []);
  const rows = $derived(Array.isArray(props.rows) ? props.rows : []);

  function isNumericColumn(index: number): boolean {
    const values = rows
      .map((row) => (Array.isArray(row) ? row[index] : undefined))
      .filter((value) => value !== null && value !== undefined && value !== "");
    return (
      values.length > 0 &&
      values.every(
        (value) =>
          typeof value === "number" ||
          (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))),
      )
    );
  }
</script>

<div class="genui-table-view min-w-0">
  {#if title}
    <h3 class="mb-2 px-1 text-sm font-medium text-card-foreground">{title}</h3>
  {/if}
  <div class="genui-table-scroll max-h-[420px] overflow-auto rounded-lg border border-border">
    <Table.Root class="w-full border-collapse text-left text-sm">
      <Table.Header>
        <Table.Row class="border-border hover:bg-transparent">
          {#each columns as column, index (index)}
            <Table.Head
              class="sticky top-0 z-10 h-auto border-b border-border bg-muted px-3 py-2 font-medium text-card-foreground {isNumericColumn(
                index,
              )
                ? 'text-right'
                : ''}"
            >
              {column}
            </Table.Head>
          {/each}
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {#each rows as row, rowIndex (rowIndex)}
          <Table.Row class="border-border hover:bg-muted/40">
            {#each columns as _, index (index)}
              <Table.Cell
                class="px-3 py-2 text-card-foreground {isNumericColumn(index) ? 'text-right tabular-nums' : ''}"
              >
                {Array.isArray(row) ? (row[index] ?? "") : ""}
              </Table.Cell>
            {/each}
          </Table.Row>
        {/each}
      </Table.Body>
    </Table.Root>
  </div>
</div>
