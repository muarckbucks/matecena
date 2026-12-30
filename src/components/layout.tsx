import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { api } from '../lib/api'
import { errorText, formatDate, useApp, useLoad } from '../lib/app'
import { Badge, pendingTasks } from './Badge'
import { Bat, Heart, Pig, ProfileIcon, RankingIcon, TestIcon } from './icons'

export function Header() {
  const { t, lang, toggleLang } = useApp()
  return (
    <header className="header">
      <Link to="/" className="brand">
        <Heart />
        <span><b>matecena</b> <span className="edition">{t.edition}</span></span>
      </Link>
      <button type="button" className="lang" onClick={toggleLang} aria-label={t.switchLang} title={t.switchLang}
        lang={lang === 'es' ? 'ca-valencia' : 'es'}>
        {lang === 'es' ? <><Bat />val</> : <><Pig />cas</>}
      </button>
    </header>
  )
}

export function BottomNav() {
  const { t, me } = useApp()
  return (
    <nav className="nav" aria-label={t.nav.label}>
      <NavLink to="/test"><TestIcon />{t.nav.test}</NavLink>
      <NavLink to="/ranking"><RankingIcon />{t.nav.ranking}</NavLink>
      <NavLink to="/perfil"><ProfileIcon />{t.nav.profile}<Badge n={pendingTasks(me!)} label={t.admin.tasks} /></NavLink>
    </nav>
  )
}

/** Plazo de inscripción. Los hijos solo se muestran mientras está abierto. */
export function SignupGate({ children }: { children: ReactNode }) {
  const { t } = useApp()
  const { data, error, refresh } = useLoad(api.signup, '')
  if (!data) return <Status error={error} retry={refresh} />
  const date = formatDate(t, data.until)
  if (!data.open) return <p className="card">{t.signup.closed(date)}</p>
  return <><p className="muted">{t.signup.until(date)}</p>{children}</>
}

export function Status({ error, retry }: { error?: unknown; retry?: () => void }) {
  const { t } = useApp()
  if (!error) return <p className="muted center" role="status">{t.common.loading}</p>
  return (
    <div className="center stack">
      <p role="alert">{errorText(t, error)}</p>
      {retry && <button type="button" className="btn ghost" onClick={retry}>{t.common.retry}</button>}
    </div>
  )
}

export const ErrorLine = ({ children }: { children: ReactNode }) =>
  children ? <p className="error" role="alert">{children}</p> : null
