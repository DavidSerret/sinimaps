/**
 * Traduccion del `primaryType` de Google a las categorias de SiniMaps.
 *
 * Solo sirve para PRESELECCIONAR la categoria en el formulario de alta; el
 * usuario puede cambiarla antes de guardar. Lo que se persiste es su eleccion,
 * no la clasificacion de Google.
 *
 * La tabla esta pensada para ampliarse a mano. Google define cientos de tipos
 * y muchos son subtipos muy finos (`italian_restaurant`, `sushi_restaurant`),
 * asi que aqui estan los habituales y el resto cae en "Otro". Si al usar la app
 * un tipo aparece repetidamente en "Otro", se anade su linea y listo.
 *
 * Referencia de tipos:
 * https://developers.google.com/maps/documentation/places/web-service/place-types
 */
import {
  CATEGORY_ID_ATRACCION,
  CATEGORY_ID_BAR,
  CATEGORY_ID_CAFE,
  CATEGORY_ID_COMPRAS,
  CATEGORY_ID_HOTEL,
  CATEGORY_ID_NATURALEZA,
  CATEGORY_ID_OTRO,
  CATEGORY_ID_RESTAURANTE,
  CATEGORY_ID_TRANSPORTE,
} from '../db/seed'
import type { Uuid } from '../db/types'

export const PRIMARY_TYPE_TO_CATEGORY: Readonly<Record<string, Uuid>> = {
  // Restaurantes, incluidos los subtipos por cocina mas frecuentes.
  restaurant: CATEGORY_ID_RESTAURANTE,
  american_restaurant: CATEGORY_ID_RESTAURANTE,
  brunch_restaurant: CATEGORY_ID_RESTAURANTE,
  breakfast_restaurant: CATEGORY_ID_RESTAURANTE,
  chinese_restaurant: CATEGORY_ID_RESTAURANTE,
  fast_food_restaurant: CATEGORY_ID_RESTAURANTE,
  french_restaurant: CATEGORY_ID_RESTAURANTE,
  indian_restaurant: CATEGORY_ID_RESTAURANTE,
  indonesian_restaurant: CATEGORY_ID_RESTAURANTE,
  italian_restaurant: CATEGORY_ID_RESTAURANTE,
  japanese_restaurant: CATEGORY_ID_RESTAURANTE,
  korean_restaurant: CATEGORY_ID_RESTAURANTE,
  malaysian_restaurant: CATEGORY_ID_RESTAURANTE,
  mexican_restaurant: CATEGORY_ID_RESTAURANTE,
  pizza_restaurant: CATEGORY_ID_RESTAURANTE,
  ramen_restaurant: CATEGORY_ID_RESTAURANTE,
  seafood_restaurant: CATEGORY_ID_RESTAURANTE,
  spanish_restaurant: CATEGORY_ID_RESTAURANTE,
  sushi_restaurant: CATEGORY_ID_RESTAURANTE,
  thai_restaurant: CATEGORY_ID_RESTAURANTE,
  vegetarian_restaurant: CATEGORY_ID_RESTAURANTE,
  vietnamese_restaurant: CATEGORY_ID_RESTAURANTE,
  meal_takeaway: CATEGORY_ID_RESTAURANTE,
  meal_delivery: CATEGORY_ID_RESTAURANTE,
  food_court: CATEGORY_ID_RESTAURANTE,

  // Cafeterias y postres.
  cafe: CATEGORY_ID_CAFE,
  coffee_shop: CATEGORY_ID_CAFE,
  bakery: CATEGORY_ID_CAFE,
  dessert_shop: CATEGORY_ID_CAFE,
  ice_cream_shop: CATEGORY_ID_CAFE,
  tea_house: CATEGORY_ID_CAFE,

  // Copas y vida nocturna.
  bar: CATEGORY_ID_BAR,
  pub: CATEGORY_ID_BAR,
  wine_bar: CATEGORY_ID_BAR,
  night_club: CATEGORY_ID_BAR,
  bar_and_grill: CATEGORY_ID_BAR,

  // Alojamiento.
  hotel: CATEGORY_ID_HOTEL,
  lodging: CATEGORY_ID_HOTEL,
  hostel: CATEGORY_ID_HOTEL,
  guest_house: CATEGORY_ID_HOTEL,
  motel: CATEGORY_ID_HOTEL,
  resort_hotel: CATEGORY_ID_HOTEL,
  bed_and_breakfast: CATEGORY_ID_HOTEL,

  // Atracciones, cultura y monumentos.
  tourist_attraction: CATEGORY_ID_ATRACCION,
  museum: CATEGORY_ID_ATRACCION,
  art_gallery: CATEGORY_ID_ATRACCION,
  historical_landmark: CATEGORY_ID_ATRACCION,
  historical_place: CATEGORY_ID_ATRACCION,
  monument: CATEGORY_ID_ATRACCION,
  observation_deck: CATEGORY_ID_ATRACCION,
  place_of_worship: CATEGORY_ID_ATRACCION,
  hindu_temple: CATEGORY_ID_ATRACCION,
  mosque: CATEGORY_ID_ATRACCION,
  church: CATEGORY_ID_ATRACCION,
  amusement_park: CATEGORY_ID_ATRACCION,
  aquarium: CATEGORY_ID_ATRACCION,
  zoo: CATEGORY_ID_ATRACCION,

  // Naturaleza y aire libre.
  park: CATEGORY_ID_NATURALEZA,
  national_park: CATEGORY_ID_NATURALEZA,
  state_park: CATEGORY_ID_NATURALEZA,
  botanical_garden: CATEGORY_ID_NATURALEZA,
  garden: CATEGORY_ID_NATURALEZA,
  beach: CATEGORY_ID_NATURALEZA,
  hiking_area: CATEGORY_ID_NATURALEZA,
  wildlife_park: CATEGORY_ID_NATURALEZA,

  // Compras.
  shopping_mall: CATEGORY_ID_COMPRAS,
  store: CATEGORY_ID_COMPRAS,
  clothing_store: CATEGORY_ID_COMPRAS,
  book_store: CATEGORY_ID_COMPRAS,
  convenience_store: CATEGORY_ID_COMPRAS,
  department_store: CATEGORY_ID_COMPRAS,
  supermarket: CATEGORY_ID_COMPRAS,
  market: CATEGORY_ID_COMPRAS,
  gift_shop: CATEGORY_ID_COMPRAS,

  // Transporte.
  airport: CATEGORY_ID_TRANSPORTE,
  bus_station: CATEGORY_ID_TRANSPORTE,
  bus_stop: CATEGORY_ID_TRANSPORTE,
  train_station: CATEGORY_ID_TRANSPORTE,
  subway_station: CATEGORY_ID_TRANSPORTE,
  light_rail_station: CATEGORY_ID_TRANSPORTE,
  transit_station: CATEGORY_ID_TRANSPORTE,
  taxi_stand: CATEGORY_ID_TRANSPORTE,
  ferry_terminal: CATEGORY_ID_TRANSPORTE,
  parking: CATEGORY_ID_TRANSPORTE,
}

/**
 * Categoria preseleccionada para un `primaryType`.
 *
 * Cae en "Otro" si el tipo no esta en la tabla, si Google no devuelve tipo, o
 * si el spot se crea sin pasar por Places.
 */
export function categoryForPrimaryType(primaryType: string | null | undefined): Uuid {
  if (primaryType === null || primaryType === undefined) {
    return CATEGORY_ID_OTRO
  }

  // `Object.hasOwn` y no un acceso directo: con `PRIMARY_TYPE_TO_CATEGORY[x]`,
  // un tipo llamado "constructor" o "toString" devolveria algo heredado de la
  // cadena de prototipos, que ni es undefined ni es una categoria.
  if (!Object.hasOwn(PRIMARY_TYPE_TO_CATEGORY, primaryType)) {
    return CATEGORY_ID_OTRO
  }

  return PRIMARY_TYPE_TO_CATEGORY[primaryType] ?? CATEGORY_ID_OTRO
}
