/**
 * Calculo de "abierto ahora" a partir de los tramos de Google.
 *
 * EL DETALLE QUE LO COMPLICA: los horarios que devuelve Places vienen en la
 * zona horaria DEL SITIO, no en la del navegador. Comparar con el reloj local
 * sin corregir da un resultado correcto solo por casualidad, cuando el
 * dispositivo esta en el mismo huso que el sitio. Planificando Kuala Lumpur
 * desde Europa el error es de seis o siete horas, justo el tipo de fallo que
 * nadie nota hasta que se planta ante un local cerrado.
 *
 * Por eso se pide `utcOffsetMinutes` y se traslada el instante actual al huso
 * del sitio antes de comparar.
 *
 * Funcion pura, sin Google de por medio, para poder testearla.
 */
import type { OpeningPeriod } from './client'

const MINUTES_PER_DAY = 24 * 60
const DAYS_PER_WEEK = 7

/** Minuto de la semana (0 = domingo a las 00:00) en la hora local del sitio. */
function minuteOfWeekAtPlace(now: Date, utcOffsetMinutes: number): number {
  const placeTime = new Date(now.getTime() + (utcOffsetMinutes + now.getTimezoneOffset()) * 60_000)
  return placeTime.getDay() * MINUTES_PER_DAY + placeTime.getHours() * 60 + placeTime.getMinutes()
}

function startOfPeriod(period: OpeningPeriod): number {
  return period.openDay * MINUTES_PER_DAY + period.openMinutes
}

/**
 * `true` si el sitio esta abierto, `false` si esta cerrado, `null` si no se
 * puede saber.
 *
 * Devuelve `null` en vez de adivinar cuando faltan los tramos o el desfase: es
 * preferible no mostrar el distintivo a mostrarlo mal.
 */
export function isOpenAt(
  periods: readonly OpeningPeriod[],
  utcOffsetMinutes: number | null,
  now: Date = new Date(),
): boolean | null {
  if (utcOffsetMinutes === null || periods.length === 0) {
    return null
  }

  // Un tramo sin cierre significa abierto de forma continua.
  if (periods.some((period) => period.closeDay === null || period.closeMinutes === null)) {
    return true
  }

  const current = minuteOfWeekAtPlace(now, utcOffsetMinutes)

  return periods.some((period) => {
    const start = startOfPeriod(period)
    const closeDay = period.closeDay ?? 0
    const closeMinutes = period.closeMinutes ?? 0
    let end = closeDay * MINUTES_PER_DAY + closeMinutes

    // Un tramo que cruza medianoche cierra "antes" de abrir en el minuto de la
    // semana, asi que se le suma una semana para que el intervalo tenga
    // sentido. Ej.: un bar que abre el sabado a las 22:00 y cierra el domingo a
    // las 03:00.
    if (end <= start) {
      end += DAYS_PER_WEEK * MINUTES_PER_DAY
    }

    // Se comprueba dos veces: el instante tal cual, y el mismo instante una
    // semana mas tarde. Lo segundo cubre el tramo que empezo el sabado por la
    // noche y sigue abierto el domingo de madrugada, cuyo minuto de la semana
    // (bajo) queda por detras del de apertura (alto).
    const nextWeek = current + DAYS_PER_WEEK * MINUTES_PER_DAY

    return (current >= start && current < end) || (nextWeek >= start && nextWeek < end)
  })
}
