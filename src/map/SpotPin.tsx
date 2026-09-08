/**
 * Contenido visual de un marcador.
 *
 * Memoizado: mover el mapa o pasar el raton por otro spot no debe volver a
 * renderizar los doscientos pines. Solo recibe primitivas, de modo que
 * `React.memo` puede comparar por valor.
 *
 * Un spot visitado NO cambia de color: el color codifica la categoria y usarlo
 * tambien para el estado haria ilegibles ambas cosas. La marca es una insignia
 * de check en la esquina y un pin ligeramente atenuado.
 */
import { Check } from 'lucide-react'
import { memo } from 'react'

import { CategoryIcon } from '../spots/CategoryIcon'

interface SpotPinProps {
  color: string
  iconName: string | undefined
  visited: boolean
  highlighted: boolean
}

function SpotPinContent({ color, iconName, visited, highlighted }: SpotPinProps) {
  return (
    <div className={`relative transition-transform ${highlighted ? 'scale-125' : ''}`}>
      <div
        className={`flex size-8 items-center justify-center rounded-full border-2 border-white shadow-md ${
          visited ? 'opacity-80' : ''
        } ${highlighted ? 'ring-2 ring-sky-500 ring-offset-1' : ''}`}
        style={{ backgroundColor: color }}
      >
        <CategoryIcon name={iconName} className="size-4 text-white" />
      </div>

      {visited && (
        <span className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full border border-white bg-slate-700">
          <Check aria-hidden className="size-2.5 text-white" strokeWidth={3} />
        </span>
      )}
    </div>
  )
}

export const SpotPin = memo(SpotPinContent)
