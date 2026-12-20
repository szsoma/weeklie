import { useState } from 'react'
import { canPromptInstall, isIosDevice, promptInstall } from '../lib/install'
import { useStore } from '../store'
import { Button, Dialog } from '../ui'

/** How to put Weekly on the home screen, so it opens like an app and can remind you. */
export default function InstallHelp() {
  const open = useStore((s) => s.installHelpOpen)
  return open ? <InstallHelpDialog /> : null
}

function InstallHelpDialog() {
  const setOpen = useStore((s) => s.setInstallHelpOpen)
  const [canPrompt] = useState(canPromptInstall)
  const ios = isIosDevice(navigator.userAgent, navigator.maxTouchPoints ?? 0)
  const close = () => setOpen(false)

  return (
    <Dialog
      open
      onClose={close}
      title="Install Weekly"
      description="It opens from your home screen like an app, and it can show reminders."
      footer={canPrompt ? <>
        <Button onClick={close}>Not now</Button>
        <Button variant="primary" onClick={() => { void promptInstall().then(close) }}>Install</Button>
      </> : <Button variant="primary" onClick={close}>Done</Button>}
    >
      {ios ? (
        <ol className="grid list-decimal gap-2 pl-5 text-[15px]">
          <li>In Safari, tap the Share button.</li>
          <li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li>
          <li>Open Weekly from your Home Screen and sign in there.</li>
          <li>Set a time on a task and allow notifications when asked.</li>
        </ol>
      ) : !canPrompt && (
        <p className="text-[15px]">
          Use <b>Install</b> or <b>Add to Home Screen</b> in your browser's menu.
          Safari on a Mac has it under File → Add to Dock.
        </p>
      )}
      <p className="text-[14px] text-muted">
        Reminders show while Weekly is open or running in the background. Your phone may stop it
        after a while, so don't rely on them for anything that can't be missed.
      </p>
    </Dialog>
  )
}
