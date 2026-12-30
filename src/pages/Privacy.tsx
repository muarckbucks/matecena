import { Link } from 'react-router-dom'
import { useApp } from '../lib/app'

export function Privacy() {
  const { t } = useApp()
  return (
    <div className="stack">
      <Link to="/">← {t.common.back}</Link>
      <h1>{t.privacy.title}</h1>
      {t.privacy.items.map(([title, body]) => <section key={title}><h2>{title}</h2><p>{body}</p></section>)}
    </div>
  )
}
