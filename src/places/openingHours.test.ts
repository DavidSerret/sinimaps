/**
 * "Abierto ahora" con la zona horaria del sitio.
 *
 * Los tests usan un desfase distinto al del entorno donde corren, que es el
 * escenario real: planificar Kuala Lumpur (UTC+8) desde Europa. Si el calculo
 * ignorase `utcOffsetMinutes`, estos tests fallarian.
 */
import { describe, expect, it } from 'vitest'

import type { OpeningPeriod } from './client'
import { isOpenAt } from './openingHours'

/** Kuala Lumpur: UTC+8. */
const KL_OFFSET = 8 * 60

/** Lunes a viernes, de 10:00 a 22:00 hora del sitio. */
const WEEKDAYS: OpeningPeriod[] = [1, 2, 3, 4, 5].map((day) => ({
  openDay: day,
  openMinutes: 10 * 60,
  closeDay: day,
  closeMinutes: 22 * 60,
}))

/** Sabado 22:00 a domingo 03:00: cruza medianoche. */
const LATE_NIGHT: OpeningPeriod[] = [
  { openDay: 6, openMinutes: 22 * 60, closeDay: 0, closeMinutes: 3 * 60 },
]

describe('isOpenAt', () => {
  it('usa la hora del sitio, no la del navegador', () => {
    // Martes 06:00 UTC = martes 14:00 en KL -> abierto.
    expect(isOpenAt(WEEKDAYS, KL_OFFSET, new Date('2026-09-08T06:00:00Z'))).toBe(true)

    // Martes 06:00 UTC = martes 06:00 en Londres -> cerrado.
    expect(isOpenAt(WEEKDAYS, 0, new Date('2026-09-08T06:00:00Z'))).toBe(false)
  })

  it('cierra fuera del horario', () => {
    // Martes 15:00 UTC = martes 23:00 en KL.
    expect(isOpenAt(WEEKDAYS, KL_OFFSET, new Date('2026-09-08T15:00:00Z'))).toBe(false)

    // Domingo, que no tiene tramo.
    expect(isOpenAt(WEEKDAYS, KL_OFFSET, new Date('2026-09-06T06:00:00Z'))).toBe(false)
  })

  it('respeta los limites del tramo', () => {
    // Justo a las 10:00 en KL: abierto.
    expect(isOpenAt(WEEKDAYS, KL_OFFSET, new Date('2026-09-08T02:00:00Z'))).toBe(true)
    // Justo a las 22:00 en KL: ya cerrado.
    expect(isOpenAt(WEEKDAYS, KL_OFFSET, new Date('2026-09-08T14:00:00Z'))).toBe(false)
  })

  it('maneja el tramo que cruza medianoche', () => {
    // Sabado 23:00 en KL = sabado 15:00 UTC.
    expect(isOpenAt(LATE_NIGHT, KL_OFFSET, new Date('2026-09-12T15:00:00Z'))).toBe(true)

    // Domingo 01:00 en KL = sabado 17:00 UTC. Sigue abierto del dia anterior.
    expect(isOpenAt(LATE_NIGHT, KL_OFFSET, new Date('2026-09-12T17:00:00Z'))).toBe(true)

    // Domingo 04:00 en KL = sabado 20:00 UTC. Ya ha cerrado.
    expect(isOpenAt(LATE_NIGHT, KL_OFFSET, new Date('2026-09-12T20:00:00Z'))).toBe(false)
  })

  it('trata un tramo sin cierre como abierto siempre', () => {
    const always: OpeningPeriod[] = [
      { openDay: 0, openMinutes: 0, closeDay: null, closeMinutes: null },
    ]

    expect(isOpenAt(always, KL_OFFSET, new Date('2026-09-09T03:00:00Z'))).toBe(true)
  })

  it('devuelve null en vez de adivinar cuando faltan datos', () => {
    // Sin desfase no se puede saber en que huso esta el horario.
    expect(isOpenAt(WEEKDAYS, null, new Date('2026-09-08T06:00:00Z'))).toBeNull()
    // Sin tramos, Google no publica horario para ese sitio.
    expect(isOpenAt([], KL_OFFSET, new Date('2026-09-08T06:00:00Z'))).toBeNull()
  })
})
