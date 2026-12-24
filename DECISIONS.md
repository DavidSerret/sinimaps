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
  cache. The same applies to map tiles.
- Markers and the spot list never call Places. They are drawn entirely from the
  user's own data.
- Places data is shown only alongside a Google map, never another provider's,
  and always with the required attribution visible, including photo authors.
- Coordinates are refreshed once they are 30 days old. See
  [Expired coordinates are swept at startup](#expired-coordinates-are-swept-at-startup)
  and its [remaining gaps](#some-expired-coordinates-cannot-be-refreshed).
- Without a map, the list shows each spot's coordinates as text, with Google's
  attribution. This is the one case in which they appear without a Google map.

**Adding a stored field.** Any new field must be checked against this section
first. If it comes from Places and is neither the `place_id` nor the
coordinates, it is not stored.

## Architecture

### Local-first, with an optional account

Everything runs in the browser. An optional Supabase project provides sign-in and a
copy of the data, which keeps the user's devices in sync. Photos are not synced yet.

- The app never waits for the account. Without Supabase settings, without a
  connection or without signing in, it works in local-only mode. Only the Google
  settings are required.
- Signed out, nothing is uploaded or downloaded.
- Without Supabase settings no sign-in is offered and its client is not downloaded.
- Signing out affects only that device and leaves the local data untouched.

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
- Default categories are seeded only when the database is created. Adding one later
  also needs a migration, which inserts it only if missing and leaves the user's
  categories untouched.

### A data model designed for sync

Every stored entity has what syncing needs:

- **Client-generated UUIDs** rather than auto-incrementing keys, so two devices
  cannot create colliding records.
- **`createdAt` and `updatedAt`** in UTC. `updatedAt` always moves forward, even
  for two writes within the same millisecond, which is what last-write-wins compares.
- **Soft deletes** through `deletedAt`, so that deletions can be propagated.
- **Fixed ids for the default categories**, so that every installation agrees on
  them and syncing does not duplicate them.

Any new entity must meet the same requirements.

### Syncing between devices

Each sync uploads what is pending and then downloads what is new. IndexedDB remains
the source of truth for the app: a failed sync is shown and retried, and never blocks
anything.

- **The last write wins, row by row**, by comparing `updatedAt`. The server applies the
  rule with triggers, so an older version that arrives late cannot replace a newer one.
  The client applies it again to what it downloads. On a tie the server's version is
  kept, so that all devices end up with the same one.
- **Coordinates have their own clock.** `coordsUpdatedAt` covers `lat`, `lng`,
  `coordsFetchedAt` and `placeMissingSince`. An automatic refresh advances only that
  clock, so it reaches the other devices without winning over an edited note. If the
  two versions of a spot point to different places, the coordinates go with the version
  whose content wins.
- **There is no separate queue.** For each row, `syncMarks` records the version the
  server has, and any newer row is pending. A change is queued by the same write that
  saves it, so closing the app halfway loses nothing. Repeating an upload is harmless.
- **The cursor is `server_seq`**, a number the server assigns on every write, and there
  is one per table. `updated_at` would not work: it is the device's time, so a change
  made offline and uploaded a day later would be older than the cursor and be missed.
  Writes by one user are serialised so that these numbers become visible in order.
- **The first sync is not a special case.** With no marks everything local is pending,
  and with no cursor everything remote is downloaded, so the result is the union.
- **A browser's data belongs to one account.** Signing in with another one pauses
  syncing until the user agrees to add the data to it.
- **A row the server rejects does not hold back the rest.** Its batch is split until
  the row is isolated. It stays pending and the error is shown.

It syncs on sign-in, when the app is opened or returned to, when the connection
comes back, two seconds after the last change, and on demand. Failures are retried
after 5 seconds, then at growing intervals of up to 5 minutes.

The comparison relies on each device's clock being roughly right. The same place saved
separately on two devices is two spots, because their ids differ.

The tests run two simulated devices, through the real Supabase client, against the
migrations in an in-memory Postgres.

### The cloud schema

The migrations in `supabase/migrations/` create one table per entity:
`categories`, `spots`, `photos`, `trips` and `trip_stops`.

- **The primary key is `(user_id, id)`.** The `id` is always the client's UUID.
  It is not unique on its own because the default categories have the same ids in
  every installation, so a second user could not store theirs.
- **Timestamps are `bigint` milliseconds**, as in the client, so `updated_at` is
  compared without conversions or rounding.
- **There are no foreign keys between these tables.** IndexedDB does not enforce
  them, and a row that is valid there must not be rejected because of the order
  in which rows arrive. Deleting the user does delete all of their rows.
- **`photos` holds only the details of each photo, not the image.** Binary data
  belongs in file storage, which needs its own access policies. It has to be
  decided before photos are synced.
- **`server_seq` exists only in the cloud**, on the tables that are synced. Triggers
  set it, whatever the client sends.

There are two boundaries between the stored forms of a record:

```
IndexedDB (0, 0 | 1)  <- rows.ts ->  domain (null, boolean)  <- remoteRows.ts ->  Postgres
```

The numeric sentinels exist only because of IndexedDB and stay on its side.
Postgres uses `null` and `boolean`, like the domain types, so `src/db/remoteRows.ts`
only renames columns. It lists them one by one: a new field does not reach the
cloud until someone adds it there. Postgres also rejects a `deleted_at` of `0`, so
a leaked sentinel fails instead of becoming a deletion in 1970.

### Row level security is the only barrier in the cloud

The Supabase URL and anonymous key are in the public bundle, so anyone can call the
API with them. What protects the data is the database itself:

- Every table has row level security, with a policy that lets a signed-in user
  read, insert, update and delete only rows with their own `user_id`. It also
  prevents handing a row over to someone else.
- Permissions are granted explicitly. Without a session there is no access at all,
  and nobody has `TRUNCATE`, which would bypass the policies.

`supabase/checks/row_level_security.sql` tries every forbidden operation between
two temporary users and undoes everything at the end. The tests run it against the
migrations in an in-memory Postgres, and also break each table on purpose to
confirm that the check notices. The same file can be run on the real project.

### Sign-in with Google or a password

Google is the main option, with email and password as the alternative. There are no
magic links or one-time codes to type.

- **The session stays open** across visits until the user signs out. The app shows
  it from the browser's storage right away, even without a connection, and renews
  it in the background.
- **Email is not confirmed on registration.** Supabase's built-in sender allows two
  messages per hour. This is a project setting, not something the code controls.
  The consequence is that someone could register with an address that is not
  theirs, and Supabase links accounts that share an address. New sign-ups should
  therefore be turned off once the user's own account exists.
- **Password recovery is the only use of email.** Its message has to be opened in
  the browser that asked for it. Google and that message both return a single-use
  code to the app (PKCE flow) rather than the session itself, which would stay in
  the browser history.

### Filters live in the URL

The query string is the only source of truth for filters. Reloading keeps them
and a filtered view can be bookmarked. Invalid parameters are ignored, so an old
link never breaks the app. Categories are identified by id because their labels
can be renamed.

The map and the list share a single filtered query, so they cannot show
different sets of spots.

### Offline use

The app is an installable PWA. Its service worker caches only the app's own
files, so it opens without a connection and spots, notes and positions can be
read from the list. There is deliberately no runtime caching: nothing from
Google, neither tiles nor Place Details, may be added to it.

A new version waits until the app is closed instead of reloading the page, which
could discard a note being written.

An indicator over the map shows whether the view is complete, offline, or online
without Google Maps.

### Backups

Syncing is not a backup, because it also propagates deletions and mistakes. Without
an account the data lives in a single browser. The exported JSON file holds every table, including soft-deleted records.

- An import is validated in full with `zod` before anything is written, and runs
  in a single transaction. A damaged or altered file changes nothing.
- Unknown fields are rejected, so Places content cannot enter through a file.
- When an id exists on both sides, the record with the higher `updatedAt` wins.
  A tie keeps the local one. Coordinates are compared with their own clock, as when
  syncing.
- Files from version 1, which lack that clock, can still be imported.
- Automatic coordinate refreshes do not change `updatedAt`, or they could win
  over a note edited elsewhere. For the same reason, the default categories
  carry a fixed past date, so a new browser's copies never win over edited ones.
- Coordinates keep their original date in the file, so expired ones are
  refreshed at the next startup after an import.

## Implementation decisions

### Expired coordinates are swept at startup

When the app starts with a connection, and after the first sync if there is a
session, it looks for coordinates older than 30
days and requests them again, one at a time and with a pause in between. It asks
for `id` and `location` only, the cheapest fields that serve the purpose.
Soft-deleted spots are included, because their coordinates are still on disk.
Opening a spot's detail panel also refreshes its coordinates if they have expired.

If Google no longer recognises a place, the spot is kept and marked with
`placeMissingSince`, and its detail panel says so. The mark is the app's own note
about an id that no longer resolves, not Places content. Marked spots are not
requested again by the sweep.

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

### Pasted lists use Text Search

A list of names can be imported at once. Each line is one Text Search request, a
more expensive tier than autocomplete, so the cost is bounded:

- At most 25 lines per import, and repeated lines are searched only once.
- Requests run one at a time, with a pause, and only when the user asks for them.
- If the quota runs out or the connection fails, the search stops. Results already
  received stay on screen, and only the missing lines are requested later.

Searches are biased towards the area shown on the map, because short names match
places across a whole region. It is a preference, not a limit. The area used is
shown on screen. This bias applies only to pasted lists, not to Takeout files.

A line with several matches is never resolved automatically, not even when one
looks obvious. Results are kept in memory for the review, and nothing is stored
until the user saves. Only the `place_id` and coordinates come from Google; the
name follows the deviation described below. Places that are already saved are
marked and skipped.

### Google Takeout files identify places indirectly

Google documents two exports of saved places in its Data Portability schema
reference:

- [Saved](https://developers.google.com/data-portability/schema-reference/save):
  one CSV per list, with title, note, URL, tags and comment. A list description,
  if any, comes first, followed by a blank line.
- [Maps (your places)](https://developers.google.com/data-portability/schema-reference/local_actions):
  a GeoJSON file with the starred places.

Neither contains a `place_id`, and the CSV files have no coordinates either. The
links in the CSV files carry an internal identifier (`0x…:0x…`), which holds the
same data as the `place_id` in a different encoding. The app converts it locally,
so it can detect duplicates without any request.

That conversion is a fragile dependency, described
[below](#takeout-place-ids-rely-on-an-undocumented-encoding).

Every place is requested from Places before it can be saved, which confirms the
identifier and provides the coordinates. That is one Place Details request per new
place. The preview estimates the number of requests and warns above 200, the daily
quota configured for this project. Requests start only when the user asks for them.

Links that only carry a `cid`, usual in the GeoJSON file, cannot be converted.
Those entries are resolved by name, keeping their tags and notes, as described
below.

Names follow the same deviation as pasted lists. List names, tags and notes come
from the user, so they are saved.

### Takeout places resolved by name are never confirmed automatically

Lists saved over the years cover several countries, so the area shown on the map
says nothing about where a place is. Each entry is searched on its own terms:

- If the file has coordinates (the GeoJSON geometry, or a point written in the
  link), the search is biased towards that point.
- Otherwise no area is preferred. Leaving the bias out is not neutral, because
  Google then [uses the IP address](https://developers.google.com/maps/documentation/places/web-service/text-search#location-bias),
  and it rejects rectangles wider than 180 degrees. The app sends a zero-radius
  point at the South Pole instead. This is observed behaviour, not documented: in
  December 2026, "Hard Rock Cafe" returned only the local branch without a bias,
  and branches far from the user with that point.
- If the file has an address, it is added to the name. The bare name is searched
  only if that finds nothing, which costs a second request. The country is added
  only when there are no coordinates, because Google ignores the bias when the
  text names a location. Google does not document address or country columns in
  the CSV files, but they are used if present.

A single result is not proof of a match, so these places always wait for the user
to confirm them with their address on screen. Places found by identifier do not
need this.

The coordinates and address in the file are used only for the search. They are not
stored: the saved coordinates come from Places.

### The map is never covered by a panel

Google requires its logo and credits to stay visible. They sit at the bottom of
the map, so panels take space from the map in a CSS grid instead of floating over
it. The map does not know about the panels or their state.

## Known deviations

### A spot's `name` may match Google's

`name` is the user's own editable copy. However, if the user accepts the name
suggested by Google without changing it, the stored text is identical to
Google's. **This departs from the rule against storing Places content, and is
recorded here as a deviation, not as compliance.**

To limit it, Google's name is always presented as a suggestion that the user
accepts or rewrites, and it is never saved silently:

- When adding a single spot, the name field starts empty and Google's name appears
  next to it, with a button to copy it. Pre-filling it would remove this safeguard.
- When importing a list, accepting every name one by one is impractical. Each
  row shows Google's name in an editable field labelled as Google's suggestion,
  and pressing save on that review accepts it.

### Some expired coordinates cannot be refreshed

The startup sweep refreshes expired coordinates, but nothing deletes them. They
can stay stored beyond 30 days in these cases:

- Google no longer recognises the place. The last known position is kept, because
  it cannot be recovered once deleted.
- The app is not opened, or has no connection, when the limit is reached. They are
  refreshed the next time it starts with a connection.
- They are in an exported file, which the app cannot update.

The 30-day limit applies to the copy in the cloud too. Any device that refreshes a
spot updates it there, but if no device opens the app nothing does.

### Takeout place ids rely on an undocumented encoding

The Takeout importer obtains each `place_id` by re-encoding the `0x…:0x…` pair
found in the link (`placeIdFromFeatureId` in `src/takeout/placeUrl.ts`). **Google
does not document that the two are equivalent, and nothing guarantees that they
will remain so.** The Takeout files offer no documented alternative.

The equivalence was verified empirically in December 2026. Three pairs from real
links, one of them from Google's own schema reference, were converted and requested
from Places. Each returned the expected place under the same id, and an invented
pair returned `NOT_FOUND`.

If it stops working, the importer loses its main path:

- Places answers `NOT_FOUND` or `INVALID_ARGUMENT`, and nothing incorrect is saved.
  The screen reports it, and those entries are resolved by name instead. The
  importer still works, but with a more expensive Text Search request per place
  and a manual review of every one.
- The preview can no longer tell which places are already saved. Duplicates are
  still detected in the review and when saving.

A sudden rise in unrecognised identifiers is the symptom to look for. To check it,
convert the pair of a known place and compare the result with the id that Places
returns for it.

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
