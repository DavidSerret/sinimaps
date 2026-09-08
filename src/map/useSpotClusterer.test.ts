/**
 * El hook del clusterer, con Google Maps mockeado.
 *
 * Renderizar el mapa de verdad no aporta: lo que puede romperse aqui es el
 * ciclo de vida. Los dos fallos que se vigilan son recrear el clusterer cuando
 * solo han cambiado los marcadores (deja marcadores fantasma en el mapa) y no
 * limpiarlo al desmontar (los deja para siempre).
 */
import type { Marker } from '@googlemaps/markerclusterer'
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useSpotClusterer } from './useSpotClusterer'

const instances = vi.hoisted(
  () =>
    [] as {
      addMarkers: ReturnType<typeof vi.fn>
      clearMarkers: ReturnType<typeof vi.fn>
      setMap: ReturnType<typeof vi.fn>
    }[],
)

vi.mock('@googlemaps/markerclusterer', () => ({
  // Funcion normal y no flecha: el hook la invoca con `new`, y una flecha no
  // puede ser constructor. Devolver un objeto sustituye a `this`.
  MarkerClusterer: vi.fn(function fakeClusterer() {
    const instance = {
      addMarkers: vi.fn(),
      clearMarkers: vi.fn(),
      setMap: vi.fn(),
    }
    instances.push(instance)
    return instance
  }),
}))

/** Un mapa de mentira: al hook solo le importa que no sea null. */
const fakeMap = {} as google.maps.Map

function marker(id: string): Marker {
  return { id } as unknown as Marker
}

function latest() {
  const instance = instances.at(-1)
  if (instance === undefined) {
    throw new Error('No se ha creado ningun clusterer')
  }
  return instance
}

beforeEach(() => {
  instances.length = 0
})

describe('useSpotClusterer', () => {
  it('no crea nada mientras el mapa no existe', () => {
    renderHook(() => {
      useSpotClusterer(null, [])
    })

    expect(instances).toHaveLength(0)
  })

  it('crea un clusterer cuando llega el mapa y le pasa los marcadores', () => {
    const markers = [marker('a'), marker('b')]

    renderHook(() => {
      useSpotClusterer(fakeMap, markers)
    })

    expect(instances).toHaveLength(1)
    expect(latest().addMarkers).toHaveBeenCalledWith(markers)
  })

  it('NO recrea el clusterer cuando solo cambian los marcadores', () => {
    const first = [marker('a')]
    const second = [marker('a'), marker('b')]

    const { rerender } = renderHook(
      ({ markers }: { markers: Marker[] }) => {
        useSpotClusterer(fakeMap, markers)
      },
      { initialProps: { markers: first } },
    )

    expect(instances).toHaveLength(1)

    rerender({ markers: second })

    // Misma instancia: recrearla dejaria los marcadores viejos en el mapa.
    expect(instances).toHaveLength(1)
    // Y se resincroniza limpiando antes de anadir.
    expect(latest().clearMarkers).toHaveBeenCalled()
    expect(latest().addMarkers).toHaveBeenLastCalledWith(second)
  })

  it('no recrea nada si se vuelve a renderizar con los mismos marcadores', () => {
    const markers = [marker('a')]

    const { rerender } = renderHook(() => {
      useSpotClusterer(fakeMap, markers)
    })
    rerender()
    rerender()

    expect(instances).toHaveLength(1)
    expect(latest().addMarkers).toHaveBeenCalledTimes(1)
  })

  it('limpia y se suelta del mapa al desmontar', () => {
    const { unmount } = renderHook(() => {
      useSpotClusterer(fakeMap, [marker('a')])
    })

    const instance = latest()
    unmount()

    expect(instance.clearMarkers).toHaveBeenCalled()
    expect(instance.setMap).toHaveBeenCalledWith(null)
  })

  it('con la lista vacia limpia pero no anade', () => {
    renderHook(() => {
      useSpotClusterer(fakeMap, [])
    })

    expect(latest().clearMarkers).toHaveBeenCalled()
    expect(latest().addMarkers).not.toHaveBeenCalled()
  })
})
