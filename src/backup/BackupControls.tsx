/**
 * Exportar e importar la copia de seguridad.
 *
 * Los datos viven en un solo navegador: este fichero es la unica forma de
 * recuperarlos si se pierde.
 */
import { Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'

import { useAuth } from '../auth/authContext'
import { BackupError, exportBackup, importBackup } from './backup'

type Status = { kind: 'idle' | 'busy' } | { kind: 'done' | 'error'; message: string }

function download(json: string): void {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `sinimaps-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  // Con margen: revocarla al momento cancela la descarga en algun navegador.
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 10_000)
}

const BUTTON =
  'flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:text-slate-400'

export function BackupControls() {
  const { session } = useAuth()
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const fileInput = useRef<HTMLInputElement>(null)
  const busy = status.kind === 'busy'

  const run = (action: () => Promise<string>, fallback: string) => {
    setStatus({ kind: 'busy' })
    action()
      .then((message) => {
        setStatus({ kind: 'done', message })
      })
      .catch((cause: unknown) => {
        console.error(fallback, cause)
        setStatus({
          kind: 'error',
          message: cause instanceof BackupError ? cause.message : fallback,
        })
      })
  }

  const handleExport = () => {
    run(async () => {
      download(await exportBackup())
      return 'Copia exportada. Guárdala fuera de este dispositivo.'
    }, 'No se ha podido exportar la copia.')
  }

  const handleFile = (file: File) => {
    run(async () => {
      const { added, updated, unchanged } = await importBackup(await file.text())
      return `Importado: ${String(added)} nuevos, ${String(updated)} actualizados, ${String(unchanged)} sin cambios.`
    }, 'No se ha podido importar la copia. Tus datos no han cambiado.')
  }

  return (
    <section aria-label="Copia de seguridad" className="border-t border-slate-200 p-4">
      <h3 className="text-sm font-semibold text-slate-700">Copia de seguridad</h3>
      <p className="mt-1 text-xs text-slate-500">
        {session.status === 'signedIn'
          ? 'Exporta una copia de vez en cuando: lo que borres se borra en todos tus dispositivos.'
          : 'Tus datos solo están en este navegador. Exporta una copia de vez en cuando.'}
      </p>

      <div className="mt-3 flex gap-2">
        <button type="button" onClick={handleExport} disabled={busy} className={BUTTON}>
          <Download aria-hidden className="size-4" />
          Exportar
        </button>
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={busy}
          className={BUTTON}
        >
          <Upload aria-hidden className="size-4" />
          Importar
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          aria-label="Fichero de copia"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            // Se vacia para que elegir otra vez el mismo fichero vuelva a avisar.
            event.target.value = ''
            if (file !== undefined) {
              handleFile(file)
            }
          }}
        />
      </div>

      {status.kind === 'done' && (
        <p role="status" className="mt-3 text-sm text-emerald-700">
          {status.message}
        </p>
      )}
      {status.kind === 'error' && (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {status.message}
        </p>
      )}
    </section>
  )
}
