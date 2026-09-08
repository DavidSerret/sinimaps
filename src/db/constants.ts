/**
 * Valor de `deletedAt` para los registros vivos.
 *
 * IndexedDB no admite `null` como clave de indice: un registro con
 * `deletedAt: null` quedaria fuera del indice `[deletedAt+updatedAt]` y las
 * consultas no lo verian. Por eso en disco se guarda `0` como centinela y la
 * capa de repositorios lo traduce a `null` para el dominio.
 */
export const NOT_DELETED = 0

/**
 * Antiguedad maxima de las coordenadas cacheadas: 30 dias.
 *
 * Lo exige la restriccion de Google Places recogida en DECISIONS.md. Ver el TODO
 * de `repositories/spots.ts` sobre el refresco pendiente.
 */
export const COORDS_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

/** Nombre por defecto de la base de datos IndexedDB. */
export const DATABASE_NAME = 'sinimaps'
