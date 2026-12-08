// Lab Book content (P8-187, P8-191): every bench item has a tool entry and every lesson says
// what it teaches, in English and Filipino.
import { describe, expect, it } from 'vitest'
import { labBook, lessons, materialById } from '@/content'
import { CATALOG } from '@/features/bench/catalog'

const both = (s: { en?: string; fil?: string } | undefined) => !!s?.en?.trim() && !!s?.fil?.trim()

describe('Lab Book content', () => {
  it('has one tool for every bench item, and no others', () => {
    expect(labBook.tools.map((t) => t.id).sort()).toEqual(Object.keys(CATALOG).sort())
  })
  it('every tool has its text in both languages and 2 to 4 steps', () => {
    for (const tool of labBook.tools) {
      expect(both(tool.about), tool.id).toBe(true)
      expect(both(tool.safety), tool.id).toBe(true)
      expect(tool.howTo.length, tool.id).toBeGreaterThanOrEqual(2)
      expect(tool.howTo.length, tool.id).toBeLessThanOrEqual(4)
      for (const step of tool.howTo) expect(both(step), tool.id).toBe(true)
      for (const m of tool.materials) expect(materialById.has(m), `${tool.id}: ${m}`).toBe(true)
    }
  })
  it('every lesson says what it teaches, in both languages', () => {
    expect(lessons.length).toBe(8)
    for (const l of lessons) expect(both(l.learned), l.id).toBe(true)
  })
})
