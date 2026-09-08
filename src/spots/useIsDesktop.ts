/**
 * Si la pantalla es de escritorio, para elegir entre panel lateral y bottom
 * sheet.
 *
 * Se decide en JS y no solo con clases CSS porque los dos envases no son
 * intercambiables: renderizar ambos duplicaria la lista en el DOM, y con ella
 * las referencias que usa el scroll-hasta-el-elemento.
 */
import { useEffect, useState } from 'react'

/** Coincide con el breakpoint `sm` de Tailwind. */
const DESKTOP_QUERY = '(min-width: 640px)'

function matches(): boolean {
  // jsdom no implementa matchMedia; en ese caso se asume escritorio.
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true
  }
  return window.matchMedia(DESKTOP_QUERY).matches
}

export function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(matches)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }

    const query = window.matchMedia(DESKTOP_QUERY)
    const onChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches)
    }

    query.addEventListener('change', onChange)
    return () => {
      query.removeEventListener('change', onChange)
    }
  }, [])

  return isDesktop
}
