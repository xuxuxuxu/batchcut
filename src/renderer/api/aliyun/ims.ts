/**
 * IMS（智能媒体服务）核心 API 封装
 *
 * 基于 IMSClient 的 call 方法，封装媒资注册、ASR 字幕识别、
 * 剪辑合成、媒资查询等常用接口。
 */

import { getIMSClient, getAliyunConfig } from './client'

// ─── 辅助类型 ────────────────────────────────────────────────────────

/** ASR 字幕片段 */
export interface SubtitleSegment {
  /** 字幕文本 */
  text: string
  /** 开始时间（毫秒） */
  startTime: number
  /** 结束时间（毫秒） */
  endTime: number
}

/** 剪辑合成任务参数 */
export interface ProducingJobParams {
  /** IMS Timeline JSON 对象 */
  timeline: object
  /** 输入视频 URL（media-library 模式下必填，即输入视频的 OSS URL）
   *  该 URL 将作为 SubmitMediaProducingJob 的 InputUrl 参数 */
  inputUrl?: string
  /** 输出媒体 URL（仅 oss-object 模式需要，media-library 模式下忽略）
   *  该 URL 将放入 OutputMediaConfig 的 MediaURL 字段 */
  outputMediaUrl?: string
  /** 输出配置 */
  outputConfig?: {
    width?: number
    height?: number
    bitrate?: number
  }
}

/** ASR 任务结果 */
export interface ASRJobResult {
  /** 任务状态: Running / Success / Failed */
  status: string
  /** 解析后的字幕列表（仅 Success 时有值） */
  subtitles?: SubtitleSegment[]
}

/** 剪辑合成任务状态 */
export interface ProducingJobStatus {
  /** 任务状态: Processing / Success / Failed */
  status: string
  /** 任务进度 0-100 */
  progress?: number
  /** 完成时的媒资 ID */
  mediaId?: string
  /** 完成时的媒资 URL */
  mediaUrl?: string
  /** 失败时的错误码 */
  code?: string
  /** 失败时的错误信息 */
  message?: string
}

/** 媒资基本信息 */
export interface MediaInfo {
  /** 媒资标题 */
  title: string
  /** 时长（秒） */
  duration?: number
  /** 文件 URL */
  fileUrl?: string
  /** 封面 URL */
  coverUrl?: string
}

// ─── 媒资注册 ────────────────────────────────────────────────────────

/** 媒资就绪轮询间隔（毫秒） */
const MEDIA_READY_POLL_INTERVAL = 5000
/** 媒资就绪最大等待时间（毫秒）：1.5 分钟 */
const MEDIA_READY_MAX_WAIT = 90000

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * 等待媒资就绪（与 test-workflow.mjs step2 一致）
 *
 * 注册媒资后需要等待 IMS 后台处理完成（状态变为 Normal），
 * 否则提交 ASR 任务可能失败或无结果。
 *
 * @param mediaId 媒资 ID
 * @param onProgress 进度回调
 */
export async function waitForMediaReady(
  mediaId: string,
  onProgress?: (status: string) => void
): Promise<void> {
  console.log('[ASR] 等待媒资就绪...', { mediaId })
  const startTime = Date.now()

  while (Date.now() - startTime < MEDIA_READY_MAX_WAIT) {
    try {
      const client = getIMSClient()
      const info = await client.call({
        action: 'GetMediaInfo',
        params: { MediaId: mediaId }
      })

      const mediaInfo = (info.MediaInfo ?? info) as Record<string, unknown>
      const basicInfo = mediaInfo.MediaBasicInfo as Record<string, unknown> | undefined
      const status = basicInfo?.Status as string | undefined

      console.log('[ASR] 媒资状态:', status || 'unknown')

      if (status === 'Normal' || status === 'normal') {
        console.log('[ASR] 媒资已就绪!')
        return
      }

      onProgress?.(`等待媒资就绪 (${status || '处理中'}...)`)
    } catch (error) {
      console.warn('[ASR] 查询媒资状态异常:', error instanceof Error ? error.message : error)
    }

    await sleepMs(MEDIA_READY_POLL_INTERVAL)
  }

  console.warn('[ASR] 媒资就绪等待超时，继续后续步骤...')
}

/**
 * 注册媒资到 IMS
 *
 * @param ossUrl  OSS 文件 URL，如 https://bucket.oss-cn-shanghai.aliyuncs.com/videos/test.mp4
 * @param title   媒资标题
 * @param mediaType 媒资类型: video / image / audio，默认 video
 * @returns MediaId
 */
export async function registerMedia(
  ossUrl: string,
  title: string,
  mediaType: 'video' | 'image' | 'audio' = 'video'
): Promise<string> {
  if (!ossUrl) {
    throw new Error('注册媒资失败: OSS URL 不能为空')
  }
  if (!title) {
    throw new Error('注册媒资失败: 标题不能为空')
  }

  const client = getIMSClient()

  const response = await client.call({
    action: 'RegisterMediaInfo',
    params: {
      InputURL: ossUrl,
      MediaType: mediaType,
      Title: title,
      BusinessType: 'general'
    }
  })

  const mediaId = response.MediaId as string | undefined
  if (!mediaId) {
    throw new Error('注册媒资失败: 服务端未返回 MediaId')
  }

  return mediaId
}

// ─── ASR 字幕识别 ────────────────────────────────────────────────────

/**
 * 提交 ASR（语音识别）任务
 *
 * 使用 SubmitMediaAiAnalysisJob API，Input 为 JSON 字符串，
 * 包含 MediaType 和 Media。
 *
 * 策略（与 test-workflow.mjs 一致）：
 * - 优先使用 OSS URL 作为 Input.Media（已验证可跑通）
 * - 若失败则回退到 mediaId:// 前缀引用已注册媒资
 *
 * @param mediaId 已注册的媒资 ID
 * @param ossUrl  视频的 OSS 完整 URL（优先使用）
 * @returns mediaId（用于后续轮询结果）
 */
export async function submitASRJob(mediaId: string, ossUrl?: string): Promise<string> {
  if (!mediaId) {
    throw new Error('提交 ASR 任务失败: MediaId 不能为空')
  }

  const client = getIMSClient()

  // AnalysisParams 与 test-workflow.mjs 完全一致
  const analysisParamsJson = JSON.stringify({
    nlpParams: {
      sourceLanguage: 'cn',
      diarizationEnabled: true,
      speakerCount: 0,
      summarizationEnabled: false,
      translationEnabled: false
    }
  })

  // 尝试1: 使用 OSS URL 作为 Input.Media（与 test-workflow.mjs 一致，已验证可跑通）
  if (ossUrl) {
    const inputJson = JSON.stringify({
      MediaType: 'video',
      Media: ossUrl
    })
    console.log('[ASR] submitASRJob 尝试1: 使用 OSS URL', { inputJson, analysisParamsJson })

    try {
      const result = await client.call({
        action: 'SubmitMediaAiAnalysisJob',
        method: 'POST',
        params: {
          Input: inputJson,
          AnalysisParams: analysisParamsJson
        }
      })
      console.log('[ASR] submitASRJob 尝试1成功:', JSON.stringify(result).substring(0, 300))
      // 返回响应中的 MediaId 或原始 mediaId
      const resultObj = result as Record<string, unknown>
      const returnId = (resultObj.MediaId || resultObj.mediaId || mediaId) as string
      console.log('[ASR] 使用的轮询 MediaId:', returnId)
      return returnId
    } catch (error) {
      console.warn('[ASR] submitASRJob 尝试1失败 (OSS URL):', error instanceof Error ? error.message : error)
    }
  }

  // 尝试2: 使用 mediaId:// 前缀引用已注册媒资（备选方案）
  const inputJson2 = JSON.stringify({
    MediaType: 'video',
    Media: `mediaId://${mediaId}`
  })
  console.log('[ASR] submitASRJob 尝试2: 使用 mediaId://', { inputJson2 })

  const result = await client.call({
    action: 'SubmitMediaAiAnalysisJob',
    method: 'POST',
    params: {
      Input: inputJson2,
      AnalysisParams: analysisParamsJson
    }
  })
  console.log('[ASR] submitASRJob 尝试2成功:', JSON.stringify(result).substring(0, 300))

  // 返回响应中的 MediaId 或原始 mediaId
  const resultObj2 = result as Record<string, unknown>
  const returnId2 = (resultObj2.MediaId || resultObj2.mediaId || mediaId) as string
  console.log('[ASR] 使用的轮询 MediaId:', returnId2)

  // SubmitMediaAiAnalysisJob 是异步任务，结果通过 GetMediaInfo 获取
  return returnId2
}

/**
 * 获取 ASR 任务结果
 *
 * 通过 GetMediaInfo 获取媒资信息，检查 AiRoughData 字段中的 ASR 结果。
 * SubmitMediaAiAnalysisJob 是异步任务，结果存储在媒资的 AiRoughData 中。
 *
 * @param mediaId 媒资 ID（submitASRJob 返回值）
 * @returns 任务状态和解析后的字幕列表
 */
export async function getASRJobResult(mediaId: string): Promise<ASRJobResult> {
  if (!mediaId) {
    throw new Error('查询 ASR 结果失败: MediaId 不能为空')
  }

  const client = getIMSClient()

  // 使用 OutputType=all 确保返回 AI 分析数据
  const response = await client.call({
    action: 'GetMediaInfo',
    params: {
      MediaId: mediaId,
      OutputType: 'all'
    }
  })

  console.log('[ASR] GetMediaInfo 完整响应 keys:', Object.keys(response))

  // GetMediaInfo 响应结构: { MediaInfo: { MediaBasicInfo: {...}, AiRoughData: {...}, AiAnalysisData: {...} } }
  const mediaInfo = (response.MediaInfo ?? response) as Record<string, unknown>
  console.log('[ASR] MediaInfo keys:', Object.keys(mediaInfo))

  // 尝试多个可能的 AI 数据路径
  const aiRoughData = mediaInfo.AiRoughData ?? mediaInfo.AiData ?? mediaInfo.AiAnalysisData

  // 如果主路径没有，尝试从 MediaBasicInfo 获取
  if (!aiRoughData && mediaInfo.MediaBasicInfo) {
    const basicInfo = mediaInfo.MediaBasicInfo as Record<string, unknown>
    console.log('[ASR] MediaBasicInfo keys:', Object.keys(basicInfo))
    const aiFromBasic = basicInfo.AiRoughData ?? basicInfo.AiData ?? basicInfo.AiAnalysisData
    if (aiFromBasic) {
      console.log('[ASR] 从 MediaBasicInfo 中找到 AI 数据')
      const subtitles = parseASRFromAiRoughData(aiFromBasic)
      if (subtitles.length > 0) return { status: 'Success', subtitles }
    }
  }

  // 尝试从 FileInfoList 获取（某些版本 AI 数据在这里）
  if (!aiRoughData && Array.isArray(mediaInfo.FileInfoList)) {
    for (const fileInfo of mediaInfo.FileInfoList as Record<string, unknown>[]) {
      const fileBasicInfo = fileInfo.FileBasicInfo as Record<string, unknown> | undefined
      if (fileBasicInfo) {
        console.log('[ASR] FileBasicInfo keys:', Object.keys(fileBasicInfo))
      }
    }
  }

  console.log('[ASR] getASRJobResult 原始响应:', {
    hasMediaInfo: !!response.MediaInfo,
    mediaInfoKeys: mediaInfo ? Object.keys(mediaInfo) : [],
    hasAiRoughData: !!aiRoughData,
    aiRoughDataType: typeof aiRoughData,
    aiRoughDataPreview: typeof aiRoughData === 'string'
      ? aiRoughData.substring(0, 200)
      : JSON.stringify(aiRoughData)?.substring(0, 200)
  })

  if (!aiRoughData) {
    // AiRoughData 尚未就绪，ASR 仍在处理中
    console.log('[ASR] AiRoughData 为空，ASR 仍在处理中')
    return { status: 'Running' }
  }

  // 解析 ASR 结果
  const subtitles = parseASRFromAiRoughData(aiRoughData)
  console.log('[ASR] parseASRFromAiRoughData 结果:', { subtitleCount: subtitles.length })

  if (subtitles.length > 0) {
    return { status: 'Success', subtitles }
  }

  // 有 AiRoughData 但没有有效字幕结果，可能格式不匹配或识别为空
  // 检查是否有 StandardSmartTagJob 表示任务已完成但无结果
  const roughDataObj = typeof aiRoughData === 'string' ? JSON.parse(aiRoughData) : aiRoughData
  if (roughDataObj && typeof roughDataObj === 'object') {
    // 如果有任何数据说明处理已完成
    console.log('[ASR] AiRoughData 存在但无字幕，roughDataObj keys:', Object.keys(roughDataObj as Record<string, unknown>))
    return { status: 'Success', subtitles: [] }
  }

  return { status: 'Running' }
}

/**
 * 从 GetMediaInfo 返回的 AiRoughData 中解析 ASR 字幕
 *
 * AiRoughData 中的 ASR 结果格式:
 * {
 *   "AsrResult": "{\"Body\":[{\"Sentences\":[{\"Text\":\"...\",\"BeginTime\":1000,\"EndTime\":5000}]}]}"
 * }
 * 或者 AiRoughData 本身可能是字符串
 */
function parseASRFromAiRoughData(aiRoughData: unknown): SubtitleSegment[] {
  try {
    // 如果是字符串，先解析为对象
    let dataObj: Record<string, unknown>
    if (typeof aiRoughData === 'string') {
      dataObj = JSON.parse(aiRoughData)
    } else if (aiRoughData && typeof aiRoughData === 'object') {
      dataObj = aiRoughData as Record<string, unknown>
    } else {
      console.warn('[ASR] parseASR: aiRoughData 类型异常:', typeof aiRoughData)
      return []
    }

    console.log('[ASR] parseASR: dataObj keys:', Object.keys(dataObj))

    // 尝试从 AsrResult 字段获取
    let asrResult: unknown = dataObj.AsrResult ?? dataObj.asrResult
    console.log('[ASR] parseASR: 直接 AsrResult:', asrResult ? 'found' : 'not found')

    // 如果没有 AsrResult，尝试 StandardSmartTagJob 下的数据
    if (!asrResult && dataObj.StandardSmartTagJob) {
      console.log('[ASR] parseASR: 尝试 StandardSmartTagJob 路径')
      const tagJob = typeof dataObj.StandardSmartTagJob === 'string'
        ? JSON.parse(dataObj.StandardSmartTagJob)
        : dataObj.StandardSmartTagJob
      if (tagJob && typeof tagJob === 'object') {
        asrResult = (tagJob as Record<string, unknown>).AsrResult ?? (tagJob as Record<string, unknown>).asrResult
        console.log('[ASR] parseASR: StandardSmartTagJob.AsrResult:', asrResult ? 'found' : 'not found')
      }
    }

    // 如果还是没有，直接把整个 dataObj 当作可能的结果尝试解析
    if (!asrResult) {
      // 尝试直接从 dataObj 中找 Body 或 Sentences
      if ('Body' in dataObj || 'Sentences' in dataObj) {
        console.log('[ASR] parseASR: 使用 dataObj 本身作为 asrResult (含 Body/Sentences)')
        asrResult = dataObj
      } else {
        console.warn('[ASR] parseASR: 未找到 AsrResult/StandardSmartTagJob/Body/Sentences, dataObj keys:', Object.keys(dataObj))
        return []
      }
    }

    // 解析 asrResult（可能是字符串）
    let asrData: unknown
    if (typeof asrResult === 'string') {
      asrData = JSON.parse(asrResult)
    } else {
      asrData = asrResult
    }

    if (!asrData || typeof asrData !== 'object') {
      console.warn('[ASR] parseASR: asrData 解析后无效:', typeof asrData)
      return []
    }

    const asrObj = asrData as Record<string, unknown>
    console.log('[ASR] parseASR: asrObj keys:', Object.keys(asrObj))

    // 格式1: { Body: [{ Sentences: [{Text, BeginTime, EndTime}] }] }
    if (Array.isArray(asrObj.Body)) {
      console.log('[ASR] parseASR: 尝试格式1 (Body), length:', asrObj.Body.length)
      const segments: SubtitleSegment[] = []
      for (const body of asrObj.Body as unknown[]) {
        const bodyObj = body as Record<string, unknown>
        if (Array.isArray(bodyObj.Sentences)) {
          for (const sentence of bodyObj.Sentences as unknown[]) {
            const s = sentence as Record<string, unknown>
            segments.push({
              text: String(s.Text || s.text || ''),
              startTime: Number(s.BeginTime ?? s.startTime ?? s.begin_time ?? 0),
              endTime: Number(s.EndTime ?? s.endTime ?? s.end_time ?? 0)
            })
          }
        }
      }
      if (segments.length > 0) return segments
    }

    // 格式2: { Sentences: [{Text, BeginTime, EndTime}] }
    if (Array.isArray(asrObj.Sentences)) {
      console.log('[ASR] parseASR: 尝试格式2 (Sentences), length:', asrObj.Sentences.length)
      return (asrObj.Sentences as unknown[]).map((s: unknown) => {
        const seg = s as Record<string, unknown>
        return {
          text: String(seg.Text || seg.text || ''),
          startTime: Number(seg.BeginTime ?? seg.startTime ?? 0),
          endTime: Number(seg.EndTime ?? seg.endTime ?? 0)
        }
      })
    }

    // 格式3: 直接是数组
    if (Array.isArray(asrData)) {
      console.log('[ASR] parseASR: 尝试格式3 (直接数组), length:', asrData.length)
      return (asrData as unknown[]).map((s: unknown) => {
        const seg = s as Record<string, unknown>
        return {
          text: String(seg.Text || seg.text || seg.content || ''),
          startTime: Number(seg.BeginTime ?? seg.startTime ?? seg.start_time ?? 0),
          endTime: Number(seg.EndTime ?? seg.endTime ?? seg.end_time ?? 0)
        }
      })
    }

    // 格式4: { Results: [...] } 或 { Items: [...] }
    const items = (asrObj.Results ?? asrObj.Items ?? asrObj.segments) as unknown[] | undefined
    if (Array.isArray(items)) {
      console.log('[ASR] parseASR: 尝试格式4 (Results/Items/segments), length:', items.length)
      return items.map((s: unknown) => {
        const seg = s as Record<string, unknown>
        return {
          text: String(seg.Text || seg.text || seg.content || ''),
          startTime: Number(seg.BeginTime ?? seg.startTime ?? seg.start_time ?? 0),
          endTime: Number(seg.EndTime ?? seg.endTime ?? seg.end_time ?? 0)
        }
      })
    }

    console.warn('[ASR] parseASR: 所有格式都不匹配, asrObj keys:', Object.keys(asrObj))
    return []
  } catch (error) {
    console.error('[ASR] 解析 ASR 字幕数据失败:', error)
    return []
  }
}

// ─── 剪辑合成 ────────────────────────────────────────────────────────

/**
 * 提交剪辑合成任务
 *
 * @param params 剪辑合成参数（Timeline、输出路径、输出配置）
 * @returns JobId
 */
export async function submitProducingJob(params: ProducingJobParams): Promise<string> {
  if (!params.timeline) {
    throw new Error('提交剪辑合成任务失败: Timeline 不能为空')
  }

  const client = getIMSClient()

  // 构建 Timeline JSON 字符串
  const timelineStr = JSON.stringify(params.timeline)

  // 使用 vod-media 模式：输出到 VOD 管理的存储，无需额外 OSS 写权限
  // 这是 test-workflow.mjs 中验证通过的方案
  // 合成完成后通过 GetMediaProducingJob 获取 MediaId 和 MediaUrl
  const requestParams: Record<string, unknown> = {
    Timeline: timelineStr,
    OutputMediaTarget: 'vod-media'
  }

  // 构建 OutputMediaConfig（vod-media 模式必须包含 StorageLocation 和 FileName）
  const { ossBucket, region } = getAliyunConfig()
  const outputMediaConfig: Record<string, unknown> = {
    StorageLocation: `${ossBucket}.oss-${region}.aliyuncs.com`,
    FileName: `preview/compose_${Date.now()}.mp4`
  }

  if (params.outputConfig) {
    if (params.outputConfig.width) outputMediaConfig.Width = params.outputConfig.width
    if (params.outputConfig.height) outputMediaConfig.Height = params.outputConfig.height
    if (params.outputConfig.bitrate) outputMediaConfig.Bitrate = params.outputConfig.bitrate
  }

  requestParams.OutputMediaConfig = JSON.stringify(outputMediaConfig)

  console.log('[IMS] SubmitMediaProducingJob 完整参数:', {
    Timeline: timelineStr.substring(0, 300) + '...',
    OutputMediaTarget: requestParams.OutputMediaTarget,
    OutputMediaConfig: requestParams.OutputMediaConfig || '(无编码参数)'
  })

  const response = await client.call({
    action: 'SubmitMediaProducingJob',
    method: 'POST',
    params: requestParams
  })

  const jobId = response.JobId as string | undefined
  if (!jobId) {
    throw new Error('提交剪辑合成任务失败: 服务端未返回 JobId')
  }

  return jobId
}

/**
 * 获取剪辑合成任务状态
 *
 * @param jobId 合成任务 ID
 * @returns 任务状态、进度和完成时的媒资信息
 */
export async function getProducingJobStatus(jobId: string): Promise<ProducingJobStatus> {
  if (!jobId) {
    throw new Error('查询剪辑合成任务失败: JobId 不能为空')
  }

  const client = getIMSClient()

  const response = await client.call({
    action: 'GetMediaProducingJob',
    params: {
      JobId: jobId
    }
  })

  // 从响应中解析任务信息
  const jobInfo = (response.MediaProducingJob ?? response) as Record<string, unknown>

  const rawStatus = String(jobInfo.Status ?? '')
  const status = normalizeProducingStatus(rawStatus)
  const progress = jobInfo.Percentage != null ? Number(jobInfo.Percentage) : undefined

  const result: ProducingJobStatus = { status, progress }

  // 成功时提取媒资信息
  if (status === 'Success') {
    result.mediaId = (jobInfo.OutputMediaId ?? jobInfo.MediaId) as string | undefined
    result.mediaUrl = (jobInfo.OutputMediaUrl ?? jobInfo.MediaUrl) as string | undefined
  }

  // 失败时提取错误码和错误信息
  if (status === 'Failed') {
    result.code = (jobInfo.Code ?? jobInfo.ErrorCode) as string | undefined
    result.message = (jobInfo.Message ?? jobInfo.ErrorMessage) as string | undefined
  }

  console.log('[IMS] getProducingJobStatus 完整状态:', {
    status: result.status,
    progress: result.progress,
    code: result.code,
    message: result.message
  })

  return result
}

// ─── 媒资信息 ────────────────────────────────────────────────────────

/**
 * 获取媒资基本信息
 *
 * @param mediaId 媒资 ID
 * @returns 媒资标题、时长、文件 URL、封面 URL
 */
export async function getMediaInfo(mediaId: string): Promise<MediaInfo> {
  if (!mediaId) {
    throw new Error('查询媒资信息失败: MediaId 不能为空')
  }

  const client = getIMSClient()

  const response = await client.call({
    action: 'GetMediaInfo',
    params: {
      MediaId: mediaId
    }
  })

  // 从响应中提取媒资信息
  const mediaInfo = (response.MediaInfo ?? response) as Record<string, unknown>
  const basicInfo = mediaInfo.MediaBasicInfo as Record<string, unknown> | undefined

  console.log('[IMS] getMediaInfo 原始响应结构:', {
    topKeys: Object.keys(mediaInfo),
    hasBasicInfo: !!basicInfo,
    basicInfoKeys: basicInfo ? Object.keys(basicInfo) : [],
    topDuration: mediaInfo.Duration,
    basicDuration: basicInfo?.Duration
  })

  const info: MediaInfo = {
    title: String(basicInfo?.Title ?? mediaInfo.Title ?? '')
  }

  // 提取时长：先从顶层找，再从 MediaBasicInfo 中找
  if (mediaInfo.Duration != null) {
    info.duration = Number(mediaInfo.Duration)
    console.log('[IMS] getMediaInfo 从顶层获取 Duration:', info.duration)
  } else if (basicInfo?.Duration != null) {
    info.duration = Number(basicInfo.Duration)
    console.log('[IMS] getMediaInfo 从 MediaBasicInfo 获取 Duration:', info.duration)
  } else {
    console.warn('[IMS] getMediaInfo 未找到 Duration 字段，mediaInfo keys:', Object.keys(mediaInfo))
  }

  // 提取文件 URL：优先从 FileInfoList 获取，再从顶层获取
  const fileInfoList = mediaInfo.FileInfoList as Record<string, unknown>[] | undefined
  if (Array.isArray(fileInfoList) && fileInfoList.length > 0) {
    const fileBasicInfo = fileInfoList[0].FileBasicInfo as Record<string, unknown> | undefined
    if (fileBasicInfo) {
      info.fileUrl = (fileBasicInfo.FileURL ?? fileBasicInfo.FileUrl) as string | undefined
      info.coverUrl = (fileBasicInfo.CoverURL ?? fileBasicInfo.CoverUrl) as string | undefined
      console.log('[IMS] getMediaInfo 从 FileInfoList 获取 FileURL:', info.fileUrl)
    }
  }

  // 尝试直接从顶层提取
  if (!info.fileUrl) {
    info.fileUrl = (mediaInfo.FileURL ?? mediaInfo.FileUrl) as string | undefined
  }
  if (!info.coverUrl) {
    info.coverUrl = (mediaInfo.CoverURL ?? mediaInfo.CoverUrl) as string | undefined
  }

  console.log('[IMS] getMediaInfo 最终结果:', { duration: info.duration, hasFileUrl: !!info.fileUrl, hasCoverUrl: !!info.coverUrl })

  return info
}

// ─── 状态映射工具 ────────────────────────────────────────────────────

/** 将剪辑合成任务状态统一映射 */
function normalizeProducingStatus(status: string): string {
  const s = status.toLowerCase()
  if (s.includes('process') || s.includes('run') || s.includes('init') || s.includes('queue')) {
    return 'Processing'
  }
  if (s.includes('success') || s.includes('finish') || s.includes('complete')) {
    return 'Success'
  }
  if (s.includes('fail') || s.includes('error')) {
    return 'Failed'
  }
  return status
}
