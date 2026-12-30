import { test as it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createDb, rpc as call, as } from './db.mjs'
import { profile, test } from './fixtures.mjs'

let db
const id = {}
const rpc = (who, name, args) => call(db, who && id[who], name, args)
const fails = (p, code) => assert.rejects(p, (e) => new RegExp(code).test(e.message) || assert.fail(e.message))
const user = async (name) => {
  const r = await db.query(`insert into auth.users (email) values ($1) returning id`, [`${name}@users.matecena.es`])
  id[name] = r.rows[0].id
}
const join = async (name, p = {}, t = {}) => {
  await user(name)
  await rpc(name, 'submit_profile', { p: profile({ full_name: `Persona ${name}`, ...p }) })
  await rpc(name, 'submit_test', { p: test(t) })
}
const score = async (x, y) => {
  const r = await db.query(`select points::float, max_points::float, pct::float from scores
    where a = least($1::uuid,$2::uuid) and b = greatest($1::uuid,$2::uuid)`, [id[x], id[y]])
  return r.rows[0]
}
const near = (x, y) => assert.ok(Math.abs(x - y) < 0.01, `${x} ≠ ${y}`)

before(async () => {
  db = await createDb()
  await user('boss'); await user('helper')
  await db.query(`insert into roles values ($1, 'superadmin'), ($2, 'admin')`, [id.boss, id.helper])
  await join('ana')
})

it('dos tests idénticos: 360/360 con la 5 pendiente, 440/440 revisada', async () => {
  await join('bea')
  assert.deepEqual(await score('ana', 'bea'), { points: 360, max_points: 360, pct: 100 })
  await rpc('helper', 'admin_tag_answer', { p_id: id.ana, p_tags: [1, 2] })
  assert.equal((await score('ana', 'bea')).max_points, 360)
  await rpc('helper', 'admin_tag_answer', { p_id: id.bea, p_tags: [2, 3] })
  const s = await score('ana', 'bea')
  near(s.points, 360 + 80 / 3); assert.equal(s.max_points, 440)
  await rpc('helper', 'admin_tag_answer', { p_id: id.ana, p_tags: [] })
  await rpc('helper', 'admin_tag_answer', { p_id: id.bea, p_tags: [] })
  assert.equal((await score('ana', 'bea')).points, 440)
})

it('cada fórmula, con un caso calculado a mano', async () => {
  // Año +2: 50. Notas: 2 temas a distancia 9 → 70×(1−18/90)=56, otro tema principal.
  // Valores: un intercambio contiguo → 80×20/21. Departamentos: uno → 15. Rasgos: 7/9.
  const base = test()
  await join('cris', { birth_year: 2002, gender: 'man' }, {
    importance: { ...base.importance, sport: 0, reading: 9, music: 9, films: 5, party: 5, friends: 5, family: 5 },
    top_topic: 'music', top_comment: 'Jazz',
    value_order: ['loyalty', 'honesty', ...base.value_order.slice(2)],
    departments: ['algebra', 'applied'],
    traits: { ...base.traits, intro_extro: 'b', jealous_calm: 'b' },
  })
  const s = await score('ana', 'cris')
  // diferencias: deporte 9, lectura 4, música 4 → 17
  near(s.points, 50 + 70 * (1 - 17 / 90) + 80 * (20 / 21) + 15 + 50 * (7 / 9))
  assert.equal(s.max_points, 360)
})

it('año de nacimiento: 100/80/50/20/0', async () => {
  const want = [100, 80, 50, 20, 0, 0]
  for (let i = 0; i < 6; i++) {
    await join(`y${i}`, { birth_year: 2004 - i, gender: 'nonbinary' })
    near((await score('ana', `y${i}`)).points, 260 + want[i])
  }
})

it('valores en orden contrario puntúan 0', async () => {
  await join('inv', {}, { value_order: [...test().value_order].reverse() })
  near((await score('ana', 'inv')).points, 280)
})

it('comentarios distintos: pendientes, revisados e invalidados al editar', async () => {
  await join('fut', {}, { top_comment: 'Fútbol' })
  assert.deepEqual([(await score('ana', 'fut')).points, (await score('ana', 'fut')).max_points], [340, 340])
  const list = await rpc('helper', 'admin_list_comments')
  assert.ok(list.pairs.some((p) => [p.a, p.b].includes(id.fut) && [p.a, p.b].includes(id.ana)))
  await rpc('helper', 'admin_review_comment', { p_a: id.fut, p_b: id.ana, p_pct: 50 })
  assert.deepEqual([(await score('ana', 'fut')).points, (await score('ana', 'fut')).max_points], [350, 360])
  await rpc('helper', 'admin_save_test', { p_id: id.fut, p: test({ top_comment: 'Tenis' }) })
  assert.equal((await score('ana', 'fut')).max_points, 340)
  await fails(rpc('helper', 'admin_review_comment', { p_a: id.ana, p_b: id.cris, p_pct: 5 }), 'not_found')
})

it('perfil y test: una vez, en orden y validados', async () => {
  await fails(rpc('ana', 'submit_profile', { p: profile() }), 'already_submitted')
  await fails(rpc('ana', 'submit_test', { p: test() }), 'already_submitted')
  await user('new')
  await fails(rpc('new', 'submit_test', { p: test() }), 'profile_required')
  await fails(rpc('new', 'submit_profile', { p: profile({ consent: false }) }), 'consent_required')
  for (const bad of [{ birth_year: 2020 }, { birth_year: 'x' }, { full_name: ' ' }, { gender: 'zz' }, { gender: 'other' }, { status: null }]) {
    await fails(rpc('new', 'submit_profile', { p: profile(bad) }), 'invalid_profile')
  }
  await rpc('new', 'submit_profile', { p: profile({ gender: 'other', gender_other: 'agénero' }) })
  await fails(rpc('new', 'get_ranking'), 'test_required')
  const t = test()
  for (const bad of [
    { departments: ['algebra'] }, { departments: ['algebra', 'algebra'] }, { departments: ['algebra', 'x'] },
    { value_order: t.value_order.slice(1) }, { top_topic: 'music' }, { top_comment: ' ' }, { dealbreaker: '' },
    { importance: { ...t.importance, sport: 11 } }, { importance: { ...t.importance, x: 1 } }, { importance: null },
    { traits: { ...t.traits, intro_extro: 'c' } }, { traits: {} }, { value_order: null },
  ]) await fails(rpc('new', 'submit_test', { p: test(bad) }), 'invalid_test')
})

it('nadie lee ni escribe tablas ni usa funciones ajenas a su rol', async () => {
  const { rows } = await db.query(`select tablename t from pg_tables where schemaname='public'`)
  assert.equal(rows.length, 10)
  for (const { t } of rows) for (const who of [id.ana, null]) {
    await fails(as(db, who, (tx) => tx.query(`select * from public.${t}`)), 'permission denied')
    await fails(as(db, who, (tx) => tx.query(`delete from public.${t}`)), 'permission denied')
  }
  await fails(as(db, id.ana, (tx) => tx.query(`select private.recompute_all()`)), 'permission denied')
  const args = {
    admin_list_users: {}, admin_get_user: { p_id: id.ana }, admin_save_profile: { p_id: id.ana, p: {} },
    admin_save_test: { p_id: id.ana, p: {} }, admin_ranking: { p_id: id.ana }, admin_list_answers: {},
    admin_tag_answer: { p_id: id.ana, p_tags: [] }, admin_add_tag: { p_es: 'a', p_va: 'a' },
    admin_delete_tag: { p_id: 1 }, admin_list_comments: {}, admin_review_comment: { p_a: id.ana, p_b: id.bea, p_pct: 1 },
    admin_get_event: {}, admin_set_event: { p_at: '2020-01-01' }, admin_set_role: { p_id: id.ana, p_admin: true },
    admin_authorize_account: { p_id: id.bea, p_action: 'delete_account' },
  }
  const fns = await db.query(`select proname n from pg_proc where pronamespace='public'::regnamespace and proname like 'admin%'`)
  assert.deepEqual(fns.rows.map((r) => r.n).sort(), Object.keys(args).sort())
  for (const [n, a] of Object.entries(args)) {
    await fails(rpc('ana', n, a), 'forbidden')
    await fails(rpc(null, n, a), 'permission denied')
  }
  await fails(rpc(null, 'get_me'), 'permission denied')
})

it('roles: solo el superadmin, y nadie toca cuentas de más rango', async () => {
  await fails(rpc('helper', 'admin_set_role', { p_id: id.ana, p_admin: true }), 'forbidden')
  await fails(rpc('boss', 'admin_set_role', { p_id: id.boss, p_admin: false }), 'forbidden')
  await rpc('boss', 'admin_set_role', { p_id: id.cris, p_admin: true })
  assert.equal((await rpc('cris', 'get_me')).role, 'admin')
  const auth = (who, t) => rpc(who, 'admin_authorize_account', { p_id: id[t], p_action: 'reset_password' })
  await fails(auth('helper', 'boss'), 'forbidden')
  await fails(auth('helper', 'cris'), 'forbidden')
  await auth('helper', 'ana'); await auth('boss', 'cris')
  await rpc('boss', 'admin_set_role', { p_id: id.cris, p_admin: false })
  assert.equal((await rpc('cris', 'get_me')).role, null)
})

it('el top 1 no se filtra antes del evento y queda fijo al abrirlo', async () => {
  const before = await rpc('ana', 'get_ranking')
  const full = await rpc('helper', 'admin_ranking', { p_id: id.ana })
  const top = full[0]
  assert.deepEqual(Object.keys(before.rows[0]).sort(), ['pct', 'pos', 'state'])
  assert.equal(before.rows[0].state, 'locked')
  assert.ok(!JSON.stringify(before).includes(top.id) && !JSON.stringify(before).includes(top.name + '"'))
  assert.equal(before.rows.length, full.length)
  for (const f of [{ p_gender: 'woman' }, { p_orientation: 'bi' }, { p_status: 'single' }]) {
    const r = await rpc('ana', 'get_ranking', f)
    assert.ok(r.rows.length && r.rows.every((x) => x.pos > 1 && x.id !== top.id))
  }
  const msg = (p) => p.then(() => null, (e) => e.message)
  assert.equal(await msg(rpc('ana', 'get_user_profile', { p_id: top.id })),
    await msg(rpc('ana', 'get_user_profile', { p_id: '00000000-0000-0000-0000-000000000000' })))
  const second = await rpc('ana', 'get_user_profile', { p_id: full[1].id })
  assert.equal(second.best.kind, 'topic')
  assert.ok(!('top_comment' in second.profile))
  await fails(rpc('ana', 'open_gift'), 'too_early')

  await rpc('helper', 'admin_set_event', { p_at: '2020-01-01' })
  const ready = await rpc('ana', 'get_ranking')
  assert.equal(ready.rows[0].state, 'gift')
  assert.ok(!('name' in ready.rows[0]))
  const gift = await rpc('ana', 'open_gift')
  assert.deepEqual([gift.id, gift.first], [top.id, true])
  assert.equal((await rpc('ana', 'open_gift')).first, false)

  // Aunque su puntuación caiga, sigue siendo el top 1 de Ana.
  await rpc('helper', 'admin_save_profile', { p_id: top.id, p: profile({ full_name: 'Top', birth_year: 1990 }) })
  const after = await rpc('ana', 'get_ranking')
  assert.deepEqual([after.rows[0].id, after.rows[0].state, after.rows[0].pct], [top.id, 'open', gift.pct])
  assert.ok((await rpc('ana', 'get_ranking', { p_gender: 'woman' })).rows.every((x) => x.id !== top.id))
})

it('borrar una cuenta elimina todos sus datos', async () => {
  await db.query(`delete from auth.users where id = $1`, [id.bea])
  const r = await db.query(`select (select count(*) from scores where a=$1 or b=$1)::int
    + (select count(*) from tests where user_id=$1)::int + (select count(*) from profiles where user_id=$1)::int n`, [id.bea])
  assert.equal(r.rows[0].n, 0)
})
