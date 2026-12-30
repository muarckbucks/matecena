import { useEffect, useRef } from 'react'
import { useApp } from '../lib/app'

interface Props {
  title: string
  body?: string
  yes: string
  danger?: boolean
  onYes: () => void
  onClose: () => void
}
/** Se muestra mientras esté montado. */
export function ConfirmDialog({ title, body, yes, danger, onYes, onClose }: Props) {
  const { t } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby="dlg-title" onCancel={(e) => { e.preventDefault(); onClose() }}>
      <h2 id="dlg-title">{title}</h2>
      {body && <p>{body}</p>}
      <div className="row end">
        <button type="button" className="btn ghost" onClick={onClose}>{t.common.cancel}</button>
        <button type="button" className={danger ? 'btn danger' : 'btn'} onClick={() => { onClose(); onYes() }}>{yes}</button>
      </div>
    </dialog>
  )
}
