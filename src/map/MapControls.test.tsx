/** Los controles del mapa. jsdom no maqueta: aqui se fijan las clases que lo sostienen. */
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { MapControls } from './MapControls'

const map = { getZoom: vi.fn(() => 12), setZoom: vi.fn(), panTo: vi.fn() }

vi.mock('@vis.gl/react-google-maps', () => ({ useMap: () => map }))

beforeEach(() => {
  map.setZoom.mockClear()
})

describe('MapControls', () => {
  it('acerca y aleja un nivel', () => {
    render(<MapControls />)

    fireEvent.click(screen.getByRole('button', { name: 'Acercar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Alejar' }))

    expect(map.setZoom.mock.calls).toEqual([[13], [11]])
  })

  it('en móvil van fijos arriba y en escritorio abajo', () => {
    render(<MapControls />)

    const { classList } = screen.getByRole('group', { name: 'Controles del mapa' })
    expect([...classList]).toEqual(expect.arrayContaining(['top-2', 'sm:top-auto', 'sm:bottom-6']))
  })

  it('el aviso de ubicación se puede cerrar', () => {
    // jsdom no tiene geolocalizacion, que es uno de los fallos previstos.
    render(<MapControls />)
    fireEvent.click(screen.getByRole('button', { name: 'Centrar en mi ubicacion' }))
    expect(screen.getByRole('alert')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
