/**
 * Normaliza texto para busquedas: minusculas y sin diacriticos.
 *
 * Asi "atraccion" encuentra "Atraccion" y "cafe" encuentra "cafe".
 */

/** Marcas diacriticas combinantes que deja sueltas la normalizacion NFD. */
const COMBINING_MARKS = /[̀-ͯ]/gu

export function normalizeText(value: string): string {
  return value.normalize('NFD').replace(COMBINING_MARKS, '').toLowerCase().trim()
}
