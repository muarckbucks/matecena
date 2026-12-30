import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import '@fontsource-variable/bricolage-grotesque/index.css'
import './styles.css'
import { BottomNav, Header, Status } from './components/layout'
import { AppProvider, useApp } from './lib/app'
import { Admin } from './pages/Admin'
import { AdminUser } from './pages/AdminUser'
import { Auth } from './pages/Auth'
import { Privacy } from './pages/Privacy'
import { Profile } from './pages/Profile'
import { Ranking } from './pages/Ranking'
import { Test } from './pages/Test'
import { UserProfile } from './pages/UserProfile'

function Pages() {
  const { me, loadError, reload } = useApp()
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  if (pathname === '/privacidad') return <Privacy />
  if (me === undefined) return <Status error={loadError} retry={reload} />
  if (!me) return <Auth />
  const home = !me.profile ? '/perfil' : !me.test ? '/test' : '/ranking'
  return (
    <Routes>
      <Route path="/perfil" element={<Profile />} />
      <Route path="/test" element={<Test />} />
      <Route path="/ranking" element={<Ranking />} />
      <Route path="/persona/:id" element={<UserProfile />} />
      {me.role && (
        <>
          <Route path="/admin/usuario/:id" element={<AdminUser />} />
          <Route path="/admin/:section?" element={<Admin />} />
        </>
      )}
      <Route path="*" element={<Navigate to={home} replace />} />
    </Routes>
  )
}

function App() {
  const { me } = useApp()
  return (
    <>
      <Header />
      <main><Pages /></main>
      {me && <BottomNav />}
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <AppProvider><App /></AppProvider>
    </HashRouter>
  </StrictMode>,
)
