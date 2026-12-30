import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorLine, SignupGate } from '../components/layout'
import { api, ApiError } from '../lib/api'
import { useAction, useApp } from '../lib/app'

export function Auth() {
  const { t, reload } = useApp()
  const { busy, error, run, setError } = useAction()
  const [register, setRegister] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [consent, setConsent] = useState(false)

  const submit = () =>
    run(async () => {
      if (!/^[a-z0-9_-]{3,30}$/i.test(username.trim())) throw new ApiError('invalid_username')
      if (register && password.length < 8) throw new ApiError('weak_password')
      if (register && !consent) throw new ApiError('consent_required')
      await (register ? api.signUp : api.signIn)(username, password)
      await reload()
    })
  const tab = (value: boolean, label: string) => (
    <button type="button" aria-pressed={register === value} onClick={() => { setRegister(value); setError(null) }}>{label}</button>
  )
  const form = (
    <form className="card stack" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <label>
        {t.auth.username}
        <input autoComplete="username" autoCapitalize="none" spellCheck={false} value={username}
          onChange={(e) => setUsername(e.target.value)} />
        {register && <small className="muted">{t.auth.usernameHint}</small>}
      </label>
      <label>
        {t.auth.password}
        <input type="password" autoComplete={register ? 'new-password' : 'current-password'} value={password}
          onChange={(e) => setPassword(e.target.value)} />
        {register && <small className="muted">{t.auth.passwordHint}</small>}
      </label>
      {register && (
        <label className="check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{t.auth.consent}</span>
        </label>
      )}
      <ErrorLine>{error}</ErrorLine>
      <button className="btn" disabled={busy || (register && !consent)}>{register ? t.auth.register : t.auth.login}</button>
    </form>
  )
  return (
    <div className="narrow stack">
      <h1 className="lead">{t.auth.intro}</h1>
      <div className="tabs">{tab(false, t.auth.login)}{tab(true, t.auth.register)}</div>
      {register ? <SignupGate>{form}</SignupGate> : form}
      <p className="muted center">{t.auth.forgot}</p>
      <p className="center"><Link to="/privacidad">{t.auth.privacy}</Link></p>
    </div>
  )
}
