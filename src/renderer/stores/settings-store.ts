import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { logger } from '@renderer/utils/logger'

// 默认阿里云配置（用于初始化和版本迁移）
const DEFAULT_ALIYUN_CONFIG: AliyunConfig = {
  accessKeyId: '',
  accessKeySecret: '',
  region: 'cn-shanghai',
  ossBucket: ''
}

interface AliyunConfig {
  accessKeyId: string
  accessKeySecret: string
  region: string
  ossBucket: string
}

interface WanxiangConfig {
  apiKey: string
  defaultStyle: string
}

interface DefaultProducingConfig {
  bgmVolume: number
  voiceVolume: number
  illustrationInterval: number
  outputResolution: string
}

interface LightX2VConfig {
  apiToken: string
  baseUrl: string
}

const DEFAULT_LIGHTX2V_CONFIG: LightX2VConfig = {
  apiToken: '',
  baseUrl: 'https://x2v.light-ai.top'
}

interface SettingsState {
  apiEndpoint: string
  authToken: string
  defaultOutputDir: string
  concurrentLimit: number
  notifications: {
    taskComplete: boolean
    taskFailed: boolean
    updateAvailable: boolean
  }
  language: string
  aliyunConfig: AliyunConfig
  wanxiangConfig: WanxiangConfig
  defaultProducingConfig: DefaultProducingConfig
  lightx2vConfig: LightX2VConfig

  setApiEndpoint: (url: string) => void
  setAuthToken: (token: string) => void
  setDefaultOutputDir: (dir: string) => void
  setConcurrentLimit: (limit: number) => void
  setNotifications: (notifications: Partial<SettingsState['notifications']>) => void
  setLanguage: (lang: string) => void
  setAliyunConfig: (config: Partial<AliyunConfig>) => void
  setWanxiangConfig: (config: Partial<WanxiangConfig>) => void
  setDefaultProducingConfig: (config: Partial<DefaultProducingConfig>) => void
  setLightx2vConfig: (config: Partial<SettingsState['lightx2vConfig']>) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      apiEndpoint: 'https://api.batchcut.com',
      authToken: '',
      defaultOutputDir: '',
      concurrentLimit: 3,
      notifications: {
        taskComplete: true,
        taskFailed: true,
        updateAvailable: true
      },
      language: 'zh-CN',
      aliyunConfig: { ...DEFAULT_ALIYUN_CONFIG },
      wanxiangConfig: {
        apiKey: '',
        defaultStyle: '扁平插画'
      },
      defaultProducingConfig: {
        bgmVolume: 30,
        voiceVolume: 100,
        illustrationInterval: 15,
        outputResolution: '1080p'
      },
      lightx2vConfig: { ...DEFAULT_LIGHTX2V_CONFIG },

      setApiEndpoint: (url) => set({ apiEndpoint: url }),
      setAuthToken: (token) => set({ authToken: token }),
      setDefaultOutputDir: (dir) => set({ defaultOutputDir: dir }),
      setConcurrentLimit: (limit) => set({ concurrentLimit: limit }),
      setNotifications: (notifications) =>
        set((state) => ({ notifications: { ...state.notifications, ...notifications } })),
      setLanguage: (lang) => set({ language: lang }),
      setAliyunConfig: (config) =>
        set((state) => ({ aliyunConfig: { ...state.aliyunConfig, ...config } })),
      setWanxiangConfig: (config) =>
        set((state) => ({ wanxiangConfig: { ...state.wanxiangConfig, ...config } })),
      setDefaultProducingConfig: (config) =>
        set((state) => ({ defaultProducingConfig: { ...state.defaultProducingConfig, ...config } })),
      setLightx2vConfig: (config) =>
        set((state) => ({ lightx2vConfig: { ...state.lightx2vConfig, ...config } }))
    }),
    {
      name: 'batchcut-settings',
      version: 3,
      // 迁移逻辑：旧版本数据兼容处理
      migrate: (persistedState: unknown, version: number) => {
        logger.info('SettingsStore', 'persist migrate 触发', { fromVersion: version, toVersion: 3 })
        const state = (persistedState ?? {}) as Partial<SettingsState>
        if (version < 2) {
          const oldConfig = state.aliyunConfig
          const isEmpty =
            !oldConfig ||
            !oldConfig.accessKeyId ||
            !oldConfig.accessKeySecret ||
            !oldConfig.region ||
            !oldConfig.ossBucket
          if (isEmpty) {
            logger.warn('SettingsStore', '检测到空的 aliyunConfig，已重置为默认值', {
              old: oldConfig
            })
            state.aliyunConfig = { ...DEFAULT_ALIYUN_CONFIG }
          }
        }
        if (version < 3) {
          if (!state.lightx2vConfig) {
            logger.info('SettingsStore', '迁移: 添加 lightx2vConfig 默认值')
            state.lightx2vConfig = { ...DEFAULT_LIGHTX2V_CONFIG }
          }
        }
        return state as SettingsState
      },
      // merge 策略：localStorage 中缺失的字段使用代码默认值（防止旧数据缺字段时报错）
      merge: (persistedState: unknown, currentState: SettingsState) => {
        const persisted = (persistedState ?? {}) as Partial<SettingsState>
        const merged: SettingsState = {
          ...currentState,
          ...persisted,
          aliyunConfig: {
            ...currentState.aliyunConfig,
            ...(persisted.aliyunConfig ?? {})
          },
          wanxiangConfig: {
            ...currentState.wanxiangConfig,
            ...(persisted.wanxiangConfig ?? {})
          },
          notifications: {
            ...currentState.notifications,
            ...(persisted.notifications ?? {})
          },
          defaultProducingConfig: {
            ...currentState.defaultProducingConfig,
            ...(persisted.defaultProducingConfig ?? {})
          },
          lightx2vConfig: {
            ...currentState.lightx2vConfig,
            ...(persisted.lightx2vConfig ?? {})
          }
        }
        // 兜底：若合并后的 aliyunConfig 关键字段仍为空字符串，则使用默认值
        if (
          !merged.aliyunConfig.accessKeyId ||
          !merged.aliyunConfig.accessKeySecret ||
          !merged.aliyunConfig.region ||
          !merged.aliyunConfig.ossBucket
        ) {
          logger.warn('SettingsStore', 'merge 后 aliyunConfig 仍为空，使用默认值兜底')
          merged.aliyunConfig = { ...DEFAULT_ALIYUN_CONFIG }
        }
        return merged
      }
    }
  )
)
