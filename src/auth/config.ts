/**
 * Configuracion de Supabase. Es opcional, al contrario que la de Google: sin ella
 * la app funciona en modo local y no ofrece iniciar sesion.
 */
export interface SupabaseConfig {
  url: string
  anonKey: string
}

export function readSupabaseConfig(): SupabaseConfig | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''
  if (url === '' && anonKey === '') {
    return null
  }
  // A medias o mal escrita tampoco debe impedir que la app arranque.
  if (anonKey === '' || !/^https?:\/\//u.test(url) || !URL.canParse(url)) {
    console.warn('Configuracion de Supabase incompleta: la app sigue en modo local.')
    return null
  }
  return { url, anonKey }
}
