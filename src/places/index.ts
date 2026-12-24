/** Cliente de Google Places. Ningun componente llama a la API directamente. */
export {
  MAX_PHOTOS,
  PHOTO_FULL_WIDTH,
  PHOTO_THUMBNAIL_WIDTH,
  PlacesError,
  createSearchSession,
  fetchPlaceCandidate,
  fetchPlaceDetails,
  fetchPlaceLocation,
  isServiceWideError,
  searchPlacesByText,
} from './client'
export type {
  OpeningPeriod,
  PlaceAttribution,
  PlaceCandidate,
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
export { CoordsSweeper } from './CoordsSweeper'
export { sweepStaleCoords } from './coordsSweep'
export type { FetchLocation, SweepOptions, SweepResult } from './coordsSweep'
export {
  usePlaceCandidateFetcher,
  usePlaceDetailsFetcher,
  usePlaceLocationFetcher,
  useSearchSessionFactory,
  useTextSearcher,
} from './hooks'
export { PRIMARY_TYPE_TO_CATEGORY, categoryForPrimaryType } from './typeMapping'
