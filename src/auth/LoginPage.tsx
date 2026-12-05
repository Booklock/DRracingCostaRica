import { useState, type FormEvent } from 'react'
import { Mail } from 'lucide-react'
import { errorMessage, supabase } from '../lib/supabase'
import { Button } from '../components/ui/Button'
import { TextInput } from '../components/ui/Field'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'sent'>('email')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function sendLink(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: window.location.origin },
    })
    setBusy(false)
    if (error) setError(errorMessage(error))
    else setStep('sent')
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' })
    setBusy(false)
    if (error) setError(/expired|invalid/i.test(error.message) ? 'El código no es válido o ya venció. Pida uno nuevo.' : errorMessage(error))
  }

  return (
    <div className="flex min-h-dvh flex-col bg-ink text-white">
      <div className="flex flex-1 flex-col justify-center gap-8 px-6 py-10">
        <div className="flex flex-col items-center gap-3">
          <div className="flex size-20 items-center justify-center rounded-3xl bg-accent font-display text-4xl font-bold">DR</div>
          <h1 className="text-center font-display text-4xl font-bold">DR Racing Costa Rica</h1>
        </div>

        <div className="mx-auto w-full max-w-sm rounded-3xl bg-bg p-6 text-ink">
          {step === 'email' ? (
            <form onSubmit={sendLink} className="flex flex-col gap-4">
              <p className="text-[15px]">Escriba su correo y le enviamos un enlace para entrar. No necesita contraseña.</p>
              <TextInput label="Correo electrónico" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@correo.com" error={error} />
              <Button type="submit" loading={busy} icon={<Mail size={18} />} block>
                Enviarme el enlace
              </Button>
            </form>
          ) : (
            <form onSubmit={verifyCode} className="flex flex-col gap-4">
              <p className="text-[15px]">
                Le enviamos un correo a <strong>{email}</strong>. Toque el enlace del correo <strong>o</strong> escriba aquí el código de 6 dígitos que viene en el mensaje.
              </p>
              <TextInput label="Código" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" error={error} className="text-center text-2xl tracking-[.4em]" />
              <Button type="submit" loading={busy} disabled={code.length < 6} block>
                Entrar
              </Button>
              <Button variant="ghost" onClick={() => { setStep('email'); setCode(''); setError(null) }}>
                Usar otro correo o reenviar
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
