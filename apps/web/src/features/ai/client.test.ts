import { parseSse, readChunk } from './client'

describe('parseSse', () => {
  it('splits complete events and keeps the remainder', () => {
    const { events, rest } = parseSse(
      'data: {"text":"Hi"}\n\ndata: {"text":" there"}\n\ndata: {"te',
    )
    expect(events).toEqual(['{"text":"Hi"}', '{"text":" there"}'])
    expect(rest).toBe('data: {"te')
  })

  it('handles CRLF and the DONE marker', () => {
    expect(parseSse('data: [DONE]\r\n\r\n').events).toEqual(['[DONE]'])
  })

  it('ignores comment and event lines', () => {
    expect(parseSse(': ping\nevent: message\ndata: {"text":"x"}\n\n').events).toEqual([
      '{"text":"x"}',
    ])
  })
})

describe('readChunk', () => {
  it('reads text, the end marker and server errors', () => {
    expect(readChunk('{"text":"Hi"}')).toEqual({ text: 'Hi' })
    expect(readChunk('[DONE]')).toEqual({ done: true })
    expect(readChunk('{"error":"provider_error"}')).toEqual({ error: 'provider_error' })
    expect(readChunk('not json')).toEqual({})
    expect(readChunk('{"text":""}')).toEqual({})
  })
})
