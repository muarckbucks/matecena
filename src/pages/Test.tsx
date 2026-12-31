import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ErrorLine, SignupGate } from '../components/layout'
import { emptyTest, isCurrent, missing, TestForm } from '../components/TestForm'
import { api, type AnyTopic, type TestAnswers } from '../lib/api'
import { useAction, useApp } from '../lib/app'
import { useDraft } from '../lib/draft'

function Take() {
  const { t, me, reload } = useApp()
  const navigate = useNavigate()
  const { busy, error, run } = useAction()
  const [stored, setDraft, clear] = useDraft(`test:${me!.id}`, emptyTest)
  // Un borrador antiguo puede tener temas que ya no existen.
  const draft = {
    ...stored,
    importance: Object.fromEntries(Object.entries(stored.importance).filter(([k]) => isCurrent(k as AnyTopic))),
    top_topic: stored.top_topic && isCurrent(stored.top_topic) ? stored.top_topic : null,
  }
  const [asking, setAsking] = useState(false)
  const [tried, setTried] = useState(false)
  const left = missing(draft)

  const finish = () => {
    setTried(true)
    if (!left.length) setAsking(true)
    else document.getElementById(`q${left[0]}`)?.scrollIntoView({ behavior: 'smooth' })
  }
  const send = () =>
    run(async () => {
      await api.submitTest(draft as TestAnswers)
      clear()
      await reload()
      navigate('/ranking')
    })
  return (
    <>
      <p className="muted">{t.test.draft}</p>
      <TestForm value={draft} onChange={setDraft} />
      <ErrorLine>{tried && left.length ? t.test.missing(left) : error}</ErrorLine>
      <button type="button" className="btn" disabled={busy} onClick={finish}>{t.test.finish}</button>
      {asking && (
        <ConfirmDialog wait={5} title={t.confirm.title} body={t.confirm.body} yes={t.confirm.yes}
          onYes={send} onClose={() => setAsking(false)} />
      )}
    </>
  )
}

export function Test() {
  const { t, me } = useApp()
  return (
    <div className="stack">
      <h1>{t.test.title}</h1>
      {!me!.profile || (me!.profile.locality === null && !me!.test) ? (
        <div className="card stack">
          <p>{me!.profile ? t.profile.localityMissing : t.test.needProfile}</p>
          <Link className="btn" to="/perfil">{me!.profile ? t.profile.title : t.test.goProfile}</Link>
        </div>
      ) : me!.test ? (
        <>
          <p className="muted">{t.test.done}</p>
          <Link className="btn" to="/ranking">{t.test.goRanking}</Link>
          <TestForm value={me!.test} readOnly />
        </>
      ) : <SignupGate><Take /></SignupGate>}
    </div>
  )
}
