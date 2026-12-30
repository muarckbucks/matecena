import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type Incident } from '../lib/api'
import { useAction, useApp, useLoad } from '../lib/app'
import { ErrorLine, Status } from './layout'

const useDate = () => {
  const { t } = useApp()
  return (iso: string) =>
    new Date(iso).toLocaleString(t.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function Badge({ n }: { n: number }) {
  const { t } = useApp()
  return n > 0 ? <span className="badge"><span aria-hidden="true">{n}</span><span className="sr">{t.incidents.alerts(n)}</span></span> : null
}

function ContactDialog({ onClose, onSent }: { onClose: () => void; onSent: () => void }) {
  const { t } = useApp()
  const { busy, error, run } = useAction()
  const [message, setMessage] = useState('')
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby="contact-title" onCancel={(e) => { e.preventDefault(); onClose() }}>
      <form onSubmit={async (e) => {
        e.preventDefault()
        if (await run(() => api.createIncident(message))) onSent()
      }}>
        <h2 id="contact-title">{t.contact.button}</h2>
        <p className="muted">{t.contact.help}</p>
        <label>{t.contact.message}
          <textarea rows={5} required maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />
        </label>
        <ErrorLine>{error}</ErrorLine>
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>{t.common.cancel}</button>
          <button className="btn" disabled={busy || !message.trim()}>{t.contact.send}</button>
        </div>
      </form>
    </dialog>
  )
}

/** Botón del perfil para escribir a los administradores, con los mensajes ya enviados. */
export function Contact() {
  const { t, me, reload } = useApp()
  const date = useDate()
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  return (
    <>
      <button type="button" className="btn ghost" onClick={() => { setOpen(true); setSent(false) }}>{t.contact.button}</button>
      {sent && <p role="status">{t.contact.sent}</p>}
      {me!.incidents.length > 0 && (
        <section className="card stack">
          <h2>{t.contact.mine}</h2>
          {me!.incidents.map((i) => (
            <article key={i.id} className="message">
              <small className="muted">{date(i.created_at)} · {t.contact.status[i.status]}</small>
              <p className="quote">{i.message}</p>
              {i.reply && <p className="quote reply"><strong>{t.contact.reply}:</strong> {i.reply}</p>}
            </article>
          ))}
        </section>
      )}
      {open && (
        <ContactDialog onClose={() => setOpen(false)} onSent={() => { setOpen(false); setSent(true); void reload() }} />
      )}
    </>
  )
}

function IncidentCard({ incident: i, onChanged }: { incident: Incident; onChanged: () => void }) {
  const { t, me } = useApp()
  const date = useDate()
  const { busy, error, run } = useAction()
  const [reply, setReply] = useState('')
  // Si falla porque otra persona se ha adelantado, la lista también se actualiza.
  const act = async (fn: () => Promise<unknown>) => { if (await run(fn)) onChanged() }
  const canManage = i.assigned_to && !i.resolved_at && (i.assigned_to === me!.id || me!.role === 'superadmin')
  return (
    <article className="card stack">
      <div>
        <h3><Link to={`/admin/usuario/${i.user_id}`}>{i.name}</Link></h3>
        <small className="muted">
          {date(i.created_at)}
          {i.assigned_name && ` · ${(i.resolved_at ? t.incidents.doneBy : t.incidents.by)(i.assigned_name)}`}
        </small>
        <p className="quote">{i.message}</p>
        {i.reply && <p className="quote reply"><strong>{t.contact.reply}:</strong> {i.reply}</p>}
      </div>
      {!i.assigned_to && !i.resolved_at && (
        <button type="button" className="btn" disabled={busy} onClick={() => act(() => api.admin.claimIncident(i.id))}>{t.incidents.claim}</button>
      )}
      {canManage && (
        <>
          <label>{t.incidents.reply}
            <textarea rows={2} maxLength={1000} value={reply} onChange={(e) => setReply(e.target.value)} />
          </label>
          <div className="row">
            <button type="button" className="btn" disabled={busy} onClick={() => act(() => api.admin.resolveIncident(i.id, reply))}>{t.incidents.resolve}</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => act(() => api.admin.releaseIncident(i.id))}>{t.incidents.release}</button>
          </div>
        </>
      )}
      <ErrorLine>{error}</ErrorLine>
    </article>
  )
}

const VIEWS = {
  inbox: (i: Incident) => !i.assigned_to && !i.resolved_at,
  active: (i: Incident) => !!i.assigned_to && !i.resolved_at,
  history: (i: Incident) => !!i.resolved_at,
}

/** Sección del panel de administración. */
export function Incidents() {
  const { t, reload } = useApp()
  const [view, setView] = useState<keyof typeof VIEWS>('inbox')
  const { data, error, refresh } = useLoad(api.admin.incidents, view)
  if (!data) return <Status error={error} retry={refresh} />
  const rows = data.filter(VIEWS[view])
  if (view === 'history') rows.reverse()
  return (
    <>
      <div className="tabs">
        {(['inbox', 'active', 'history'] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
            {t.incidents[v]}{v !== 'history' && ` (${data.filter(VIEWS[v]).length})`}
          </button>
        ))}
      </div>
      {rows.length === 0 && <p className="muted">{t.admin.nothing}</p>}
      {rows.map((i) => <IncidentCard key={i.id} incident={i} onChanged={() => { refresh(); void reload() }} />)}
    </>
  )
}

/** En el perfil de cada administrador: las que está gestionando. */
export function MyIncidents() {
  const { t, me, reload } = useApp()
  const { data, refresh } = useLoad(api.admin.incidents, String(me!.alerts))
  const rows = data?.filter((i) => VIEWS.active(i) && i.assigned_to === me!.id) ?? []
  if (!rows.length) return null
  return (
    <section className="stack">
      <h2>{t.incidents.mine}</h2>
      {rows.map((i) => <IncidentCard key={i.id} incident={i} onChanged={() => { refresh(); void reload() }} />)}
    </section>
  )
}
