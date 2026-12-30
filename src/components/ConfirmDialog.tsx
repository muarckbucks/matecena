import { useEffect, useRef, useState } from 'react'
import { useApp } from '../lib/app'

interface Props {
  title: string
  body?: string
  yes: string
  danger?: boolean
  /** Segundos que hay que esperar antes de poder confirmar. */
  wait?: number
  onYes: () => void
  onClose: () => void
}
/** Se muestra mientras esté montado. */
export function ConfirmDialog({ title, body, yes, danger, wait = 0, onYes, onClose }: Props) {
  const { t } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  const [left, setLeft] = useState(wait)
  useEffect(() => {
    if (left <= 0) return
    const id = setTimeout(() => setLeft(left - 1), 1000)
    return () => clearTimeout(id)
  }, [left])
  return (
    <dialog ref={ref} aria-labelledby="dlg-title" onCancel={(e) => { e.preventDefault(); onClose() }}>
      <h2 id="dlg-title">{title}</h2>
      {body && <p>{body}</p>}
      <div className="row end">
        <button type="button" className="btn ghost" onClick={onClose}>{t.common.cancel}</button>
        <button type="button" className={danger ? 'btn danger' : 'btn'} disabled={left > 0} onClick={() => { onClose(); onYes() }}>{yes}{left > 0 && ` (${left})`}</button>
      </div>
    </dialog>
  )
}
