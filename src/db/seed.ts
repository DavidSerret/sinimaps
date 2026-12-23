/**
 * Semilla de categorias por defecto.
 *
 * Se aplica desde el evento `populate` de Dexie, que solo se dispara cuando la
 * base de datos se crea por primera vez. Reabrir la base no vuelve a sembrar,
 * asi que si el usuario renombra o borra una categoria, su cambio persiste.
 *
 * Los ids son UUID v4 CONSTANTES, escritos aqui a mano en lugar de generarse
 * con `crypto.randomUUID()`. Siguen sin ser claves autoincrementales, pero son
 * identicos en toda instalacion: si se generasen al azar, dos dispositivos
 * tendrian ids distintos para "Restaurante" y la sincronizacion futura las
 * duplicaria. Estos valores no deben cambiarse nunca una vez publicados.
 */
import { NOT_DELETED } from './constants'
import type { CategoryRow } from './rows'
import type { Timestamp, Uuid } from './types'

/**
 * Fecha fija de la semilla, anterior a cualquier dato real.
 *
 * No puede ser "ahora": al importar una copia gana el `updatedAt` mas alto, y
 * en un navegador recien estrenado las categorias por defecto serian mas nuevas
 * que las de la copia y descartarian los cambios hechos en ellas.
 */
export const SEED_TIMESTAMP: Timestamp = Date.UTC(2026, 0, 1)

export const CATEGORY_ID_RESTAURANTE: Uuid = 'eee7e0b3-d355-4b4d-afaf-50518abf641a'
export const CATEGORY_ID_CAFE: Uuid = '94798877-946f-4198-a2e1-842665033f95'
export const CATEGORY_ID_BAR: Uuid = '4bb6cac5-57c6-479e-9b01-50d42fa4f82c'
export const CATEGORY_ID_HOTEL: Uuid = '272d41c7-d73a-45eb-992f-493d15d9ea00'
export const CATEGORY_ID_ATRACCION: Uuid = '1e40b0ee-5eba-4007-96a5-e6901469ec2a'
export const CATEGORY_ID_NATURALEZA: Uuid = '9e320286-b57e-4551-ae4a-bf18ffcf22dd'
export const CATEGORY_ID_COMPRAS: Uuid = '9780e78f-6a53-4989-89e8-27234fc2d74c'
export const CATEGORY_ID_TRANSPORTE: Uuid = 'bd719ae7-ec72-4ead-96b3-bd9982b2686b'
export const CATEGORY_ID_OTRO: Uuid = 'cdacbe05-58f7-4ec4-94eb-8a6392b25dbf'

export interface CategorySeed {
  id: Uuid
  label: string
  color: string
  /** Nombre de icono de lucide-react. */
  icon: string
}

export const DEFAULT_CATEGORIES: readonly CategorySeed[] = [
  { id: CATEGORY_ID_RESTAURANTE, label: 'Restaurante', color: '#ef4444', icon: 'Utensils' },
  { id: CATEGORY_ID_CAFE, label: 'Cafe', color: '#a16207', icon: 'Coffee' },
  { id: CATEGORY_ID_BAR, label: 'Bar', color: '#a855f7', icon: 'Martini' },
  { id: CATEGORY_ID_HOTEL, label: 'Hotel', color: '#3b82f6', icon: 'Hotel' },
  { id: CATEGORY_ID_ATRACCION, label: 'Atraccion', color: '#f59e0b', icon: 'Landmark' },
  { id: CATEGORY_ID_NATURALEZA, label: 'Naturaleza', color: '#22c55e', icon: 'Trees' },
  { id: CATEGORY_ID_COMPRAS, label: 'Compras', color: '#ec4899', icon: 'ShoppingBag' },
  { id: CATEGORY_ID_TRANSPORTE, label: 'Transporte', color: '#64748b', icon: 'TrainFront' },
  { id: CATEGORY_ID_OTRO, label: 'Otro', color: '#94a3b8', icon: 'MapPin' },
]

/** Construye las filas de la semilla, con `sortOrder` segun su posicion. */
export function buildSeedCategoryRows(timestamp = SEED_TIMESTAMP): CategoryRow[] {
  return DEFAULT_CATEGORIES.map((seed, index) => ({
    id: seed.id,
    label: seed.label,
    color: seed.color,
    icon: seed.icon,
    sortOrder: index,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: NOT_DELETED,
  }))
}
