// P8-209: "What's in it?" for a container the camera confirmed.
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { getLesson } from '@/content'
import { ContentsChips } from './ContentsChips'

const starch = getLesson('starch-iodine-test')!
const iodine = starch.materials.find((m) => m.materialIds.includes('povidone_iodine'))!

describe('ContentsChips', () => {
  it("asks what's in a confirmed bottle and passes the group's answer on", () => {
    const onPick = vi.fn()
    render(
      <ContentsChips
        lesson={starch}
        containers={['bottle']}
        covered={[]}
        locale="en"
        onPick={onPick}
      />,
    )
    expect(screen.getByText(/What's in it\?/)).toBeInTheDocument()
    expect(screen.getByText(/counts as your group's check, not the camera's/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /iodine/i }))
    expect(onPick).toHaveBeenCalledWith(iodine.id, 'bottle')
  })

  it('asks nothing when every liquid is already confirmed', () => {
    const all = starch.materials.map((m) => m.id)
    const { container } = render(
      <ContentsChips
        lesson={starch}
        containers={['bottle']}
        covered={all}
        locale="en"
        onPick={() => {}}
      />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('asks nothing for a container no lesson liquid goes in', () => {
    const { container } = render(
      <ContentsChips
        lesson={starch}
        containers={['spoon']}
        covered={[]}
        locale="en"
        onPick={() => {}}
      />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
