// Postgres embebido con lo mínimo de Supabase (esquema auth y roles) y las
// migraciones reales. Permite probar sin Docker.
import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'

const dir = new URL('../supabase/migrations/', import.meta.url)

/** Aplica las migraciones posteriores a `after` y hasta `until`, incluida. */
export async function migrate(db, after = '', until = '9') {
  for (const f of readdirSync(dir).sort()) {
    const version = f.split('_')[0]
    if (version > after && version <= until) await db.exec(readFileSync(new URL(f, dir), 'utf8'))
  }
}

export async function createDb(until) {
  const db = await PGlite.create()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, password text);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    -- Supabase concede esto por defecto; las migraciones deben retirarlo.
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `)
  await migrate(db, '', until)
  // Fechas relativas: las pruebas no pueden depender del día en que se ejecutan.
  if (!until) await db.exec(`update settings set signup_until = now() + interval '27 days',
    clue_year_at = now() + interval '28 days', clue_locality_at = now() + interval '29 days', event_at = now() + interval '30 days'`)
  return db
}

/** Ejecuta fn con la identidad y los permisos de un usuario (null = anónimo). */
export function as(db, uid, fn) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.uid', $1, true)`, [uid ?? ''])
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`)
    return fn(tx)
  })
}

export async function rpc(db, uid, name, args = {}) {
  if (!/^[a-z_]+$/.test(name)) throw new Error('bad name')
  const keys = Object.keys(args)
  if (!keys.every((k) => /^[a-z_]+$/.test(k))) throw new Error('bad arg')
  const vals = keys.map((k) => (k === 'p' ? JSON.stringify(args[k]) : args[k]))
  const list = keys.map((k, i) => `${k} => $${i + 1}`).join(', ')
  const r = await as(db, uid, (tx) => tx.query(`select public.${name}(${list}) as r`, vals))
  return r.rows[0].r
}
