import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import '@/i18n'
import { PrintPage } from './PrintPage'

function show(path: string) {
  return render(
    <RouterProvider
      router={createMemoryRouter([{ path: '/print', element: <PrintPage /> }], {
        initialEntries: [path],
      })}
    />,
  )
}

it('opens the requested bench lesson with a plain tracking mat', () => {
  const { container } = show('/print?lesson=baking-soda-balloon')
  expect(screen.getByRole('heading', { name: 'AR reference mat' })).toBeInTheDocument()
  expect(screen.getByRole('combobox', { name: 'Lesson' })).toHaveValue('baking-soda-balloon')
  expect(container.querySelectorAll('svg g.marker')).toHaveLength(4)
  expect(container.querySelectorAll('svg circle')).toHaveLength(0)
})

it('keeps the red-cabbage colour mat with its five labelled cups', () => {
  const { container } = show('/print?lesson=red-cabbage-ph')
  expect(screen.getByRole('heading', { name: 'Colour reference mat' })).toBeInTheDocument()
  expect(container.querySelectorAll('svg g.marker')).toHaveLength(4)
  expect(container.querySelectorAll('svg circle')).toHaveLength(5)
})
