import type { ElectronAPI } from '../preload/index'

/// <reference types="vite/client" />

declare global {
  interface Window {
    api: ElectronAPI
  }
}
