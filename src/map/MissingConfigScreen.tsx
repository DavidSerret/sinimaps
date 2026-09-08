/**
 * Pantalla que sustituye al mapa cuando falta configuracion.
 *
 * Sin clave o sin Map ID, Google renderiza un canvas gris y escupe el error
 * por consola. Aqui se dice que variable falta y como conseguir su valor.
 */
import { TriangleAlert } from 'lucide-react'

import type { MissingVariable } from './config'

interface MissingConfigScreenProps {
  missing: readonly MissingVariable[]
}

export function MissingConfigScreen({ missing }: MissingConfigScreenProps) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-900 px-6 py-12 text-slate-100">
      <div className="w-full max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight">SiniMaps</h1>

        <div className="mt-6 flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
          <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-amber-400" />
          <div>
            <p className="font-medium text-amber-200">Falta configuracion del mapa</p>
            <p className="mt-1 text-sm text-amber-100/80">
              El mapa no se carga hasta que definas{' '}
              {missing.length === 1 ? 'esta variable' : 'estas variables'} en tu fichero{' '}
              <code className="rounded bg-slate-800 px-1 py-0.5">.env</code>.
            </p>
          </div>
        </div>

        <ul className="mt-6 space-y-4">
          {missing.map((variable) => (
            <li
              key={variable.name}
              className="rounded-lg border border-slate-700 bg-slate-800/50 p-4"
            >
              <code className="text-sm font-semibold text-sky-300">{variable.name}</code>
              <p className="mt-2 text-sm text-slate-300">{variable.purpose}</p>
              <p className="mt-2 text-sm text-slate-400">{variable.howTo}</p>
            </li>
          ))}
        </ul>

        <p className="mt-6 text-sm text-slate-400">
          Copia <code className="rounded bg-slate-800 px-1 py-0.5">.env.example</code> a{' '}
          <code className="rounded bg-slate-800 px-1 py-0.5">.env</code>, rellena los valores y
          reinicia <code className="rounded bg-slate-800 px-1 py-0.5">npm run dev</code>: Vite solo
          lee las variables al arrancar.
        </p>
      </div>
    </div>
  )
}
