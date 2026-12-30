import { useEffect, useRef, useState } from 'react'
import type { ClueKey } from '../lib/api'
import { useApp } from '../lib/app'

const TICK = 70
const letters = 'abcdefghijlmnopqrstuvxyz'
const random = (s: string) => s[Math.floor(Math.random() * s.length)]

/** Los caracteres giran al azar y se van parando de izquierda a derecha. */
export function ClueReveal({ clue, value, onClose }: { clue: ClueKey; value: string; onClose: () => void }) {
  const { t } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  const chars = [...value]
  // Pasos por carácter: el año se hace esperar más; un nombre largo no se eterniza.
  const pace = clue === 'year' ? 11 : Math.max(2, Math.round(40 / chars.length))
  const last = 10 + pace * chars.length
  const [step, setStep] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? last : 0))
  const done = step >= last

  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  useEffect(() => {
    if (done) return
    const id = setTimeout(() => setStep(step + 1), TICK)
    return () => clearTimeout(id)
  }, [step, done])

  return (
    <dialog ref={ref} className="reveal clue" aria-labelledby="clue-title" onCancel={(e) => { e.preventDefault(); onClose() }}>
      <h2 id="clue-title">{t.clue[clue]}</h2>
      <p className={`reels ${clue}`} aria-hidden="true">
        {chars.map((c, i) => {
          const settled = done || step >= 10 + pace * (i + 1)
          return (
            <span key={i} className={settled ? 'settled' : ''}>
              {settled || !/[\p{L}\d]/u.test(c) ? c : random(clue === 'year' ? '0123456789' : letters)}
            </span>
          )
        })}
      </p>
      <p className="sr" aria-live="polite">{done && value}</p>
      <button type="button" className="btn" disabled={!done} onClick={onClose}>{t.common.close}</button>
    </dialog>
  )
}
