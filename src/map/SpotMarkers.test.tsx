/**
 * Regresion del paso 5: la pantalla en blanco al cargar.
 *
 * LA CAUSA: el `ref` de cada marcador se escribia como flecha en linea dentro
 * del `map()` de `SpotMarkers`. Al ser una funcion nueva en cada render, React
 * desenganchaba y reenganchaba el ref (llamada con `null` y luego con el
 * elemento), y como ese callback hace `setState`, cada render provocaba dos
 * actualizaciones que provocaban otro render. React abortaba con "Maximum
 * update depth exceeded", nadie capturaba la excepcion y el arbol entero se
 * desmontaba: pantalla en blanco.
 *
 * El test reproduce las condiciones exactas usando el ciclo de refs REAL de
 * React (el `AdvancedMarker` de mentira reenvia el ref a un nodo del DOM), asi
 * que con el bug el render nunca converge y el test revienta solo.
 *
 * No se testea el renderizado real de Google Maps, que no aportaria nada.
 */
import { render, screen, waitFor } from '@testing-library/react'
import type { ReactNode, Ref } from 'react'
import { forwardRef } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '../db/client'
import { createSpot } from '../db/repositories/spots'
import { CATEGORY_ID_CAFE } from '../db/seed'
import { FilteredSpotsProvider } from '../spots/FilteredSpotsProvider'
import { SpotSelectionProvider } from '../spots/SpotSelectionProvider'
import { SpotMarkers } from './SpotMarkers'

const spies = vi.hoisted(() => ({
  renderCount: { value: 0 },
  addMarkers: vi.fn(),
  clearMarkers: vi.fn(),
  setMap: vi.fn(),
}))

vi.mock('@vis.gl/react-google-maps', () => ({
  useMap: () => ({ panTo: vi.fn(), setZoom: vi.fn(), getZoom: () => 12 }),
  // Reenvia el ref a un nodo real para que aplique el ciclo de refs de React,
  // que es justo lo que provocaba el bucle.
  AdvancedMarker: forwardRef(function AdvancedMarker(
    { children, title, onClick }: { children?: ReactNode; title?: string; onClick?: () => void },
    ref: Ref<HTMLButtonElement>,
  ) {
    spies.renderCount.value += 1
    return (
      <button type="button" ref={ref} onClick={onClick} aria-label={title}>
        {children}
      </button>
    )
  }),
}))

vi.mock('@googlemaps/markerclusterer', () => ({
  MarkerClusterer: vi.fn(function fakeClusterer() {
    return { addMarkers: spies.addMarkers, clearMarkers: spies.clearMarkers, setMap: spies.setMap }
  }),
}))

/**
 * Los marcadores toman el mismo conjunto filtrado que la lista, y ese contexto
 * guarda los filtros en la URL: de ahi el router.
 */
function renderMarkers() {
  return render(
    <MemoryRouter>
      <SpotSelectionProvider>
        <FilteredSpotsProvider>
          <SpotMarkers />
        </FilteredSpotsProvider>
      </SpotSelectionProvider>
    </MemoryRouter>,
  )
}

async function seedSpot(name: string, lat: number, lng: number) {
  return createSpot({
    googlePlaceId: `place-${name}`,
    lat,
    lng,
    name,
    categoryId: CATEGORY_ID_CAFE,
  })
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  spies.renderCount.value = 0
  spies.addMarkers.mockClear()
  spies.clearMarkers.mockClear()
  spies.setMap.mockClear()
})

describe('SpotMarkers', () => {
  it('converge en vez de entrar en bucle de renders al recoger los refs', async () => {
    await seedSpot('Merchants Lane', 3.1439, 101.6989)
    await seedSpot('Batu Caves', 3.2379, 101.684)

    renderMarkers()

    await waitFor(() => {
      expect(screen.getAllByRole('button')).toHaveLength(2)
    })

    // Con el bug, cada render reenganchaba los refs y disparaba otro render:
    // esta cuenta se disparaba hasta que React abortaba. Un margen holgado
    // basta para distinguir "converge" de "no converge".
    const rendersAfterMount = spies.renderCount.value
    expect(rendersAfterMount).toBeLessThan(20)

    // Y se queda quieto: sin renders nuevos cuando ya no cambia nada.
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(spies.renderCount.value).toBe(rendersAfterMount)
  })

  it('entrega los marcadores recogidos al clusterer', async () => {
    await seedSpot('Merchants Lane', 3.1439, 101.6989)

    renderMarkers()

    await waitFor(() => {
      expect(spies.addMarkers).toHaveBeenCalled()
    })

    const lastCall = spies.addMarkers.mock.calls.at(-1)
    expect(lastCall?.[0]).toHaveLength(1)
  })

  it('descarta los spots con coordenadas invalidas sin tumbar el resto', async () => {
    await seedSpot('Bueno', 3.1439, 101.6989)

    // Un spot con coordenadas corruptas: el clusterer acabaria en
    // `new google.maps.LatLng(null)`, que lanza y se lleva el mapa entero.
    const roto = await seedSpot('Roto', 0, 0)
    await db.spots.update(roto.id, { lat: Number.NaN, lng: 999 })

    renderMarkers()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Bueno' })).toBeDefined()
    })
    expect(screen.queryByRole('button', { name: 'Roto' })).toBeNull()
  })

  it('no pinta nada, ni falla, sin spots guardados', async () => {
    renderMarkers()

    await waitFor(() => {
      expect(spies.clearMarkers).toHaveBeenCalled()
    })
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })
})
