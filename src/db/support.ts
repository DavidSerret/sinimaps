/** Utilidades compartidas por los repositorios. */
import type { Timestamp, Uuid } from './types'

/**
 * Genera el identificador de un registro nuevo.
 *
 * UUID v4 en cliente, nunca claves autoincrementales: dos dispositivos deben
 * poder crear registros sin colisionar cuando se anada la sincronizacion.
 */
export function newId(): Uuid {
  return crypto.randomUUID()
}

/** Instante actual en milisegundos UTC. */
export function now(): Timestamp {
  return Date.now()
}

/**
 * Calcula el `updatedAt` de una escritura garantizando que avanza.
 *
 * Dos ediciones dentro del mismo milisegundo darian el mismo `Date.now()`, y
 * `updatedAt` dejaria de servir para ordenar ni para resolver conflictos por
 * last-write-wins. Se fuerza a ser estrictamente mayor que el anterior.
 */
export function nextUpdatedAt(previous: Timestamp): Timestamp {
  return Math.max(now(), previous + 1)
}

/** Limpia etiquetas: recorta, descarta vacias y elimina duplicadas. */
export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>()
  for (const tag of tags) {
    const trimmed = tag.trim()
    if (trimmed !== '') {
      seen.add(trimmed)
    }
  }
  return [...seen]
}

/** Error de dominio para entradas invalidas. */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

/** Comprueba el rango 0-5 de `personalRating`. */
export function assertRating(rating: number | null): void {
  if (rating === null) {
    return
  }
  if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
    throw new ValidationError(`personalRating debe estar entre 0 y 5, recibido: ${rating}`)
  }
}

/** Error para operaciones sobre un registro que no existe. */
export class NotFoundError extends Error {
  constructor(entity: string, id: Uuid) {
    super(`No existe ${entity} con id ${id}`)
    this.name = 'NotFoundError'
  }
}
