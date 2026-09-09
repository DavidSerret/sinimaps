/** Cliente de Google Places. Ningun componente llama a la API directamente. */
export {
  MAX_PHOTOS,
  PHOTO_FULL_WIDTH,
  PHOTO_THUMBNAIL_WIDTH,
  PlacesError,
  createSearchSession,
  fetchPlaceDetails,
} from './client'
export type {
  OpeningPeriod,
  PlaceAttribution,
  PlaceDetails,
  PlacePhoto,
  PlaceSuggestion,
  PlacesErrorKind,
  PlacesSearchSession,
  ResolvedPlace,
} from './client'
export {
  clearCachedDetails,
  clearDetailsCache,
  getCachedDetails,
  setCachedDetails,
} from './detailsCache'
export { getOrFetchDetails } from './detailsCache'
export { isOpenAt } from './openingHours'
export { useSearchSessionFactory, usePlaceDetailsFetcher } from './hooks'
export { PRIMARY_TYPE_TO_CATEGORY, categoryForPrimaryType } from './typeMapping'
