import { useId, type ReactNode } from 'react'
import { DEPARTMENTS, LOVE, PARTNERS, TOPICS, TRAITS, VALUES, type AnyTopic, type Partner, type TestAnswers, type Topic, type Trait } from '../lib/api'
import { useApp } from '../lib/app'

export type TestDraft = Omit<TestAnswers, 'importance' | 'top_topic' | 'traits' | 'partner'> & {
  importance: Partial<Record<Topic, number>>
  top_topic: AnyTopic | null
  partner: Partner | null
  traits: Partial<Record<Trait, 'a' | 'b'>>
}
export const isCurrent = (k: AnyTopic): k is Topic => (TOPICS as readonly AnyTopic[]).includes(k)
export const emptyTest: TestDraft = {
  importance: {}, top_topic: null, top_comment: '', value_order: [], departments: [], traits: {}, dealbreaker: '',
  love_give: [], love_receive: [], partner: null,
}

/** Números de las preguntas sin completar. */
export function missing(d: TestDraft): number[] {
  const n: number[] = []
  if (TOPICS.some((k) => d.importance[k] === undefined) || !d.top_topic || !d.top_comment.trim()) n.push(1)
  if (d.value_order.length !== VALUES.length) n.push(2)
  if (d.departments.length !== 2) n.push(3)
  if (TRAITS.some((k) => !d.traits[k])) n.push(4)
  if (!d.dealbreaker.trim()) n.push(5)
  if (d.love_give.length !== LOVE.length) n.push(6)
  if (d.love_receive.length !== LOVE.length) n.push(7)
  if (!d.partner) n.push(8)
  return n
}

const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x])

function Question({ n, title, help, children }: { n: number; title: string; help?: string; children: ReactNode }) {
  return (
    <section className="card stack" id={`q${n}`}>
      <div>
        <h2><span className="qn">{n}</span>{title}</h2>
        {help && <p className="muted">{help}</p>}
      </div>
      {children}
    </section>
  )
}

/** Ordenar tocando: el primero que se toca es el 1. */
function Order<T extends string>({ options, value, names, help, readOnly, onChange }: {
  options: readonly T[]
  value: T[]
  names: Record<T, string>
  help?: Record<T, string>
  readOnly?: boolean
  onChange: (v: T[]) => void
}) {
  return (
    <div className="order">
      {(readOnly ? value : options).map((k) => {
        const i = value.indexOf(k)
        return (
          <button key={k} type="button" aria-pressed={i >= 0} onClick={() => onChange(toggle(value, k))}>
            <span className="pos">{i >= 0 ? i + 1 : ''}</span>
            <span>{names[k]}{help && <small className="muted">{help[k]}</small>}</span>
          </button>
        )
      })}
    </div>
  )
}

export function TestForm({ value: d, onChange, readOnly }: {
  value: TestDraft
  onChange?: (d: TestDraft) => void
  readOnly?: boolean
}) {
  const { t } = useApp()
  const uid = useId()
  const set = (patch: Partial<TestDraft>) => onChange?.({ ...d, ...patch })

  const old = d.top_topic && !isCurrent(d.top_topic) ? [d.top_topic] : []
  const complete = TOPICS.every((k) => d.importance[k] !== undefined)
  const best = Math.max(...TOPICS.map((k) => d.importance[k] ?? 0))
  const setImportance = (k: Topic, n: number) => {
    const importance = { ...d.importance, [k]: n }
    const max = Math.max(...TOPICS.map((x) => importance[x] ?? 0))
    const top = d.top_topic && (!isCurrent(d.top_topic) || importance[d.top_topic] === max) ? d.top_topic : null
    set({ importance, top_topic: top })
  }

  return (
    <fieldset className="test" disabled={readOnly}>
      <Question n={1} title={t.test.q1} help={t.test.q1Help}>
        {TOPICS.map((k) => (
          <fieldset key={k} className="scale">
            <legend>{t.topics[k]}</legend>
            <div>
              {Array.from({ length: 11 }, (_, n) => (
                <label key={n}>
                  <input type="radio" name={`${uid}${k}`} checked={d.importance[k] === n} onChange={() => setImportance(k, n)} />
                  <span>{n}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <fieldset className="top-topic">
          <legend>{t.test.q1Top}</legend>
          <p className="muted">{complete ? t.test.q1TopHelp : t.test.q1TopWait}</p>
          {complete && (
            <div className="chips">
              {[...TOPICS.filter((k) => d.importance[k] === best), ...old].map((k) => (
                <label key={k} className="chip">
                  <input type="radio" name={`${uid}top`} checked={d.top_topic === k} onChange={() => set({ top_topic: k })} />
                  <span>{t.topics[k]}</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
        {d.top_topic && (
          <label>
            {t.test.q1Comment} ({t.topics[d.top_topic].toLowerCase()})
            <input maxLength={200} value={d.top_comment}
              onChange={(e) => set({ top_comment: e.target.value })} />
          </label>
        )}
      </Question>

      <Question n={2} title={t.test.q2} help={readOnly ? undefined : t.test.q2Help}>
        <Order options={VALUES} value={d.value_order} names={t.values} readOnly={readOnly}
          onChange={(value_order) => set({ value_order })} />
      </Question>

      <Question n={3} title={t.test.q3} help={t.test.q3Help}>
        <div className="chips">
          {DEPARTMENTS.map((k) => {
            const on = d.departments.includes(k)
            return (
              <label key={k} className="chip">
                <input type="checkbox" checked={on} disabled={!on && d.departments.length >= 2}
                  onChange={() => set({ departments: toggle(d.departments, k) })} />
                <span>{t.departments[k]}</span>
              </label>
            )
          })}
        </div>
      </Question>

      <Question n={4} title={t.test.q4}>
        {TRAITS.map((k) => (
          <div key={k} className="versus" role="radiogroup" aria-label={`${t.traits[k].a} / ${t.traits[k].b}`}>
            {(['a', 'b'] as const).map((side) => (
              <label key={side}>
                <input type="radio" name={`${uid}${k}`} checked={d.traits[k] === side}
                  onChange={() => set({ traits: { ...d.traits, [k]: side } })} />
                <span>{t.traits[k][side]}</span>
              </label>
            ))}
          </div>
        ))}
      </Question>

      <Question n={5} title={t.test.q5} help={t.test.q5Help}>
        <textarea rows={4} maxLength={1000} aria-label={t.test.q5} value={d.dealbreaker}
          onChange={(e) => set({ dealbreaker: e.target.value })} />
      </Question>

      <Question n={6} title={t.test.q6} help={readOnly ? undefined : t.test.q6Help}>
        <Order options={LOVE} value={d.love_give} names={t.love} help={t.test.loveHelp} readOnly={readOnly}
          onChange={(love_give) => set({ love_give })} />
      </Question>

      <Question n={7} title={t.test.q7} help={readOnly ? undefined : t.test.q7Help}>
        <Order options={LOVE} value={d.love_receive} names={t.love} help={t.test.loveHelp} readOnly={readOnly}
          onChange={(love_receive) => set({ love_receive })} />
      </Question>

      <Question n={8} title={t.test.q8}>
        <div className="options" role="radiogroup" aria-label={t.test.q8}>
          {PARTNERS.map((k) => (
            <label key={k} className="chip">
              <input type="radio" name={`${uid}partner`} checked={d.partner === k} onChange={() => set({ partner: k })} />
              <span>{t.partners[k]}</span>
            </label>
          ))}
        </div>
      </Question>
    </fieldset>
  )
}
