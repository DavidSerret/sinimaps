/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Clave de la Google Maps JavaScript API. Se define en `.env` (no versionado).
   *
   * Tipada como opcional a proposito: en un `.env` mal configurado llega
   * `undefined`, y el codigo debe tratar ese caso en vez de romper el mapa.
   */
  readonly VITE_GOOGLE_MAPS_API_KEY: string | undefined
  /**
   * Map ID vectorial. Lo exigen los marcadores avanzados del paso 5.
   */
  readonly VITE_GOOGLE_MAPS_MAP_ID: string | undefined
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
