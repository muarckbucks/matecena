import { useEffect, useState } from 'react'
import { Link, NavLink, useParams } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Badge } from '../components/Badge'
import { Incidents } from '../components/Incidents'
import { ErrorLine, Status } from '../components/layout'
import { api, type Dates as DateValues, type Answer, type Comment, type CommentTag, type Tag } from '../lib/api'
import { useAction, useApp, useLoad } from '../lib/app'

function Users() {
  const { t } = useApp()
  const { data, error, refresh } = useLoad(api.admin.users, '')
  const [q, setQ] = useState('')
  if (!data) return <Status error={error} retry={refresh} />
  const rows = data.filter((u) => `${u.name ?? ''} ${u.username}`.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <>
      <label>{t.admin.search}<input type="search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <p className="muted">{t.admin.showing(rows.length, data.length)}</p>
      <ul className="rank">
        {rows.map((u) => (
          <li key={u.id} className="rank-row">
            <span className="who"><Link to={`/admin/usuario/${u.id}`}>{u.name ?? u.username}</Link><small>@{u.username}</small></span>
            <small>
              {[u.role && (u.role === 'superadmin' ? t.admin.roleSuper : t.admin.roleAdmin),
                u.hidden && t.admin.hidden,
                !u.name ? t.admin.noProfile : !u.has_test ? t.admin.noTest : !u.ready && t.admin.notReady].filter(Boolean).join(' · ')}
            </small>
          </li>
        ))}
      </ul>
    </>
  )
}

function Reviewed({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const { t } = useApp()
  return (
    <div className="tabs">
      <button type="button" aria-pressed={!value} onClick={() => onChange(false)}>{t.admin.pending}</button>
      <button type="button" aria-pressed={value} onClick={() => onChange(true)}>{t.admin.reviewed}</button>
    </div>
  )
}

function AnswerCard({ answer, tags, onSaved }: { answer: Answer; tags: Tag[]; onSaved: () => void }) {
  const { t, lang } = useApp()
  const { busy, error, run } = useAction()
  const [picked, setPicked] = useState(answer.tags)
  return (
    <article className="card stack">
      <div><h3><Link to={`/admin/usuario/${answer.id}`}>{answer.name}</Link></h3><p className="quote">{answer.text}</p></div>
      <div className="chips">
        {tags.map((g) => (
          <label key={g.id} className="chip">
            <input type="checkbox" checked={picked.includes(g.id)}
              onChange={() => setPicked(picked.includes(g.id) ? picked.filter((x) => x !== g.id) : [...picked, g.id])} />
            <span>{g[lang]}</span>
          </label>
        ))}
      </div>
      <ErrorLine>{error}</ErrorLine>
      <button type="button" className="btn" disabled={busy}
        onClick={async () => { if (await run(() => api.admin.tagAnswer(answer.id, picked))) onSaved() }}>{t.common.save}</button>
    </article>
  )
}

function Tags({ tags, onChanged }: { tags: Tag[]; onChanged: () => void }) {
  const { t, lang } = useApp()
  const { busy, error, run } = useAction()
  const [es, setEs] = useState('')
  const [va, setVa] = useState('')
  const [deleting, setDeleting] = useState<Tag | null>(null)
  return (
    <details className="card">
      <summary>{t.admin.tags}</summary>
      <div className="stack">
        <div className="chips">
          {tags.map((g) => (
            <span key={g.id} className="tag">{g[lang]}
              <button type="button" aria-label={t.admin.deleteTag(g[lang])} onClick={() => setDeleting(g)}>×</button>
            </span>
          ))}
        </div>
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault()
          if (await run(() => api.admin.addTag(es, va))) { setEs(''); setVa(''); onChanged() }
        }}>
          <label>{t.admin.tagEs}<input required maxLength={60} value={es} onChange={(e) => setEs(e.target.value)} /></label>
          <label>{t.admin.tagVa}<input required maxLength={60} value={va} onChange={(e) => setVa(e.target.value)} /></label>
          <ErrorLine>{error}</ErrorLine>
          <button className="btn ghost" disabled={busy}>{t.admin.addTag}</button>
        </form>
      </div>
      {deleting && (
        <ConfirmDialog danger title={`${t.admin.deleteTag(deleting[lang])}?`} body={t.admin.deleteTagBody} yes={t.admin.delete}
          onYes={async () => { if (await run(() => api.admin.deleteTag(deleting.id))) onChanged() }}
          onClose={() => setDeleting(null)} />
      )}
    </details>
  )
}

function Answers() {
  const { t, reload } = useApp()
  const [reviewed, setReviewed] = useState(false)
  const { data, error, refresh } = useLoad(api.admin.answers, '')
  if (!data) return <Status error={error} retry={refresh} />
  const rows = data.answers.filter((a) => a.reviewed === reviewed)
  return (
    <>
      <p className="muted">{t.admin.answersHelp}</p>
      <Tags tags={data.tags} onChanged={refresh} />
      <Reviewed value={reviewed} onChange={setReviewed} />
      {rows.length === 0 && <p className="muted">{t.admin.nothing}</p>}
      {rows.map((a) => <AnswerCard key={a.id} answer={a} tags={data.tags} onSaved={() => { refresh(); void reload() }} />)}
    </>
  )
}

function CommentCard({ comment: c, tags, onChanged }: { comment: Comment; tags: CommentTag[]; onChanged: () => void }) {
  const { t, lang } = useApp()
  const { busy, error, run } = useAction()
  const [chosen, setPicked] = useState(c.tags)
  const [es, setEs] = useState('')
  const [va, setVa] = useState('')
  // Descarta las que se hayan borrado mientras tanto.
  const picked = chosen.filter((x) => tags.some((g) => g.id === x))
  return (
    <article className="card stack">
      <div>
        <h3><Link to={`/admin/usuario/${c.id}`}>{c.name}</Link></h3>
        <p className="quote"><span className="muted">{t.topics[c.topic]}:</span> {c.text}</p>
      </div>
      {tags.length > 0 && (
        <div className="chips">
          {tags.map((g) => (
            <label key={g.id} className="chip">
              <input type="checkbox" checked={picked.includes(g.id)}
                onChange={() => setPicked(picked.includes(g.id) ? picked.filter((x) => x !== g.id) : [...picked, g.id])} />
              <span>{g[lang]}</span>
            </label>
          ))}
        </div>
      )}
      <details>
        <summary>{t.admin.newTag}</summary>
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault()
          const ok = await run(async () => {
            const id = await api.admin.addCommentTag(c.topic, es, va)
            setPicked([...picked, id])
          })
          if (ok) { setEs(''); setVa(''); onChanged() }
        }}>
          <label>{t.admin.tagEs}<input required maxLength={60} value={es} onChange={(e) => setEs(e.target.value)} /></label>
          <label>{t.admin.tagVa}<input required maxLength={60} value={va} onChange={(e) => setVa(e.target.value)} /></label>
          <button className="btn ghost" disabled={busy}>{t.admin.createAssign}</button>
        </form>
      </details>
      <ErrorLine>{error}</ErrorLine>
      <button type="button" className="btn" disabled={busy || (!picked.length && !c.tags.length)}
        onClick={async () => { if (await run(() => api.admin.tagComment(c.id, picked))) onChanged() }}>{t.common.save}</button>
    </article>
  )
}

function CommentTags({ tags, onChanged }: { tags: CommentTag[]; onChanged: () => void }) {
  const { t, lang } = useApp()
  const { error, run } = useAction()
  const [deleting, setDeleting] = useState<CommentTag | null>(null)
  if (!tags.length) return null
  return (
    <details className="card">
      <summary>{t.admin.tags}</summary>
      <div className="chips">
        {tags.map((g) => (
          <span key={g.id} className="tag">{t.topics[g.topic]}: {g[lang]}
            <button type="button" aria-label={t.admin.deleteTag(g[lang])} onClick={() => setDeleting(g)}>×</button>
          </span>
        ))}
      </div>
      <ErrorLine>{error}</ErrorLine>
      {deleting && (
        <ConfirmDialog danger title={`${t.admin.deleteTag(deleting[lang])}?`} body={t.admin.deleteTagBody} yes={t.admin.delete}
          onYes={async () => { if (await run(() => api.admin.deleteCommentTag(deleting.id))) onChanged() }}
          onClose={() => setDeleting(null)} />
      )}
    </details>
  )
}

function Comments() {
  const { t, reload } = useApp()
  const [reviewed, setReviewed] = useState(false)
  const { data, error, refresh } = useLoad(api.admin.comments, '')
  const changed = () => { refresh(); void reload() }
  if (!data) return <Status error={error} retry={refresh} />
  const rows = data.comments.filter((c) => (c.tags.length > 0) === reviewed)
  return (
    <>
      <p className="muted">{t.admin.commentsHelp}</p>
      <CommentTags tags={data.tags} onChanged={changed} />
      <Reviewed value={reviewed} onChange={setReviewed} />
      {rows.length === 0 && <p className="muted">{t.admin.nothing}</p>}
      {rows.map((c) => (
        <CommentCard key={c.id} comment={c} tags={data.tags.filter((g) => g.topic === c.topic)} onChanged={changed} />
      ))}
    </>
  )
}

const two = (n: number) => String(n).padStart(2, '0')
const range = (n: number) => Array.from({ length: n }, (_, i) => two(i))
/** Partes de una fecha en la hora del dispositivo. */
const split = (iso: string) => {
  const d = new Date(iso)
  return { day: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, hour: two(d.getHours()), minute: two(d.getMinutes()) }
}
type Parts = ReturnType<typeof split>
const daysIn = (y: string, m: string) => new Date(Number(y), Number(m), 0).getDate()
const join = (p: Parts) => new Date(`${p.day}T${p.hour}:${p.minute}`).toISOString()

/** Día/mes/año y hora en 24 h. El control nativo usa el formato del idioma del navegador. */
function DateTime({ label, help, value, onChange }: { label: string; help: string; value: Parts; onChange: (p: Parts) => void }) {
  const { t } = useApp()
  const part = (name: string, current: string, options: string[], set: (v: string) => void) => (
    <label>{name}
      <select value={current} onChange={(e) => set(e.target.value)}>
        {options.map((x) => <option key={x}>{x}</option>)}
      </select>
    </label>
  )
  const select = (key: 'hour' | 'minute', n: number) =>
    part(t.admin[key], value[key], range(n), (v) => onChange({ ...value, [key]: v }))
  const [year, month, day] = value.day.split('-')
  const thisYear = new Date().getFullYear()
  const years = [...new Set([year, ...[-1, 0, 1, 2, 3].map((n) => String(thisYear + n))])].sort()
  // Al pasar a un mes más corto, el día 31 se queda en el último que exista.
  const setDate = (y: string, m: string, d: string) =>
    onChange({ ...value, day: `${y}-${m}-${Number(d) > daysIn(y, m) ? daysIn(y, m) : d}` })
  return (
    <fieldset className="stack">
      <legend><h2>{label}</h2></legend>
      <p className="muted">{help}</p>
      <div className="datetime">
        <div className="date">
          {part(t.admin.day, day, range(daysIn(year, month) + 1).slice(1), (d) => setDate(year, month, d))}
          {part(t.admin.month, month, range(13).slice(1), (m) => setDate(year, m, day))}
          {part(t.admin.year, year, years, (y) => setDate(y, month, day))}
        </div>
        {select('hour', 24)}
        {select('minute', 60)}
      </div>
    </fieldset>
  )
}

const EVENTS = ['signup', 'year', 'locality', 'top'] as const
const each = <A, B>(d: Record<(typeof EVENTS)[number], A>, fn: (a: A) => B) =>
  ({ signup: fn(d.signup), year: fn(d.year), locality: fn(d.locality), top: fn(d.top) })

function Dates() {
  const { t, reload } = useApp()
  const { data, error, refresh } = useLoad<DateValues>(api.admin.dates, '')
  const save = useAction()
  const [value, setValue] = useState<Record<(typeof EVENTS)[number], Parts> | null>(null)
  const [saved, setSaved] = useState(false)
  useEffect(() => { if (data) setValue(each(data, split)) }, [data])
  if (!value) return <Status error={error} retry={refresh} />
  return (
    <form className="card stack dates" onSubmit={async (e) => {
      e.preventDefault()
      setSaved(await save.run(() => api.admin.setDates(each(value, join))))
      void reload()
    }}>
      {EVENTS.map((k) => (
        <DateTime key={k} label={t.admin.dates[k][0]} help={t.admin.dates[k][1]} value={value[k]}
          onChange={(p) => { setValue({ ...value, [k]: p }); setSaved(false) }} />
      ))}
      <p className="muted">{t.admin.datesHelp}</p>
      <ErrorLine>{save.error}</ErrorLine>
      {saved && <p role="status">{t.common.saved}</p>}
      <button className="btn" disabled={save.busy}>{t.common.save}</button>
    </form>
  )
}

const SECTIONS = { usuarios: Users, respuestas: Answers, comentarios: Comments, evento: Dates, incidencias: Incidents }

export function Admin() {
  const { t, me } = useApp()
  const { section = 'usuarios' } = useParams()
  const Section = SECTIONS[section as keyof typeof SECTIONS] ?? Users
  return (
    <div className="stack">
      <h1>{t.admin.title}</h1>
      <nav className="tabs three" aria-label={t.admin.title}>
        <NavLink to="/admin/incidencias">{t.incidents.title} <Badge n={me!.alerts} label={t.incidents.alerts} /></NavLink>
        <NavLink to="/admin/usuarios">{t.admin.users}</NavLink>
        <NavLink to="/admin/respuestas">{t.admin.answers} <Badge n={me!.untagged_answers} label={t.admin.untagged} /></NavLink>
        <NavLink to="/admin/comentarios">{t.admin.comments} <Badge n={me!.untagged_comments} label={t.admin.untagged} /></NavLink>
        <NavLink to="/admin/evento">{t.admin.event}</NavLink>
      </nav>
      {me!.frozen && <p className="card">{t.admin.frozen}</p>}
      <Section />
    </div>
  )
}
