// Check the static output, including links inside shared Markdown sections.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const dist = 'docs/.vitepress/dist'
const base = '/lukk-docs/'
const origin = 'https://stsepelin.github.io'
const pages = new Map()
const errors = new Set()

for (const file of readdirSync(dist, { recursive: true })) {
  if (!file.endsWith('.html') || file === '404.html') continue
  const path = base + file.replaceAll('\\', '/').replace(/index\.html$/, '')
  const html = readFileSync(join(dist, file), 'utf8')
  const anchors = new Set()
  for (const [, id] of html.matchAll(/\sid="([^"]+)"/g)) {
    if (anchors.has(id)) errors.add(`${path} duplicate #${id}`)
    anchors.add(id)
  }
  pages.set(path, { html, anchors })
}

if (!pages.has(base)) errors.add('Missing PHP home page')
for (const [path, { html }] of pages) {
  const topic = path.slice(base.length).replace(/^go\//, '')
  const selector = html.match(/<nav class="backend-switch"[^>]*>(.*?)<\/nav>/s)?.[1] ?? ''
  for (const prefix of ['', 'go/']) {
    const target = base + prefix + topic
    const link = [...selector.matchAll(/<a\b[^>]*>/g)].find(([tag]) => tag.includes(`href="${target}"`))
    if (!link || link[0].includes('aria-current="page"') !== (path === target)) {
      errors.add(`${path} incorrect backend switch for ${target}`)
    }
  }

  for (const [, href] of html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) {
    const url = new URL(href, origin + path)
    if (url.origin !== origin || !url.pathname.startsWith(base)) continue
    const target = pages.get(url.pathname)
    const id = decodeURIComponent(url.hash.slice(1))
    if (!target || (id && !target.anchors.has(id))) errors.add(`${path} → ${href}`)
  }
}

if (errors.size) {
  console.error([...errors].join('\n'))
  process.exitCode = 1
} else {
  console.log(`Checked backend switches and internal links on ${pages.size} pages.`)
}
