import { useState } from 'react'
import { unlinkCalendar } from '../lib/calendar-client'
import { clearStoredSession, supabase } from '../lib/supabase'
import { Button, Dialog, Input } from '../ui'

export default function DeleteAccountDialog({ email, onClose }: { email: string; onClose: () => void }) {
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
      setError('Could not connect. Please try again.')
      setBusy(false)
      return
    }
    // The server no longer knows this session, so only this device needs clearing.
    unlinkCalendar()
    clearStoredSession()
    window.location.assign('/')
  }

  return (
    <Dialog
      open
      onClose={onClose}
      busy={busy}
      onSubmit={() => { void remove() }}
      title="Delete account"
      footer={<>
        <Button disabled={busy} onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="danger" loading={busy} disabled={busy || !matches}>Delete</Button>
      </>}
    >
      <p className="text-[15px] text-muted">
        This deletes your account and every task, habit and review in it. It cannot be undone.
        Type <b className="font-semibold break-all text-ink">{email}</b> to confirm.
      </p>
      <Input
        size="lg" inputMode="email" autoCapitalize="none" autoComplete="off" spellCheck={false}
        required autoFocus aria-label="Your account email" placeholder="Your account email"
        value={typed} onChange={(event) => setTyped(event.target.value)}
      />
      {error && <p role="alert" className="text-[14px] text-danger">{error}</p>}
    </Dialog>
  )
}
