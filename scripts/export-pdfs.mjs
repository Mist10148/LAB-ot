#!/usr/bin/env node
// Writes the hackathon's PDF deliverables (P9-08, P9-09) into release/:
//   TeamName_ProjectDescription.pdf  from docs/PROJECT-DESCRIPTION.md (Milestone 1)
//   TeamName_RepoLink.pdf            the public repository link
// Usage: npm run release:pdfs            (TEAM_NAME=Code99 for another team name)
// Uses Playwright's Chromium to print, so it needs `npx playwright install chromium`
// once (or PW_CHANNEL=msedge to use an installed Edge or Chrome).
import { execSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(root, 'apps/web/package.json'))
const { chromium } = require('@playwright/test')

const team = (process.env.TEAM_NAME || '').replace(/[^A-Za-z0-9_-]/g, '') || 'LAB-ot'
const out = join(root, 'release')
mkdirSync(out, { recursive: true })

let repo = 'https://github.com/Mist10148/sinag-lab'
try {
  repo = execSync('git remote get-url origin', { cwd: root })
    .toString()
    .trim()
    .replace(/\.git$/, '')
} catch {
  // Not a git checkout: keep the default.
}
const blob = `${repo}/blob/main/docs/`

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Inline Markdown: code, bold, italic and links (relative .md links go to GitHub). */
function inline(text) {
  const codes = []
  let s = esc(text).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`)
  s = s
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
      const url = /^https?:/.test(href) ? href : blob + href.replace(/^\.\//, '')
      return `<a href="${url}">${label}</a>`
    })
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>')
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`)
}

/** Block Markdown: headings, paragraphs, lists, tables, quotes and rules. */
function markdown(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  const html = []
  let i = 0
  const isTable = (l) => /^\s*\|.*\|\s*$/.test(l)
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i++
      continue
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line)
    if (h) {
      html.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`)
      i++
    } else if (/^---+\s*$/.test(line)) {
      html.push('<hr>')
      i++
    } else if (isTable(line)) {
      const rows = []
      while (i < lines.length && isTable(lines[i])) rows.push(lines[i++])
      const cells = (r) =>
        r
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim())
      const head = cells(rows[0])
      const body = rows.slice(2).map(cells)
      html.push(
        `<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`,
      )
    } else if (/^>\s?/.test(line)) {
      const quote = []
      while (i < lines.length && /^>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ''))
      html.push(`<blockquote>${markdown(quote.join('\n'))}</blockquote>`)
    } else if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line)
      const items = []
      const indent = (l) => /^\s*/.exec(l)[0].length
      const base = indent(line)
      while (
        i < lines.length &&
        /^\s*([-*]|\d+\.)\s+/.test(lines[i]) &&
        indent(lines[i]) === base
      ) {
        let item = inline(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, ''))
        // Continuation lines, then a nested list indented under this item.
        while (i < lines.length && indent(lines[i]) > base && !/^\s*([-*]|\d+\.)\s+/.test(lines[i]))
          item += ' ' + inline(lines[i++].trim())
        const nested = []
        while (i < lines.length && lines[i].trim() && indent(lines[i]) > base)
          nested.push(lines[i++].slice(base + 2))
        if (nested.length) item += markdown(nested.join('\n'))
        items.push(`<li>${item}</li>`)
      }
      html.push(`<${ordered ? 'ol' : 'ul'}>${items.join('')}</${ordered ? 'ol' : 'ul'}>`)
    } else {
      const para = []
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,4}\s|>|---+\s*$|\s*([-*]|\d+\.)\s+)/.test(lines[i]) &&
        !isTable(lines[i])
      )
        para.push(lines[i++].trim())
      html.push(`<p>${inline(para.join(' '))}</p>`)
    }
  }
  return html.join('\n')
}

const CSS = `
@page { size: A4; margin: 18mm 16mm 18mm 16mm; }
body { font-family: Inter, "Segoe UI", Roboto, Arial, sans-serif; color: #1f1510; font-size: 10.5pt; line-height: 1.5; }
h1 { color: #b53418; font-size: 20pt; margin: 0 0 4pt; }
h2 { color: #0c6a60; font-size: 13.5pt; margin: 16pt 0 4pt; break-after: avoid; }
h3 { font-size: 11.5pt; margin: 12pt 0 3pt; break-after: avoid; }
p, li { margin: 0 0 6pt; }
a { color: #0c6a60; }
code { font-family: Consolas, monospace; font-size: 9pt; background: #f6efe7; padding: 0 2pt; border-radius: 2pt; }
blockquote { margin: 8pt 0; padding: 6pt 10pt; border-left: 3pt solid #ffcb4a; background: #fffaeb; }
table { border-collapse: collapse; width: 100%; margin: 6pt 0 10pt; font-size: 9pt; break-inside: auto; }
th, td { border: 0.5pt solid #d9cbbb; padding: 3pt 5pt; vertical-align: top; text-align: left; }
th { background: #f6efe7; }
tr { break-inside: avoid; }
hr { border: 0; border-top: 0.5pt solid #d9cbbb; margin: 10pt 0; }
.footer { margin-top: 18pt; font-size: 8.5pt; color: #6b5c52; }
`

function page(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}</body></html>`
}

// The description, without the line telling the team how to export it.
const description = readFileSync(join(root, 'docs/PROJECT-DESCRIPTION.md'), 'utf8')
  .split('\n')
  .filter((l) => !/^>\s*Export this page as/.test(l))
  .join('\n')

const repoBody = `
<h1>${esc(team)}: public repository</h1>
<p><strong>Code 99: CSS Hackathon 2027 · LAB-ot, an AI-powered science lab assistant for Philippine schools</strong></p>
<p>Repository: <a href="${repo}">${esc(repo)}</a></p>
<ul>
  <li>Full documentation: <a href="${repo}#readme">README</a> and the <a href="${repo}/tree/main/docs">docs folder</a></li>
  <li>Final build: <a href="${repo}/releases">Releases</a> (the web build zip with HOW-TO-RUN.txt)</li>
  <li>Project description and technology stack: <a href="${blob}PROJECT-DESCRIPTION.md">PROJECT-DESCRIPTION.md</a></li>
</ul>
<p class="footer">Generated by scripts/export-pdfs.mjs on ${new Date().toISOString().slice(0, 10)}.</p>`

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined })
try {
  const pageObj = await browser.newPage()
  for (const [name, title, body] of [
    [
      `${team}_ProjectDescription.pdf`,
      'LAB-ot: Project Description and Technology Stack',
      markdown(description),
    ],
    [`${team}_RepoLink.pdf`, `${team}: repository link`, repoBody],
  ]) {
    await pageObj.setContent(page(title, body), { waitUntil: 'load' })
    await pageObj.pdf({ path: join(out, name), format: 'A4', printBackground: true })
    console.log(`✔ release/${name}`)
  }
} finally {
  await browser.close()
}
