import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { EditingTemplate } from '@renderer/types/template'
import { DEFAULT_TEMPLATE } from '@renderer/types/template'

interface TemplateState {
  templates: EditingTemplate[]
  currentTemplate: EditingTemplate | null
  previewVideoPath: string | null

  setCurrentTemplate: (template: EditingTemplate | null) => void
  updateCurrentTemplate: (partial: Partial<EditingTemplate>) => void
  saveTemplate: (template: EditingTemplate) => EditingTemplate
  deleteTemplate: (id: string) => void
  setPreviewVideo: (path: string | null) => void
  loadTemplate: (id: string) => void
}

export const useTemplateStore = create<TemplateState>()(
  persist(
    (set, get) => ({
      templates: [],
      currentTemplate: null,
      previewVideoPath: null,

      setCurrentTemplate: (template) => set({ currentTemplate: template }),

      updateCurrentTemplate: (partial) =>
        set((state) => ({
          currentTemplate: state.currentTemplate
            ? { ...state.currentTemplate, ...partial }
            : null
        })),

      saveTemplate: (template) => {
        const now = new Date().toISOString()
        if (template.id) {
          const updated = { ...template, updatedAt: now }
          set((state) => ({
            templates: state.templates.map((t) => (t.id === template.id ? updated : t)),
            currentTemplate: updated
          }))
          return updated
        } else {
          const id = crypto.randomUUID()
          const created = { ...template, id, createdAt: now, updatedAt: now }
          set((state) => ({
            templates: [...state.templates, created],
            currentTemplate: created
          }))
          return created
        }
      },

      deleteTemplate: (id) =>
        set((state) => ({
          templates: state.templates.filter((t) => t.id !== id),
          currentTemplate: state.currentTemplate?.id === id ? null : state.currentTemplate
        })),

      setPreviewVideo: (path) => set({ previewVideoPath: path }),

      loadTemplate: (id) => {
        const template = get().templates.find((t) => t.id === id)
        if (template) {
          set({ currentTemplate: { ...template } })
        } else {
          set({ currentTemplate: { ...DEFAULT_TEMPLATE } })
        }
      }
    }),
    {
      name: 'batchcut-templates',
      partialize: (state) => ({
        templates: state.templates
      })
    }
  )
)
