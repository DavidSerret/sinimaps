/**
 * La lista, contra IndexedDB real (fake-indexeddb) y sin Google de por medio.
 *
 * Que no se llame a Places aqui no es un detalle: pedir Place Details por
 * elemento renderizado dispararia la factura. La lista se pinta solo con lo
 * guardado.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '../db/client'
import { createSpot, updateSpot } from '../db/repositories/spots'
import { CATEGORY_ID_CAFE, CATEGORY_ID_RESTAURANTE } from '../db/seed'
import { FilteredSpotsProvider } from './FilteredSpotsProvider'
import { SpotList } from './SpotList'
import { SpotSelectionProvider } from './SpotSelectionProvider'
import { useSpotSelection } from './selectionContext'

/**
 * La lista lee el conjunto ya filtrado del contexto, y ese contexto guarda los
 * filtros en la URL, asi que hace falta un router por debajo.
 */
function wrap(children: ReactNode) {
  return render(
    <MemoryRouter>
      <SpotSelectionProvider>
        <FilteredSpotsProvider>{children}</FilteredSpotsProvider>
      </SpotSelectionProvider>
    </MemoryRouter>,
  )
}

async function seedSpot(name: string, categoryId: string, visited = false) {
  const spot = await createSpot({
    googlePlaceId: `place-${name}`,
    lat: 3.14,
    lng: 101.68,
    name,
    categoryId,
    tags: ['imprescindible'],
  })
  if (visited) {
    await updateSpot(spot.id, { visited: true })
  }
  return spot
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('SpotList vacía', () => {
  it('invita a crear el primer spot en vez de dejar un panel en blanco', async () => {
    const onAddSpot = vi.fn()
    wrap(<SpotList onAddSpot={onAddSpot} />)

    const cta = await screen.findByRole('button', { name: /añadir el primero/i })
    expect(screen.getByText(/todavía no hay spots/i)).toBeDefined()

    fireEvent.click(cta)
    expect(onAddSpot).toHaveBeenCalledTimes(1)
  })
})

describe('SpotList con spots', () => {
  it('muestra nombre, categoría, tags y el distintivo de visitado', async () => {
    await seedSpot('Merchants Lane', CATEGORY_ID_CAFE, true)

    wrap(<SpotList onAddSpot={vi.fn()} />)

    await screen.findByText('Merchants Lane')
    expect(screen.getByText('Cafe')).toBeDefined()
    expect(screen.getByText('imprescindible')).toBeDefined()
    expect(screen.getByText('Visitado')).toBeDefined()
  })

  it('no marca como visitado un spot pendiente', async () => {
    await seedSpot('Batu Caves', CATEGORY_ID_RESTAURANTE)

    wrap(<SpotList onAddSpot={vi.fn()} />)

    await screen.findByText('Batu Caves')
    expect(screen.queryByText('Visitado')).toBeNull()
  })
})

describe('sincronización con el mapa', () => {
  it('al pulsar un elemento selecciona con origen "list", que es lo que hace volar al mapa', async () => {
    const spot = await seedSpot('Petronas', CATEGORY_ID_RESTAURANTE)

    let selection: ReturnType<typeof useSpotSelection>['selection'] = null
    function Probe() {
      selection = useSpotSelection().selection
      return null
    }

    wrap(
      <>
        <SpotList onAddSpot={vi.fn()} />
        <Probe />
      </>,
    )

    fireEvent.click(await screen.findByText('Petronas'))

    await waitFor(() => {
      expect(selection).not.toBeNull()
    })
    expect(selection).toMatchObject({ spotId: spot.id, origin: 'list' })
  })

  it('el hover publica el spot resaltado para que el marcador reaccione', async () => {
    const spot = await seedSpot('Petronas', CATEGORY_ID_RESTAURANTE)

    let hovered: string | null = null
    function Probe() {
      hovered = useSpotSelection().hoveredSpotId
      return null
    }

    wrap(
      <>
        <SpotList onAddSpot={vi.fn()} />
        <Probe />
      </>,
    )

    const item = await screen.findByRole('button', { name: /petronas/i })

    fireEvent.mouseEnter(item)
    await waitFor(() => {
      expect(hovered).toBe(spot.id)
    })

    fireEvent.mouseLeave(item)
    await waitFor(() => {
      expect(hovered).toBeNull()
    })
  })

  it('marca con aria-current el spot seleccionado desde el mapa', async () => {
    const spot = await seedSpot('Petronas', CATEGORY_ID_RESTAURANTE)

    function Trigger() {
      const { selectFromMap } = useSpotSelection()
      return (
        <button
          type="button"
          onClick={() => {
            selectFromMap(spot.id)
          }}
        >
          simular clic en marcador
        </button>
      )
    }

    wrap(
      <>
        <SpotList onAddSpot={vi.fn()} />
        <Trigger />
      </>,
    )

    await screen.findByText('Petronas')
    fireEvent.click(screen.getByRole('button', { name: /simular clic en marcador/i }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /petronas/i })).toHaveProperty(
        'ariaCurrent',
        'true',
      )
    })
  })
})
