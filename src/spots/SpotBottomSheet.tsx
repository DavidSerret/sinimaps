/**
 * El envase de la lista: hoja arrastrable en movil, panel lateral en
 * escritorio. Un solo arbol de DOM, y quien decide cual se ve es CSS.
 *
 * POR QUE YA NO HAY DETECCION POR JAVASCRIPT:
 *
 * Antes esto se partia en dos ramas con `useIsDesktop` (matchMedia) mientras
 * que el contenido usaba clases `sm:`. Eran dos mecanismos independientes
 * decidiendo el mismo breakpoint, y basta con que discrepen un instante para
 * que salga un hibrido: la estructura de movil con el contenido de escritorio.
 * Ademas jsdom no implementa `matchMedia`, asi que en los tests siempre se
 * tomaba la rama de escritorio y la de movil no se ejecutaba nunca.
 *
 * Ahora manda solo CSS. El breakpoint es uno, esta en las clases, y el marcado
 * de movil existe siempre en el DOM, de modo que un test puede comprobarlo.
 *
 * La altura de la hoja viaja por variable CSS y no por `style.height` porque
 * un estilo en linea gana a cualquier clase, incluida `sm:h-auto`, y en
 * escritorio la hoja se quedaria con la altura del movil.
 *
 * El `max-h` reserva arriba la franja de los controles del mapa (MapControls),
 * que en movil no se mueven. Vale para las tres paradas, para el arrastre y para
 * ventanas muy bajas, sin que el mapa sepa nada de la hoja.
 */
import type { CSSProperties, ReactNode } from 'react'
import { useCallback, useRef, useState } from 'react'

import type { SheetHeight } from './sheetSnap'
import { SNAP_ORDER, SNAP_POINTS, nearestSnap } from './sheetSnap'

const SNAP_LABELS: Record<SheetHeight, string> = {
  closed: 'cerrado',
  half: 'a media altura',
  expanded: 'expandido',
}

interface SpotBottomSheetProps {
  children: ReactNode
  /** Acciones junto al asa. Solo se ven en movil: en escritorio no hay asa. */
  actions?: ReactNode
}

export function SpotBottomSheet({ children, actions }: SpotBottomSheetProps) {
  const [snap, setSnap] = useState<SheetHeight>('half')
  const [dragHeight, setDragHeight] = useState<number | null>(null)
  const dragging = useRef(false)

  const height = dragHeight ?? SNAP_POINTS[snap]

  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    dragging.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
  }, [])

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) {
      return
    }
    // Se mide desde abajo: cuanto mas arriba el dedo, mas alta la hoja.
    const fromBottom = ((window.innerHeight - event.clientY) / window.innerHeight) * 100
    setDragHeight(Math.min(95, Math.max(8, fromBottom)))
  }, [])

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!dragging.current) {
        return
      }
      dragging.current = false
      event.currentTarget.releasePointerCapture(event.pointerId)

      setSnap(nearestSnap(dragHeight ?? SNAP_POINTS[snap]))
      setDragHeight(null)
    },
    [dragHeight, snap],
  )

  /** El asa tambien funciona con teclado: no todo el mundo puede arrastrar. */
  const cycle = useCallback(() => {
    setSnap((current) => {
      const index = SNAP_ORDER.indexOf(current)
      return SNAP_ORDER[(index + 1) % SNAP_ORDER.length] ?? 'half'
    })
  }, [])

  return (
    <section
      aria-label="Mis spots"
      data-snap={snap}
      style={{ '--sheet-height': `${String(height)}dvh` } as CSSProperties}
      className={`absolute inset-x-0 bottom-0 z-10 flex h-[var(--sheet-height)] max-h-[calc(100dvh-4rem)] flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:inset-y-0 sm:right-auto sm:left-0 sm:h-auto sm:max-h-none sm:w-80 sm:rounded-none sm:border-r sm:border-slate-200 sm:shadow-lg ${
        dragHeight === null ? 'transition-[height] duration-200' : ''
      }`}
    >
      {/* Barra de agarre: solo movil. En escritorio la altura la fija el panel. */}
      <div className="relative shrink-0 sm:hidden">
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="cursor-grab touch-none px-3 pt-3 pb-2 active:cursor-grabbing"
        >
          <button
            type="button"
            onClick={cycle}
            aria-label={`Mis spots, panel ${SNAP_LABELS[snap]}. Pulsa para cambiar de altura`}
            className="mx-auto block h-1.5 w-10 rounded-full bg-slate-300"
          />
        </div>

        {/* Encima de la zona de arrastre, no dentro: asi pulsar el boton no
            inicia un arrastre. */}
        {actions !== undefined && <div className="absolute top-1.5 right-2">{actions}</div>}
      </div>

      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  )
}
