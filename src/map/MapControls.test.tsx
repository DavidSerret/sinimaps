/** Los controles del mapa. jsdom no maqueta: aqui se fijan las clases que lo sostienen. */
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { MapControls } from './MapControls'

const onLocated = vi.fn()
const map = { getZoom: vi.fn(() => 12), setZoom: vi.fn(), panTo: vi.fn() }

vi.mock('@vis.gl/react-google-maps', () => ({ useMap: () => map }))

beforeEach(() => {
  map.setZoom.mockClear()
})

describe('MapControls', () => {
  it('acerca y aleja un nivel', () => {
    render(<MapControls onLocated={onLocated} />)

    fireEvent.click(screen.getByRole('button', { name: 'Acercar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Alejar' }))

    expect(map.setZoom.mock.calls).toEqual([[13], [11]])
  })

  it('en móvil van fijos arriba y en escritorio abajo', () => {
    render(<MapControls onLocated={onLocated} />)

    const { classList } = screen.getByRole('group', { name: 'Controles del mapa' })
    expect([...classList]).toEqual(expect.arrayContaining(['top-2', 'sm:top-auto', 'sm:bottom-6']))
  })

  it('el aviso de ubicación se puede cerrar', () => {
    // jsdom no tiene geolocalizacion, que es uno de los fallos previstos.
    render(<MapControls onLocated={onLocated} />)
    fireEvent.click(screen.getByRole('button', { name: 'Centrar en mi ubicacion' }))
    expect(screen.getByRole('alert')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('al centrar en mi ubicación avisa, para que la hoja se aparte', () => {
    const coords = { latitude: 3.1, longitude: 101.6 }
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (done: PositionCallback) => {
          done({ coords } as GeolocationPosition)
        },
      },
    })
    render(<MapControls onLocated={onLocated} />)

    fireEvent.click(screen.getByRole('button', { name: 'Centrar en mi ubicacion' }))
    vi.unstubAllGlobals()

    expect(map.panTo).toHaveBeenCalledWith({ lat: 3.1, lng: 101.6 })
    expect(onLocated).toHaveBeenCalledTimes(1)
  })
})
