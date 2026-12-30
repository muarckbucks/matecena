import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Badge, pendingTasks } from '../components/Badge'
import { Contact, MyIncidents } from '../components/Incidents'
import { ErrorLine, SignupGate } from '../components/layout'
import { emptyProfile, fromDraft, LocalityInput, ProfileForm, ProfileView } from '../components/ProfileForm'
import { api, ApiError } from '../lib/api'
import { useAction, useApp } from '../lib/app'
import { useDraft } from '../lib/draft'

function Create() {
  const { t, me, reload } = useApp()
  const navigate = useNavigate()
  const { busy, error, run } = useAction()
  const [draft, setDraft, clear] = useDraft(`profile:${me!.id}`, emptyProfile)
  const [asking, setAsking] = useState(false)
  const send = () =>
    run(async () => {
      await api.submitProfile(fromDraft(draft))
      clear()
      await reload()
      navigate('/test')
    })
  return (
    <>
      <h1>{t.profile.createTitle}</h1>
      <p className="muted">{t.profile.createIntro}</p>
      <ProfileForm value={draft} onChange={setDraft} onSubmit={() => setAsking(true)}>
        <Link to="/privacidad">{t.profile.readPrivacy}</Link>
        <ErrorLine>{error}</ErrorLine>
        <button className="btn" disabled={busy}>{t.profile.finish}</button>
      </ProfileForm>
      {asking && (
        <ConfirmDialog wait={5} title={t.confirm.title} body={t.confirm.body} yes={t.confirm.yes}
          onYes={send} onClose={() => setAsking(false)} />
      )}
    </>
  )
}

/** Para perfiles creados antes de que se preguntara la localidad. */
function AddLocality() {
  const { t, reload } = useApp()
  const { busy, error, run } = useAction()
  const [locality, setLocality] = useState('')
  const [asking, setAsking] = useState(false)
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); setAsking(true) }}>
      <p>{t.profile.localityMissing}</p>
      <LocalityInput value={locality} onChange={setLocality} />
      <ErrorLine>{error}</ErrorLine>
      <button className="btn" disabled={busy}>{t.profile.finish}</button>
      {asking && (
        <ConfirmDialog wait={5} title={t.confirm.title} body={t.confirm.body} yes={t.confirm.yes}
          onYes={() => run(async () => { await api.submitLocality(locality); await reload() })} onClose={() => setAsking(false)} />
      )}
    </form>
  )
}

function ChangePassword() {
  const { t } = useApp()
  const { busy, error, run } = useAction()
  const [password, setPassword] = useState('')
  const [saved, setSaved] = useState(false)
  return (
    <details className="card">
      <summary>{t.profile.changePassword}</summary>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault()
        setSaved(false)
        const ok = await run(async () => {
          if (password.length < 8) throw new ApiError('weak_password')
          await api.changePassword(password)
        })
        if (ok) { setSaved(true); setPassword('') }
      }}>
        <label>
          {t.profile.newPassword}
          <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <small className="muted">{t.auth.passwordHint}</small>
        </label>
        <ErrorLine>{error}</ErrorLine>
        {saved && <p role="status">{t.common.saved}</p>}
        <button className="btn" disabled={busy}>{t.common.save}</button>
      </form>
    </details>
  )
}

export function Profile() {
  const { t, me } = useApp()
  return (
    <div className="stack">
      {me!.profile ? (
        <>
          <div>
            <h1>{me!.profile.full_name}</h1>
            <p className="muted">@{me!.username}</p>
          </div>
          {me!.profile.locality === null && <SignupGate><AddLocality /></SignupGate>}
          <ProfileView profile={me!.profile} />
          <p className="muted">{t.profile.readonly}</p>
        </>
      ) : <SignupGate><Create /></SignupGate>}
      {me!.hidden && <p className="muted">{t.profile.hidden}</p>}
      {me!.role && (
        <Link className="btn ghost" to={me!.alerts ? '/admin/incidencias' : '/admin'}>{t.profile.admin} <Badge n={pendingTasks(me!)} label={t.admin.tasks} /></Link>
      )}
      {me!.role && <MyIncidents />}
      <Contact />
      <ChangePassword />
      <div className="row between">
        <Link to="/privacidad">{t.auth.privacy}</Link>
        <button type="button" className="link" onClick={() => void api.signOut()}>{t.profile.logout}</button>
      </div>
    </div>
  )
}
