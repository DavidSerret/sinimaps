# SiniMaps

Web app personal para guardar y consultar spots de viaje sobre un mapa mundial,
empezando por Kuala Lumpur. Uso individual, sin cuentas ni colaboración.

## Requisitos

- Node.js 20 o superior (probado con 24 LTS)
- Una cuenta de Google Cloud con facturación activada
- Una clave de API y un Map ID vectorial (ver más abajo)

## Puesta en marcha

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar las variables de entorno
cp .env.example .env
#    Edita .env y rellena VITE_GOOGLE_MAPS_API_KEY y VITE_GOOGLE_MAPS_MAP_ID

# 3. Levantar el entorno de desarrollo
npm run dev
```

El servidor de desarrollo queda en http://localhost:5173.

Si falta alguna de las dos variables, la app no intenta pintar el mapa: muestra
una pantalla indicando cuál falta y cómo obtenerla. Vite lee `.env` solo al
arrancar, así que hay que reiniciar `npm run dev` tras editarlo.

> `.env` está en `.gitignore` y nunca debe subirse al repositorio.

## Configuración de Google Cloud

### 1. Habilitar las APIs

En **APIs y servicios > Biblioteca**, habilita:

- **Maps JavaScript API** — renderiza el mapa.
- **Places API (New)** — búsqueda de lugares y Place Details.

### 2. Crear la clave de API

En **APIs y servicios > Credenciales > Crear credenciales > Clave de API**. El
valor va en `VITE_GOOGLE_MAPS_API_KEY`.

### 3. Crear el Map ID vectorial

En **Google Maps Platform > Estilos de mapa > Crear ID de mapa**:

- Tipo de mapa: **JavaScript**
- Renderización: **Vectorial**

El identificador resultante va en `VITE_GOOGLE_MAPS_MAP_ID`. Tiene que ser
vectorial: los marcadores avanzados (`AdvancedMarker`) no funcionan sobre un
mapa raster, y son los que usará la app para pintar los spots.

### ⚠️ Protege la clave antes de usarla

**Google Maps Platform no tiene tope duro de facturación.** Las alertas de
presupuesto avisan por correo, pero **no cortan el servicio**: una clave
filtrada y abusada sigue generando cargos hasta que intervienes a mano. La
clave viaja en el bundle del navegador y es públicamente visible por diseño, así
que lo que la protege son las restricciones, no el secreto.

Haz estas tres cosas antes de dejar la app accesible:

1. **Restringir por referrer HTTP.** En la clave, _Restricciones de aplicación >
   Sitios web_, y añade solo tus orígenes (`http://localhost:5173/*` para
   desarrollo y tu dominio de producción). Sin esto, cualquiera que copie la
   clave del bundle puede usarla con cargo a tu cuenta.
2. **Restringir por API.** En _Restricciones de API_, limita la clave a Maps
   JavaScript API y Places API (New). Así una clave filtrada no da acceso al
   resto de servicios de tu proyecto.
3. **Poner cuotas diarias por API.** En _APIs y servicios > Cuotas_, fija un
   límite de peticiones por día para cada API. Esto sí es un tope efectivo: al
   alcanzarlo, las peticiones se rechazan en vez de seguir facturando. Es la
   única protección real contra una factura desbocada.

## Base de datos local

### Hay que borrarla una vez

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
| `npm run test`         | Ejecuta los tests una vez                       |
| `npm run test:watch`   | Tests en modo watch                             |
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
