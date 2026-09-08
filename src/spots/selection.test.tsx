/**
 * La logica de seleccion, sin mapa ni Google de por medio.
 *
 * Lo que se comprueba aqui es que hay UNA sola fuente de verdad y que el
 * origen de la seleccion se conserva: de el dependen el vuelo del mapa y el
 * scroll de la lista, y confundirlos produce los saltos molestos.
 */
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { SpotSelectionProvider } from './SpotSelectionProvider'
import { nextSelection, useSpotSelection } from './selectionContext'

function renderSelection() {
  return renderHook(() => useSpotSelection(), { wrapper: SpotSelectionProvider })
}

describe('nextSelection', () => {
  it('guarda el spot y el origen', () => {
    const selection = nextSelection(null, 'spot-1', 'list')

    expect(selection.spotId).toBe('spot-1')
    expect(selection.origin).toBe('list')
  })

  it('incrementa el nonce para que repetir el mismo spot vuelva a disparar', () => {
    const first = nextSelection(null, 'spot-1', 'list')
    const second = nextSelection(first, 'spot-1', 'list')

    expect(second.spotId).toBe(first.spotId)
    expect(second.nonce).toBeGreaterThan(first.nonce)
  })
})

describe('useSpotSelection', () => {
  it('arranca sin seleccion ni hover', () => {
    const { result } = renderSelection()

    expect(result.current.selection).toBeNull()
    expect(result.current.hoveredSpotId).toBeNull()
  })

  it('distingue seleccionar desde la lista y desde el mapa', () => {
    const { result } = renderSelection()

    act(() => {
      result.current.selectFromList('spot-1')
    })
    expect(result.current.selection?.spotId).toBe('spot-1')
    expect(result.current.selection?.origin).toBe('list')

    act(() => {
      result.current.selectFromMap('spot-2')
    })
    expect(result.current.selection?.spotId).toBe('spot-2')
    expect(result.current.selection?.origin).toBe('map')
  })

  it('cambia el nonce al reseleccionar el mismo spot', () => {
    const { result } = renderSelection()

    act(() => {
      result.current.selectFromList('spot-1')
    })
    const firstNonce = result.current.selection?.nonce

    act(() => {
      result.current.selectFromList('spot-1')
    })

    expect(result.current.selection?.nonce).not.toBe(firstNonce)
  })

  it('mantiene hover y seleccion como cosas independientes', () => {
    const { result } = renderSelection()

    act(() => {
      result.current.selectFromList('spot-1')
      result.current.setHoveredSpotId('spot-2')
    })

    expect(result.current.selection?.spotId).toBe('spot-1')
    expect(result.current.hoveredSpotId).toBe('spot-2')

    act(() => {
      result.current.setHoveredSpotId(null)
    })

    expect(result.current.hoveredSpotId).toBeNull()
    expect(result.current.selection?.spotId).toBe('spot-1')
  })

  it('limpia la seleccion', () => {
    const { result } = renderSelection()

    act(() => {
      result.current.selectFromMap('spot-1')
    })
    act(() => {
      result.current.clearSelection()
    })

    expect(result.current.selection).toBeNull()
  })

  it('falla claro si se usa fuera del provider', () => {
    expect(() => renderHook(() => useSpotSelection())).toThrow(/SpotSelectionProvider/u)
  })
})
