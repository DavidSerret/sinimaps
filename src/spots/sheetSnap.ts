/** Paradas del bottom sheet. Aparte del componente para poder testearlas. */

export type SheetHeight = 'closed' | 'half' | 'expanded'

/** Altura visible de cada parada, en porcentaje del alto de la ventana. */
export const SNAP_POINTS: Record<SheetHeight, number> = {
  closed: 12,
  half: 45,
  expanded: 85,
}

export const SNAP_ORDER: readonly SheetHeight[] = ['closed', 'half', 'expanded']

/** Parada cuya altura queda mas cerca de la alcanzada al soltar. */
export function nearestSnap(heightPercent: number): SheetHeight {
  let best: SheetHeight = 'closed'
  let bestDistance = Number.POSITIVE_INFINITY

  for (const point of SNAP_ORDER) {
    const distance = Math.abs(SNAP_POINTS[point] - heightPercent)
    if (distance < bestDistance) {
      bestDistance = distance
      best = point
    }
  }

  return best
}
