/** Cliente de Google Places. Ningun componente llama a la API directamente. */
export { PlacesError, createSearchSession } from './client'
export type { PlaceSuggestion, PlacesErrorKind, PlacesSearchSession, ResolvedPlace } from './client'
export { useSearchSessionFactory } from './hooks'
export { PRIMARY_TYPE_TO_CATEGORY, categoryForPrimaryType } from './typeMapping'
