/** Fallos de la sincronizacion. Ninguno impide seguir trabajando en local. */
export type SyncErrorKind =
  | 'network'
  | 'session'
  /** El servidor no tiene las tablas o columnas que espera esta version. */
  | 'schema'
  /** El servidor no admite el contenido de alguna fila. */
  | 'rejected'
  | 'unknown'

const MESSAGES: Record<SyncErrorKind, string> = {
  network: 'No se ha podido contactar con el servidor.',
  session: 'El servidor no reconoce la sesión. Cierra la sesión y vuelve a entrar.',
  schema: 'Al proyecto de Supabase le faltan migraciones por ejecutar.',
  rejected: 'El servidor ha rechazado algunos cambios. El resto está sincronizado.',
  unknown: 'Ha fallado algo en el servidor.',
}

/** El mensaje es para mostrarlo tal cual. */
export class SyncError extends Error {
  readonly kind: SyncErrorKind

  constructor(kind: SyncErrorKind, options?: { cause?: unknown }) {
    super(MESSAGES[kind], options)
    this.name = 'SyncError'
    this.kind = kind
  }
}
