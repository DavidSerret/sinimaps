/** Exportar toda la base a JSON e importarla de vuelta. */
import type { MergeResult } from '../db/repositories/backup'
import { mergeSnapshot, readSnapshot } from '../db/repositories/backup'
import type { Backup } from './schema'
import { BACKUP_APP, BACKUP_VERSION, backupSchema, backupV1Schema } from './schema'

/** El fichero no sirve. El mensaje es para mostrarlo tal cual. */
export class BackupError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'BackupError'
  }
}

/** Por trozos: `fromCharCode` con todos los bytes de golpe desborda la pila. */
const CHUNK_SIZE = 0x8000

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let start = 0; start < bytes.length; start += CHUNK_SIZE) {
    binary += String.fromCharCode(...bytes.subarray(start, start + CHUNK_SIZE))
  }
  return btoa(binary)
}

function base64ToBlob(data: string, type: string): Blob {
  const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0))
  return new Blob([bytes], { type })
}

export async function exportBackup(): Promise<string> {
  const { photos, ...rest } = await readSnapshot()

  const backup: Backup = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    ...rest,
    photos: await Promise.all(
      photos.map(async ({ blob, ...photo }) => ({
        ...photo,
        mimeType: blob.type,
        data: await blobToBase64(blob),
      })),
    ),
  }

  return JSON.stringify(backup, null, 2)
}

function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (error) {
    throw new BackupError('El fichero no es un JSON válido.', { cause: error })
  }

  const header = raw as { app?: unknown; version?: unknown } | null
  if (typeof header !== 'object' || header === null || header.app !== BACKUP_APP) {
    throw new BackupError('El fichero no es una copia de SiniMaps.')
  }
  if (typeof header.version === 'number' && header.version > BACKUP_VERSION) {
    throw new BackupError(
      'La copia es de una versión más nueva de SiniMaps. Actualiza la app y vuelve a intentarlo.',
    )
  }

  const parsed = (header.version === 1 ? backupV1Schema : backupSchema).safeParse(raw)
  if (!parsed.success) {
    const path = parsed.error.issues[0]?.path.join('.') ?? ''
    throw new BackupError(
      `La copia está dañada o modificada${path === '' ? '' : ` (en ${path})`}. No se ha importado nada.`,
      { cause: parsed.error },
    )
  }
  return parsed.data
}

/** Valida el fichero entero antes de escribir: o entra todo o no entra nada. */
export async function importBackup(text: string): Promise<MergeResult> {
  const backup = parseBackup(text)
  const now = Date.now()

  return mergeSnapshot({
    categories: backup.categories,
    trips: backup.trips,
    tripStops: backup.tripStops,
    // Una fecha futura dejaria las coordenadas fuera del barrido de 30 dias.
    spots: backup.spots.map((spot) => ({
      ...spot,
      coordsFetchedAt: Math.min(spot.coordsFetchedAt, now),
    })),
    photos: backup.photos.map(({ mimeType, data, ...photo }) => ({
      ...photo,
      blob: base64ToBlob(data, mimeType),
    })),
  })
}
