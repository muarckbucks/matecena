import type { ReactNode } from 'react'
import { COURSES, GENDERS, ORIENTATIONS, STATUSES, type Profile } from '../lib/api'
import { useApp } from '../lib/app'

/** Nombre y apellidos se piden aparte y se guardan juntos en `full_name`. */
export type ProfileDraft = { [K in Exclude<keyof Profile, 'full_name'> | 'first_name' | 'surnames']: string }
export const emptyProfile: ProfileDraft = {
  first_name: '', surnames: '', locality: '', birth_year: '', course: '', orientation: '', orientation_other: '',
  gender: '', gender_other: '', status: '',
}
/** Al editar, la primera palabra va a «Nombre»: si es compuesto, al juntarlo queda igual. */
export const toDraft = ({ full_name, ...p }: Profile): ProfileDraft => ({
  ...p, first_name: full_name.split(' ')[0], surnames: full_name.split(' ').slice(1).join(' '),
  birth_year: String(p.birth_year), locality: p.locality ?? '',
  orientation_other: p.orientation_other ?? '', gender_other: p.gender_other ?? '',
})
/** El formulario obliga a rellenarlo todo y el servidor lo vuelve a comprobar. */
export const fromDraft = ({ first_name, surnames, ...d }: ProfileDraft) =>
  ({ ...d, full_name: `${first_name.trim()} ${surnames.trim()}`, birth_year: Number(d.birth_year) }) as Profile

export function LocalityInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useApp()
  return (
    <label>
      {t.profile.locality}
      <input required minLength={2} maxLength={60} pattern=".*\S.*\S.*" value={value} onChange={(e) => onChange(e.target.value)} />
      <small className="muted">{t.profile.localityHelp}</small>
    </label>
  )
}

export function ProfileForm({ value, onChange, onSubmit, children }: {
  value: ProfileDraft
  onChange: (d: ProfileDraft) => void
  onSubmit: () => void
  children: ReactNode
}) {
  const { t } = useApp()
  const set = (key: keyof ProfileDraft, v: string) => onChange({ ...value, [key]: v })
  const select = (key: 'course' | 'gender' | 'orientation' | 'status', options: readonly string[], names: Record<string, string>) => (
    <label>
      {t.profile[key]}
      <select required value={value[key]} onChange={(e) => set(key, e.target.value)}>
        <option value="" disabled>{t.common.choose}</option>
        {options.map((o) => <option key={o} value={o}>{names[o]}</option>)}
      </select>
    </label>
  )
  const other = (key: 'gender' | 'orientation') =>
    value[key] === 'other' && (
      <label>
        {t.common.specify}
        <input required maxLength={40} pattern=".*\S.*" value={value[`${key}_other`]}
          onChange={(e) => set(`${key}_other`, e.target.value)} />
      </label>
    )
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
      <label>
        {t.profile.first_name}
        <input required maxLength={39} pattern=".*\S.*" autoComplete="given-name" value={value.first_name}
          onChange={(e) => set('first_name', e.target.value)} />
      </label>
      <label>
        {t.profile.surnames}
        <input required minLength={2} maxLength={40} pattern=".*\S.*\S.*" autoComplete="family-name" value={value.surnames}
          onChange={(e) => set('surnames', e.target.value)} />
        <small className="muted">{t.profile.surnamesHelp}</small>
      </label>
      <label>
        {t.profile.birth_year}
        <input required type="number" inputMode="numeric" min={1930} max={new Date().getFullYear() - 17}
          value={value.birth_year} onChange={(e) => set('birth_year', e.target.value)} />
      </label>
      <LocalityInput value={value.locality} onChange={(v) => set('locality', v)} />
      {select('course', COURSES, t.courses)}
      {select('gender', GENDERS, t.genders)}
      {other('gender')}
      {select('orientation', ORIENTATIONS, t.orientations)}
      {other('orientation')}
      {select('status', STATUSES, t.statuses)}
      {children}
    </form>
  )
}

export function ProfileView({ profile: p }: { profile: Profile }) {
  const { t } = useApp()
  const rows: [string, ReactNode][] = [
    [t.profile.localityLabel, p.locality ?? '–'],
    [t.profile.birth_year, p.birth_year],
    [t.profile.course, t.courses[p.course]],
    [t.profile.gender, p.gender_other ?? t.genders[p.gender]],
    [t.profile.orientation, p.orientation_other ?? t.orientations[p.orientation]],
    [t.profile.status, t.statuses[p.status]],
  ]
  return (
    <dl className="card facts">
      {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  )
}
