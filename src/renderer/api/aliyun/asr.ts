/**
 * ASR 字幕识别封装
 *
 * 正确的阿里云 IMS ASR 流程：
 * 1. 上传视频到 OSS（VOD 方式优先，ali-oss 直传备选）
 * 2. 调用 SubmitASRJob 提交 ASR 任务（InputFile 为 OSS 地址）
 * 3. 使用 GetSmartHandleJob 轮询任务状态（传入 JobId）
 * 4. 任务完成后从 JobResult.AiResult 中解析字幕
 *
 * 结果格式：[{"content":"文字","from":0.0,"to":0.846}, ...]
 */

import { uploadToOSS, uploadVideoViaVOD } from './oss-upload'
import { getIMSClient } from './client'
import { registerMedia, waitForMediaReady } from './ims'
import type { SubtitleSegment } from '@renderer/types/template'
import { logger } from '@renderer/utils/logger'

// ─── 常量 ────────────────────────────────────────────────────────────

/** ASR 轮询间隔（毫秒） */
const ASR_POLL_INTERVAL = 3000
/** ASR 最大等待时间（毫秒）：3 分钟（15秒视频通常30秒内完成） */
const ASR_MAX_WAIT = 3 * 60 * 1000

// ─── 工具函数 ────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// ─── IMS API 调用 ────────────────────────────────────────────────────

/**
 * 提交 ASR 任务（使用 SubmitASRJob API）
 *
 * InputFile 支持两种格式：
 * - OSS 地址：oss://bucket.oss-cn-shanghai.aliyuncs.com/path/file.mp4
 * - 内容库素材 ID（mediaId）
 *
 * 注意：VOD 管理的 bucket（outin-*）不能被 IMS 直接访问，
 * 需要先注册为 IMS 媒资，然后用 mediaId 提交。
 *
 * @param inputFile OSS 地址或 mediaId
 * @returns JobId
 */
async function submitASRJobV2(inputFile: string): Promise<string> {
  const client = getIMSClient()

  console.log('[ASR] SubmitASRJob 参数:', { InputFile: inputFile })

  const result = await client.call({
    action: 'SubmitASRJob',
    method: 'POST',
    params: {
      InputFile: inputFile,
      Title: `ASR_${Date.now()}`
    }
  })

  console.log('[ASR] SubmitASRJob 响应:', JSON.stringify(result).substring(0, 500))

  const jobId = (result as Record<string, unknown>).JobId as string
  if (!jobId) {
    throw new Error('SubmitASRJob 未返回 JobId: ' + JSON.stringify(result).substring(0, 200))
  }

  return jobId
}

/**
 * 查询智能任务结果（使用 GetSmartHandleJob API）
 *
 * @param jobId SubmitASRJob 返回的 JobId
 * @returns { state, subtitles }
 */
async function getSmartHandleJob(jobId: string): Promise<{
  state: string
  subtitles: SubtitleSegment[]
}> {
  const client = getIMSClient()

  const result = await client.call({
    action: 'GetSmartHandleJob',
    params: {
      JobId: jobId
    }
  })

  const response = result as Record<string, unknown>
  const state = (response.State || response.state || '') as string

  console.log('[ASR] GetSmartHandleJob 响应:', {
    state,
    hasJobResult: !!response.JobResult,
    hasOutput: !!response.Output,
    keys: Object.keys(response)
  })

  if (state === 'Finished' || state === 'finished') {
    // 解析结果 - 尝试多个路径
    const aiResult = getAiResultString(response)
    if (aiResult) {
      const subtitles = parseASRResult(aiResult)
      return { state: 'Finished', subtitles }
    }
    // 任务完成但无结果
    console.warn('[ASR] 任务完成但未找到 AiResult')
    return { state: 'Finished', subtitles: [] }
  }

  if (state === 'Failed' || state === 'failed') {
    return { state: 'Failed', subtitles: [] }
  }

  // Created / Executing 等中间状态
  return { state: state || 'Running', subtitles: [] }
}

/**
 * 从 GetSmartHandleJob 响应中提取 AI 结果字符串
 */
function getAiResultString(response: Record<string, unknown>): string | null {
  // 路径1: JobResult.AiResult
  if (response.JobResult) {
    const jobResult = (typeof response.JobResult === 'string'
      ? JSON.parse(response.JobResult)
      : response.JobResult) as Record<string, unknown>
    if (jobResult.AiResult) {
      console.log('[ASR] 从 JobResult.AiResult 获取结果')
      return String(jobResult.AiResult)
    }
  }

  // 路径2: Output（直接就是结果数组字符串）
  if (response.Output && typeof response.Output === 'string') {
    console.log('[ASR] 从 Output 获取结果')
    return response.Output
  }

  // 路径3: response 本身的 AiResult
  if (response.AiResult) {
    console.log('[ASR] 从 response.AiResult 获取结果')
    return String(response.AiResult)
  }

  return null
}

/**
 * 解析 ASR 结果
 *
 * 格式: [{"content":"文字","from":0.0,"to":0.846}, ...]
 */
function parseASRResult(aiResultStr: string): SubtitleSegment[] {
  try {
    const items = JSON.parse(aiResultStr) as Array<{
      content?: string
      text?: string
      from?: number
      to?: number
      BeginTime?: number
      EndTime?: number
    }>

    if (!Array.isArray(items)) {
      console.warn('[ASR] parseASRResult: 结果非数组', typeof items)
      return []
    }

    console.log('[ASR] parseASRResult: 解析到', items.length, '条记录')
    if (items.length > 0) {
      console.log('[ASR] 第一条示例:', JSON.stringify(items[0]))
    }

    return items
      .filter(item => (item.content || item.text))
      .map(item => ({
        text: (item.content || item.text || '').trim(),
        startTime: Math.round((item.from ?? item.BeginTime ?? 0) * 1000), // 秒→毫秒
        endTime: Math.round((item.to ?? item.EndTime ?? 0) * 1000)
      }))
  } catch (error) {
    console.error('[ASR] parseASRResult 解析失败:', error, 'raw:', aiResultStr.substring(0, 200))
    return []
  }
}

// ─── 主函数 ─────────────────────────────────────────────────────────

/** ASR 识别结果 */
export interface ASRRecognitionResult {
  subtitles: SubtitleSegment[]
  /** 已注册的视频媒资 ID，可复用于后续合成 */
  mediaId?: string
}

/**
 * 从视频文件识别字幕（完整流程）
 *
 * 正确流程:
 * 1. 上传视频到 OSS
 * 2. 调用 SubmitASRJob（InputFile 为 OSS 地址）
 * 3. 轮询 GetSmartHandleJob 获取结果
 * 4. 解析 AiResult 中的字幕
 *
 * @param videoFile 视频文件
 * @param onProgress 进度回调
 * @returns 识别结果（字幕列表 + mediaId）
 */
export async function recognizeSubtitlesFromVideo(
  videoFile: File,
  onProgress?: (status: string) => void
): Promise<ASRRecognitionResult> {
  console.log('[ASR] ========== 开始字幕识别流程 ==========')
  console.log('[ASR] 文件信息:', {
    name: videoFile.name,
    size: `${(videoFile.size / 1024 / 1024).toFixed(2)} MB`,
    type: videoFile.type
  })
  // 存储 mediaId 以便返回给调用方复用
  let registeredMediaId: string | undefined
  logger.info('ASR', '开始字幕识别流程', { fileName: videoFile.name, size: videoFile.size })

  // ── Step 1: 上传视频 ──────────────────────────────────────────
  let videoOssUrl: string

  onProgress?.('正在上传视频...')

  // 尝试方式1: VOD 上传
  try {
    console.log('[ASR] Step 1: 尝试 VOD 上传...')
    const vodResult = await uploadVideoViaVOD(videoFile, (percent) => {
      onProgress?.(`正在上传视频... ${percent}%`)
    })
    videoOssUrl = vodResult.ossUrl
    console.log('[ASR] Step 1 完成: VOD 上传成功', { ossUrl: videoOssUrl })
    logger.info('ASR', 'VOD 视频上传完成', { url: videoOssUrl })
  } catch (vodError) {
    console.warn('[ASR] Step 1: VOD 上传失败，回退到 ali-oss 直传:', vodError instanceof Error ? vodError.message : vodError)

    try {
      const uploadResult = await uploadToOSS({
        file: videoFile,
        folder: 'asr-source/',
        onProgress: (percent) => {
          onProgress?.(`正在上传视频(OSS)... ${percent}%`)
        }
      })
      videoOssUrl = uploadResult.url
      console.log('[ASR] Step 1 完成: OSS 直传成功', { url: videoOssUrl })
      logger.info('ASR', 'OSS 直传上传完成', { url: videoOssUrl })
    } catch (ossError) {
      const msg = `视频上传失败: ${ossError instanceof Error ? ossError.message : '未知'}`
      console.error('[ASR] Step 1 失败:', msg)
      logger.error('ASR', msg)
      throw new Error(msg)
    }
  }

  // ── Step 2: 注册为 IMS 媒资 + 提交 ASR ─────────────────────────
  // VOD bucket (outin-*) 不能被 IMS 直接访问，必须先注册为媒资再用 mediaId 提交
  onProgress?.('正在注册媒资...')
  let asrInputFile: string
  try {
    console.log('[ASR] Step 2a: 注册 IMS 媒资...', { ossUrl: videoOssUrl })
    const mediaId = await registerMedia(videoOssUrl, videoFile.name, 'video')
    console.log('[ASR] Step 2a 完成: 媒资注册成功', { mediaId })
    registeredMediaId = mediaId

    // 等待媒资就绪
    onProgress?.('等待媒资就绪...')
    await waitForMediaReady(mediaId, onProgress)

    // 使用 mediaId 作为 InputFile
    asrInputFile = mediaId
    console.log('[ASR] 使用 mediaId 作为 ASR InputFile:', asrInputFile)
  } catch (regError) {
    // 如果注册失败，尝试直接用 oss:// 格式（仅对非 VOD bucket 有效）
    console.warn('[ASR] 媒资注册失败，尝试直接用 OSS URL:', regError instanceof Error ? regError.message : regError)
    asrInputFile = videoOssUrl.replace('https://', 'oss://')
    console.log('[ASR] 回退使用 oss:// URL:', asrInputFile)
  }

  onProgress?.('正在提交识别任务...')
  let jobId: string
  try {
    console.log('[ASR] Step 2b: 调用 SubmitASRJob...', { inputFile: asrInputFile })
    jobId = await submitASRJobV2(asrInputFile)
    console.log('[ASR] Step 2b 完成: ASR 任务已提交', { jobId })
    logger.info('ASR', 'ASR 任务已提交', { jobId })
  } catch (error) {
    const msg = `ASR 任务提交失败: ${error instanceof Error ? error.message : '未知错误'}`
    console.error('[ASR] Step 2b 失败:', msg, error)
    logger.error('ASR', msg)
    throw new Error(msg)
  }

  // ── Step 3: 轮询获取结果（GetSmartHandleJob） ─────────────────
  onProgress?.('正在识别字幕...')
  console.log('[ASR] Step 3: 开始轮询 GetSmartHandleJob...', {
    jobId,
    maxWait: `${ASR_MAX_WAIT / 1000}s`,
    interval: `${ASR_POLL_INTERVAL / 1000}s`
  })

  const startTime = Date.now()
  let pollCount = 0

  while (Date.now() - startTime < ASR_MAX_WAIT) {
    pollCount++
    try {
      const result = await getSmartHandleJob(jobId)
      console.log(`[ASR] 轮询 #${pollCount}:`, { state: result.state, subtitleCount: result.subtitles.length })

      if (result.state === 'Finished') {
        const subtitles = result.subtitles
        console.log('[ASR] ========== 字幕识别完成 ==========', { count: subtitles.length })
        logger.info('ASR', '字幕识别完成', { count: subtitles.length })
        onProgress?.(`识别完成，共 ${subtitles.length} 条字幕`)
        return { subtitles, mediaId: registeredMediaId }
      }

      if (result.state === 'Failed') {
        console.error('[ASR] ASR 任务执行失败')
        logger.error('ASR', 'ASR 任务执行失败')
        throw new Error('ASR 识别任务执行失败')
      }

      // 更新进度
      const elapsed = Date.now() - startTime
      const estimatedPercent = Math.min(95, Math.round((elapsed / ASR_MAX_WAIT) * 95))
      onProgress?.(`正在识别字幕... ${estimatedPercent}%`)
    } catch (error) {
      if (error instanceof Error && error.message.includes('ASR 识别任务执行失败')) {
        throw error
      }
      console.warn(`[ASR] 轮询 #${pollCount} 异常:`, error instanceof Error ? error.message : error)
    }

    await sleep(ASR_POLL_INTERVAL)
  }

  // 超时
  console.error('[ASR] ========== ASR 识别超时 ==========', {
    pollCount,
    elapsed: `${Math.round((Date.now() - startTime) / 1000)}s`
  })
  logger.error('ASR', 'ASR 识别超时')
  throw new Error('ASR 识别超时，请稍后重试')
}
