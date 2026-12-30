// Imita las partes de Supabase que usa la web (login, RPC y admin-users) sobre la
// base de datos embebida. Solo para desarrollo y pruebas.
// `node tests/backend.mjs` lo sirve en el puerto 54999.
import { createServer } from 'node:http'
import { createDb, rpc } from './db.mjs'
import { profile, test } from './fixtures.mjs'

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const session = (u) => {
  const exp = Math.floor(Date.now() / 1000) + 36000
  const access_token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, exp })}.x`
  const user = { id: u.id, email: u.email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' }
  return { access_token, refresh_token: u.id, token_type: 'bearer', expires_in: 36000, expires_at: exp, user }
}
const uidOf = (headers) => {
  const part = (headers.authorization ?? '').split('.')[1]
  return part ? JSON.parse(Buffer.from(part, 'base64url').toString()).sub : null
}

export async function handle(db, method, url, headers, body) {
  const { pathname, searchParams } = new URL(url, 'http://x')
  const one = async (sql, args) => (await db.query(sql, args)).rows[0]
  const uid = uidOf(headers)
  if (pathname === '/auth/v1/signup') {
    if (await one('select 1 from auth.users where email = $1', [body.email])) {
      return [422, { code: 'user_already_exists', error_code: 'user_already_exists', msg: 'x' }]
    }
    return [200, session(await one('insert into auth.users (email, password) values ($1, $2) returning *', [body.email, body.password]))]
  }
  if (pathname === '/auth/v1/token') {
    const u = searchParams.get('grant_type') === 'password'
      ? await one('select * from auth.users where email = $1 and password = $2', [body.email, body.password])
      : await one('select * from auth.users where id = $1', [body.refresh_token])
    return u ? [200, session(u)] : [400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'x' }]
  }
  if (pathname === '/auth/v1/logout') return [204, null]
  if (pathname === '/auth/v1/user') {
    if (method === 'PUT') await db.query('update auth.users set password = $2 where id = $1', [uid, body.password])
    const u = await one('select * from auth.users where id = $1', [uid])
    return u ? [200, session(u).user] : [401, {}]
  }
  if (pathname.startsWith('/rest/v1/rpc/')) {
    try {
      return [200, (await rpc(db, uid, pathname.split('/').pop(), body ?? {})) ?? null]
    } catch (e) {
      return [400, { code: e.code ?? 'XX000', message: e.message, details: null, hint: null }]
    }
  }
  if (pathname === '/functions/v1/admin-users') {
    try {
      await rpc(db, uid, 'admin_authorize_account', { p_id: body.id, p_action: body.action })
    } catch {
      return [403, { error: 'forbidden' }]
    }
    if (body.action === 'reset_password') await db.query('update auth.users set password = $2 where id = $1', [body.id, body.password])
    else await db.query('delete from auth.users where id = $1', [body.id])
    return [200, { ok: true }]
  }
  return [404, {}]
}

export async function seedUser(db, username, p, t, role) {
  const email = `${username}@users.matecena.es`
  const { id } = (await db.query(`insert into auth.users (email, password) values ($1, 'password') returning id`, [email])).rows[0]
  if (p) await rpc(db, id, 'submit_profile', { p: profile(p) })
  if (t) await rpc(db, id, 'submit_test', { p: test(t) })
  if (role) await db.query('insert into roles values ($1, $2)', [id, role])
  return id
}

/** Etiqueta todos los tests, como haría un administrador. */
export async function labelAll(db) {
  await db.exec(`
    insert into comment_tags (topic, name_es, name_va)
      select distinct top_topic, top_comment, top_comment from tests on conflict do nothing;
    update tests set dealbreaker_reviewed = true;
    insert into test_comment_tags (user_id, tag_id)
      select t.user_id, g.id from tests t join comment_tags g on g.topic = t.top_topic and lower(g.name_es) = lower(t.top_comment)
      where not exists (select 1 from test_comment_tags x where x.user_id = t.user_id);
    select private.recompute_all();`)
}

export async function seed(db) {
  await seedUser(db, 'jefa', { full_name: 'Jefa Matedancer', birth_year: 2001 }, { top_comment: 'Rugby' }, 'superadmin')
  await seedUser(db, 'lucia', { full_name: 'Lucía Ferrer Gómez', locality: 'Xàtiva', birth_year: 2004 }, {})
  await seedUser(db, 'pau', { full_name: 'Pau Martínez i Soler', birth_year: 2003, gender: 'man', orientation: 'hetero' }, { top_comment: 'Fútbol' })
  await seedUser(db, 'noa', { full_name: 'Noa Vidal', birth_year: 2002, gender: 'nonbinary', status: 'complicated' }, { departments: ['geometry', 'applied'] })
  await seedUser(db, 'joan', { full_name: 'Joan Climent', birth_year: 2000, gender: 'man', status: 'couple' }, { value_order: [...test().value_order].reverse() })
}

if (import.meta.main) {
  const db = await createDb()
  await seed(db)
  await labelAll(db)
  createServer(async (req, res) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    if (req.method === 'OPTIONS') return res.writeHead(204, cors).end()
    let raw = ''
    for await (const c of req) raw += c
    const [status, out] = await handle(db, req.method, req.url, req.headers, raw ? JSON.parse(raw) : null)
    res.writeHead(status, { ...cors, 'content-type': 'application/json' }).end(status === 204 ? undefined : JSON.stringify(out))
  }).listen(54999, '127.0.0.1', () => console.log('Backend de pruebas en http://localhost:54999 (usuario: jefa, contraseña: password)'))
}
