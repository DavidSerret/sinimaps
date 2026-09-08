/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Clave de la Google Maps JavaScript API. Se define en `.env` (no versionado). */
  readonly VITE_GOOGLE_MAPS_API_KEY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
