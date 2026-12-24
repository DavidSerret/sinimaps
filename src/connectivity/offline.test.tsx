/** Lo que se ve cuando no hay red: el indicador, la lista y la ficha. */
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '../db/client'
import { createSpot, markPlaceMissing } from '../db/repositories/spots'
import { CATEGORY_ID_CAFE } from '../db/seed'
import { FilteredSpotsProvider } from '../spots/FilteredSpotsProvider'
import { SpotDetail } from '../spots/SpotDetail'
import { SpotSelectionProvider } from '../spots/SpotSelectionProvider'
import { SpotsPanel } from '../spots/SpotsPanel'
import { ConnectionBadge } from './ConnectionBadge'
import type { Connectivity } from './connectivityContext'
import { ConnectivityContext } from './connectivityContext'

// Arrancando sin red, la libreria de Places no llega a cargar.
vi.mock('../places/hooks', () => ({ usePlaceDetailsFetcher: () => null }))

function renderApp(connectivity: Connectivity) {
  render(
    <MemoryRouter>
      <ConnectivityContext.Provider value={connectivity}>
        <SpotSelectionProvider>
          <FilteredSpotsProvider>
            <ConnectionBadge />
            <SpotsPanel
              onAddSpot={vi.fn()}
              onOpenAccount={vi.fn()}
              snap="half"
              onSnapChange={vi.fn()}
            />
            <SpotDetail />
          </FilteredSpotsProvider>
        </SpotSelectionProvider>
      </ConnectivityContext.Provider>
    </MemoryRouter>,
  )
}

function badge() {
  return screen.getByRole('status', { name: 'Conexión' }).textContent
}

async function seedSpot() {
  return createSpot({
    googlePlaceId: 'p1',
    lat: 3.1578,
    lng: 101.7117,
    name: 'Las Torres',
    categoryId: CATEGORY_ID_CAFE,
    notes: 'Subir al atardecer',
  })
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('sin conexión', () => {
  it('se consultan spots, posiciones y notas', async () => {
    await seedSpot()
    renderApp({ online: false, google: 'failed' })

    expect(badge()).toContain('Sin conexión')
    expect(await screen.findByText('3.15780, 101.71170')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: /Las Torres/ }))

    expect(await screen.findByLabelText('Notas')).toHaveProperty('value', 'Subir al atardecer')
    expect(screen.getByText(/Sin acceso a Google/)).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })
})

describe('con conexión', () => {
  it('lo indica, y la lista no repite las posiciones del mapa', async () => {
    await seedSpot()
    renderApp({ online: true, google: 'ready' })

    expect(badge()).toBe('En línea')
    await screen.findByText('Las Torres')
    expect(screen.queryByText('3.15780, 101.71170')).toBeNull()
  })

  it('si Google no ha cargado, ofrece recargar', () => {
    renderApp({ online: true, google: 'failed' })

    expect(badge()).toContain('Google no disponible')
    expect(screen.getByRole('button', { name: 'Recargar' })).toBeDefined()
  })
})

describe('sitio que Google ya no reconoce', () => {
  it('se avisa en la ficha sin ocultar mis notas', async () => {
    const spot = await seedSpot()
    await markPlaceMissing(spot.id)
    renderApp({ online: true, google: 'ready' })

    fireEvent.click(await screen.findByRole('button', { name: /Las Torres/ }))

    expect((await screen.findByRole('note')).textContent).toContain('Google ya no reconoce')
    expect(screen.getByLabelText('Notas')).toHaveProperty('value', 'Subir al atardecer')
  })
})
