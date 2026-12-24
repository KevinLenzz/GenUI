# Third-Party Notices / 第三方开源组件许可说明

This project incorporates and/or redistributes the open-source components listed below. All copyright and license notices are retained. The full license texts are available in `frontend/gen_ui/public/vendor/licenses/` (also copied to `dist/vendor/licenses/` in the multi-file build) and `frontend/vendor/page-agent/LICENSE`. For the standalone single-file build, the same notices are distributed with this repository and referenced from `README.md`.

本项目使用/再分发以下开源组件，版权与许可声明均予保留。完整许可文本位于 `frontend/gen_ui/public/vendor/licenses/`（多文件构建会复制到 `dist/vendor/licenses/`）及 `frontend/vendor/page-agent/LICENSE`；standalone 单文件构建的许可声明随本仓库保存并在 `README.md` 中引用。

## Vendored browser assets / 内置浏览器资源

| Component | Version | License | License file | Source |
| --- | --- | --- | --- | --- |
| [Apache ECharts](https://github.com/apache/echarts) | 6.1.0 | Apache-2.0 | `apache-echarts.LICENSE.txt (+ NOTICE + d3 license)` | https://github.com/apache/echarts |
| [Cherry Markdown](https://github.com/Tencent/cherry-markdown) | 0.11.15 | Apache-2.0 (bundled third-party notices included) | `cherry-markdown.LICENSE.txt` | https://github.com/Tencent/cherry-markdown |
| [KaTeX](https://github.com/KaTeX/KaTeX) | 0.16.22 | MIT | `katex.LICENSE.txt` | https://github.com/KaTeX/KaTeX |
| [A-Frame](https://github.com/aframevr/aframe) | 1.8.0 | MIT | `aframe.LICENSE.txt` | https://github.com/aframevr/aframe |
| [Basecoat](https://github.com/hunvreus/basecoat) | 1.5.2 | MIT | `basecoat.LICENSE.txt` | https://github.com/hunvreus/basecoat |
| [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) | 4.3.5 | MIT | `tailwindcss.LICENSE.txt` | https://github.com/tailwindlabs/tailwindcss |
| [TanStack Table](https://github.com/TanStack/table) | 8.21.3 | MIT | `tanstack-table.LICENSE.txt` | https://github.com/TanStack/table |
| [PageAgent](https://github.com/alibaba/page-agent) | 1.12.4 | MIT | `page-agent.LICENSE.txt` | https://github.com/alibaba/page-agent |

Cherry Markdown bundles third-party components (including Mermaid, CodeMirror, DOMPurify, babel, core-js-pure, mitt, virtual-dom, juice, md5, etc.); their copyright notices and MIT/Apache-2.0/BSD-3-Clause terms are included in `cherry-markdown.LICENSE.txt`.

A-Frame bundles three.js and related modules under the MIT license; KaTeX fonts are distributed under the MIT license and embedded as WOFF2 data URLs in `katex.min.css`.

## Frontend dependencies / 前端直接依赖

| Package | License | License file | Scope |
| --- | --- | --- | --- |
| `@earendil-works/pi-ai` | MIT | `earendil-works__pi-ai.LICENSE.txt` | runtime |
| `@inlang/paraglide-js` | MIT | `inlang__paraglide-js.LICENSE.txt` | runtime |
| `@json-render/core` | Apache-2.0 | `json-render__core.LICENSE.txt` | runtime |
| `@json-render/svelte` | Apache-2.0 | `json-render__svelte.LICENSE.txt` | runtime |
| `@lucide/svelte` | ISC | `lucide__svelte.LICENSE.txt` | runtime |
| `@tailwindcss/vite` | MIT | `tailwindcss__vite.LICENSE.txt` | runtime |
| `@tanstack/table-core` | MIT | `tanstack__table-core.LICENSE.txt` | runtime |
| `@xyflow/svelte` | MIT | `xyflow__svelte.LICENSE.txt` | runtime |
| `bits-ui` | MIT | `bits-ui.LICENSE.txt` | runtime |
| `clsx` | MIT | `clsx.LICENSE.txt` | runtime |
| `echarts` | Apache-2.0 | `echarts.LICENSE.txt` | runtime |
| `page-agent` | MIT | `page-agent.LICENSE.txt` | runtime |
| `svelte-dnd-action` | MIT | `svelte-dnd-action.LICENSE.txt` | runtime |
| `tailwind-merge` | MIT | `tailwind-merge.LICENSE.txt` | runtime |
| `tailwind-variants` | MIT | `tailwind-variants.LICENSE.txt` | runtime |
| `tailwindcss` | MIT | `tailwindcss.LICENSE.txt` | runtime |
| `zod` | MIT | `zod.LICENSE.txt` | runtime |
| `@internationalized/date` | Apache-2.0 | `internationalized__date.LICENSE.txt` | build/dev |
| `@sveltejs/ts-content-mapper` | MIT | `sveltejs__ts-content-mapper.LICENSE.txt` | build/dev |
| `@sveltejs/vite-plugin-svelte` | MIT | `sveltejs__vite-plugin-svelte.LICENSE.txt` | build/dev |
| `@tsconfig/svelte` | MIT | `tsconfig__svelte.LICENSE.txt` | build/dev |
| `@types/node` | MIT | `types__node.LICENSE.txt` | build/dev |
| `@typescript/native` | Apache-2.0 | `typescript__native.LICENSE.txt` | build/dev |
| `@vitejs/devtools` | MIT | `vitejs__devtools.LICENSE.txt` | build/dev |
| `@vitejs/devtools-rolldown` | MIT | `vitejs__devtools-rolldown.LICENSE.txt` | build/dev |
| `@vitejs/devtools-vite` | MIT | `vitejs__devtools-vite.LICENSE.txt` | build/dev |
| `shadcn-svelte` | MIT | `shadcn-svelte.LICENSE.txt` | build/dev |
| `svelte` | MIT | `svelte.LICENSE.txt` | build/dev |
| `svelte-check` | MIT | `svelte-check.LICENSE.txt` | build/dev |
| `typescript` | Apache-2.0 | `typescript.LICENSE.txt` | build/dev |
| `vite` | MIT | `vite.LICENSE.txt` | build/dev |
| `vite-plugin-singlefile` | MIT | `vite-plugin-singlefile.LICENSE.txt` | build/dev |

Frontend package versions and full dependency metadata are pinned in `frontend/gen_ui/package.json` and `frontend/gen_ui/pnpm-lock.yaml`.

## Optional Python backend / 可选 Python 后端

| Package | License | Source |
| --- | --- | --- |
| [FastAPI](https://github.com/fastapi/fastapi) | MIT | https://github.com/fastapi/fastapi |
| [HTTPX](https://github.com/encode/httpx) | BSD-3-Clause | https://github.com/encode/httpx |
| [Granian](https://github.com/emmett-framework/granian) | BSD-3-Clause | https://github.com/emmett-framework/granian |
| [Scalar FastAPI](https://github.com/scalar/scalar) | MIT | https://github.com/scalar/scalar |
| [Python](https://www.python.org/) | PSF-2.0 | https://www.python.org/psf/license/ |

## Theme presets / 配色方案

- Color scheme presets are sourced from [tweakcn](https://tweakcn.com/) and used under its published terms; see https://tweakcn.com/ for details.

## License texts / 许可文本

All license texts copied from the corresponding upstream distributions are stored in `frontend/gen_ui/public/vendor/licenses/`:

- `aframe.LICENSE.txt`
- `apache-echarts.LICENSE-d3.txt`
- `apache-echarts.LICENSE.txt`
- `apache-echarts.NOTICE.txt`
- `basecoat.LICENSE.txt`
- `bits-ui.LICENSE.txt`
- `cherry-markdown.LICENSE.txt`
- `clsx.LICENSE.txt`
- `earendil-works__pi-ai.LICENSE.txt`
- `echarts.LICENSE.txt`
- `inlang__paraglide-js.LICENSE.txt`
- `internationalized__date.LICENSE.txt`
- `json-render__core.LICENSE.txt`
- `json-render__svelte.LICENSE.txt`
- `katex.LICENSE.txt`
- `lucide__svelte.LICENSE.txt`
- `page-agent.LICENSE.txt`
- `shadcn-svelte.LICENSE.txt`
- `svelte-check.LICENSE.txt`
- `svelte-dnd-action.LICENSE.txt`
- `svelte.LICENSE.txt`
- `sveltejs__ts-content-mapper.LICENSE.txt`
- `sveltejs__vite-plugin-svelte.LICENSE.txt`
- `tailwind-merge.LICENSE.txt`
- `tailwind-variants.LICENSE.txt`
- `tailwindcss.LICENSE.txt`
- `tailwindcss__vite.LICENSE.txt`
- `tanstack-table.LICENSE.txt`
- `tanstack__table-core.LICENSE.txt`
- `tsconfig__svelte.LICENSE.txt`
- `types__node.LICENSE.txt`
- `typescript.LICENSE.txt`
- `typescript__native.LICENSE.txt`
- `vite-plugin-singlefile.LICENSE.txt`
- `vite.LICENSE.txt`
- `vitejs__devtools-rolldown.LICENSE.txt`
- `vitejs__devtools-vite.LICENSE.txt`
- `vitejs__devtools.LICENSE.txt`
- `xyflow__svelte.LICENSE.txt`
- `zod.LICENSE.txt`

If you redistribute this project or the standalone single-file build, keep this file, `README.md` acknowledgements, and the `frontend/gen_ui/public/vendor/licenses/` directory together with the distribution, and retain the license headers in the vendored browser assets.
