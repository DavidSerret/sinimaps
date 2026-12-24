/** Cuando se sincroniza y que se ve, con el servidor sustituido. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useContext } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'

import type { Session } from '../auth/authContext'
import { AuthContext } from '../auth/authContext'
import { ConnectivityContext } from '../connectivity/connectivityContext'
import { db } from '../db/client'
import { createSpot, listSpots } from '../db/repositories'
import { CATEGORY_ID_CAFE } from '../db/seed'
import type { SyncRemote } from './engine'
import { SyncError } from './errors'
import { SyncBadge } from './SyncBadge'
import { SyncDetails } from './SyncDetails'
import { SyncProvider } from './SyncProvider'

const remote = vi.hoisted(() => ({
  open: vi.fn<() => Promise<unknown>>(),
  push: vi.fn<SyncRemote['push']>(),
  pull: vi.fn<SyncRemote['pull']>(),
}))
vi.mock('./supabaseRemote', () => ({ openRemote: remote.open }))

const ANA: Session = { status: 'signedIn', userId: 'ana', email: 'ana@example.com' }

function WithSession({ session, children }: { session: Session; children: ReactNode }) {
  const auth = useContext(AuthContext)
  return <AuthContext.Provider value={{ ...auth, session }}>{children}</AuthContext.Provider>
}

function app({ session = ANA, online = true }: { session?: Session; online?: boolean } = {}) {
  return (
    <ConnectivityContext.Provider value={{ online, google: 'ready' }}>
      <WithSession session={session}>
        <SyncProvider>
          <SyncBadge onOpen={() => undefined} />
          <SyncDetails />
        </SyncProvider>
      </WithSession>
    </ConnectivityContext.Provider>
  )
}

const addSpot = () =>
  createSpot({
    googlePlaceId: 'place',
    lat: 1,
    lng: 2,
    name: 'Torres',
    categoryId: CATEGORY_ID_CAFE,
  })
const badge = () => screen.queryByRole('status', { name: 'Sincronización' })?.textContent ?? null
const shows = (text: string | null) =>
  waitFor(
    () => {
      expect(badge()).toBe(text)
    },
    { timeout: 5000 },
  )
const pushed = (table: string) => remote.push.mock.calls.filter(([name]) => name === table)

beforeEach(async () => {
  remote.push.mockReset().mockResolvedValue()
  remote.pull.mockReset().mockResolvedValue([])
  remote.open.mockReset().mockResolvedValue(remote)
  await db.delete()
  await db.open()
})

it.each<Session>([{ status: 'disabled' }, { status: 'loading' }, { status: 'signedOut' }])(
  'sin sesión ($status) no pide ni muestra nada',
  async (session) => {
    render(app({ session }))
    await addSpot()
    await new Promise((resolve) => setTimeout(resolve, 2500))

    expect(remote.open).not.toHaveBeenCalled()
    expect(await db.syncState.count()).toBe(0)
    expect(badge()).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  },
)

it('sincroniza al entrar, tras un cambio, al volver a la app y con el botón', async () => {
  await addSpot()
  render(app())
  await shows('Sincronizado')
  expect(pushed('spots')).toHaveLength(1)

  await addSpot()
  await shows('1 cambio por subir')
  await shows('Sincronizado')
  expect(pushed('spots')).toHaveLength(2)

  let calls = remote.open.mock.calls.length
  document.dispatchEvent(new Event('visibilitychange'))
  await waitFor(() => {
    expect(remote.open.mock.calls.length).toBeGreaterThan(calls)
  })
  await shows('Sincronizado')

  calls = remote.open.mock.calls.length
  fireEvent.click(screen.getByRole('button', { name: 'Sincronizar ahora' }))
  await waitFor(() => {
    expect(remote.open.mock.calls.length).toBeGreaterThan(calls)
  })
})

it('sin red cuenta lo pendiente, y al recuperarla lo sube sin tocar nada', async () => {
  const view = render(app())
  await shows('Sincronizado')
  view.rerender(app({ online: false }))
  await shows(null)
  await addSpot()
  await shows('1 cambio por subir')
  expect(pushed('spots')).toHaveLength(0)

  view.rerender(app())
  await shows('Sincronizado')
  expect(pushed('spots')).toHaveLength(1)
})

it('un error se explica y no impide seguir guardando', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  remote.push.mockRejectedValue(new SyncError('schema'))
  render(app())
  await shows('Error al sincronizar')
  expect(screen.getByRole('alert').textContent).toContain('migraciones')

  await addSpot()
  expect(await listSpots()).toHaveLength(1)
})

it('con otra cuenta se detiene hasta que se acepta sumar los datos', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  await db.syncState.put({ key: 'owner', value: 'berto' })
  render(app())
  await shows('Sincronización en pausa')
  expect(remote.push).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: 'Sumarlos a esta cuenta' }))
  await shows('Sincronizado')
  expect(pushed('categories')).toHaveLength(1)
})
