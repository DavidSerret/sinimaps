/** Confirmacion de lo guardado al terminar una importacion. */
export function SavedNotice({ count }: { count: number | null }) {
  if (count === null) {
    return null
  }
  return (
    <p role="status" className="shrink-0 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
      {count === 1 ? '1 spot guardado.' : `${String(count)} spots guardados.`}
    </p>
  )
}
