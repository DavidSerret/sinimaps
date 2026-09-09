/**
 * Lectura y escritura de los filtros en la URL.
 *
 * Lo que mas importa aqui es que un enlace con basura no rompa nada: la app se
 * abre con lo que se pueda entender y descarta el resto en silencio.
 */
import { describe, expect, it } from 'vitest'

import {
  EMPTY_FILTERS,
  filtersToParams,
  hasActiveFilters,
  parseFilters,
  toListSpotsFilters,
} from './filters'

function parse(query: string, known?: ReadonlySet<string>) {
  return parseFilters(new URLSearchParams(query), known)
}

describe('parseFilters', () => {
  it('lee todos los parámetros', () => {
    const filters = parse('q=petronas&cat=a,b&tag=vistas,barato&v=si')

    expect(filters).toEqual({
      search: 'petronas',
      categoryIds: ['a', 'b'],
      tags: ['vistas', 'barato'],
      visited: 'visited',
    })
  })

  it('sin parámetros devuelve el filtro vacío', () => {
    expect(parse('')).toEqual(EMPTY_FILTERS)
  })

  it('entiende los dos estados', () => {
    expect(parse('v=si').visited).toBe('visited')
    expect(parse('v=no').visited).toBe('pending')
  })
})

describe('parseFilters con valores inválidos', () => {
  it('ignora un estado que no existe en vez de romper', () => {
    expect(parse('v=quiza').visited).toBe('all')
    expect(parse('v=').visited).toBe('all')
  })

  it('descarta las categorías que ya no existen', () => {
    const known = new Set(['viva'])

    expect(parse('cat=viva,borrada', known).categoryIds).toEqual(['viva'])
    expect(parse('cat=borrada', known).categoryIds).toEqual([])
  })

  it('no valida categorías mientras no han cargado', () => {
    // Si se filtrasen ahora, un enlace recién abierto perdería el filtro antes
    // de que llegue la lista de categorías.
    expect(parse('cat=a,b').categoryIds).toEqual(['a', 'b'])
  })

  it('limpia listas con huecos, espacios y repetidos', () => {
    expect(parse('tag=,vistas,,%20barato%20,vistas').tags).toEqual(['vistas', 'barato'])
    expect(parse('cat=,,').categoryIds).toEqual([])
  })

  it('recorta el texto de búsqueda', () => {
    expect(parse('q=%20%20cafe%20%20').search).toBe('cafe')
  })

  it('sobrevive a parámetros desconocidos', () => {
    const filters = parse('inventado=1&q=hola&otro=x')

    expect(filters.search).toBe('hola')
    expect(filters.visited).toBe('all')
  })
})

describe('filtersToParams', () => {
  it('omite lo que está vacío', () => {
    expect(filtersToParams(EMPTY_FILTERS).toString()).toBe('')
  })

  it('escribe solo lo activo', () => {
    const params = filtersToParams({
      search: 'cafe',
      categoryIds: ['a'],
      tags: [],
      visited: 'pending',
    })

    expect(params.get('q')).toBe('cafe')
    expect(params.get('cat')).toBe('a')
    expect(params.get('tag')).toBeNull()
    expect(params.get('v')).toBe('no')
  })

  it('da la vuelta completa sin perder nada', () => {
    const original = {
      search: 'batu caves',
      categoryIds: ['a', 'b'],
      tags: ['vistas', 'barato'],
      visited: 'visited' as const,
    }

    expect(parseFilters(filtersToParams(original))).toEqual(original)
  })
})

describe('hasActiveFilters', () => {
  it('distingue el filtro vacío de cualquier otro', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, search: 'x' })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, categoryIds: ['a'] })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, tags: ['x'] })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, visited: 'pending' })).toBe(true)
  })
})

describe('toListSpotsFilters', () => {
  it('no manda campos vacíos al repositorio', () => {
    expect(toListSpotsFilters(EMPTY_FILTERS)).toEqual({})
  })

  it('traduce el estado a booleano', () => {
    expect(toListSpotsFilters({ ...EMPTY_FILTERS, visited: 'visited' }).visited).toBe(true)
    expect(toListSpotsFilters({ ...EMPTY_FILTERS, visited: 'pending' }).visited).toBe(false)
    expect(toListSpotsFilters(EMPTY_FILTERS).visited).toBeUndefined()
  })
})
