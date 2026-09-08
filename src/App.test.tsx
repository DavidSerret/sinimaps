/**
 * El mapa real no se puede montar aqui: necesita la API de Google cargada en
 * un navegador. Lo que si se comprueba es la puerta de entrada, que decide
 * entre mapa y pantalla de configuracion.
 *
 * Las variables se fuerzan con `vi.stubEnv` en vez de confiar en que el
 * entorno no las tenga: quien tenga un `.env` con claves reales veria otro
 * resultado, y un test que depende de eso no sirve de nada.
 */
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import App from './App'

beforeEach(() => {
  vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '')
  vi.stubEnv('VITE_GOOGLE_MAPS_MAP_ID', '')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('App sin configuracion', () => {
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

  it('nombra las dos variables que faltan en vez de pintar un mapa roto', () => {
    render(<App />)

    expect(screen.getByText('VITE_GOOGLE_MAPS_API_KEY')).toBeDefined()
    expect(screen.getByText('VITE_GOOGLE_MAPS_MAP_ID')).toBeDefined()
  })

  it('solo señala la variable que falta cuando la otra esta puesta', () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'una-clave')
    render(<App />)

    expect(screen.queryByText('VITE_GOOGLE_MAPS_API_KEY')).toBeNull()
    expect(screen.getByText('VITE_GOOGLE_MAPS_MAP_ID')).toBeDefined()
  })

  it('trata una variable en blanco como ausente', () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '   ')
    render(<App />)

    expect(screen.getByText('VITE_GOOGLE_MAPS_API_KEY')).toBeDefined()
  })
})
