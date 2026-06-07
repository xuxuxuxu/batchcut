import { create } from 'zustand'
import type { Task, TaskStatus } from '@renderer/types/task'

interface TaskState {
  tasks: Task[]
  currentTask: Task | null
  loading: boolean
  total: number

  setTasks: (tasks: Task[], total: number) => void
  addTask: (task: Task) => void
  updateTask: (id: string, updates: Partial<Task>) => void
  setCurrentTask: (task: Task | null) => void
  setLoading: (loading: boolean) => void
  removeTask: (id: string) => void

  getActiveCount: () => number
  getCompletedTodayCount: () => number
  getFailedCount: () => number
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  currentTask: null,
  loading: false,
  total: 0,

  setTasks: (tasks, total) => set({ tasks, total }),

  addTask: (task) => set((state) => ({ tasks: [task, ...state.tasks], total: state.total + 1 })),

  updateTask: (id, updates) =>
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...updates } : t)),
      currentTask: state.currentTask?.id === id ? { ...state.currentTask, ...updates } : state.currentTask
    })),

  setCurrentTask: (task) => set({ currentTask: task }),

  setLoading: (loading) => set({ loading }),

  removeTask: (id) =>
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id !== id),
      total: state.total - 1
    })),

  getActiveCount: () => {
    const activeStatuses: TaskStatus[] = ['queued', 'processing']
    return get().tasks.filter((t) => activeStatuses.includes(t.status)).length
  },

  getCompletedTodayCount: () => {
    const today = new Date().toISOString().slice(0, 10)
    return get().tasks.filter((t) => t.status === 'completed' && t.completedAt?.slice(0, 10) === today).length
  },

  getFailedCount: () => get().tasks.filter((t) => t.status === 'failed').length
}))
