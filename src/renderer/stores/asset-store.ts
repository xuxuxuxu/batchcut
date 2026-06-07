import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Asset, AssetType } from '@renderer/types/asset'

interface AssetState {
  assets: Asset[]

  addAsset: (asset: Asset) => void
  addAssets: (assets: Asset[]) => void
  removeAsset: (id: string) => void
  updateAsset: (id: string, updates: Partial<Asset>) => void
  getAssetsByType: (type: AssetType) => Asset[]
  searchAssets: (query: string, type?: AssetType) => Asset[]
  getAssetById: (id: string) => Asset | undefined
  matchAssetsByKeywords: (keywords: string[], type?: AssetType) => Asset[]
}

export const useAssetStore = create<AssetState>()(
  persist(
    (set, get) => ({
      assets: [],

      addAsset: (asset) => set((state) => ({ assets: [...state.assets, asset] })),

      addAssets: (assets) => set((state) => ({ assets: [...state.assets, ...assets] })),

      removeAsset: (id) => set((state) => ({ assets: state.assets.filter((a) => a.id !== id) })),

      updateAsset: (id, updates) =>
        set((state) => ({
          assets: state.assets.map((a) => (a.id === id ? { ...a, ...updates } : a))
        })),

      getAssetsByType: (type) => {
        return get().assets.filter((a) => a.type === type)
      },

      searchAssets: (query, type?) => {
        const lowerQuery = query.toLowerCase()
        return get().assets.filter((a) => {
          if (type && a.type !== type) return false
          const nameMatch = a.name.toLowerCase().includes(lowerQuery)
          const tagMatch = a.tags.some((tag) => tag.toLowerCase().includes(lowerQuery))
          return nameMatch || tagMatch
        })
      },

      getAssetById: (id) => {
        return get().assets.find((a) => a.id === id)
      },

      matchAssetsByKeywords: (keywords, type?) => {
        const lowerKeywords = keywords.map((k) => k.toLowerCase())
        return get().assets.filter((a) => {
          if (type && a.type !== type) return false
          return a.tags.some((tag) =>
            lowerKeywords.some((kw) => tag.toLowerCase().includes(kw))
          )
        })
      }
    }),
    {
      name: 'batchcut-assets'
    }
  )
)
