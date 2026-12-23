/**
 * Lista de spots con su barra de filtros.
 *
 * Ya no hay dos ramas: el envase se adapta con clases de Tailwind y este
 * componente monta una sola lista. Ver `SpotBottomSheet` para el porque.
 *
 * En movil el boton de anadir vive junto al asa de la hoja. Antes era el boton
 * flotante de `AddSpotFlow`, que quedaba encima del contador de resultados y
 * del enlace de limpiar filtros: la hoja cambia de altura y ninguna posicion
 * fija podia esquivarla. Aqui no hay geometria que cuadrar.
 */
import { Plus } from 'lucide-react'

import { BackupControls } from '../backup/BackupControls'
import { useConnectivity } from '../connectivity/connectivityContext'
import { FilterBar } from './FilterBar'
import { SpotBottomSheet } from './SpotBottomSheet'
import { SpotList } from './SpotList'

interface SpotsPanelProps {
  onAddSpot: () => void
}

export function SpotsPanel({ onAddSpot }: SpotsPanelProps) {
  const { google } = useConnectivity()

  return (
    <SpotBottomSheet
      actions={
        <button
          type="button"
          onClick={onAddSpot}
          // Para dar de alta hay que buscar en Google.
          disabled={google === 'failed'}
          className="flex items-center gap-1.5 rounded-full bg-sky-600 py-1.5 pr-3 pl-2.5 text-sm font-medium text-white shadow-md hover:bg-sky-700 disabled:bg-slate-400"
        >
          <Plus aria-hidden className="size-4" />
          Añadir
        </button>
      }
    >
      {/* En movil el titulo lo da el asa; repetirlo come altura util. */}
      <header className="hidden shrink-0 border-b border-slate-200 px-4 py-3 sm:block">
        <h2 className="font-semibold text-slate-900">Mis spots</h2>
      </header>

      <div className="shrink-0">
        <FilterBar />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <SpotList onAddSpot={onAddSpot} />
        <BackupControls />
      </div>
    </SpotBottomSheet>
  )
}
