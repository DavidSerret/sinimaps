/**
 * Formato del fichero de copia de seguridad y su validacion.
 *
 * Usa los tipos de dominio y no las filas de disco: los centinelas de
 * IndexedDB son un detalle interno que no debe salir al fichero.
 *
 * Los objetos son estrictos: un campo de mas se rechaza. Si el modelo cambia,
 * hay que subir `BACKUP_VERSION` y saber leer tambien las versiones anteriores,
 * porque las copias viejas tienen que seguir sirviendo.
 */
import { z } from 'zod'

export const BACKUP_APP = 'sinimaps'
/** La 2 anade `coordsUpdatedAt` a los spots. */
export const BACKUP_VERSION = 2

const timestamp = z.int().nonnegative()

const syncable = {
  id: z.uuid(),
  createdAt: timestamp,
  updatedAt: timestamp,
  deletedAt: z.int().positive().nullable(),
}

const spotV1 = z.strictObject({
  ...syncable,
  googlePlaceId: z.string().min(1),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  coordsFetchedAt: timestamp,
  placeMissingSince: timestamp.nullable(),
  name: z.string(),
  categoryId: z.uuid(),
  tags: z.array(z.string()),
  notes: z.string(),
  personalRating: z.number().min(0).max(5).nullable(),
  visited: z.boolean(),
  city: z.string(),
  country: z.string(),
})

const spot = spotV1.extend({ coordsUpdatedAt: timestamp })

const category = z.strictObject({
  ...syncable,
  label: z.string(),
  color: z.string(),
  icon: z.string(),
  sortOrder: z.number(),
})

const photo = z.strictObject({
  ...syncable,
  spotId: z.uuid(),
  caption: z.string(),
  mimeType: z.string(),
  /** El binario, en base64: JSON no sabe llevar un `Blob`. */
  data: z.base64(),
})

const trip = z.strictObject({
  ...syncable,
  title: z.string(),
  startDate: z.int().nullable(),
  endDate: z.int().nullable(),
  notes: z.string(),
})

const tripStop = z.strictObject({
  ...syncable,
  tripId: z.uuid(),
  spotId: z.uuid(),
  dayIndex: z.int().nonnegative(),
  sortOrder: z.number(),
  arrivalTime: z.string().nullable(),
  notes: z.string(),
})

/** Una tabla sin ids repetidos: una copia legitima no puede tenerlos. */
function table<T extends z.ZodType<{ id: string }>>(record: T) {
  return z
    .array(record)
    .refine((records) => new Set(records.map((r) => r.id)).size === records.length, {
      message: 'hay identificadores repetidos',
    })
}

export const backupSchema = z.strictObject({
  app: z.literal(BACKUP_APP),
  version: z.literal(BACKUP_VERSION),
  exportedAt: timestamp,
  spots: table(spot),
  categories: table(category),
  photos: table(photo),
  trips: table(trip),
  tripStops: table(tripStop),
})

/** Las copias de la version 1, con el reloj que les habria puesto la migracion. */
export const backupV1Schema = backupSchema
  .extend({ version: z.literal(1), spots: table(spotV1) })
  .transform((backup): Backup => ({
    ...backup,
    version: BACKUP_VERSION,
    spots: backup.spots.map((old) => ({
      ...old,
      coordsUpdatedAt: Math.max(old.coordsFetchedAt, old.placeMissingSince ?? 0),
    })),
  }))

export type Backup = z.infer<typeof backupSchema>
