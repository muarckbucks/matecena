import { supabase } from './supabase'

export const TOPICS = ['reading', 'music', 'sport', 'party', 'studies', 'films', 'fashion'] as const
/** Retirados: solo los conserva quien ya los tenía de tema principal. */
export const OLD_TOPICS = ['friends', 'family'] as const
export const VALUES = ['honesty', 'loyalty', 'humor', 'equality', 'future', 'communication', 'intimacy'] as const
export const DEPARTMENTS = ['analysis', 'algebra', 'geometry', 'statistics', 'applied'] as const
export const TRAITS = [
  'intro_extro', 'sensitive_cold', 'rational_emotional', 'open_reserved', 'jealous_calm',
  'competitive_easygoing', 'impulsive_reflective', 'affectionate_distant', 'traditional_modern',
] as const
export const LOVE = ['words', 'time', 'gifts', 'service', 'touch'] as const
export const PARTNERS = ['most_important', 'travel', 'friendship'] as const
export const CLUES = ['year', 'locality'] as const
export const COURSES = ['1', '2', '3', '4', '5', 'master', 'phd'] as const
export const GENDERS = ['man', 'woman', 'nonbinary', 'undisclosed', 'other'] as const
export const ORIENTATIONS = ['hetero', 'homo', 'bi', 'pan', 'ace', 'other', 'undisclosed'] as const
export const STATUSES = ['single', 'couple', 'complicated'] as const

export type Topic = (typeof TOPICS)[number]
export type AnyTopic = Topic | (typeof OLD_TOPICS)[number]
export type Value = (typeof VALUES)[number]
export type Department = (typeof DEPARTMENTS)[number]
export type Trait = (typeof TRAITS)[number]
export type Love = (typeof LOVE)[number]
export type Partner = (typeof PARTNERS)[number]
export type ClueKey = (typeof CLUES)[number]
export type Course = (typeof COURSES)[number]
export type Gender = (typeof GENDERS)[number]
export type Orientation = (typeof ORIENTATIONS)[number]
export type Status = (typeof STATUSES)[number]
export type Role = 'admin' | 'superadmin' | null

export interface Profile {
  full_name: string
  /** Falta en los perfiles anteriores a esta pregunta. */
  locality: string | null
  birth_year: number
  course: Course
  orientation: Orientation
  orientation_other: string | null
  gender: Gender
  gender_other: string | null
  status: Status
}
export interface TestAnswers {
  importance: Record<Topic, number>
  top_topic: AnyTopic
  top_comment: string
  value_order: Value[]
  departments: Department[]
  traits: Record<Trait, 'a' | 'b'>
  dealbreaker: string
  love_give: Love[]
  love_receive: Love[]
  partner: Partner
}
export interface Account {
  id: string
  username: string
  role: Role
  hidden: boolean
  /** Solo en el panel: test etiquetado, visible en los rankings. */
  ready?: boolean
  profile: Profile | null
  test: TestAnswers | null
}
export interface Me extends Account {
  incidents: { id: number; message: string; created_at: string; reply: string | null; status: 'open' | 'assigned' | 'resolved' }[]
  /** Incidencias que esperan a este administrador: sin asignar o suyas. */
  alerts: number
  /** Desde la primera pista no se puede cambiar ninguna puntuación. */
  frozen: boolean
  untagged_answers: number
  untagged_comments: number
}
export interface Incident {
  id: number; user_id: string; name: string; message: string; created_at: string
  assigned_to: string | null; assigned_name: string | null; resolved_at: string | null; reply: string | null
}
export type Clue = { state: 'waiting' | 'ready' } | { state: 'open'; value: string }
export type Row =
  | { pos: number; pct: number; state: 'locked' | 'gift'; clues: Record<ClueKey, Clue> }
  | { pos: number; pct: number; state: 'open'; id: string; name: string }
export interface Ranking {
  dates: Record<ClueKey | 'top', string>
  /** Hay más gente, pero hasta la revelación solo se ven 20. */
  limited: boolean
  now: string
  /** Tus respuestas aún no están etiquetadas. */
  pending: boolean
  rows: Row[]
}
export type Best =
  | { kind: 'topic'; key: Topic }
  | { kind: 'value'; key: Value }
  | { kind: 'department'; key: Department }
  | { kind: 'trait'; key: Trait; side: 'a' | 'b' }
  | { kind: 'year' }
  | null
export type Dates = Record<'signup' | ClueKey | 'top', string>
export interface FilterValues {
  gender: Gender | ''
  orientation: Orientation | ''
  status: Status | ''
}
export interface Gift { id: string; name: string; pct: number; first: boolean }
export interface Tag { id: number; es: string; va: string }
export interface Answer { id: string; name: string; text: string; reviewed: boolean; tags: number[] }
export interface CommentTag extends Tag { topic: AnyTopic }
export interface Comment { id: string; name: string; topic: AnyTopic; text: string; tags: number[] }
export interface FullRow { pos: number; id: string; name: string; pct: number; bonus: number }
export interface UserRow { id: string; username: string; role: Role; hidden: boolean; name: string | null; has_test: boolean; ready: boolean }

/** El mensaje es un código que las traducciones saben explicar. */
export class ApiError extends Error {}

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args)
  // PGRST202: la función ya no existe así; esta página es de una versión anterior.
  if (error) throw new ApiError(error.code === 'PGRST202' ? 'outdated' : error.message)
  return data as T
}

const filterArgs = (f: FilterValues) => ({
  p_gender: f.gender || null,
  p_orientation: f.orientation || null,
  p_status: f.status || null,
})

const email = (username: string) => `${username.trim().toLowerCase()}@users.matecena.es`

export const api = {
  async signUp(username: string, password: string) {
    const { data, error } = await supabase.auth.signUp({ email: email(username), password })
    if (error) throw new ApiError(error.code ?? 'unknown')
    if (!data.session) throw new ApiError('user_already_exists')
  },
  async signIn(username: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email: email(username), password })
    if (error) throw new ApiError(error.code ?? 'unknown')
  },
  signOut: () => supabase.auth.signOut({ scope: 'local' }),
  async changePassword(password: string) {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw new ApiError(error.code ?? 'unknown')
  },

  me: () => rpc<Me | null>('get_me'),
  signup: () => rpc<{ until: string; open: boolean }>('get_signup'),
  submitProfile: (p: Profile) => rpc<void>('submit_profile', { p: { ...p, consent: true } }),
  submitTest: (p: TestAnswers) => rpc<void>('submit_test', { p }),
  ranking: (f: FilterValues) => rpc<Ranking>('get_ranking', filterArgs(f)),
  userProfile: (id: string) =>
    rpc<{ profile: Profile; pos: number; pct: number; best: Best }>('get_user_profile', { p_id: id }),
  createIncident: (message: string) => rpc<void>('create_incident', { p_message: message }),
  openClue: (clue: ClueKey) => rpc<string>('open_clue', { p_clue: clue }),
  submitLocality: (locality: string) => rpc<void>('submit_locality', { p_locality: locality }),
  openGift: () => rpc<Gift>('open_gift'),

  admin: {
    users: () => rpc<UserRow[]>('admin_list_users'),
    user: (id: string) => rpc<Account | null>('admin_get_user', { p_id: id }),
    saveProfile: (id: string, p: Profile) => rpc<void>('admin_save_profile', { p_id: id, p }),
    saveTest: (id: string, p: TestAnswers) => rpc<void>('admin_save_test', { p_id: id, p }),
    ranking: (id: string, f: FilterValues) =>
      rpc<FullRow[]>('admin_ranking', { p_id: id, ...filterArgs(f) }),
    answers: () => rpc<{ tags: Tag[]; answers: Answer[] }>('admin_list_answers'),
    tagAnswer: (id: string, tags: number[]) => rpc<void>('admin_tag_answer', { p_id: id, p_tags: tags }),
    addTag: (es: string, va: string) => rpc<number>('admin_add_tag', { p_es: es, p_va: va }),
    deleteTag: (id: number) => rpc<void>('admin_delete_tag', { p_id: id }),
    comments: () => rpc<{ tags: CommentTag[]; comments: Comment[] }>('admin_list_comments'),
    tagComment: (id: string, tags: number[]) => rpc<void>('admin_tag_comment', { p_id: id, p_tags: tags }),
    addCommentTag: (topic: AnyTopic, es: string, va: string) =>
      rpc<number>('admin_add_comment_tag', { p_topic: topic, p_es: es, p_va: va }),
    deleteCommentTag: (id: number) => rpc<void>('admin_delete_comment_tag', { p_id: id }),
    setBonus: (a: string, b: string, points: number) =>
      rpc<void>('admin_set_bonus', { p_a: a, p_b: b, p_points: points }),
    incidents: () => rpc<Incident[]>('admin_list_incidents'),
    claimIncident: (id: number) => rpc<void>('admin_claim_incident', { p_id: id }),
    releaseIncident: (id: number) => rpc<void>('admin_release_incident', { p_id: id }),
    resolveIncident: (id: number, reply: string) => rpc<void>('admin_resolve_incident', { p_id: id, p_reply: reply }),
    dates: () => rpc<Dates>('admin_get_dates'),
    setDates: (d: Dates) =>
      rpc<void>('admin_set_dates', { p_signup: d.signup, p_year: d.year, p_locality: d.locality, p_top: d.top }),
    setRole: (id: string, admin: boolean) => rpc<void>('admin_set_role', { p_id: id, p_admin: admin }),
    setHidden: (id: string, hidden: boolean) => rpc<void>('admin_set_hidden', { p_id: id, p_hidden: hidden }),
    async account(body: { action: 'reset_password' | 'delete_account'; id: string; password?: string }) {
      const { error } = await supabase.functions.invoke('admin-users', { body })
      if (error) throw new ApiError(error.context?.status === 403 ? 'forbidden' : 'unknown')
    },
  },
}
