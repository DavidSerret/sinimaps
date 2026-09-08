// IndexedDB en memoria para que Dexie funcione bajo jsdom.
import 'fake-indexeddb/auto'

import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Desmonta lo renderizado entre tests para que no se filtre estado al siguiente.
afterEach(() => {
  cleanup()
})
