/**
 * Capa de datos de SiniMaps.
 *
 * Es la unica puerta de acceso a IndexedDB: ningun componente importa Dexie
 * ni `client.ts` directamente.
 */
export { COORDS_MAX_AGE_MS, DATABASE_NAME, NOT_DELETED } from './constants'
export { SiniMapsDatabase, db } from './client'
export {
  CATEGORY_ID_ATRACCION,
  CATEGORY_ID_BAR,
  CATEGORY_ID_CAFE,
  CATEGORY_ID_COMPRAS,
  CATEGORY_ID_DEPORTE,
  CATEGORY_ID_EDUCACION,
  CATEGORY_ID_HOTEL,
  CATEGORY_ID_NATURALEZA,
  CATEGORY_ID_OTRO,
  CATEGORY_ID_RESTAURANTE,
  CATEGORY_ID_SPOT,
  CATEGORY_ID_TRANSPORTE,
  DEFAULT_CATEGORIES,
} from './seed'
export type { CategorySeed } from './seed'
export { NotFoundError, ValidationError } from './support'
export * from './types'
export * from './repositories'
export * from './hooks'
