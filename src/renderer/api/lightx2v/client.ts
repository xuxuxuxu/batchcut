/**
 * LightX2V API 客户端
 *
 * 独立的 axios 实例，用于与 LightX2V 数字人视频生成平台通信。
 * BaseURL: https://x2v.light-ai.top
 * 认证方式: Bearer Token
 */

import axios from 'axios'
import { useSettingsStore } from '@renderer/stores/settings-store'
import { logger } from '@renderer/utils/logger'

export const lightx2vClient = axios.create({
  baseURL: 'https://x2v.light-ai.top',
  timeout: 120000, // TTS 合成可能较慢
  headers: {
    'Content-Type': 'application/json'
  }
})

// ─── 请求拦截器：自动注入 Bearer Token ───────────────────────────────────

lightx2vClient.interceptors.request.use(
  (config) => {
    // 优先从 settingsStore 读取（后续任务会添加 lightx2vConfig 字段）
    const state = useSettingsStore.getState() as unknown as Record<string, unknown>
    const lightx2vConfig = state.lightx2vConfig as { apiToken?: string } | undefined
    let token = lightx2vConfig?.apiToken || ''

    // 兜底：从 localStorage 读取
    if (!token) {
      token = localStorage.getItem('lightx2v_token') || ''
    }

    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    } else {
      logger.warn('LightX2V-Client', '未配置 API Token，请求可能失败')
    }

    logger.info('LightX2V-Client', `→ 请求: ${config.method?.toUpperCase()} ${config.baseURL}${config.url}`, {
      hasToken: !!token,
      tokenPrefix: token ? token.slice(0, 15) + '...' : '(empty)',
      params: config.params
    })

    return config
  },
  (error) => {
    logger.error('LightX2V-Client', '请求拦截器错误', error)
    return Promise.reject(error)
  }
)

// ─── 响应拦截器：统一错误处理 ─────────────────────────────────────────────

lightx2vClient.interceptors.response.use(
  (response) => {
    logger.info('LightX2V-Client', `← 响应: ${response.status} ${response.config.url}`, {
      status: response.status,
      statusText: response.statusText,
      dataType: typeof response.data,
      dataSize: response.data instanceof Blob ? response.data.size : JSON.stringify(response.data || '').length
    })
    return response
  },
  (error) => {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status
      const data = error.response?.data

      logger.error('LightX2V-Client', `← 请求失败: ${status} ${error.config?.method?.toUpperCase()} ${error.config?.url}`, {
        status,
        statusText: error.response?.statusText,
        url: error.config?.url,
        method: error.config?.method,
        responseData: data,
        errorMessage: error.message
      })

      if (status === 401) {
        return Promise.reject(new Error('LightX2V Token 无效或已过期，请重新配置'))
      }

      if (status === 429) {
        return Promise.reject(new Error('LightX2V API 请求过于频繁，请稍后重试'))
      }

      const message =
        (data && typeof data === 'object' && 'message' in data
          ? (data as Record<string, unknown>).message
          : null) ||
        error.message ||
        '网络错误'

      return Promise.reject(new Error(`LightX2V 请求失败: ${message}`))
    }

    logger.error('LightX2V-Client', '未知错误', error)
    return Promise.reject(error)
  }
)
