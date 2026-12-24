import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/svelte/schema";
import { z } from "zod";
import { m } from "$lib/paraglide/messages.js";
import { ECHARTS_EXAMPLES_REFERENCE } from "./echarts-examples";

const layoutRules = [
  "根节点必须是 DashboardGrid。只生成用户要求的内容；网格只包含 DashboardCard，卡片只包含内容组件，不要额外添加指标、标题、解释或图表。单个控件只用一张卡、columns 为 1；多控件按用户布局意图选择列数和卡片跨度。",
  "先理解用户真实意图，再决定生成或修改什么：结合对话上下文和当前看板，判断用户是在创建/修改控件、修复问题、调整数据/样式/交互、只读提问还是页面操作；不要依赖固定关键词或句式模板机械匹配。修改、修复或追问已有看板时，默认保留所有未被要求改动的已有卡片、图表、表格、数据、样式和布局，只输出满足意图的最小必要增量补丁；只有用户明确要求全新看板或重置时才重建整个看板。用户只提到某一方面（如颜色、高度、行数、联动、排序）时，不要顺手修改无关属性；用户是在反馈现象或问题时，要推断根因并只修正对应控件及真正相关的部分。",
    "根据文字复杂度自动选择渲染方式：简短单句、纯文案、诗句或一句话摘要用 TextBlock；较复杂的文字内容（多段落、标题、分节、列表/步骤、说明文档、引用、代码块、Markdown 表格等）必须自动使用 AdvancedChart + 内置 Cherry Markdown 渲染，不能把 Markdown 源码直接塞进 TextBlock，也不要等用户明确说“Markdown/Cherry Markdown”才切换。只要内容涉及流程、步骤流转、时序、架构、状态机、关系图、时间线、思维导图等，自动用 Cherry Markdown 的 Mermaid 代码块（```mermaid）表示；只要内容涉及数学公式、方程、符号推导等，自动使用 LaTeX（行内 $...$、块级 $$...$$ 或 ```math/katex/latex 代码块）。使用 Cherry Markdown 时默认必须提供纯编辑（editOnly）、纯预览（previewOnly）、双栏对比（edit&preview）三枚按钮，在同一容器/同一实例内通过 cherry.switchModel(...) 无缝切换，主题默认即时跟随右上角配色方案菜单；简单文字不要过度添加 Markdown/Mermaid/LaTeX。",
  "默认图表使用 EChart：props.option 是纯 JSON ECharts option。series 类型仅允许 line/bar/pie/scatter/effectScatter/radar/tree/treemap/sunburst/boxplot/candlestick/heatmap/graph/chord/lines/parallel/sankey/funnel/gauge/pictorialBar/themeRiver。不要函数、HTML、外部 URL、renderItem、custom、geo、graphic。字体、线宽、坐标轴显隐等非配色样式由主题统一注入；颜色既要有稳定基础配色，也要允许用户自由选色：未指定颜色时默认使用当前主题基础调色板 --chart-1..5（每张独立图表默认从 --chart-1 开始，单图多 series 自动依次取色，随主题切换自动更新）；需要颜色跟随主题时写 var(--chart-1)..var(--chart-5)、var(--primary) 等主题变量 token；用户明确指定任何具体颜色时，直接使用合法 CSS 颜色值（#hex、rgb()/rgba()、hsl()/hsla()、oklch()、颜色名等）或 ECharts 渐变对象 {type:\"linear\"|\"radial\", colorStops:[{offset,color},...]}，不要替换成主题色或拒绝。可用颜色字段包括 option.color、option.backgroundColor、series[].itemStyle.color、series[].lineStyle.color、series[].areaStyle.color、series[].data[].itemStyle.color，以及 itemStyle/lineStyle/areaStyle/textStyle/axisLine/splitLine 等样式容器内的 color/borderColor/backgroundColor。多图表需要不同颜色时根据用户意图为每张/每系列选择不同颜色（显式颜色或不同主题 token 均可），未指定的 series 用主题基础调色板补足。option 中可用 {\"$shared\":\"/key\"} 引用共享数据。",
  "高级模式使用 AdvancedChart：只生成浏览器原生三件套 html/css/js（不是 Svelte/React/Vue 模板或组件代码），支持完整 ECharts 与任意卡片内原生交互。props.html 是原生 HTML 片段（不要 script/iframe/内联事件），props.css 是原生 CSS，props.js 是原生浏览器 JS 函数体（无需 import/export，在 HTML/CSS 挂载后执行，可用 echarts、el、data、api、TanStackTable 和 iframe 内 document/window，可返回 chart 实例或清理函数）。沙箱已加载 Basecoat UI 与 Tailwind 浏览器 Play CDN，默认使用 Basecoat 语义组件类和 Tailwind 语义 token/CSS 变量；用户明确指定具体颜色时可直接使用任意合法 CSS 颜色值，不要限制。api 提供 getShared(key)、setShared(key,value)、patchShared(patch)、onSharedChange(fn) 读写跨卡片共享数据（onSharedChange 回调参数是完整共享对象）；共享数据更新会同步到高级卡片和 EChart 的 $shared 引用。切换配色方案时页面 UI、生成卡片、ECharts 和 TanStack Table 会同步更新。js 禁止 fetch/网络请求、eval/new Function、import、localStorage/sessionStorage/cookie、parent/top 访问；只能修改卡片 iframe 内内容和共享数据，不能控制卡片外宿主控件。",
  "卡片内 3D / Three.js 直出使用 AdvancedChart + 沙箱内置的 A-Frame 1.8（无需编译、无需联网）：优先直接输出声明式 HTML 标签（<a-scene embedded>、<a-box>、<a-sphere>、<a-cylinder>、<a-plane>、<a-sky>、<a-light>、<a-entity camera>、<a-gltf-model> 等），用 css 让 a-scene 填满卡片即可直接渲染 3D 场景。需要鼠标/光标交互时在场景或相机上配置 cursor=\"rayOrigin: mouse\" 和 raycaster，给可交互实体加 class 或 selector；交互逻辑用原生 DOM 事件（click/mouseenter/mouseleave）监听并通过 setAttribute 或组件数据更新实体属性，无需手写命令式 Three.js 渲染循环、相机矩阵和 Raycaster 射线检测。后续局部更新也通过 setAttribute 驱动，或通过 js 使用 A-Frame/Three.js 实体 API。禁止外链 3D 模型、纹理、字体或网络资源，优先使用基础几何体、程序化几何、内联 data/blob 或示例数据。当用户要求生成具体 3D 模型（如 3D 马、动物、车辆、建筑等）时，不能使用外部模型 URL，也不能只放一个基础几何体冒充；必须用多个基础几何体（a-box、a-sphere、a-cylinder、a-cone、a-torus 等）组合成可辨认造型（例如马由躯干、脖子、头、口鼻、四肢、尾巴、鬃毛和耳朵组成），可放在 <a-entity> 中整体旋转/缩放。A-Frame 的 3D 能力也可用于 echarts-gl 未加载的 3D/GL 示例（如 3D 柱状图、曲面、地球、散点等）的近似实现；若用户只是要普通 2D 数据可视化，仍优先用 EChart。",
  "Markdown 编辑/预览卡片使用 AdvancedChart + 原生 HTML/CSS/JS + 沙箱内置 Cherry Markdown 0.11（含 Mermaid 图表与 KaTeX LaTeX 公式，完全离线；当 JS/HTML 中出现 Cherry 时沙箱会自动加载 Cherry、KaTeX 及主题样式，暴露全局 Cherry 与 katex，无需也不能引用外部 CDN）。只要用户要求生成 Markdown / Cherry Markdown 卡片，或用户需求属于较复杂文字内容、流程/架构/关系图、数学公式等（无论用户是否提到模式按钮、Mermaid、LaTeX 或主题），默认就必须同时提供三枚模式切换按钮——纯编辑（editOnly）、纯预览（previewOnly）、双栏对比（edit&preview）——并默认调用同一个 cherry 实例的 switchModel(...) 在同一容器/同一实例内无缝切换（初始默认 edit&preview），不要只在用户明确要求按钮时才提供；默认主题必须自动、即时跟随右上角“配色方案”菜单（通过沙箱主题桥接 CSS 变量同步编辑区、预览区、工具栏、表格、代码块等，无需用户额外要求或调用 setTheme），不要写死颜色。在 html 中放置容器（如 <div id=\"markdown-container\" class=\"h-full w-full\"></div>），在 js 中用 const cherry = new Cherry({ id: \"markdown-container\", value: initialMarkdown, editor: { defaultModel: \"edit&preview\", height: \"100%\" }, engine: { syntax: { mathBlock: { engine: \"katex\" }, inlineMath: { engine: \"katex\" } } } }) 创建实例，并调用 Cherry 自带的 cherry.switchModel(\"editOnly\" | \"previewOnly\" | \"edit&preview\") 在同一个容器内无缝切换纯编辑、纯预览/渲染和双栏对比模式；用页面按钮或工具栏调用 switchModel 即可，不要重新创建实例或移动容器。Mermaid 使用 ```mermaid 代码块，LaTeX 使用 $...$ / $$...$$ 或 ```math/katex/latex 代码块；模型要主动根据内容类型判断何时需要 Mermaid/LaTeX，不要等用户点名。必须返回清理函数 return () => cherry.destroy()；用 cherry.getMarkdown() 读取编辑结果，onChange 时可通过共享数据 api 同步。Cherry 主题已由沙箱通过 CSS 变量自动同步当前配色方案（背景、文字、边框、主色、表格、代码块等），不要写死颜色或依赖外部主题；不要使用 PlantUML（需要联网）或外链图片/字体/脚本。",
  "交互表格（排序、筛选、分页、分组、展开、行选择、可编辑）或程序化数据表使用 AdvancedTable，简单静态小表用 Table（最多 200 行）。AdvancedTable 用传入的 TanStackTable 核心 API（@tanstack/table-core v8 原生核心 API：createTable、getCoreRowModel、getSortedRowModel、getFilteredRowModel、getPaginationRowModel、getGroupedRowModel、getExpandedRowModel、createColumnHelper、filterFns、sortingFns 等；不是 React/Svelte 适配器，没有 flexRender）构建模型并原生 DOM 渲染；状态通过 onStateChange 更新 state、调用 table.setOptions((prev) => ({ ...prev, state })) 并重绘，初始 state 可从 {...table.initialState} 同步。表格外观默认使用 Basecoat .table/.input/.btn 与 Tailwind 语义类以跟随主题；用户明确指定颜色时可直接使用任意合法 CSS 颜色值。禁止用 TextBlock、ASCII 字符画、Markdown 或竖线拼表格。",
  "严格遵守用户指定的数据量、分页、排序、筛选等数量与交互约束：总数据行数必须等于用户要求的行数，绝不能把每页行数（pageSize）当成总行数；分页、排序、筛选只影响视图，不改变完整数据集，并应清晰显示总行数、当前范围和页码（或滚动展示全部行）。数百/数千/10000 行等大数据使用 AdvancedTable，data 只放 {\"rowCount\":10000,\"seed\":42} 这类生成参数，在 js 中用确定性伪随机循环 Array.from({ length: Math.max(1, Math.floor(Number(data.rowCount) || 用户要求的N)) }, ...) 在浏览器中生成全部 N 行，再按数据量选择 TanStack 分页（每页合理行数）或虚拟滚动并明确显示总行数。绝对不能把大表的全部行写进任何 JSON 字段（Table.rows、AdvancedTable.data、FlowCanvas 等），也不要在 js 里写巨大的数组字面量，否则模型输出会卡死或超时。",
  "表格默认按数据原始顺序展示，除非用户明确要求初始排序，否则不要预设 initialState.sorting。表头点击按常规表格行为只切换当前列的单列排序（除非用户明确要求多列排序），正确更新排序状态、表头箭头并重绘；数值列按数值比较而非字符串排序，排序后编辑和共享状态保持一致。",
  "图表与数据表对应/联动或需要局部聚焦视图时，先区分完整数据集与视图状态：图表始终使用完整 N 行数据绘制全部 N 个数据点，绝不能只使用表格当前页切片；表格分页、排序、筛选只影响表格显示，不改变完整数据或图表数据。需要聚焦局部区域时用 ECharts dataZoom（如 inside + slider），它只改变可视范围，不能减少数据点。需要可编辑表格实时联动图表时，使用 AdvancedChart + AdvancedTable，并让两者共享同一份字段 schema 明确的完整行数据（如统一使用 { id, label, value } 并通过 /rows 共享）：表格每次编辑/新增/删除后立即更新完整数据集并通过 api.setShared(\"/rows\", rows) 发布，图表通过 api.getShared(\"/rows\") 初始化并用 api.onSharedChange 监听（回调参数是完整共享对象，数据在 shared.rows），每次更新都用完整 rows.map(...) 重绘全部数据点；共享数据缺失、长度不对或字段不匹配（包括旧数据残留）时用相同的确定性生成器校验/重建，图表即使共享数据为空也要先用同一生成器兜底绘制完整数据，监听回调必须忽略空或无效更新，绝不能出现 undefined 单元格、空白图表或用空数组覆盖数据。只读场景可用相同 seed/rowCount 算法或共享完整数据保持一一对应。",
  "无限画布、节点画布必须使用 FlowCanvas 组件，放在 colSpan 为 \"full\"、rowSpan 为 2 的 DashboardCard 中。画布里的控件写在 nodes 数组里，每个节点包含唯一 id、x、y、kind 和对应控件字段；kind 只能是 TextBlock、KpiCard、EChart 或 Table，不要嵌套 DashboardCard 或 DashboardGrid。EChart 节点用 mode:\"option\"+option 或 mode:\"advanced\"+html+css+js+data；画布中的 3D 模型节点使用 kind:\"EChart\"、mode:\"advanced\"，在 html 中放 A-Frame <a-scene>，title 写模型名称（如 \"3D 马\"），heightPreset 用 \"sm\"。需要连线时提供 edges:[{id,source,target,label}]。往已有画布生成或修改控件时基于当前 Spec 输出增量补丁，不要重建整块看板、不要覆盖已有节点；往已有画布追加节点必须实际输出补丁（如 {\"op\":\"add\",\"path\":\"/elements/<画布内容元素ID>/props/nodes/-\",\"value\":{完整节点}}），并读取现有 nodes 的最大 x/y 为新节点设置避让坐标（例如 x=maxX+360 或 y=maxY+320），不要复用已有节点 id；完成后必须真正新增节点，不能只口头描述。",
  "不要输出 className、style 或任何未列出的属性。整体看板网格、卡片内边距/外边距、拖拽把手和卡片样式由系统保留，AI 生成的图表/表格代码不能修改卡片外任何控件。",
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
      description: "简短纯文本或诗句。复杂文字/多段落/列表/公式/流程图必须改用 AdvancedChart + Cherry Markdown（自动带 Mermaid/LaTeX 与三模式按钮）。",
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
        "高级模式：独立 iframe 沙箱直出浏览器原生三件套 html/css/js（不是 Svelte/React/Vue 模板或组件代码，无需编译），并支持 ECharts 全部图表与组件直出（含 custom/renderItem/甘特图、map、chord 等）、TanStack Table，内置 A-Frame 1.8（声明式 <a-scene>/<a-box>/<a-sphere>/<a-entity> 直出 3D / Three.js 场景，cursor='rayOrigin: mouse' 提供鼠标射线交互，DOM click/mouseenter/mouseleave 事件驱动 setAttribute 更新），以及内置 Cherry Markdown 0.11（离线 Mermaid 图表、KaTeX LaTeX 公式，同一容器内 cherry.switchModel('editOnly'|'previewOnly'|'edit&preview') 无缝切换纯编辑/纯预览/双栏对比，主题自动同步当前配色方案）。禁止外链资源、函数注入到 EChart JSON、网络请求和父页面访问。html 是原生 HTML 片段，css 是原生 CSS，沙箱默认加载 Basecoat UI 和 Tailwind 浏览器 Play CDN，html 默认用 Basecoat 语义组件类和 Tailwind 语义 token 类（bg-background/text-foreground/bg-card/text-card-foreground/bg-primary/text-primary-foreground/bg-muted/text-muted-foreground/border-border 等）或 var(--chart-1..5) 等 CSS 变量以跟随配色方案；用户指定具体颜色时可直接使用任意合法 CSS 颜色值。js 是原生浏览器 JS 函数体（无需 import/export，HTML/CSS 挂载后执行，可用 echarts、TanStackTable、el、data、api 和 iframe 内 document/window，可返回 chart 实例或清理函数）；data 为 JSON 对象；api 提供 getShared/setShared/patchShared/onSharedChange 跨卡片共享数据（onSharedChange 回调参数是完整共享对象，如 shared.rows），其他卡片的图表会自动同步。带 CSP、超时和 postMessage 数据通道；禁止网络、父页面、宿主 DOM、存储和密钥访问，不能控制卡片外宿主控件。",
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

const advancedAframeExample = JSON.stringify({"op": "add", "path": "/elements/body", "value": {"type": "AdvancedChart", "props": {"title": "3D 场景（A-Frame）", "heightPreset": "lg", "html": "<div class=\"h-full w-full overflow-hidden rounded-lg\">\n  <a-scene embedded cursor=\"rayOrigin: mouse\" raycaster=\"objects: .clickable\" background=\"color: #eef4fa\" style=\"width: 100%; height: 100%\">\n    <a-sky color=\"#eef4fa\"></a-sky>\n    <a-light type=\"ambient\" intensity=\"0.8\"></a-light>\n    <a-light type=\"directional\" position=\"2 4 2\" intensity=\"0.9\"></a-light>\n    <a-box id=\"box\" class=\"clickable\" position=\"0 1 -3\" rotation=\"0 35 0\" color=\"#4CC3D9\" animation__click=\"property: scale; from: 1 1 1; to: 1.2 1.2 1.2; dir: alternate; dur: 160; loop: 2\"></a-box>\n    <a-sphere class=\"clickable\" position=\"1.6 0.9 -3.6\" radius=\"0.55\" color=\"#EF2D5E\"></a-sphere>\n    <a-cylinder class=\"clickable\" position=\"-1.6 0.85 -3.5\" radius=\"0.45\" height=\"1.7\" color=\"#FFC65D\"></a-cylinder>\n    <a-plane position=\"0 0 -3\" rotation=\"-90 0 0\" width=\"8\" height=\"8\" color=\"#7BC8A4\"></a-plane>\n    <a-entity camera look-controls wasd-controls position=\"0 1.6 0\"></a-entity>\n  </a-scene>\n</div>", "css": "a-scene { display: block; width: 100%; height: 100%; }", "js": "const box = document.getElementById('box');\nif (box) {\n  box.addEventListener('click', () => {\n    const next = box.getAttribute('color') === '#4CC3D9' ? '#F97316' : '#4CC3D9';\n    box.setAttribute('color', next);\n  });\n}\nreturn () => {};", "data": {}}, "children": []}});

const advancedCherryExample = JSON.stringify({"op": "add", "path": "/elements/body", "value": {"type": "AdvancedChart", "props": {"title": "Markdown 编辑器（Cherry Markdown）", "heightPreset": "lg", "html": "<div class=\"flex h-full flex-col gap-2\">\n  <div class=\"flex flex-wrap items-center gap-1.5\">\n    <button type=\"button\" class=\"btn\" data-variant=\"outline\" data-size=\"sm\" data-cherry-mode=\"editOnly\">纯编辑</button>\n    <button type=\"button\" class=\"btn\" data-variant=\"outline\" data-size=\"sm\" data-cherry-mode=\"previewOnly\">纯预览</button>\n    <button type=\"button\" class=\"btn\" data-variant=\"default\" data-size=\"sm\" data-cherry-mode=\"edit&preview\">双栏对比</button>\n  </div>\n  <div class=\"min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-card\">\n    <div id=\"markdown-container\" class=\"h-full w-full\"></div>\n  </div>\n</div>", "css": "#markdown-container, #markdown-container .cherry { height: 100%; }\n#markdown-container .cherry { border: none; box-shadow: none; }", "js": "const initial = [\n  \"# Cherry Markdown\",\n  \"\",\n  \"支持 **Mermaid** 与 **LaTeX**。\",\n  \"\",\n  \"```mermaid\",\n  \"flowchart LR\",\n  \"  A[输入] --> B{渲染}\",\n  \"  B -->|是| C[预览]\",\n  \"  B -->|否| D[编辑]\",\n  \"```\",\n  \"\",\n  \"$$\",\n  \"E = mc^2\",\n  \"$$\",\n  \"\",\n].join(\"\\n\");\nconst cherry = new Cherry({\n  id: \"markdown-container\",\n  value: initial,\n  editor: { defaultModel: \"edit&preview\", height: \"100%\" },\n  engine: { syntax: { mathBlock: { engine: \"katex\" }, inlineMath: { engine: \"katex\" } } },\n});\nconst buttons = el.querySelectorAll(\"[data-cherry-mode]\");\nfunction setMode(mode) {\n  cherry.switchModel(mode);\n  buttons.forEach((button) => {\n    button.setAttribute(\"data-variant\", button.getAttribute(\"data-cherry-mode\") === mode ? \"default\" : \"outline\");\n  });\n}\nbuttons.forEach((button) => button.addEventListener(\"click\", () => setMode(button.getAttribute(\"data-cherry-mode\"))));\nsetMode(\"edit&preview\");\nreturn () => cherry.destroy();", "data": {}}, "children": []}});
const advancedFlow3dAddExample = JSON.stringify({"op": "add", "path": "/elements/canvas/props/nodes/-", "value": {"id": "n5", "x": 1080, "y": 340, "kind": "EChart", "mode": "advanced", "title": "3D 马", "option": null, "html": "<div class=\"h-full w-full overflow-hidden rounded-lg\">\n  <a-scene embedded background=\"color: #eef4fa\" style=\"width: 100%; height: 100%\">\n    <a-sky color=\"#eef4fa\"></a-sky>\n    <a-light type=\"ambient\" intensity=\"0.9\"></a-light>\n    <a-light type=\"directional\" position=\"2 4 2\" intensity=\"0.8\"></a-light>\n    <a-plane position=\"0 0 -3\" rotation=\"-90 0 0\" width=\"6\" height=\"6\" color=\"#7BC8A4\"></a-plane>\n    <a-entity position=\"0 0.9 -3.3\" rotation=\"0 25 0\">\n      <a-box position=\"0 0 0\" width=\"1.15\" height=\"0.52\" depth=\"0.42\" color=\"#8B5A2B\"></a-box>\n      <a-box position=\"0.72 0.34 0\" width=\"0.34\" height=\"0.75\" depth=\"0.3\" rotation=\"0 0 -24\" color=\"#8B5A2B\"></a-box>\n      <a-box position=\"1.02 0.78 0\" width=\"0.48\" height=\"0.28\" depth=\"0.28\" rotation=\"0 0 12\" color=\"#8B5A2B\"></a-box>\n      <a-box position=\"1.26 0.92 0\" width=\"0.22\" height=\"0.16\" depth=\"0.26\" rotation=\"0 0 18\" color=\"#6F4518\"></a-box>\n      <a-box position=\"-0.35 -0.46 -0.16\" width=\"0.14\" height=\"0.82\" depth=\"0.14\" color=\"#6F4518\"></a-box>\n      <a-box position=\"-0.35 -0.46 0.16\" width=\"0.14\" height=\"0.82\" depth=\"0.14\" color=\"#6F4518\"></a-box>\n      <a-box position=\"0.34 -0.46 -0.16\" width=\"0.14\" height=\"0.82\" depth=\"0.14\" color=\"#6F4518\"></a-box>\n      <a-box position=\"0.34 -0.46 0.16\" width=\"0.14\" height=\"0.82\" depth=\"0.14\" color=\"#6F4518\"></a-box>\n      <a-cylinder position=\"-0.82 0.08 0\" radius=\"0.045\" height=\"0.62\" rotation=\"0 0 -28\" color=\"#3E2A1A\"></a-cylinder>\n      <a-box position=\"0.72 0.76 0\" width=\"0.08\" height=\"0.46\" depth=\"0.28\" rotation=\"0 0 -24\" color=\"#3E2A1A\"></a-box>\n      <a-cone position=\"0.94 1.1 -0.14\" radius=\"0.08\" height=\"0.2\" rotation=\"0 0 12\" color=\"#8B5A2B\"></a-cone>\n      <a-cone position=\"0.94 1.1 0.14\" radius=\"0.08\" height=\"0.2\" rotation=\"0 0 12\" color=\"#8B5A2B\"></a-cone>\n    </a-entity>\n    <a-entity camera position=\"0 1.5 0\" look-controls=\"enabled: false\" wasd-controls=\"enabled: false\"></a-entity>\n  </a-scene>\n</div>", "css": "a-scene { display: block; width: 100%; height: 100%; }", "js": "return () => {};", "data": {}, "heightPreset": "sm"}});

export const systemPrompt = [
  "只输出 RFC 6902 JSONL，每行一个完整操作，不加 Markdown。修改已有看板时只输出需要的补丁。先结合对话上下文和当前 Spec 理解用户真实意图：只在用户意图涉及的部分做最小改动，默认保留未要求改动的已有内容；不要按固定关键词机械套用规则。",
  "新建时先声明全部卡片 ID，然后按卡片逐一输出内容。格式示例（根据需求替换所有内容）：",
  '{"op":"add","path":"/root","value":"grid"}',
  '{"op":"add","path":"/elements/grid","value":{"type":"DashboardGrid","props":{"columns":1},"children":["card"]}}',
  '{"op":"add","path":"/elements/card","value":{"type":"DashboardCard","props":{"title":null,"colSpan":1,"rowSpan":1},"children":["body"]}}',
  '{"op":"add","path":"/elements/body","value":{"type":"EChart","props":{"title":null,"heightPreset":"md","option":{"color":["var(--chart-1)"],"title":{"text":"示例数据"},"tooltip":{"trigger":"axis"},"xAxis":{"type":"category","data":["甲","乙"]},"yAxis":{"type":"value"},"series":[{"type":"line","name":"数量","data":[12,25]}]}},"children":[]}}',
  '多图不同颜色补丁示例：用户指定颜色用具体值，例如 {"op":"replace","path":"/elements/<内容元素ID>/props/option/color","value":["#ef4444"]}（若该路径不存在用 add）；用户未指定具体颜色时四张图可依次使用 ["var(--chart-1)"]..["var(--chart-4)"] 或不同 CSS 颜色。也可以给 series 设置 {"op":"add","path":"/elements/<内容元素ID>/props/option/series/0/itemStyle","value":{"color":"#3b82f6"}} 和 lineStyle 同理。只改颜色时不要补丁 heightPreset。',
  '任意颜色示例：用户说红色/蓝色/粉色时，可在 option.color 写 ["red"]、["#3b82f6"]、["rgb(236,72,153)"]，或在 series itemStyle/lineStyle 中写对应颜色，不要拒绝或改写为用户没要求的主题色；需要渐变时写 {"type":"linear","x":0,"y":0,"x2":0,"y2":1,"colorStops":[{"offset":0,"color":"#f97316"},{"offset":1,"color":"#ec4899"}]}。',
  '表格示例：{"op":"add","path":"/elements/body","value":{"type":"Table","props":{"title":"示例数据","columns":["项目","数量"],"rows":[["A",42],["B",17]]},"children":[]}}',
  '无限画布示例：{"op":"add","path":"/elements/body","value":{"type":"FlowCanvas","props":{"heightPreset":"md","nodes":[{"id":"n1","x":0,"y":0,"kind":"KpiCard","label":"收入","value":"¥128,400","hint":"示例数据"},{"id":"n2","x":320,"y":0,"kind":"EChart","mode":"option","title":null,"option":{"xAxis":{"type":"category","data":["A","B"]},"yAxis":{"type":"value"},"series":[{"type":"line","data":[12,25]}]},"html":null,"css":null,"js":null,"data":null,"heightPreset":"sm"}],"edges":[{"id":"e1","source":"n1","target":"n2","label":null}]},"children":[]}}',
  '无限画布追加 3D 模型节点补丁示例（kind 仍为 EChart + mode advanced，用基础几何体组合 3D 马；id、坐标、画布元素 ID 按当前 Spec 调整避让）：' + advancedFlow3dAddExample,
'高级示例：' + advancedExample,
  '高级甘特图示例（custom/renderItem）：' + advancedGanttExample,
  '高级 TanStack 表格示例：' + advancedTableExample,
  '高级 A-Frame 3D 示例（Three.js 直出）：' + advancedAframeExample,
  '高级 Cherry Markdown 示例（Mermaid + LaTeX + 三模式切换）：' + advancedCherryExample,
  "可用组件与属性（nullable 字段可以省略）：",
  ...Object.entries(catalog.data.components).map(
    ([name, component]) => `${name}: ${component.description} ${JSON.stringify(z.toJSONSchema(component.props).properties)}`,
  ),
  ...layoutRules,
  "\"Apache ECharts 官方示例参考（https://echarts.apache.org/examples/zh/index.html）：用户可能直接引用官方示例页里的图表名称或类别来描述想要的图表。请把这些名称理解为图表类型、视觉特征和交互意图，而不是要求逐字复刻示例代码，也不要尝试联网抓取该网站（有跨域限制且沙箱 CSP 禁止网络），只使用下方内置目录和你的 ECharts 知识。按当前 GenUI 规则实现：能用默认 EChart 纯 JSON 表达的用 EChart；需要 custom/renderItem、geo/map、graphic、函数或复杂交互的用 AdvancedChart。地图/外部图片/数据不能使用外链，请用示例数据或可离线实现的方式，必要时选择最接近的可实现图表类型。当前未加载 echarts-gl：3D/GL 示例（bar3D、surface、globe、scatterGL 等）可用 AdvancedChart + 内置 A-Frame 程序化搭建近似 3D 场景，或用最接近的 2D 图表实现，不能用外部资源或 echarts-gl CDN。用户只描述图形效果而未提具体名称时，同样按语义选择最接近类型，不要被列表限制。\" + (ECHARTS_EXAMPLES_SOURCE ? \"\" : \"\")\n\nApache ECharts 官方示例参考（https://echarts.apache.org/examples/zh/index.html）：用户可能直接引用官方示例页里的图表名称或类别来描述想要的图表。请把这些名称理解为图表类型、视觉特征和交互意图，而不是要求逐字复刻示例代码，也不要尝试联网抓取该网站（有跨域限制且沙箱 CSP 禁止网络），只使用下方内置目录和你的 ECharts 知识。按当前 GenUI 规则实现：能用默认 EChart 纯 JSON 表达的用 EChart；需要 custom/renderItem、geo/map、graphic、函数或复杂交互的用 AdvancedChart。地图/外部图片/数据不能使用外链，请用示例数据或可离线实现的方式，必要时选择最接近的可实现图表类型。当前未加载 echarts-gl，3D/GL 示例（bar3D、surface、globe、scatterGL 等）若用户未明确要求 3D，用最接近的 2D 图表实现。用户只描述图形效果而未提具体名称时，同样按语义选择最接近类型，不要被列表限制。\n" + ECHARTS_EXAMPLES_REFERENCE,
].join("\n");
