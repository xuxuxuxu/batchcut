export interface IpcChannels {
  'file:selectFiles': { args: { filters?: FileFilter[] }; result: string[] }
  'file:selectFolder': { args: void; result: string }
  'file:openFolder': { args: { path: string }; result: void }
  'download:start': { args: { url: string; savePath: string }; result: string }
  'download:cancel': { args: { id: string }; result: void }
  'app:getInfo': { args: void; result: AppInfo }
  'app:quit': { args: void; result: void }
  'lightx2v:login': { args: void; result: string | null }
}

export interface FileFilter {
  name: string
  extensions: string[]
}

export interface AppInfo {
  version: string
  platform: string
}

export type IpcChannelName = keyof IpcChannels
export type IpcChannelArgs<T extends IpcChannelName> = IpcChannels[T]['args']
export type IpcChannelResult<T extends IpcChannelName> = IpcChannels[T]['result']
