/** La sesion de principio a fin, con el cliente de Supabase real y la red sustituida. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AccountPanel } from './AccountPanel'
import { AccountSummary } from './AccountSummary'
import { AuthProvider } from './AuthProvider'
import type { AuthCallback } from './callback'
import { takeAuthCallback } from './callback'
import { readSupabaseConfig } from './config'

const URL_BASE = 'https://proyecto.supabase.co'
const EMAIL = 'ana@example.com'

const network = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()

function reply(status: number, body: object = {}) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json', 'x-supabase-api-version': '2024-01-01' },
    }),
  )
}

function sessionBody(expiresIn = 3600) {
  const encode = (value: object) => btoa(JSON.stringify(value)).replaceAll('=', '')
  const exp = Math.floor(Date.now() / 1000) + expiresIn
  return {
    access_token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: '1', exp })}.firma`,
    refresh_token: 'renovar',
    token_type: 'bearer',
    expires_in: expiresIn,
    expires_at: exp,
    user: { id: '1', email: EMAIL, aud: 'authenticated', app_metadata: {}, user_metadata: {} },
  }
}

function Harness({ callback = null }: { callback?: AuthCallback | null }) {
  const [open, setOpen] = useState(callback !== null)
  return (
    <AuthProvider callback={callback}>
      <p>Mis spots</p>
      <AccountSummary
        onOpen={() => {
          setOpen(true)
        }}
      />
      <AccountPanel
        open={open}
        onClose={() => {
          setOpen(false)
        }}
      />
    </AuthProvider>
  )
}

function requests(path: string) {
  return network.mock.calls.filter(([url]) => url.includes(path))
}

async function openPanel() {
  fireEvent.click(await screen.findByRole('button', { name: 'Iniciar sesión' }))
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function press(name: string) {
  fireEvent.click(screen.getByRole('button', { name }))
}

function bodyOf(path: string) {
  return JSON.parse(requests(path)[0]?.[1]?.body as string) as Record<string, unknown>
}

const signedIn = () => screen.findByText(EMAIL, { selector: 'strong' })

beforeEach(() => {
  localStorage.clear()
  vi.stubEnv('VITE_SUPABASE_URL', URL_BASE)
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_prueba')
  vi.stubGlobal('fetch', network)
  network.mockReset()
  network.mockImplementation(() => reply(200))
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('sin Supabase configurado', () => {
  it.each([
    ['sin variables', '', ''],
    ['sin clave', URL_BASE, ''],
    ['sin URL', '', 'clave'],
    ['con una URL mal escrita', 'proyecto.supabase.co', 'clave'],
  ])('%s, la app funciona igual y no ofrece cuenta', (_name, url, key) => {
    vi.stubEnv('VITE_SUPABASE_URL', url)
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', key)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    expect(readSupabaseConfig()).toBeNull()
    render(<Harness callback={{ kind: 'code', code: 'x' }} />)

    expect(screen.getByText('Mis spots')).toBeDefined()
    expect(screen.queryByRole('region', { name: 'Cuenta' })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(network).not.toHaveBeenCalled()
  })
})

describe('Google', () => {
  it('es la primera opción, y al volver la sesión queda abierta', async () => {
    const assign = vi.fn<(url: string) => void>()
    // jsdom no sabe navegar.
    vi.stubGlobal('location', { ...window.location, href: window.location.href, assign })
    const first = render(<Harness />)
    await openPanel()
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toContain(
      'Continuar con Google',
    )
    press('Continuar con Google')

    await waitFor(() => {
      expect(assign).toHaveBeenCalledOnce()
    })
    const target = new URL(assign.mock.calls[0]?.[0] ?? '')
    expect(target.origin + target.pathname).toBe(`${URL_BASE}/auth/v1/authorize`)
    expect(target.searchParams.get('provider')).toBe('google')
    expect(target.searchParams.get('redirect_to')).toMatch(/^http:\/\/localhost/)
    first.unmount()

    network.mockImplementation(() => reply(200, sessionBody()))
    render(<Harness callback={{ kind: 'code', code: 'de-vuelta' }} />)
    expect(await signedIn()).toBeDefined()
    expect(requests('grant_type=pkce')).toHaveLength(1)
  })

  it.each<[string, AuthCallback, string]>([
    ['se cancela', { kind: 'error', errorCode: 'access_denied' }, 'No se ha completado'],
    ['el registro está cerrado', { kind: 'error', errorCode: 'signup_disabled' }, 'cerrado'],
    ['se vuelve en otro navegador', { kind: 'code', code: 'ajeno' }, 'en este navegador'],
  ])('si %s, lo explica y deja intentarlo otra vez', async (_name, callback, text) => {
    render(<Harness callback={callback} />)
    expect((await screen.findByRole('alert')).textContent).toContain(text)
    expect(screen.getByRole('button', { name: 'Continuar con Google' })).toBeDefined()
  })
})

describe('correo y contraseña', () => {
  it('entra', async () => {
    network.mockImplementation(() => reply(200, sessionBody()))
    render(<Harness />)
    await openPanel()
    type('Correo', ` ${EMAIL} `)
    type('Contraseña', ' con espacios ')
    press('Entrar')

    expect(await signedIn()).toBeDefined()
    expect(bodyOf('grant_type=password')).toMatchObject({
      email: EMAIL,
      password: ' con espacios ',
    })
  })

  it('registra y entra sin esperar a ningún correo', async () => {
    network.mockImplementation(() => reply(200, sessionBody()))
    render(<Harness />)
    await openPanel()
    press('Crear una cuenta con contraseña')
    type('Correo', EMAIL)
    type('Contraseña', 'larga y rara')
    expect(screen.getByLabelText('Contraseña')).toHaveProperty('minLength', 8)
    press('Crear cuenta')

    expect(await signedIn()).toBeDefined()
    expect(requests('/signup')).toHaveLength(1)
  })

  it('si el proyecto aún exige confirmar el correo, lo dice en vez de quedarse parado', async () => {
    network.mockImplementation(() => reply(200, sessionBody().user))
    render(<Harness />)
    await openPanel()
    press('Crear una cuenta con contraseña')
    type('Correo', EMAIL)
    type('Contraseña', 'larga y rara')
    press('Crear cuenta')
    expect((await screen.findByRole('alert')).textContent).toContain('hay que confirmarla')
  })

  it.each([
    ['invalid_credentials', 400, 'no son correctos'],
    ['over_request_rate_limit', 429, 'Demasiados intentos'],
  ])('si el servidor responde %s, dice por qué', async (code, status, text) => {
    network.mockImplementation(() => reply(status, { code, message: 'x' }))
    render(<Harness />)
    await openPanel()
    type('Correo', EMAIL)
    type('Contraseña', 'mal')
    press('Entrar')
    expect((await screen.findByRole('alert')).textContent).toContain(text)
  })

  it('recupera la contraseña: pide el correo, vuelve y elige otra', async () => {
    const first = render(<Harness />)
    await openPanel()
    press('He olvidado la contraseña')
    type('Correo', EMAIL)
    press('Enviar correo')
    expect((await screen.findByRole('status')).textContent).toContain('Si ese correo tiene cuenta')
    expect(bodyOf('/recover')).toMatchObject({ email: EMAIL })
    first.unmount()

    network.mockImplementation((url) =>
      reply(200, url.includes('/user') ? sessionBody().user : sessionBody()),
    )
    render(<Harness callback={{ kind: 'code', code: 'del-correo' }} />)
    fireEvent.change(await screen.findByLabelText('Contraseña nueva'), {
      target: { value: 'otra distinta' },
    })
    press('Guardar contraseña')

    expect(await signedIn()).toBeDefined()
    expect(bodyOf('/user')).toMatchObject({ password: 'otra distinta' })
    expect(screen.queryByLabelText('Contraseña nueva')).toBeNull()
  })
})

describe('la sesión se mantiene', () => {
  const stored = (expiresIn?: number) => {
    localStorage.setItem('sinimaps.auth', JSON.stringify(sessionBody(expiresIn)))
  }

  it('al volver sigue abierta desde el primer momento, sin pedir nada', async () => {
    network.mockImplementation(() => reply(200, sessionBody()))
    const first = render(<Harness />)
    await openPanel()
    type('Correo', EMAIL)
    type('Contraseña', 'larga y rara')
    press('Entrar')
    await signedIn()
    first.unmount()
    network.mockClear()

    render(<Harness />)
    expect(screen.getByText(`Sesión iniciada como ${EMAIL}.`)).toBeDefined()
    // Y sigue estandolo cuando el cliente termina de cargar.
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(screen.getByRole('button', { name: 'Ver cuenta' })).toBeDefined()
    expect(network).not.toHaveBeenCalled()
  })

  it('tras días cerrada, renueva el token y sigue abierta', async () => {
    stored(-3 * 24 * 3600)
    network.mockImplementation(() => reply(200, sessionBody()))
    render(<Harness />)
    await waitFor(() => {
      expect(requests('grant_type=refresh_token')).toHaveLength(1)
    })
    expect(screen.getByRole('button', { name: 'Ver cuenta' })).toBeDefined()
  })

  it('sin red y con el token caducado tampoco se cierra', async () => {
    stored(-60)
    network.mockRejectedValue(new TypeError('Failed to fetch'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(<Harness />)
    await waitFor(() => {
      expect(network).toHaveBeenCalled()
    })
    expect(screen.getByRole('button', { name: 'Ver cuenta' })).toBeDefined()
    expect(localStorage.getItem('sinimaps.auth')).not.toBeNull()
  })

  it('si el servidor la ha revocado, se cierra', async () => {
    stored(-60)
    network.mockImplementation(() => reply(400, { code: 'refresh_token_not_found', message: 'x' }))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(<Harness />)
    expect(await screen.findByRole('button', { name: 'Iniciar sesión' })).toBeDefined()
  })

  it('cerrarla la borra de aquí, sin tocar lo demás ni las de otros dispositivos', async () => {
    stored()
    localStorage.setItem('ajeno', 'sigue')
    network.mockImplementation(() => reply(200))
    render(<Harness />)
    press('Ver cuenta')
    press('Cerrar sesión en este dispositivo')

    expect(await screen.findByRole('button', { name: 'Continuar con Google' })).toBeDefined()
    expect(requests('/logout')[0]?.[0]).toContain('scope=local')
    expect(localStorage.getItem('sinimaps.auth')).toBeNull()
    expect(localStorage.getItem('ajeno')).toBe('sigue')
  })
})

describe('dirección de vuelta', () => {
  it('saca el código y conserva los filtros', () => {
    window.history.replaceState(null, '', '/sinimaps/?q=torres&code=abc')
    expect(takeAuthCallback()).toEqual({ kind: 'code', code: 'abc' })
    expect(window.location.pathname + window.location.search).toBe('/sinimaps/?q=torres')
  })

  it('reconoce un error, venga en la query o en el fragmento', () => {
    window.history.replaceState(null, '', '/#error=access_denied&error_code=otp_expired')
    expect(takeAuthCallback()).toEqual({ kind: 'error', errorCode: 'otp_expired' })
    expect(window.location.hash).toBe('')
  })

  it('en una visita normal no toca nada', () => {
    window.history.replaceState(null, '', '/sinimaps/?q=torres#ancla')
    expect(takeAuthCallback()).toBeNull()
    expect(window.location.hash).toBe('#ancla')
  })
})
