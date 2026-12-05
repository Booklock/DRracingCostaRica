import { useAuth } from './AuthProvider'
import { Button } from '../components/ui/Button'

export function NoAccessPage({ comingSoon = false }: { comingSoon?: boolean }) {
  const { profile, signOut } = useAuth()
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg px-6 text-center">
      <div className="flex size-16 items-center justify-center rounded-2xl bg-ink font-display text-3xl font-bold text-white">DR</div>
      {comingSoon ? (
        <>
          <h1 className="font-display text-3xl font-bold">¡Pronto!</h1>
          <p className="max-w-sm text-[15px] text-muted">Su acceso ya está activo. La sección para su tipo de usuario se habilita en una próxima etapa de la app.</p>
        </>
      ) : (
        <>
          <h1 className="font-display text-3xl font-bold">Todavía no tiene acceso</h1>
          <p className="max-w-sm text-[15px] text-muted">
            El correo <strong>{profile?.email}</strong> no tiene una invitación. Pídale a la administración del equipo que lo invite y vuelva a entrar.
          </p>
        </>
      )}
      <Button variant="outline" onClick={signOut}>
        Cerrar sesión
      </Button>
    </div>
  )
}
