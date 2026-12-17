import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { CONNECTION_ERROR, describeAuthError } from '../lib/auth-error'
import { MIN_PASSWORD_LENGTH, validateNewPassword } from '../lib/password'
import { clearStoredSession, supabase } from '../lib/supabase'
import { useStore } from '../store'

type DialogProps = { email: string; onClose: () => void }

const INPUT_CLASS =
  'h-12 w-full rounded-xl bg-transparent px-3.5 text-[16px] ring-1 ring-rule-strong ring-inset placeholder:text-faint'

function Dialog({ title, busy, onClose, onSubmit, children }: {
  title: string
  busy: boolean
  onClose: () => void
  onSubmit: () => Promise<void>
  children: ReactNode
}) {
  const ref = useRef<HTMLFormElement>(null)
  useFocusTrap(ref, true)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!busy) void onSubmit()
  }

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4"
      onClick={() => { if (!busy) onClose() }}
    >
      <form
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        aria-busy={busy}
        onSubmit={submit}
        onClick={(event) => event.stopPropagation()}
        className="grid w-[min(26rem,calc(100vw-2rem))] gap-4 rounded-2xl bg-surface p-6 shadow-2xl"
      >
        <h2 className="text-[20px] font-semibold tracking-tight">{title}</h2>
        {children}
      </form>
    </div>
  )
}

export function ChangePasswordDialog({ email, onClose }: DialogProps) {
  const showToast = useStore((s) => s.showToast)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const invalid = validateNewPassword(next)
    if (invalid) return setError(invalid)
    setError(null)
    setBusy(true)
    try {
      const { error: checkError } = await supabase.auth.signInWithPassword({ email, password: current })
      if (checkError) {
        setError(checkError.code === 'invalid_credentials' ? 'Your current password is wrong.' : describeAuthError(checkError))
        return
      }
      const { error: saveError } = await supabase.auth.updateUser({ password: next })
      if (saveError) return setError(describeAuthError(saveError))
      showToast('Password changed')
      onClose()
    } catch {
      setError(CONNECTION_ERROR)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title="Change password" busy={busy} onClose={onClose} onSubmit={save}>
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
      <input
        type="password" required autoFocus name="current-password" autoComplete="current-password"
        aria-label="Current password" placeholder="Current password"
        value={current} onChange={(event) => setCurrent(event.target.value)} className={INPUT_CLASS}
      />
      <input
        type="password" required name="new-password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH}
        aria-label="New password" placeholder={`New password, ${MIN_PASSWORD_LENGTH}+ characters`}
        value={next} onChange={(event) => setNext(event.target.value)} className={INPUT_CLASS}
      />
      {error && <p role="alert" className="text-[14px] text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={onClose} className="secondary-btn">Cancel</button>
        <button type="submit" disabled={busy} className="secondary-btn bg-ink! text-bg!">Save</button>
      </div>
    </Dialog>
  )
}

export function DeleteAccountDialog({ email, onClose }: DialogProps) {
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const matches = email !== '' && typed.trim().toLowerCase() === email.toLowerCase()

  const remove = async () => {
    if (!matches) return
    setError(null)
    setBusy(true)
    try {
      const { error: deleteError } = await supabase.rpc('delete_my_account')
      if (deleteError) {
        console.error('Account deletion failed', deleteError)
        setError("Couldn't delete your account. Nothing was deleted. Try again.")
        setBusy(false)
        return
      }
    } catch {
      setError(CONNECTION_ERROR)
      setBusy(false)
      return
    }
    // The server no longer knows this session, so only this device needs clearing.
    clearStoredSession()
    window.location.assign('/')
  }

  return (
    <Dialog title="Delete account" busy={busy} onClose={onClose} onSubmit={remove}>
      <p className="text-[15px] text-muted">
        This deletes your account and every task, habit and review in it. It cannot be undone.
        Type <b className="font-semibold break-all text-ink">{email}</b> to confirm.
      </p>
      <input
        type="text" inputMode="email" autoCapitalize="none" autoComplete="off" spellCheck={false}
        required autoFocus aria-label="Your account email" placeholder="Your account email"
        value={typed} onChange={(event) => setTyped(event.target.value)} className={INPUT_CLASS}
      />
      {error && <p role="alert" className="text-[14px] text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={onClose} className="secondary-btn">Cancel</button>
        <button type="submit" disabled={busy || !matches} className="secondary-btn bg-red-700! text-white!">Delete account</button>
      </div>
    </Dialog>
  )
}
