import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { LoginPage } from './auth/LoginPage'
import { NoAccessPage } from './auth/NoAccessPage'
import { AppShell } from './components/layout/AppShell'
import { LoadingBlock } from './components/ui/Card'
import { supabaseConfigured } from './lib/supabase'
import { CobrosPage } from './features/cobros/CobrosPage'
import { InicioPage } from './features/inicio/InicioPage'
import { ConfiguracionPage } from './features/mas/ConfiguracionPage'
import { MasPage } from './features/mas/MasPage'
import { PreciosPage } from './features/mas/PreciosPage'
import { UsuariosPage } from './features/mas/UsuariosPage'
import { PilotoFormPage } from './features/pilotos/PilotoFormPage'
import { PilotoPerfilPage } from './features/pilotos/PilotoPerfilPage'
import { PilotosPage } from './features/pilotos/PilotosPage'

function Gate() {
  const { session, profile, loading } = useAuth()
  if (loading) return <div className="flex min-h-dvh items-center justify-center"><LoadingBlock /></div>
  if (!session) return <LoginPage />
  if (!profile?.role) return <NoAccessPage />
  if (profile.role !== 'admin') return <NoAccessPage comingSoon />

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<InicioPage />} />
        <Route path="pilotos" element={<PilotosPage />} />
        <Route path="pilotos/nuevo" element={<PilotoFormPage />} />
        <Route path="pilotos/:id" element={<PilotoPerfilPage />} />
        <Route path="pilotos/:id/editar" element={<PilotoFormPage />} />
        <Route path="cobros" element={<CobrosPage />} />
        <Route path="mas" element={<MasPage />} />
        <Route path="mas/configuracion" element={<ConfiguracionPage />} />
        <Route path="mas/precios" element={<PreciosPage />} />
        <Route path="mas/usuarios" element={<UsuariosPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  if (!supabaseConfigured) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="font-display text-3xl font-bold">Falta configurar Supabase</h1>
        <p className="max-w-md text-muted">
          Cree el archivo <code>.env</code> (copie <code>.env.example</code>) o configure las variables <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code> en Netlify. Vea <code>docs/GUIA_SUPABASE_NETLIFY.md</code>.
        </p>
      </div>
    )
  }
  return (
    <BrowserRouter>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </BrowserRouter>
  )
}
