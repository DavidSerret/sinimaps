# SiniMaps

Web app personal para guardar y consultar spots de viaje sobre un mapa mundial,
empezando por Kuala Lumpur. Uso individual, sin cuentas ni colaboración.

## Requisitos

- Node.js 20 o superior (probado con 24 LTS)
- Una clave de la **Google Maps JavaScript API** con la **Places API** habilitada

## Puesta en marcha

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar la clave de Google Maps
cp .env.example .env
#    Edita .env y pon tu clave en VITE_GOOGLE_MAPS_API_KEY

# 3. Levantar el entorno de desarrollo
npm run dev
```

El servidor de desarrollo queda en http://localhost:5173.

> `.env` está en `.gitignore` y nunca debe subirse al repositorio. Conviene
> restringir la clave por referrer HTTP desde la consola de Google Cloud.

### Hay que borrar la base local una vez

Las categorías por defecto pasaron a tener **ids fijos** en el código, para que
sean idénticas en todos los dispositivos cuando exista sincronización. La
semilla se aplica desde el evento `populate` de Dexie, que solo corre al crear
la base: una base ya existente conserva las categorías con los ids aleatorios
anteriores.

Si abriste la app antes de ese cambio, borra la base una vez desde la consola
del navegador y recarga:

```js
indexedDB.deleteDatabase('sinimaps')
```

Al recargar, las categorías se vuelven a sembrar con los ids constantes. Es un
paso puntual: no hay migración de esquema porque todavía no hay datos reales
que preservar.

## Scripts

| Script                 | Qué hace                                        |
| ---------------------- | ----------------------------------------------- |
| `npm run dev`          | Servidor de desarrollo con recarga en caliente  |
| `npm run build`        | Comprueba tipos y genera el build de producción |
| `npm run preview`      | Sirve en local el build de producción           |
| `npm run typecheck`    | Solo comprobación de tipos                      |
| `npm run lint`         | ESLint sobre todo el proyecto                   |
| `npm run lint:fix`     | ESLint aplicando correcciones automáticas       |
| `npm run format`       | Formatea con Prettier                           |
| `npm run format:check` | Comprueba el formato sin escribir               |

## Estructura

```
src/
  db/       esquema Dexie y repositorios (único acceso a IndexedDB)
  map/      componentes de mapa
  spots/    UI de spots
  places/   cliente de Google Places
  lib/      utilidades
```

## Stack

Vite · React 18 · TypeScript estricto · Tailwind CSS v4 · Dexie (IndexedDB) ·
Google Maps JavaScript API vía `@vis.gl/react-google-maps`.

## Datos de Google Places

De los resultados de Places solo se persisten en la base de datos local el
`place_id` (indefinidamente) y las coordenadas (máximo 30 días). El nombre,
la dirección, las fotos, los horarios y las valoraciones se piden **en vivo** a
Place Details al renderizar y no se guardan nunca. Los datos de Places se
muestran siempre sobre un mapa de Google y con la atribución requerida.
