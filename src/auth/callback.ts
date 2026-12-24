/** Lo que trae la direccion al volver de Google, o del correo de recuperacion. */
export type AuthCallback = { kind: 'code'; code: string } | { kind: 'error'; errorCode: string }

const AUTH_PARAMS = ['code', 'error', 'error_code', 'error_description', 'sb']

/**
 * Lee la respuesta de Supabase y la quita de la direccion.
 *
 * Hay que llamarla antes de montar el router: los filtros tambien viven en la
 * query string, y al cambiarlos arrastrarian un codigo ya gastado.
 */
export function takeAuthCallback(): AuthCallback | null {
  const url = new URL(window.location.href)
  const fragment = new URLSearchParams(url.hash.slice(1))
  const code = url.searchParams.get('code')
  // Los errores llegan en la query, en el fragmento o en los dos sitios.
  const errorCode =
    url.searchParams.get('error_code') ??
    fragment.get('error_code') ??
    url.searchParams.get('error') ??
    fragment.get('error')

  if (code === null && errorCode === null) {
    return null
  }

  for (const name of AUTH_PARAMS) {
    url.searchParams.delete(name)
  }
  url.hash = ''
  window.history.replaceState(window.history.state, '', url)

  return errorCode !== null ? { kind: 'error', errorCode } : { kind: 'code', code: code ?? '' }
}
