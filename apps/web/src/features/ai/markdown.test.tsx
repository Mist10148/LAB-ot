import { render } from '@testing-library/react'
import { parseInline, parseReply, RichReply, stripMarkdown } from './markdown'

describe('parseInline', () => {
  it('finds bold and italic runs and keeps unclosed markers as text', () => {
    expect(parseInline('An **acid** turns it *pink*.')).toEqual([
      { kind: 'text', text: 'An ' },
      { kind: 'bold', text: 'acid' },
      { kind: 'text', text: ' turns it ' },
      { kind: 'italic', text: 'pink' },
      { kind: 'text', text: '.' },
    ])
    expect(parseInline('2 * 3 = 6')).toEqual([{ kind: 'text', text: '2 * 3 = 6' }])
  })
})

describe('parseReply', () => {
  it('turns lines into paragraphs and "- " lines into a list', () => {
    const blocks = parseReply('**Try this:** stir cup D.\n- one\n- two\n**Check:** what changed?')
    expect(blocks.map((b) => b.kind)).toEqual(['p', 'ul', 'p'])
    expect(blocks[1]).toMatchObject({ kind: 'ul', items: [[{ text: 'one' }], [{ text: 'two' }]] })
  })
  it('shows a stray heading as plain words', () => {
    expect(parseReply('## Acids')[0]).toEqual({
      kind: 'p',
      inlines: [{ kind: 'text', text: 'Acids' }],
    })
  })
})

describe('stripMarkdown', () => {
  it('gives clean sentences for read-aloud', () => {
    expect(
      stripMarkdown('**Try this:** add more juice\n- it is an **acid**\n- pink means acid'),
    ).toBe('Try this: add more juice. it is an acid. pink means acid.')
  })
})

describe('RichReply', () => {
  it('never renders model text as HTML', () => {
    const { container } = render(<RichReply text={'<img src=x onerror=alert(1)> **ok**'} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('strong')?.textContent).toBe('ok')
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>')
  })
})

describe('RichReply without emoji', () => {
  it('drops emoji a model adds, keeping the words (no-emoji interface rule)', () => {
    const { container } = render(
      <RichReply text={'Great job! 🎉 The **acid** 🧪 turns it pink ✅'} />,
    )
    expect(container.textContent).toBe('Great job! The acid turns it pink')
  })
})
