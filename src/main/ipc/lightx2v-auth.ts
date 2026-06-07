import { BrowserWindow, ipcMain } from 'electron'

export function registerLightx2vAuthHandlers(): void {
  ipcMain.handle('lightx2v:login', async () => {
    return new Promise<string | null>((resolve) => {
      const authWindow = new BrowserWindow({
        width: 1000,
        height: 700,
        title: 'LightX2V 登录',
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true
        }
      })

      authWindow.loadURL('https://x2v.light-ai.top/generate')

      let resolved = false

      // 轮询检查 localStorage 中的 accessToken
      const checkToken = setInterval(async () => {
        try {
          const token = await authWindow.webContents.executeJavaScript(
            `localStorage.getItem('accessToken')`
          )
          if (token) {
            clearInterval(checkToken)
            resolved = true
            authWindow.close()
            resolve(token)
          }
        } catch {
          // 窗口可能已关闭
          clearInterval(checkToken)
        }
      }, 1500)

      // 用户关闭窗口
      authWindow.on('closed', () => {
        clearInterval(checkToken)
        if (!resolved) {
          resolve(null)
        }
      })

      // 超时处理 (5 分钟)
      setTimeout(() => {
        clearInterval(checkToken)
        if (!resolved && !authWindow.isDestroyed()) {
          resolved = true
          authWindow.close()
          resolve(null)
        }
      }, 300000)
    })
  })
}
