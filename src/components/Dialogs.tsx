import AboutScreen from './AboutScreen'
import AppleRemindersSetup from './AppleRemindersSetup'
import CalendarSetup from './CalendarSetup'
import DeleteAccountDialog from './DeleteAccountDialog'
import FeaturesScreen from './FeaturesScreen'
import InstallHelp from './InstallHelp'
import KeyboardShortcutsDialog from './KeyboardShortcutsDialog'
import PastWeeks from './PastWeeks'
import PlanMode from './PlanMode'
import ResetDemoDialog from './ResetDemoDialog'
import StatsScreen from './StatsScreen'
import WrapUp from './WrapUp'

/** Opened from the menu. The other dialogs open through the store. */
export type MenuDialog = 'about' | 'features' | 'delete-account' | 'reset-demo'

type Props = {
  menuDialog: MenuDialog | null
  onClose: () => void
  email: string
  onResetDemo: () => void
}

/** Everything that opens over the week. App.tsx downloads it separately. */
export default function Dialogs({ menuDialog, onClose, email, onResetDemo }: Props) {
  return (
    <>
      <WrapUp />
      <PlanMode />
      <StatsScreen />
      <PastWeeks />
      <CalendarSetup />
      <InstallHelp />
      <KeyboardShortcutsDialog />
      <AppleRemindersSetup />
      {menuDialog === 'about' && <AboutScreen onClose={onClose} />}
      {menuDialog === 'features' && <FeaturesScreen onClose={onClose} />}
      {menuDialog === 'delete-account' && <DeleteAccountDialog email={email} onClose={onClose} />}
      {menuDialog === 'reset-demo' && <ResetDemoDialog onClose={onClose} onConfirm={onResetDemo} />}
    </>
  )
}
