/**
 * La nube de los tests: las migraciones de verdad en un Postgres en memoria.
 *
 * De Supabase solo se imita lo que las migraciones usan: los roles, `auth.users`,
 * `auth.uid()` y sus permisos por defecto, que conceden todo a todos.
 */
import { PGlite } from '@electric-sql/pglite'

const migrations = import.meta.glob<string>('../../supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
})

const SUPABASE = `
  create role anon;
  create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
`

/** Los ficheros de las migraciones, en orden. */
export const MIGRATIONS = Object.entries(migrations)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, sql]) => sql)

export async function createCloud(sql: readonly string[] = MIGRATIONS): Promise<PGlite> {
  const pg = await PGlite.create()
  await pg.exec(SUPABASE)
  for (const migration of sql) {
    await pg.exec(migration)
  }
  return pg
}

function reply(status: number, body: unknown): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/**
 * Un `fetch` que atiende como PostgREST las dos peticiones de la sincronizacion,
 * con el rol y la identidad de `userId`. Cualquier otra cosa es un error del test.
 */
export function serveCloud(pg: PGlite, userId: string): typeof fetch {
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const table = /^\/rest\/v1\/(\w+)$/u.exec(url.pathname)?.[1] ?? ''
    const params = url.searchParams
    try {
      return await pg.transaction(async (tx) => {
        await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
          JSON.stringify({ sub: userId }),
        ])
        await tx.exec('set local role authenticated')

        if (init?.method === 'POST') {
          const prefer = new Headers(init.headers).get('prefer') ?? ''
          if (!prefer.includes('resolution=merge-duplicates')) {
            throw new Error(`Subida sin fusionar: ${prefer}`)
          }
          const rows = JSON.parse(init.body as string) as Record<string, unknown>[]
          const columns = Object.keys(rows[0] ?? {})
          await tx.query(
            `insert into public.${table} (${columns.join(', ')})
             select ${columns.join(', ')} from json_populate_recordset(null::public.${table}, $1)
             on conflict (${params.get('on_conflict') ?? ''}) do update set
             ${columns.map((column) => `${column} = excluded.${column}`).join(', ')}`,
            [JSON.stringify(rows)],
          )
          return reply(201, null)
        }

        const cursor = /^gt\.(\d+)$/u.exec(params.get('server_seq') ?? '')?.[1]
        if (cursor === undefined || params.get('order') !== 'server_seq.asc') {
          throw new Error(`Bajada sin cursor u orden: ${url.search}`)
        }
        const { rows } = await tx.query(
          `select * from public.${table} where server_seq > $1 order by server_seq limit $2`,
          [cursor, params.get('limit')],
        )
        return reply(200, rows)
      })
    } catch (error) {
      const { code, message } = error as { code?: string; message: string }
      return reply(400, { code: code ?? 'TEST', message, details: null, hint: null })
    }
  }
}
