import { test as it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createDb, migrate, rpc as call, as } from './db.mjs'
import { profile, test } from './fixtures.mjs'
import { labelAll } from './backend.mjs'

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

it('dos tests idénticos: lo pendiente no cuenta en el máximo; revisado, 580/580', async () => {
  await join('bea')
  assert.deepEqual(await score('ana', 'bea'), { points: 480, max_points: 480, pct: 100 })
  await rpc('helper', 'admin_tag_answer', { p_id: id.ana, p_tags: [1, 2] })
  assert.equal((await score('ana', 'bea')).max_points, 480)
  await rpc('helper', 'admin_tag_answer', { p_id: id.bea, p_tags: [2, 3] })
  const s = await score('ana', 'bea')
  near(s.points, 480 + 80 / 3); assert.equal(s.max_points, 560)
  await rpc('helper', 'admin_tag_answer', { p_id: id.ana, p_tags: [] })
  await rpc('helper', 'admin_tag_answer', { p_id: id.bea, p_tags: [] })
  assert.deepEqual(await score('ana', 'bea'), { points: 560, max_points: 560, pct: 100 })
  const p_tag = await rpc('helper', 'admin_add_comment_tag', { p_topic: 'sport', p_es: 'Temporal', p_va: 'Temporal' })
  for (const p_id of [id.ana, id.bea]) await rpc('helper', 'admin_tag_comment', { p_id, p_tags: [p_tag] })
  assert.deepEqual(await score('ana', 'bea'), { points: 580, max_points: 580, pct: 100 })
  await rpc('helper', 'admin_delete_comment_tag', { p_id: p_tag })
})

it('cada fórmula, con un caso calculado a mano', async () => {
  // Año +2: 50. Notas: 2 temas a distancia 9 → 70×(1−18/90)=56, otro tema principal.
  // Valores: un intercambio contiguo → 80×20/21. Departamentos: uno → 15. Rasgos: 7/9.
  const base = test()
  await join('cris', { birth_year: 2002, gender: 'man' }, {
    importance: { ...base.importance, sport: 0, reading: 9, music: 9, films: 5, party: 5 },
    top_topic: 'music', top_comment: 'Jazz',
    value_order: ['loyalty', 'honesty', ...base.value_order.slice(2)],
    departments: ['algebra', 'applied'],
    traits: { ...base.traits, intro_extro: 'b', jealous_calm: 'b' },
  })
  const s = await score('ana', 'cris')
  // diferencias: deporte 9, lectura 4, música 4 → 17
  near(s.points, 140 + 50 + 70 * (1 - 17 / 70) + 80 * (20 / 21) + 15 + 50 * (7 / 9))
  assert.equal(s.max_points, 500)
})

it('año de nacimiento: 100/80/50/20/0', async () => {
  const want = [100, 80, 50, 20, 0, 0]
  for (let i = 0; i < 6; i++) {
    await join(`y${i}`, { birth_year: 2004 - i, gender: 'nonbinary' })
    near((await score('ana', `y${i}`)).points, 380 + want[i])
  }
})

it('lenguajes del amor: lo que da una frente a lo que quiere la otra; y tipo de pareja', async () => {
  const L = test().love_give
  const base = 480 // todo igual, sin etiquetar
  await join('l1', {}, { love_give: [...L].reverse() }) // da justo lo contrario de lo que Ana quiere
  near((await score('ana', 'l1')).points, base - 35)
  await join('l2', {}, { love_receive: ['time', 'words', 'gifts', 'service', 'touch'] }) // un intercambio de 10
  near((await score('ana', 'l2')).points, base - 3.5)
  await join('l3', {}, { love_give: [...L].reverse(), love_receive: [...L].reverse() })
  near((await score('ana', 'l3')).points, base - 70)
  // l1 da al revés y l3 quiere al revés: encajan en ese sentido; en el otro, l3 da al revés de lo que l1 quiere
  near((await score('l1', 'l3')).points, base - 35)
  await join('p1', {}, { partner: 'most_important' }); await join('p3', {}, { partner: 'friendship' })
  near((await score('ana', 'p1')).points, base - 35)
  near((await score('p1', 'p3')).points, base - 70)
})

it('valores en orden contrario puntúan 0', async () => {
  await join('inv', {}, { value_order: [...test().value_order].reverse() })
  near((await score('ana', 'inv')).points, 400)
})

it('comentarios: etiqueta igual da los 100 puntos; editar la invalida', async () => {
  const pair = async (x) => { const s = await score('ana', x); return [Math.round(s.points * 100) / 100, s.max_points] }
  // Notas distintas (deporte 9/9, lectura 5/0): sin etiqueta, 70×(1−5/90)+10
  await join('fut', {}, { top_comment: 'Fútbol', importance: { ...test().importance, reading: 0 } })
  const q1 = Math.round((400 + 70 * (1 - 5 / 70) + 10) * 100) / 100
  assert.deepEqual(await pair('fut'), [q1, 480])
  const add = (p_topic, p_es) => rpc('helper', 'admin_add_comment_tag', { p_topic, p_es, p_va: p_es })
  const tag = (who, ...p_tags) => rpc('helper', 'admin_tag_comment', { p_id: id[who], p_tags })
  const basket = await add('sport', 'Baloncesto'), ball = await add('sport', 'Balón'), jazz = await add('music', 'Jazz')
  await fails(add('sport', 'baloncesto'), 'invalid_tag')
  await fails(add('nada', 'x'), 'invalid_tag')
  await fails(tag('fut', jazz), 'not_found')
  await fails(tag('fut', basket, jazz), 'not_found')
  await tag('ana', basket)
  assert.deepEqual(await pair('fut'), [q1, 480]) // falta una de las dos
  await tag('fut', ball)
  assert.deepEqual(await pair('fut'), [q1, 500]) // revisadas y distintas
  await tag('fut', basket)
  assert.deepEqual(await pair('fut'), [500, 500]) // iguales: los 100 puntos
  await tag('fut', ball, basket, basket)
  assert.deepEqual(await pair('fut'), [500, 500]) // basta con compartir una
  await tag('fut')
  assert.deepEqual(await pair('fut'), [q1, 480]) // sin ninguna vuelve a estar pendiente
  await rpc('helper', 'admin_save_test', { p_id: id.fut, p: test({ top_comment: 'Tenis' }) })
  assert.deepEqual(await pair('fut'), [480, 480])
  await tag('fut', basket)
  await rpc('helper', 'admin_delete_comment_tag', { p_id: basket })
  assert.deepEqual(await pair('fut'), [480, 480])
})

it('puntos extra: suman, topan en 100 %, desempatan y se quitan', async () => {
  await labelAll(db)
  const set = (p_points) => rpc('helper', 'admin_set_bonus', { p_a: id.inv, p_b: id.ana, p_points })
  const before = await score('ana', 'inv')
  await set(10.5)
  const s = await score('ana', 'inv')
  near(s.points, before.points + 10.5); near(s.pct, 100 * (before.points + 10.5) / before.max_points)
  await set(580)
  assert.equal((await score('ana', 'inv')).pct, 100)
  const top = (await rpc('helper', 'admin_ranking', { p_id: id.ana }))[0]
  assert.deepEqual([top.id, top.bonus, top.pct], [id.inv, 580, 100])
  await rpc('helper', 'admin_save_test', { p_id: id.inv, p: test({ value_order: [...test().value_order].reverse() }) })
  assert.equal((await score('ana', 'inv')).pct, 100) // sobrevive a recalcular
  for (const bad of [-1, 581, null]) await fails(set(bad), 'invalid_bonus')
  await fails(rpc('helper', 'admin_set_bonus', { p_a: id.ana, p_b: id.ana, p_points: 5 }), 'not_found')
  await set(0)
  assert.deepEqual(await score('ana', 'inv'), before)
})

it('perfil y test: una vez, en orden y validados', async () => {
  await fails(rpc('ana', 'submit_profile', { p: profile() }), 'already_submitted')
  await fails(rpc('ana', 'submit_test', { p: test() }), 'already_submitted')
  await user('new')
  await fails(rpc('new', 'submit_test', { p: test() }), 'profile_required')
  await fails(rpc('new', 'submit_profile', { p: profile({ consent: false }) }), 'consent_required')
  for (const bad of [{ birth_year: 2020 }, { birth_year: 'x' }, { gender: 'zz' }, { gender: 'other' }, { status: null }, { locality: ' ' }, { locality: undefined }]) {
    await fails(rpc('new', 'submit_profile', { p: profile(bad) }), 'invalid_profile')
  }
  await rpc('new', 'submit_profile', { p: profile({ gender: 'other', gender_other: 'agénero' }) })
  await fails(rpc('new', 'get_ranking'), 'test_required')
  const t = test()
  for (const bad of [
    { departments: ['algebra'] }, { departments: ['algebra', 'algebra'] }, { departments: ['algebra', 'x'] },
    { value_order: t.value_order.slice(1) }, { top_topic: 'music' }, { top_comment: ' ' }, { dealbreaker: '' },
    { importance: { ...t.importance, sport: 11 } }, { importance: { ...t.importance, x: 1 } }, { importance: null },
    { traits: { ...t.traits, intro_extro: 'c' } }, { traits: {} }, { value_order: null }, { love_give: ['words'] }, { love_receive: null }, { partner: 'x' }, { partner: null },
  ]) await fails(rpc('new', 'submit_test', { p: test(bad) }), 'invalid_test')
})

it('nadie lee ni escribe tablas ni usa funciones ajenas a su rol', async () => {
  const { rows } = await db.query(`select tablename t from pg_tables where schemaname='public'`)
  assert.equal(rows.length, 15)
  for (const { t } of rows) for (const who of [id.ana, null]) {
    await fails(as(db, who, (tx) => tx.query(`select * from public.${t}`)), 'permission denied')
    await fails(as(db, who, (tx) => tx.query(`delete from public.${t}`)), 'permission denied')
  }
  await fails(as(db, id.ana, (tx) => tx.query(`select private.recompute_all()`)), 'permission denied')
  const args = {
    admin_list_users: {}, admin_get_user: { p_id: id.ana }, admin_save_profile: { p_id: id.ana, p: {} },
    admin_save_test: { p_id: id.ana, p: {} }, admin_ranking: { p_id: id.ana }, admin_list_answers: {},
    admin_tag_answer: { p_id: id.ana, p_tags: [] }, admin_add_tag: { p_es: 'a', p_va: 'a' },
    admin_delete_tag: { p_id: 1 }, admin_list_comments: {}, admin_tag_comment: { p_id: id.ana, p_tags: [1] }, admin_delete_comment_tag: { p_id: 1 },
    admin_add_comment_tag: { p_topic: 'sport', p_es: 'a', p_va: 'a' }, admin_set_bonus: { p_a: id.ana, p_b: id.bea, p_points: 1 },
    admin_get_dates: {}, admin_list_incidents: {}, admin_claim_incident: { p_id: 1 }, admin_release_incident: { p_id: 1 },
    admin_resolve_incident: { p_id: 1 }, admin_set_hidden: { p_id: id.ana, p_hidden: true }, admin_set_dates: { p_signup: '2020-01-01', p_year: '2020-01-01', p_locality: '2020-01-01', p_top: '2020-01-01' }, admin_set_role: { p_id: id.ana, p_admin: true },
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
  await labelAll(db)
  const before = await rpc('ana', 'get_ranking')
  const full = await rpc('helper', 'admin_ranking', { p_id: id.ana })
  const top = full[0]
  assert.deepEqual(Object.keys(before.rows[0]).sort(), ['clues', 'pct', 'pos', 'state'])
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

  await db.query(`update settings set event_at = '2020-01-01'`)
  const ready = await rpc('ana', 'get_ranking')
  assert.equal(ready.rows[0].state, 'gift')
  assert.ok(!('name' in ready.rows[0]))
  const gift = await rpc('ana', 'open_gift')
  assert.deepEqual([gift.id, gift.first], [top.id, true])
  assert.equal((await rpc('ana', 'open_gift')).first, false)

  // Aunque su puntuación caiga, sigue siendo el top 1 de Ana.
  await rpc('helper', 'admin_save_profile', { p_id: top.id, p: profile({ full_name: 'Top Uno', birth_year: 1990 }) })
  const after = await rpc('ana', 'get_ranking')
  assert.deepEqual([after.rows[0].id, after.rows[0].state, after.rows[0].pct], [top.id, 'open', gift.pct])
  assert.ok((await rpc('ana', 'get_ranking', { p_gender: 'woman' })).rows.every((x) => x.id !== top.id))
})

it('usuario oculto: ve su ranking y nadie lo ve a él', async () => {
  await fails(rpc('helper', 'admin_set_hidden', { p_id: id.y0, p_hidden: true }), 'forbidden')
  // Era el top 1 ya revelado de Ana
  const old = (await rpc('ana', 'get_ranking')).rows[0]
  const who = Object.keys(id).find((k) => id[k] === old.id)
  await rpc('boss', 'admin_set_hidden', { p_id: old.id, p_hidden: true })
  const now = await rpc('ana', 'get_ranking')
  assert.ok(!JSON.stringify(now).includes(old.id))
  assert.deepEqual([now.rows[0].pos, now.rows[0].state], [1, 'gift'])
  assert.ok(now.rows.every((r, i) => r.pos === i + 1))
  await fails(rpc('ana', 'get_user_profile', { p_id: old.id }), 'not_found')
  assert.notEqual((await rpc('ana', 'open_gift')).id, old.id)
  assert.equal((await rpc(who, 'get_me')).hidden, true)
  assert.equal((await rpc(who, 'get_ranking')).rows.length, now.rows.length + 1)
  await rpc('boss', 'admin_set_hidden', { p_id: old.id, p_hidden: false })
  assert.ok((await rpc('ana', 'get_ranking')).rows.some((r) => r.id === old.id))
})

it('sin etiquetar no se entra en ningún ranking', async () => {
  await join('tarde')
  const seen = async (who) => (await rpc(who, 'get_ranking')).rows.some((r) => r.id === id.tarde)
  const others = (await rpc('cris', 'get_ranking')).rows
  assert.deepEqual([(await rpc('tarde', 'get_ranking')).pending, (await rpc('tarde', 'get_ranking')).rows], [true, []])
  await fails(rpc('tarde', 'open_gift'), 'not_found')
  assert.equal(await seen('ana'), false)
  await fails(rpc('ana', 'get_user_profile', { p_id: id.tarde }), 'not_found')
  await rpc('helper', 'admin_tag_answer', { p_id: id.tarde, p_tags: [1] })
  assert.equal(await seen('ana'), false) // falta el comentario
  assert.deepEqual((await rpc('cris', 'get_ranking')).rows, others)
  const { tags } = await rpc('helper', 'admin_list_comments')
  await rpc('helper', 'admin_tag_comment', { p_id: id.tarde, p_tags: [tags.find((g) => g.topic === 'sport').id] })
  assert.equal(await seen('ana'), true)
  assert.equal((await rpc('tarde', 'get_ranking')).pending, false)
  assert.ok((await db.query(`select bool_and(max_points = 580) ok from scores`)).rows[0].ok)
  // Reeditar un texto lo saca otra vez, salvo para quien ya lo tenía abierto como top 1
  const mine = (await rpc('ana', 'get_ranking')).rows[0]
  await rpc('helper', 'admin_save_test', { p_id: mine.id, p: test({ top_comment: 'Otro', dealbreaker: 'Otra' }) })
  assert.deepEqual((await rpc('ana', 'get_ranking')).rows[0], mine)
  assert.ok(!(await rpc('tarde', 'get_ranking')).rows.some((r) => r.id === mine.id))
})

it('pistas en orden, sin filtrar nada antes, y puntuaciones bloqueadas desde la primera', async () => {
  await join('nuria', { full_name: 'Núria Pla', locality: 'Ademuz' }); await labelAll(db)
  const at = (col, when) => db.query(`update settings set ${col} = now() + $1::interval`, [when])
  await at('event_at', '3 days')
  const top = async () => (await rpc('nuria', 'get_ranking')).rows[0]
  const match = (await rpc('helper', 'admin_ranking', { p_id: id.nuria }))[0]
  await db.query(`update profiles set locality = 'Vilafamés', birth_year = birth_year where user_id = $1`, [match.id])
  const year = String((await db.query('select birth_year y from profiles where user_id = $1', [match.id])).rows[0].y)

  assert.deepEqual((await top()).clues, { year: { state: 'waiting' }, locality: { state: 'waiting' } })
  await fails(rpc('nuria', 'open_clue', { p_clue: 'year' }), 'too_early')
  await fails(rpc('nuria', 'open_clue', { p_clue: 'nombre' }), 'not_found')
  await fails(rpc(null, 'open_clue', { p_clue: 'year' }), 'permission denied')

  await at('clue_year_at', '-1 minute')
  assert.deepEqual((await top()).clues, { year: { state: 'ready' }, locality: { state: 'waiting' } })
  assert.equal(await rpc('nuria', 'open_clue', { p_clue: 'year' }), year)
  assert.deepEqual((await top()).clues.year, { state: 'open', value: year })
  await fails(rpc('nuria', 'open_clue', { p_clue: 'locality' }), 'too_early')
  assert.ok(!JSON.stringify(await top()).includes('Vilafamés'))

  // Bloqueo: nada que cambie una puntuación o un top 1
  const before = (await db.query('select * from scores order by a, b')).rows
  const p = profile({ full_name: 'Corregida Pla', locality: 'Ademuz' })
  for (const [who, fn, args] of [
    ['helper', 'admin_tag_answer', { p_id: id.nuria, p_tags: [1] }],
    ['helper', 'admin_tag_comment', { p_id: id.nuria, p_tags: [] }],
    ['helper', 'admin_delete_tag', { p_id: 1 }],
    ['helper', 'admin_delete_comment_tag', { p_id: 1 }],
    ['helper', 'admin_set_bonus', { p_a: id.nuria, p_b: match.id, p_points: 5 }],
    ['helper', 'admin_save_test', { p_id: id.nuria, p: test({ partner: 'friendship' }) }],
    ['helper', 'admin_save_profile', { p_id: id.nuria, p: { ...p, birth_year: 1999 } }],
    ['boss', 'admin_set_hidden', { p_id: match.id, p_hidden: true }],
  ]) await fails(rpc(who, fn, args), 'scores_frozen')
  await rpc('helper', 'admin_save_profile', { p_id: id.nuria, p }) // corregir el nombre sí se puede
  assert.deepEqual((await db.query('select * from scores order by a, b')).rows, before)
  assert.equal((await rpc('helper', 'get_me')).frozen, true)

  await at('clue_locality_at', '-1 minute')
  assert.equal(await rpc('nuria', 'open_clue', { p_clue: 'locality' }), 'Vilafamés')
  await at('event_at', '-1 minute')
  assert.equal((await top()).state, 'gift')
  assert.equal((await rpc('nuria', 'open_gift')).id, match.id)
  await at('clue_year_at', '5 days')
})

it('hasta la revelación solo se ven 20 personas; después, todas', async () => {
  for (let i = 0; i < 22; i++) await join(`m${i}`, { birth_year: 2004 - i, gender: i % 2 ? 'man' : 'woman' })
  await labelAll(db)
  await db.query(`update settings set event_at = now() + interval '9 days'`)
  const full = await rpc('helper', 'admin_ranking', { p_id: id.m3 })
  assert.ok(full.length > 21)
  const r = await rpc('m3', 'get_ranking')
  assert.deepEqual([r.rows.length, r.limited, r.rows.at(-1).pos], [20, true, 20])
  // Filtrando tampoco se pasa del puesto 20
  for (const p_gender of ['man', 'woman'])
    assert.ok((await rpc('m3', 'get_ranking', { p_gender })).rows.every((x) => x.pos <= 20))
  await fails(rpc('m3', 'get_user_profile', { p_id: full[20].id }), 'not_found')
  assert.equal((await rpc('m3', 'get_user_profile', { p_id: full[19].id })).pos, 20)
  await db.query(`update settings set event_at = now()`)
  const all = await rpc('m3', 'get_ranking')
  assert.deepEqual([all.rows.length, all.limited], [full.length, false])
  assert.equal((await rpc('m3', 'get_user_profile', { p_id: full[20].id })).pos, 21)
})

it('hace falta al menos un apellido', async () => {
  await user('solo')
  for (const full_name of ['', ' ', 'Ana', '  Ana  ']) await fails(rpc('solo', 'submit_profile', { p: profile({ full_name }) }), 'surname_required')
  await rpc('solo', 'submit_profile', { p: profile({ full_name: 'Ana  Gil' }) })
  assert.equal((await rpc('solo', 'get_me')).profile.full_name, 'Ana Gil')
})

it('un perfil sin localidad tiene que completarla, una sola vez, antes del test', async () => {
  await user('vieja')
  await rpc('vieja', 'submit_profile', { p: profile() })
  await fails(rpc('vieja', 'submit_locality', { p_locality: 'Gandia' }), 'already_submitted')
  await db.query('update profiles set locality = null where user_id = $1', [id.vieja])
  await fails(rpc('vieja', 'submit_test', { p: test() }), 'locality_required')
  await fails(rpc('vieja', 'submit_locality', { p_locality: ' ' }), 'invalid_profile')
  await rpc('vieja', 'submit_locality', { p_locality: '  Gandia ' })
  assert.equal((await rpc('vieja', 'get_me')).profile.locality, 'Gandia')
  await rpc('vieja', 'submit_test', { p: test() })
})

it('incidencias: inbox → quien la coge → histórico', async () => {
  const send = (who, p_message) => rpc(who, 'create_incident', { p_message })
  const alerts = async (who) => (await rpc(who, 'get_me')).alerts
  await fails(rpc(null, 'create_incident', { p_message: 'x' }), 'permission denied')
  for (const bad of ['  ', 'x'.repeat(1001), null]) await fails(send('ana', bad), 'invalid_message')
  await send('ana', 'Me equivoqué de curso'); await send('ana', 'Dos'); await send('ana', 'Tres')
  await fails(send('ana', 'Cuatro'), 'too_many_incidents')
  assert.deepEqual([await alerts('ana'), await alerts('helper'), await alerts('boss')], [0, 3, 3])
  const [one, two] = await rpc('helper', 'admin_list_incidents')
  assert.deepEqual([one.message, one.user_id, one.assigned_to], ['Me equivoqué de curso', id.ana, null])
  await fails(rpc('helper', 'admin_resolve_incident', { p_id: one.id }), 'incident_changed') // sin coger
  await rpc('boss', 'admin_set_role', { p_id: id.cris, p_admin: true })
  await rpc('helper', 'admin_claim_incident', { p_id: one.id })
  await fails(rpc('cris', 'admin_claim_incident', { p_id: one.id }), 'incident_changed')
  await fails(rpc('cris', 'admin_resolve_incident', { p_id: one.id }), 'incident_changed')
  await fails(rpc('cris', 'admin_release_incident', { p_id: one.id }), 'incident_changed')
  assert.deepEqual([await alerts('helper'), await alerts('cris')], [3, 2])
  await rpc('helper', 'admin_resolve_incident', { p_id: one.id, p_reply: 'Corregido' })
  const mine = (await rpc('ana', 'get_me')).incidents
  assert.deepEqual(mine.map((i) => [i.message, i.status, i.reply]),
    [['Tres', 'open', null], ['Dos', 'open', null], ['Me equivoqué de curso', 'resolved', 'Corregido']])
  assert.deepEqual((await rpc('inv', 'get_me')).incidents, []) // solo las propias
  // Quien deja de ser admin devuelve lo que tenía a medias
  await rpc('cris', 'admin_claim_incident', { p_id: two.id })
  await rpc('boss', 'admin_set_role', { p_id: id.cris, p_admin: false })
  const list = await rpc('helper', 'admin_list_incidents')
  assert.equal(list.find((i) => i.id === two.id).assigned_to, null)
  assert.ok(list.find((i) => i.id === one.id).resolved_at)
})

it('fecha límite de inscripción y contadores de lo que falta por etiquetar', async () => {
  const dates = await rpc('helper', 'admin_get_dates')
  const set = (p_signup, p_year, p_locality, p_top) => rpc('helper', 'admin_set_dates', { p_signup, p_year, p_locality, p_top })
  await fails(set('2030-01-02', '2030-01-01', '2030-01-03', '2030-01-04'), 'invalid_dates')
  await fails(set('2030-01-01', '2030-01-02', '2030-01-05', '2030-01-04'), 'invalid_dates')
  await fails(set('2030-01-01', null, '2030-01-03', '2030-01-04'), 'invalid_dates')
  await user('pronto'); await user('luego')
  await rpc('pronto', 'submit_profile', { p: profile() })
  const counts = async (who) => { const m = await rpc(who, 'get_me'); return [m.untagged_answers, m.untagged_comments] }
  const [a, c] = await counts('helper')
  await join('ultimo')
  assert.deepEqual(await counts('helper'), [a + 1, c + 1])
  await rpc('helper', 'admin_tag_answer', { p_id: id.ultimo, p_tags: [] })
  assert.deepEqual(await counts('helper'), [a, c + 1])
  assert.deepEqual(await counts('ana'), [0, 0])

  assert.equal((await rpc(null, 'get_signup')).open, true)
  await set('2020-01-01', '2030-01-01', '2030-01-02', '2030-01-03')
  assert.equal((await rpc(null, 'get_signup')).open, false)
  await fails(rpc('luego', 'submit_profile', { p: profile() }), 'signup_closed')
  await fails(rpc('pronto', 'submit_test', { p: test() }), 'signup_closed')
  await rpc('helper', 'admin_save_profile', { p_id: id.pronto, p: profile() }) // los admins sí pueden
  await db.query('update settings set event_at = $1, signup_until = $2', [dates.top, dates.signup])
})

it('borrar una cuenta elimina todos sus datos', async () => {
  await db.query(`delete from auth.users where id = $1`, [id.bea])
  const r = await db.query(`select (select count(*) from scores where a=$1 or b=$1)::int
    + (select count(*) from tests where user_id=$1)::int + (select count(*) from profiles where user_id=$1)::int n`, [id.bea])
  assert.equal(r.rows[0].n, 0)
})

/** Un test de cuando había nueve temas. */
const nineTopics = (o = {}) => { const t = test(); return { ...t, importance: { ...t.importance, friends: 5, family: 5 }, ...o } }

it('quitar dos temas conserva los tests ya hechos, también con uno de ellos de principal', async () => {
  const old = await createDb('20261230000009')
  const ids = []
  for (const n of ['x', 'y']) {
    const u = (await old.query(`insert into auth.users (email) values ('${n}@users.matecena.es') returning id`)).rows[0].id
    await call(old, u, 'submit_profile', { p: profile() })
    const t = nineTopics()
    if (n === 'y') Object.assign(t.importance, { friends: 0, music: 0 })
    await call(old, u, 'submit_test', { p: t })
    ids.push(u)
  }
  await old.query(`update tests set top_topic = 'friends' where user_id = $1`, [ids[1]])
  await migrate(old, '20261230000009')
  const rows = (await old.query('select importance i, top_comment c from tests')).rows
  assert.equal(rows.length, 2)
  for (const r of rows) { assert.deepEqual(Object.keys(r.i).sort(), Object.keys(test().importance).sort()); assert.ok(r.c) }
  // 480 si fueran iguales; música a distancia 5 sobre 70
  near((await old.query('select points::float p from scores')).rows[0].p, 480 - 5 - 10)

  // El administrador puede etiquetar y editar ese test sin que pierda su tema
  const boss = (await old.query(`insert into auth.users (email) values ('b@users.matecena.es') returning id`)).rows[0].id
  await old.query(`insert into roles values ($1, 'admin')`, [boss])
  const tag = await call(old, boss, 'admin_add_comment_tag', { p_topic: 'friends', p_es: 'Q', p_va: 'Q' })
  await call(old, boss, 'admin_tag_comment', { p_id: ids[1], p_tags: [tag] })
  await call(old, boss, 'admin_save_test', { p_id: ids[1], p: test({ top_topic: 'friends', dealbreaker: 'Otra' }) })
  assert.equal((await old.query('select count(*)::int n from test_comment_tags')).rows[0].n, 1)
  // Nadie más puede elegirlo; una página antigua con las nueve notas sigue valiendo
  await fails(call(old, boss, 'admin_save_test', { p_id: ids[0], p: nineTopics({ top_topic: 'family' }) }), 'outdated')
  await call(old, boss, 'admin_save_test', { p_id: ids[0], p: nineTopics() })
  assert.equal((await old.query('select importance i from tests where user_id = $1', [ids[0]])).rows[0].i.friends, undefined)
  await old.close()
})

it('la migración a varias etiquetas conserva las que ya estaban puestas', async () => {
  const old = await createDb('20261230000006')
  const u = (await old.query(`insert into auth.users (email) values ('x@users.matecena.es') returning id`)).rows[0].id
  await call(old, u, 'submit_profile', { p: profile() })
  await call(old, u, 'submit_test', { p: nineTopics() })
  await old.exec(`insert into comment_tags (topic, name_es, name_va) values ('sport', 'a', 'a'); update tests set top_tag_id = 1`)
  await migrate(old, '20261230000006', '20261230000007')
  assert.deepEqual((await old.query('select user_id, tag_id::int from test_comment_tags')).rows, [{ user_id: u, tag_id: 1 }])
  await old.close()
})
