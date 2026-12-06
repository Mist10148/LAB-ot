import { render, screen } from '@testing-library/react'
import axe from 'axe-core'
import { MemoryRouter } from 'react-router'
import '@/i18n'
import { almanac, catalog, hazardsFile, lessons, materialById } from '@/content'
import { buildCard } from './card'
import { MaterialCardSheet } from './MaterialCardSheet'
import { adultMaterials } from './safety'

const data = {
  materials: materialById,
  almanac,
  lessons,
  catalog,
  hazards: hazardsFile,
  adult: adultMaterials(lessons, catalog, materialById),
}

describe('MaterialCardSheet', () => {
  it('shows what vinegar is, how it is used, never-mix reasons and its lessons, accessibly', async () => {
    const { baseElement } = render(
      <MemoryRouter>
        <MaterialCardSheet card={buildCard('vinegar', data)} locale="en" onClose={() => {}} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('dialog', { name: 'What is Vinegar?' })).toBeInTheDocument()
    expect(screen.getByText(almanac.facts.vinegar.en)).toBeInTheDocument()
    expect(screen.getByText('Never mix with')).toBeInTheDocument()
    expect(screen.getAllByRole('link').length).toBeGreaterThan(0)
    const { violations } = await axe.run(baseElement, {
      rules: { 'color-contrast': { enabled: false } },
    })
    expect(violations).toEqual([])
  })
})
