import { Dialog } from '../ui'

export default function AboutScreen({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={<>
        <span className="sr-only">About </span>
        <img src="/weekly-logo-light.svg" alt="Weekly" className="logo-on-light-theme h-6 w-auto" />
        <img src="/weekly-logo.svg" alt="Weekly" className="logo-on-dark-theme h-6 w-auto" />
      </>}
    >
      <p className="text-[14px] leading-relaxed text-muted">
        Weekly is a calm planner for one week at a time. Type a task in plain
        words, give the week one focus, drag tasks to the days that suit,
        decide what happens to anything unfinished, wrap up the week when it
        ends, and look back on how your weeks went.
      </p>
      <p className="text-[14px] leading-relaxed text-muted">
        Nothing moves without you: unfinished tasks wait for your decision
        instead of piling up. Try the demo without an account, then sign in
        with Google to keep your planner on every device.
      </p>
    </Dialog>
  )
}
