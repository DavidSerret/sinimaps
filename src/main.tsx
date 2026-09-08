import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import App from './App.tsx'
import { ErrorBoundary } from './lib/ErrorBoundary'
import './index.css'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('No se encontro el elemento #root en index.html')
}

createRoot(rootElement).render(
  <StrictMode>
    {/* Envuelve a toda la app: un fallo sin frontera deja la pantalla en
        blanco y sin pista alguna, que es indepurable en el movil. */}
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
