import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ClueReveal } from '../components/ClueReveal'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Filters, hasFilters, NO_FILTERS } from '../components/Filters'
import { GiftReveal } from '../components/GiftReveal'
import { ClueIcon, GiftIcon, LockIcon } from '../components/icons'
import { ErrorLine, Status } from '../components/layout'
import { api, CLUES, type ClueKey, type Gift, type Row } from '../lib/api'
import { formatDate, useAction, useApp, useLoad } from '../lib/app'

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
  const [clue, setClue] = useState<{ key: ClueKey; value: string } | null>(null)

  // Si la página está abierta cuando llega la hora de algo, se actualiza sola.
  const now = data ? Date.parse(data.now) : 0
  const next = data ? Math.min(...Object.values(data.dates).map((d) => Date.parse(d)).filter((d) => d > now)) : 0
  const wait = next - now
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
  const openClue = (key: ClueKey) =>
    opening.run(async () => setClue({ key, value: await api.openClue(key) }))

  /** El top 1 mientras no se sabe quién es. */
  const secret = (r: Exclude<Row, { state: 'open' }>) => {
    const ready = CLUES.find((k) => r.clues[k].state === 'ready')
    const waiting = CLUES.find((k) => r.clues[k].state === 'waiting')
    const known = CLUES.flatMap((k) => {
      const c = r.clues[k]
      return c.state === 'open' ? [t.ranking.clueOpen[k](c.value)] : []
    })
    const facts = known.length > 0 && <strong className="facts-line">{known.join(' · ')}</strong>
    if (r.state === 'gift') {
      return (
        <>
          <button type="button" className="gift" disabled={opening.busy} onClick={open}>
            <span>{t.ranking.gift}</span><small>{t.ranking.giftHint}</small>
          </button>
          {facts}
        </>
      )
    }
    return (
      <>
        {ready ? (
          <button type="button" className="gift" disabled={opening.busy} onClick={() => openClue(ready)}>
            <span>{t.ranking.clueReady[ready]}</span><small>{t.ranking.clueHint}</small>
          </button>
        ) : (
          <span className="locked">
            <span>{t.ranking.lockedName}</span>
            <small>{waiting
              ? t.ranking.clueDate[waiting](formatDate(t, data!.dates[waiting]))
              : t.ranking.lockedUntil(formatDate(t, data!.dates.top))}</small>
          </span>
        )}
        {facts}
      </>
    )
  }
  const name = (r: Row) => (r.state === 'open' ? <Link to={`/persona/${r.id}`}>{r.name}</Link> : secret(r))
  const icon = (r: Row) => {
    if (r.state === 'open') return r.pos
    if (r.state === 'gift') return <GiftIcon />
    return CLUES.some((k) => r.clues[k].state === 'ready') ? <ClueIcon /> : <LockIcon />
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
                {icon(r)}
              </span>
              <span className="who">{name(r)}</span>
              <span className="pct">{Math.round(r.pct)}%</span>
            </li>
          ))}
        </ol>
      )}
      {data?.limited && <p className="muted">{t.ranking.limited}</p>}
      <p className="muted">{t.ranking.provisional}</p>
      {clue && <ClueReveal clue={clue.key} value={clue.value} onClose={() => { setClue(null); refresh() }} />}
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
