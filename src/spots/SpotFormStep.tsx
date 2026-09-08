/**
 * Segundo paso del alta: mis datos sobre el sitio ya resuelto.
 *
 * SOBRE EL CAMPO NOMBRE, que no es un detalle de UX:
 *
 * El input arranca VACIO. El nombre que devuelve Google se muestra al lado como
 * sugerencia, con un boton para copiarlo, pero nunca se escribe solo en el
 * campo. Esta en la seccion "Decisiones y desviaciones conocidas" de DECISIONS.md:
 * `name` es una desviacion consciente de la regla de no persistir contenido de
 * Places, y la mitigacion acordada es exactamente esta, que el valor no se
 * guarde nunca de forma invisible. Si alguien "arregla" esto rellenando el
 * campo por defecto, rompe la mitigacion.
 */
import { LoaderCircle, Sparkles } from 'lucide-react'
import { useState } from 'react'

import { useCategories } from '../db/hooks'
import type { ResolvedPlace } from '../places/client'
import { categoryForPrimaryType } from '../places/typeMapping'

export interface SpotFormValues {
  name: string
  categoryId: string
  tags: string[]
  notes: string
}

interface SpotFormStepProps {
  place: ResolvedPlace
  onSave: (values: SpotFormValues) => Promise<void>
  onBack: () => void
}

/** "playa, atardecer" -> ["playa", "atardecer"] */
function parseTags(raw: string): string[] {
  return raw
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag !== '')
}

export function SpotFormStep({ place, onSave, onBack }: SpotFormStepProps) {
  const categories = useCategories()

  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState(() => categoryForPrimaryType(place.primaryType))
  const [rawTags, setRawTags] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const trimmedName = name.trim()
  const canSave = trimmedName !== '' && !saving

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!canSave) {
      return
    }

    setSaving(true)
    setError(null)

    onSave({ name: trimmedName, categoryId, tags: parseTags(rawTags), notes: notes.trim() }).catch(
      (cause: unknown) => {
        setSaving(false)
        setError(cause instanceof Error ? cause.message : 'No se ha podido guardar el spot.')
      },
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4"
    >
      <div>
        <label htmlFor="spot-name" className="block text-sm font-medium text-slate-700">
          Nombre
        </label>
        <input
          id="spot-name"
          type="text"
          value={name}
          onChange={(event) => {
            setName(event.target.value)
          }}
          required
          autoFocus
          placeholder="Cómo quieres llamarlo"
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none"
        />

        {place.googleName !== '' && (
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2 text-sm">
            <Sparkles aria-hidden className="size-4 shrink-0 text-slate-400" />
            <span className="text-slate-500">Google lo llama</span>
            <span className="font-medium text-slate-800">{place.googleName}</span>
            <button
              type="button"
              onClick={() => {
                setName(place.googleName)
              }}
              className="ml-auto rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Usar este nombre
            </button>
          </div>
        )}
      </div>

      <div>
        <label htmlFor="spot-category" className="block text-sm font-medium text-slate-700">
          Categoría
        </label>
        <select
          id="spot-category"
          value={categoryId}
          onChange={(event) => {
            setCategoryId(event.target.value)
          }}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none"
        >
          {(categories ?? []).map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="spot-tags" className="block text-sm font-medium text-slate-700">
          Etiquetas
        </label>
        <input
          id="spot-tags"
          type="text"
          value={rawTags}
          onChange={(event) => {
            setRawTags(event.target.value)
          }}
          placeholder="separadas, por, comas"
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="spot-notes" className="block text-sm font-medium text-slate-700">
          Notas
        </label>
        <textarea
          id="spot-notes"
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value)
          }}
          rows={4}
          placeholder="Lo que quieras recordar de este sitio"
          className="mt-1 w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none"
        />
      </div>

      {error !== null && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <div className="mt-auto flex gap-2 pt-2">
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Atrás
        </button>
        <button
          type="submit"
          disabled={!canSave}
          className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {saving && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
          Guardar spot
        </button>
      </div>
    </form>
  )
}
