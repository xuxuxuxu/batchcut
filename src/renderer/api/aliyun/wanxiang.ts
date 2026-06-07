/**
 * 通义万相（Wanxiang）文生图 API 封装
 *
 * 通义万相使用 DashScope API（非阿里云 OpenAPI），
 * 通过异步任务方式生成图片，完成后自动上传 OSS 并注册为 IMS 媒资。
 */

import axios from 'axios'
import { useSettingsStore } from '@renderer/stores/settings-store'
import { uploadFileFromUrl } from './oss-upload'
import { registerMedia } from './ims'

// ─── 类型定义 ────────────────────────────────────────────────────────

/** 文生图请求参数 */
export interface GenerateImageOptions {
  /** 正向提示词 */
  prompt: string
  /** 反向提示词 */
  negativePrompt?: string
  /** 生成风格，默认从 settings 的 wanxiangConfig.defaultStyle 获取 */
  style?: string
  /** 图片尺寸 */
  size?: '1024*1024' | '720*720' | '1280*720'
  /** 生成数量，默认 1 */
  count?: number
}

/** 文生图结果 */
export interface GeneratedImage {
  /** 原始生成 URL（临时，有效期有限） */
  url: string
  /** 上传到 OSS 后的永久 URL */
  ossUrl: string
  /** 注册为 IMS 媒资后的 ID */
  mediaId: string
}

// ─── 常量 ────────────────────────────────────────────────────────────

/** DashScope API 基础路径
 *
 * IMS API 支持 CORS（Access-Control-Allow-Origin: *），可直接从浏览器调用。
 * DashScope API 不支持 CORS，需要通过代理。
 * 开发环境通过 Vite proxy (/api/dashscope) 转发请求。
 * 生产环境（打包后的 Electron）直接请求（Electron renderer 不受 CORS 限制的场景）。
 */
const DASHSCOPE_BASE = import.meta.env.DEV
  ? '/api/dashscope'
  : 'https://dashscope.aliyuncs.com'

/** 通义万相异步生成接口 */
const DASHSCOPE_TEXT2IMAGE_URL =
  `${DASHSCOPE_BASE}/api/v1/services/aigc/text2image/image-synthesis`

/** 通义万相任务查询接口前缀 */
const DASHSCOPE_TASK_URL = `${DASHSCOPE_BASE}/api/v1/tasks`

/** 轮询间隔（毫秒） */
const POLL_INTERVAL = 3000

/** 轮询最大次数 */
const POLL_MAX_ATTEMPTS = 60

// ─── 获取 API Key ────────────────────────────────────────────────────

/**
 * 从 settings-store 获取通义万相 API Key
 */
function getDashScopeApiKey(): string {
  const { wanxiangConfig } = useSettingsStore.getState()
  if (!wanxiangConfig.apiKey) {
    throw new Error('请先在设置中配置通义万相 API Key')
  }
  return wanxiangConfig.apiKey
}

// ─── 核心函数 ────────────────────────────────────────────────────────

/**
 * 通义万相文生图
 *
 * 完整流程：
 * 1. 提交生成任务到 DashScope API
 * 2. 轮询等待任务完成
 * 3. 下载生成的图片并上传到 OSS
 * 4. 注册为 IMS 媒资
 * 5. 返回完整结果
 *
 * @param options 生成参数
 * @returns 生成的图片信息（原始 URL、OSS URL、媒资 ID）
 */
export async function generateImage(options: GenerateImageOptions): Promise<GeneratedImage> {
  if (!options.prompt) {
    throw new Error('生成图片失败: 提示词不能为空')
  }

  const apiKey = getDashScopeApiKey()
  const { wanxiangConfig } = useSettingsStore.getState()

  // 1. 提交生成任务
  const style = options.style || wanxiangConfig.defaultStyle || '扁平插画'
  const size = options.size || '1024*1024'
  const n = options.count || 1

  const taskId = await submitText2ImageTask(apiKey, {
    prompt: options.prompt,
    negativePrompt: options.negativePrompt,
    style,
    size,
    n
  })

  // 2. 轮询等待完成
  const imageUrl = await pollTaskResult(apiKey, taskId)

  // 3. 上传到 OSS
  const ossResult = await uploadFileFromUrl(imageUrl, 'ai-images/')

  // 4. 注册为 IMS 媒资
  const mediaId = await registerMedia(ossResult.url, options.prompt.substring(0, 100), 'image')

  return {
    url: imageUrl,
    ossUrl: ossResult.url,
    mediaId
  }
}

// ─── 提交生成任务 ────────────────────────────────────────────────────

interface Text2ImageParams {
  prompt: string
  negativePrompt?: string
  style: string
  size: string
  n: number
}

/**
 * 提交通义万相文生图异步任务
 *
 * @returns taskId 任务 ID
 */
async function submitText2ImageTask(
  apiKey: string,
  params: Text2ImageParams
): Promise<string> {
  const body: Record<string, unknown> = {
    model: 'wanx-v1',
    input: {
      prompt: params.prompt,
      ...(params.negativePrompt ? { negative_prompt: params.negativePrompt } : {})
    },
    parameters: {
      style: params.style,
      size: params.size,
      n: params.n
    }
  }

  try {
    const response = await axios.post<{
      output: { task_id: string; task_status: string }
      request_id: string
    }>(DASHSCOPE_TEXT2IMAGE_URL, body, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'X-DashScope-Async': 'enable'
      },
      timeout: 30000
    })

    const taskId = response.data?.output?.task_id
    if (!taskId) {
      throw new Error('提交生成任务失败: 服务端未返回任务 ID')
    }

    return taskId
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const errData = error.response?.data as Record<string, unknown> | undefined
      if (errData) {
        const message = (errData.message as string) || (errData.Message as string) || ''
        const code = (errData.code as string) || (errData.Code as string) || ''
        throw new Error(`提交生成任务失败: [${code}] ${message}`)
      }
      throw new Error(`提交生成任务失败: ${error.message}`)
    }
    throw error
  }
}

// ─── 轮询任务结果 ────────────────────────────────────────────────────

/**
 * 轮询通义万相任务直到完成
 *
 * @returns 生成图片的 URL
 */
async function pollTaskResult(apiKey: string, taskId: string): Promise<string> {
  for (let attempt = 0; attempt < POLL_MAX_ATTEMPTS; attempt++) {
    const result = await queryTask(apiKey, taskId)

    const status = result.output.task_status

    if (status === 'SUCCEEDED') {
      const results = result.output.results
      if (!results || results.length === 0) {
        throw new Error('生成任务完成但未返回图片结果')
      }
      return results[0].url
    }

    if (status === 'FAILED') {
      const message = result.output.message || '生成任务执行失败'
      const code = result.output.code || ''
      throw new Error(`生成图片失败: [${code}] ${message}`)
    }

    // 还在进行中，等待后重试
    if (status === 'PENDING' || status === 'RUNNING') {
      await sleep(POLL_INTERVAL)
      continue
    }

    // 未知状态
    throw new Error(`生成图片失败: 未知任务状态 "${status}"`)
  }

  throw new Error('生成图片超时: 任务未在规定时间内完成')
}

/**
 * 查询单个通义万相任务状态
 */
async function queryTask(
  apiKey: string,
  taskId: string
): Promise<{
  output: {
    task_id: string
    task_status: string
    results?: { url: string }[]
    code?: string
    message?: string
  }
  request_id: string
}> {
  try {
    const response = await axios.get(`${DASHSCOPE_TASK_URL}/${taskId}`, {
      headers: {
        Authorization: `Bearer ${apiKey}`
      },
      timeout: 15000
    })

    return response.data
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const errData = error.response?.data as Record<string, unknown> | undefined
      if (errData) {
        const message = (errData.message as string) || ''
        const code = (errData.code as string) || ''
        throw new Error(`查询生成任务失败: [${code}] ${message}`)
      }
      throw new Error(`查询生成任务失败: ${error.message}`)
    }
    throw error
  }
}

// ─── 工具函数 ────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
