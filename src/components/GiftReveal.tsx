import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Gift } from '../lib/api'
import { useApp } from '../lib/app'
import { HEART } from './icons'

const DURATION = 3200

/** El corazón se llena hasta el porcentaje y después aparece el nombre. */
export function GiftReveal({ gift, onClose }: { gift: Gift; onClose: () => void }) {
  const { t } = useApp()
  const navigate = useNavigate()
  const ref = useRef<HTMLDialogElement>(null)
  const [p, setP] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0))
  const done = p >= 1

  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  useEffect(() => {
    if (done) return
    let start = 0
    let id = requestAnimationFrame(function frame(now) {
      start ||= now
      const x = Math.min((now - start) / DURATION, 1)
      setP(x)
      if (x < 1) id = requestAnimationFrame(frame)
    })
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pct = gift.pct * (1 - (1 - p) ** 3)
  // El dibujo ocupa de y=2,8 a y=21.
  const height = (18.2 * pct) / 100
  return (
    <dialog ref={ref} className="reveal" aria-labelledby="reveal-title" onCancel={(e) => { e.preventDefault(); onClose() }}>
      <h2 id="reveal-title">{t.reveal.title}</h2>
      <div className="big-heart">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <clipPath id="fill"><rect x="0" width="24" y={21 - height} height={height} /></clipPath>
          <path d={HEART} className="heart-empty" />
          <path d={HEART} className="heart-full" clipPath="url(#fill)" />
        </svg>
        <span>{Math.round(pct)}%</span>
      </div>
      <div className="reveal-name" aria-live="polite">
        {done && (
          <>
            <p className="name">{gift.name}</p>
            <div className="row center-row">
              <button type="button" className="btn ghost" onClick={onClose}>{t.common.close}</button>
              <button type="button" className="btn" onClick={() => navigate(`/persona/${gift.id}`)}>{t.reveal.see}</button>
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}
