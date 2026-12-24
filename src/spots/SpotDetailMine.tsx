/**
 * La mitad de la ficha que es mia y si se persiste.
 *
 * Todo lo de aqui sale de IndexedDB y vuelve a IndexedDB por los repositorios;
 * ningun campo se rellena con lo que devuelva Google. Va primero en el orden de
 * render a proposito: si Places falla, esto se ve igual.
 *
 * ESCRITURAS EN DEXIE DESDE ESTE COMPONENTE (todas via `updateSpot`, que ademas
 * refresca `updatedAt` por su cuenta):
 *   1. `name`            2. `categoryId`      3. `tags`
 *   4. `notes`           5. `personalRating`  6. `visited`
 * Y `softDeleteSpot`, que marca `deletedAt` sin borrar la fila.
 */
import { Check, Star, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { useCategories } from '../db/hooks'
import { softDeleteSpot, updateSpot } from '../db/repositories/spots'
import type { Spot } from '../db/types'
import { CategoryIcon } from './CategoryIcon'
import { parseTags } from './tags'

interface SpotDetailMineProps {
  spot: Spot
  onDeleted: () => void
}

/**
 * El texto de un campo mientras se edita.
 *
 * Sin editar, muestra siempre lo guardado, que puede cambiar solo: la
 * sincronizacion trae lo escrito en otro dispositivo. Salir de un campo que no se
 * ha tocado no debe guardar nada, o devolveria el texto antiguo.
 */
function useDraft(saved: string) {
  const [draft, setDraft] = useState<{ text: string; from: string; settled: boolean } | null>(null)
  // Una vez guardado, se deja de usar en cuanto llega el valor nuevo.
  const active = draft === null || (draft.settled && draft.from !== saved) ? null : draft

  return {
    value: active?.text ?? saved,
    edited: active !== null,
    edit: (text: string) => {
      setDraft({ text, from: saved, settled: false })
    },
    settle: () => {
      setDraft(active && { ...active, from: saved, settled: true })
    },
    discard: () => {
      setDraft(null)
    },
  }
}

/**
 * Los campos de texto son estado local mientras se editan y solo se guardan al
 * salir del campo. Para que ese estado se reinicie al cambiar de spot, el padre
 * monta este componente con key={spot.id}: React lo remonta y los
 * inicializadores vuelven a leer del spot nuevo.
 *
 * Antes esto era un efecto que reescribia el estado cuando cambiaba el spot, y
 * ademas de estar desaconsejado tenia un efecto secundario molesto: cada
 * guardado emitia un spot nuevo por useLiveQuery y pisaba lo que estuvieras
 * escribiendo en otro campo.
 */
export function SpotDetailMine({ spot, onDeleted }: SpotDetailMineProps) {
  const categories = useCategories()

  const name = useDraft(spot.name)
  const rawTags = useDraft(spot.tags.join(', '))
  const notes = useDraft(spot.notes)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = (changes: Parameters<typeof updateSpot>[1]) => {
    setError(null)
    updateSpot(spot.id, changes).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'No se ha podido guardar.')
    })
  }

  const handleDelete = () => {
    setError(null)
    softDeleteSpot(spot.id)
      .then(onDeleted)
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'No se ha podido borrar.')
      })
  }

  return (
    <section className="p-4">
      <header className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-700">Lo mío</h3>
        <span className="text-xs text-slate-400">Guardado en este dispositivo</span>
      </header>

      <div className="mt-3 space-y-4">
        <div>
          <label htmlFor="detail-name" className="block text-xs font-medium text-slate-500">
            Nombre
          </label>
          <input
            id="detail-name"
            type="text"
            value={name.value}
            onChange={(event) => {
              name.edit(event.target.value)
            }}
            onBlur={() => {
              const trimmed = name.value.trim()
              // Sin nombre no se guarda: se revierte al que ya habia.
              if (!name.edited || trimmed === '' || trimmed === spot.name) {
                name.discard()
                return
              }
              name.settle()
              save({ name: trimmed })
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="detail-category" className="block text-xs font-medium text-slate-500">
            Categoría
          </label>
          <div className="mt-1 flex items-center gap-2">
            <CategoryIcon
              name={categories?.find((category) => category.id === spot.categoryId)?.icon}
              className="size-4 shrink-0 text-slate-500"
            />
            <select
              id="detail-category"
              value={spot.categoryId}
              // Las categorias llegan por useLiveQuery. Mientras no esten, el
              // select se deshabilita con una opcion que mantiene el valor
              // actual: sin ella el control aparece en blanco al abrir la
              // ficha, como si el spot no tuviera categoria.
              disabled={categories === undefined}
              onChange={(event) => {
                save({ categoryId: event.target.value })
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none disabled:text-slate-400"
            >
              {categories === undefined ? (
                <option value={spot.categoryId}>Cargando categorías...</option>
              ) : (
                categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.label}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="detail-tags" className="block text-xs font-medium text-slate-500">
            Etiquetas
          </label>
          <input
            id="detail-tags"
            type="text"
            value={rawTags.value}
            onChange={(event) => {
              rawTags.edit(event.target.value)
            }}
            onBlur={() => {
              const parsed = parseTags(rawTags.value)
              if (!rawTags.edited || parsed.join('\0') === spot.tags.join('\0')) {
                rawTags.discard()
                return
              }
              rawTags.settle()
              save({ tags: parsed })
            }}
            placeholder="separadas, por, comas"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="detail-notes" className="block text-xs font-medium text-slate-500">
            Notas
          </label>
          <textarea
            id="detail-notes"
            value={notes.value}
            onChange={(event) => {
              notes.edit(event.target.value)
            }}
            onBlur={() => {
              if (!notes.edited || notes.value.trim() === spot.notes) {
                notes.discard()
                return
              }
              notes.settle()
              save({ notes: notes.value.trim() })
            }}
            rows={4}
            className="mt-1 w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none"
          />
        </div>

        <div>
          <p className="text-xs font-medium text-slate-500">Mi valoración</p>
          <div className="mt-1 flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((value) => {
              const filled = spot.personalRating !== null && value <= spot.personalRating
              return (
                <button
                  key={value}
                  type="button"
                  // Pulsar la estrella ya marcada la quita: asi se puede volver
                  // a "sin valorar" sin un control aparte.
                  onClick={() => {
                    save({ personalRating: spot.personalRating === value ? null : value })
                  }}
                  aria-label={`${String(value)} de 5`}
                  aria-pressed={filled}
                  className="rounded p-0.5 focus:ring-2 focus:ring-sky-500 focus:outline-none"
                >
                  <Star
                    aria-hidden
                    className={`size-5 ${filled ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
                  />
                </button>
              )
            })}
            {spot.personalRating !== null && (
              <span className="ml-1 text-sm text-slate-500">{spot.personalRating}/5</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              save({ visited: !spot.visited })
            }}
            aria-pressed={spot.visited}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
              spot.visited
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Check aria-hidden className="size-4" />
            {spot.visited ? 'Visitado' : 'Marcar visitado'}
          </button>

          {confirmingDelete ? (
            <span className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDelete}
                className="rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700"
              >
                Confirmar borrado
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmingDelete(false)
                }}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                setConfirmingDelete(true)
              }}
              className="flex items-center gap-2 rounded-lg border border-red-300 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              <Trash2 aria-hidden className="size-4" />
              Borrar
            </button>
          )}
        </div>

        {error !== null && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}
      </div>
    </section>
  )
}
