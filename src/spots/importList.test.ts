import { describe, expect, it, vi } from 'vitest'

import { CATEGORY_ID_BAR, CATEGORY_ID_CAFE, CATEGORY_ID_OTRO } from '../db/seed'
import { distanceKm } from '../lib/geo'
import type { PlaceCandidate } from '../places/client'
import { PlacesError, searchPlacesByText } from '../places/client'
import type { ImportRow } from './importList'
import { MAX_LINES, createRow, parseList, rowCategory, rowStatuses, searchRows } from './importList'

function candidate(placeId: string, overrides: Partial<PlaceCandidate> = {}): PlaceCandidate {
  return {
    placeId,
    lat: 3.1,
    lng: 101.6,
    googleName: `Google ${placeId}`,
    primaryType: null,
    address: 'Kuala Lumpur',
    ...overrides,
  }
}

function found(placeId: string, overrides: Partial<ImportRow> = {}): ImportRow {
  return {
    ...createRow(placeId),
    search: 'done',
    candidates: [candidate(placeId)],
    selectedId: placeId,
    ...overrides,
  }
}

function statusList(rows: ImportRow[], saved: string[] = []) {
  return [...rowStatuses(rows, new Set(saved)).values()]
}

describe('parseo de la lista pegada', () => {
  it('una línea por sitio, sin vacías ni espacios, con cualquier salto de línea', () => {
    expect(parseList('  Batu Caves \r\n\r\nCentral Market\n   \nKLCC\rMerdeka').queries).toEqual([
      'Batu Caves',
      'Central Market',
      'KLCC',
      'Merdeka',
    ])
  })

  it('quita viñetas y numeración sin tocar nombres que empiezan por número', () => {
    expect(
      parseList('- Uno\n• Dos\n* Tres\n1. Cuatro\n12) Cinco\n7-Eleven\n99 Speedmart\n1.').queries,
    ).toEqual(['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco', '7-Eleven', '99 Speedmart', '1.'])
  })

  it('omite repetidas aunque cambien mayúsculas o acentos', () => {
    expect(parseList('Café Lima\ncafe lima\nOtro')).toEqual({
      queries: ['Café Lima', 'Otro'],
      overflow: [],
      repeated: 1,
    })
  })

  it('separa lo que pasa del máximo sin perderlo', () => {
    const lines = Array.from({ length: MAX_LINES + 3 }, (_, index) => `Sitio ${String(index)}`)
    const { queries, overflow } = parseList(lines.join('\n'))

    expect(queries).toHaveLength(25)
    expect(overflow).toEqual(['Sitio 25', 'Sitio 26', 'Sitio 27'])
  })

  it('un texto vacío no da nada', () => {
    expect(parseList(' \n\n')).toEqual({ queries: [], overflow: [], repeated: 0 })
  })
})

describe('estado de las filas', () => {
  it('marca los sitios que ya tengo', () => {
    expect(statusList([found('a'), found('b')], ['b'])).toEqual(['confirmed', 'saved'])
  })

  it('marca el segundo si dos líneas resuelven al mismo sitio, y lo libera al descartar el primero', () => {
    const first = found('a')
    const second = found('a')

    expect(statusList([first, second])).toEqual(['confirmed', 'repeated'])
    expect(statusList([{ ...first, discarded: true }, second])).toEqual(['discarded', 'confirmed'])
  })

  it('distingue ambigua, sin coincidencias y sin nombre', () => {
    expect(
      statusList([
        found('a', { candidates: [candidate('a'), candidate('b')], selectedId: null }),
        found('c', { candidates: [], selectedId: null }),
        found('d', { name: '  ' }),
      ]),
    ).toEqual(['pending', 'notFound', 'unnamed'])
  })
})

describe('categoría de una fila', () => {
  const cafe = found('a', { candidates: [candidate('a', { primaryType: 'coffee_shop' })] })

  it('la de la fila gana a la común, y la común al tipo de Google', () => {
    expect(rowCategory(cafe, null)).toBe(CATEGORY_ID_CAFE)
    expect(rowCategory(found('b'), null)).toBe(CATEGORY_ID_OTRO)
    expect(rowCategory(cafe, CATEGORY_ID_BAR)).toBe(CATEGORY_ID_BAR)
    expect(rowCategory({ ...cafe, categoryId: CATEGORY_ID_OTRO }, CATEGORY_ID_BAR)).toBe(
      CATEGORY_ID_OTRO,
    )
  })
})

describe('búsqueda de las filas', () => {
  const rows = ['a', 'b', 'c'].map(createRow)

  it('va de una en una, con pausa entre peticiones', async () => {
    let active = 0
    let maxActive = 0
    const starts: number[] = []

    await searchRows(
      rows,
      async ({ query }) => {
        starts.push(performance.now())
        active += 1
        maxActive = Math.max(maxActive, active)
        await new Promise((resolve) => setTimeout(resolve, 5))
        active -= 1
        return [candidate(query)]
      },
      { signal: new AbortController().signal, onResult: vi.fn(), pauseMs: 40 },
    )

    expect(maxActive).toBe(1)
    expect((starts[2] ?? 0) - (starts[0] ?? 0)).toBeGreaterThanOrEqual(75)
  })

  it('si se agota la cuota, para y no pide más', async () => {
    const quota = new PlacesError('quota', 'Sin cuota')
    const search = vi
      .fn<(row: ImportRow) => Promise<PlaceCandidate[]>>()
      .mockResolvedValueOnce([candidate('a')])
      .mockRejectedValue(quota)
    const onResult = vi.fn()

    const stoppedBy = await searchRows(rows, search, {
      signal: new AbortController().signal,
      onResult,
      pauseMs: 0,
    })

    expect(stoppedBy).toBe(quota)
    expect(search).toHaveBeenCalledTimes(2)
    expect(onResult).toHaveBeenCalledTimes(1)
  })

  it('el fallo de una fila suelta no detiene a las demás', async () => {
    const onResult = vi.fn()

    const stoppedBy = await searchRows(
      rows,
      ({ query }) =>
        query === 'b'
          ? Promise.reject(new PlacesError('unknown', 'Raro'))
          : Promise.resolve([candidate(query)]),
      { signal: new AbortController().signal, onResult, pauseMs: 0 },
    )

    expect(stoppedBy).toBeNull()
    expect(onResult.mock.calls.map(([, result]) => (result as ImportRow).search)).toEqual([
      'done',
      'failed',
      'done',
    ])
  })
})

describe('petición a Google', () => {
  it('se sesga hacia la zona y pide solo los campos de la revisión', async () => {
    const searchByText = vi.fn((_request: unknown) =>
      Promise.resolve({
        places: [
          {
            id: 'a',
            displayName: 'Kopitiam',
            formattedAddress: 'KL',
            primaryType: 'cafe',
            location: { lat: () => 3, lng: () => 101 },
          },
          { id: 'sin-posicion', location: null },
        ],
      }),
    )
    const places = { Place: { searchByText } } as unknown as google.maps.PlacesLibrary
    const bias = { north: 4, south: 3, east: 102, west: 101 }

    expect(await searchPlacesByText(places, 'Kopitiam', bias)).toEqual([
      {
        placeId: 'a',
        lat: 3,
        lng: 101,
        googleName: 'Kopitiam',
        primaryType: 'cafe',
        address: 'KL',
      },
    ])
    expect(searchByText).toHaveBeenCalledWith({
      textQuery: 'Kopitiam',
      fields: ['id', 'displayName', 'formattedAddress', 'location', 'primaryType'],
      locationBias: bias,
      maxResultCount: 5,
    })
  })
})

describe('distancia', () => {
  it('de Kuala Lumpur a Singapur hay unos 316 km', () => {
    const km = distanceKm({ lat: 3.139, lng: 101.6869 }, { lat: 1.3521, lng: 103.8198 })
    expect(km).toBeGreaterThan(300)
    expect(km).toBeLessThan(325)
  })
})
