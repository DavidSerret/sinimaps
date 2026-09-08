import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import App from './App'

describe('App', () => {
  it('renderiza el nombre de la app', () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: 'SiniMaps' })).toBeDefined()
  })

  it('aplica las clases de Tailwind del smoke test visual', () => {
    const { container } = render(<App />)
    const root = container.firstElementChild

    expect(root?.className).toContain('bg-slate-900')
    expect(root?.className).toContain('text-slate-100')
  })
})
