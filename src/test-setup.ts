// IndexedDB en memoria para que Dexie funcione bajo jsdom.
import 'fake-indexeddb/auto'

import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// El segundo por defecto se queda corto en una maquina cargada, como las de CI.
configure({ asyncUtilTimeout: 5_000 })

// Desmonta lo renderizado entre tests para que no se filtre estado al siguiente.
afterEach(() => {
  cleanup()
})
