import { describe, expect, it } from 'vitest'

describe('entorno de tests', () => {
  it('expone una IndexedDB utilizable por Dexie', () => {
    expect(typeof indexedDB).toBe('object')
    expect(indexedDB).not.toBeNull()
  })
})
