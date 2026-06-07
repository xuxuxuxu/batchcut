export function useIpc() {
  return {
    selectFiles: (filters?: { name: string; extensions: string[] }[]) =>
      window.api.selectFiles(filters),
    selectFolder: () => window.api.selectFolder(),
    openFolder: (path: string) => window.api.openFolder(path),
    getAppInfo: () => window.api.getAppInfo(),
    quit: () => window.api.quit()
  }
}
