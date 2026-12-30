import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Filters, hasFilters, NO_FILTERS } from '../components/Filters'
import { GiftReveal } from '../components/GiftReveal'
import { GiftIcon, LockIcon } from '../components/icons'
import { ErrorLine, Status } from '../components/layout'
import { api, type Gift, type Row } from '../lib/api'
import { useAction, useApp, useLoad } from '../lib/app'

/** Filas de relleno: no hay ningún dato real detrás. */
function Shaded() {
  const { t } = useApp()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  return (
    <>
      <button type="button" className="shaded" aria-label={t.ranking.needTest} onClick={() => setAsking(true)}>
        {[92, 87, 81, 76, 70, 64].map((pct, i) => (
          <span key={pct} className="rank-row">
            <span className="pos">{i + 1}</span><span className="bar" style={{ width: `${40 + ((i * 17) % 35)}%` }} /><span className="pct">{pct}%</span>
          </span>
        ))}
      </button>
      {asking && (
        <ConfirmDialog title={t.ranking.needTest} yes={t.ranking.goTest}
          onYes={() => navigate('/test')} onClose={() => setAsking(false)} />
      )}
    </>
  )
}

function List() {
  const { t } = useApp()
  const [filters, setFilters] = useState(NO_FILTERS)
  const { data, error, refresh } = useLoad(() => api.ranking(filters), JSON.stringify(filters))
  const opening = useAction()
  const [gift, setGift] = useState<Gift | null>(null)

  // Si la página está abierta cuando llega la hora, el candado se convierte en regalo.
  const wait = data ? Date.parse(data.event_at) - Date.parse(data.now) : -1
  useEffect(() => {
    if (wait <= 0 || wait > 2 ** 31 - 2000) return
    const id = setTimeout(refresh, wait + 1000)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  const open = () =>
    opening.run(async () => {
      const g = await api.openGift()
      if (g.first) setGift(g)
      else refresh()
    })
  const date = data && new Date(data.event_at).toLocaleString(t.locale, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
  const name = (r: Row) => {
    if (r.state === 'open') return <Link to={`/persona/${r.id}`}>{r.name}</Link>
    if (r.state === 'locked') return <span className="locked"><span>{t.ranking.lockedName}</span><small>{t.ranking.lockedUntil(date!)}</small></span>
    return (
      <button type="button" className="gift" disabled={opening.busy} onClick={open}>
        <span>{t.ranking.gift}</span><small>{t.ranking.giftHint}</small>
      </button>
    )
  }
  const filtered = hasFilters(filters)
  if (data?.pending) return <p className="card">{t.ranking.pending}</p>
  return (
    <>
      <Filters value={filters} onChange={setFilters} />
      {filtered && (
        <div className="row between">
          <span className="muted">{t.ranking.filteredNote}</span>
          <button type="button" className="link" onClick={() => setFilters(NO_FILTERS)}>{t.ranking.clear}</button>
        </div>
      )}
      <ErrorLine>{opening.error}</ErrorLine>
      {!data ? <Status error={error} retry={refresh} /> : data.rows.length === 0 ? (
        <p className="card muted">{filtered ? t.ranking.emptyFiltered : t.ranking.empty}</p>
      ) : (
        <ol className="rank">
          {data.rows.map((r) => (
            <li key={r.pos} className={`rank-row ${r.pos === 1 ? 'first' : ''} ${r.state}`}>
              <span className="pos" aria-label={t.ranking.position(r.pos)}>
                {r.state === 'locked' ? <LockIcon /> : r.state === 'gift' ? <GiftIcon /> : r.pos}
              </span>
              <span className="who">{name(r)}</span>
              <span className="pct">{Math.round(r.pct)}%</span>
            </li>
          ))}
        </ol>
      )}
      <p className="muted">{t.ranking.provisional}</p>
      {gift && <GiftReveal gift={gift} onClose={() => { setGift(null); refresh() }} />}
    </>
  )
}

export function Ranking() {
  const { t, me } = useApp()
  return (
    <div className="stack">
      <h1>{t.ranking.title}</h1>
      {me!.test ? <List /> : <Shaded />}
    </div>
  )
}
