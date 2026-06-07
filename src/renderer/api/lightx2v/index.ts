/**
 * LightX2V API 统一导出模块
 *
 * 包含：
 * - client: LightX2V axios 客户端实例
 * - tts: 文本转语音（克隆音色）
 * - video-generator: 数字人视频生成（提交任务、获取结果）
 * - task-monitor: 任务状态轮询
 * - utils: base64 编码工具
 */

export { lightx2vClient } from './client'
export { synthesizeSpeech } from './tts'
export type { TTSParams } from './tts'
export { submitAvatarVideo, getVideoResultUrl } from './video-generator'
export type { SubmitAvatarVideoParams, SubmitTaskResponse } from './video-generator'
export { pollTaskStatus } from './task-monitor'
export type { PollOptions } from './task-monitor'
export { urlToBase64, blobToBase64 } from './utils'

// ─── 一站式数字人视频生成方法 ───────────────────────────────────────────────

import { synthesizeSpeech } from './tts'
import { urlToBase64, blobToBase64 } from './utils'
import { submitAvatarVideo } from './video-generator'
import { pollTaskStatus } from './task-monitor'
import { getVideoResultUrl } from './video-generator'
import { logger } from '@renderer/utils/logger'

export interface GenerateAvatarVideoParams {
  /** 需要合成语音的文本 */
  text: string
  /** 数字人形象图片 URL */
  imageUrl: string
  /** 音色配置 */
  voiceConfig: {
    speakerId: string
    speed: number
    volume: number
    style?: string
    language?: string
  }
  /** 视频生成提示词 */
  prompt?: string
  /** 模型类型，默认 "SekoTalk" */
  modelCls?: string
  /** 进度回调 */
  onProgress?: (stage: string, detail?: string) => void
}

/**
 * 一站式生成数字人视频
 *
 * 完整流程：
 * 1. TTS 合成语音
 * 2. 下载图片并转 base64
 * 3. 音频转 base64
 * 4. 提交视频生成任务
 * 5. 轮询等待任务完成
 * 6. 获取结果视频 URL
 *
 * @param params 生成参数
 * @returns 视频 CDN URL
 */
export async function generateAvatarVideo(params: GenerateAvatarVideoParams): Promise<string> {
  const {
    text,
    imageUrl,
    voiceConfig,
    prompt = '让角色根据音频内容自然说话',
    modelCls = 'SekoTalk',
    onProgress
  } = params

  logger.info('LightX2V', '开始一站式视频生成', {
    textLength: text.length,
    imageUrl,
    voiceConfig: { ...voiceConfig, speakerId: voiceConfig.speakerId.slice(0, 10) + '...' },
    modelCls
  })

  try {
    // ── Step 1: TTS 合成语音 ──────────────────────────────────────────
    onProgress?.('tts', '正在合成语音...')
    logger.info('LightX2V', '[Step 1/6] TTS 合成语音')

    const audioBlob = await synthesizeSpeech({
      text,
      speakerId: voiceConfig.speakerId,
      speed: voiceConfig.speed,
      volume: voiceConfig.volume,
      style: voiceConfig.style || '正常',
      language: voiceConfig.language || 'ZH_CN'
    })

    logger.info('LightX2V', '[Step 1/6] TTS 合成完成', {
      audioBlobSize: audioBlob.size,
      audioBlobType: audioBlob.type
    })

    // ── Step 2: 图片转 base64 ────────────────────────────────────────
    onProgress?.('image', '正在处理图片...')
    logger.info('LightX2V', '[Step 2/6] 图片转 base64')

    const imageBase64 = await urlToBase64(imageUrl)

    logger.info('LightX2V', '[Step 2/6] 图片转 base64 完成', {
      imageBase64Length: imageBase64.length,
      imageBase64Prefix: imageBase64.slice(0, 50) + '...'
    })

    // ── Step 3: 音频转 base64 ────────────────────────────────────────
    onProgress?.('audio', '正在处理音频...')
    logger.info('LightX2V', '[Step 3/6] 音频转 base64')

    const audioBase64 = await blobToBase64(audioBlob)

    logger.info('LightX2V', '[Step 3/6] 音频转 base64 完成', {
      audioBase64Length: audioBase64.length,
      audioBase64Prefix: audioBase64.slice(0, 50) + '...'
    })

    // ── Step 4: 提交视频生成任务 ─────────────────────────────────────
    onProgress?.('submit', '正在提交视频生成任务...')
    logger.info('LightX2V', '[Step 4/6] 提交视频生成任务')

    const taskId = await submitAvatarVideo({
      imageBase64,
      audioBase64,
      prompt,
      modelCls
    })

    logger.info('LightX2V', '[Step 4/6] 任务提交完成', { taskId })

    // ── Step 5: 轮询等待任务完成 ─────────────────────────────────────
    onProgress?.('processing', `任务已提交 (${taskId})，等待生成...`)
    logger.info('LightX2V', '[Step 5/6] 轮询任务状态', { taskId })

    const status = await pollTaskStatus(taskId, {
      onProgress: (taskStatus, attempt) => {
        onProgress?.('processing', `视频生成中... (${taskStatus}, 已等待 ${attempt * 5}s)`)
      }
    })

    logger.info('LightX2V', '[Step 5/6] 轮询完成', { taskId, status })

    if (status === 'FAILED') {
      throw new Error('视频生成任务失败')
    }

    // ── Step 6: 获取结果视频 URL ─────────────────────────────────────
    onProgress?.('complete', '正在获取视频地址...')
    logger.info('LightX2V', '[Step 6/6] 获取视频结果 URL', { taskId })

    const videoUrl = await getVideoResultUrl(taskId)

    logger.info('LightX2V', '[Step 6/6] 获取视频 URL 完成', { videoUrl })

    onProgress?.('done', videoUrl)
    logger.info('LightX2V', '✅ 一站式视频生成全部完成', { videoUrl })

    return videoUrl
  } catch (error) {
    const message = error instanceof Error ? error.message : '未知错误'
    logger.error('LightX2V', '一站式视频生成失败', { error: message })
    onProgress?.('error', message)
    throw error
  }
}
