import { describe, expect, it } from 'vitest'

import {
  CATEGORY_ID_ATRACCION,
  CATEGORY_ID_BAR,
  CATEGORY_ID_CAFE,
  CATEGORY_ID_COMPRAS,
  CATEGORY_ID_DEPORTE,
  CATEGORY_ID_EDUCACION,
  CATEGORY_ID_HOTEL,
  CATEGORY_ID_NATURALEZA,
  CATEGORY_ID_OTRO,
  CATEGORY_ID_RESTAURANTE,
  CATEGORY_ID_TRANSPORTE,
} from '../db/seed'
import { DEFAULT_CATEGORIES } from '../db/seed'
import { PRIMARY_TYPE_TO_CATEGORY, categoryForPrimaryType } from './typeMapping'

describe('categoryForPrimaryType', () => {
  it('mapea un tipo de cada categoria', () => {
    expect(categoryForPrimaryType('restaurant')).toBe(CATEGORY_ID_RESTAURANTE)
    expect(categoryForPrimaryType('cafe')).toBe(CATEGORY_ID_CAFE)
    expect(categoryForPrimaryType('bar')).toBe(CATEGORY_ID_BAR)
    expect(categoryForPrimaryType('hotel')).toBe(CATEGORY_ID_HOTEL)
    expect(categoryForPrimaryType('museum')).toBe(CATEGORY_ID_ATRACCION)
    expect(categoryForPrimaryType('national_park')).toBe(CATEGORY_ID_NATURALEZA)
    expect(categoryForPrimaryType('shopping_mall')).toBe(CATEGORY_ID_COMPRAS)
    expect(categoryForPrimaryType('subway_station')).toBe(CATEGORY_ID_TRANSPORTE)
  })

  it('mapea los subtipos de restaurante por cocina', () => {
    expect(categoryForPrimaryType('malaysian_restaurant')).toBe(CATEGORY_ID_RESTAURANTE)
    expect(categoryForPrimaryType('sushi_restaurant')).toBe(CATEGORY_ID_RESTAURANTE)
  })

  it('cae en "Otro" con un tipo desconocido, nulo o ausente', () => {
    // Google define cientos de tipos y la tabla solo cubre los habituales.
    expect(categoryForPrimaryType('helicopter_tour_agency')).toBe(CATEGORY_ID_OTRO)
    expect(categoryForPrimaryType(null)).toBe(CATEGORY_ID_OTRO)
    expect(categoryForPrimaryType(undefined)).toBe(CATEGORY_ID_OTRO)
    expect(categoryForPrimaryType('')).toBe(CATEGORY_ID_OTRO)
  })

  it('no se deja engañar por las propiedades heredadas de Object', () => {
    // `PRIMARY_TYPE_TO_CATEGORY['constructor']` existe en la cadena de
    // prototipos; el resultado debe ser "Otro", no una funcion.
    expect(categoryForPrimaryType('constructor')).toBe(CATEGORY_ID_OTRO)
    expect(categoryForPrimaryType('toString')).toBe(CATEGORY_ID_OTRO)
  })
})

describe('PRIMARY_TYPE_TO_CATEGORY', () => {
  it('solo apunta a categorias que existen en la semilla', () => {
    const seeded = new Set(DEFAULT_CATEGORIES.map((category) => category.id))

    for (const [primaryType, categoryId] of Object.entries(PRIMARY_TYPE_TO_CATEGORY)) {
      expect(seeded, `"${primaryType}" apunta a una categoria inexistente`).toContain(categoryId)
    }
  })
})

/**
 * Escrita aparte y no derivada de la tabla: si se derivase, el test pasaria
 * aunque un tipo apuntase a la categoria equivocada.
 */
const EXPECTED: readonly (readonly [string, string, readonly string[]])[] = [
  [
    'Restaurante',
    CATEGORY_ID_RESTAURANTE,
    [
      'asian_restaurant',
      'asian_fusion_restaurant',
      'bangladeshi_restaurant',
      'barbecue_restaurant',
      'buffet_restaurant',
      'burmese_restaurant',
      'cafeteria',
      'cambodian_restaurant',
      'cantonese_restaurant',
      'chicken_restaurant',
      'chinese_noodle_restaurant',
      'dim_sum_restaurant',
      'diner',
      'dumpling_restaurant',
      'family_restaurant',
      'filipino_restaurant',
      'fine_dining_restaurant',
      'halal_restaurant',
      'hamburger_restaurant',
      'hot_pot_restaurant',
      'japanese_izakaya_restaurant',
      'korean_barbecue_restaurant',
      'lebanese_restaurant',
      'middle_eastern_restaurant',
      'noodle_shop',
      'north_indian_restaurant',
      'pakistani_restaurant',
      'sandwich_shop',
      'snack_bar',
      'south_indian_restaurant',
      'sri_lankan_restaurant',
      'steak_house',
      'taiwanese_restaurant',
      'turkish_restaurant',
      'vegan_restaurant',
      'western_restaurant',
    ],
  ],
  [
    'Cafe',
    CATEGORY_ID_CAFE,
    [
      'cake_shop',
      'cat_cafe',
      'coffee_roastery',
      'coffee_stand',
      'confectionery',
      'dessert_restaurant',
      'donut_shop',
      'juice_shop',
      'pastry_shop',
    ],
  ],
  [
    'Bar',
    CATEGORY_ID_BAR,
    [
      'beer_garden',
      'brewery',
      'cocktail_bar',
      'gastropub',
      'hookah_bar',
      'irish_pub',
      'live_music_venue',
      'lounge_bar',
      'sports_bar',
    ],
  ],
  [
    'Hotel',
    CATEGORY_ID_HOTEL,
    [
      'budget_japanese_inn',
      'campground',
      'cottage',
      'extended_stay_hotel',
      'farmstay',
      'inn',
      'japanese_inn',
      'private_guest_room',
    ],
  ],
  [
    'Atracción',
    CATEGORY_ID_ATRACCION,
    [
      'buddhist_temple',
      'shinto_shrine',
      'synagogue',
      'art_museum',
      'history_museum',
      'amphitheatre',
      'bridge',
      'castle',
      'concert_hall',
      'cultural_center',
      'cultural_landmark',
      'ferris_wheel',
      'fountain',
      'landmark',
      'opera_house',
      'performing_arts_theater',
      'planetarium',
      'plaza',
      'sculpture',
      'town_square',
      'visitor_center',
      'water_park',
    ],
  ],
  [
    'Naturaleza',
    CATEGORY_ID_NATURALEZA,
    [
      'city_park',
      'island',
      'lake',
      'mountain_peak',
      'natural_feature',
      'nature_preserve',
      'picnic_ground',
      'river',
      'scenic_spot',
      'wildlife_refuge',
      'woods',
    ],
  ],
  [
    'Compras',
    CATEGORY_ID_COMPRAS,
    [
      'asian_grocery_store',
      'cosmetics_store',
      'discount_store',
      'electronics_store',
      'farmers_market',
      'flea_market',
      'food_store',
      'general_store',
      'grocery_store',
      'hypermarket',
      'jewelry_store',
      'shoe_store',
      'sporting_goods_store',
      'sportswear_store',
      'tea_store',
      'thrift_store',
      'toy_store',
      'womens_clothing_store',
    ],
  ],
  [
    'Transporte',
    CATEGORY_ID_TRANSPORTE,
    [
      'bike_sharing_station',
      'ferry_service',
      'international_airport',
      'park_and_ride',
      'parking_garage',
      'parking_lot',
      'taxi_service',
      'train_ticket_office',
      'tram_stop',
      'transit_depot',
      'transit_stop',
    ],
  ],
  [
    'Educación',
    CATEGORY_ID_EDUCACION,
    [
      'academic_department',
      'educational_institution',
      'library',
      'preschool',
      'primary_school',
      'research_institute',
      'school',
      'secondary_school',
      'university',
    ],
  ],
  [
    'Deporte',
    CATEGORY_ID_DEPORTE,
    [
      'adventure_sports_center',
      'arena',
      'athletic_field',
      'cycling_park',
      'fitness_center',
      'golf_course',
      'gym',
      'ice_skating_rink',
      'indoor_golf_course',
      'race_course',
      'skateboard_park',
      'ski_resort',
      'sports_activity_location',
      'sports_club',
      'sports_coaching',
      'sports_complex',
      'sports_school',
      'stadium',
      'swimming_pool',
      'tennis_court',
      'yoga_studio',
    ],
  ],
]

describe.each(EXPECTED)('tipos que van a %s', (_label, categoryId, types) => {
  it.each(types)('%s', (primaryType) => {
    // Se mira tambien la tabla: "Otro" es lo que sale cuando falta un tipo.
    expect(Object.hasOwn(PRIMARY_TYPE_TO_CATEGORY, primaryType)).toBe(true)
    expect(categoryForPrimaryType(primaryType)).toBe(categoryId)
  })
})
