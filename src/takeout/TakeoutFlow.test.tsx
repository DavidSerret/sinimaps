/** El importador de Takeout de principio a fin, con Google sustituido. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '../db/client'
import { createSpot, listSpots } from '../db/repositories/spots'
import { CATEGORY_ID_CAFE, CATEGORY_ID_OTRO } from '../db/seed'
import type { PlaceCandidate } from '../places/client'
import { NO_PREFERRED_AREA, PlacesError } from '../places/client'
import type { TextSearcher } from '../places/hooks'
import { TakeoutFlow } from './TakeoutFlow'
import { placeIdFromFeatureId } from './placeUrl'

const { File: NodeFile } = await vi.importActual<{ File: typeof File }>('node:buffer')

const mocks = vi.hoisted(() => ({
  fetch: vi.fn<(id: string) => Promise<PlaceCandidate>>(),
  search: vi.fn<TextSearcher>(),
}))

vi.mock('../places/hooks', () => ({
  usePlaceCandidateFetcher: () => mocks.fetch,
  useTextSearcher: () => mocks.search,
}))
// Si algo usara el encuadre del mapa, las busquedas llevarian esta zona.
vi.mock('../map/useSearchArea', () => ({
  useSearchArea: () => ({ center: { lat: 3.1, lng: 101.6 }, bounds: MAP_BOUNDS }),
}))
vi.mock('../lib/wait', () => ({ wait: () => Promise.resolve() }))

const MAP_BOUNDS = { north: 3.2, south: 3, east: 101.7, west: 101.5 }

function found(placeId: string, address = `Calle ${placeId}`): PlaceCandidate {
  return { placeId, lat: 41.95, lng: -87.65, googleName: placeId, primaryType: null, address }
}

function row(name: string) {
  return within(screen.getByRole('listitem', { name }))
}

async function searchByName() {
  const button = await screen.findByRole('button', { name: /^Buscar \d+ por su nombre$/ })
  fireEvent.click(button)
  await waitFor(() => {
    expect(screen.queryByText(/^Buscando/)).toBeNull()
  })
}

function hex(n: number) {
  return `0x${(0xabc000 + n).toString(16)}`
}
function idOf(n: number) {
  return placeIdFromFeatureId('0x31cc49', hex(n))
}
function line(n: number) {
  return `Sitio ${String(n)},Nota ${String(n)},https://www.google.com/maps/place/x/data=!4m2!3m1!1s0x31cc49:${hex(n)},,`
}
function list(name: string, ...lines: string[]) {
  return new NodeFile([['Title,Note,URL,Tags,Comment', ...lines].join('\n')], `${name}.csv`)
}

function choose(...files: File[]) {
  render(<TakeoutFlow open onOpenChange={vi.fn()} />)
  fireEvent.change(screen.getByLabelText('Fichero de Takeout'), { target: { files } })
}

async function summary() {
  const terms = [...(await screen.findByLabelText('Resumen')).querySelectorAll('dt')]
  return Object.fromEntries(
    terms.map((term) => [term.textContent, Number(term.nextElementSibling?.textContent)]),
  )
}

async function lookUp() {
  // Deshabilitado hasta saber que spots existen ya.
  const start = await screen.findByRole('button', { name: /^Consultar [1-9]\d* sitios?$/ })
  fireEvent.click(start)
  await waitFor(() => {
    expect(screen.queryByText(/^Buscando/)).toBeNull()
  })
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  mocks.search.mockReset()
  mocks.search.mockResolvedValue([])
  mocks.fetch.mockReset()
  mocks.fetch.mockImplementation((placeId) =>
    Promise.resolve({
      placeId,
      lat: 3,
      lng: 101,
      googleName: `Google ${placeId.slice(-4)}`,
      primaryType: 'coffee_shop',
      address: 'KL',
    }),
  )
})

describe('resumen previo', () => {
  it('cuenta lo que hay, lo que ya tengo y lo que no se puede, sin consultar ni guardar', async () => {
    await createSpot({
      googlePlaceId: idOf(1),
      lat: 1,
      lng: 1,
      name: 'Mío',
      categoryId: CATEGORY_ID_OTRO,
    })
    choose(
      list('KL', line(1), line(2), line(3), 'Pin,,https://www.google.com/maps/search/x,,'),
      list('Penang', line(3), 'Web,,https://example.com/,,'),
    )

    await waitFor(async () => {
      expect(await summary()).toEqual({
        Entradas: 6,
        'Ya las tienes': 1,
        'Repetidas entre listas (se unen)': 1,
        'No se pueden importar': 2,
        'Spots nuevos': 2,
      })
    })
    const rejected = within(screen.getByRole('list', { name: 'No se pueden importar' }))
    expect(rejected.getByText('El enlace no identifica el sitio: 1')).toBeDefined()
    expect(rejected.getByText('No es un sitio de Google Maps: 1')).toBeDefined()
    expect(mocks.fetch).not.toHaveBeenCalled()
    expect(await db.spots.count()).toBe(1)
  })

  it('estima las peticiones y avisa solo si pasan de 200', async () => {
    const lines = Array.from({ length: 200 }, (_, n) => line(n))
    choose(list('Justa', ...lines), list('Extra', 'Pin,,https://www.google.com/maps/search/x,,'))

    const cost = await screen.findByRole('region', { name: 'Coste estimado' })
    expect(cost.textContent).toContain('Unas 201 peticiones a Places')
    expect(cost.textContent).toContain('200 para consultar los spots nuevos y 1 más')
    expect(within(cost).getByRole('alert').textContent).toContain('cuota diaria de 200')

    fireEvent.click(screen.getByRole('checkbox', { name: /^Extra/ }))
    expect(cost.textContent).toContain('Unas 200 peticiones a Places')
    expect(within(cost).queryByRole('alert')).toBeNull()
    expect(mocks.fetch).not.toHaveBeenCalled()
  })

  it('un fichero de otro producto se rechaza sin tocar la base', async () => {
    choose(new NodeFile(['Fecha,Importe\n1,2\n'], 'gastos.csv'))

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /no hay listas de Google Maps.*No se ha guardado nada/,
    )
    expect(await db.spots.count()).toBe(0)
  })
})

describe('importar', () => {
  it('no guarda nada hasta confirmar, y cada spot lleva la etiqueta de su lista', async () => {
    choose(list('KL', line(1), line(2)), list('Penang', line(2), line(3)))
    await lookUp()
    expect(mocks.fetch).toHaveBeenCalledTimes(3)
    expect(await db.spots.count()).toBe(0)

    fireEvent.click(screen.getByRole('button', { name: 'Guardar 3 spots' }))
    await screen.findByText('3 spots guardados.')

    const byPlace = new Map((await listSpots()).map((spot) => [spot.googlePlaceId, spot]))
    expect(byPlace.get(idOf(1))).toMatchObject({
      name: `Google ${idOf(1).slice(-4)}`,
      tags: ['KL'],
      notes: 'Nota 1',
      categoryId: CATEGORY_ID_CAFE,
      city: '',
    })
    expect(byPlace.get(idOf(2))?.tags).toEqual(['KL', 'Penang'])
    expect(byPlace.get(idOf(3))?.tags).toEqual(['Penang'])

    // De vuelta en el resumen, ya constan como guardados.
    await waitFor(async () => {
      expect(await summary()).toMatchObject({ 'Ya las tienes': 4, 'Spots nuevos': 0 })
    })
  })

  it('solo importa las listas elegidas', async () => {
    choose(list('KL', line(1)), list('Penang', line(2)))
    fireEvent.click(await screen.findByRole('checkbox', { name: /^KL/ }))
    await lookUp()

    expect(mocks.fetch.mock.calls).toEqual([[idOf(2)]])
  })

  it.each(['notFound', 'invalidId'] as const)(
    'un identificador que falla con %s se avisa y se busca por el nombre, sin perder el resto',
    async (kind) => {
      const reply = mocks.fetch.getMockImplementation()
      mocks.fetch.mockImplementation((id) =>
        id === idOf(1) || reply === undefined
          ? Promise.reject(new PlacesError(kind, 'No está'))
          : reply(id),
      )
      mocks.search.mockResolvedValue([found('uno')])
      choose(list('KL', line(1), line(2)))
      await lookUp()

      expect(screen.getByRole('alert').textContent).toContain(
        'no ha reconocido el identificador de 1 sitio',
      )
      await searchByName()

      expect(mocks.search.mock.calls).toEqual([['Sitio 1', NO_PREFERRED_AREA]])
      expect(row('Sitio 1').getByText(/no reconoció su identificador/)).toBeDefined()
      expect(row('Sitio 1').getByText('Por confirmar')).toBeDefined()
      expect(row('Sitio 2').getByText('Confirmada')).toBeDefined()

      fireEvent.click(row('Sitio 1').getByRole('button', { name: /Calle uno/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Guardar 2 spots' }))
      await screen.findByText('2 spots guardados.')
      const byPlace = new Map((await listSpots()).map((spot) => [spot.googlePlaceId, spot]))
      expect(byPlace.get('uno')).toMatchObject({ tags: ['KL'], notes: 'Nota 1' })

      // Aunque su identificador siga sin valer, no se vuelve a ofrecer.
      await waitFor(async () => {
        expect(await summary()).toMatchObject({ 'Ya las tienes': 2, 'No se pueden importar': 0 })
      })
    },
  )

  it('si Google no reconoce ninguno, se pueden buscar todos por el nombre', async () => {
    mocks.fetch.mockRejectedValue(new PlacesError('invalidId', 'No vale'))
    choose(list('KL', line(1), line(2)))
    await lookUp()
    await searchByName()

    expect(mocks.search.mock.calls.map(([query]) => query)).toEqual(['Sitio 1', 'Sitio 2'])
    expect(screen.getAllByText('Sin coincidencias')).toHaveLength(2)
  })

  it('una lista de cientos se pinta por partes y se guarda entera', async () => {
    // `findBy` vuelca el DOM entero en cada intento fallido, y con tantas filas
    // no llega a tiempo. Mirar solo el texto es inmediato.
    const waitForText = (text: string) =>
      waitFor(() => {
        if (!document.body.textContent.includes(text)) {
          throw new Error(`Aún no aparece: ${text}`)
        }
      })

    choose(list('Grande', ...Array.from({ length: 200 }, (_, n) => line(n))))
    await waitForText('Consultar 200 sitios')
    fireEvent.click(screen.getByText('Consultar 200 sitios'))
    await waitForText('Guardar 200 spots')
    const save = screen.getByText('Guardar 200 spots')
    await waitFor(() => {
      expect(save).toHaveProperty('disabled', false)
    })

    expect(screen.getByLabelText('Sitios por revisar').children).toHaveLength(50)
    expect(screen.getByText('Ver más (150 sin mostrar)')).toBeDefined()

    fireEvent.click(save)
    await waitForText('200 spots guardados.')
    expect(await db.spots.count()).toBe(200)
  })
})

describe('búsqueda por nombre', () => {
  function starredFile(...features: { name: string; coordinates?: number[]; address?: string }[]) {
    const collection = {
      type: 'FeatureCollection',
      features: features.map(({ name, coordinates = [0, 0], address }, index) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates },
        properties: {
          google_maps_url: `http://maps.google.com/?cid=${String(index + 1)}`,
          location: { name, address },
        },
      })),
    }
    return new NodeFile([JSON.stringify(collection)], 'Saved Places.json')
  }

  it('se sesga por las coordenadas de cada entrada, nunca por el mapa', async () => {
    choose(
      starredFile(
        { name: 'Wrigley', coordinates: [-87.6553, 41.9484] },
        { name: 'Ópera', coordinates: [151.2153, -33.8568] },
        { name: 'Sin posición' },
      ),
    )
    await searchByName()

    expect(mocks.search.mock.calls).toEqual([
      ['Wrigley', { center: { lat: 41.9484, lng: -87.6553 }, radius: 1000 }],
      ['Ópera', { center: { lat: -33.8568, lng: 151.2153 }, radius: 1000 }],
      ['Sin posición', NO_PREFERRED_AREA],
    ])
  })

  it('un resultado único nunca se confirma solo, ni con coordenadas', async () => {
    mocks.search.mockImplementation((query) => Promise.resolve([found(query)]))
    choose(
      starredFile({ name: 'Wrigley', coordinates: [-87.6553, 41.9484] }, { name: 'Sin posición' }),
    )
    await searchByName()

    for (const name of ['Wrigley', 'Sin posición']) {
      expect(row(name).getByText('Por confirmar')).toBeDefined()
      expect(row(name).getByText(`Calle ${name}`)).toBeDefined()
    }
    expect(row('Wrigley').getByText(/de donde lo situaba el fichero/)).toBeDefined()
    expect(screen.queryByText('Confirmada')).toBeNull()
    expect(screen.getByRole('button', { name: 'Guardar 0 spots' })).toHaveProperty('disabled', true)

    // Solo al elegirlo yo, y se puede deshacer.
    fireEvent.click(row('Wrigley').getByRole('button', { name: /Calle Wrigley/ }))
    expect(row('Wrigley').getByText('Confirmada')).toBeDefined()
    expect(row('Sin posición').getByText('Por confirmar')).toBeDefined()
    fireEvent.click(row('Wrigley').getByRole('button', { name: 'No es este' }))
    expect(row('Wrigley').getByText('Por confirmar')).toBeDefined()
  })

  it('acota con la dirección, y solo si no da nada prueba el nombre pelado', async () => {
    mocks.search.mockImplementation((query) =>
      Promise.resolve(query === 'VCR, Jalan Galloway' ? [found('vcr')] : []),
    )
    choose(
      starredFile(
        { name: 'VCR', address: 'Jalan Galloway' },
        { name: 'Cerrado', address: 'Calle vieja' },
      ),
    )
    expect((await screen.findByRole('region', { name: 'Coste estimado' })).textContent).toContain(
      'hasta 2 más',
    )
    await searchByName()

    expect(mocks.search.mock.calls.map(([query]) => query)).toEqual([
      'VCR, Jalan Galloway',
      'Cerrado, Calle vieja',
      'Cerrado',
    ])
    expect(row('VCR').getByText('Según el fichero: Jalan Galloway')).toBeDefined()
  })
})
