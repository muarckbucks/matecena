import type { Me } from '../lib/api'

export const pendingTasks = (me: Me) => me.alerts + me.untagged_answers + me.untagged_comments

export const Badge = ({ n, label }: { n: number; label: (n: number) => string }) =>
  n > 0 ? <span className="badge"><span aria-hidden="true">{n}</span><span className="sr">{label(n)}</span></span> : null
