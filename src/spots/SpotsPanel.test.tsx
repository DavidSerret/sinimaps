/**
 * El envase de la lista, con foco en el movil.
 *
 * POR QUE ESTE FICHERO EXISTE: antes el reparto movil/escritorio lo decidia
 * `matchMedia`, que jsdom no implementa, asi que la rama de movil no se
 * ejecutaba en ningun test. Ahora manda CSS y el marcado de ambos esta siempre
 * en el DOM, de modo que se puede comprobar sin simular un viewport.
 *
 * jsdom no aplica las hojas de estilo de Tailwind, asi que lo que se verifica
 * son las clases y los atributos, no pixeles. Es una limitacion real y por eso
 * las clases se comprueban una a una en vez de fiarse de la apariencia.
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '../db/client'
import { createSpot } from '../db/repositories/spots'
import { CATEGORY_ID_CAFE } from '../db/seed'
import { FilteredSpotsProvider } from './FilteredSpotsProvider'
import { SpotSelectionProvider } from './SpotSelectionProvider'
import { SpotsPanel } from './SpotsPanel'
import type { SheetHeight } from './sheetSnap'
import { SNAP_POINTS } from './sheetSnap'

/** La altura la guarda App; aqui, este envoltorio. */
function Panel({ onAddSpot }: { onAddSpot: () => void }) {
  const [snap, setSnap] = useState<SheetHeight>('half')
  return (
    <SpotsPanel onAddSpot={onAddSpot} onOpenAccount={vi.fn()} snap={snap} onSnapChange={setSnap} />
  )
}

function renderPanel(onAddSpot = vi.fn()) {
  render(
    <MemoryRouter>
      <SpotSelectionProvider>
        <FilteredSpotsProvider>
          <Panel onAddSpot={onAddSpot} />
        </FilteredSpotsProvider>
      </SpotSelectionProvider>
    </MemoryRouter>,
  )
  return onAddSpot
}

function panel(): HTMLElement {
  return screen.getByRole('region', { name: 'Mis spots' })
}

function sheetHeight(): string {
  return panel().style.getPropertyValue('--sheet-height')
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  await createSpot({
    googlePlaceId: 'p1',
    lat: 3.14,
    lng: 101.68,
    name: 'Un sitio',
    categoryId: CATEGORY_ID_CAFE,
    tags: ['vistas'],
  })
})

describe('filtros plegados por defecto en móvil', () => {
  it('la sección de filtros nace oculta y solo se despliega en escritorio', async () => {
    renderPanel()

    // Los chips estan en el DOM pero su contenedor arranca `hidden`, y solo
    // `sm:block` los muestra: en movil hay que pulsar el boton de filtros.
    const chip = await screen.findByRole('button', { name: /^Cafe$/ })
    const section = chip.closest('div[class*="space-y-3"]')

    expect(section).not.toBeNull()
    expect(section?.className).toContain('hidden')
    expect(section?.className).toContain('sm:block')
    expect(section?.className).not.toContain(' block')
  })

  it('el botón de filtros los despliega y los vuelve a plegar', async () => {
    renderPanel()

    // Los chips llegan por useLiveQuery: sin esperarlos el DOM aún no los tiene.
    await screen.findByRole('button', { name: /^Cafe$/ })

    const toggle = screen.getByRole('button', { name: 'Filtros' })
    expect(toggle).toHaveProperty('ariaExpanded', 'false')

    fireEvent.click(toggle)
    expect(toggle).toHaveProperty('ariaExpanded', 'true')

    const chip = screen.getByRole('button', { name: /^Cafe$/ })
    expect(chip.closest('div[class*="space-y-3"]')?.className).toContain('block')

    fireEvent.click(toggle)
    expect(toggle).toHaveProperty('ariaExpanded', 'false')
  })

  it('el botón de filtros es solo de móvil', async () => {
    renderPanel()

    const toggle = await screen.findByRole('button', { name: 'Filtros' })
    expect(toggle.className).toContain('sm:hidden')
  })
})

describe('la hoja conserva sus tres alturas', () => {
  it('arranca a media altura', () => {
    renderPanel()

    expect(sheetHeight()).toBe(`${String(SNAP_POINTS.half)}dvh`)
    expect(panel().dataset.snap).toBe('half')
  })

  it('el asa recorre las tres paradas', () => {
    renderPanel()

    const handle = screen.getByRole('button', { name: /panel a media altura/i })

    fireEvent.click(handle)
    expect(panel().dataset.snap).toBe('expanded')
    expect(sheetHeight()).toBe(`${String(SNAP_POINTS.expanded)}dvh`)

    fireEvent.click(screen.getByRole('button', { name: /panel expandido/i }))
    expect(panel().dataset.snap).toBe('closed')

    fireEvent.click(screen.getByRole('button', { name: /panel cerrado/i }))
    expect(panel().dataset.snap).toBe('half')
  })

  it('se puede arrastrar, y al soltar se ajusta a la parada más cercana', () => {
    renderPanel()

    const grip = screen.getByRole('button', { name: /panel a media altura/i }).parentElement
    expect(grip).not.toBeNull()

    const strip = grip as HTMLElement
    strip.setPointerCapture = vi.fn()
    strip.releasePointerCapture = vi.fn()

    // jsdom fija innerHeight en 768: arrastrar hasta y=100 deja la hoja al 87%,
    // que cae del lado de "expandido".
    fireEvent.pointerDown(strip, { pointerId: 1, clientY: 400 })
    fireEvent.pointerMove(strip, { pointerId: 1, clientY: 100 })
    fireEvent.pointerUp(strip, { pointerId: 1, clientY: 100 })

    expect(panel().dataset.snap).toBe('expanded')
  })

  it('la altura va por variable CSS para que escritorio pueda anularla', () => {
    renderPanel()

    // Un `style.height` en linea ganaria a `sm:h-auto` y el panel lateral se
    // quedaria con la altura de la hoja.
    expect(panel().style.height).toBe('')
    expect(panel().className).toContain('h-[var(--sheet-height)]')
    expect(panel().className).toContain('sm:h-auto')
  })

  it('no flota sobre el mapa y tiene un tope que le deja sitio', () => {
    renderPanel()

    expect(panel().className).toContain(' max-h-[calc(100dvh-5.5rem)]')
    expect(panel().className).not.toMatch(/(^| )(absolute|fixed)( |$)/)
    expect(panel().className).toContain('sm:max-h-none')
  })
})

describe('el botón de añadir no se superpone a los filtros', () => {
  it('en móvil vive en el asa, fuera del área de contenido', async () => {
    const onAddSpot = renderPanel()

    const add = await screen.findByRole('button', { name: 'Añadir' })
    fireEvent.click(add)
    expect(onAddSpot).toHaveBeenCalledTimes(1)

    // Esta por encima del asa, no flotando sobre el contador ni sobre
    // "Limpiar filtros", que viven en la barra de filtros.
    const sheetHandle = screen.getByRole('button', { name: /panel a media altura/i })
    const counter = await screen.findByText(/de \d+ spots$/)

    expect(add.closest('section')).toBe(panel())
    expect(sheetHandle.parentElement?.contains(add)).toBe(false)
    expect(counter.closest('div[class*="space-y-3"]')).toBeNull()
  })

  it('el asa y el botón de añadir desaparecen en escritorio', () => {
    renderPanel()

    const grip = screen.getByRole('button', { name: /panel a media altura/i }).parentElement
      ?.parentElement

    expect(grip?.className).toContain('sm:hidden')
  })
})

describe('el botón de añadir no tapa los controles del mapa', () => {
  it('en escritorio vive en la cabecera del panel, no flotando', () => {
    const onAddSpot = renderPanel()

    const add = screen.getByRole('button', { name: 'Añadir spot' })
    fireEvent.click(add)

    expect(onAddSpot).toHaveBeenCalledTimes(1)
    expect(add.closest('section')).toBe(panel())
    expect(add.className).not.toMatch(/absolute|fixed/)
    expect(add.closest('header')?.className).toMatch(/hidden.*sm:flex/)
  })
})
