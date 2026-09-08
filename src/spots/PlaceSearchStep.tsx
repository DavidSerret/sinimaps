/**
 * Primer paso del alta: buscar el sitio en Google Places.
 *
 * El debounce de 300 ms no es solo comodidad visual: cada peticion de
 * autocompletado cuenta, y teclear "petronas" sin debounce serian ocho.
 *
 * El resultado se guarda junto a la consulta que lo produjo. Eso da dos cosas
 * gratis: "cargando" es un derivado (tengo consulta pero el resultado es de
 * otra) y una respuesta que llega tarde no puede pisar a una busqueda mas
 * nueva, porque su consulta ya no coincide.
 */
import { LoaderCircle, Search, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'

import type { PlaceSuggestion } from '../places/client'
import { PlacesError } from '../places/client'

const DEBOUNCE_MS = 300

interface SearchResult {
  /** Consulta que produjo este resultado. */
  query: string
  suggestions: PlaceSuggestion[]
  error: string | null
}

const EMPTY_RESULT: SearchResult = { query: '', suggestions: [], error: null }

interface PlaceSearchStepProps {
  suggest: (input: string) => Promise<PlaceSuggestion[]>
  onSelect: (placeId: string) => void
  /** Mensaje de error del paso de resolucion, para mostrarlo aqui. */
  externalError: string | null
}

export function PlaceSearchStep({ suggest, onSelect, externalError }: PlaceSearchStepProps) {
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<SearchResult>(EMPTY_RESULT)

  const trimmed = query.trim()

  useEffect(() => {
    if (trimmed === '') {
      return
    }

    const timer = window.setTimeout(() => {
      suggest(trimmed)
        .then((suggestions) => {
          setResult({ query: trimmed, suggestions, error: null })
        })
        .catch((cause: unknown) => {
          setResult({
            query: trimmed,
            suggestions: [],
            error:
              cause instanceof PlacesError ? cause.message : 'No se ha podido buscar en Google.',
          })
        })
    }, DEBOUNCE_MS)

    return () => {
      window.clearTimeout(timer)
    }
  }, [trimmed, suggest])

  // Solo vale el resultado de la consulta actual.
  const fresh = result.query === trimmed
  const suggestions = fresh ? result.suggestions : []
  const searchError = fresh ? result.error : null
  const loading = trimmed !== '' && !fresh

  const shownError = externalError ?? searchError
  const showEmpty = !loading && shownError === null && trimmed !== '' && suggestions.length === 0

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <label className="relative block px-4">
        <span className="sr-only">Buscar un lugar</span>
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-7 size-4 -translate-y-1/2 text-slate-400"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
          }}
          placeholder="Buscar un lugar..."
          autoFocus
          className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none"
        />
      </label>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3">
        {loading && (
          <p className="flex items-center gap-2 py-3 text-sm text-slate-500">
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
            Buscando en Google...
          </p>
        )}

        {shownError !== null && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            <p>{shownError}</p>
          </div>
        )}

        {showEmpty && <p className="py-3 text-sm text-slate-500">Google no encuentra nada así.</p>}

        {suggestions.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {suggestions.map((suggestion) => (
              <li key={suggestion.placeId}>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(suggestion.placeId)
                  }}
                  className="w-full rounded px-2 py-3 text-left hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
                >
                  <span className="block font-medium text-slate-900">{suggestion.primaryText}</span>
                  {suggestion.secondaryText !== '' && (
                    <span className="block text-sm text-slate-500">{suggestion.secondaryText}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
