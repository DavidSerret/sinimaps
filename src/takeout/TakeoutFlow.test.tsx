/** El importador de Takeout de principio a fin, con Google sustituido. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '../db/client'
import { createSpot, listSpots } from '../db/repositories/spots'
import { CATEGORY_ID_CAFE, CATEGORY_ID_OTRO } from '../db/seed'
import type { PlaceCandidate } from '../places/client'
import { PlacesError } from '../places/client'
import type { NamedPlace } from '../spots/importList'
import { TakeoutFlow } from './TakeoutFlow'
import { placeIdFromFeatureId } from './placeUrl'

const { File: NodeFile } = await vi.importActual<{ File: typeof File }>('node:buffer')

const mocks = vi.hoisted(() => ({ fetch: vi.fn<(id: string) => Promise<PlaceCandidate>>() }))

vi.mock('../places/hooks', () => ({ usePlaceCandidateFetcher: () => mocks.fetch }))
vi.mock('../lib/wait', () => ({ wait: () => Promise.resolve() }))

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

const onResolveByName = vi.fn<(places: NamedPlace[]) => void>()

function choose(...files: File[]) {
  render(<TakeoutFlow open onOpenChange={vi.fn()} onResolveByName={onResolveByName} />)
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
  onResolveByName.mockReset()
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

  it('ofrece buscar por nombre los que no traen identificador, aparte', async () => {
    choose(list('KL', line(1), 'Pin,,https://www.google.com/maps/search/x,,'))

    fireEvent.click(await screen.findByRole('button', { name: /^Buscar 1 por su nombre/ }))

    expect(onResolveByName).toHaveBeenCalledWith([
      { text: 'Pin', tags: ['KL'], notes: '', fallback: 'noId' },
    ])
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
    'un identificador que falla con %s se avisa y se resuelve por el nombre, sin perder el resto',
    async (kind) => {
      const reply = mocks.fetch.getMockImplementation()
      mocks.fetch.mockImplementation((id) =>
        id === idOf(1) || reply === undefined
          ? Promise.reject(new PlacesError(kind, 'No está'))
          : reply(id),
      )
      choose(list('KL', line(1), line(2)))
      await lookUp()

      const notice = screen.getByRole('alert')
      expect(notice.textContent).toContain('no ha reconocido el identificador de 1 sitio')
      fireEvent.click(within(notice).getByRole('button', { name: 'Buscar 1 por su nombre' }))

      expect(onResolveByName).toHaveBeenCalledWith([
        { text: 'Sitio 1', tags: ['KL'], notes: 'Nota 1', fallback: 'unrecognised' },
      ])
      expect(screen.queryByRole('listitem', { name: 'Sitio 1' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Guardar 1 spot' })).toBeDefined()
    },
  )

  it('si Google no reconoce ninguno, se pueden resolver todos por el nombre', async () => {
    mocks.fetch.mockRejectedValue(new PlacesError('invalidId', 'No vale'))
    choose(list('KL', line(1), line(2)))
    await lookUp()

    fireEvent.click(screen.getByRole('button', { name: 'Buscar 2 por su nombre' }))

    expect(onResolveByName.mock.calls[0]?.[0].map((place) => place.text)).toEqual([
      'Sitio 1',
      'Sitio 2',
    ])
    // De vuelta en el resumen, ni se pierden ni se vuelven a consultar.
    await waitFor(async () => {
      expect(await summary()).toMatchObject({ 'No se pueden importar': 2, 'Spots nuevos': 0 })
    })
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
