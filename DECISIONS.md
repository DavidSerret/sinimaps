# Design decisions

This document records the constraints SiniMaps is built under, the architecture
decisions behind it, and the places where the code knowingly departs from its
own rules.

- [Google Places data restriction](#google-places-data-restriction)
- [Architecture](#architecture)
- [Implementation decisions](#implementation-decisions)
- [Known deviations](#known-deviations)
- [Code conventions](#code-conventions)

## Google Places data restriction

The Google Maps Platform terms limit what an app may store from Google Places.
SiniMaps applies them as follows, across the whole codebase.

| Data from Places                              | Stored locally?           |
| --------------------------------------------- | ------------------------- |
| `place_id`                                    | Yes, indefinitely         |
| Coordinates (`lat` / `lng`)                   | Yes, for at most 30 days  |
| Name, address, photos, opening hours, ratings | No, always requested live |
| Any other field returned by Place Details     | No, always requested live |

- Live data is requested from Place Details when a spot's detail panel is
  opened. It is kept in memory only and is gone after a page reload. It must not
  be moved to IndexedDB, `localStorage`, `sessionStorage` or a service worker
  cache.
- Markers and the spot list never call Places. They are drawn entirely from the
  user's own data.
- Places data is shown only alongside a Google map, never another provider's,
  and always with the required attribution visible, including photo authors.
- Coordinates must be refreshed or removed once they are 30 days old. This is
  only partly implemented; see [Known deviations](#known-deviations).

**Adding a stored field.** Any new field must be checked against this section
first. If it comes from Places and is neither the `place_id` nor the
coordinates, it is not stored.

## Architecture

### Local-first, with no backend

Everything runs in the browser. There is no server, remote database or
authentication, and the only network calls go to Google Maps Platform.

- Saved spots and the user's own notes do not depend on a server. If Places
  fails, the detail panel still shows the user's data. The map and live Places
  data do need a connection.
- The API key is necessarily visible in the client bundle. It is protected by
  HTTP referrer and API restrictions and by daily quotas, not by secrecy. The
  [README](README.md#protect-the-key-before-using-it) covers the setup.

### IndexedDB is the source of truth

Data lives in IndexedDB, accessed through Dexie.

- All access goes through `src/db`. Components use its hooks and repositories
  and never import Dexie.
- Views subscribe with `useLiveQuery`, so they update when the data changes
  without manual state management.
- Schema changes use explicit Dexie versions and migrations. Deleting the user's
  database is not a migration strategy.

### A data model ready for sync

Sync is not implemented, but every stored entity is designed so that it can be
added without a painful migration:

- **Client-generated UUIDs** rather than auto-incrementing keys, so two devices
  cannot create colliding records.
- **`createdAt` and `updatedAt`** in UTC. `updatedAt` always moves forward, even
  for two writes within the same millisecond, so it can support last-write-wins.
- **Soft deletes** through `deletedAt`, so that deletions can be propagated.
- **Fixed ids for the default categories**, so that every installation agrees on
  them and a sync would not duplicate them.

Any new entity must meet the same requirements.

### Filters live in the URL

The query string is the only source of truth for filters. Reloading keeps them
and a filtered view can be bookmarked. Invalid parameters are ignored, so an old
link never breaks the app. Categories are identified by id because their labels
can be renamed.

The map and the list share a single filtered query, so they cannot show
different sets of spots.

## Implementation decisions

### Numeric sentinels on disk

IndexedDB accepts neither `null` nor booleans as index keys. A record with
`deletedAt: null` would be missing from the `[deletedAt+updatedAt]` index, and
`where('visited').equals(true)` throws a `DataError`.

On disk, `deletedAt: 0` therefore means "not deleted" and `visited` is `0 | 1`.
Domain types keep `null` and `boolean`, and `src/db/rows.ts` translates between
the two. New tables and indexes must follow the same approach.

For the same reason, `startDate` on trips is deliberately not indexed: the index
would silently leave out every trip without a date.

### Photos are stored as `Blob`

The user's own photos are stored as `Blob`, which browsers support natively in
IndexedDB. `fake-indexeddb`, used in the tests, does not preserve binary
content: a photo comes back as an empty object. The tests cover the record and
its life cycle, but not the image data, which has to be checked in a browser.

Switching to `ArrayBuffer` would make it testable, but was rejected because it
would shape the data model around a limitation of the test tooling.

### City and country will not come from Google

`city` and `country` are planned to be filled through reverse geocoding with
Nominatim (OpenStreetMap), whose ODbL-licensed data may be stored with
attribution. They must never be filled from Place Details address components.
The integration does not exist yet, so both fields are currently saved empty.

### Autocomplete uses session tokens

Each search uses one session token, which groups its keystrokes and the final
place lookup into a single billed session. A token is never reused after a place
has been resolved.

## Known deviations

### A spot's `name` may match Google's

`name` is the user's own editable copy. However, if the user accepts the name
suggested by Google without changing it, the stored text is identical to
Google's. **This departs from the rule against storing Places content, and is
recorded here as a deviation, not as compliance.**

To limit it, the name field starts empty. Google's name appears next to it as a
suggestion that the user must explicitly accept or rewrite. It is never saved
silently or used as a default value. Pre-filling the field would remove this
safeguard.

### Expired coordinates are not purged

Coordinates older than 30 days are refreshed when the spot's detail panel is
opened and Places responds. There is no process that finds and removes expired
coordinates, so those of a spot that is not opened stay stored beyond the limit.
**The 30-day rule is therefore not fully met.** A purge or a scheduled refresh is
still pending.

### One class component

The project uses functional components only, except for `ErrorBoundary`. React
offers no hook equivalent for error boundaries, and a dependency that wraps the
same class would add nothing.

## Code conventions

- Functional React components.
- Strict TypeScript, with no implicit `any`. Application code also enables
  `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
- No global state library. State is local to a component, or shared through
  React Context when needed.
- Tailwind CSS v4 is configured from CSS, with no `tailwind.config.js` or
  PostCSS configuration.
