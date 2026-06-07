import { create } from 'zustand'

export interface SelectedFile {
  path: string
  name: string
  size: number
  duration?: number
  format?: string
  /** 浏览器 File 对象（拖拽或文件选择时可用） */
  file?: File
}

interface FileState {
  files: SelectedFile[]
  addFiles: (files: SelectedFile[]) => void
  removeFile: (path: string) => void
  clearFiles: () => void
}

export const useFileStore = create<FileState>((set) => ({
  files: [],

  addFiles: (newFiles) =>
    set((state) => {
      const existingPaths = new Set(state.files.map((f) => f.path))
      const unique = newFiles.filter((f) => !existingPaths.has(f.path))
      return { files: [...state.files, ...unique] }
    }),

  removeFile: (path) => set((state) => ({ files: state.files.filter((f) => f.path !== path) })),

  clearFiles: () => set({ files: [] })
}))
