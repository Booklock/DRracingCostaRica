import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'

const control =
  'w-full min-h-12 rounded-xl border border-[#D9D9D6] bg-white px-3.5 text-base text-ink placeholder:text-[#9A9A9A] focus:border-ink focus:outline-none disabled:bg-[#F0F0EE]'

interface FieldProps {
  label: string
  hint?: ReactNode
  error?: string | null
  children: (id: string, describedBy?: string) => ReactNode
}

export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId()
  const hintId = hint || error ? `${id}-hint` : undefined
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children(id, hintId)}
      {error ? (
        <p id={hintId} className="text-sm text-accent-dark">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; error?: string | null }
export function TextInput({ label, hint, error, className = '', ...rest }: InputProps) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id, d) => <input id={id} aria-describedby={d} aria-invalid={!!error || undefined} className={`${control} ${className}`} {...rest} />}
    </Field>
  )
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: ReactNode; children: ReactNode }
export function SelectInput({ label, hint, className = '', children, ...rest }: SelectProps) {
  return (
    <Field label={label} hint={hint}>
      {(id, d) => (
        <select id={id} aria-describedby={d} className={`${control} ${className}`} {...rest}>
          {children}
        </select>
      )}
    </Field>
  )
}

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: ReactNode }
export function TextArea({ label, hint, className = '', ...rest }: TextareaProps) {
  return (
    <Field label={label} hint={hint}>
      {(id, d) => <textarea id={id} aria-describedby={d} rows={3} className={`${control} py-3 ${className}`} {...rest} />}
    </Field>
  )
}

/** Botones tipo "píldora" para elegir una opción (más fácil que un select en el celular). */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={`min-h-11 rounded-xl border px-4 text-[15px] font-semibold ${value === o.value ? 'border-ink bg-ink text-white' : 'border-[#D9D9D6] bg-white text-ink'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function MultiChoice<T extends string>({ label, values, options, onChange }: { label: string; values: T[]; options: { value: T; label: string }[]; onChange: (v: T[]) => void }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = values.includes(o.value)
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? values.filter((v) => v !== o.value) : [...values, o.value])}
              className={`min-h-11 rounded-xl border px-4 text-[15px] font-semibold ${on ? 'border-accent bg-accent text-white' : 'border-[#D9D9D6] bg-white text-ink'}`}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
