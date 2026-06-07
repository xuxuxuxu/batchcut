import { getTask } from './endpoints/tasks'
import { useTaskStore } from '@renderer/stores/task-store'
import { DEFAULT_POLLING_INTERVALS } from '@shared/constants/app'
import type { TaskStatus } from '@shared/constants/app'

class Poller {
  private taskId: string
  private timer: ReturnType<typeof setTimeout> | null = null
  private retryCount = 0
  private maxRetry = 5

  constructor(taskId: string) {
    this.taskId = taskId
  }

  start(): void {
    this.poll()
  }

  stop(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  private async poll(): Promise<void> {
    try {
      const task = await getTask(this.taskId)
      useTaskStore.getState().updateTask(this.taskId, task)
      this.retryCount = 0

      const terminalStatuses: TaskStatus[] = ['completed', 'failed', 'cancelled']
      if (terminalStatuses.includes(task.status)) {
        return
      }

      const interval = DEFAULT_POLLING_INTERVALS[task.status] ?? 3000
      this.timer = setTimeout(() => this.poll(), interval)
    } catch (error) {
      this.retryCount++
      if (this.retryCount >= this.maxRetry) {
        console.error(`Poller for task ${this.taskId} exceeded max retries`)
        return
      }
      const backoff = Math.min(3000 * Math.pow(2, this.retryCount - 1), 30000)
      this.timer = setTimeout(() => this.poll(), backoff)
    }
  }
}

class PollerManager {
  private pollers: Map<string, Poller> = new Map()
  private maxConcurrent = 10

  startPolling(taskId: string): void {
    if (this.pollers.has(taskId)) return
    if (this.pollers.size >= this.maxConcurrent) {
      const oldestKey = this.pollers.keys().next().value
      if (oldestKey) {
        this.stopPolling(oldestKey)
      }
    }
    const poller = new Poller(taskId)
    this.pollers.set(taskId, poller)
    poller.start()
  }

  stopPolling(taskId: string): void {
    const poller = this.pollers.get(taskId)
    if (poller) {
      poller.stop()
      this.pollers.delete(taskId)
    }
  }

  stopAll(): void {
    this.pollers.forEach((poller) => poller.stop())
    this.pollers.clear()
  }
}

export const pollerManager = new PollerManager()
