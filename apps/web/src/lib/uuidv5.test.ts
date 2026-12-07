import { uuidv5 } from './uuidv5'

describe('uuidv5 (P8-106)', () => {
  it('matches the RFC test vector (DNS namespace, "www.example.com")', async () => {
    expect(await uuidv5('www.example.com', '6ba7b810-9dad-11d1-80b4-00c04fd430c8')).toBe(
      '2ed6657d-e927-568b-95e1-2665a8aea6a2',
    )
  })
  it('gives the same id for the same name, a different one otherwise', async () => {
    expect(await uuidv5('u1:game:dye')).toBe(await uuidv5('u1:game:dye'))
    expect(await uuidv5('u1:game:dye')).not.toBe(await uuidv5('u2:game:dye'))
    expect(await uuidv5('u1:game:dye')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )
  })
})
