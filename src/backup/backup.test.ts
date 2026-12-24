/**
 * Copia de seguridad: ida y vuelta, colisiones y ficheros manipulados.
 *
 * Se usa el `Blob` de Node y no el de jsdom: es el unico que `fake-indexeddb`
 * sabe clonar, y sin el no se podria comprobar que la foto vuelve intacta.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '../db/client'
import {
  createPhoto,
  createSpot,
  createTrip,
  createTripStop,
  getSpot,
  listPhotosBySpot,
  readSnapshot,
  softDeleteSpot,
  updateCategory,
  updateSpot,
} from '../db/repositories'
import { CATEGORY_ID_CAFE } from '../db/seed'
import { BackupError, exportBackup, importBackup } from './backup'

const { Blob: NodeBlob } = await vi.importActual<{ Blob: typeof Blob }>('node:buffer')

type Json = Record<string, unknown>
type BackupJson = Json & { spots: Json[] }

/** Todos los valores de byte, para que un fallo de codificacion se note. */
const BYTES = Uint8Array.from({ length: 256 }, (_, index) => index)

async function resetDatabase() {
  await db.delete()
  await db.open()
}

async function seedSpot(name = 'Las Torres') {
  return createSpot({
    googlePlaceId: 'place-petronas',
    lat: 3.1578,
    lng: 101.7117,
    name,
    categoryId: CATEGORY_ID_CAFE,
    tags: ['vistas'],
    notes: 'Subir al atardecer ñ 🌇',
  })
}

/** Los blobs no se comparan bien con `toEqual`: se comprueban aparte. */
async function readComparable() {
  const { photos, ...rest } = await readSnapshot()
  return { ...rest, photos: photos.map(({ blob: _blob, ...photo }) => photo) }
}

beforeEach(async () => {
  vi.stubGlobal('Blob', NodeBlob)
  await resetDatabase()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('exportar e importar', () => {
  it('recupera todo en un navegador vacío', async () => {
    const spot = await seedSpot()
    const deleted = await seedSpot('Borrado')
    await softDeleteSpot(deleted.id)
    await updateSpot(spot.id, { visited: true, personalRating: 4 })
    await updateCategory(CATEGORY_ID_CAFE, { label: 'Cafeterías' })
    await createPhoto({
      spotId: spot.id,
      blob: new Blob([BYTES], { type: 'image/png' }),
      caption: 'Desde el puente',
    })
    const trip = await createTrip({ title: 'Malasia' })
    await createTripStop({ tripId: trip.id, spotId: spot.id, dayIndex: 0, arrivalTime: '18:30' })

    const before = await readComparable()
    const json = await exportBackup()
    await resetDatabase()
    await importBackup(json)

    const after = await readComparable()
    expect(after).toEqual(before)
    expect(after.categories.find((c) => c.id === CATEGORY_ID_CAFE)?.label).toBe('Cafeterías')

    const [photo] = await listPhotosBySpot(spot.id)
    expect(photo?.blob.type).toBe('image/png')
    expect(new Uint8Array((await photo?.blob.arrayBuffer()) ?? [])).toEqual(BYTES)
  })

  it('importar dos veces la misma copia no cambia nada', async () => {
    await seedSpot()
    const json = await exportBackup()
    const before = await readComparable()

    const result = await importBackup(json)

    expect(result).toMatchObject({ added: 0, updated: 0 })
    expect(await readComparable()).toEqual(before)
  })

  it('en una colisión gana el updatedAt más alto, en los dos sentidos', async () => {
    const spot = await seedSpot()
    const older = await exportBackup()
    await updateSpot(spot.id, { notes: 'Versión nueva' })
    const newer = await exportBackup()

    await importBackup(older)
    expect((await getSpot(spot.id))?.notes).toBe('Versión nueva')

    await resetDatabase()
    await importBackup(older)
    const result = await importBackup(newer)
    expect(result.updated).toBe(1)
    expect((await getSpot(spot.id))?.notes).toBe('Versión nueva')
  })

  it('lee las copias de la versión 1, sin reloj de coordenadas', async () => {
    const spot = await seedSpot()
    const backup = JSON.parse(await exportBackup()) as BackupJson
    const old = {
      ...backup,
      version: 1,
      spots: backup.spots.map(({ coordsUpdatedAt: _clock, ...s }) => s),
    }
    await resetDatabase()

    await importBackup(JSON.stringify(old))

    expect(await getSpot(spot.id)).toEqual({ ...spot, coordsUpdatedAt: spot.coordsFetchedAt })
  })

  it('no acepta coordenadas selladas en el futuro, que esquivarían el barrido', async () => {
    const spot = await seedSpot()
    const backup = JSON.parse(await exportBackup()) as BackupJson
    backup.spots = backup.spots.map((s) => ({ ...s, coordsFetchedAt: Date.now() + 1e12 }))
    await resetDatabase()

    await importBackup(JSON.stringify(backup))

    expect((await getSpot(spot.id))?.coordsFetchedAt).toBeLessThanOrEqual(Date.now())
  })
})

describe('ficheros que no sirven', () => {
  const cases: [string, (backup: BackupJson) => unknown][] = [
    ['otro JSON', () => ({ hola: 'mundo' })],
    ['null', () => null],
    ['una versión futura', (b) => ({ ...b, version: 99 })],
    ['una tabla que falta', ({ spots: _spots, ...b }) => b],
    ['un tipo cambiado', (b) => ({ ...b, spots: b.spots.map((s) => ({ ...s, lat: 'norte' })) })],
    ['una latitud imposible', (b) => ({ ...b, spots: b.spots.map((s) => ({ ...s, lat: 200 })) })],
    [
      'un campo de Google añadido',
      (b) => ({ ...b, spots: b.spots.map((s) => ({ ...s, formattedAddress: 'KLCC' })) }),
    ],
    ['un id que no es uuid', (b) => ({ ...b, spots: b.spots.map((s) => ({ ...s, id: '1' })) })],
    ['ids repetidos', (b) => ({ ...b, spots: [...b.spots, ...b.spots] })],
    [
      'un solo registro malo al final',
      (b) => ({
        ...b,
        spots: [
          ...b.spots.map((s) => ({ ...s, name: 'Colado', updatedAt: Date.now() + 1000 })),
          { id: 'roto' },
        ],
      }),
    ],
  ]

  it.each(cases)('rechaza %s y deja la base como estaba', async (_name, tamper) => {
    await seedSpot()
    const before = await readComparable()
    const backup = JSON.parse(await exportBackup()) as BackupJson

    await expect(importBackup(JSON.stringify(tamper(backup)))).rejects.toBeInstanceOf(BackupError)

    expect(await readComparable()).toEqual(before)
  })

  it('rechaza un fichero que no es JSON', async () => {
    await expect(importBackup('{"app":')).rejects.toBeInstanceOf(BackupError)
  })

  it('si falla una escritura a medias, deshace las anteriores', async () => {
    await seedSpot()
    const backup = JSON.parse(await exportBackup()) as BackupJson
    backup.spots = backup.spots.map((s) => ({
      ...s,
      name: 'A medias',
      updatedAt: Date.now() + 1000,
    }))
    const before = await readComparable()
    // `tripStops` es la ultima tabla: para entonces los spots ya se han escrito.
    const spy = vi.spyOn(db.tripStops, 'bulkPut').mockRejectedValue(new Error('disco lleno'))

    await expect(importBackup(JSON.stringify(backup))).rejects.toThrow('disco lleno')
    spy.mockRestore()

    expect(await readComparable()).toEqual(before)
  })
})
