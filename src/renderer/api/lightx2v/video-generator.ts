/**
 * LightX2V 视频生成模块
 *
 * 提交数字人视频生成任务，获取结果视频 URL。
 */

import { lightx2vClient } from './client'
import { logger } from '@renderer/utils/logger'

// ─── 类型定义 ────────────────────────────────────────────────────────────

export interface SubmitAvatarVideoParams {
  /** 图片 base64 编码（不含 data: 前缀） */
  imageBase64: string
  /** 音频 base64 编码（不含 data: 前缀） */
  audioBase64: string
  /** 视频生成提示词 */
  prompt?: string
  /** 模型类型，默认 "SekoTalk" */
  modelCls?: string
  /** 随机种子，默认随机生成 */
  seed?: number
}

export interface SubmitTaskResponse {
  task_id: string
  workers: Record<string, unknown>
  params: Record<string, unknown>
  wait_time: number
}

// ─── API 调用 ─────────────────────────────────────────────────────────────

/**
 * 提交数字人视频生成任务
 *
 * @param params 视频生成参数
 * @returns 任务 ID
 */
export async function submitAvatarVideo(params: SubmitAvatarVideoParams): Promise<string> {
  const {
    imageBase64,
    audioBase64,
    prompt = '让角色根据音频内容自然说话',
    modelCls = 'SekoTalk',
    seed = Math.floor(Math.random() * 1000000)
  } = params

  if (!imageBase64) {
    throw new Error('图片 base64 数据不能为空')
  }

  if (!audioBase64) {
    throw new Error('音频 base64 数据不能为空')
  }

  logger.info('LightX2V-Video', '提交视频生成任务', {
    modelCls,
    prompt,
    seed,
    imageBase64Length: imageBase64.length,
    audioBase64Length: audioBase64.length
  })

  try {
    const response = await lightx2vClient.post<SubmitTaskResponse>('/api/v1/task/submit', {
      task: 's2v',
      model_cls: modelCls,
      stage: 'single_stage',
      seed,
      prompt,
      input_image: {
        type: 'base64',
        data: imageBase64
      },
      input_audio: {
        type: 'base64',
        data: audioBase64
      }
    })

    const taskId = response.data.task_id

    if (!taskId) {
      throw new Error('提交任务成功但未返回 task_id')
    }

    logger.info('LightX2V-Video', '任务提交成功', {
      taskId,
      waitTime: response.data.wait_time
    })

    return taskId
  } catch (error) {
    if (error instanceof Error && error.message.includes('task_id')) {
      throw error
    }
    const message = error instanceof Error ? error.message : '未知错误'
    logger.error('LightX2V-Video', '提交任务失败', { error: message })
    throw new Error(`视频任务提交失败: ${message}`)
  }
}

/**
 * 获取生成的视频结果 URL
 *
 * @param taskId 任务 ID
 * @returns 视频 CDN URL
 */
export async function getVideoResultUrl(taskId: string): Promise<string> {
  if (!taskId) {
    throw new Error('taskId 不能为空')
  }

  logger.info('LightX2V-Video', '获取视频结果 URL', { taskId })

  try {
    const response = await lightx2vClient.get<{ url: string }>('/api/v1/task/result_url', {
      params: {
        task_id: taskId,
        name: 'output_video'
      }
    })

    const url = response.data.url

    if (!url) {
      throw new Error('获取结果 URL 成功但返回值为空')
    }

    logger.info('LightX2V-Video', '获取视频 URL 成功', { url })

    return url
  } catch (error) {
    if (error instanceof Error && error.message.includes('URL')) {
      throw error
    }
    const message = error instanceof Error ? error.message : '未知错误'
    logger.error('LightX2V-Video', '获取视频 URL 失败', { error: message })
    throw new Error(`获取视频结果 URL 失败: ${message}`)
  }
}
