/**
 * Retrasa la propagacion de un valor que cambia deprisa.
 *
 * Se usa para el texto de busqueda. `listSpots` estrecha por indice pero
 * resuelve el resto en memoria, asi que una consulta por tecla pulsada se nota
 * en cuanto hay unos cuantos cientos de spots. Con el retraso, teclear
 * "petronas" lanza una consulta en vez de ocho.
 */
import { useEffect, useState } from 'react'

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value)
    }, delayMs)

    return () => {
      window.clearTimeout(timer)
    }
  }, [value, delayMs])

  return debounced
}
