/**
 * Envase de la lista de spots: panel lateral en escritorio, bottom sheet
 * arrastrable en movil. La lista de dentro es la misma en ambos.
 */
import { SpotBottomSheet } from './SpotBottomSheet'
import { SpotList } from './SpotList'
import { useIsDesktop } from './useIsDesktop'

interface SpotsPanelProps {
  onAddSpot: () => void
}

export function SpotsPanel({ onAddSpot }: SpotsPanelProps) {
  const isDesktop = useIsDesktop()

  if (!isDesktop) {
    return (
      <SpotBottomSheet>
        <SpotList onAddSpot={onAddSpot} />
      </SpotBottomSheet>
    )
  }

  return (
    <section
      aria-label="Mis spots"
      className="absolute inset-y-0 left-0 z-10 flex w-80 flex-col border-r border-slate-200 bg-white shadow-lg"
    >
      <header className="shrink-0 border-b border-slate-200 px-4 py-3">
        <h2 className="font-semibold text-slate-900">Mis spots</h2>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <SpotList onAddSpot={onAddSpot} />
      </div>
    </section>
  )
}
