/**
 * Flujo de alta completo con el cliente de Places mockeado.
 *
 * Lo que importa aqui es que el spot guardado lleve exactamente los campos que
 * toca: el placeId y las coordenadas de Google, mis datos del formulario, y
 * `city`/`country` vacios porque no pueden salir de Place Details.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '../db/client'
import { listSpots } from '../db/repositories/spots'
import { CATEGORY_ID_CAFE, CATEGORY_ID_RESTAURANTE } from '../db/seed'
import type { PlaceSuggestion, ResolvedPlace } from '../places/client'
import { PlacesError } from '../places/client'
import { AddSpotFlow } from './AddSpotFlow'

/** AddSpotFlow es controlado; este harness le da el estado de apertura. */
function Harness() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true)
        }}
      >
        Añadir spot
      </button>
      <AddSpotFlow open={open} onOpenChange={setOpen} />
    </>
  )
}

const mocks = vi.hoisted(() => ({
  suggest: vi.fn<(input: string) => Promise<PlaceSuggestion[]>>(),
  resolve: vi.fn<(placeId: string) => Promise<ResolvedPlace>>(),
  sessionsCreated: { count: 0 },
}))

vi.mock('../places/hooks', () => ({
  useSearchSessionFactory: () => () => {
    mocks.sessionsCreated.count += 1
    return { suggest: mocks.suggest, resolve: mocks.resolve }
  },
}))

const SUGGESTION: PlaceSuggestion = {
  placeId: 'ChIJ5-rvAcpJzDERfSgcL1400aQ',
  primaryText: 'Petronas Twin Towers',
  secondaryText: 'Kuala Lumpur City Centre',
}

const RESOLVED: ResolvedPlace = {
  placeId: 'ChIJ5-rvAcpJzDERfSgcL1400aQ',
  lat: 3.1578,
  lng: 101.7117,
  googleName: 'Petronas Twin Towers',
  primaryType: 'tourist_attraction',
}

function first<T>(items: readonly T[]): T {
  const [head] = items
  if (head === undefined) {
    throw new Error('Se esperaba al menos un elemento')
  }
  return head
}

/** Abre el panel, busca y elige la primera sugerencia. */
async function reachForm(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: /añadir spot/i }))

  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'petronas' } })

  const suggestion = await screen.findByRole('button', { name: /petronas twin towers/i })
  fireEvent.click(suggestion)

  await screen.findByLabelText('Nombre')
}

beforeEach(async () => {
  await db.delete()
  await db.open()

  mocks.sessionsCreated.count = 0
  mocks.suggest.mockReset()
  mocks.resolve.mockReset()
  mocks.suggest.mockResolvedValue([SUGGESTION])
  mocks.resolve.mockResolvedValue(RESOLVED)
})

describe('alta de un spot', () => {
  it('guarda el spot con los campos correctos', async () => {
    render(<Harness />)
    await reachForm()

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Las Torres' } })
    fireEvent.change(screen.getByLabelText('Etiquetas'), {
      target: { value: ' vistas , atardecer , ' },
    })
    fireEvent.change(screen.getByLabelText('Notas'), {
      target: { value: 'Subir al puente' },
    })

    const before = Date.now()
    fireEvent.click(screen.getByRole('button', { name: /guardar spot/i }))

    await waitFor(async () => {
      expect(await listSpots()).toHaveLength(1)
    })

    const spot = first(await listSpots())

    expect(spot.googlePlaceId).toBe(RESOLVED.placeId)
    expect(spot.lat).toBe(RESOLVED.lat)
    expect(spot.lng).toBe(RESOLVED.lng)
    expect(spot.name).toBe('Las Torres')
    expect(spot.tags).toEqual(['vistas', 'atardecer'])
    expect(spot.notes).toBe('Subir al puente')
    expect(spot.visited).toBe(false)
    expect(spot.personalRating).toBeNull()

    // Nunca desde Place Details: se poblaran con Nominatim mas adelante.
    expect(spot.city).toBe('')
    expect(spot.country).toBe('')

    // Coordenadas recien pedidas, para poder purgarlas a los 30 dias.
    expect(spot.coordsFetchedAt).toBeGreaterThanOrEqual(before)
    expect(spot.coordsFetchedAt).toBeLessThanOrEqual(Date.now())
  })

  it('no guarda el nombre de Google salvo que se acepte explicitamente', async () => {
    render(<Harness />)
    await reachForm()

    // El campo arranca vacio aunque Google haya devuelto un nombre.
    const nameInput = screen.getByLabelText('Nombre')
    expect(nameInput).toHaveProperty('value', '')

    // Y sin nombre no se puede guardar.
    expect(screen.getByRole('button', { name: /guardar spot/i })).toHaveProperty('disabled', true)

    // El nombre de Google esta a la vista, como sugerencia que hay que aceptar.
    fireEvent.click(screen.getByRole('button', { name: /usar este nombre/i }))
    expect(nameInput).toHaveProperty('value', 'Petronas Twin Towers')

    fireEvent.click(screen.getByRole('button', { name: /guardar spot/i }))

    await waitFor(async () => {
      expect(await listSpots()).toHaveLength(1)
    })
    expect(first(await listSpots()).name).toBe('Petronas Twin Towers')
  })

  it('preselecciona la categoria segun el primaryType, y se puede cambiar', async () => {
    mocks.resolve.mockResolvedValue({ ...RESOLVED, primaryType: 'italian_restaurant' })

    render(<Harness />)
    await reachForm()

    // Las categorias llegan por useLiveQuery, asi que el select no tiene sus
    // opciones en el primer render.
    const category = screen.getByLabelText('Categoría')
    await waitFor(() => {
      expect(category).toHaveProperty('value', CATEGORY_ID_RESTAURANTE)
    })

    fireEvent.change(category, { target: { value: CATEGORY_ID_CAFE } })
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Un sitio' } })
    fireEvent.click(screen.getByRole('button', { name: /guardar spot/i }))

    await waitFor(async () => {
      expect(await listSpots()).toHaveLength(1)
    })
    expect(first(await listSpots()).categoryId).toBe(CATEGORY_ID_CAFE)
  })

  it('cancelar no deja nada guardado', async () => {
    render(<Harness />)
    await reachForm()

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'A medias' } })
    fireEvent.click(screen.getByRole('button', { name: /atrás/i }))

    expect(await listSpots()).toHaveLength(0)
    expect(screen.getByRole('button', { name: /añadir spot/i })).toBeDefined()
  })

  it('muestra el motivo concreto cuando Places falla', async () => {
    mocks.suggest.mockRejectedValue(
      new PlacesError('quota', 'Se ha agotado la cuota de Places. Revisa los limites diarios.'),
    )

    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: /añadir spot/i }))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'petronas' } })

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('cuota de Places')
  })
})

describe('session tokens', () => {
  it('usa una sesion por busqueda y la renueva tras resolver', async () => {
    render(<Harness />)

    // Abrir el panel abre una sesion.
    fireEvent.click(screen.getByRole('button', { name: /añadir spot/i }))
    expect(mocks.sessionsCreated.count).toBe(1)

    // Varias pulsaciones comparten esa misma sesion.
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'pet' } })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'petro' } })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'petronas' } })

    const suggestion = await screen.findByRole('button', { name: /petronas twin towers/i })
    expect(mocks.sessionsCreated.count).toBe(1)

    // El debounce evita ademas una peticion por tecla.
    expect(mocks.suggest).toHaveBeenCalledTimes(1)

    fireEvent.click(suggestion)
    await screen.findByLabelText('Nombre')

    // Al resolver se consume el token; la siguiente alta abre otra sesion.
    fireEvent.click(screen.getByRole('button', { name: /atrás/i }))
    fireEvent.click(screen.getByRole('button', { name: /añadir spot/i }))
    expect(mocks.sessionsCreated.count).toBe(2)
  })
})
