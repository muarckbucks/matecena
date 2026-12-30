import { GENDERS, ORIENTATIONS, STATUSES, type FilterValues } from '../lib/api'
import { useApp } from '../lib/app'

export const NO_FILTERS: FilterValues = { gender: '', orientation: '', status: '' }
export const hasFilters = (f: FilterValues) => !!(f.gender || f.orientation || f.status)

export function Filters({ value, onChange }: { value: FilterValues; onChange: (f: FilterValues) => void }) {
  const { t } = useApp()
  const select = (key: keyof FilterValues, label: string, options: readonly string[], names: Record<string, string>) => (
    <label>
      {label}
      <select value={value[key]} onChange={(e) => onChange({ ...value, [key]: e.target.value })}>
        <option value="">{t.common.all}</option>
        {options.map((o) => <option key={o} value={o}>{names[o]}</option>)}
      </select>
    </label>
  )
  return (
    <div className="filters" role="group" aria-label={t.ranking.filters}>
      {select('gender', t.profile.gender, GENDERS, t.genders)}
      {select('orientation', t.profile.orientation, ORIENTATIONS, t.orientations)}
      {select('status', t.profile.status, STATUSES, t.statuses)}
    </div>
  )
}
