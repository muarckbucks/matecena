import { useEffect, useState } from 'react'
import { Link, NavLink, useParams } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ErrorLine, Status } from '../components/layout'
import { api, type Answer, type CommentPair, type Tag } from '../lib/api'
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
                !u.name ? t.admin.noProfile : !u.has_test && t.admin.noTest].filter(Boolean).join(' · ')}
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
  const { t } = useApp()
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
      {rows.map((a) => <AnswerCard key={a.id} answer={a} tags={data.tags} onSaved={refresh} />)}
    </>
  )
}

function PairCard({ pair: p, onSaved }: { pair: CommentPair; onSaved: () => void }) {
  const { t } = useApp()
  const { busy, error, run } = useAction()
  return (
    <article className="card stack">
      <h3>{t.topics[p.topic]}</h3>
      <div className="pair">
        <div><small>{p.name_a}</small><p className="quote">{p.comment_a}</p></div>
        <div><small>{p.name_b}</small><p className="quote">{p.comment_b}</p></div>
      </div>
      <div className="row">
        {[0, 25, 50, 75, 100].map((n) => (
          <button key={n} type="button" className="btn ghost small" disabled={busy} aria-pressed={p.pct === n}
            onClick={async () => { if (await run(() => api.admin.reviewComment(p.a, p.b, n))) onSaved() }}>{n}%</button>
        ))}
        <form className="row" onSubmit={async (e) => {
          e.preventDefault()
          const n = Number(new FormData(e.currentTarget).get('pct'))
          if (await run(() => api.admin.reviewComment(p.a, p.b, n))) onSaved()
        }}>
          <input name="pct" type="number" min={0} max={100} required defaultValue={p.pct ?? ''} aria-label="%" className="num" />
          <button className="btn small" disabled={busy}>{t.common.save}</button>
        </form>
      </div>
      <ErrorLine>{error}</ErrorLine>
    </article>
  )
}

function Comments() {
  const { t } = useApp()
  const [reviewed, setReviewed] = useState(false)
  const { data, error, refresh } = useLoad(() => api.admin.comments(reviewed), String(reviewed))
  return (
    <>
      <p className="muted">{t.admin.commentsHelp}</p>
      <Reviewed value={reviewed} onChange={setReviewed} />
      {!data ? <Status error={error} retry={refresh} /> : (
        <>
          <p className="muted">{data.total ? t.admin.showing(data.pairs.length, data.total) : t.admin.nothing}</p>
          {data.pairs.map((p) => <PairCard key={`${p.a}${p.b}${p.pct}`} pair={p} onSaved={refresh} />)}
        </>
      )}
    </>
  )
}

/** Fecha en el formato de datetime-local, en la hora del dispositivo. */
const toLocal = (iso: string) => {
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function Event() {
  const { t } = useApp()
  const { data, error, refresh } = useLoad(api.admin.event, '')
  const save = useAction()
  const [value, setValue] = useState('')
  const [saved, setSaved] = useState(false)
  useEffect(() => { if (data) setValue(toLocal(data)) }, [data])
  if (!data) return <Status error={error} retry={refresh} />
  return (
    <form className="card stack" onSubmit={async (e) => {
      e.preventDefault()
      setSaved(await save.run(() => api.admin.setEvent(new Date(value).toISOString())))
    }}>
      <p className="muted">{t.admin.eventHelp}</p>
      <label>{t.admin.eventDate}
        <input type="datetime-local" required value={value} onChange={(e) => { setValue(e.target.value); setSaved(false) }} />
      </label>
      <ErrorLine>{save.error}</ErrorLine>
      {saved && <p role="status">{t.common.saved}</p>}
      <button className="btn" disabled={save.busy}>{t.common.save}</button>
    </form>
  )
}

const SECTIONS = { usuarios: Users, respuestas: Answers, comentarios: Comments, evento: Event }

export function Admin() {
  const { t } = useApp()
  const { section = 'usuarios' } = useParams()
  const Section = SECTIONS[section as keyof typeof SECTIONS] ?? Users
  return (
    <div className="stack">
      <h1>{t.admin.title}</h1>
      <nav className="tabs four" aria-label={t.admin.title}>
        <NavLink to="/admin/usuarios">{t.admin.users}</NavLink>
        <NavLink to="/admin/respuestas">{t.admin.answers}</NavLink>
        <NavLink to="/admin/comentarios">{t.admin.comments}</NavLink>
        <NavLink to="/admin/evento">{t.admin.event}</NavLink>
      </nav>
      <Section />
    </div>
  )
}
