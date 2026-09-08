import { describe, expect, it } from 'vitest'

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
