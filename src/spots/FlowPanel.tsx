/**
 * El envase de los paneles de alta: hoja en movil, columna en escritorio.
 *
 * Ocupa su celda en la rejilla de App en vez de flotar, para no tapar el logo ni
 * los creditos del mapa. En escritorio estrecho no caben tres columnas y se
 * coloca sobre la lista.
 */
import { X } from 'lucide-react'
import type { ReactNode } from 'react'

interface FlowPanelProps {
  /** Nombre del dialogo. No cambia aunque cambie el titulo. */
  label: string
  title: string
  closeLabel?: string
  onClose: () => void
  children: ReactNode
}

export function FlowPanel({
  label,
  title,
  closeLabel = 'Cerrar',
  onClose,
  children,
}: FlowPanelProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="z-30 col-start-1 row-start-2 flex max-h-[min(85dvh,calc(100dvh-5.5rem))] min-h-0 flex-col self-end rounded-t-2xl bg-white shadow-2xl sm:row-start-1 sm:max-h-none sm:w-[26rem] sm:self-stretch sm:rounded-none lg:col-start-3"
    >
      <header className="flex shrink-0 items-center justify-between border-b border-slate-200 p-4">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="rounded-full p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
        >
          <X aria-hidden className="size-5" />
        </button>
      </header>
      {children}
    </div>
  )
}
