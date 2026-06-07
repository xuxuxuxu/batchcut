import { useEffect, useRef } from 'react'
import { getTask } from '@renderer/api/endpoints/tasks'
import { useTaskStore } from '@renderer/stores/task-store'
import { pollerManager } from '@renderer/api/poller'

export function useTaskPolling(taskId: string | undefined) {
  const updateTask = useTaskStore((s) => s.updateTask)
  const mountedRef = useRef(true)

  useEffect(() => {
    if (!taskId) return
    mountedRef.current = true
    pollerManager.startPolling(taskId)

    return () => {
      mountedRef.current = false
      pollerManager.stopPolling(taskId)
    }
  }, [taskId])
}
