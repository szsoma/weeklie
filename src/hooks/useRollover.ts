import { useEffect } from 'react'
import { useStore } from '../store'

export function useRollover() {
  const isLoading = useStore((s) => s.isLoading)

  useEffect(() => {
    if (isLoading) return // wait until the first load completes
    const run = async () => {
      const ids = await useStore.getState().rolloverTasks()
      if (ids.length === 0) return
      useStore.getState().showToast(
        `${ids.length} unfinished task${ids.length > 1 ? 's' : ''} moved to today`,
        {
          label: 'Send to backlog',
          run: () => { void useStore.getState().moveTasksToBacklog(ids) },
        },
      )
    }
    run()
  }, [isLoading])
}
