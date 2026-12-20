import { nextWeek, prevWeek } from '../dates'
import { useStore } from '../store'
import { focusColumn } from './keyboard'
import { goToToday } from './navigation'
import { printWeek } from './print'
import type { SlashCommandId } from './slash-commands'
import { normalizeTag } from './tags'

/** Does what a slash command says. `board` is the wide layout. */
export async function runSlashCommand(id: SlashCommandId, text: string, { board }: { board: boolean }): Promise<void> {
  const state = useStore.getState()
  switch (id) {
    case 'this-week':
      goToToday()
      return
    case 'next-week':
      await state.setCurrentWeekStart(nextWeek(state.currentWeekStart))
      return
    case 'last-week':
      await state.setCurrentWeekStart(prevWeek(state.currentWeekStart))
      return
    case 'backlog':
      if (board) state.setBacklogOpen(true)
      focusColumn('backlog')
      return
    case 'plan':
      state.openPlan()
      return
    case 'wrap-up':
      state.setWrapUpOpen(true)
      return
    case 'stats':
      state.setStatsOpen(true)
      return
    case 'print':
      printWeek()
      return
    case 'focus':
      if (await state.saveIntention(state.currentWeekStart, text)) {
        state.showToast(text.trim() ? 'Focus saved' : 'Focus removed')
      } else {
        state.showToast("Couldn't save the focus. Try again.")
      }
      return
    case 'tag': {
      const tag = normalizeTag(text)
      state.setTagFilter(tag)
      if (text.trim() && !tag) state.showToast('Tags start with a letter, like #acme')
      return
    }
    case 'shortcuts':
      state.openKeyboardHelp()
      return
  }
}
