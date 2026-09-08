/**
 * Frontera de errores de la app.
 *
 * Sin esto, cualquier excepcion no capturada durante el render desmonta el
 * arbol entero y deja la pantalla en blanco, sin decir nada. Eso es
 * indepurable fuera de un escritorio con la consola abierta, que es justo la
 * situacion en la que va a fallar: en el movil, de viaje, sin devtools.
 *
 * EXCEPCION A LAS CONVENCIONES: DECISIONS.md exige componentes funcionales. Las
 * fronteras de error son la unica cosa que React no permite escribir con
 * hooks; `getDerivedStateFromError` y `componentDidCatch` solo existen en
 * componentes de clase. No hay alternativa sin meter una dependencia externa
 * que haga exactamente esto por dentro.
 *
 * OJO CON EL ALCANCE: solo atrapa errores lanzados durante el render, en los
 * metodos de ciclo de vida y en los constructores de los componentes que tiene
 * debajo. NO atrapa errores dentro de manejadores de eventos, ni en codigo
 * asincrono, ni en el propio ErrorBoundary.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
  componentStack: string | null
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null, componentStack: null }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error }
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    // La consola sigue siendo util cuando se puede abrir.
    console.error('SiniMaps ha fallado:', error, info.componentStack)
    this.setState({ componentStack: info.componentStack ?? null })
  }

  private readonly handleReload = () => {
    window.location.reload()
  }

  override render() {
    const { error, componentStack } = this.state

    if (error === null) {
      return this.props.children
    }

    return (
      <div className="min-h-dvh overflow-y-auto bg-slate-900 px-4 py-8 text-slate-100">
        <div className="mx-auto max-w-2xl">
          <h1 className="text-xl font-semibold">SiniMaps ha fallado</h1>
          <p className="mt-2 text-sm text-slate-400">
            Algo ha lanzado un error y la app no ha podido seguir. Esto es lo que ha pasado:
          </p>

          <p className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 font-mono text-sm break-words text-red-200">
            {error.name}: {error.message}
          </p>

          <button
            type="button"
            onClick={this.handleReload}
            className="mt-4 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
          >
            Recargar
          </button>

          {error.stack !== undefined && (
            <details className="mt-6">
              <summary className="cursor-pointer text-sm text-slate-400">Traza del error</summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-300">
                {error.stack}
              </pre>
            </details>
          )}

          {componentStack !== null && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm text-slate-400">
                Componentes implicados
              </summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-300">
                {componentStack}
              </pre>
            </details>
          )}
        </div>
      </div>
    )
  }
}
