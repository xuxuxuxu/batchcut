import { contextBridge, ipcRenderer } from 'electron'

const api = {
  selectFiles: (filters?: { name: string; extensions: string[] }[]): Promise<string[]> =>
    ipcRenderer.invoke('file:selectFiles', filters),

  selectFolder: (): Promise<string> => ipcRenderer.invoke('file:selectFolder'),

  openFolder: (path: string): Promise<void> => ipcRenderer.invoke('file:openFolder', path),

  getAppInfo: (): Promise<{ version: string; platform: string }> =>
    ipcRenderer.invoke('app:getInfo'),

  quit: (): Promise<void> => ipcRenderer.invoke('app:quit'),

  onDownloadProgress: (callback: (progress: { id: string; percent: number }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: { id: string; percent: number }) =>
      callback(progress)
    ipcRenderer.on('download:progress', listener)
    return () => ipcRenderer.removeListener('download:progress', listener)
  },

  lightx2vLogin: (): Promise<string | null> => ipcRenderer.invoke('lightx2v:login')
}

export type ElectronAPI = typeof api

contextBridge.exposeInMainWorld('api', api)
