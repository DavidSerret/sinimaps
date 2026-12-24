/**
 * La ficha de un spot, con el cliente de Places mockeado.
 *
 * El test que mas importa es el de degradacion: sin Google, mis notas siguen
 * ahi. Es el escenario real de mala cobertura, no un caso de borde.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '../db/client'
import { createSpot, getSpot, listSpots, updateSpot } from '../db/repositories/spots'
import { CATEGORY_ID_CAFE, CATEGORY_ID_RESTAURANTE } from '../db/seed'
import type { PlaceDetails } from '../places/client'
import { PlacesError } from '../places/client'
import { clearDetailsCache } from '../places/detailsCache'
import { SpotDetail } from './SpotDetail'
import { SpotSelectionProvider } from './SpotSelectionProvider'
import { useSpotSelection } from './selectionContext'

const mocks = vi.hoisted(() => ({
  fetchDetails: vi.fn<(placeId: string) => Promise<PlaceDetails>>(),
}))

vi.mock('../places/hooks', () => ({
  usePlaceDetailsFetcher: () => mocks.fetchDetails,
}))

const DETAILS: PlaceDetails = {
  placeId: 'place-petronas',
  displayName: 'Petronas Twin Towers',
  formattedAddress: 'Kuala Lumpur City Centre, 50088 Kuala Lumpur',
  weekdayDescriptions: ['lunes: 9:00–21:00'],
  periods: [{ openDay: 1, openMinutes: 540, closeDay: 1, closeMinutes: 1260 }],
  utcOffsetMinutes: 480,
  rating: 4.6,
  userRatingCount: 1234,
  photos: [],
  attributions: [],
  location: { lat: 3.1578, lng: 101.7117 },
}

/** Abre y cierra la ficha desde fuera, como haria la lista o el mapa. */
function Trigger({ spotId }: { spotId: string }) {
  const { selectFromList, clearSelection } = useSpotSelection()
  return (
    <>
      <button
        type="button"
        onClick={() => {
          selectFromList(spotId)
        }}
      >
        abrir ficha
      </button>
      <button type="button" onClick={clearSelection}>
        cerrar desde fuera
      </button>
    </>
  )
}

function renderDetail(spotId: string) {
  return render(
    <SpotSelectionProvider>
      <Trigger spotId={spotId} />
      <SpotDetail />
    </SpotSelectionProvider>,
  )
}

async function seedSpot() {
  return createSpot({
    googlePlaceId: 'place-petronas',
    lat: 3.1578,
    lng: 101.7117,
    name: 'Las Torres',
    categoryId: CATEGORY_ID_RESTAURANTE,
    tags: ['vistas'],
    notes: 'Subir al puente al atardecer',
  })
}

/** Abre la ficha y espera a que aparezca. */
async function open() {
  fireEvent.click(screen.getByRole('button', { name: 'abrir ficha' }))
  await screen.findByRole('dialog')
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  clearDetailsCache()
  mocks.fetchDetails.mockReset()
  mocks.fetchDetails.mockResolvedValue(DETAILS)
})

describe('degradación cuando Google falla', () => {
  it('muestra todo mi contenido y un aviso con reintentar', async () => {
    mocks.fetchDetails.mockRejectedValue(
      new PlacesError('offline', 'No hay conexion a internet. Conectate y vuelve a intentarlo.'),
    )

    const spot = await seedSpot()
    renderDetail(spot.id)
    await open()

    // Mis datos, intactos.
    expect(screen.getByLabelText('Nombre')).toHaveProperty('value', 'Las Torres')
    expect(screen.getByLabelText('Etiquetas')).toHaveProperty('value', 'vistas')
    expect(screen.getByLabelText('Notas')).toHaveProperty('value', 'Subir al puente al atardecer')

    // Y el aviso, sin tapar nada.
    const notice = await screen.findByRole('status')
    expect(notice.textContent).toContain('No hay conexion')
    expect(screen.getByRole('button', { name: /reintentar/i })).toBeDefined()
  })

  it('el botón de reintentar vuelve a pedir la ficha', async () => {
    mocks.fetchDetails.mockRejectedValueOnce(new PlacesError('network', 'Sin contacto con Google.'))

    const spot = await seedSpot()
    renderDetail(spot.id)
    await open()

    await screen.findByRole('status')
    expect(mocks.fetchDetails).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: /reintentar/i }))

    await screen.findByText('Petronas Twin Towers')
    expect(mocks.fetchDetails).toHaveBeenCalledTimes(2)
  })
})

describe('datos de Google', () => {
  it('los muestra separados de los míos y sin guardarlos', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)
    await open()

    await screen.findByText('Petronas Twin Towers')
    expect(screen.getByText(/Kuala Lumpur City Centre/)).toBeDefined()
    expect(screen.getByText('4.6')).toBeDefined()

    // Encabezados que separan los dos origenes.
    expect(screen.getByText('Lo mío')).toBeDefined()
    expect(screen.getByText('Según Google')).toBeDefined()
    expect(screen.getByText(/no se guarda/i)).toBeDefined()

    // Nada de Google ha tocado la base: mi nombre sigue siendo el mio.
    const stored = await getSpot(spot.id)
    expect(stored?.name).toBe('Las Torres')
  })

  it('atribuye a Google', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)
    await open()

    await screen.findByText('Petronas Twin Towers')
    expect(screen.getByRole('img', { name: 'Google' })).toBeDefined()
  })
})

describe('caché en memoria', () => {
  it('no vuelve a facturar al reabrir la misma ficha', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)

    await open()
    await screen.findByText('Petronas Twin Towers')
    expect(mocks.fetchDetails).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'cerrar desde fuera' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    await open()
    await screen.findByText('Petronas Twin Towers')

    // Segunda y tercera apertura: sigue habiendo una sola llamada.
    fireEvent.click(screen.getByRole('button', { name: 'cerrar desde fuera' }))
    await open()
    await screen.findByText('Petronas Twin Towers')

    expect(mocks.fetchDetails).toHaveBeenCalledTimes(1)
  })
})

describe('edición en línea', () => {
  it('persiste el nombre al salir del campo', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)
    await open()

    const input = screen.getByLabelText('Nombre')
    fireEvent.change(input, { target: { value: 'Petronas, mi versión' } })
    fireEvent.blur(input)

    await waitFor(async () => {
      expect((await getSpot(spot.id))?.name).toBe('Petronas, mi versión')
    })
  })

  it('no permite dejar el nombre vacío', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)
    await open()

    const input = screen.getByLabelText('Nombre')
    fireEvent.change(input, { target: { value: '   ' } })
    fireEvent.blur(input)

    await waitFor(() => {
      expect(input).toHaveProperty('value', 'Las Torres')
    })
    expect((await getSpot(spot.id))?.name).toBe('Las Torres')
  })

  it('persiste notas, etiquetas y categoría', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)
    await open()

    const notes = screen.getByLabelText('Notas')
    fireEvent.change(notes, { target: { value: 'Mejor entre semana' } })
    fireEvent.blur(notes)

    const tags = screen.getByLabelText('Etiquetas')
    fireEvent.change(tags, { target: { value: ' vistas , atardecer ' } })
    fireEvent.blur(tags)

    // El select nace deshabilitado y sin opciones hasta que useLiveQuery
    // entrega las categorias; cambiarlo antes seria un no-op silencioso.
    const category = screen.getByLabelText('Categoría')
    await waitFor(() => {
      expect(category).toHaveProperty('disabled', false)
    })
    fireEvent.change(category, { target: { value: CATEGORY_ID_CAFE } })

    await waitFor(async () => {
      const stored = await getSpot(spot.id)
      expect(stored?.notes).toBe('Mejor entre semana')
      expect(stored?.tags).toEqual(['vistas', 'atardecer'])
      expect(stored?.categoryId).toBe(CATEGORY_ID_CAFE)
    })
  })

  it('guarda mi valoración personal y permite quitarla', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)
    await open()

    fireEvent.click(screen.getByRole('button', { name: '4 de 5' }))
    await waitFor(async () => {
      expect((await getSpot(spot.id))?.personalRating).toBe(4)
    })

    // Volver a pulsar la misma estrella la quita.
    fireEvent.click(screen.getByRole('button', { name: '4 de 5' }))
    await waitFor(async () => {
      expect((await getSpot(spot.id))?.personalRating).toBeNull()
    })
  })

  it('alterna visitado', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)
    await open()

    fireEvent.click(screen.getByRole('button', { name: /marcar visitado/i }))

    await waitFor(async () => {
      expect((await getSpot(spot.id))?.visited).toBe(true)
    })
  })
})

describe('borrado', () => {
  it('pide confirmación y borra de forma lógica', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)
    await open()

    // El primer clic solo pide confirmacion: nada se ha borrado todavia.
    fireEvent.click(screen.getByRole('button', { name: /^borrar$/i }))
    expect(await listSpots()).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: /confirmar borrado/i }))

    await waitFor(async () => {
      expect(await listSpots()).toHaveLength(0)
    })

    // Borrado logico: la fila sigue en la tabla con su marca.
    expect(await db.spots.count()).toBe(1)
    const stored = await db.spots.get(spot.id)
    expect(stored?.deletedAt).toBeGreaterThan(0)

    // Y la ficha se cierra sola.
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })
})

describe('refresco de coordenadas', () => {
  it('no toca la base si las coordenadas están vigentes', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)
    await open()
    await screen.findByText('Petronas Twin Towers')

    const stored = await getSpot(spot.id)
    expect(stored?.coordsFetchedAt).toBe(spot.coordsFetchedAt)
  })

  it('reescribe lat, lng y coordsFetchedAt cuando han caducado', async () => {
    const spot = await seedSpot()
    // Envejece las coordenadas mas de 30 dias.
    await updateSpot(spot.id, {
      coordsFetchedAt: Date.now() - 31 * 24 * 60 * 60 * 1000,
      lat: 0,
      lng: 0,
    })

    renderDetail(spot.id)
    await open()
    await screen.findByText('Petronas Twin Towers')

    await waitFor(async () => {
      const stored = await getSpot(spot.id)
      expect(stored?.lat).toBe(DETAILS.location?.lat)
      expect(stored?.lng).toBe(DETAILS.location?.lng)
    })
  })
})

describe('cerrar la ficha', () => {
  it('se cierra con Escape', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)
    await open()

    fireEvent.keyDown(window, { key: 'Escape' })

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })

  it('se cierra con el botón de cerrar', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)
    await open()

    fireEvent.click(screen.getByRole('button', { name: /cerrar ficha/i }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })
})

describe('cambios que llegan de otro dispositivo con la ficha abierta', () => {
  beforeEach(() => {
    mocks.fetchDetails.mockResolvedValue(DETAILS)
  })

  it('se ven, y salir de un campo sin tocarlo no los deshace', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)
    fireEvent.click(screen.getByRole('button', { name: 'abrir ficha' }))
    const notes = await screen.findByDisplayValue('Subir al puente al atardecer')
    fireEvent.focus(notes)

    await updateSpot(spot.id, { notes: 'Escrito en el móvil' })
    expect(await screen.findByDisplayValue('Escrito en el móvil')).toBe(notes)
    fireEvent.blur(notes)

    expect((await getSpot(spot.id))?.notes).toBe('Escrito en el móvil')
  })

  it('no borran lo que se está escribiendo', async () => {
    const spot = await seedSpot()
    renderDetail(spot.id)
    fireEvent.click(screen.getByRole('button', { name: 'abrir ficha' }))
    const notes = await screen.findByDisplayValue('Subir al puente al atardecer')
    fireEvent.change(notes, { target: { value: 'A medio escribir' } })

    await updateSpot(spot.id, { name: 'Otro nombre', notes: 'Escrito en el móvil' })
    await screen.findByDisplayValue('Otro nombre')
    expect(screen.getByDisplayValue('A medio escribir')).toBe(notes)
    fireEvent.blur(notes)

    await waitFor(async () => {
      expect((await getSpot(spot.id))?.notes).toBe('A medio escribir')
    })
  })
})
