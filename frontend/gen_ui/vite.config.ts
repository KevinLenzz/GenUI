import { paraglideVitePlugin } from '@inlang/paraglide-js'
import tailwindcss from '@tailwindcss/vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const root = fileURLToPath(new URL('.', import.meta.url))
const VIRTUAL_SANDBOX_ID = 'virtual:genui-sandbox'
const RESOLVED_VIRTUAL_SANDBOX_ID = '\0' + VIRTUAL_SANDBOX_ID

function escapeInlineScript(source: string): string {
  return source.replace(/<\/script/gi, '<\\/script')
}

function escapeInlineStyle(source: string): string {
  return source.replace(/<\/style/gi, '<\\/style')
}

function buildInlineSandboxHtml(): string {
  let html = readFileSync(resolve(root, 'public/sandbox.html'), 'utf8')
  html = html.replace(
    /<link\s+rel="stylesheet"\s+href="\/vendor\/([^"]+)"\s*\/>/g,
    (_match, file: string) => {
      const css = readFileSync(resolve(root, 'public/vendor', file), 'utf8')
      return `<style>\n${escapeInlineStyle(css)}\n</style>`
    },
  )
  html = html.replace(
    /<script\s+src="\/vendor\/([^"]+)"><\/script>/g,
    (_match, file: string) => {
      const js = readFileSync(resolve(root, 'public/vendor', file), 'utf8')
      return `<script>\n${escapeInlineScript(js)}\n</script>`
    },
  )
  html = html.replace(
    /<script\s+type="text\/plain"\s+data-vendor-src="(\/vendor\/[^"]+)"\s*><\/script>/g,
    (_match, srcPath: string) => {
      const file = srcPath.replace(/^\/vendor\//, '')
      const js = readFileSync(resolve(root, 'public/vendor', file), 'utf8')
      return `<script type="text/plain" data-vendor-src="${srcPath}">\n${escapeInlineScript(js)}\n</script>`
    },
  )
  html = html.replace(
    /<script\s+type="text\/plain"\s+data-vendor-css="(\/vendor\/[^"]+)"\s*><\/script>/g,
    (_match, cssPath: string) => {
      const file = cssPath.replace(/^\/vendor\//, '')
      const css = readFileSync(resolve(root, 'public/vendor', file), 'utf8')
      return `<script type="text/plain" data-vendor-css="${cssPath}">\n${escapeInlineScript(css)}\n</script>`
    },
  )
  if (/<script[^>]+\ssrc="\/vendor\//.test(html) || /<link[^>]+\shref="\/vendor\//.test(html)) {
    throw new Error('Single-file sandbox still contains an eager /vendor/ reference')
  }
  return html
}

function sandboxPlugin(single: boolean): Plugin {
  return {
    name: 'genui-sandbox-source',
    resolveId(id) {
      return id === VIRTUAL_SANDBOX_ID ? RESOLVED_VIRTUAL_SANDBOX_ID : null
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_SANDBOX_ID) return null
      if (!single) return 'export const sandboxSrcdoc = null;'
      const html = buildInlineSandboxHtml()
      return `export const sandboxSrcdoc = ${JSON.stringify(html).replace(/</g, '\\u003c')};`
    },
  }
}

function singleFaviconPlugin(single: boolean): Plugin {
  return {
    name: 'genui-single-favicon',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!single) return html
        const svg = readFileSync(resolve(root, 'public/favicon.svg'))
        const dataUrl = `data:image/svg+xml;base64,${svg.toString('base64')}`
        return html.replace(
          /<link\s+rel="icon"[^>]*>/i,
          `<link rel="icon" type="image/svg+xml" href="${dataUrl}" />`,
        )
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const single = mode === 'single'
  return {
    resolve: {
      alias: {
        $lib: fileURLToPath(new URL('./src/lib', import.meta.url)),
      },
    },
    optimizeDeps: {
      exclude: ['page-agent', '@page-agent/core', '@page-agent/ui', '@page-agent/llms', '@page-agent/page-controller'],
    },
    server: {
      fs: { allow: ['.', '../vendor/page-agent/packages'] },
    },
    build: {
      outDir: single ? 'dist-single' : 'dist',
      emptyOutDir: true,
      copyPublicDir: !single,
      rollupOptions: {
        input: {
          main: fileURLToPath(new URL('./index.html', import.meta.url)),
        },
      },
    },
    devtools: {
      // Remove this `apply` property to enable devtools for build as well
      apply: 'serve',
    },
    plugins: [
      paraglideVitePlugin({
        project: './project.inlang',
        outdir: './src/lib/paraglide',
        emitTsDeclarations: true,
        strategy: ['localStorage', 'baseLocale'],
      }),
      sandboxPlugin(single),
      singleFaviconPlugin(single),
      tailwindcss(),
      svelte(),
      ...(single ? [viteSingleFile({ removeViteModuleLoader: true })] : []),
    ],
  }
})
