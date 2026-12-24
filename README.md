**English** · [Español](README.es.md)

# SiniMaps

**Live app:** https://davidserret.github.io/sinimaps/

A personal web app for saving and revisiting travel spots on a world map,
starting with Kuala Lumpur. Built for a single user, with no collaboration.
Signing in is optional and keeps your spots in sync between devices. The app's interface is in Spanish.

It can be installed as an app and opened without a connection: saved spots, notes
and positions stay available in the list, while the map and Google's data need
a connection.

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
#    The Supabase variables are optional

# 3. Start the development server
npm run dev
```

The development server runs at http://localhost:5173/sinimaps/.

If either Google variable is missing, the app does not try to draw the map. It shows a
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
until you step in.

**The key is exposed in the bundle by design.** The browser needs it to load the
map, so anyone who opens the app can read it. Keeping it in `.env` or in the
repository's secrets keeps it out of the source code, but does not hide it from
visitors. What protects it is the referrer restriction and the daily quotas.

Do these three things before making the app reachable:

1. **Restrict by HTTP referrer.** In the key's _Application restrictions >
   Websites_, add only your own origins: `http://localhost:5173/*` for
   development and `https://davidserret.github.io/*` for the deployed app. Without this, anyone who copies the
   key from the bundle can use it at your expense.
2. **Restrict by API.** Under _API restrictions_, limit the key to Maps
   JavaScript API and Places API (New), so that a leaked key gives no access to
   the other services in your project.
3. **Set daily quotas for each API.** Under _APIs & Services > Quotas_, set a
   daily request limit for each API. This one is an effective cap: once it is
   reached, requests are rejected instead of billed. It also covers what the
   referrer restriction cannot: a referrer can be forged outside a browser.

## Supabase setup (optional)

Supabase provides sign-in and keeps a copy of the data to sync your devices. Without
it, the app works in local-only mode.

1. Create a project. Copy its URL to `VITE_SUPABASE_URL` and its **publishable**
   key (or the older `anon` key) to `VITE_SUPABASE_ANON_KEY`.
2. In the **SQL Editor**, run each file in `supabase/migrations/`, in order.
   After updating the app, run only the new ones: each file can be run once.
3. Run `supabase/checks/row_level_security.sql`. It must end with "Correcto". It
   checks that one user cannot reach another's rows and leaves nothing behind.
4. In **Authentication > URL Configuration**, set the Site URL to
   `https://davidserret.github.io/sinimaps/` and add these Redirect URLs:
   `https://davidserret.github.io/sinimaps/`, `http://localhost:5173/sinimaps/` and
   `http://localhost:4173/sinimaps/`.
5. In **Authentication > Sign In / Providers > Email**, turn off **Confirm email**.
   The built-in sender allows only two messages per hour.
6. Set up Google, as described below.
7. Sign in once from the app to create your user. Then turn off **Allow new users to
   sign up** on the same page. Emails are not confirmed, so otherwise anyone could
   register, even with your address.

### Sign-in with Google

1. In the Google Cloud console, open **Google Auth Platform** and complete
   **Branding** (app name and contact email) and **Audience** (type **External**).
   The default scopes are enough.
2. In **Clients > Create client**, choose **Web application** and fill in:
   - Authorized JavaScript origins: `https://davidserret.github.io`,
     `http://localhost:5173` and `http://localhost:4173`.
   - Authorized redirect URIs: `https://<project>.supabase.co/auth/v1/callback`. The
     Google provider page in Supabase shows the exact address.
3. In Supabase, under **Authentication > Sign In / Providers > Google**, enable the
   provider and paste the client ID and secret.

The client secret is stored only in Supabase. It does not go in `.env` or in the
repository's secrets.

### What is public and what is not

**`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are public by design**, like the Google key: they are in the bundle and
anyone can read them. What protects the data is the row level security set up by the
migrations. The **secret** and `service_role` keys bypass it and must never be used
here.

Supabase's built-in email service only delivers to members of the project's team and
sends two messages per hour. The app only uses it to recover a password.

## Syncing between devices

Sign in with the same account on each device. The first sync merges what is on the
device with what is in the account, and nothing is lost on either side. From then on
it happens by itself, and changes made offline are uploaded when the connection comes
back. If the same record was edited on two devices, the latest edit is kept.

The map shows whether everything is synced. The account panel has the details and a
**Sincronizar ahora** button. Photos are not synced yet.

## Adding several spots at once

**Añadir > Pega una lista** takes up to 25 place names, one per line, and searches
for each of them near the area shown on the map. Nothing is saved until the
results have been reviewed. Each line is a billed Text Search request.

**Añadir > Importar de Google Takeout** reads the lists saved in Google Maps. In
[Google Takeout](https://takeout.google.com/), select **Saved** and drop the ZIP,
or the CSV files inside it. The app shows what would be imported before doing
anything. Each new place needs one billed Place Details request, because Takeout
does not include coordinates. **Maps (your places)** also works, but its links
rarely identify the place, so most entries have to be searched for by name.

The preview estimates how many Places requests the import needs and warns above
200 a day. Places whose identifier Google does not recognise can also be searched
for by name, keeping their tags and notes. Those searches do not depend on the
area shown on the map, and you have to confirm each result.

## Installing the app and working offline

The service worker is only generated by the production build. To try it locally,
run `npm run build` and `npm run preview`, and open
http://localhost:4173/sinimaps/. Add `http://localhost:4173/*` to the key's referrer restrictions if you want the map to load there.

Only the app's own files are cached, never map tiles or Places data.

## Deployment

Every push to `main` runs the checks, builds the app and publishes it to GitHub
Pages through `.github/workflows/deploy.yml`. It needs this one-time setup in the
repository's **Settings**:

1. **Pages > Build and deployment > Source**: choose **GitHub Actions**.
2. **Secrets and variables > Actions > New repository secret**: create
   `VITE_GOOGLE_MAPS_API_KEY` and `VITE_GOOGLE_MAPS_MAP_ID`. To offer sign-in, also
   create `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

The app is served from `/sinimaps/`. To publish it under another path, change
`BASE` in `vite.config.ts`.

Browsers keep data separately for each origin, so the deployed app starts empty.
Use a backup to bring over spots saved on `localhost`.

## Backups

Without an account, all data lives in a single browser. With one, deletions are synced
too, so a copy is still worth having. The **Copia de seguridad** section below the
list exports everything to a JSON file and imports it back. Importing merges: for
each record, the most recently edited version is kept. A damaged or altered file
is rejected without changing anything.

## Local database

### Databases created by early versions

The default categories now have **fixed ids** in the code, so that they are
identical on every device when syncing. They are only created together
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
  db/            Dexie schema and repositories (the only access to IndexedDB)
  auth/          optional sign-in with Supabase
  sync/          syncing between devices
  map/           map components
  spots/         spot UI
  places/        Google Places client and coordinate sweep
  backup/        export and import
  connectivity/  connection status
  lib/           utilities
  test-support/  in-memory cloud for the tests
supabase/
  migrations/    cloud tables and their security policies
  checks/        security check, also run by the tests
```

## Stack

Vite · React 18 · strict TypeScript · Tailwind CSS v4 · Dexie (IndexedDB) · zod · Supabase ·
Google Maps JavaScript API through `@vis.gl/react-google-maps`.

## Google Places data

Of the data returned by Places, the app is designed to store only the `place_id`
and the coordinates. Addresses, photos, opening hours and ratings are requested
**live** from Place Details and never stored. Places data is always shown
alongside a Google map, with the required attribution.

[DECISIONS.md](DECISIONS.md#google-places-data-restriction) has the full rules
and the [known deviations](DECISIONS.md#known-deviations), which affect spot names
and, in a few cases, the 30-day limit on coordinates.
