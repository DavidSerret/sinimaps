import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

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
      {/* Los filtros viven en la query string, asi que la app entera necesita
          un router por debajo. */}
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
