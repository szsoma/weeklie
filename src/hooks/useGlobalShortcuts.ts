import { useEffect } from 'react'
import { focusBacklogSearchInput, focusCaptureInput, focusColumn, focusTaskRow, isEditableShortcutTarget } from '../lib/keyboard'
import { goToToday } from '../lib/navigation'
import { shortcutKey } from '../lib/shortcut-key'
import { dateForDigit } from '../lib/week-keys'
import { nextWeek, prevWeek } from '../dates'
import { useStore } from '../store'

export function useGlobalShortcuts(isBoard: boolean) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Dialogs handle their own keys.
      if (document.querySelector('[role="dialog"]')) return
      const {
        openTaskId, backlogOpen, setOpenTask, setBacklogOpen, openKeyboardHelp,
        currentWeekStart, setCurrentWeekStart, setWrapUpOpen, toast, dismissToast,
        tagFilter, setTagFilter, openPlan, loadedAt,
      } = useStore.getState()
      // Nothing to act on yet.
      if (loadedAt === null) return

      if (event.key === 'Escape') {
        if (openTaskId) {
          setOpenTask(null)
          focusTaskRow(openTaskId)
        } else if (backlogOpen) {
          setBacklogOpen(false)
        } else if (tagFilter) {
          setTagFilter(null)
        }
        return
      }

      const key = shortcutKey(event)
      if ((event.metaKey || event.ctrlKey) && key === 'k') {
        event.preventDefault()
        focusCaptureInput()
        return
      }
      // Undo the last change that offered it. In a text field Cmd+Z stays the
      // browser's own undo.
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && key === 'z') {
        if (isEditableShortcutTarget(event.target)) return
        if (toast?.action?.label === 'Undo') {
          event.preventDefault()
          toast.action.run()
          dismissToast()
        }
        return
      }
      // Leave the browser's own shortcuts alone (Cmd+T, Cmd+N).
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (isEditableShortcutTarget(event.target)) return

      const day = dateForDigit(key, currentWeekStart)
      if (day) {
        event.preventDefault()
        focusColumn(day)
        return
      }

      switch (key) {
        case 'n':
          focusCaptureInput()
          break
        case 'b':
          if (!isBoard) return
          setBacklogOpen(!backlogOpen)
          if (!backlogOpen) focusColumn('backlog')
          break
        case '/':
          if (isBoard) setBacklogOpen(true)
          focusBacklogSearchInput()
          break
        case 't':
          goToToday()
          break
        case '?':
          openKeyboardHelp()
          break
        // Comma and period need no AltGr on common layouts. [ and ] work too
        // where they are plain keys (US, UK); with AltGr they arrive with Ctrl
        // or Alt held and are left alone above. AZERTY types "." with Shift.
        case ',':
        case '[':
          void setCurrentWeekStart(prevWeek(currentWeekStart))
          break
        case '.':
        case ']':
          void setCurrentWeekStart(nextWeek(currentWeekStart))
          break
        case 'w':
          setWrapUpOpen(true)
          break
        case 'p':
          openPlan()
          break
        default:
          return
      }
      event.preventDefault()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isBoard])
}
