/**
 * El formato que exporta Takeout. Las filas de "Saved" salen de los ejemplos de
 * la referencia de Google y de una exportacion publicada; el GeoJSON sigue los
 * campos de esa misma referencia.
 */
import { describe, expect, it, vi } from 'vitest'

import { fetchPlaceCandidate } from '../places/client'
import { coordinatesFromUrl, isMapsUrl, placeIdFromUrl } from './placeUrl'
import { estimateRequests, planImport } from './plan'
import type { TakeoutData } from './takeout'
import { TakeoutError, readTakeout } from './takeout'

// El Blob de jsdom no sabe leerse; el de Node se comporta como el del navegador.
const { File: NodeFile } = await vi.importActual<{ File: typeof File }>('node:buffer')

const WRIGLEY =
  'https://www.google.com/maps/place/Wrigley+Field/data=!4m2!3m1!1s0x880fd3b2e59adf21:0x1cea3ee176ddd646'
const GOCHI =
  'https://www.google.com/maps/place/Gochi+Cupertino/data=!4m2!3m1!1s0x808fb5c78e1841e7:0xf8efac3fb5ce0b40'
const KUNJIP =
  'https://www.google.com/maps/place/Kunjip+Tofu/data=!4m2!3m1!1s0x808fb10003a9a597:0xe41f61b5ba1b2f19'

/** Confirmados con Places: cada uno devuelve el sitio del enlace. */
const WRIGLEY_ID = 'ChIJId-a5bLTD4gRRtbdduE-6hw'
const GOCHI_ID = 'ChIJ50EYjse1j4ARQAvOtT-s7_g'
const KUNJIP_ID = 'ChIJl6WpAwCxj4ARGS8burVhH-Q'

const FOOD = `Title,Note,URL,Tags,Comment
Gochi Cupertino,,${GOCHI},,
Kunjip Tofu,Fine and good for date,${KUNJIP},🌹 Date night;Cena,Pedir mesa
`

function starred(url: string, extra: object = {}) {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [101.7, 3.1] },
    properties: {
      date: '2024-05-01T10:00:00Z',
      google_maps_url: url,
      location: { address: '2 Jalan Galloway\n50150 KL', country_code: 'MY', name: 'VCR' },
      ...extra,
    },
  }
}

function collection(...features: object[]) {
  return JSON.stringify({ type: 'FeatureCollection', features })
}

function file(name: string, ...parts: BlobPart[]): File {
  return new NodeFile(parts, name)
}

/** Campos en little-endian: pares [valor, bytes]. */
function fields(...values: [number, 2 | 4][]): number[] {
  return values.flatMap(([value, size]) =>
    Array.from({ length: size }, (_, index) => (value >>> (8 * index)) & 0xff),
  )
}

/** Un ZIP de verdad, con las entradas comprimidas. */
async function zip(entries: Record<string, string>): Promise<Uint8Array<ArrayBuffer>> {
  const encoder = new TextEncoder()
  const locals: number[] = []
  const directory: number[] = []
  const count = Object.keys(entries).length

  for (const [path, content] of Object.entries(entries)) {
    const name = encoder.encode(path)
    const plain = encoder.encode(content)
    const stream = new Response(plain).body?.pipeThrough(new CompressionStream('deflate-raw'))
    const data = new Uint8Array(await new Response(stream).arrayBuffer())
    const offset = locals.length
    // Version, UTF-8, deflate, fecha, CRC, tamanos, nombre y extras.
    const common = fields(
      [20, 2],
      [0x0800, 2],
      [8, 2],
      [0, 4],
      [0, 4],
      [data.length, 4],
      [plain.length, 4],
      [name.length, 2],
      [0, 2],
    )
    locals.push(...fields([0x04034b50, 4]), ...common, ...name, ...data)
    directory.push(
      ...fields([0x02014b50, 4], [20, 2]),
      ...common,
      ...fields([0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]),
      ...name,
    )
  }

  const end = fields(
    [0x06054b50, 4],
    [0, 4],
    [count, 2],
    [count, 2],
    [directory.length, 4],
    [locals.length, 4],
    [0, 2],
  )
  return new Uint8Array([...locals, ...directory, ...end])
}

async function entriesOf(text: string, name = 'Lista.csv') {
  return (await readTakeout([file(name, text)])).lists.flatMap((list) => list.entries)
}

describe('identificador del sitio a partir del enlace', () => {
  it.each([
    [WRIGLEY, WRIGLEY_ID],
    [GOCHI, GOCHI_ID],
    [KUNJIP, KUNJIP_ID],
    ['https://maps.google.com/?q=X&ftid=0x808fb5c78e1841e7%3A0xf8efac3fb5ce0b40', GOCHI_ID],
    [`https://www.google.com/maps/search/?api=1&query=X&query_place_id=${GOCHI_ID}`, GOCHI_ID],
  ])('%s', (url, expected) => {
    expect(placeIdFromUrl(url)).toBe(expected)
  })

  it.each([
    'http://maps.google.com/?cid=2083617539834287686',
    'https://www.google.com/maps/search/3.139,101.6869',
    'https://maps.app.goo.gl/AbCd1234',
    'https://www.google.com/maps/place/100%/',
  ])('no se inventa ninguno para %s', (url) => {
    expect(isMapsUrl(url)).toBe(true)
    expect(placeIdFromUrl(url)).toBeNull()
  })

  it.each([
    'https://www.google.com/search?q=The+Emerald+City',
    'https://www.google.com/shopping/product/4480287238148825680',
    'https://traveltriangle.com/blog/places-to-visit-in-antarctica/',
    'https://google.com.example.org/maps/place/X',
    'no es un enlace',
  ])('%s no es de Maps', (url) => {
    expect(isMapsUrl(url)).toBe(false)
  })
})

describe('posición escrita en el enlace', () => {
  it.each([
    ['https://www.google.com/maps/search/3.139,101.6869', { lat: 3.139, lng: 101.6869 }],
    ['https://maps.google.com/?q=-33.8568%2C+151.2153', { lat: -33.8568, lng: 151.2153 }],
    [
      'https://www.google.com/maps/place/X/data=!3d41.9484!4d-87.6553',
      { lat: 41.9484, lng: -87.6553 },
    ],
    // El centro de la vista no es la posicion del sitio.
    ['https://www.google.com/maps/place/X/@3.1,101.6,5z', null],
    ['https://www.google.com/maps/search/0.0,0.0', null],
    ['https://www.google.com/maps/search/95.5,101.6', null],
    [WRIGLEY, null],
  ])('%s', (url, expected) => {
    expect(coordinatesFromUrl(url)).toEqual(expected)
  })
})

describe('listas propias: CSV de "Saved"', () => {
  it('lee título, notas, etiquetas e identificador', async () => {
    const { lists } = await readTakeout([file('Comer en KL.csv', FOOD)])

    expect(lists).toHaveLength(1)
    expect(lists[0]?.name).toBe('Comer en KL')
    expect(lists[0]?.entries).toEqual([
      {
        title: 'Gochi Cupertino',
        hint: '',
        near: null,
        url: GOCHI,
        notes: '',
        tags: [],
        placeId: GOCHI_ID,
        problem: null,
      },
      {
        title: 'Kunjip Tofu',
        hint: '',
        near: null,
        url: KUNJIP,
        notes: 'Fine and good for date\nPedir mesa',
        tags: ['🌹 Date night', 'Cena'],
        placeId: KUNJIP_ID,
        problem: null,
      },
    ])
  })

  it('salta la descripción de la lista, aunque tenga comas y saltos de línea', async () => {
    const entries = await entriesOf(
      `"Lo mejor, según yo\nde 2027"\n\nTitle,Note,URL,Tags,Comment\nA,,${GOCHI},,\n`,
    )
    expect(entries.map((entry) => entry.title)).toEqual(['A'])
  })

  it('acepta el formato anterior, sin etiquetas, y otro idioma con BOM y CRLF', async () => {
    const entries = await entriesOf(
      `\uFEFFTítulo,Nota,URL,Comentario\r\n,,,\r\n"Café ""Uno"", KL",,${GOCHI},Muy bueno\r\n`,
    )
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ title: 'Café "Uno", KL', notes: 'Muy bueno', tags: [] })
  })

  it('aprovecha las columnas de dirección o país, sin descolocar las demás', async () => {
    const entries = await entriesOf(
      `Título,Dirección,Nota,URL,País,Etiquetas,Comentario\nVCR,2 Jalan Galloway,Rico,${GOCHI},Malasia,café,Volver\nOtro,,,${WRIGLEY},Japón,,\n`,
    )
    expect(entries).toEqual([
      expect.objectContaining({
        title: 'VCR',
        hint: '2 Jalan Galloway, Malasia',
        notes: 'Rico\nVolver',
        tags: ['café'],
        placeId: GOCHI_ID,
      }),
      expect.objectContaining({ title: 'Otro', hint: 'Japón', placeId: WRIGLEY_ID }),
    ])
  })

  it('aparta lo que no se puede importar y dice por qué', async () => {
    const entries = await entriesOf(
      [
        'Title,Note,URL,Tags,Comment',
        `Bien,,${GOCHI},,`,
        'Chincheta,,"https://www.google.com/maps/search/3.139,101.6869",,',
        'Antártida,,https://traveltriangle.com/blog/x/,,',
        'Sin enlace,,,,',
        'Cortada',
      ].join('\n'),
    )
    expect(entries.map((entry) => entry.problem)).toEqual([
      null,
      'noId',
      'notMaps',
      'noLink',
      'incomplete',
    ])
  })
})

describe('sitios con estrella: GeoJSON de "Maps (your places)"', () => {
  it('lee nombre y dirección, y aparta los enlaces que solo llevan cid', async () => {
    const entries = await entriesOf(
      collection(starred('http://maps.google.com/?cid=123'), starred(GOCHI)),
      'Saved Places.json',
    )
    expect(entries).toEqual([
      expect.objectContaining({
        title: 'VCR',
        hint: '2 Jalan Galloway, 50150 KL',
        near: { lat: 3.1, lng: 101.7 },
        placeId: null,
        problem: 'noId',
      }),
      expect.objectContaining({ placeId: GOCHI_ID, problem: null }),
    ])
  })
})

describe('GeoJSON sin dirección', () => {
  const cid = 'http://maps.google.com/?cid=123'
  const location = { country_code: 'MY', name: 'VCR' }

  it('sin posición usa el país; con ella, el país sobra', async () => {
    const unknown = { ...starred(cid, { location }), geometry: { coordinates: [0, 0] } }
    const entries = await entriesOf(collection(unknown, starred(cid, { location })), 'S.json')
    expect(entries.map(({ hint, near }) => ({ hint, near }))).toEqual([
      { hint: 'Malasia', near: null },
      { hint: '', near: { lat: 3.1, lng: 101.7 } },
    ])
  })
})

describe('ZIP de Takeout', () => {
  it('saca todas las listas y pasa por alto los demás productos', async () => {
    const progress = vi.fn()
    const { lists, ignored } = await readTakeout(
      [
        file(
          'takeout-20271224.zip',
          await zip({
            'Takeout/archive_browser.html': '<html></html>',
            'Takeout/Saved/Comer en KL.csv': FOOD,
            'Takeout/Saved/Quiero ir.csv': `Title,Note,URL,Tags,Comment\nWrigley,,${WRIGLEY},,\n`,
            'Takeout/Maps (your places)/Saved Places.json': collection(starred(GOCHI)),
            'Takeout/Maps (your places)/Reviews.json': collection(
              starred(GOCHI, { five_star_rating_published: 5 }),
            ),
            'Takeout/YouTube/historial.json': '[]',
          }),
        ),
      ],
      progress,
    )
    expect(lists.map((list) => [list.name, list.entries.length])).toEqual([
      ['Comer en KL', 2],
      ['Quiero ir', 1],
      ['Saved Places', 1],
    ])
    expect(ignored).toEqual([])
    expect(progress).toHaveBeenLastCalledWith(4, 5)
  })

  it('un ZIP cortado se rechaza', async () => {
    const bytes = await zip({ 'Takeout/Saved/A.csv': FOOD })
    await expect(readTakeout([file('t.zip', bytes.slice(0, -30))])).rejects.toThrow(/dañado/)

    const broken = bytes.slice()
    broken.fill(0xff, 60, 120)
    await expect(readTakeout([file('t.zip', broken)])).rejects.toThrow(TakeoutError)
  })
})

describe('ficheros que se rechazan', () => {
  it.each<[string, string, string | Uint8Array<ArrayBuffer>, RegExp]>([
    [
      'un CSV cortado',
      'A.csv',
      `Title,Note,URL,Tags,Comment\n"Gochi,,${GOCHI}`,
      /«A\.csv» está dañado/,
    ],
    ['un JSON cortado', 'A.json', collection(starred(GOCHI)).slice(0, -20), /está dañado/],
    ['un binario renombrado', 'A.csv', new Uint8Array([0xff, 0xfe, 0x00, 0xd8]), /está dañado/],
    ['el CSV de otro producto', 'gastos.csv', 'Fecha,Importe\n2027-01-01,3\n', /no hay listas/],
    [
      'las reseñas de Maps',
      'Reviews.json',
      collection(starred(GOCHI, { five_star_rating_published: 5 })),
      /no hay listas/,
    ],
    ['una copia de SiniMaps', 'sinimaps.json', '{"app":"sinimaps","version":1}', /no hay listas/],
    ['una foto', 'foto.jpg', 'x', /no hay listas/],
    [
      'una lista sin sitios',
      'Webs.csv',
      'Title,Note,URL,Tags,Comment\nA,,https://example.com/,,\n',
      /ningún sitio/,
    ],
    ['una lista vacía', 'Nada.csv', 'Title,Note,URL,Tags,Comment\n', /vacías/],
  ])('%s', async (_label, name, content, message) => {
    const reading = readTakeout([file(name, content)])
    await expect(reading).rejects.toThrow(TakeoutError)
    await expect(reading).rejects.toThrow(message)
  })

  it('si solo falla uno de los elegidos, avisa y usa los demás', async () => {
    const data = await readTakeout([file('Comer.csv', FOOD), file('gastos.csv', 'a,b\n1,2\n')])
    expect(data.lists).toHaveLength(1)
    expect(data.ignored).toEqual(['gastos.csv'])
  })
})

describe('qué se haría con las listas', () => {
  async function read(): Promise<TakeoutData> {
    return readTakeout([
      file('Comer.csv', FOOD),
      file(
        'Favoritos.csv',
        `Title,Note,URL,Tags,Comment\nGochi,Otra nota,${GOCHI},,\nWrigley,,${WRIGLEY},,\nWeb,,https://example.com/,,\nPin,,https://www.google.com/maps/search/x,,\n`,
      ),
    ])
  }

  it('cuenta, marca los que ya tengo y une los repetidos con las dos etiquetas', async () => {
    const plan = planImport((await read()).lists, new Set([WRIGLEY_ID]), new Set())

    expect(plan).toMatchObject({ total: 6, saved: 1, repeated: 1 })
    expect(plan.rows.map(({ placeId, tags, notes }) => ({ placeId, tags, notes }))).toEqual([
      { placeId: GOCHI_ID, tags: ['Comer', 'Favoritos'], notes: 'Otra nota' },
      {
        placeId: KUNJIP_ID,
        tags: ['Comer', '🌹 Date night', 'Cena'],
        notes: 'Fine and good for date\nPedir mesa',
      },
    ])
    expect(plan.rejected.map(({ title }) => title)).toEqual(['Web', 'Pin'])
    expect(plan.named).toMatchObject([{ query: 'Pin', tags: ['Favoritos'], fallback: 'noId' }])
    expect(estimateRequests(plan)).toEqual({ byId: 2, byName: 1, retries: 0 })
  })

  it('lo que Google ya no reconoce pasa a los no importables', async () => {
    const plan = planImport((await read()).lists, new Set(), new Set([KUNJIP_ID]))
    expect(plan.rows.map((row) => row.placeId)).toEqual([GOCHI_ID, WRIGLEY_ID])
    expect(plan.rejected[0]).toMatchObject({
      title: 'Kunjip Tofu',
      problem: 'gone',
    })
    expect(plan.named[0]).toMatchObject({
      query: 'Kunjip Tofu',
      tags: ['Comer', '🌹 Date night', 'Cena'],
      notes: 'Fine and good for date\nPedir mesa',
      fallback: 'unrecognised',
    })
  })

  it('no junta dos locales con el mismo nombre y distinto enlace', async () => {
    const pin = (point: string) => `Starbucks,,"https://www.google.com/maps/search/${point}",,\n`
    const { lists } = await readTakeout([
      file('A.csv', `Title,Note,URL,Tags,Comment\n${pin('3.1,101.6')}${pin('35.6,139.7')}`),
      file('B.csv', `Title,Note,URL,Tags,Comment\n${pin('3.1,101.6')}`),
    ])
    const { named } = planImport(lists, new Set(), new Set())
    expect(named.map(({ near, tags }) => [near?.lat, tags])).toEqual([
      [3.1, ['A', 'B']],
      [35.6, ['A']],
    ])
  })
})

describe('petición a Google', () => {
  // Respuestas literales de Places, a un identificador retirado y a uno invalido.
  it.each([
    [
      'PLACES_GET_PLACE: NOT_FOUND: Error fetching fields: The provided Place ID is no longer valid.',
      'notFound',
    ],
    [
      'PLACES_GET_PLACE: INVALID_ARGUMENT: Error fetching fields: The provided Place ID: x is not valid.',
      'invalidId',
    ],
  ])('%s', async (message, kind) => {
    const places = {
      Place: class {
        fetchFields() {
          return Promise.reject(new Error(message))
        }
      },
    } as unknown as google.maps.PlacesLibrary

    await expect(fetchPlaceCandidate(places, 'x')).rejects.toMatchObject({ kind })
  })
})
