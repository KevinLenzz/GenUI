
Tailwind CSS v4 已原生内置 Container Queries（容器查询）能力，无需再额外安装 @tailwindcss/container-queries 插件[1]，可以直接使用 @container、@md:、@xl: 等语法[1]；同时 v4 采用 @import "tailwindcss"; 与 @theme 的 CSS 优先配置，减少了配置文件冗余。
下面为你更新适配 Tailwind CSS v4 的最终版工程提示词（已移除冗余插件依赖，补充了 v4 下的 @container 响应式断点与动态类名防裁剪注意事项）：

目标任务

在当前的 Svelte 5（TypeScript + Tailwind CSS v4）项目中，构建一个纯浏览器端运行、零服务端状态/存储的“自然语言生成式交互看板”模块。

核心技术栈

1. UI 与生成式渲染：@json-render/core、@json-render/svelte、@json-render/shadcn-svelte（搭配 Zod 进行组件属性约束）
2. 排版与拖拽交互：Tailwind CSS v4（原生 @container 容器查询响应式网格）+ svelte-dnd-action（卡片拖拽重排与状态回写）
3. 图表可视化：echarts（原生封装 Svelte 5 组件 + ResizeObserver 自适应）
4. 页面级自然语言操控：page-agent（接入用户本地配置的 LLM，通过自然语言控制看板页面交互）

架构与功能规范

1. 纯前端 BYOK（自带密钥）与本地持久化

• 零后端依赖：所有 LLM API 请求均从浏览器端直接发起（支持自定义 baseURL、apiKey、model，兼容 OpenAI 接口规范及本地 Ollama）。
• 本地存储：用户的 LLM 配置、生成的看板 JSON Spec、历史版本均存储在浏览器 localStorage 中，刷新页面可完整恢复状态。
• 流式 Spec 解析：使用 @json-render/core 的 SpecStream 增量解析能力，在模型流式输出 JSON 时渐进式渲染看板，避免白屏等待。

1. Tailwind CSS v4 受控布局系统与防错位排版（关键）

• 无需容器查询插件：直接使用 Tailwind CSS v4 原生的 @container 标记网格外层容器[1]，并用 @md:、@xl:、@4xl: 等原生容器查询变体控制响应式列数切换[1]。
• 完整的静态类名映射（防 Tailwind v4 扫描裁剪）：禁止在代码里拼接动态类名（如 `col-span-${props.colSpan}`），必须在 Svelte 组件内部用完整的静态字典映射所有 colSpan 与 rowSpan 枚举值（例如 1: "@md:col-span-1"、2: "@md:col-span-2"、full: "col-span-full"）。
• 禁止自由样式：在 defineCatalog 中不暴露任意 className 或 style 属性，仅提供受控的布局组件：
 • DashboardGrid：外层启用 @container，支持 columns（1 | 2 | 3 | 4）与 grid-flow-dense 自动补位。
 • DashboardCard（基于 shadcn-svelte 的 Card 封装）：支持枚举属性 colSpan（1 | 2 | 3 | "full"）和 rowSpan（1 | 2），强制附加 min-w-0 overflow-hidden 防止内部内容撑破网格列宽。
• System Prompt 视觉约束：在 catalog.prompt() 后追加排版规则（例如：顶部优先排列 colSpan: 1 的 KPI 指标卡，中部排列 colSpan: 2 的核心趋势图与 colSpan: 1 的分布图）。

1. 拖拽重排与 JSON Spec 双向同步

• 在 DashboardGrid 内部集成 svelte-dnd-action（使用 Svelte 5 的 onconsider 与 onfinalize 事件及 dragHandleZone 拖拽手柄模式，避免拖拽手势与 ECharts 内部鼠标交互冲突）。
• 拖拽结束（onfinalize）时，直接更新当前 Spec JSON 树中对应容器的 children 顺序，并同步写入 localStorage，确保手动调整的布局永久生效。

1. ECharts 组件封装

• 在 defineRegistry 中注册自定义 EChart 组件，Zod Schema 仅暴露扁平化、类型安全的字段（如 chartType、title、xAxis、series、heightPreset: "sm" | "md" | "lg"），在组件内部映射为标准 EChartsOption，避免大模型生成深层嵌套配置出错。
• 使用 ResizeObserver 监听外层卡片容器尺寸变化，自动触发 chart.resize() 并在组件销毁时执行 chart.dispose()。

1. page-agent 页面级自然语言集成

• 实例化 PageAgent 并复用用户在本地配置面板填写的 LLM baseURL、apiKey 与 model。
• 允许用户通过自然语言指令让 page-agent 自动操作页面（如输入生成需求、触发重新生成、切换看板预设或调整筛选条件），所有视图变更最终收敛为 json-render 的状态更新。

实现步骤要求

请先检查当前项目的 package.json、src/app.css（确认 Tailwind CSS v4 入口）与目录结构，然后按以下顺序分步实现并确保通过 svelte-check 类型检查：

1. 安装所需核心依赖（@json-render/core @json-render/svelte @json-render/shadcn-svelte echarts page-agent svelte-dnd-action zod），不安装已废弃的 @tailwindcss/container-queries；
2. 创建 src/lib/llm-store.svelte.ts（使用 Svelte 5 Runes 管理本地 BYOK 配置、看板 Spec 状态及 localStorage 持久化）；
3. 创建 src/lib/kanban/catalog.ts 与 registry.ts（定义受控网格、拖拽手柄卡片、KPI 指标卡与 ECharts 组件）；
4. 实现看板主视图、本地 LLM 配置抽屉以及 page-agent 悬浮交互入口。

v4 专属优化点说明

• 精简依赖：剔除了 v4 已原生内置的 @tailwindcss/container-queries，避免产生 Tailwind v3/v4 配置冲突[1]。
• 防样式丢失：在 v4 的 Rust 扫描引擎下，动态拼接字串（如 `col-span-${span}`）会导致生产构建时样式缺失，提示词中已强制要求使用静态映射表。
