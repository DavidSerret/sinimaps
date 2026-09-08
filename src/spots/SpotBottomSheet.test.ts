/**
 * El ajuste a las tres alturas del bottom sheet.
 *
 * El arrastre en si depende de Pointer Events y de la altura real de la
 * ventana, que jsdom no simula de forma util. Lo que si se puede fijar es la
 * regla: al soltar, la altura alcanzada se ajusta a la parada mas cercana.
 */
import { describe, expect, it } from 'vitest'

import { nearestSnap } from './sheetSnap'

describe('nearestSnap', () => {
  it('devuelve la parada exacta cuando se suelta justo encima', () => {
    expect(nearestSnap(12)).toBe('closed')
    expect(nearestSnap(45)).toBe('half')
    expect(nearestSnap(85)).toBe('expanded')
  })

  it('redondea hacia la parada mas cercana', () => {
    expect(nearestSnap(20)).toBe('closed')
    expect(nearestSnap(35)).toBe('half')
    expect(nearestSnap(60)).toBe('half')
    expect(nearestSnap(75)).toBe('expanded')
  })

  it('no se sale del rango con valores extremos', () => {
    expect(nearestSnap(0)).toBe('closed')
    expect(nearestSnap(100)).toBe('expanded')
  })
})
