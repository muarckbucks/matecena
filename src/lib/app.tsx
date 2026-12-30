import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { es, type Dict } from '../i18n/es'
import { va } from '../i18n/va'
import { api, type Me } from './api'
import { supabase } from './supabase'

export type Lang = 'es' | 'va'
interface AppState {
  lang: Lang
  t: Dict
  toggleLang: () => void
  /** undefined: cargando; null: sin sesión */
  me: Me | null | undefined
  loadError: unknown
  reload: () => Promise<void>
}
const Ctx = createContext<AppState>(null!)
export const useApp = () => useContext(Ctx)

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('lang') === 'va' ? 'va' : 'es'))
  const [me, setMe] = useState<Me | null | undefined>()
  const [loadError, setLoadError] = useState<unknown>(null)
  const t = lang === 'va' ? va : es

  useEffect(() => {
    localStorage.setItem('lang', lang)
    document.documentElement.lang = lang === 'va' ? 'ca-valencia' : 'es'
    document.title = t.title
  }, [lang, t])

  const reload = useCallback(async () => {
    setLoadError(null)
    try {
      const { data } = await supabase.auth.getSession()
      const account = data.session ? await api.me() : null
      // La cuenta se ha borrado pero la sesión seguía guardada.
      if (data.session && !account) await api.signOut()
      setMe(account)
    } catch (e) {
      setLoadError(e)
    }
  }, [])

  useEffect(() => {
    void reload()
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setMe(null)
    })
    return () => data.subscription.unsubscribe()
  }, [reload])

  // Los administradores ven los avisos nuevos sin recargar la página.
  const isAdmin = !!me?.role
  useEffect(() => {
    if (!isAdmin) return
    const check = () => { if (!document.hidden) void reload() }
    const id = setInterval(check, 120_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', check)
    }
  }, [isAdmin, reload])

  return (
    <Ctx.Provider value={{ lang, t, toggleLang: () => setLang(lang === 'es' ? 'va' : 'es'), me, loadError, reload }}>
      {children}
    </Ctx.Provider>
  )
}

/** «10 de febrero, 20:00», siempre en formato de 24 horas. */
export const formatDate = (t: Dict, iso: string, month: 'long' | 'short' = 'long') =>
  new Date(iso).toLocaleString(t.locale, { day: 'numeric', month, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export const errorText = (t: Dict, e: unknown) =>
  t.errors[e instanceof Error ? e.message : 'unknown'] ?? t.errors.unknown

/** Ejecuta una acción guardando si está en curso y su error. */
export function useAction() {
  const { t } = useApp()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      return true
    } catch (e) {
      setError(e)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, run, setError, error: error ? errorText(t, error) : null }
}

/** Carga datos y los vuelve a pedir cuando cambia la clave; ignora respuestas viejas. */
export function useLoad<T>(fn: () => Promise<T>, key: string) {
  const [state, setState] = useState<{ data?: T; error?: unknown }>({})
  const [n, setN] = useState(0)
  useEffect(() => {
    let live = true
    fn().then(
      (data) => live && setState({ data }),
      (error) => live && setState({ error }),
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, n])
  return { ...state, refresh: () => setN((x) => x + 1) }
}
