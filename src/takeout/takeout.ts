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
import { CsvError, parseCsv } from './csv'
import { isMapsUrl, placeIdFromUrl } from './placeUrl'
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
  /** Solo la trae el GeoJSON. Sirve para buscar por nombre; no se guarda. */
  address: string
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

function joinText(parts: readonly string[]): string {
  return [...new Set(parts.map((part) => part.trim()))].filter((part) => part !== '').join('\n')
}

function toEntry(fields: Omit<TakeoutEntry, 'placeId' | 'problem'>, url: string): TakeoutEntry {
  if (url === '') {
    return { ...fields, placeId: null, problem: 'noLink' }
  }
  if (!isMapsUrl(url)) {
    return { ...fields, placeId: null, problem: 'notMaps' }
  }
  const placeId = placeIdFromUrl(url)
  return { ...fields, placeId, problem: placeId === null ? 'noId' : null }
}

/**
 * Las columnas se leen por posicion y no por nombre: Takeout traduce los nombres
 * al idioma de la cuenta. "URL" se escribe igual y sirve para reconocerlas.
 */
function parseSavedCsv(text: string): TakeoutEntry[] | null {
  const rows = parseCsv(text)
  const headerAt = rows
    .slice(0, MAX_HEADER_ROW)
    .findIndex((row) => row.length <= 6 && row[URL_COLUMN]?.trim().toUpperCase() === 'URL')
  const header = rows[headerAt]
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
    const [title = '', note = '', url, ...rest] = row
    const comment = (hasTags ? rest[1] : rest[0]) ?? ''
    const fields = {
      title: title.trim(),
      address: '',
      notes: joinText([note, comment]),
      tags: hasTags
        ? (rest[0] ?? '')
            .split(';')
            .map((tag) => tag.trim())
            .filter((tag) => tag !== '')
        : [],
    }
    entries.push(
      url === undefined
        ? { ...fields, placeId: null, problem: 'incomplete' }
        : toEntry(fields, url.trim()),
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

    entries.push(
      toEntry(
        {
          title: asText(location['name'], location['Business Name'], properties['Title']),
          address: asText(location['address'], location['Address']).replaceAll(/\s*\n\s*/gu, ', '),
          notes: '',
          tags: [],
        },
        url.trim(),
      ),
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
