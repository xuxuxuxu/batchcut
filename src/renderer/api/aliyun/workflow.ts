/**
 * 视频处理工作流编排
 *
 * 串联 OSS 上传、IMS 媒资注册、ASR 字幕识别、
 * 通义万相插图生成、IMS Timeline 合成等完整流程。
 */

import { uploadToOSS } from './oss-upload'
import { registerMedia, submitASRJob, getASRJobResult, submitProducingJob, getProducingJobStatus, getMediaInfo, waitForMediaReady } from './ims'
import { generateImage } from './wanxiang'
import type { EditingTemplate } from '@renderer/types/template'
import type { SubtitleSegment } from './ims'
import { useAssetStore } from '@renderer/stores/asset-store'
import { logger } from '@renderer/utils/logger'

// ─── 类型定义 ────────────────────────────────────────────────────────

export interface WorkflowOptions {
  /** 源视频文件 */
  videoFile: File
  /** 使用的模板 */
  template: EditingTemplate
  /** BGM 文件（可选） */
  bgmFile?: File
  /** 任务名称 */
  taskName?: string
  /** 进度回调 */
  onProgress?: (stage: WorkflowStage, progress: number, message: string) => void
}

export type WorkflowStage =
  | 'uploading'           // 上传视频
  | 'registering'         // 注册媒资
  | 'asr'                 // ASR 识别
  | 'analyzing'           // 分析插图时机
  | 'generating_images'   // 生成插图
  | 'composing'           // 合成中
  | 'completed'           // 完成
  | 'failed'              // 失败

export interface WorkflowResult {
  success: boolean
  jobId?: string
  outputUrl?: string
  outputMediaId?: string
  error?: string
  subtitles?: SubtitleSegment[]
}

export interface IllustrationSlot {
  insertTime: number
  duration: number
  position: string
  size: number
  keywords: string[]
  mediaId?: string
}

// ─── 常量 ────────────────────────────────────────────────────────────

/** ASR 轮询间隔（毫秒） */
const ASR_POLL_INTERVAL = 3000
/** ASR 最大等待时间（毫秒） */
const ASR_MAX_WAIT = 5 * 60 * 1000

/** 合成任务轮询间隔（毫秒） */
const PRODUCING_POLL_INTERVAL = 5000
/** 合成任务最大等待时间（毫秒） */
const PRODUCING_MAX_WAIT = 30 * 60 * 1000

/** 插图位置映射 */
const POSITION_MAP: Record<string, { x: number; y: number }> = {
  'right':         { x: 0.6,  y: 0.1 },
  'left':          { x: 0.05, y: 0.1 },
  'top-right':     { x: 0.6,  y: 0.05 },
  'bottom-right':  { x: 0.6,  y: 0.55 },
  'top-left':      { x: 0.05, y: 0.05 },
  'bottom-left':   { x: 0.05, y: 0.55 }
}

// ─── 工具函数 ────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 音量百分比 (0-100) 转 IMS 增益值 (0-1) */
function volumeToGain(volumePercent: number): number {
  return Math.max(0, Math.min(1, volumePercent / 100))
}

// ─── 主工作流 ────────────────────────────────────────────────────────

/**
 * 执行完整的视频处理工作流
 *
 * 流程:
 * 1. 上传视频到 OSS
 * 2. 注册为 IMS 媒资
 * 3. 如果 template.subtitleConfig.enabled → 提交 ASR → 轮询获取结果
 * 4. 如果 template.illustrationConfig.enabled → 分析字幕决定插图时机 → 生成/获取插图
 * 5. 如果 template.bgmConfig.enabled && bgmFile → 上传 BGM → 注册媒资
 * 6. 组装 IMS Timeline JSON
 * 7. 提交合成任务
 * 8. 轮询合成状态直到完成
 * 9. 返回结果
 */
export async function executeWorkflow(options: WorkflowOptions): Promise<WorkflowResult> {
  const { videoFile, template, bgmFile, taskName, onProgress } = options

  const report = (stage: WorkflowStage, progress: number, message: string) => {
    onProgress?.(stage, progress, message)
  }

  const fail = (stage: WorkflowStage, error: string): WorkflowResult => {
    report('failed', 0, error)
    return { success: false, error }
  }

  // ── Step 1: 上传视频到 OSS ───────────────────────────────────
  let videoOssUrl: string
  try {
    report('uploading', 10, '正在上传视频到 OSS...')
    const uploadResult = await uploadToOSS({
      file: videoFile,
      folder: 'source-videos/',
      onProgress: (percent) => {
        // 上传进度映射到 10-30
        const mapped = 10 + percent * 0.2
        report('uploading', Math.round(mapped), `正在上传视频... ${percent}%`)
      }
    })
    videoOssUrl = uploadResult.url
    report('uploading', 30, '视频上传完成')
  } catch (error) {
    return fail('uploading', `视频上传失败: ${error instanceof Error ? error.message : '未知错误'}`)
  }

  // ── Step 2: 注册为 IMS 媒资 ──────────────────────────────────
  let videoMediaId: string
  try {
    report('registering', 35, '正在注册视频媒资...')
    videoMediaId = await registerMedia(videoOssUrl, taskName || videoFile.name, 'video')
    report('registering', 40, `视频媒资注册成功: ${videoMediaId}`)
  } catch (error) {
    return fail('registering', `媒资注册失败: ${error instanceof Error ? error.message : '未知错误'}`)
  }

  // ── Step 3: ASR 字幕识别 ─────────────────────────────────────
  let subtitles: SubtitleSegment[] | undefined
  if (template.subtitleConfig.enabled) {
    try {
      report('asr', 42, '正在提交 ASR 识别任务...')
      const asrJobId = await submitASRJob(videoMediaId)

      report('asr', 45, '正在等待 ASR 识别结果...')
      const asrResult = await pollASRResult(asrJobId, (percent) => {
        // ASR 进度映射到 45-60
        const mapped = 45 + percent * 0.15
        report('asr', Math.round(mapped), `ASR 识别中... ${Math.round(percent)}%`)
      })

      if (asrResult.status === 'Success' && asrResult.subtitles) {
        subtitles = asrResult.subtitles
        report('asr', 60, `ASR 识别完成，共 ${subtitles.length} 条字幕`)
      } else if (asrResult.status === 'Failed') {
        console.warn('ASR 识别失败，将跳过字幕')
        report('asr', 60, 'ASR 识别失败，跳过字幕')
      }
    } catch (error) {
      console.warn('ASR 流程异常，将跳过字幕:', error)
      report('asr', 60, `ASR 异常: ${error instanceof Error ? error.message : '未知错误'}，跳过字幕`)
    }
  } else {
    report('asr', 60, '字幕功能未启用，跳过 ASR')
  }

  // ── Step 4: 插图生成 ─────────────────────────────────────────
  let illustrations: IllustrationSlot[] | undefined
  if (template.illustrationConfig.enabled) {
    try {
      const { source } = template.illustrationConfig
      report('analyzing', 62, `正在分析插图时机（模式: ${source}）...`)
      logger.info('Workflow', `插图模式: ${source}`)

      const slots = analyzeIllustrationSlots(
        subtitles || [],
        template.illustrationConfig.triggerInterval
      )

      if (slots.length === 0) {
        report('analyzing', 65, '未找到合适的插图时机，跳过插图')
        logger.info('Workflow', '未找到合适的插图时机，跳过插图')
      } else if (source === 'library') {
        // 素材库模式：从 asset-store 中按关键词匹配图片
        report('generating_images', 65, `正在从素材库匹配 ${slots.length} 张插图...`)
        logger.info('Workflow', `素材库模式：待匹配 ${slots.length} 个插图位置`)

        const assetStore = useAssetStore.getState()
        let matchedCount = 0

        for (const slot of slots) {
          const matched = assetStore.matchAssetsByKeywords(slot.keywords, 'image')
          if (matched.length > 0) {
            const asset = matched[Math.floor(Math.random() * matched.length)]
            if (asset.mediaId) {
              slot.mediaId = asset.mediaId
              matchedCount++
              logger.info('Workflow', `时间点 ${slot.insertTime}ms 匹配到素材: ${asset.name}`, { mediaId: asset.mediaId })
            } else {
              logger.warn('Workflow', `素材 ${asset.name} 未注册IMS媒资，跳过`, { assetId: asset.id })
            }
          } else {
            logger.info('Workflow', `时间点 ${slot.insertTime}ms 无匹配素材，跳过`, { keywords: slot.keywords })
          }
        }

        illustrations = slots.filter((s) => s.mediaId)
        logger.info('Workflow', `素材库模式完成：匹配成功 ${matchedCount} 张，总共 ${slots.length} 个位置`)
        report('generating_images', 75, `插图匹配完成，成功 ${matchedCount}/${slots.length} 张`)

      } else if (source === 'ai') {
        // AI生成模式：保持现有的通义万相生成流程
        report('generating_images', 65, `正在AI生成 ${slots.length} 张插图...`)
        logger.info('Workflow', `AI生成模式：待生成 ${slots.length} 张插图`)

        const batchSize = 3
        for (let i = 0; i < slots.length; i += batchSize) {
          const batch = slots.slice(i, i + batchSize)
          const promises = batch.map(async (slot) => {
            const prompt = slot.keywords.length > 0
              ? `视频插图，主题: ${slot.keywords.join('、')}，${template.illustrationConfig.aiStyle || '扁平插画风格'}`
              : `视频插图，${template.illustrationConfig.aiStyle || '扁平插画风格'}`

            try {
              const img = await generateImage({
                prompt,
                style: template.illustrationConfig.aiStyle,
                size: '1024*1024'
              })
              slot.mediaId = img.mediaId
            } catch (error) {
              logger.warn('Workflow', `插图AI生成失败 (时间 ${slot.insertTime}ms)`, { error: error instanceof Error ? error.message : error })
            }
          })

          await Promise.all(promises)

          const completed = Math.min(i + batchSize, slots.length)
          const imgProgress = 65 + (completed / slots.length) * 10
          report('generating_images', Math.round(imgProgress), `已生成 ${completed}/${slots.length} 张插图`)
        }

        illustrations = slots.filter((s) => s.mediaId)
        logger.info('Workflow', `AI生成模式完成：成功 ${illustrations.length}/${slots.length} 张`)
        report('generating_images', 75, `插图生成完成，成功 ${illustrations.length} 张`)

      } else if (source === 'auto') {
        // 自动模式：先尝试匹配素材库，匹配不到再AI生成
        report('generating_images', 65, `自动模式：正在处理 ${slots.length} 张插图...`)
        logger.info('Workflow', `自动模式：待处理 ${slots.length} 个插图位置`)

        const assetStore = useAssetStore.getState()
        const slotsNeedAI: IllustrationSlot[] = []
        let libraryMatchCount = 0

        for (const slot of slots) {
          const matched = assetStore.matchAssetsByKeywords(slot.keywords, 'image')
          if (matched.length > 0) {
            const asset = matched[Math.floor(Math.random() * matched.length)]
            if (asset.mediaId) {
              slot.mediaId = asset.mediaId
              libraryMatchCount++
              logger.info('Workflow', `时间点 ${slot.insertTime}ms 匹配到素材库图片`, { asset: asset.name })
            } else {
              slotsNeedAI.push(slot)
            }
          } else {
            slotsNeedAI.push(slot)
          }
        }

        logger.info('Workflow', `自动模式：素材库匹配 ${libraryMatchCount} 张，${slotsNeedAI.length} 个位置需要AI生成`)

        // 对未匹配的slot走AI生成
        if (slotsNeedAI.length > 0) {
          report('generating_images', 68, `${slotsNeedAI.length} 个插图位置需要AI生成...`)
          logger.info('Workflow', `开始AI生成 ${slotsNeedAI.length} 张插图`)

          const batchSize = 3
          for (let i = 0; i < slotsNeedAI.length; i += batchSize) {
            const batch = slotsNeedAI.slice(i, i + batchSize)
            const promises = batch.map(async (slot) => {
              const prompt = slot.keywords.length > 0
                ? `视频插图，主题: ${slot.keywords.join('、')}，${template.illustrationConfig.aiStyle || '扁平插画风格'}`
                : `视频插图，${template.illustrationConfig.aiStyle || '扁平插画风格'}`

              try {
                const img = await generateImage({
                  prompt,
                  style: template.illustrationConfig.aiStyle,
                  size: '1024*1024'
                })
                slot.mediaId = img.mediaId
              } catch (error) {
                logger.warn('Workflow', `插图AI生成失败 (时间 ${slot.insertTime}ms)`, { error: error instanceof Error ? error.message : error })
              }
            })

            await Promise.all(promises)

            const completed = Math.min(i + batchSize, slotsNeedAI.length)
            const imgProgress = 68 + (completed / slotsNeedAI.length) * 7
            report('generating_images', Math.round(imgProgress), `AI生成中 ${completed}/${slotsNeedAI.length}`)
          }
        }

        illustrations = slots.filter((s) => s.mediaId)
        const aiGenerated = illustrations.length - libraryMatchCount
        logger.info('Workflow', `自动模式完成：素材库 ${libraryMatchCount} 张 + AI生成 ${aiGenerated} 张 = 共 ${illustrations.length} 张`)
        report('generating_images', 75, `插图完成：素材库 ${libraryMatchCount} + AI ${aiGenerated} = ${illustrations.length} 张`)
      }
    } catch (error) {
      logger.error('Workflow', '插图流程异常', { error: error instanceof Error ? error.message : error })
      report('generating_images', 75, `插图生成异常: ${error instanceof Error ? error.message : '未知错误'}`)
    }
  } else {
    report('generating_images', 75, '插图功能未启用，跳过')
  }

  // ── Step 5: BGM 上传与注册 ──────────────────────────────────
  let bgmMediaId: string | undefined
  if (template.bgmConfig.enabled && bgmFile) {
    try {
      report('composing', 77, '正在上传 BGM...')
      const bgmUploadResult = await uploadToOSS({
        file: bgmFile,
        folder: 'bgm/'
      })
      bgmMediaId = await registerMedia(bgmUploadResult.url, bgmFile.name, 'audio')
      logger.info('Workflow', 'BGM 上传并注册成功', { mediaId: bgmMediaId })
      report('composing', 80, 'BGM 上传并注册成功')
    } catch (error) {
      logger.warn('Workflow', 'BGM 上传失败', { error: error instanceof Error ? error.message : error })
      report('composing', 80, `BGM 上传失败: ${error instanceof Error ? error.message : '未知错误'}`)
    }
  } else if (template.bgmConfig.enabled && template.bgmConfig.bgmAssetId) {
    // 从素材库获取 BGM 的 mediaId
    const assetStore = useAssetStore.getState()
    const bgmAsset = assetStore.getAssetById(template.bgmConfig.bgmAssetId)
    if (bgmAsset?.mediaId) {
      bgmMediaId = bgmAsset.mediaId
      logger.info('Workflow', `使用素材库BGM: ${bgmAsset.name}`, { mediaId: bgmMediaId })
    } else {
      logger.warn('Workflow', '素材库BGM未找到或未注册IMS', { bgmAssetId: template.bgmConfig.bgmAssetId })
    }
  } else if (template.bgmConfig.enabled && template.bgmConfig.mediaId) {
    // 使用模板中预设的 BGM 媒资
    bgmMediaId = template.bgmConfig.mediaId
    logger.info('Workflow', '使用模板预设BGM mediaId', { mediaId: bgmMediaId })
  }

  // ── Step 6: 获取视频时长 ─────────────────────────────────────
  let videoDuration = 0
  try {
    const mediaInfo = await getMediaInfo(videoMediaId)
    if (mediaInfo.duration && mediaInfo.duration > 0) {
      videoDuration = mediaInfo.duration * 1000 // 秒 → 毫秒
      logger.info('Workflow', '从 IMS 获取视频时长成功', {
        durationSec: mediaInfo.duration,
        durationMs: videoDuration
      })
    } else {
      logger.warn('Workflow', 'IMS 未返回有效时长', { duration: mediaInfo.duration })
    }
  } catch (error) {
    logger.warn('Workflow', 'IMS 获取视频时长失败', { error: error instanceof Error ? error.message : error })
  }

  // Fallback: 从本地文件获取时长
  if (videoDuration === 0) {
    try {
      const fileDuration = await getVideoDurationFromFile(videoFile)
      if (fileDuration > 0) {
        videoDuration = fileDuration * 1000 // 秒 → 毫秒
        logger.info('Workflow', '从本地文件获取视频时长成功', {
          durationSec: fileDuration,
          durationMs: videoDuration
        })
      }
    } catch (error) {
      logger.warn('Workflow', '本地文件时长获取失败', { error: error instanceof Error ? error.message : error })
    }
  }

  // 安全网：仍然为 0 则使用默认值
  if (videoDuration === 0) {
    videoDuration = 60 * 1000 // 默认 60 秒
    logger.warn('Workflow', '所有方式都无法获取视频时长，使用默认 60 秒')
  }

  logger.info('Workflow', '最终视频时长（毫秒）', { videoDuration })

  // ── Step 7: 组装 Timeline 并提交合成 ─────────────────────────
  try {
    report('composing', 82, '正在组装 Timeline...')

    const timeline = buildTimeline({
      videoMediaId,
      videoDuration,
      subtitles,
      illustrations,
      bgmMediaId,
      template
    })

    report('composing', 85, '正在提交合成任务...')

    // 构建输出配置
    const outputConfig = buildOutputConfig(template)

    // 使用 media-library 模式提交合成，IMS 自动分配存储，无需构建 outputMediaUrl
    logger.info('Workflow', '提交合成任务', { outputConfig })

    const jobId = await submitProducingJob({
      timeline,
      outputConfig,
      inputUrl: videoOssUrl
    })

    report('composing', 87, `合成任务已提交: ${jobId}`)

    // ── Step 8: 轮询合成状态 ─────────────────────────────────────
    report('composing', 88, '正在等待合成完成...')

    const producingResult = await pollProducingResult(jobId, (percent) => {
      // 合成进度映射到 88-98
      const mapped = 88 + percent * 0.1
      report('composing', Math.round(mapped), `合成中... ${Math.round(percent)}%`)
    })

    if (producingResult.status === 'Success') {
      report('completed', 100, '合成完成！')
      return {
        success: true,
        jobId,
        outputUrl: producingResult.mediaUrl,
        outputMediaId: producingResult.mediaId,
        subtitles
      }
    } else {
      const errMsg = producingResult.error || producingResult.status
      return fail('composing', `合成任务失败: ${errMsg}`)
    }
  } catch (error) {
    return fail('composing', `合成流程失败: ${error instanceof Error ? error.message : '未知错误'}`)
  }
}

// ─── ASR 轮询 ────────────────────────────────────────────────────────

interface ASRPollResult {
  status: string
  subtitles?: SubtitleSegment[]
}

async function pollASRResult(
  jobId: string,
  onProgress?: (percent: number) => void
): Promise<ASRPollResult> {
  const startTime = Date.now()

  while (Date.now() - startTime < ASR_MAX_WAIT) {
    try {
      const result = await getASRJobResult(jobId)

      if (result.status === 'Success') {
        onProgress?.(100)
        return { status: 'Success', subtitles: result.subtitles }
      }

      if (result.status === 'Failed') {
        return { status: 'Failed' }
      }

      // 还在运行中
      const elapsed = Date.now() - startTime
      const estimatedProgress = Math.min(90, (elapsed / ASR_MAX_WAIT) * 90)
      onProgress?.(estimatedProgress)
    } catch (error) {
      console.warn('查询 ASR 结果异常:', error)
    }

    await sleep(ASR_POLL_INTERVAL)
  }

  return { status: 'Failed' }
}

// ─── 合成任务轮询 ────────────────────────────────────────────────────

interface ProducingPollResult {
  status: string
  mediaId?: string
  mediaUrl?: string
  error?: string
}

async function pollProducingResult(
  jobId: string,
  onProgress?: (percent: number) => void
): Promise<ProducingPollResult> {
  const startTime = Date.now()

  while (Date.now() - startTime < PRODUCING_MAX_WAIT) {
    try {
      const result = await getProducingJobStatus(jobId)

      if (result.status === 'Success') {
        onProgress?.(100)
        return {
          status: 'Success',
          mediaId: result.mediaId,
          mediaUrl: result.mediaUrl
        }
      }

      if (result.status === 'Failed') {
        console.error('[PreviewCompose] 合成失败详情:', { code: result.code, message: result.message })
        return { status: 'Failed', error: result.message || result.code || 'Unknown error' }
      }

      // 还在处理中
      if (result.progress != null) {
        onProgress?.(result.progress)
      } else {
        const elapsed = Date.now() - startTime
        const estimatedProgress = Math.min(90, (elapsed / PRODUCING_MAX_WAIT) * 90)
        onProgress?.(estimatedProgress)
      }
    } catch (error) {
      console.warn('查询合成任务状态异常:', error)
    }

    await sleep(PRODUCING_POLL_INTERVAL)
  }

  return { status: 'Failed' }
}

// ─── Timeline 组装 ───────────────────────────────────────────────────

export interface TimelineParams {
  videoMediaId: string
  videoDuration: number
  subtitles?: SubtitleSegment[]
  illustrations?: IllustrationSlot[]
  bgmMediaId?: string
  template: EditingTemplate
}

/**
 * 构建 IMS Timeline JSON 结构
 *
 * 包含:
 * - VideoTracks: 主视频轨 + 插图画中画轨
 * - AudioTracks: 人声轨 + BGM 轨
 * - SubtitleTracks: 字幕轨
 */
export function buildTimeline(params: TimelineParams): object {
  const { videoMediaId, videoDuration, subtitles, illustrations, bgmMediaId, template } = params

  // 安全校验：确保 videoDuration > 0
  if (!videoDuration || videoDuration <= 0) {
    logger.error('Workflow', 'buildTimeline 收到无效的 videoDuration', { videoDuration })
    throw new Error(`buildTimeline: videoDuration 无效 (${videoDuration})，无法构建 Timeline`)
  }

  logger.info('Workflow', 'buildTimeline 参数', {
    videoMediaId,
    videoDuration,
    subtitleCount: subtitles?.length ?? 0,
    illustrationCount: illustrations?.length ?? 0,
    hasBgm: !!bgmMediaId
  })

  // ── 视频轨 ────────────────────────────────────────────────────
  const videoTracks: Record<string, unknown>[] = []

  // 主视频轨
  const mainVideoTrackItems: Record<string, unknown>[] = [
    {
      Type: 'Video',
      MediaId: videoMediaId,
      TimelineIn: 0,
      TimelineOut: videoDuration,
      In: 0,
      Out: videoDuration
    }
  ]

  // 标题叠加（如果启用）
  if (template.titleConfig.enabled && template.titleConfig.text) {
    mainVideoTrackItems.push({
      Type: 'Title',
      Content: template.titleConfig.text,
      Font: template.titleConfig.fontFamily,
      FontSize: template.titleConfig.fontSize,
      FontColor: template.titleConfig.color,
      TimelineIn: 0,
      TimelineOut: Math.min(template.titleConfig.duration * 1000, videoDuration),
      Y: template.titleConfig.yPosition / 100
    })
  }

  videoTracks.push({
    Type: 'Video',
    VideoTrackClips: mainVideoTrackItems
  })

  // 插图画中画轨
  if (illustrations && illustrations.length > 0) {
    const pipTrackItems = illustrations
      .filter((ill) => ill.mediaId)
      .map((ill) => {
        const pos = POSITION_MAP[ill.position] || POSITION_MAP['right']
        const sizeRatio = ill.size / 100

        return {
          Type: 'Video',
          MediaId: ill.mediaId,
          TimelineIn: ill.insertTime,
          TimelineOut: ill.insertTime + ill.duration * 1000,
          In: 0,
          Out: ill.duration * 1000,
          X: pos.x,
          Y: pos.y,
          Width: sizeRatio,
          Height: sizeRatio
        }
      })

    if (pipTrackItems.length > 0) {
      videoTracks.push({
        Type: 'Video',
        VideoTrackClips: pipTrackItems
      })
    }
  }

  // ── 音频轨 ────────────────────────────────────────────────────
  const audioTracks: Record<string, unknown>[] = []

  // 人声轨（来自原视频）
  const voiceGain = volumeToGain(template.voiceConfig.volume)
  audioTracks.push({
    Type: 'Audio',
    AudioTrackClips: [
      {
        Type: 'Audio',
        MediaId: videoMediaId,
        TimelineIn: 0,
        TimelineOut: videoDuration,
        In: 0,
        Out: videoDuration,
        Gain: voiceGain
      }
    ]
  })

  // BGM 轨
  if (bgmMediaId) {
    const bgmGain = volumeToGain(template.bgmConfig.volume)
    const bgmDuration = template.bgmConfig.loop ? videoDuration : videoDuration

    const bgmTrackItem: Record<string, unknown> = {
      Type: 'Audio',
      MediaId: bgmMediaId,
      TimelineIn: 0,
      TimelineOut: bgmDuration,
      In: 0,
      Out: bgmDuration,
      Gain: bgmGain
    }

    // FadeIn / FadeOut
    if (template.bgmConfig.fadeIn > 0) {
      bgmTrackItem.FadeIn = template.bgmConfig.fadeIn * 1000 // 秒 → 毫秒
    }
    if (template.bgmConfig.fadeOut > 0) {
      bgmTrackItem.FadeOut = template.bgmConfig.fadeOut * 1000
    }

    // 循环播放
    if (template.bgmConfig.loop) {
      bgmTrackItem.Loop = true
    }

    audioTracks.push({
      Type: 'Audio',
      AudioTrackClips: [bgmTrackItem]
    })
  }

  // ── 字幕轨 ────────────────────────────────────────────────────
  const subtitleTracks: Record<string, unknown>[] = []

  if (subtitles && subtitles.length > 0 && template.subtitleConfig.enabled) {
    const subtitleItems = subtitles.map((sub) => ({
      Type: 'Text',
      Content: sub.text,
      TimelineIn: sub.startTime / 1000,
      TimelineOut: sub.endTime / 1000,
      X: 0.5,
      Font: template.subtitleConfig.fontFamily,
      FontSize: template.subtitleConfig.fontSize,
      FontColor: template.subtitleConfig.color,
      BackColor: template.subtitleConfig.bgColor,
      Y: template.subtitleConfig.yPosition / 100
    }))

    subtitleTracks.push({
      Type: 'Subtitle',
      SubtitleTrackClips: subtitleItems
    })
  }

  // ── 组装 Timeline ────────────────────────────────────────────
  const timeline: Record<string, unknown> = {
    VideoTracks: videoTracks,
    AudioTracks: audioTracks
  }

  if (subtitleTracks.length > 0) {
    timeline.SubtitleTracks = subtitleTracks
  }

  return timeline
}

// ─── 输出配置 ────────────────────────────────────────────────────────

export function buildOutputConfig(template: EditingTemplate): { width?: number; height?: number; bitrate?: number } {
  const config: { width?: number; height?: number; bitrate?: number } = {}

  // 竖版视频：宽<高 (9:16 比例)
  switch (template.outputConfig.resolution) {
    case '4k':
      config.width = 2160
      config.height = 3840
      break
    case '1080p':
      config.width = 1080
      config.height = 1920
      break
    case '720p':
      config.width = 720
      config.height = 1280
      break
  }

  switch (template.outputConfig.quality) {
    case 'high':
      config.bitrate = 5000
      break
    case 'medium':
      config.bitrate = 3000
      break
    case 'low':
      config.bitrate = 1500
      break
  }

  return config
}

// ─── 插图时机分析 ────────────────────────────────────────────────────

/**
 * 分析字幕内容，决定插图插入时机
 *
 * 简单策略: 每隔 interval 秒选择一个插入点，
 * 从该时间点附近的字幕中提取关键词。
 */
export function analyzeIllustrationSlots(
  subtitles: SubtitleSegment[],
  interval: number
): IllustrationSlot[] {
  if (subtitles.length === 0) {
    return []
  }

  // 计算视频总时长
  const totalDuration = subtitles[subtitles.length - 1]?.endTime || 0
  if (totalDuration === 0) {
    return []
  }

  const intervalMs = interval * 1000
  const slots: IllustrationSlot[] = []

  // 从 interval 秒开始，每隔 interval 秒插入一个插图
  for (let time = intervalMs; time < totalDuration - intervalMs; time += intervalMs) {
    // 找到该时间点附近的字幕（前后 5 秒范围）
    const nearbySubs = subtitles.filter(
      (sub) => Math.abs((sub.startTime + sub.endTime) / 2 - time) < 5000
    )

    // 提取关键词（简单取较长的词）
    const keywords = nearbySubs
      .flatMap((sub) => sub.text.split(/[，。！？、；：""''\s,.\-!?;:]+/))
      .filter((word) => word.length >= 2 && word.length <= 8)
      .slice(0, 3)

    slots.push({
      insertTime: time,
      duration: 4, // 默认 4 秒
      position: 'right',
      size: 30,
      keywords
    })
  }

  return slots
}

// ─── 从本地文件获取视频时长 ──────────────────────────────────────────

/**
 * 通过 HTML5 Video 元素获取本地视频文件的时长（秒）
 *
 * 作为 getMediaInfo 无法返回时长时的 fallback 方案。
 */
function getVideoDurationFromFile(file: File): Promise<number> {
  return new Promise((resolve) => {
    const video = document.createElement('video')
    video.preload = 'metadata'
    const objectUrl = URL.createObjectURL(file)

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl)
      video.removeAttribute('src')
      video.load()
    }

    video.onloadedmetadata = () => {
      const duration = video.duration
      console.log('[VideoDuration] 从本地文件获取时长:', duration, '秒', { fileName: file.name })
      cleanup()
      resolve(duration > 0 && isFinite(duration) ? duration : 0)
    }

    video.onerror = () => {
      console.warn('[VideoDuration] 本地文件时长获取失败', { fileName: file.name })
      cleanup()
      resolve(0)
    }

    // 超时保护：5秒内未获取到则放弃
    setTimeout(() => {
      const duration = video.duration
      cleanup()
      if (duration > 0 && isFinite(duration)) {
        resolve(duration)
      } else {
        console.warn('[VideoDuration] 本地文件时长获取超时')
        resolve(0)
      }
    }, 5000)

    video.src = objectUrl
  })
}

// ─── 预览合成（轻量级） ────────────────────────────────────────────────

export interface PreviewComposeOptions {
  /** 源视频文件（仅当 videoMediaId 未提供时用于上传） */
  videoFile: File
  /** 当前模板配置 */
  template: EditingTemplate
  /** 已识别的字幕（可选，如有则跳过 ASR） */
  subtitles?: SubtitleSegment[]
  /** 已注册的视频媒资 ID（可选，有则跳过上传+注册） */
  videoMediaId?: string
  /** 进度回调 */
  onProgress?: (stage: string, percent: number, message: string) => void
}

export interface PreviewComposeResult {
  success: boolean
  outputUrl?: string
  outputMediaId?: string
  jobId?: string
  error?: string
}

/** 预览合成轮询间隔（毫秒） */
const PREVIEW_POLL_INTERVAL = 4000
/** 预览合成最大等待时间（毫秒） */
const PREVIEW_MAX_WAIT = 10 * 60 * 1000

/**
 * 预览合成：将当前模板配置合成为视频
 *
 * 流程:
 * 1. 上传视频到 OSS
 * 2. 注册为 IMS 媒资
 * 3. 获取视频时长
 * 4. 组装 IMS Timeline JSON（使用当前模板的字幕、标题、字幕样式配置）
 * 5. 提交合成任务
 * 6. 轮询合成状态直到完成
 * 7. 返回合成结果 URL
 */
export async function previewCompose(options: PreviewComposeOptions): Promise<PreviewComposeResult> {
  const { videoFile, template, subtitles, videoMediaId: existingMediaId, onProgress } = options

  const report = (stage: string, percent: number, message: string) => {
    console.log(`[PreviewCompose] ${stage} ${percent}% - ${message}`)
    onProgress?.(stage, percent, message)
  }

  // ── Step 1: 获取视频 mediaId（复用已有的或重新上传）──────────
  let videoMediaId: string
  let videoInputUrl: string | undefined

  if (existingMediaId) {
    // 复用 ASR 阶段已注册的 mediaId，跳过上传和注册
    videoMediaId = existingMediaId
    report('registering', 45, '复用已注册的视频媒资')
    console.log('[PreviewCompose] 复用已有 mediaId:', videoMediaId)
  } else {
    // 需要上传（使用 VOD 方式，与 ASR 流程一致）
    try {
      report('uploading', 5, '正在上传视频...')
      const { uploadVideoViaVOD } = await import('./oss-upload')
      const vodResult = await uploadVideoViaVOD(videoFile, (percent) => {
        report('uploading', 5 + Math.round(percent * 0.2), `正在上传视频... ${percent}%`)
      })
      const videoOssUrl = vodResult.ossUrl
      videoInputUrl = videoOssUrl
      report('uploading', 30, '视频上传完成')

      report('registering', 32, '正在注册视频媒资...')
      videoMediaId = await registerMedia(videoOssUrl, `preview_${Date.now()}`, 'video')
      report('registering', 38, '视频媒资注册成功')

      report('registering', 40, '等待媒资就绪...')
      await waitForMediaReady(videoMediaId, (status) => {
        report('registering', 42, status)
      })
      report('registering', 45, '媒资已就绪')
    } catch (error) {
      const msg = `视频上传/注册失败: ${error instanceof Error ? error.message : '未知错误'}`
      console.error('[PreviewCompose]', msg, error)
      report('failed', 0, msg)
      return { success: false, error: msg }
    }
  }

  // ── Step 4: 获取视频时长 ─────────────────────────────────────
  let videoDuration = 0
  try {
    report('composing', 48, '获取视频信息...')
    // 从 IMS 获取视频信息，提取时长和 fileUrl（用于 InputUrl）
    const info = await getMediaInfo(videoMediaId)
    if (info.duration && info.duration > 0) {
      videoDuration = info.duration * 1000 // 秒 → 毫秒
      logger.info('PreviewCompose', '从 IMS 获取视频时长成功', {
        durationSec: info.duration,
        durationMs: videoDuration
      })
    } else {
      logger.warn('PreviewCompose', 'IMS 未返回有效时长，尝试从本地文件获取', {
        imsDuration: info.duration
      })
    }

    // 提取 fileUrl 作为 InputUrl（media-library 模式必填）
    if (info.fileUrl && !videoInputUrl) {
      videoInputUrl = info.fileUrl
      logger.info('PreviewCompose', '从 getMediaInfo 获取视频 fileUrl 作为 InputUrl', {
        fileUrl: videoInputUrl
      })
    }
  } catch (error) {
    logger.warn('PreviewCompose', 'IMS 获取视频时长失败，尝试从本地文件获取', { error: error instanceof Error ? error.message : error })
  }

  // Fallback: 从本地视频文件获取时长
  if (videoDuration === 0) {
    try {
      report('composing', 50, '从本地文件获取视频时长...')
      const fileDuration = await getVideoDurationFromFile(videoFile)
      if (fileDuration > 0) {
        videoDuration = fileDuration * 1000 // 秒 → 毫秒
        logger.info('PreviewCompose', '从本地文件获取视频时长成功', {
          durationSec: fileDuration,
          durationMs: videoDuration
        })
      }
    } catch (error) {
      logger.warn('PreviewCompose', '本地文件时长获取也失败', { error: error instanceof Error ? error.message : error })
    }
  }

  // 最终安全网：仍然为 0 则使用默认值
  if (videoDuration === 0) {
    videoDuration = 60 * 1000 // 默认 60 秒
    logger.warn('PreviewCompose', '所有方式都无法获取视频时长，使用默认 60 秒')
  }

  logger.info('PreviewCompose', '最终视频时长（毫秒）', { videoDuration })

  // ── Step 5: 组装 Timeline ─────────────────────────────────────
  try {
    report('composing', 55, '正在组装 Timeline...')

    // 当字幕被显式传入时，强制启用字幕渲染（即使模板 subtitleConfig.enabled 为 false）
    const effectiveTemplate = (subtitles && subtitles.length > 0)
      ? { ...template, subtitleConfig: { ...template.subtitleConfig, enabled: true } }
      : template

    const timeline = buildTimeline({
      videoMediaId,
      videoDuration,
      subtitles: subtitles || [],
      template: effectiveTemplate
    })

    report('composing', 60, '正在提交合成任务...')

    const outputConfig = buildOutputConfig(template)

    // 使用 media-library 模式提交合成，IMS 自动分配存储，无需构建 outputMediaUrl
    logger.info('PreviewCompose', '提交合成任务', { outputConfig })

    const jobId = await submitProducingJob({
      timeline,
      outputConfig,
      inputUrl: videoInputUrl
    })

    report('composing', 65, '合成任务已提交，等待合成完成...')

    // ── Step 6: 轮询合成状态 ─────────────────────────────────────
    const startTime = Date.now()
    let lastProgress = 65

    while (Date.now() - startTime < PREVIEW_MAX_WAIT) {
      try {
        const result = await getProducingJobStatus(jobId)

        if (result.status === 'Success') {
          // 成功时尝试获取播放地址
          let outputUrl = result.mediaUrl

          if (result.mediaId && !outputUrl) {
            try {
              const info = await getMediaInfo(result.mediaId)
              outputUrl = info.fileUrl
            } catch {
              // 忽略，使用 mediaUrl
            }
          }

          report('completed', 100, '合成完成！')
          return {
            success: true,
            jobId,
            outputUrl,
            outputMediaId: result.mediaId
          }
        }

        if (result.status === 'Failed') {
          const failedMsg = result.message || result.code || '合成任务失败'
          console.error('[PreviewCompose] 合成失败详情:', { code: result.code, message: result.message })
          report('failed', 0, failedMsg)
          return { success: false, jobId, error: failedMsg }
        }

        // 处理中，更新进度
        if (result.progress != null) {
          const mapped = 65 + result.progress * 0.33
          if (mapped > lastProgress) {
            lastProgress = Math.round(mapped)
            report('composing', lastProgress, `合成中... ${result.progress}%`)
          }
        } else {
          const elapsed = Date.now() - startTime
          const estimatedProgress = Math.min(95, 65 + (elapsed / PREVIEW_MAX_WAIT) * 30)
          if (estimatedProgress > lastProgress) {
            lastProgress = Math.round(estimatedProgress)
            report('composing', lastProgress, '合成中...')
          }
        }
      } catch (error) {
        logger.warn('PreviewCompose', '查询合成状态异常', { error: error instanceof Error ? error.message : error })
      }

      await sleep(PREVIEW_POLL_INTERVAL)
    }

    const msg = '合成超时，请稍后重试'
    report('failed', 0, msg)
    return { success: false, jobId, error: msg }
  } catch (error) {
    const msg = `合成流程失败: ${error instanceof Error ? error.message : '未知错误'}`
    report('failed', 0, msg)
    return { success: false, error: msg }
  }
}
