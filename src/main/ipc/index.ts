import { registerFileHandlers, registerAppHandlers } from './file-handlers'
import { registerLightx2vAuthHandlers } from './lightx2v-auth'

export function registerIpcHandlers(): void {
  registerFileHandlers()
  registerAppHandlers()
  registerLightx2vAuthHandlers()
}
