/**
 * La mitad de la ficha que viene de Google, en vivo.
 *
 * NADA DE ESTO SE GUARDA. Ni el nombre actual, ni la direccion, ni el horario,
 * ni la valoracion, ni las URLs de las fotos. Vive en memoria mientras la ficha
 * esta abierta y desaparece al cerrarla. La unica excepcion en toda la app son
 * las coordenadas, que se refrescan desde `SpotDetail` y estan explicadas en
 * `refreshCoordinatesIfStale`.
 *
 * Va bajo su propio encabezado y con un fondo distinto del de mis datos: que se
 * vea de un vistazo que es contenido prestado, no mio.
 */
import { Clock, ExternalLink, Star, TriangleAlert } from 'lucide-react'
import { useState } from 'react'

import type { PlaceDetails } from '../places/client'
import { isOpenAt } from '../places/openingHours'
import { PoweredByGoogle } from './PoweredByGoogle'

interface SpotDetailGoogleProps {
  details: PlaceDetails | null
  loading: boolean
  error: string | null
  /** `null` si reintentar no puede servir de nada. */
  onRetry: (() => void) | null
}

function OpenBadge({ details }: { details: PlaceDetails }) {
  const open = isOpenAt(details.periods, details.utcOffsetMinutes)

  if (open === null) {
    return null
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${
        open ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
      }`}
    >
      <span
        aria-hidden
        className={`size-1.5 rounded-full ${open ? 'bg-emerald-600' : 'bg-slate-500'}`}
      />
      {open ? 'Abierto ahora' : 'Cerrado ahora'}
    </span>
  )
}

function PhotoGallery({ photos }: { photos: PlaceDetails['photos'] }) {
  const [zoomed, setZoomed] = useState<number | null>(null)

  if (photos.length === 0) {
    return null
  }

  return (
    <div className="mt-3">
      <ul className="grid grid-cols-3 gap-2">
        {photos.map((photo, index) => (
          <li key={photo.thumbnailUri} className="relative">
            <button
              type="button"
              onClick={() => {
                setZoomed(index)
              }}
              className="block w-full overflow-hidden rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
            >
              <img
                src={photo.thumbnailUri}
                alt=""
                // Carga diferida: el navegador no pide la imagen hasta que hace
                // falta pintarla, y este componente solo existe con la ficha
                // abierta.
                loading="lazy"
                decoding="async"
                className="aspect-square w-full bg-slate-100 object-cover"
              />
            </button>

            {/* Google exige mostrar la autoria junto a cada foto. */}
            {photo.authors.length > 0 && (
              <p className="mt-1 truncate text-[10px] leading-tight text-slate-400">
                {photo.authors.map((author) => author.name).join(', ')}
              </p>
            )}
          </li>
        ))}
      </ul>

      {zoomed !== null && photos[zoomed] !== undefined && (
        <div className="mt-2">
          <img
            src={photos[zoomed].fullUri}
            alt=""
            loading="lazy"
            decoding="async"
            className="w-full rounded-lg bg-slate-100"
          />
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="truncate text-xs text-slate-500">
              {photos[zoomed].authors.map((author) => author.name).join(', ')}
            </p>
            <button
              type="button"
              onClick={() => {
                setZoomed(null)
              }}
              className="shrink-0 text-xs text-sky-700 hover:underline"
            >
              Cerrar foto
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export function SpotDetailGoogle({ details, loading, error, onRetry }: SpotDetailGoogleProps) {
  return (
    <section className="border-t border-slate-200 bg-slate-50 p-4">
      <header className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-700">Según Google</h3>
        <span className="text-xs text-slate-400">En vivo, no se guarda</span>
      </header>

      {loading && <p className="mt-3 text-sm text-slate-500">Consultando a Google...</p>}

      {/*
        La degradacion importa mas que el camino feliz: este aviso convive con
        mis datos, nunca los tapa ni los sustituye.
      */}
      {error !== null && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3"
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-amber-900">{error}</p>
            {onRetry !== null && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-2 rounded-md border border-amber-400 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
              >
                Reintentar
              </button>
            )}
          </div>
        </div>
      )}

      {details !== null && (
        <div className="mt-3 space-y-3">
          {details.displayName !== null && (
            <p className="font-medium text-slate-900">{details.displayName}</p>
          )}

          {details.formattedAddress !== null && (
            <p className="text-sm text-slate-600">{details.formattedAddress}</p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <OpenBadge details={details} />

            {details.rating !== null && (
              <span className="flex items-center gap-1 text-sm text-slate-700">
                <Star aria-hidden className="size-4 fill-amber-400 text-amber-400" />
                {details.rating.toFixed(1)}
                {details.userRatingCount !== null && (
                  <span className="text-slate-400">
                    ({details.userRatingCount.toLocaleString('es')})
                  </span>
                )}
              </span>
            )}
          </div>

          {details.weekdayDescriptions.length > 0 && (
            <details className="text-sm">
              <summary className="flex cursor-pointer items-center gap-1.5 text-slate-600">
                <Clock aria-hidden className="size-4" />
                Horario
              </summary>
              <ul className="mt-1.5 space-y-0.5 pl-5 text-slate-600">
                {details.weekdayDescriptions.map((day) => (
                  <li key={day}>{day}</li>
                ))}
              </ul>
            </details>
          )}

          <PhotoGallery photos={details.photos} />

          {details.attributions.length > 0 && (
            <ul className="text-xs text-slate-400">
              {details.attributions.map((attribution) => (
                <li key={attribution.provider}>
                  {attribution.providerUri === null ? (
                    attribution.provider
                  ) : (
                    <a
                      href={attribution.providerUri}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      {attribution.provider}
                      <ExternalLink aria-hidden className="size-3" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-3">
        <PoweredByGoogle />
      </div>
    </section>
  )
}
