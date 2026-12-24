/**
 * Lectura de lo que Google Takeout exporta de los sitios guardados.
 *
 * Son dos productos con dos formatos, los dos documentados por Google en la
 * referencia de esquemas de Data Portability:
 *
 * - "Saved": un CSV por lista (titulo, nota, URL, etiquetas, comentario). Si la
 *   lista tiene descripcion, va en la primera linea seguida de una en blanco.
 *   https://developers.google.com/data-portability/schema-reference/save
 * - "Maps (your places)": un GeoJSON con los sitios marcados con estrella.
 *   https://developers.google.com/data-portability/schema-reference/local_actions
 *
 * Ninguno trae `place_id`. Ver `placeUrl.ts`.
 */
import type { LatLng } from '../lib/geo'
import { normalizeText } from '../lib/text'
import { CsvError, parseCsv } from './csv'
import { coordinatesFromUrl, isMapsUrl, placeIdFromUrl, toPoint } from './placeUrl'
import { ZipError, isZip, readZip } from './zip'

/** Fichero que no se puede usar, con un mensaje para el usuario. */
export class TakeoutError extends Error {}

/** Por que una entrada no se puede importar. */
export type EntryProblem =
  /** Falta alguna columna. */
  | 'incomplete'
  | 'noLink'
  /** Una web, un producto o una imagen: "Saved" no guarda solo sitios. */
  | 'notMaps'
  /** Es de Maps, pero el enlace no identifica el sitio. */
  | 'noId'
  /** Google ha respondido que ya no existe. */
  | 'gone'

export interface TakeoutEntry {
  title: string
  /** Direccion o, a falta de ella, pais. Sirve para buscar por nombre; no se guarda. */
  hint: string
  /** La posicion que traiga el fichero. Tambien solo para buscar. */
  near: LatLng | null
  url: string
  /** Lo que escribio el usuario al guardar el sitio. */
  notes: string
  tags: string[]
  placeId: string | null
  problem: EntryProblem | null
}

export interface TakeoutList {
  id: string
  name: string
  entries: TakeoutEntry[]
}

export interface TakeoutData {
  lists: TakeoutList[]
  /** Ficheros elegidos a mano que no son una lista de sitios. */
  ignored: string[]
}

/** Muy por encima de cualquier lista: lo que pase de aqui es otro producto. */
const MAX_FILE_SIZE = 20 * 1024 * 1024

/** La cabecera va la primera, o detras de la descripcion y su linea en blanco. */
const MAX_HEADER_ROW = 5

const URL_COLUMN = 2

/**
 * Columnas que dicen donde esta el sitio. Google no documenta ninguna en estos
 * CSV, pero si aparecen sirven para acotar la busqueda.
 */
const PLACE_COLUMNS = new Set(['address', 'direccion', 'city', 'ciudad', 'country', 'pais'])

function placeColumns(header: readonly string[]): ReadonlySet<number> {
  return new Set(
    header.flatMap((name, index) => (PLACE_COLUMNS.has(normalizeText(name.trim())) ? index : [])),
  )
}

function oneLine(text: string): string {
  return text
    .trim()
    .replaceAll(/\s*\n\s*/gu, ', ')
    .replaceAll(/\s+/gu, ' ')
}

function joinText(parts: readonly string[]): string {
  return [...new Set(parts.map((part) => part.trim()))].filter((part) => part !== '').join('\n')
}

type EntryFields = Omit<TakeoutEntry, 'placeId' | 'problem'>

function toEntry(entry: EntryFields): TakeoutEntry {
  const fields = { ...entry, near: entry.near ?? coordinatesFromUrl(entry.url) }
  if (fields.url === '') {
    return { ...fields, placeId: null, problem: 'noLink' }
  }
  if (!isMapsUrl(fields.url)) {
    return { ...fields, placeId: null, problem: 'notMaps' }
  }
  const placeId = placeIdFromUrl(fields.url)
  return { ...fields, placeId, problem: placeId === null ? 'noId' : null }
}

/**
 * Las columnas se leen por posicion y no por nombre: Takeout traduce los nombres
 * al idioma de la cuenta. "URL" se escribe igual y sirve para reconocerlas.
 */
function parseSavedCsv(text: string): TakeoutEntry[] | null {
  const rows = parseCsv(text)
  let header: string[] | undefined
  let headerAt = 0
  let extra: ReadonlySet<number> = new Set()
  for (const [index, row] of rows.slice(0, MAX_HEADER_ROW).entries()) {
    const places = placeColumns(row)
    const rest = row.filter((_, column) => !places.has(column))
    if (rest.length <= 6 && rest[URL_COLUMN]?.trim().toUpperCase() === 'URL') {
      header = rest
      headerAt = index
      extra = places
      break
    }
  }
  if (header === undefined) {
    return null
  }

  // Las exportaciones antiguas no tienen etiquetas: titulo, nota, URL, comentario.
  const hasTags = header.length > URL_COLUMN + 2
  const entries: TakeoutEntry[] = []

  for (const row of rows.slice(headerAt + 1)) {
    if (row.every((cell) => cell.trim() === '')) {
      continue
    }
    const [title = '', note = '', url, ...rest] = row.filter((_, column) => !extra.has(column))
    const comment = (hasTags ? rest[1] : rest[0]) ?? ''
    const fields = {
      title: oneLine(title),
      hint: row
        .filter((cell, column) => extra.has(column) && cell.trim() !== '')
        .map((cell) => oneLine(cell))
        .join(', '),
      near: null,
      url: url?.trim() ?? '',
      notes: joinText([note, comment]),
      tags: hasTags
        ? (rest[0] ?? '')
            .split(';')
            .map((tag) => tag.trim())
            .filter((tag) => tag !== '')
        : [],
    }
    entries.push(
      url === undefined ? { ...fields, placeId: null, problem: 'incomplete' } : toEntry(fields),
    )
  }
  return entries
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
}

function asText(...values: unknown[]): string {
  return values.find((value) => typeof value === 'string')?.trim() ?? ''
}

/** El nombre de un pais a partir de su codigo; vacio si no es valido. */
function countryName(code: string): string {
  try {
    return new Intl.DisplayNames('es', { type: 'region', fallback: 'none' }).of(code) ?? ''
  } catch {
    return ''
  }
}

function parseStarredJson(text: string): TakeoutEntry[] | null {
  const root = asRecord(JSON.parse(text))
  if (root['type'] !== 'FeatureCollection' || !Array.isArray(root['features'])) {
    return null
  }

  const entries: TakeoutEntry[] = []
  for (const feature of root['features']) {
    const properties = asRecord(asRecord(feature)['properties'])
    // El segundo nombre de cada campo es el de las exportaciones antiguas.
    const location = asRecord(properties['location'] ?? properties['Location'])
    const url = properties['google_maps_url'] ?? properties['Google Maps URL']

    // Las resenas comparten formato, pero son otro producto.
    const isReview = Object.keys(properties).some((key) => /rating|review/iu.test(key))
    if (typeof url !== 'string' || isReview) {
      return null
    }

    // GeoJSON escribe la longitud primero.
    const coordinates = asRecord(asRecord(feature)['geometry'])['coordinates']
    const [lng, lat] = Array.isArray(coordinates) ? (coordinates as unknown[]) : []
    const near = toPoint(lat, lng)
    const address = oneLine(asText(location['address'], location['Address']))

    entries.push(
      toEntry({
        title: oneLine(asText(location['name'], location['Business Name'], properties['Title'])),
        // Google ignora las coordenadas si el texto ya nombra un lugar. Con ellas,
        // el pais solo estorba.
        hint:
          address !== '' || near !== null
            ? address
            : countryName(asText(location['country_code'], location['Country Code'])),
        near,
        url: url.trim(),
        notes: '',
        tags: [],
      }),
    )
  }
  return entries
}

type Parsed = Omit<TakeoutList, 'id'>

/** `null` si es un fichero sano pero de otra cosa. */
function parseFile(path: string, bytes: Uint8Array<ArrayBuffer>): Parsed | null {
  const file = path.split('/').at(-1) ?? path
  const extension = /\.(csv|json|geojson)$/iu.exec(file)?.[1]?.toLowerCase()
  if (extension === undefined) {
    return null
  }

  let entries: TakeoutEntry[] | null
  try {
    // `fatal`: un binario renombrado no debe colarse como texto ilegible.
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    entries = extension === 'csv' ? parseSavedCsv(text) : parseStarredJson(text)
  } catch (error) {
    if (error instanceof CsvError || error instanceof SyntaxError || error instanceof TypeError) {
      throw new TakeoutError(`«${file}» está dañado o incompleto. Vuelve a descargarlo de Takeout.`)
    }
    throw error
  }

  return entries && { name: file.slice(0, -(extension.length + 1)), entries }
}

/**
 * Lee los ficheros elegidos: el ZIP de Takeout o los CSV y JSON ya extraidos.
 *
 * No toca la base. O devuelve al menos una lista con sitios de Maps, o lanza
 * `TakeoutError` con el motivo.
 */
export async function readTakeout(
  files: readonly File[],
  onProgress: (done: number, total: number) => void = () => undefined,
): Promise<TakeoutData> {
  const sources: {
    path: string
    read: () => Promise<Uint8Array<ArrayBuffer>>
    fromZip: boolean
  }[] = []
  const ignored: string[] = []

  for (const file of files) {
    if (await isZip(file)) {
      for (const entry of await openZip(file)) {
        if (entry.size <= MAX_FILE_SIZE && /\.(csv|json|geojson)$/iu.test(entry.path)) {
          sources.push({ ...entry, fromZip: true })
        }
      }
    } else if (file.size > MAX_FILE_SIZE) {
      ignored.push(file.name)
    } else {
      sources.push({
        path: file.name,
        read: async () => new Uint8Array(await file.arrayBuffer()),
        fromZip: false,
      })
    }
  }

  const lists: TakeoutList[] = []
  for (const [index, source] of sources.entries()) {
    onProgress(index, sources.length)
    const parsed = parseFile(source.path, await readSource(source))
    if (parsed !== null) {
      lists.push({ ...parsed, id: String(index) })
    } else if (!source.fromZip) {
      // En un ZIP lo normal es que haya otros productos: no merece aviso.
      ignored.push(source.path)
    }
  }

  if (lists.length === 0) {
    throw new TakeoutError(
      'Aquí no hay listas de Google Maps. En Takeout, marca «Saved» para tus listas o «Maps (your places)» para los sitios con estrella.',
    )
  }
  if (lists.every(({ entries }) => entries.length === 0)) {
    throw new TakeoutError('Las listas de este fichero están vacías.')
  }
  if (lists.every(({ entries }) => entries.every((entry) => entry.problem === 'notMaps'))) {
    throw new TakeoutError('Las listas de este fichero no tienen ningún sitio de Google Maps.')
  }
  return { lists, ignored }
}

async function openZip(file: File) {
  try {
    return await readZip(file)
  } catch (error) {
    if (error instanceof ZipError) {
      throw new TakeoutError(
        error.message === 'ZIP64'
          ? 'Este ZIP es demasiado grande. Exporta solo «Saved» y «Maps (your places)», o descomprímelo y elige los ficheros.'
          : `«${file.name}» está dañado o incompleto. Vuelve a descargarlo de Takeout.`,
      )
    }
    throw error
  }
}

async function readSource(source: {
  path: string
  read: () => Promise<Uint8Array<ArrayBuffer>>
}): Promise<Uint8Array<ArrayBuffer>> {
  try {
    return await source.read()
  } catch {
    throw new TakeoutError(`No se ha podido leer «${source.path}».`)
  }
}
