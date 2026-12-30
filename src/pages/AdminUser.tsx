import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Filters, NO_FILTERS } from '../components/Filters'
import { ErrorLine, Status } from '../components/layout'
import { fromDraft, ProfileForm, toDraft } from '../components/ProfileForm'
import { missing, TestForm, type TestDraft } from '../components/TestForm'
import { api, ApiError, type Account, type FullRow, type Profile, type TestAnswers } from '../lib/api'
import { useAction, useApp, useLoad } from '../lib/app'

function EditProfile({ id, profile }: { id: string; profile: Profile }) {
  const { t } = useApp()
  const { busy, error, run } = useAction()
  const [draft, setDraft] = useState(() => toDraft(profile))
  const [saved, setSaved] = useState(false)
  return (
    <ProfileForm value={draft} onChange={(d) => { setDraft(d); setSaved(false) }}
      onSubmit={async () => setSaved(await run(() => api.admin.saveProfile(id, fromDraft(draft))))}>
      <ErrorLine>{error}</ErrorLine>
      {saved && <p role="status">{t.common.saved}</p>}
      <button className="btn" disabled={busy}>{t.common.save}</button>
    </ProfileForm>
  )
}

function EditTest({ id, test }: { id: string; test: TestAnswers }) {
  const { t } = useApp()
  const { busy, error, run } = useAction()
  const [draft, setDraft] = useState<TestDraft>(test)
  const [saved, setSaved] = useState(false)
  const left = missing(draft)
  return (
    <div className="stack">
      <TestForm value={draft} onChange={(d) => { setDraft(d); setSaved(false) }} />
      <ErrorLine>{left.length ? t.test.missing(left) : error}</ErrorLine>
      {saved && <p role="status">{t.common.saved}</p>}
      <button type="button" className="btn" disabled={busy || left.length > 0}
        onClick={async () => setSaved(await run(() => api.admin.saveTest(id, draft as TestAnswers)))}>{t.common.save}</button>
    </div>
  )
}

function BonusDialog({ id, name, row, onClose, onSaved }: {
  id: string; name: string; row: FullRow; onClose: () => void; onSaved: () => void
}) {
  const { t } = useApp()
  const { busy, error, run } = useAction()
  const [points, setPoints] = useState(String(row.bonus))
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby="bonus-title" onCancel={(e) => { e.preventDefault(); onClose() }}>
      <form onSubmit={async (e) => {
        e.preventDefault()
        if (await run(() => api.admin.setBonus(id, row.id, Number(points)))) onSaved()
      }}>
        <h2 id="bonus-title">{t.admin.bonusFor(name, row.name)}</h2>
        <p className="muted">{t.admin.bonusHelp}</p>
        <label>{t.admin.bonus}
          <input type="number" inputMode="decimal" min={0} max={440} step="any" required value={points}
            onChange={(e) => setPoints(e.target.value)} />
        </label>
        <ErrorLine>{error}</ErrorLine>
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>{t.common.cancel}</button>
          <button className="btn" disabled={busy}>{t.common.save}</button>
        </div>
      </form>
    </dialog>
  )
}

function FullRanking({ id, name }: { id: string; name: string }) {
  const { t } = useApp()
  const [filters, setFilters] = useState(NO_FILTERS)
  const { data, error, refresh } = useLoad(() => api.admin.ranking(id, filters), id + JSON.stringify(filters))
  const [editing, setEditing] = useState<FullRow | null>(null)
  return (
    <div className="stack">
      <Filters value={filters} onChange={setFilters} />
      {!data ? <Status error={error} retry={refresh} /> : data.length === 0 ? <p className="muted">{t.admin.nothing}</p> : (
        <ol className="rank">
          {data.map((r) => (
            <li key={r.id} className="rank-row">
              <span className="pos">{r.pos}</span>
              <span className="who"><Link to={`/admin/usuario/${r.id}`}>{r.name}</Link></span>
              <span className="pct">{Math.round(r.pct)}%</span>
              <button type="button" className="btn ghost small" aria-label={t.admin.bonusFor(name, r.name)}
                title={t.admin.bonus} onClick={() => setEditing(r)}>+{r.bonus || ''}</button>
            </li>
          ))}
        </ol>
      )}
      {editing && (
        <BonusDialog id={id} name={name} row={editing} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); refresh() }} />
      )}
    </div>
  )
}

function HideButton({ user, refresh }: { user: Account; refresh: () => void }) {
  const { t, me, reload } = useApp()
  const { busy, error, run } = useAction()
  if (me!.role !== 'superadmin') return null
  return (
    <>
      <button type="button" className="btn ghost" disabled={busy} onClick={async () => {
        if (!(await run(() => api.admin.setHidden(user.id, !user.hidden)))) return
        refresh()
        if (user.id === me!.id) void reload()
      }}>{user.hidden ? t.admin.unhide : t.admin.hide}</button>
      <ErrorLine>{error}</ErrorLine>
    </>
  )
}

function AccountActions({ user, refresh }: { user: Account; refresh: () => void }) {
  const { t, me } = useApp()
  const navigate = useNavigate()
  const { busy, error, run } = useAction()
  const [password, setPassword] = useState('')
  const [saved, setSaved] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const isSuper = me!.role === 'superadmin'
  if (user.role === 'superadmin' || (user.role === 'admin' && !isSuper)) return null
  return (
    <section className="card stack">
      <h2>{t.admin.account}</h2>
      {isSuper && (
        <button type="button" className="btn ghost" disabled={busy}
          onClick={async () => { if (await run(() => api.admin.setRole(user.id, !user.role))) refresh() }}>
          {user.role ? t.admin.removeAdmin : t.admin.makeAdmin}
        </button>
      )}
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault()
        const ok = await run(async () => {
          if (password.length < 8) throw new ApiError('weak_password')
          await api.admin.account({ action: 'reset_password', id: user.id, password })
        })
        setSaved(ok)
        if (ok) setPassword('')
      }}>
        <label>{t.admin.resetPassword}
          <input autoComplete="off" value={password} onChange={(e) => { setPassword(e.target.value); setSaved(false) }} />
          <small className="muted">{t.auth.passwordHint}</small>
        </label>
        {saved && <p role="status">{t.common.saved}</p>}
        <button className="btn ghost" disabled={busy}>{t.common.save}</button>
      </form>
      <ErrorLine>{error}</ErrorLine>
      <button type="button" className="btn danger" disabled={busy} onClick={() => setDeleting(true)}>{t.admin.deleteAccount}</button>
      {deleting && (
        <ConfirmDialog danger title={t.admin.deleteTitle} body={t.admin.deleteBody} yes={t.admin.deleteAccount}
          onYes={async () => {
            if (await run(() => api.admin.account({ action: 'delete_account', id: user.id }))) navigate('/admin/usuarios')
          }}
          onClose={() => setDeleting(false)} />
      )}
    </section>
  )
}

export function AdminUser() {
  const { t } = useApp()
  const { id = '' } = useParams()
  const { data, error, refresh } = useLoad(() => api.admin.user(id), id)
  // Al pasar de una persona a otra, no se enseñan los datos de la anterior.
  const user = data?.id === id ? data : undefined
  return (
    <div className="stack" key={id}>
      <Link to="/admin/usuarios">← {t.common.back}</Link>
      {!user ? <Status error={error ?? (data === null ? new ApiError('not_found') : undefined)} retry={refresh} /> : (
        <>
          <div>
            <h1>{user.profile?.full_name ?? user.username}</h1>
            <p className="muted">@{user.username}{user.role && ` · ${user.role === 'admin' ? t.admin.roleAdmin : t.admin.roleSuper}`}{user.hidden && ` · ${t.admin.hidden}`}</p>
          </div>
          {user.test && !user.ready && <p className="card">{t.admin.notReadyHelp}</p>}
          {user.test && <details open><summary>{t.admin.fullRanking}</summary><FullRanking id={id} name={user.profile!.full_name} /></details>}
          {user.profile ? <details><summary>{t.admin.profile}</summary><EditProfile id={id} profile={user.profile} /></details>
            : <p className="muted">{t.admin.noProfile}</p>}
          {user.test ? <details><summary>{t.admin.test}</summary><EditTest id={id} test={user.test} /></details>
            : user.profile && <p className="muted">{t.admin.noTest}</p>}
          <HideButton user={user} refresh={refresh} />
          <AccountActions user={user} refresh={refresh} />
        </>
      )}
    </div>
  )
}
