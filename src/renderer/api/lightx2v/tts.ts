/**
 * LightX2V TTS（文本转语音）模块
 *
 * 调用 LightX2V 克隆音色 TTS API 将文本转换为 WAV 音频。
 */

import { lightx2vClient } from './client'
import { logger } from '@renderer/utils/logger'

// ─── 类型定义 ────────────────────────────────────────────────────────────

export interface TTSParams {
  /** 需要合成语音的文本 */
  text: string
  /** 音色 ID */
  speakerId: string
  /** 语音风格，默认 "正常" */
  style?: string
  /** 语速，默认 1.3 */
  speed?: number
  /** 音量，默认 -4 */
  volume?: number
  /** 音调，默认 0 */
  pitch?: number
  /** 语言代码，默认 "ZH_CN" */
  language?: string
}

// ─── API 调用 ─────────────────────────────────────────────────────────────

/**
 * 调用 TTS 接口合成语音
 *
 * @param params TTS 参数
 * @returns WAV 格式的 Blob
 */
export async function synthesizeSpeech(params: TTSParams): Promise<Blob> {
  const {
    text,
    speakerId,
    style = '正常',
    speed = 1.3,
    volume = -4,
    pitch = 0,
    language = 'ZH_CN'
  } = params

  if (!text || !text.trim()) {
    throw new Error('TTS 文本不能为空')
  }

  if (!speakerId) {
    throw new Error('TTS 音色 ID (speakerId) 不能为空')
  }

  logger.info('LightX2V-TTS', '开始合成语音', {
    textLength: text.length,
    speakerId,
    style,
    speed,
    volume,
    pitch,
    language
  })

  try {
    const response = await lightx2vClient.post(
      '/api/v1/voice/clone/tts',
      {
        text,
        speaker_id: speakerId,
        style,
        speed,
        volume,
        pitch,
        language
      },
      {
        responseType: 'blob'
      }
    )

    const blob = response.data as Blob

    if (!blob || blob.size === 0) {
      throw new Error('TTS 返回的音频数据为空')
    }

    logger.info('LightX2V-TTS', '语音合成成功', {
      blobSize: blob.size,
      blobType: blob.type
    })

    return blob
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('TTS')) {
      throw error
    }
    const message = error instanceof Error ? error.message : '未知错误'
    logger.error('LightX2V-TTS', '语音合成失败', { error: message })
    throw new Error(`TTS 语音合成失败: ${message}`)
  }
}
