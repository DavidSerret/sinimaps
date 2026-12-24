/**
 * Los filtros de punta a punta: URL, consulta y UI.
 *
 * Todo contra IndexedDB de verdad (fake-indexeddb). Aqui no se mockea Places
 * porque este paso no lo toca: si algun dia aparece una llamada, el test se
 * quedara igual de verde y habra que mirarlo a mano.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '../db/client'
import { createSpot, updateSpot } from '../db/repositories/spots'
import { CATEGORY_ID_CAFE, CATEGORY_ID_RESTAURANTE } from '../db/seed'
import { FilteredSpotsProvider } from './FilteredSpotsProvider'
import { SpotSelectionProvider } from './SpotSelectionProvider'
import { SpotsPanel } from './SpotsPanel'
import { useSpotSelection } from './selectionContext'

/**
 * Lo ultimo observado. Se escribe desde un efecto y no durante el render:
 * reasignar durante el render es un efecto secundario y React lo prohibe.
 */
const spy = { search: '', selection: null as string | null }

/** Espia la URL y la seleccion sin pintar nada relevante. */
function Probe() {
  const search = useLocation().search
  const { selection, selectFromList } = useSpotSelection()

  useEffect(() => {
    spy.search = search
    spy.selection = selection?.spotId ?? null
  })

  return (
    <button
      type="button"
      onClick={() => {
        const target = (globalThis as { __spotToSelect?: string }).__spotToSelect
        if (target !== undefined) {
          selectFromList(target)
        }
      }}
    >
      seleccionar spot
    </button>
  )
}

function renderPanel(url = '/') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <SpotSelectionProvider>
        <FilteredSpotsProvider>
          <SpotsPanel
            onAddSpot={vi.fn()}
            onOpenAccount={vi.fn()}
            snap="half"
            onSnapChange={vi.fn()}
          />
          <Probe />
        </FilteredSpotsProvider>
      </SpotSelectionProvider>
    </MemoryRouter>,
  )
}

async function seedSpot(options: {
  name: string
  categoryId?: string
  tags?: string[]
  notes?: string
  visited?: boolean
}) {
  const spot = await createSpot({
    googlePlaceId: `place-${options.name}`,
    lat: 3.14,
    lng: 101.68,
    name: options.name,
    categoryId: options.categoryId ?? CATEGORY_ID_RESTAURANTE,
    tags: options.tags ?? [],
    notes: options.notes ?? '',
  })
  if (options.visited === true) {
    await updateSpot(spot.id, { visited: true })
  }
  return spot
}

/** El contador "N de M spots". */
async function counter(): Promise<string> {
  const found = await screen.findByText(/de \d+ spots$/)
  return found.textContent ?? ''
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  spy.search = ''
  spy.selection = null
  delete (globalThis as { __spotToSelect?: string }).__spotToSelect
})

describe('filtro por etiquetas (AND)', () => {
  it('cada etiqueta añadida estrecha el resultado', async () => {
    await seedSpot({ name: 'Con las dos', tags: ['vistas', 'barato'] })
    await seedSpot({ name: 'Solo vistas', tags: ['vistas'] })

    renderPanel()
    expect(await counter()).toBe('2 de 2 spots')

    fireEvent.click(await screen.findByRole('button', { name: 'vistas' }))
    await waitFor(async () => {
      expect(await counter()).toBe('2 de 2 spots')
    })

    // Anadir la segunda etiqueta debe QUITAR el que solo tiene una.
    fireEvent.click(screen.getByRole('button', { name: 'barato' }))
    await waitFor(async () => {
      expect(await counter()).toBe('1 de 2 spots')
    })
    expect(screen.getByText('Con las dos')).toBeDefined()
    expect(screen.queryByText('Solo vistas')).toBeNull()
  })

  it('las opciones salen de las etiquetas realmente usadas', async () => {
    await seedSpot({ name: 'Uno', tags: ['imprescindible'] })

    renderPanel()

    expect(await screen.findByRole('button', { name: 'imprescindible' })).toBeDefined()
    expect(screen.queryByRole('button', { name: 'inventada' })).toBeNull()
  })
})

describe('filtro por categorías (OR)', () => {
  it('cada categoría añadida amplía el resultado', async () => {
    await seedSpot({ name: 'Un café', categoryId: CATEGORY_ID_CAFE })
    await seedSpot({ name: 'Un restaurante', categoryId: CATEGORY_ID_RESTAURANTE })
    await seedSpot({ name: 'Otro café', categoryId: CATEGORY_ID_CAFE })

    renderPanel()
    expect(await counter()).toBe('3 de 3 spots')

    fireEvent.click(await screen.findByRole('button', { name: /^Cafe$/ }))
    await waitFor(async () => {
      expect(await counter()).toBe('2 de 3 spots')
    })

    fireEvent.click(screen.getByRole('button', { name: /^Restaurante$/ }))
    await waitFor(async () => {
      expect(await counter()).toBe('3 de 3 spots')
    })
  })
})

describe('búsqueda', () => {
  it('ignora los acentos en ambos sentidos', async () => {
    await seedSpot({ name: 'Café Central' })
    await seedSpot({ name: 'Batu Caves' })

    renderPanel()

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'cafe' } })

    await waitFor(async () => {
      expect(await counter()).toBe('1 de 2 spots')
    })
    expect(screen.getByText('Café Central')).toBeDefined()
  })

  it('busca también en mis notas', async () => {
    await seedSpot({ name: 'Sitio A', notes: 'Mejor al atardecer' })
    await seedSpot({ name: 'Sitio B', notes: 'Va cargado' })

    renderPanel()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'atardecer' } })

    await waitFor(async () => {
      expect(await counter()).toBe('1 de 2 spots')
    })
  })
})

describe('estado en la URL', () => {
  it('escribe los filtros activos', async () => {
    await seedSpot({ name: 'Un café', categoryId: CATEGORY_ID_CAFE })

    renderPanel()

    fireEvent.click(await screen.findByRole('button', { name: /^Cafe$/ }))
    await waitFor(() => {
      expect(spy.search).toContain(`cat=${CATEGORY_ID_CAFE}`)
    })

    fireEvent.click(screen.getByRole('button', { name: 'Pendientes' }))
    await waitFor(() => {
      expect(spy.search).toContain('v=no')
    })
  })

  it('arranca aplicando lo que venga en la URL', async () => {
    await seedSpot({ name: 'Ya estuve', visited: true })
    await seedSpot({ name: 'Por ir' })

    renderPanel('/?v=si')

    await waitFor(async () => {
      expect(await counter()).toBe('1 de 2 spots')
    })
    expect(screen.getByText('Ya estuve')).toBeDefined()
  })

  it('ignora una categoría que ya no existe sin romper el resto', async () => {
    await seedSpot({ name: 'Un café', categoryId: CATEGORY_ID_CAFE })
    await seedSpot({ name: 'Otro', categoryId: CATEGORY_ID_RESTAURANTE })

    renderPanel(`/?cat=${CATEGORY_ID_CAFE},borrada-hace-tiempo&v=no`)

    // La categoria fantasma se descarta; el filtro de estado sigue en pie.
    await waitFor(async () => {
      expect(await counter()).toBe('1 de 2 spots')
    })
    expect(screen.getByText('Un café')).toBeDefined()
  })

  it('limpiar filtros vacía la URL', async () => {
    await seedSpot({ name: 'Uno' })

    renderPanel('/?v=no')
    await screen.findByRole('button', { name: /limpiar filtros/i })

    fireEvent.click(screen.getByRole('button', { name: /limpiar filtros/i }))

    await waitFor(() => {
      expect(spy.search).toBe('')
    })
  })

  it('el botón de limpiar solo aparece con filtros activos', async () => {
    await seedSpot({ name: 'Uno' })

    renderPanel()
    await screen.findByText('Uno')

    expect(screen.queryByRole('button', { name: /limpiar filtros/i })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Pendientes' }))
    expect(await screen.findByRole('button', { name: /limpiar filtros/i })).toBeDefined()
  })
})

describe('coherencia con la selección', () => {
  it('deselecciona el spot si el filtro lo deja fuera', async () => {
    const visitado = await seedSpot({ name: 'Ya estuve', visited: true })
    await seedSpot({ name: 'Por ir' })

    renderPanel()
    await screen.findByText('Ya estuve')
    ;(globalThis as { __spotToSelect?: string }).__spotToSelect = visitado.id

    fireEvent.click(screen.getByRole('button', { name: 'seleccionar spot' }))
    await waitFor(() => {
      expect(spy.selection).toBe(visitado.id)
    })

    // Filtrar por pendientes excluye al seleccionado.
    fireEvent.click(screen.getByRole('button', { name: 'Pendientes' }))

    await waitFor(() => {
      expect(spy.selection).toBeNull()
    })
  })

  it('mantiene la selección si el spot sigue pasando el filtro', async () => {
    const visitado = await seedSpot({ name: 'Ya estuve', visited: true })

    renderPanel()
    await screen.findByText('Ya estuve')
    ;(globalThis as { __spotToSelect?: string }).__spotToSelect = visitado.id

    fireEvent.click(screen.getByRole('button', { name: 'seleccionar spot' }))
    await waitFor(() => {
      expect(spy.selection).toBe(visitado.id)
    })

    fireEvent.click(screen.getByRole('button', { name: 'Visitados' }))

    await waitFor(async () => {
      expect(await counter()).toBe('1 de 1 spots')
    })
    expect(spy.selection).toBe(visitado.id)
  })
})

describe('estados vacíos, que son dos y distintos', () => {
  it('sin spots guardados invita a crear el primero', async () => {
    renderPanel()

    expect(await screen.findByText(/todavía no hay spots/i)).toBeDefined()
    expect(screen.getByRole('button', { name: /añadir el primero/i })).toBeDefined()
    expect(screen.queryByText(/ningún spot pasa el filtro/i)).toBeNull()
  })

  it('con spots pero ninguno que pase, ofrece limpiar en vez de crear', async () => {
    await seedSpot({ name: 'Ya estuve', visited: true })

    renderPanel('/?v=no')

    expect(await screen.findByText(/ningún spot pasa el filtro/i)).toBeDefined()
    // El mensaje de "primer spot" desorientaria: los datos siguen ahi.
    expect(screen.queryByText(/todavía no hay spots/i)).toBeNull()
    expect(screen.queryByRole('button', { name: /añadir el primero/i })).toBeNull()

    const empty = screen.getByText(/ningún spot pasa el filtro/i).closest('div')?.parentElement
    expect(empty).not.toBeNull()
    expect(
      within(empty as HTMLElement).getByRole('button', { name: /limpiar filtros/i }),
    ).toBeDefined()
  })
})
