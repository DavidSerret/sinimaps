**English** · [Español](README.es.md)

# SiniMaps

A personal web app for saving and revisiting travel spots on a world map,
starting with Kuala Lumpur. Built for a single user, with no accounts or
collaboration. The app's interface is in Spanish.

The constraints and design decisions behind it are documented in
[DECISIONS.md](DECISIONS.md).

## Requirements

- Node.js 24.15 or later within 24.x (22.22.2+ within 22.x, and 26+, also work)
- A Google Cloud account with billing enabled
- An API key and a vector Map ID (see below)

## Getting started

```bash
# 1. Install dependencies
npm install

# 2. Set up the environment variables
cp .env.example .env
#    Edit .env and fill in VITE_GOOGLE_MAPS_API_KEY and VITE_GOOGLE_MAPS_MAP_ID

# 3. Start the development server
npm run dev
```

The development server runs at http://localhost:5173.

If either variable is missing, the app does not try to draw the map. It shows a
screen explaining which one is missing and how to get it. Vite only reads `.env`
at startup, so restart `npm run dev` after editing it.

> `.env` is listed in `.gitignore` and must never be committed.

## Google Cloud setup

### 1. Enable the APIs

Under **APIs & Services > Library**, enable:

- **Maps JavaScript API**: renders the map.
- **Places API (New)**: place search and Place Details.

### 2. Create the API key

Go to **APIs & Services > Credentials > Create credentials > API key**. The value
goes in `VITE_GOOGLE_MAPS_API_KEY`.

### 3. Create the vector Map ID

Go to **Google Maps Platform > Map Management > Create map ID**:

- Map type: **JavaScript**
- Rendering: **Vector**

The resulting ID goes in `VITE_GOOGLE_MAPS_MAP_ID`. The app uses advanced markers
(`AdvancedMarker`) to draw the spots and is set up for a vector map.

### Protect the key before using it

**Google Maps Platform has no hard billing cap.** Budget alerts send an email but
**do not stop the service**: a leaked and abused key keeps generating charges
until you step in. The key ships in the browser bundle and is publicly visible by
design, so what protects it is its restrictions, not secrecy.

Do these three things before making the app reachable:

1. **Restrict by HTTP referrer.** In the key's _Application restrictions >
   Websites_, add only your own origins (`http://localhost:5173/*` for
   development, plus your production domain). Without this, anyone who copies the
   key from the bundle can use it at your expense.
2. **Restrict by API.** Under _API restrictions_, limit the key to Maps
   JavaScript API and Places API (New), so that a leaked key gives no access to
   the other services in your project.
3. **Set daily quotas for each API.** Under _APIs & Services > Quotas_, set a
   daily request limit for each API. This one is an effective cap: once it is
   reached, requests are rejected instead of billed.

## Local database

### Databases created by early versions

The default categories now have **fixed ids** in the code, so that they are
identical on every device if sync is ever added. They are only created together
with the database, so a database from before that change keeps its old random ids.

If you opened the app before then, delete the database once from the browser
console and reload. **This erases every spot saved in that browser.**

```js
indexedDB.deleteDatabase('sinimaps')
```

## Scripts

| Script                 | What it does                                 |
| ---------------------- | -------------------------------------------- |
| `npm run dev`          | Development server with hot reload           |
| `npm run build`        | Type-checks and creates the production build |
| `npm run preview`      | Serves the production build locally          |
| `npm run test`         | Runs the tests once                          |
| `npm run test:watch`   | Runs the tests in watch mode                 |
| `npm run typecheck`    | Type-checks only                             |
| `npm run lint`         | Runs ESLint on the whole project             |
| `npm run lint:fix`     | Runs ESLint and applies automatic fixes      |
| `npm run format`       | Formats the code with Prettier               |
| `npm run format:check` | Checks formatting without writing            |

## Structure

```
src/
  db/       Dexie schema and repositories (the only access to IndexedDB)
  map/      map components
  spots/    spot UI
  places/   Google Places client
  lib/      utilities
```

## Stack

Vite · React 18 · strict TypeScript · Tailwind CSS v4 · Dexie (IndexedDB) ·
Google Maps JavaScript API through `@vis.gl/react-google-maps`.

## Google Places data

Of the data returned by Places, the app is designed to store only the `place_id`
and the coordinates. Addresses, photos, opening hours and ratings are requested
**live** from Place Details and never stored. Places data is always shown
alongside a Google map, with the required attribution.

[DECISIONS.md](DECISIONS.md#google-places-data-restriction) has the full rules
and the [known deviations](DECISIONS.md#known-deviations), which affect spot names
and the 30-day limit on coordinates.
