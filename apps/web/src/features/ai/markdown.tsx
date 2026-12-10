/**
 * A tiny, safe renderer for the light Markdown the AI Lab Guide may use
 * (docs/AI-LAB-GUIDE.md §5.1): **bold**, *italic*, "- " bullets and line breaks.
 * It builds React nodes only (never innerHTML), so model output can't inject markup.
 * Anything else (headings, links, tables) is shown as plain text.
 */
import { Fragment, type ReactNode } from 'react'

export type Inline = { kind: 'text' | 'bold' | 'italic'; text: string }
export type Block = { kind: 'p'; inlines: Inline[] } | { kind: 'ul'; items: Inline[][] }

const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/

/** Split one line into text / bold / italic runs. Unclosed markers stay as text. */
export function parseInline(line: string): Inline[] {
  const out: Inline[] = []
  const re = /\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_/g
  let last = 0
  for (const m of line.matchAll(re)) {
    const i = m.index ?? 0
    if (i > last) out.push({ kind: 'text', text: line.slice(last, i) })
    if (m[1] ?? m[2]) out.push({ kind: 'bold', text: (m[1] ?? m[2])! })
    else out.push({ kind: 'italic', text: (m[3] ?? m[4])! })
    last = i + m[0].length
  }
  if (last < line.length) out.push({ kind: 'text', text: line.slice(last) })
  return out
}

/** Paragraphs and bullet lists from a reply (blank lines separate paragraphs). */
export function parseReply(text: string): Block[] {
  const blocks: Block[] = []
  let para: string[] = []
  let list: Inline[][] = []
  const flushPara = () => {
    if (para.length) blocks.push({ kind: 'p', inlines: parseInline(para.join(' ')) })
    para = []
  }
  const flushList = () => {
    if (list.length) blocks.push({ kind: 'ul', items: list })
    list = []
  }
  for (const raw of text.split(/\r?\n/)) {
    // A stray heading marker is shown as plain words.
    const line = raw.replace(/^\s{0,3}#{1,6}\s+/, '').trimEnd()
    if (!line.trim()) {
      flushPara()
      flushList()
    } else if (BULLET.test(line)) {
      flushPara()
      list.push(parseInline(line.replace(BULLET, '')))
    } else {
      flushList()
      // Each line of a reply is its own short paragraph (the prompt asks for that).
      para.push(line.trim())
      flushPara()
    }
  }
  flushPara()
  flushList()
  return blocks
}

/** Plain text for read-aloud, the safety filter and reports: no markers, bullets as sentences. */
export function stripMarkdown(text: string): string {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s{0,3}#{1,6}\s+/, '').replace(BULLET, ''))
    .map((l) =>
      l
        .replace(/\*\*|__/g, '')
        .replace(/(^|\s)[*_](\S)/g, '$1$2')
        .replace(/(\S)[*_](?=\s|$|[.,!?])/g, '$1'),
    )
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (/[.!?:]$/.test(l) ? l : `${l}.`))
    .join(' ')
}

function renderInlines(inlines: Inline[]): ReactNode {
  return inlines.map((r, i) =>
    r.kind === 'bold' ? (
      <strong key={i} className="font-bold text-ink">
        {r.text}
      </strong>
    ) : r.kind === 'italic' ? (
      <em key={i}>{r.text}</em>
    ) : (
      <Fragment key={i}>{r.text}</Fragment>
    ),
  )
}

/** Emoji (and the joiners/variation marks around them) plus the extra space they leave. */
const EMOJI = /[ \t]*(?:\p{Extended_Pictographic}(?:\u200d|\ufe0f)*)+/gu

/** Render a reply as paragraphs and bullet lists. The interface shows no emoji, so a model's
 *  are dropped here; read-aloud and reports keep the original text. */
export function RichReply({ text }: { text: string }) {
  return (
    <div className="space-y-1.5 break-words leading-relaxed">
      {parseReply(text.replace(EMOJI, '')).map((b, i) =>
        b.kind === 'p' ? (
          <p key={i}>{renderInlines(b.inlines)}</p>
        ) : (
          <ul key={i} className="space-y-1 pl-1">
            {b.items.map((item, j) => (
              <li key={j} className="flex gap-2">
                <span
                  aria-hidden
                  className="mt-2.5 h-0.5 w-2.5 shrink-0 rounded-full bg-peach-ink/70"
                />
                <span>{renderInlines(item)}</span>
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  )
}
