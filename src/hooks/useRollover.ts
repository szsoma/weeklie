import { useEffect } from 'react'
import { useStore } from '../store'

export function useRollover() {
  const isLoading = useStore((s) => s.isLoading)

  useEffect(() => {
    if (isLoading) return // wait until the first load completes
    const run = async () => {
      const count = await useStore.getState().rolloverTasks()
      if (count > 0) {
        useStore.getState().showToast(`${count} task${count > 1 ? 's' : ''} moved to today`)
      }
    }
    run()
  }, [isLoading])
}
