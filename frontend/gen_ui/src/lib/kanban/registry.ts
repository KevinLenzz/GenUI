import { defineRegistry, type ComponentRenderer } from "@json-render/svelte";
import { catalog } from "./catalog";
import AdvancedChart from "./AdvancedChart.svelte";
import AdvancedTable from "./AdvancedTable.svelte";
import DashboardCard from "./DashboardCard.svelte";
import DashboardGrid from "./DashboardGrid.svelte";
import EChart from "./EChart.svelte";
import FlowCanvas from "./FlowCanvas.svelte";
import KpiCard from "./KpiCard.svelte";
import Table from "./Table.svelte";
import TextBlock from "./TextBlock.svelte";

const defined = defineRegistry(catalog, {
  components: {
    DashboardCard,
    KpiCard,
    Table,
    TextBlock,
    EChart,
    AdvancedChart,
    AdvancedTable,
    FlowCanvas,
  },
});

export const registry = defined.registry;
registry.DashboardGrid = DashboardGrid as unknown as ComponentRenderer;
