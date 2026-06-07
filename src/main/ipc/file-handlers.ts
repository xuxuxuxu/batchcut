import { ipcMain, dialog, shell, app } from 'electron'
import { VIDEO_EXTENSIONS } from '@shared/constants/app'

export function registerFileHandlers(): void {
  ipcMain.handle('file:selectFiles', async (_event, filters?: { name: string; extensions: string[] }[]) => {
    const defaultFilters: Electron.FileFilter[] = filters ?? [
      { name: 'Video Files', extensions: [...VIDEO_EXTENSIONS] },
      { name: 'All Files', extensions: ['*'] }
    ]

    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: defaultFilters
    })

    if (result.canceled) return []
    return result.filePaths
  })

  ipcMain.handle('file:selectFolder', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory']
    })

    if (result.canceled) return ''
    return result.filePaths[0]
  })

  ipcMain.handle('file:openFolder', async (_event, path: string) => {
    await shell.openPath(path)
  })
}

export function registerAppHandlers(): void {
  ipcMain.handle('app:getInfo', () => {
    return {
      version: app.getVersion(),
      platform: process.platform
    }
  })

  ipcMain.handle('app:quit', () => {
    app.quit()
  })
}
