/**
 * Tipos de dominio de SiniMaps: lo que devuelven y aceptan los repositorios.
 *
 * Ojo: no coinciden exactamente con lo que se guarda en IndexedDB (ver
 * `rows.ts`). El dominio usa `boolean` y `null`; el disco usa `0 | 1` y un
 * centinela numerico, porque IndexedDB no sabe indexar ni booleanos ni `null`.
 */

/** UUID v4 generado en cliente con `crypto.randomUUID()`. */
export type Uuid = string

/** Instante en milisegundos desde el epoch, siempre UTC. */
export type Timestamp = number

/**
 * Campos comunes a todas las entidades.
 *
 * Son los que necesita la sincronizacion:
 * id global estable, marcas de tiempo y borrado logico.
 */
export interface Syncable {
  id: Uuid
  createdAt: Timestamp
  updatedAt: Timestamp
  /** `null` mientras el registro este vivo. Nunca se hace borrado fisico. */
  deletedAt: Timestamp | null
}

/**
 * Un lugar guardado.
 *
 * RESTRICCION LEGAL (DECISIONS.md): de Google Places aqui solo viven
 * `googlePlaceId` y el par `lat`/`lng` con su `coordsFetchedAt`. El resto de
 * campos son contenido del usuario. `name`, `city` y `country` son SU copia
 * editable: se rellenan con lo que el escriba, nunca copiando la respuesta de
 * Place Details. Nombre oficial, direccion, fotos, horarios y valoraciones de
 * Google se piden en vivo al renderizar y no se guardan jamas.
 */
export interface Spot extends Syncable {
  googlePlaceId: string
  lat: number
  lng: number
  /** Cuando se obtuvieron las coordenadas. Caducan a los 30 dias. */
  coordsFetchedAt: Timestamp
  /**
   * Cuando se comprobo que Google ya no reconoce `googlePlaceId`, o `null`.
   *
   * No es contenido de Places: es una anotacion propia sobre un identificador
   * que ha dejado de resolver. Se borra sola si el sitio vuelve a responder.
   */
  placeMissingSince: Timestamp | null
  /**
   * Reloj de `lat`, `lng`, `coordsFetchedAt` y `placeMissingSince`, aparte de
   * `updatedAt`: el refresco automatico se propaga sin ganarle a lo que edito yo.
   */
  coordsUpdatedAt: Timestamp
  /** Copia editable del usuario, no el nombre devuelto por Places. */
  name: string
  categoryId: Uuid
  tags: string[]
  notes: string
  /** Valoracion propia de 0 a 5. `null` si aun no la ha puntuado. */
  personalRating: number | null
  visited: boolean
  /**
   * Ciudad. NO se rellena nunca con lo que devuelva Place Details.
   *
   * Su origen previsto es el reverse geocoding de Nominatim (OpenStreetMap),
   * cuyos datos son ODbL y si pueden almacenarse citando la fuente. Mientras
   * no exista esa integracion, lo escribe el usuario. Copiar aqui los address
   * components de Google incumpliria la restriccion de DECISIONS.md.
   */
  city: string
  /**
   * Pais. Mismo criterio que `city`: Nominatim (ODbL, almacenable con
   * atribucion) o entrada manual, nunca Place Details.
   */
  country: string
}

export interface Category extends Syncable {
  label: string
  /** Color en hexadecimal, por ejemplo `#ef4444`. */
  color: string
  /** Nombre del icono de lucide-react, por ejemplo `Utensils`. */
  icon: string
  sortOrder: number
}

/** Foto tomada por el usuario. Nunca fotos de Google Places. */
export interface Photo extends Syncable {
  spotId: Uuid
  blob: Blob
  caption: string
}

export interface Trip extends Syncable {
  title: string
  /** `null` mientras el viaje no tenga fechas cerradas. */
  startDate: Timestamp | null
  endDate: Timestamp | null
  notes: string
}

export interface TripStop extends Syncable {
  tripId: Uuid
  spotId: Uuid
  /** Dia del viaje, empezando en 0. */
  dayIndex: number
  /** Orden dentro del dia. */
  sortOrder: number
  /** Hora local en formato `HH:mm`, o `null` si no esta fijada. */
  arrivalTime: string | null
  notes: string
}
