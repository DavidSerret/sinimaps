[English](README.md) · **Español**

# SiniMaps

**App publicada:** https://davidserret.github.io/sinimaps/

Web app personal para guardar y consultar spots de viaje sobre un mapa mundial,
empezando por Kuala Lumpur. Uso individual, sin colaboración.
Iniciar sesión es opcional y mantiene tus spots sincronizados entre dispositivos.
La interfaz de la app está en español.

Se puede instalar como aplicación y abrir sin conexión: los spots guardados, sus
notas y sus posiciones siguen disponibles en la lista, mientras que el mapa y los
datos de Google necesitan red.

Las restricciones y decisiones de diseño están documentadas en
[DECISIONS.md](DECISIONS.md) (en inglés).

## Requisitos

- Node.js 24.15 o superior dentro de 24.x (también valen 22.22.2+ dentro de 22.x
  y 26+)
- Una cuenta de Google Cloud con facturación activada
- Una clave de API y un Map ID vectorial (ver más abajo)

## Puesta en marcha

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar las variables de entorno
cp .env.example .env
#    Edita .env y rellena VITE_GOOGLE_MAPS_API_KEY y VITE_GOOGLE_MAPS_MAP_ID
#    Las variables de Supabase son opcionales

# 3. Levantar el entorno de desarrollo
npm run dev
```

El servidor de desarrollo queda en http://localhost:5173/sinimaps/.

Si falta alguna de las dos variables de Google, la app no intenta pintar el mapa: muestra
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
vectorial: la app pinta los spots con marcadores avanzados (`AdvancedMarker`) y
está preparada para un mapa de ese tipo.

### ⚠️ Protege la clave antes de usarla

**Google Maps Platform no tiene tope duro de facturación.** Las alertas de
presupuesto avisan por correo, pero **no cortan el servicio**: una clave
filtrada y abusada sigue generando cargos hasta que intervienes a mano.

**La clave queda expuesta en el bundle por diseño.** El navegador la necesita para
cargar el mapa, así que cualquiera que abra la app puede leerla. Tenerla en `.env`
o en los secrets del repositorio la mantiene fuera del código fuente, pero no la
oculta a los visitantes. Lo que la protege son la restricción por referrer y las
cuotas diarias.

Haz estas tres cosas antes de dejar la app accesible:

1. **Restringir por referrer HTTP.** En la clave, _Restricciones de aplicación >
   Sitios web_, y añade solo tus orígenes: `http://localhost:5173/*` para
   desarrollo y `https://davidserret.github.io/*` para la app publicada. Sin esto, cualquiera que copie la
   clave del bundle puede usarla con cargo a tu cuenta.
2. **Restringir por API.** En _Restricciones de API_, limita la clave a Maps
   JavaScript API y Places API (New). Así una clave filtrada no da acceso al
   resto de servicios de tu proyecto.
3. **Poner cuotas diarias por API.** En _APIs y servicios > Cuotas_, fija un
   límite de peticiones por día para cada API. Esto sí es un tope efectivo: al
   alcanzarlo, las peticiones se rechazan en vez de seguir facturando. También
   cubre lo que la restricción por referrer no puede: fuera de un navegador, el
   referrer se falsifica.

## Configuración de Supabase (opcional)

Supabase aporta el inicio de sesión y guarda una copia de los datos para sincronizar
tus dispositivos. Sin él, la app funciona en modo solo local.

1. Crea un proyecto. Copia su URL en `VITE_SUPABASE_URL` y su clave **publishable**
   (o la antigua `anon`) en `VITE_SUPABASE_ANON_KEY`.
2. En el **SQL Editor**, ejecuta cada fichero de `supabase/migrations/`, en orden.
   Al actualizar la app, ejecuta solo los nuevos: cada fichero se ejecuta una vez.
3. Ejecuta `supabase/checks/row_level_security.sql`. Tiene que terminar con
   "Correcto". Comprueba que un usuario no alcanza las filas de otro y no deja
   rastro.
4. En **Authentication > URL Configuration**, pon como Site URL
   `https://davidserret.github.io/sinimaps/` y añade estas Redirect URLs:
   `https://davidserret.github.io/sinimaps/`, `http://localhost:5173/sinimaps/` y
   `http://localhost:4173/sinimaps/`.
5. En **Authentication > Sign In / Providers > Email**, desactiva **Confirm email**.
   El remitente integrado solo permite dos mensajes por hora.
6. Configura Google, como se explica más abajo.
7. Inicia sesión una vez desde la app para crear tu usuario. Después desactiva
   **Allow new users to sign up** en esa misma página. El correo no se confirma, así
   que de lo contrario cualquiera podría registrarse, incluso con tu dirección.

### Acceso con Google

1. En la consola de Google Cloud, abre **Google Auth Platform** y completa
   **Branding** (nombre de la app y correo de contacto) y **Audience** (tipo
   **External**). Los permisos por defecto bastan.
2. En **Clients > Create client**, elige **Web application** y rellena:
   - Authorized JavaScript origins: `https://davidserret.github.io`,
     `http://localhost:5173` y `http://localhost:4173`.
   - Authorized redirect URIs: `https://<proyecto>.supabase.co/auth/v1/callback`. La
     página del proveedor Google en Supabase muestra la dirección exacta.
3. En Supabase, en **Authentication > Sign In / Providers > Google**, activa el
   proveedor y pega el client ID y el secreto.

El secreto del cliente se guarda solo en Supabase. No va en `.env` ni en los secrets
del repositorio.

### Qué es público y qué no

**`VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` son públicos por diseño**, igual que la clave de Google: van en el
bundle y cualquiera puede leerlos. Lo que protege los datos es la seguridad a nivel
de fila que configuran las migraciones. Las claves **secret** y `service_role` se la
saltan y nunca deben usarse aquí.

El correo integrado de Supabase solo llega a los miembros del equipo del proyecto y
envía dos mensajes por hora. La app solo lo usa para recuperar la contraseña.

## Sincronizar entre dispositivos

Inicia sesión con la misma cuenta en cada dispositivo. La primera sincronización
fusiona lo que hay en el dispositivo con lo que hay en la cuenta, sin perder nada de
ninguno de los dos lados. A partir de ahí ocurre sola, y los cambios hechos sin conexión
suben al recuperarla. Si el mismo registro se editó en dos dispositivos, se conserva la
última edición.

El mapa muestra si está todo sincronizado. El panel de la cuenta tiene los detalles y el
botón **Sincronizar ahora**. Las fotos todavía no se sincronizan.

## Añadir varios spots a la vez

**Añadir > Pega una lista** admite hasta 25 nombres de sitios, uno por línea, y
busca cada uno cerca de la zona que muestra el mapa. No se guarda nada hasta que
se revisan los resultados. Cada línea es una petición facturada de Text Search.

**Añadir > Importar de Google Takeout** lee las listas guardadas en Google Maps. En
[Google Takeout](https://takeout.google.com/), marca **Saved** (Guardado) y suelta
el ZIP o los CSV que lleva dentro. La app enseña qué se importaría antes de hacer
nada. Cada sitio nuevo necesita una petición facturada de Place Details, porque
Takeout no incluye las coordenadas. **Maps (your places)** también sirve, pero sus
enlaces rara vez identifican el sitio y casi todo habrá que buscarlo por el nombre.

El resumen previo estima cuántas peticiones a Places necesita la importación y
avisa si pasan de 200 al día. Los sitios cuyo identificador no reconozca Google
también se pueden buscar por el nombre, sin perder sus etiquetas y notas. Esas
búsquedas no dependen de la zona que muestre el mapa, y hay que confirmar cada
resultado.

## Instalar la app y usarla sin conexión

El service worker solo se genera en el build de producción. Para probarlo en
local, ejecuta `npm run build` y `npm run preview`, y abre
http://localhost:4173/sinimaps/. Añade `http://localhost:4173/*` a las restricciones de la clave si quieres que cargue el mapa.

Solo se cachean los ficheros propios de la app, nunca los tiles del mapa ni los
datos de Places.

## Despliegue

Cada push a `main` pasa las comprobaciones, construye la app y la publica en
GitHub Pages con `.github/workflows/deploy.yml`. Necesita esta configuración, una
sola vez, en **Settings** del repositorio:

1. **Pages > Build and deployment > Source**: elige **GitHub Actions**.
2. **Secrets and variables > Actions > New repository secret**: crea
   `VITE_GOOGLE_MAPS_API_KEY` y `VITE_GOOGLE_MAPS_MAP_ID`. Para ofrecer el inicio de
   sesión, crea también `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.

La app se sirve desde `/sinimaps/`. Para publicarla en otra ruta, cambia `BASE`
en `vite.config.ts`.

El navegador guarda los datos por origen, así que la app publicada empieza vacía.
Usa una copia de seguridad para llevarte los spots guardados en `localhost`.

## Copias de seguridad

Sin cuenta, todos los datos viven en un solo navegador. Con ella, los borrados también
se sincronizan, así que sigue conviniendo tener una copia. La sección **Copia de seguridad**,
bajo la lista, exporta todo a un fichero JSON y lo vuelve a importar. Al importar
se fusiona: de cada registro se conserva la versión editada más recientemente. Un
fichero dañado o modificado se rechaza sin cambiar nada.

## Base de datos local

### Hay que borrarla una vez

Las categorías por defecto pasaron a tener **ids fijos** en el código, para que
sean idénticas en todos los dispositivos al sincronizar. La
semilla se aplica desde el evento `populate` de Dexie, que solo corre al crear
la base: una base ya existente conserva las categorías con los ids aleatorios
anteriores.

Si abriste la app antes de ese cambio, borra la base una vez desde la consola
del navegador y recarga. **Esto borra todos los spots guardados en ese
navegador.**

```js
indexedDB.deleteDatabase('sinimaps')
```

Al recargar, las categorías se vuelven a sembrar con los ids constantes.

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
  db/            esquema Dexie y repositorios (único acceso a IndexedDB)
  auth/          inicio de sesión opcional con Supabase
  sync/          sincronización entre dispositivos
  map/           componentes de mapa
  spots/         UI de spots
  places/        cliente de Google Places y barrido de coordenadas
  backup/        exportar e importar
  connectivity/  estado de la conexión
  lib/           utilidades
  test-support/  nube en memoria para los tests
supabase/
  migrations/    tablas en la nube y sus políticas de seguridad
  checks/        comprobación de seguridad, que también ejecutan los tests
```

## Stack

Vite · React 18 · TypeScript estricto · Tailwind CSS v4 · Dexie (IndexedDB) · zod · Supabase ·
Google Maps JavaScript API vía `@vis.gl/react-google-maps`.

## Datos de Google Places

De los resultados de Places, la app está diseñada para guardar solo el
`place_id` y las coordenadas. La dirección, las fotos, los horarios y las
valoraciones se piden **en vivo** a Place Details y no se guardan nunca. Los
datos de Places se muestran siempre junto a un mapa de Google y con la
atribución requerida.

[DECISIONS.md](DECISIONS.md#google-places-data-restriction) recoge las reglas
completas y las [desviaciones conocidas](DECISIONS.md#known-deviations), que
afectan al nombre de los spots y, en unos pocos casos, al límite de 30 días de
las coordenadas.
