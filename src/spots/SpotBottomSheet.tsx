/**
 * Bottom sheet arrastrable con tres alturas: cerrado, medio y expandido.
 *
 * El arrastre usa Pointer Events, que cubren raton, dedo y lapiz con el mismo
 * codigo, y `setPointerCapture` para que soltar fuera del asa no deje el sheet
 * pegado al dedo.
 *
 * Mientras se arrastra, la altura la manda el gesto; al soltar, se ajusta a la
 * parada mas cercana. La animacion se desactiva durante el arrastre para que el
 * sheet siga al dedo sin retraso.
 */
import { useCallback, useRef, useState } from 'react'

import type { SheetHeight } from './sheetSnap'
import { SNAP_ORDER, SNAP_POINTS, nearestSnap } from './sheetSnap'

interface SpotBottomSheetProps {
  children: React.ReactNode
}

export function SpotBottomSheet({ children }: SpotBottomSheetProps) {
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
    // Se mide desde abajo: cuanto mas arriba el dedo, mas alto el sheet.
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
      className={`absolute inset-x-0 bottom-0 z-10 flex flex-col rounded-t-2xl bg-white shadow-2xl ${
        dragHeight === null ? 'transition-[height] duration-200' : ''
      }`}
      style={{ height: `${String(height)}dvh` }}
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="shrink-0 cursor-grab touch-none px-4 pt-3 pb-2 active:cursor-grabbing"
      >
        <button
          type="button"
          onClick={cycle}
          aria-label={`Mis spots, panel ${snap === 'closed' ? 'cerrado' : snap === 'half' ? 'a media altura' : 'expandido'}. Pulsa para cambiar`}
          className="mx-auto block h-1.5 w-10 rounded-full bg-slate-300"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </section>
  )
}
