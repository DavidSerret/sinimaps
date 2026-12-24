/**
 * Lista de spots con su barra de filtros.
 *
 * Ya no hay dos ramas: el envase se adapta con clases de Tailwind y este
 * componente monta una sola lista. Ver `SpotBottomSheet` para el porque.
 *
 * El boton de anadir vive en el panel y no flotando sobre el mapa: junto al asa
 * en movil y en la cabecera en escritorio. Flotando tapaba el contador y el
 * enlace de limpiar filtros en movil, y los controles de zoom de Google en
 * escritorio. Aqui no hay geometria que cuadrar.
 */
import { Plus } from 'lucide-react'

import { AccountSummary } from '../auth/AccountSummary'
import { BackupControls } from '../backup/BackupControls'
import { useConnectivity } from '../connectivity/connectivityContext'
import { FilterBar } from './FilterBar'
import { SpotBottomSheet } from './SpotBottomSheet'
import { SpotList } from './SpotList'
import type { SheetHeight } from './sheetSnap'

interface SpotsPanelProps {
  onAddSpot: () => void
  onOpenAccount: () => void
  snap: SheetHeight
  onSnapChange: (snap: SheetHeight) => void
}

export function SpotsPanel({ onAddSpot, onOpenAccount, snap, onSnapChange }: SpotsPanelProps) {
  const { google } = useConnectivity()

  // Para dar de alta hay que buscar en Google.
  const disabled = google === 'failed'

  return (
    <SpotBottomSheet
      snap={snap}
      onSnapChange={onSnapChange}
      actions={
        <button
          type="button"
          onClick={onAddSpot}
          disabled={disabled}
          className="flex items-center gap-1.5 rounded-full bg-sky-600 py-1.5 pr-3 pl-2.5 text-sm font-medium text-white shadow-md hover:bg-sky-700 disabled:bg-slate-400"
        >
          <Plus aria-hidden className="size-4" />
          Añadir
        </button>
      }
    >
      {/* En movil el titulo lo da el asa; repetirlo come altura util. */}
      <header className="hidden shrink-0 items-center justify-between border-b border-slate-200 px-4 py-2.5 sm:flex">
        <h2 className="font-semibold text-slate-900">Mis spots</h2>
        <button
          type="button"
          onClick={onAddSpot}
          disabled={disabled}
          className="flex items-center gap-1.5 rounded-full bg-sky-600 py-2 pr-4 pl-3 text-sm font-medium text-white shadow-md transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-400"
        >
          <Plus aria-hidden className="size-4" />
          Añadir spot
        </button>
      </header>

      <div className="shrink-0">
        <FilterBar />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <SpotList onAddSpot={onAddSpot} />
        <BackupControls />
        <AccountSummary onOpen={onOpenAccount} />
      </div>
    </SpotBottomSheet>
  )
}
