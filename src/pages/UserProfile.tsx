import { useNavigate, useParams } from 'react-router-dom'
import { Heart } from '../components/icons'
import { Status } from '../components/layout'
import { ProfileView } from '../components/ProfileForm'
import { api, type Best } from '../lib/api'
import { useApp, useLoad } from '../lib/app'
import type { Dict } from '../i18n/es'

function bestText(t: Dict, b: Best) {
  switch (b?.kind) {
    case 'topic': return t.user.topic(t.topics[b.key])
    case 'value': return t.user.value(t.values[b.key])
    case 'department': return t.user.department(t.departments[b.key])
    case 'trait': return t.user.trait(t.traits[b.key][b.side])
    case 'year': return t.user.year
    default: return t.user.none
  }
}

export function UserProfile() {
  const { t } = useApp()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data, error, refresh } = useLoad(() => api.userProfile(id), id)
  return (
    <div className="stack">
      <button type="button" className="link start" onClick={() => navigate('/ranking')}>← {t.common.back}</button>
      {!data ? <Status error={error} retry={refresh} /> : (
        <>
          <div>
            <h1>{data.profile.full_name}</h1>
            <p><strong className="pct">{Math.round(data.pct)}%</strong> {t.user.compat}</p>
          </div>
          <section className="card best">
            <Heart />
            <div><h2>{t.user.best}</h2><p>{bestText(t, data.best)}</p></div>
          </section>
          <ProfileView profile={data.profile} />
        </>
      )}
    </div>
  )
}
