import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/svelte/schema";
import { z } from "zod";
import { m } from "$lib/paraglide/messages.js";

const layoutRules = [
  "根节点必须是 DashboardGrid。",
  "只生成用户要求的内容。网格只包含 DashboardCard，卡片只包含内容组件。单个控件只用一张卡，columns 为 1。不要额外添加指标、标题、解释或图表。",
  "诗句和纯文字用 TextBlock。要求一句诗时只写一句诗，卡片 title 为 null。",
  '直接把数据写进 props，不使用 repeat 或动态表达式。用户允许任意数据时自行生成合理示例，标注为示例数据。',
  '默认图表使用 EChart：props.option 是纯 JSON ECharts option。series 类型仅允许 line/bar/pie/scatter/effectScatter/radar/tree/treemap/sunburst/boxplot/candlestick/heatmap/graph/chord/lines/parallel/sankey/funnel/gauge/pictorialBar/themeRiver。不要函数、HTML、外部 URL、renderItem、custom、geo、graphic。字体、线宽、坐标轴显隐等非配色样式由主题统一注入；颜色可自由配置：可用任意合法 CSS 颜色值（#hex、rgb()/rgba()、hsl()/hsla()、hwb()/lab()/lch()/oklch()、颜色名等）或 ECharts 渐变对象 {type:"linear"|"radial", colorStops:[{offset,color},...]}，可用颜色字段包括 option.color、option.backgroundColor、series[].itemStyle.color、series[].lineStyle.color、series[].areaStyle.color、series[].data[].itemStyle.color，以及 itemStyle/lineStyle/areaStyle/textStyle/axisLine/splitLine 等样式容器内的 color/borderColor/backgroundColor。未指定任何颜色时默认使用当前主题的基础调色板 --chart-1..5（每张独立图表默认从 --chart-1 开始，单图多 series 自动依次取色，随主题切换自动更新）。如果颜色需要跟随主题切换，写主题 token var(--chart-1)..var(--chart-5) 或 var(--primary) 等主题变量；如果用户指定了具体颜色（如红色、蓝色、粉色、#ff0000），必须直接使用用户要求的颜色值，不要替换成主题色、不要拒绝、不要改成 token。多张图表卡片或用户要求不同颜色且没有指定具体颜色时，为每张卡片/每个系列选择不同颜色（可用不同主题 token 或不同具体颜色，例如四张折线图用 #ef4444、#3b82f6、#10b981、#f59e0b 或 var(--chart-1)..var(--chart-4)）；只指定部分颜色时，其余 series 自动用主题基础调色板补足。option 中可用 {"$shared":"/key"} 引用共享数据。',
  '用户只要求修改图表颜色/配色时，只输出颜色相关字段的最小补丁（option.color、option.backgroundColor、series[].itemStyle.color、series[].lineStyle.color、series[].areaStyle.color、data[].itemStyle.color 等），不要修改 heightPreset、网格列数、卡片跨度、数据、标题或其他非颜色样式；只有用户明确要求高度/大小变化时才改 heightPreset。',
  '修改、修复或继续调整已有看板时，只对用户要求改动的元素输出最小补丁，必须完整保留所有未被要求改动或删除的已有卡片、图表（如折线图）、表格、数据和布局；用户抱怨或追问某个问题（例如“为什么只生成了10行”）时，把当前 Spec 作为基础只修正该问题，禁止重建整个看板或删除无关卡片。',
  '高级模式使用 AdvancedChart：页面内 agent 不生成 Svelte/Vue/React 代码或模板语法（Svelte 模板需要编译，浏览器不能直接运行），只直出浏览器原生三件套 html、css、js。props.html 是卡片内原生 HTML 片段（不要 script/iframe/内联事件），props.css 是原生 CSS，props.js 是原生浏览器 JS 函数体（无需 import/export，在 HTML/CSS 挂载后执行，可用 echarts、el、data、api 和 iframe 内 document/window，沙箱默认已加载 Basecoat UI（basecoat.cdn.min.css + basecoat-all.min.js）和 Tailwind 浏览器 Play CDN（@tailwindcss/browser v4）：props.html 默认使用 Basecoat 1.x 语义组件类（如 button.btn 配 data-variant/data-size、input.input、label.label、div.card、span.badge、div.alert、table.table、div.dropdown-menu 等）和 Tailwind 工具类；默认配色使用语义 token 类（bg-background/text-foreground/bg-card/text-card-foreground/bg-primary/text-primary-foreground/bg-secondary/text-secondary-foreground/bg-muted/text-muted-foreground/bg-accent/text-accent-foreground/bg-destructive/text-destructive/border-border/border-input/ring-ring 等）或 CSS 变量 var(--primary)、var(--chart-1..5)、var(--border)、var(--muted-foreground) 等以跟随配色方案；如果用户明确指定具体颜色，可直接使用任意合法 CSS 颜色值（#hex、rgb()/rgba()、hsl()/oklch()、颜色名等）或 ECharts 渐变，不要拒绝或限制用户选色。ECharts 高级代码用 echarts.init(el, "genui", ...) 或读取 --chart-1..5；TanStack Table 用 Basecoat .table/.btn/.input 加语义 Tailwind 类；切换配色方案时页面 UI、Basecoat 直出 UI、ECharts 和 TanStack Table 会同步更新。data 是每个卡片的 JSON 数据。传入的 echarts 是完整 ECharts 实例，支持所有图表与组件直出（custom/renderItem 甘特图、map、chord、gauge、funnel、heatmap、sankey、graph、candlestick、boxplot、radar、scatter、pie、bar、line、tree、treemap、sunburst、themeRiver、pictorialBar、parallel、lines、effectScatter 等一个不落）以及任意卡片内原生交互。api 提供 getShared(key)、setShared(key,value)、patchShared(patch)、onSharedChange(fn) 读写跨卡片共享数据；共享数据更新会自动同步到所有卡片（EChart option 的 $shared 引用和高级卡片监听器）。js 禁止 fetch/网络请求、eval/new Function、import、localStorage/sessionStorage/cookie、parent/top 访问；只能修改卡片 iframe 内 el 和共享数据，不能控制卡片外的宿主控件。传入的 TanStackTable 是 @tanstack/table-core v8 完整核心 API（createTable、getCoreRowModel、getSortedRowModel、getFilteredRowModel、getPaginationRowModel、getGroupedRowModel、getExpandedRowModel、createColumnHelper、filterFns、sortingFns 等，不是 React/Svelte 适配器，没有 flexRender），可与原生 HTML/CSS/JS 一起使用。',
  '交互表格（排序、筛选、分页、分组、展开、行选择等）或需要 TanStack Table 的表格使用 AdvancedTable（AdvancedChart 也可用）：直出原生 html/css/js。js 中用传入的 TanStackTable（@tanstack/table-core v8 原生核心 API，如 createTable、getCoreRowModel、getSortedRowModel、getFilteredRowModel、getPaginationRowModel、getGroupedRowModel、getExpandedRowModel、createColumnHelper、filterFns、sortingFns；不要用 React/Svelte 适配器，也没有 flexRender）构建模型并用原生 DOM 渲染。控制状态：onStateChange 中用 updater 更新 state 并调用 table.setOptions((prev) => ({ ...prev, state })) 后重绘；初始 state 可先建表后赋值为 { ...table.initialState } 再 setOptions。表格外观默认使用 Basecoat .table/.input/.btn 和 Tailwind 语义颜色类以跟随配色方案；用户明确指定具体颜色时可直接使用任意合法 CSS 颜色值，不要限制。简单静态表格仍用 Table。',
  '简单的静态表格、线框表格、数据清单使用 Table 组件，columns 是列名数组，rows 是每行与 columns 等长的二维数组，单元格用字符串或数字，如 columns:["项目","数量"],rows:[["A",42],["B",17]]。需要 TanStack Table 或排序、筛选、分页、分组、行选择等交互时使用 AdvancedTable 直出 html/css/js。禁止用 TextBlock、ASCII 字符画、加号、竖线或 Markdown 表格输出表格。',
  '表格行数必须严格遵守用户要求：用户说 N 行（例如 100 行）时，总数据行数必须恰好是 N 行，标题、汇总和“共 N 行”显示实际总行数。绝不能把每页行数（pageSize，例如 10 行）当成生成行数；分页只是表格展示方式，分页前也必须先生成完整 N 行数据（100 行也可以分页，但必须确实有完整 N 行数据，并明确显示“共 N 行 · 第 x-y 行 · 第 p/total 页”或等效信息；小表也可以滚动展示全部行）。数百/数千/10000 行等大数据使用 AdvancedTable，data 只放 {"rowCount":10000,"seed":42} 这类生成参数，在 js 中用确定性伪随机循环生成全部行（例如 let s = data.seed >>> 0; const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; const rows = Array.from({ length: Math.max(1, Math.floor(Number(data.rowCount) || 用户要求的N)) }, (_, i) => ({ id: i + 1, name: "项目" + (i + 1), amount: Math.round(rand() * 10000) }));），再交给 TanStackTable；大表用 getPaginationRowModel 分页（每页 10-20 行或 50 行，或虚拟滚动只渲染当前页）时必须明确显示总行数。绝对不能把大表的全部行写进任何 JSON 字段（Table.rows、AdvancedTable.data、FlowCanvas 等），也不要在 js 里写巨大的数组字面量，否则模型输出会卡死或超时。表格外观默认使用 Basecoat .table/.btn/.input 和 Tailwind 语义颜色类；用户明确指定具体颜色时可直接使用任意合法 CSS 颜色值。',
  '表格默认按数据的原始顺序显示（例如项目1、项目2、项目3…），除非用户明确要求初始排序，否则不要在 initialState.sorting 中预设任何排序（否则看起来像随机顺序）。点击表头字段排序时必须使用单列排序：th.addEventListener("click", () => header.column.toggleSorting(undefined, false))（或 header.column.toggleSorting()），绝不能把第二个参数传 true（isMulti=true 会让多列同时参与排序、主排序列未变导致点表头没反应，并出现多个表头都显示箭头）。只对 header.column.getIsSorted() 返回 asc/desc 的列显示 ▲/▼，默认最多一列有排序箭头；确保 createTable 已加入 getSortedRowModel: TanStackTable.getSortedRowModel()，点击后通过 onStateChange 更新 state、table.setOptions 并重绘；数值列确保 accessor 返回 number 或配置数值 sortingFn，避免按字符串排序。',
  '当用户要求“折线图和对应的 N 行数据表”、图表与表格联动，或“可以聚焦区域局部视图/区域缩放”的折线图时：1) 折线图必须包含完整 N 行数据的全部 N 个数据点（xAxis.data 和 series.data 长度都等于 N，例如 100 行就是 100 个点），绝不能只使用表格当前页的 rows / pageRows（例如 pageSize=10 的 10 行）作为图表数据；点数较多或需要与可编辑表格联动时优先用 AdvancedChart 在浏览器里生成全部 N 个点，若用 EChart option 也必须把所有 N 个点写全。2) 表格允许分页；分页、排序、筛选只影响表格当前显示，不改变完整 N 行数据，也不影响图表使用的完整数据。3) 需要编辑表格并联动图表时，用 AdvancedChart 画图 + AdvancedTable 画表，两者必须使用完全相同的行对象字段名和逐字一致的确定性生成函数（推荐统一固定为 { id, label, value }，图表和表格都用 r.label / r.value，不要一边用 label/value、另一边用 name/amount/item 导致表格显示 undefined）；表格列定义的 accessorKey 和渲染字段必须与行字段一致（如 accessorKey: "label" 与 "value"），渲染前用 String(row.original.label ?? "")、String(row.original.value ?? "") 兜底，绝不能显示 undefined。4) 读取共享数据前必须校验形状：const stored = api.getShared("/rows"); const rows = Array.isArray(stored) && stored.length === rowCount && stored.every((r) => r && typeof r.label === "string" && Number.isFinite(Number(r.value))) ? stored : generated; 如果共享为空、长度不对或字段不匹配（包括旧看板残留数据），用当前确定性生成器重建并 setShared("/rows", rows) 修复；建议只有 AdvancedTable 端负责初始化/保存完整 N 行共享数据，AdvancedChart 端用相同的生成器兜底并监听 api.onSharedChange((shared) => { if (Array.isArray(shared.rows) && shared.rows.length === rowCount) update(shared.rows); })，不要用不同结构互相覆盖。图表初始化时即使 api.getShared("/rows") 为空或字段不匹配，也必须立即用相同确定性生成器生成的完整 rows 画出全部 N 个点，绝不能渲染空白图表；监听回调遇到 shared.rows 为空、长度不对或字段不匹配时必须忽略，绝不能用空数组覆盖已有图表数据。5) 表格每次编辑/新增/删除后都用完整 rows 更新共享数据（不能只保存当前页），图表每次更新都必须用完整 rows.map(...) 生成 xAxis.data 和 series.data；示例：const rowsForChart = rows.filter(Boolean); chart.setOption({ xAxis: { type: "category", data: rowsForChart.map((r) => String(r.label ?? "")) }, series: [{ type: "line", data: rowsForChart.map((r) => Number(r.value) || 0), smooth: true }], dataZoom: [{ type: "inside" }, { type: "slider", start: 0, end: 100 }] }, true); 其中 rows 必须是完整 N 行而不是分页后的当前页。6) “聚焦区域局部视图”使用 ECharts dataZoom（同时提供 inside 和 slider，如 dataZoom:[{"type":"inside"},{"type":"slider","start":0,"end":100}]），初始展示全部 N 个点，用户可用滚轮/拖动/滑块聚焦局部；dataZoom 只改变可视范围，不能删减数据点。7) 只读对应表格也需用相同的 rowCount/seed 算法或共享完整 rows，保证图表与表格一一对应。',
  '编辑表格联动折线图时必须实时双向同步，禁止给图表写死一套静态数据、或图表和表格各自生成互不关联的数据。可直接采用以下模式：表格端每次输入/修改时更新完整 rows 中对应对象并立即调用 api.setShared("/rows", rows)；图表端初始化调用 applyRows(api.getShared("/rows"))，并注册 api.onSharedChange((shared) => { if (Array.isArray(shared.rows) && shared.rows.length) applyRows(shared.rows); })，其中 applyRows 用 chart.setOption({ xAxis: { type: "category", data: rows.map((r) => String(r.label ?? "")) }, series: [{ type: "line", data: rows.map((r) => Number(r.value) || 0) }], dataZoom: [{ type: "inside" }, { type: "slider", start: 0, end: 100 }] }, true); 表格输入示例：input.addEventListener("input", () => { const target = rows.find((r) => r.id === row.id); if (target) target.value = Number(input.value) || 0; api.setShared("/rows", rows); }); 注意 api.onSharedChange 的回调参数是完整共享对象 shared，不是 rows 数组本身。常见不联动原因：只改表格本地变量没有调用 api.setShared、表格只保存当前页切片、图表没有监听 api.onSharedChange、图表只读一次共享数据、或监听回调里用了错误字段导致异常。必须避免这些问题并确保输入框 input/change 事件即时触发更新，不要只在失焦或保存按钮时更新；监听回调收到空数组或无效 shared.rows 时必须忽略，不能清空已有折线图数据。',
  '无限画布、节点画布必须使用 FlowCanvas 组件，放在 colSpan 为 "full"、rowSpan 为 2 的 DashboardCard 中。画布里的控件写在 nodes 数组里，每个节点包含唯一 id、x、y、kind 和对应控件字段；kind 只能是 TextBlock、KpiCard、EChart 或 Table，不要嵌套 DashboardCard 或 DashboardGrid。EChart 节点用 mode:"option"+option 或 mode:"advanced"+html+css+js+data。需要连线时提供 edges:[{id,source,target,label}]。卡片之间可通过共享数据同步：高级代码使用 api.setShared/patchShared 更新数据，其他高级卡片用 api.onSharedChange 监听，默认 EChart option 使用 {"$shared":"/key"} 占位自动刷新；但不得操作卡片外的宿主控件。',
  '往已有无限画布里生成或修改控件时，基于当前 Spec 只输出增量补丁，不要重建整块看板。追加节点示例：{"op":"add","path":"/elements/<画布元素ID>/props/nodes/-","value":{"id":"n9","x":640,"y":0,"kind":"TextBlock","text":"新增说明"}}；新节点的 x、y 要避开已有节点。',
  "不要输出 className、style 或任何未列出的属性。",
  "图表固定放入 DashboardCard 内部，整体看板网格、卡片内边距/外边距、拖拽把手和卡片样式由系统保留，AI 生成的图表代码不能修改卡片外任何控件。",
];

const staticTableRows = z
  .array(z.array(z.union([z.string(), z.number()])))
  .min(1)
  .max(200, m.error_table_static_limit());

const flowNodeSchema = z.discriminatedUnion("kind", [
  z.object({
    id: z.string().min(1),
    x: z.number(),
    y: z.number(),
    kind: z.literal("TextBlock"),
    text: z.string().trim().min(1),
  }),
  z.object({
    id: z.string().min(1),
    x: z.number(),
    y: z.number(),
    kind: z.literal("KpiCard"),
    label: z.string(),
    value: z.union([z.string(), z.number()]),
    hint: z.string().nullable(),
  }),
  z.object({
    id: z.string().min(1),
    x: z.number(),
    y: z.number(),
    kind: z.literal("EChart"),
    mode: z.enum(["option", "advanced"]).nullable(),
    title: z.string().nullable(),
    option: z.record(z.string(), z.unknown()).nullable(),
    html: z.string().max(30000).nullable(),
    css: z.string().max(20000).nullable(),
    js: z.string().max(30000).nullable(),
    data: z.record(z.string(), z.unknown()).nullable(),
    heightPreset: z.enum(["sm", "md", "lg"]).nullable(),
  }),
  z.object({
    id: z.string().min(1),
    x: z.number(),
    y: z.number(),
    kind: z.literal("Table"),
    title: z.string().nullable(),
    columns: z.array(z.string()).min(1),
    rows: staticTableRows,
  }),
]);

const flowEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  label: z.string().nullable().optional(),
});

const advancedContentProps = z.object({
  title: z.string().nullable(),
  html: z.string().min(1).max(30000),
  css: z.string().max(20000).nullable(),
  js: z.string().max(30000).nullable(),
  data: z.record(z.string(), z.unknown()).nullable(),
  heightPreset: z.enum(["sm", "md", "lg"]).nullable(),
});

export const catalog = defineCatalog(schema, {
  components: {
    DashboardGrid: {
      props: z.object({
        columns: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).nullable(),
      }),
      slots: ["default"],
      description: "看板网格。外层使用容器查询，按 columns 切换 1 到 4 列，并启用 dense 自动补位。",
    },
    DashboardCard: {
      props: z.object({
        title: z.string().nullable(),
        colSpan: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal("full")]).nullable(),
        rowSpan: z.union([z.literal(1), z.literal(2)]).nullable(),
      }),
      slots: ["default"],
      description: "可拖拽的看板卡片。colSpan 为 1、2、3 或 full，rowSpan 为 1 或 2。",
    },
    TextBlock: {
      props: z.object({ text: z.string().trim().min(1) }),
      description: "纯文本或诗句",
    },
    KpiCard: {
      props: z.object({
        label: z.string(),
        value: z.string(),
        hint: z.string().nullable(),
      }),
      description: "单个 KPI 指标，放在 colSpan 为 1 的 DashboardCard 里。",
    },
    EChart: {
      props: z.object({
        title: z.string().nullable(),
        option: z.record(z.string(), z.unknown()),
        heightPreset: z.enum(["sm", "md", "lg"]).nullable(),
      }),
      description:
        "默认安全图表：props.option 是纯 JSON ECharts option，经字段白名单校验，在独立 iframe 沙箱内用 GenUI 主题渲染。未指定颜色时使用当前主题的基础调色板 --chart-1..5（随主题切换）；可用 option.color、option.backgroundColor、series[].itemStyle.color、series[].lineStyle.color、series[].areaStyle.color、data[].itemStyle.color 等字段自由设置任意合法 CSS 颜色（#hex、rgb()/rgba()、hsl()/oklch()、颜色名）或 ECharts 渐变对象，也可使用 var(--chart-1)..var(--chart-5)、var(--primary) 等主题 token 使颜色跟随主题切换。用户指定具体颜色时必须尊重用户颜色，不能限制或替换；多图不同色可每张用不同具体颜色或不同 --chart-N。只改颜色时不要改 heightPreset。可用 {\"$shared\":\"/key\"} 引用跨卡片共享数据并自动同步。禁止函数、HTML、外链资源、renderItem、custom、geo、graphic；需要这些能力用 AdvancedChart。",
    },
    AdvancedChart: {
      props: advancedContentProps,
      description:
        "高级模式：独立 iframe 沙箱直出浏览器原生三件套 html/css/js（不是 Svelte/React/Vue 模板或组件代码，无需编译），并支持 ECharts 所有图表与组件直出（含 custom/renderItem/甘特图、map、chord 等）以及 TanStack Table。html 是原生 HTML 片段，css 是原生 CSS，沙箱默认加载 Basecoat UI 和 Tailwind 浏览器 Play CDN，html 默认用 Basecoat 语义组件类和 Tailwind 语义 token 类（bg-background/text-foreground/bg-card/text-card-foreground/bg-primary/text-primary-foreground/bg-muted/text-muted-foreground/border-border 等）或 var(--chart-1..5) 等 CSS 变量以跟随配色方案；用户指定具体颜色时可直接使用任意合法 CSS 颜色值。js 是原生浏览器 JS 函数体（无需 import/export，HTML/CSS 挂载后执行，可用 echarts、TanStackTable、el、data、api 和 iframe 内 document/window，可返回 chart 实例或清理函数）；data 为 JSON 对象；api 提供 getShared/setShared/patchShared/onSharedChange 跨卡片共享数据（onSharedChange 回调参数是完整共享对象，如 shared.rows），其他卡片的图表会自动同步。带 CSP、超时和 postMessage 数据通道；禁止网络、父页面、宿主 DOM、存储和密钥访问，不能控制卡片外宿主控件。",
    },
    AdvancedTable: {
      props: advancedContentProps,
      description:
        "高级表格：独立 iframe 沙箱直出浏览器原生 html/css/js（不是 Svelte/React/Vue 模板或组件代码），用于 TanStack Table 或任意交互表格。沙箱默认加载 Basecoat UI 和 Tailwind 浏览器 Play CDN，html 默认用 Basecoat .table/.input/.btn 等语义组件类和 Tailwind 语义 token 类或 CSS 变量以跟随配色方案；用户指定具体颜色时可直接使用任意合法 CSS 颜色值。js 可用 TanStackTable（@tanstack/table-core v8 完整核心 API：createTable、getCoreRowModel、getSortedRowModel、getFilteredRowModel、getPaginationRowModel、getGroupedRowModel、getExpandedRowModel、createColumnHelper、filterFns、sortingFns 等；不是 React/Svelte 适配器，没有 flexRender）、echarts、el、data、api。支持排序、筛选、分页、分组、展开、行选择等；默认不预设排序，表头点击使用单列排序 header.column.toggleSorting(undefined, false) 或 toggleSorting()，不要传第二个参数 true；state 用 onStateChange 更新并 table.setOptions({...prev, state}) 同步，初始 state 可从 {...table.initialState} 开始。api 提供跨卡片共享数据同步；带 CSP、超时和沙箱隔离；禁止网络、父页面、宿主 DOM、存储和密钥访问，不能控制卡片外宿主控件。",
    },
    Table: {
      props: z.object({
        title: z.string().nullable(),
        columns: z.array(z.string()).min(1),
        rows: staticTableRows,
      }),
      description:
        "静态数据表格，用于小型表格、线框表格、数据清单（最多 200 行）。columns 是列名数组，rows 是行数组，每行与 columns 等长；单元格用字符串或数字。不要用文本拼表格。大数据量、随机数据或需要排序/筛选/分页时请使用 AdvancedTable 程序化生成。",
    },
    FlowCanvas: {
      props: z.object({
        heightPreset: z.enum(["sm", "md", "lg"]).nullable(),
        nodes: z.array(flowNodeSchema).min(1),
        edges: z.array(flowEdgeSchema).nullable(),
      }),
      description:
        "Svelte Flow 无限画布，可平移、缩放、拖拽节点，用于在卡片中承载控件节点。nodes 每个节点包含唯一 id、x、y、kind（TextBlock/KpiCard/EChart/Table）及对应控件字段；EChart 节点用 mode 选择 option/advanced；edges 可选连线数组。",
    },
  },
  actions: {},
});

const advancedGanttExample = JSON.stringify({
  op: "add",
  path: "/elements/body",
  value: {
    type: "AdvancedChart",
    props: {
      title: "项目甘特图（示例数据）",
      heightPreset: "md",
      html: "<div id=\"chart\" class=\"h-full w-full\"></div>",
      css: "#chart { width: 100%; height: 100%; }",
      js: "const color = getComputedStyle(document.documentElement).getPropertyValue('--chart-1').trim() || '#337ea9';\nconst chart = echarts.init(document.getElementById('chart'), 'genui', { renderer: 'canvas' });\nchart.setOption({\n  grid: { left: 72, right: 20, top: 16, bottom: 28 },\n  xAxis: { type: 'time', min: data.start, max: data.end },\n  yAxis: { type: 'category', data: data.tasks.map((t) => t.name), inverse: true },\n  series: [{\n    type: 'custom',\n    renderItem: (params, api) => {\n      const index = api.value(0);\n      const start = api.coord([api.value(1), index]);\n      const end = api.coord([api.value(2), index]);\n      const height = api.size([0, 1])[1] * 0.5;\n      return {\n        type: 'rect',\n        shape: { x: start[0], y: start[1] - height / 2, width: Math.max(1, end[0] - start[0]), height },\n        style: { fill: color },\n      };\n    },\n    encode: { x: [1, 2], y: 0 },\n    data: data.tasks.map((task, i) => [i, task.start, task.end]),\n  }],\n});\nreturn chart;",
      data: {"start": "2026-01-01", "end": "2026-01-12", "tasks": [{"name": "需求", "start": "2026-01-01", "end": "2026-01-05"}, {"name": "开发", "start": "2026-01-05", "end": "2026-01-11"}]},
    },
    children: [],
  },
});

const advancedExample = JSON.stringify({
  op: "add",
  path: "/elements/body",
  value: {
    type: "AdvancedChart",
    props: {
      title: "高级示例",
      heightPreset: "md",
      html: "<div id=\"chart\" class=\"h-full w-full\"></div>",
      css: "#chart { width: 100%; height: 100%; }",
      js: "const chart = echarts.init(document.getElementById('chart'), 'genui', { renderer: 'canvas' });\nchart.setOption({ xAxis: { type: 'category', data: data.labels }, yAxis: { type: 'value' }, series: [{ type: 'bar', data: data.values }] });\nreturn chart;",
      data: { labels: ["甲", "乙"], values: [12, 25] },
    },
    children: [],
  },
});

const advancedTableExample = JSON.stringify({
  op: "add",
  path: "/elements/body",
  value: {
    type: "AdvancedTable",
    props: {
      title: "TanStack 表格",
      heightPreset: "md",
      html: "<div class=\"flex h-full flex-col gap-2 text-sm text-foreground\">\n  <div class=\"flex flex-wrap items-center gap-2\">\n    <input id=\"query\" type=\"search\" class=\"input max-w-xs\" placeholder=\"筛选...\" />\n    <span id=\"summary\" class=\"text-xs text-muted-foreground\"></span>\n    <button id=\"clear\" type=\"button\" class=\"btn ms-auto\" data-variant=\"outline\" data-size=\"sm\">清空筛选</button>\n  </div>\n  <div class=\"table-container min-h-0 flex-1 overflow-auto rounded-lg border border-border\">\n    <table id=\"table\" class=\"table\"></table>\n  </div>\n  <div class=\"flex items-center justify-end gap-2\">\n    <button id=\"prev\" type=\"button\" class=\"btn\" data-variant=\"outline\" data-size=\"sm\">上一页</button>\n    <span id=\"page\" class=\"text-xs text-muted-foreground\"></span>\n    <button id=\"next\" type=\"button\" class=\"btn\" data-variant=\"outline\" data-size=\"sm\">下一页</button>\n  </div>\n</div>",
      css: "",
      js: "const rows = (data.rows || []).map((row, index) => ({ id: index, label: String(row[0] ?? ''), value: Number(row[1]) || 0 }));\nconst columns = [\n  { accessorKey: 'label', header: '项目' },\n  { accessorKey: 'value', header: '数量' },\n];\nlet state = {};\nconst table = TanStackTable.createTable({\n  data: rows,\n  columns,\n  state,\n  initialState: { pagination: { pageIndex: 0, pageSize: 3 } },\n  onStateChange: (updater) => {\n    state = typeof updater === 'function' ? updater(state) : updater;\n    table.setOptions((prev) => ({ ...prev, state }));\n    render();\n  },\n  getCoreRowModel: TanStackTable.getCoreRowModel(),\n  getSortedRowModel: TanStackTable.getSortedRowModel(),\n  getFilteredRowModel: TanStackTable.getFilteredRowModel(),\n  getPaginationRowModel: TanStackTable.getPaginationRowModel(),\n  globalFilterFn: 'includesString',\n});\nstate = { ...table.initialState };\ntable.setOptions((prev) => ({ ...prev, state }));\nconst tableEl = document.getElementById('table');\nconst queryEl = document.getElementById('query');\nconst clearEl = document.getElementById('clear');\nconst summaryEl = document.getElementById('summary');\nconst pageEl = document.getElementById('page');\nconst prevEl = document.getElementById('prev');\nconst nextEl = document.getElementById('next');\nfunction render() {\n  tableEl.replaceChildren();\n  const headRow = document.createElement('tr');\n  table.getHeaderGroups()[0].headers.forEach((header) => {\n    const th = document.createElement('th');\n    const sorted = header.column.getIsSorted();\n    th.className = 'cursor-pointer select-none';\n    th.textContent = String(header.column.columnDef.header) + (sorted === 'asc' ? ' ▲' : sorted === 'desc' ? ' ▼' : '');\n    th.addEventListener('click', () => header.column.toggleSorting(undefined, false));\n    headRow.appendChild(th);\n  });\n  const thead = document.createElement('thead');\n  thead.appendChild(headRow);\n  const tbody = document.createElement('tbody');\n  const modelRows = table.getRowModel().rows;\n  modelRows.forEach((row) => {\n    const tr = document.createElement('tr');\n    row.getVisibleCells().forEach((cell) => {\n      const td = document.createElement('td');\n      td.textContent = cell.getValue();\n      tr.appendChild(td);\n    });\n    tbody.appendChild(tr);\n  });\n  if (!modelRows.length) {\n    const tr = document.createElement('tr');\n    const td = document.createElement('td');\n    td.colSpan = 2;\n    td.className = 'text-center text-muted-foreground';\n    td.textContent = '暂无数据';\n    tr.appendChild(td);\n    tbody.appendChild(tr);\n  }\n  tableEl.appendChild(thead);\n  tableEl.appendChild(tbody);\n  summaryEl.textContent = table.getFilteredRowModel().rows.length + ' / ' + rows.length + ' 行';\n  pageEl.textContent = (table.getState().pagination.pageIndex + 1) + ' / ' + Math.max(1, table.getPageCount());\n  prevEl.disabled = !table.getCanPreviousPage();\n  nextEl.disabled = !table.getCanNextPage();\n}\nqueryEl.addEventListener('input', () => {\n  table.setGlobalFilter(queryEl.value);\n  table.setPageIndex(0);\n});\nclearEl.addEventListener('click', () => {\n  queryEl.value = '';\n  table.setGlobalFilter('');\n  table.setPageIndex(0);\n});\nprevEl.addEventListener('click', () => table.previousPage());\nnextEl.addEventListener('click', () => table.nextPage());\nrender();",
      data: { rows: [["项目A", 42], ["项目B", 17], ["项目C", 25], ["项目D", 8], ["项目E", 31]] },
    },
    children: [],
  },
});

export const systemPrompt = [
  "只输出 RFC 6902 JSONL，每行一个完整操作，不加 Markdown。修改已有看板时只输出需要的补丁。",
  "新建时先声明全部卡片 ID，然后按卡片逐一输出内容。格式示例（根据需求替换所有内容）：",
  '{"op":"add","path":"/root","value":"grid"}',
  '{"op":"add","path":"/elements/grid","value":{"type":"DashboardGrid","props":{"columns":1},"children":["card"]}}',
  '{"op":"add","path":"/elements/card","value":{"type":"DashboardCard","props":{"title":null,"colSpan":1,"rowSpan":1},"children":["body"]}}',
  '{"op":"add","path":"/elements/body","value":{"type":"EChart","props":{"title":null,"heightPreset":"md","option":{"color":["var(--chart-1)"],"title":{"text":"示例数据"},"tooltip":{"trigger":"axis"},"xAxis":{"type":"category","data":["甲","乙"]},"yAxis":{"type":"value"},"series":[{"type":"line","name":"数量","data":[12,25]}]}},"children":[]}}',
  '多图不同颜色补丁示例：用户指定颜色用具体值，例如 {"op":"replace","path":"/elements/<内容元素ID>/props/option/color","value":["#ef4444"]}（若该路径不存在用 add）；用户未指定具体颜色时四张图可依次使用 ["var(--chart-1)"]..["var(--chart-4)"] 或不同 CSS 颜色。也可以给 series 设置 {"op":"add","path":"/elements/<内容元素ID>/props/option/series/0/itemStyle","value":{"color":"#3b82f6"}} 和 lineStyle 同理。只改颜色时不要补丁 heightPreset。',
  '任意颜色示例：用户说红色/蓝色/粉色时，可在 option.color 写 ["red"]、["#3b82f6"]、["rgb(236,72,153)"]，或在 series itemStyle/lineStyle 中写对应颜色，不要拒绝或改写为用户没要求的主题色；需要渐变时写 {"type":"linear","x":0,"y":0,"x2":0,"y2":1,"colorStops":[{"offset":0,"color":"#f97316"},{"offset":1,"color":"#ec4899"}]}。',
  '表格示例：{"op":"add","path":"/elements/body","value":{"type":"Table","props":{"title":"示例数据","columns":["项目","数量"],"rows":[["A",42],["B",17]]},"children":[]}}',
  '无限画布示例：{"op":"add","path":"/elements/body","value":{"type":"FlowCanvas","props":{"heightPreset":"md","nodes":[{"id":"n1","x":0,"y":0,"kind":"KpiCard","label":"收入","value":"¥128,400","hint":"示例数据"},{"id":"n2","x":320,"y":0,"kind":"EChart","mode":"option","title":null,"option":{"xAxis":{"type":"category","data":["A","B"]},"yAxis":{"type":"value"},"series":[{"type":"line","data":[12,25]}]},"html":null,"css":null,"js":null,"data":null,"heightPreset":"sm"}],"edges":[{"id":"e1","source":"n1","target":"n2","label":null}]},"children":[]}}',
'高级示例：' + advancedExample,
  '高级甘特图示例（custom/renderItem）：' + advancedGanttExample,
  '高级 TanStack 表格示例：' + advancedTableExample,
  "可用组件与属性（nullable 字段可以省略）：",
  ...Object.entries(catalog.data.components).map(
    ([name, component]) => `${name}: ${component.description} ${JSON.stringify(z.toJSONSchema(component.props).properties)}`,
  ),
  ...layoutRules,
].join("\n");
