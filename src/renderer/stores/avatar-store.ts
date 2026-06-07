import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AvatarModel, AvatarGenerationTask } from '@renderer/types/digital-avatar'
import { PRESET_MODEL_1 } from '@renderer/types/digital-avatar'

interface AvatarState {
  // 模特管理
  models: AvatarModel[]
  currentModel: AvatarModel | null

  // Actions - 模特
  setCurrentModel: (model: AvatarModel | null) => void
  addModel: (model: Omit<AvatarModel, 'id' | 'createdAt' | 'updatedAt'>) => AvatarModel
  updateModel: (id: string, updates: Partial<AvatarModel>) => void
  deleteModel: (id: string) => void

  // 生成任务管理
  tasks: AvatarGenerationTask[]
  addTask: (task: Omit<AvatarGenerationTask, 'id' | 'createdAt'>) => AvatarGenerationTask
  updateTask: (id: string, updates: Partial<AvatarGenerationTask>) => void
  removeTask: (id: string) => void
  clearCompletedTasks: () => void

  // 便捷查询方法
  getModelById: (id: string) => AvatarModel | undefined
  getTasksByModel: (modelId: string) => AvatarGenerationTask[]
}

export const useAvatarStore = create<AvatarState>()(
  persist(
    (set, get) => ({
      models: [{ ...PRESET_MODEL_1 }],
      currentModel: null,

      tasks: [],

      setCurrentModel: (model) => set({ currentModel: model }),

      addModel: (model) => {
        const now = new Date().toISOString()
        const newModel: AvatarModel = {
          ...model,
          id: crypto.randomUUID(),
          createdAt: now,
          updatedAt: now
        }
        set((state) => ({
          models: [...state.models, newModel]
        }))
        return newModel
      },

      updateModel: (id, updates) => {
        const now = new Date().toISOString()
        set((state) => ({
          models: state.models.map((m) =>
            m.id === id ? { ...m, ...updates, updatedAt: now } : m
          ),
          currentModel:
            state.currentModel?.id === id
              ? { ...state.currentModel, ...updates, updatedAt: now }
              : state.currentModel
        }))
      },

      deleteModel: (id) =>
        set((state) => ({
          models: state.models.filter((m) => m.id !== id),
          currentModel: state.currentModel?.id === id ? null : state.currentModel
        })),

      addTask: (task) => {
        const newTask: AvatarGenerationTask = {
          ...task,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString()
        }
        set((state) => ({
          tasks: [...state.tasks, newTask]
        }))
        return newTask
      },

      updateTask: (id, updates) =>
        set((state) => ({
          tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...updates } : t))
        })),

      removeTask: (id) =>
        set((state) => ({
          tasks: state.tasks.filter((t) => t.id !== id)
        })),

      clearCompletedTasks: () =>
        set((state) => ({
          tasks: state.tasks.filter((t) => t.status !== 'completed')
        })),

      getModelById: (id) => get().models.find((m) => m.id === id),

      getTasksByModel: (modelId) => get().tasks.filter((t) => t.modelId === modelId)
    }),
    {
      name: 'batchcut-avatar-store',
      partialize: (state) => ({
        models: state.models,
        tasks: state.tasks
      })
    }
  )
)
