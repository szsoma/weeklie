import { useEffect } from 'react'
import { focusBacklogSearchInput, focusCaptureInput, focusColumn, focusTaskRow, isEditableShortcutTarget } from '../lib/keyboard'
import { goToToday } from '../lib/navigation'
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
        tagFilter, setTagFilter, openPlan,
      } = useStore.getState()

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

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        focusCaptureInput()
        return
      }
      // Undo the last change that offered it. In a text field Cmd+Z stays the
      // browser's own undo.
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'z') {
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

      const day = dateForDigit(event.key, currentWeekStart)
      if (day) {
        event.preventDefault()
        focusColumn(day)
        return
      }

      switch (event.key.toLowerCase()) {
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
        // Comma and period need no AltGr on common layouts, unlike [ and ].
        case ',':
          void setCurrentWeekStart(prevWeek(currentWeekStart))
          break
        case '.':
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
