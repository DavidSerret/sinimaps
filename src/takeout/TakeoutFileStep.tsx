/** Primer paso: elegir o soltar lo que ha exportado Takeout. */
import { FileUp, LoaderCircle } from 'lucide-react'
import { useState } from 'react'

export interface ReadingProgress {
  done: number
  total: number
}

interface TakeoutFileStepProps {
  reading: ReadingProgress | null
  error: string | null
  onFiles: (files: File[]) => void
}

export function TakeoutFileStep({ reading, error, onFiles }: TakeoutFileStepProps) {
  const [over, setOver] = useState(false)

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
      <label
        onDragOver={(event) => {
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => {
          setOver(false)
        }}
        onDrop={(event) => {
          event.preventDefault()
          setOver(false)
          if (reading === null) {
            onFiles([...event.dataTransfer.files])
          }
        }}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center text-sm focus-within:border-sky-500 ${
          over ? 'border-sky-500 bg-sky-50' : 'border-slate-300 hover:bg-slate-50'
        }`}
      >
        {reading === null ? (
          <>
            <FileUp aria-hidden className="size-6 text-slate-400" />
            <span className="font-medium text-slate-700">Suelta aquí el fichero o elígelo</span>
            <span className="text-xs text-slate-500">
              El ZIP de Takeout, o los CSV y JSON que lleva dentro
            </span>
          </>
        ) : (
          <span role="status" className="flex items-center gap-2 text-slate-600">
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
            Leyendo{reading.total > 1 && `: ${String(reading.done)} de ${String(reading.total)}`}
          </span>
        )}
        <input
          type="file"
          multiple
          accept=".zip,.csv,.json,.geojson"
          aria-label="Fichero de Takeout"
          disabled={reading !== null}
          className="sr-only"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])]
            // Se vacia para que elegir otra vez el mismo fichero vuelva a avisar.
            event.target.value = ''
            if (files.length > 0) {
              onFiles(files)
            }
          }}
        />
      </label>

      {error !== null && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {error} No se ha guardado nada.
        </p>
      )}

      <div className="space-y-1 text-xs text-slate-500">
        <p>
          En{' '}
          <a
            href="https://takeout.google.com/"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-sky-700 hover:underline"
          >
            Google Takeout
          </a>{' '}
          marca «Saved» (Guardado) para tus listas. Es lo que mejor se importa.
        </p>
        <p>
          «Maps (your places)» trae los sitios con estrella, pero sus enlaces no suelen identificar
          el sitio y habrá que buscarlos por el nombre.
        </p>
      </div>
    </div>
  )
}
