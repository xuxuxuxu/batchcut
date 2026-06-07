import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface GeneratedVideo {
  id: string
  title: string
  videoUrl: string
  thumbnailUrl?: string
  duration?: number
  status: 'generating' | 'completed' | 'failed'
  source: 'avatar' | 'batch-edit'
  avatarName?: string
  templateName?: string
  createdAt: string
  error?: string
}

interface VideoStore {
  videos: GeneratedVideo[]
  addVideo: (video: Omit<GeneratedVideo, 'id' | 'createdAt'>) => GeneratedVideo
  updateVideo: (id: string, updates: Partial<GeneratedVideo>) => void
  removeVideo: (id: string) => void
  getVideosBySource: (source: 'avatar' | 'batch-edit') => GeneratedVideo[]
}

export const useVideoStore = create<VideoStore>()(
  persist(
    (set, get) => ({
      videos: [],

      addVideo: (video) => {
        const newVideo: GeneratedVideo = {
          ...video,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString()
        }
        set((state) => ({
          videos: [...state.videos, newVideo]
        }))
        return newVideo
      },

      updateVideo: (id, updates) =>
        set((state) => ({
          videos: state.videos.map((v) => (v.id === id ? { ...v, ...updates } : v))
        })),

      removeVideo: (id) =>
        set((state) => ({
          videos: state.videos.filter((v) => v.id !== id)
        })),

      getVideosBySource: (source) => get().videos.filter((v) => v.source === source)
    }),
    {
      name: 'batchcut-videos',
      partialize: (state) => ({
        videos: state.videos
      })
    }
  )
)
