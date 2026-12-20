import { useEffect } from 'react'
import { focusBacklogSearchInput, focusCaptureInput, focusColumn, focusTaskRow, isEditableShortcutTarget } from '../lib/keyboard'
import { goToToday } from '../lib/navigation'
import { useStore } from '../store'

export function useGlobalShortcuts(isBoard: boolean) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Dialogs handle their own keys.
      if (document.querySelector('[role="dialog"]')) return
      const { openTaskId, backlogOpen, setOpenTask, setBacklogOpen, openKeyboardHelp } = useStore.getState()

      if (event.key === 'Escape') {
        if (openTaskId) {
          setOpenTask(null)
          focusTaskRow(openTaskId)
        } else if (backlogOpen) {
          setBacklogOpen(false)
        }
        return
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        focusCaptureInput()
        return
      }
      // Leave the browser's own shortcuts alone (Cmd+T, Cmd+N).
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (isEditableShortcutTarget(event.target)) return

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
        case 'p':
          useStore.getState().setPlanOpen(true)
          break
        case '?':
          openKeyboardHelp()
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
