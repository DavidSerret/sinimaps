/** El importador de principio a fin, con Google y el mapa sustituidos. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '../db/client'
import { createSpot, listSpots } from '../db/repositories/spots'
import { CATEGORY_ID_BAR, CATEGORY_ID_CAFE, CATEGORY_ID_OTRO } from '../db/seed'
import type { SearchArea } from '../lib/geo'
import type { PlaceCandidate } from '../places/client'
import { PlacesError } from '../places/client'
import type { TextSearcher } from '../places/hooks'
import { ImportListFlow } from './ImportListFlow'
import type { NamedPlace } from './importList'
import { addNamedPlaces } from './importList'

const AREA: SearchArea = {
  center: { lat: 3.139, lng: 101.687 },
  bounds: { north: 3.2, south: 3.08, east: 101.78, west: 101.6 },
}

const mocks = vi.hoisted(() => ({ search: vi.fn<TextSearcher>() }))

vi.mock('../places/hooks', () => ({ useTextSearcher: () => mocks.search }))
// La pausa entre busquedas se prueba en importList.test.ts; aqui solo haria esperar.
vi.mock('../lib/wait', () => ({ wait: () => Promise.resolve() }))
vi.mock('../map/useSearchArea', () => ({ useSearchArea: () => AREA }))

function place(placeId: string, googleName: string, primaryType: string | null = null) {
  return { placeId, googleName, primaryType, lat: 3.14, lng: 101.69, address: `Calle ${placeId}` }
}

/** Lo que "Google" encuentra para cada texto. */
const RESULTS: Record<string, PlaceCandidate[]> = {
  Batu: [place('batu', 'Batu Caves')],
  Café: [place('cafe', 'VCR', 'coffee_shop')],
  Kopitiam: [place('k1', 'Kopitiam Uno'), place('k2', 'Kopitiam Dos')],
  Nada: [],
}

function Harness({ namedPlaces }: { namedPlaces?: ReadonlyMap<string, NamedPlace> }) {
  const [open, setOpen] = useState(true)
  const [draft, setDraft] = useState('')
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true)
        }}
      >
        reabrir
      </button>
      <ImportListFlow
        open={open}
        onOpenChange={setOpen}
        draft={draft}
        onDraftChange={setDraft}
        {...(namedPlaces === undefined ? {} : { namedPlaces })}
      />
    </>
  )
}

function row(query: string) {
  return within(screen.getByRole('listitem', { name: query }))
}

/** Pega la lista, busca y espera a que termine. */
async function review(...lines: string[]) {
  render(<Harness />)
  fireEvent.change(screen.getByLabelText('Sitios, uno por línea'), {
    target: { value: lines.join('\n') },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Buscar y revisar' }))
  await waitFor(() => {
    expect(screen.queryByText(/^Buscando/)).toBeNull()
  })
}

function saveButton() {
  return screen.getByRole('button', { name: /^Guardar \d+ spots?$/ })
}

async function save() {
  // Deshabilitado hasta saber que spots existen ya.
  await waitFor(() => {
    expect(saveButton()).toHaveProperty('disabled', false)
  })
  fireEvent.click(saveButton())
  await screen.findByText(/spots? guardados?\./)
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  mocks.search.mockReset()
  mocks.search.mockImplementation((query) => Promise.resolve(RESULTS[query] ?? []))
})

describe('pegar la lista', () => {
  it('enseña la zona de referencia y busca con ella', async () => {
    render(<Harness />)
    expect(screen.getByRole('region', { name: 'Zona de referencia' }).textContent).toContain(
      '20 km × 13 km alrededor de 3.139, 101.687',
    )

    fireEvent.change(screen.getByLabelText('Sitios, uno por línea'), { target: { value: 'Batu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Buscar y revisar' }))

    await screen.findByText('Batu Caves')
    expect(mocks.search.mock.calls).toEqual([['Batu', AREA.bounds]])
  })

  it('avisa si hay más de 25', () => {
    render(<Harness />)
    fireEvent.change(screen.getByLabelText('Sitios, uno por línea'), {
      target: { value: Array.from({ length: 27 }, (_, i) => `Sitio ${String(i)}`).join('\n') },
    })

    expect(screen.getByRole('alert').textContent).toContain('los 2 restantes')
    expect(screen.getByText(/^25 búsquedas/)).toBeDefined()
  })
})

describe('revisión', () => {
  it('no guarda nada hasta confirmar', async () => {
    await review('Batu', 'Café')

    expect(row('Batu').getByText('Confirmada')).toBeDefined()
    expect(await db.spots.count()).toBe(0)

    await save()
    const spots = await listSpots()
    expect(spots.map((spot) => spot.googlePlaceId).sort()).toEqual(['batu', 'cafe'])
  })

  it('descartar una fila no afecta al resto', async () => {
    await review('Batu', 'Café')
    fireEvent.change(row('Café').getByLabelText('Nombre'), { target: { value: 'Mi café' } })

    fireEvent.click(row('Batu').getByRole('button', { name: 'Descartar' }))

    expect(row('Batu').getByText('Descartada')).toBeDefined()
    expect(row('Café').getByText('Confirmada')).toBeDefined()
    expect(row('Café').getByLabelText('Nombre')).toHaveProperty('value', 'Mi café')

    await save()
    expect((await listSpots()).map((spot) => spot.name)).toEqual(['Mi café'])
  })

  it('una fila ambigua no se guarda hasta que elijo, y no se pierde al guardar las demás', async () => {
    await review('Batu', 'Kopitiam')
    expect(row('Kopitiam').getByText('Elige una')).toBeDefined()

    await save()
    expect((await listSpots()).map((spot) => spot.googlePlaceId)).toEqual(['batu'])

    fireEvent.click(row('Kopitiam').getByRole('button', { name: /Kopitiam Dos/ }))
    fireEvent.click(saveButton())

    await waitFor(async () => {
      expect((await listSpots()).map((spot) => spot.googlePlaceId).sort()).toEqual(['batu', 'k2'])
    })
  })

  it('marca lo que ya tengo y no lo duplica', async () => {
    await createSpot({
      googlePlaceId: 'batu',
      lat: 1,
      lng: 1,
      name: 'Mis cuevas',
      categoryId: CATEGORY_ID_OTRO,
    })
    await review('Batu', 'Café')

    expect(await row('Batu').findByText('Ya guardado')).toBeDefined()
    expect(saveButton().textContent).toBe('Guardar 1 spot')

    await save()
    expect((await listSpots()).map((spot) => spot.name).sort()).toEqual(['Mis cuevas', 'VCR'])
  })

  it('deja claro que el nombre es de Google hasta que lo cambio', async () => {
    await review('Batu')
    expect(row('Batu').getByText(/Sugerido por Google/)).toBeDefined()

    fireEvent.change(row('Batu').getByLabelText('Nombre'), { target: { value: 'Las cuevas' } })
    expect(row('Batu').queryByText(/Sugerido por Google/)).toBeNull()

    fireEvent.change(row('Batu').getByLabelText('Nombre'), { target: { value: '' } })
    expect(saveButton()).toHaveProperty('disabled', true)
  })

  it('aplica categoría y etiquetas en bloque, respetando la fila cambiada a mano', async () => {
    await review('Batu', 'Café')
    await row('Café').findByRole('option', { name: 'Bar' })
    expect(row('Café').getByLabelText('Categoría')).toHaveProperty('value', CATEGORY_ID_CAFE)

    fireEvent.change(row('Café').getByLabelText('Categoría'), {
      target: { value: CATEGORY_ID_OTRO },
    })
    fireEvent.change(screen.getByLabelText('Categoría para todas'), {
      target: { value: CATEGORY_ID_BAR },
    })
    fireEvent.change(screen.getByLabelText('Etiquetas para todas'), {
      target: { value: 'kl, 2027' },
    })
    await save()

    const byPlace = new Map((await listSpots()).map((spot) => [spot.googlePlaceId, spot]))
    expect(byPlace.get('batu')).toMatchObject({
      categoryId: CATEGORY_ID_BAR,
      tags: ['kl', '2027'],
      city: '',
      notes: '',
    })
    expect(byPlace.get('cafe')?.categoryId).toBe(CATEGORY_ID_OTRO)
  })
})

describe('cuota agotada', () => {
  it('conserva lo resuelto y al reanudar solo busca lo que falta', async () => {
    mocks.search.mockImplementation((query) =>
      query === 'Batu'
        ? Promise.resolve(RESULTS['Batu'] ?? [])
        : Promise.reject(new PlacesError('quota', 'Se ha agotado la cuota.')),
    )
    await review('Batu', 'Café', 'Nada')

    expect(screen.getByRole('alert').textContent).toContain('Se ha agotado la cuota.')
    expect(row('Batu').getByText('Confirmada')).toBeDefined()
    expect(row('Nada').getByText('Sin buscar')).toBeDefined()
    expect(mocks.search).toHaveBeenCalledTimes(2)

    mocks.search.mockClear()
    mocks.search.mockImplementation((query) => Promise.resolve(RESULTS[query] ?? []))
    fireEvent.click(screen.getByRole('button', { name: 'Buscar las 2 que faltan' }))

    await row('Nada').findByText('Sin coincidencias')
    expect(mocks.search.mock.calls.map(([query]) => query)).toEqual(['Café', 'Nada'])
  })
})

describe('después de guardar', () => {
  it('lo no encontrado y lo que no cabía vuelven al cuadro de texto', async () => {
    const fillers = Array.from({ length: 24 }, (_, i) => `Batu ${String(i)}`)
    mocks.search.mockImplementation((query) =>
      Promise.resolve(query === 'Nada' ? [] : [place(query, query)]),
    )
    await review('Nada', ...fillers, 'Sobra')
    await save()

    expect(screen.getByLabelText('Sitios, uno por línea')).toHaveProperty('value', 'Nada\nSobra')
    expect(await db.spots.count()).toBe(24)
  })
})

describe('cerrar el panel', () => {
  it('no pierde los resultados ni guarda nada', async () => {
    await review('Batu')

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'reabrir' }))

    expect(row('Batu').getByText('Confirmada')).toBeDefined()
    expect(mocks.search).toHaveBeenCalledTimes(1)
    expect(await db.spots.count()).toBe(0)
  })
})

describe('descartar todo', () => {
  it('devuelve las líneas al cuadro de texto', async () => {
    await review('Batu', 'Café')

    fireEvent.click(screen.getByRole('button', { name: 'Descartar todo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(screen.getByLabelText('Sitios, uno por línea')).toHaveProperty('value', 'Batu\nCafé')
    expect(await db.spots.count()).toBe(0)
  })
})

describe('sitios que vienen de Takeout sin identificador válido', () => {
  it('avisa de que se han buscado por el nombre y conserva sus etiquetas y notas', async () => {
    const place = { text: 'Batu', notes: 'Ir pronto', fallback: 'unrecognised' as const }
    const namedPlaces = addNamedPlaces(new Map(), [
      { ...place, tags: ['KL'] },
      { ...place, tags: ['Favoritos'] },
    ])
    render(<Harness namedPlaces={namedPlaces} />)
    fireEvent.change(screen.getByLabelText('Sitios, uno por línea'), {
      target: { value: 'batu\nCafé' },
    })
    mocks.search.mockImplementation((query) =>
      Promise.resolve(RESULTS[query === 'batu' ? 'Batu' : query] ?? []),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Buscar y revisar' }))
    await waitFor(() => {
      expect(screen.queryByText(/^Buscando/)).toBeNull()
    })

    expect(
      row('batu').getByText(/no reconoció su identificador: buscado por el nombre/),
    ).toBeDefined()
    expect(row('Café').queryByText(/buscado por el nombre/)).toBeNull()

    await save()
    const byPlace = new Map((await listSpots()).map((spot) => [spot.googlePlaceId, spot]))
    expect(byPlace.get('batu')).toMatchObject({ tags: ['KL', 'Favoritos'], notes: 'Ir pronto' })
    expect(byPlace.get('cafe')).toMatchObject({ tags: [], notes: '' })
  })
})
