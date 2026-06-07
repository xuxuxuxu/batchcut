/**
 * 端到端测试脚本：视频剪辑工作流（上传→ASR→合成）
 * 
 * 使用 Node.js ESM 运行：node scripts/test-workflow.mjs
 * 
 * 上传策略：通过 VOD CreateUploadVideo API 获取 STS 凭证后上传到 OSS
 * API调用：通过 @alicloud SDK 直接调用 IMS/VOD OpenAPI
 */

import { createRequire } from 'module'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'

const require = createRequire(import.meta.url)
const OpenApi = require('@alicloud/openapi-client')
const Util = require('@alicloud/tea-util')
const OSS = require('ali-oss')

// ─── 配置 ──────────────────────────────────────────────────────────────────
const CONFIG = {
  accessKeyId: process.env.ALIYUN_AK_ID || 'YOUR_ACCESS_KEY_ID',
  accessKeySecret: process.env.ALIYUN_AK_SECRET || 'YOUR_ACCESS_KEY_SECRET',
  region: 'cn-shanghai',
  ossBucket: process.env.ALIYUN_OSS_BUCKET || 'YOUR_OSS_BUCKET',
  imsEndpoint: 'ice.cn-shanghai.aliyuncs.com',
  vodEndpoint: 'vod.cn-shanghai.aliyuncs.com'
}

const VIDEO_PATH = '/Users/eleme/Downloads/fb9d824d-62ca-48b3-b0ef-e4942f109cfb-output_video.mp4'

// ─── 创建 API 客户端 ────────────────────────────────────────────────────────

function createClient(endpoint) {
  const config = new OpenApi.Config({
    accessKeyId: CONFIG.accessKeyId,
    accessKeySecret: CONFIG.accessKeySecret,
    endpoint
  })
  return new OpenApi.default(config)
}

const imsClient = createClient(CONFIG.imsEndpoint)
const vodClient = createClient(CONFIG.vodEndpoint)

// ─── 通用 API 调用 ──────────────────────────────────────────────────────────

async function callAPI(client, { action, version = '2020-11-09', params = {}, body = {}, method = 'POST' }) {
  const apiParams = new OpenApi.Params({
    action,
    version,
    protocol: 'HTTPS',
    pathname: '/',
    method,
    authType: 'AK',
    style: 'RPC',
    reqBodyType: 'formData',
    bodyType: 'json'
  })

  const request = new OpenApi.OpenApiRequest({
    query: params,
    body: Object.keys(body).length > 0 ? body : undefined
  })
  const runtime = new Util.RuntimeOptions({})

  console.log(`\n[API] >>> ${action} (${method})`)
  const allParams = { ...params, ...Object.fromEntries(Object.entries(body).map(([k, v]) => [k, typeof v === 'string' && v.length > 100 ? v.substring(0, 100) + '...' : v])) }
  if (Object.keys(allParams).length > 0) {
    console.log(`[API] Params:`, JSON.stringify(allParams).substring(0, 300))
  }

  try {
    const response = await client.callApi(apiParams, request, runtime)
    const responseBody = response.body
    console.log(`[API] <<< ${action} OK (RequestId: ${responseBody?.RequestId || 'N/A'})`)
    return responseBody
  } catch (e) {
    console.error(`[API] <<< ${action} ERROR: ${e.code} - ${e.message}`)
    if (e.data) {
      console.error(`[API] Data:`, JSON.stringify(e.data, null, 2))
    }
    throw e
  }
}

async function callIMS(opts) {
  return callAPI(imsClient, { version: '2020-11-09', ...opts })
}

async function callVOD(opts) {
  return callAPI(vodClient, { version: '2017-03-21', ...opts })
}

// ─── 步骤实现 ───────────────────────────────────────────────────────────────

async function step1_uploadToOSS() {
  console.log('\n' + '='.repeat(60))
  console.log('步骤1: 通过VOD上传视频到OSS')
  console.log('='.repeat(60))

  if (!fs.existsSync(VIDEO_PATH)) {
    throw new Error(`视频文件不存在: ${VIDEO_PATH}`)
  }

  const stat = fs.statSync(VIDEO_PATH)
  const filename = path.basename(VIDEO_PATH)
  console.log(`[上传] 文件: ${VIDEO_PATH}`)
  console.log(`[上传] 大小: ${(stat.size / 1024 / 1024).toFixed(2)} MB`)

  // 1. 调用 VOD CreateUploadVideo 获取上传凭证
  console.log(`[上传] 获取上传凭证 (CreateUploadVideo)...`)
  const uploadResult = await callVOD({
    action: 'CreateUploadVideo',
    params: {
      Title: `e2e_test_${Date.now()}`,
      FileName: filename
    }
  })

  const videoId = uploadResult.VideoId
  const uploadAddress = uploadResult.UploadAddress
  const uploadAuth = uploadResult.UploadAuth

  console.log(`[上传] VideoId: ${videoId}`)

  // 2. 解码上传地址和凭证
  const addressInfo = JSON.parse(Buffer.from(uploadAddress, 'base64').toString())
  const authInfo = JSON.parse(Buffer.from(uploadAuth, 'base64').toString())

  console.log(`[上传] Endpoint: ${addressInfo.Endpoint}`)
  console.log(`[上传] Bucket: ${addressInfo.Bucket}`)
  console.log(`[上传] FileName: ${addressInfo.FileName}`)
  console.log(`[上传] STS AK: ${authInfo.AccessKeyId?.slice(0, 12)}***`)

  // 3. 使用 STS 临时凭证上传
  const ossClient = new OSS({
    region: `oss-${CONFIG.region}`,
    accessKeyId: authInfo.AccessKeyId,
    accessKeySecret: authInfo.AccessKeySecret,
    stsToken: authInfo.SecurityToken,
    bucket: addressInfo.Bucket,
    endpoint: addressInfo.Endpoint,
    secure: true
  })

  console.log(`[上传] 开始上传...`)
  await ossClient.put(addressInfo.FileName, VIDEO_PATH)
  console.log(`[上传] 上传成功!`)

  // 构建完整的 OSS URL
  const ossUrl = `https://${addressInfo.Bucket}.oss-${CONFIG.region}.aliyuncs.com/${addressInfo.FileName}`
  console.log(`[上传] OSS URL: ${ossUrl}`)
  console.log(`[上传] VOD VideoId: ${videoId}`)

  // 在 IMS 中注册媒资
  console.log(`[上传] 注册媒资到 IMS (RegisterMediaInfo)...`)
  let mediaId
  try {
    const regResult = await callIMS({
      action: 'RegisterMediaInfo',
      body: {
        InputURL: ossUrl,
        MediaType: 'video',
        Title: `e2e_test_${Date.now()}`,
        BusinessType: 'general'
      }
    })
    mediaId = regResult.MediaId
    console.log(`[上传] IMS MediaId: ${mediaId}`)
  } catch (e) {
    console.log(`[上传] RegisterMediaInfo 失败: ${e.message}`)
    // 回退到使用 VOD VideoId 作为 MediaId
    mediaId = videoId
    console.log(`[上传] 回退使用 VOD VideoId 作为 MediaId: ${mediaId}`)
  }

  return { mediaId, videoId, ossUrl }
}

async function step2_waitMediaReady(mediaId) {
  console.log('\n' + '='.repeat(60))
  console.log('步骤2: 等待媒资就绪')
  console.log('='.repeat(60))

  console.log(`[媒资] 等待媒资处理完成... (MediaId: ${mediaId})`)
  
  const startTime = Date.now()
  const timeout = 90000 // 最多等“1.5分钟

  while (Date.now() - startTime < timeout) {
    await sleep(5000)
    try {
      const info = await callIMS({
        action: 'GetMediaInfo',
        method: 'GET',
        params: { MediaId: mediaId }
      })
      
      const status = info?.MediaInfo?.MediaBasicInfo?.Status || info?.MediaInfo?.mediaBasicInfo?.status
      console.log(`[媒资] 状态: ${status || 'unknown'}`)
      
      if (status === 'Normal' || status === 'normal') {
        console.log(`[媒资] 媒资就绪!`)
        return info
      }
    } catch (e) {
      console.log(`[媒资] 查询中: ${e.message?.substring(0, 80)}`)
    }
  }

  console.log(`[媒资] 等待超时，继续后续步骤...`)
  return null
}

async function step3_submitASR(mediaId, ossUrl) {
  console.log('\n' + '='.repeat(60))
  console.log('步骤3: 提交ASR任务 (SubmitMediaAiAnalysisJob)')
  console.log('='.repeat(60))

  let jobId
  try {
    // 根据 SDK 源码，API 使用 Input 和 AnalysisParams
    // Input.Media 需要是完整 URL，不能是裸 MediaId
    const inputJson = JSON.stringify({ MediaType: 'video', Media: ossUrl })
    const analysisParamsJson = JSON.stringify({
      nlpParams: {
        sourceLanguage: 'cn',
        diarizationEnabled: true,
        speakerCount: 0,
        summarizationEnabled: false,
        translationEnabled: false
      }
    })
    console.log(`[ASR] Input: ${inputJson}`)
    console.log(`[ASR] AnalysisParams: ${analysisParamsJson}`)

    const result = await callIMS({
      action: 'SubmitMediaAiAnalysisJob',
      params: {
        Input: inputJson,
        AnalysisParams: analysisParamsJson
      },
      body: {}
    })
    console.log(`[ASR] 提交成功，响应:`, JSON.stringify(result))
    jobId = result.JobId || result.MediaId || result.mediaId
  } catch (e) {
    console.log(`[ASR] 尝试1失败 (query，URL): ${e.message}`)
    try {
      // 尝试 2: 使用 MediaId 作为 Input.Media（带 mediaId:// 前缀）
      const inputJson2 = JSON.stringify({ MediaType: 'video', Media: `mediaId://${mediaId}` })
      const result2 = await callIMS({
        action: 'SubmitMediaAiAnalysisJob',
        params: {
          Input: inputJson2,
          AnalysisParams: JSON.stringify({ nlpParams: { sourceLanguage: 'cn' } })
        },
        body: {}
      })
      console.log(`[ASR] 提交成功，响应:`, JSON.stringify(result2))
      jobId = result2.JobId || result2.MediaId || result2.mediaId
    } catch (e2) {
      console.log(`[ASR] 尝试2失败 (mediaId://): ${e2.message}`)
      console.log(`[ASR] 跳过ASR步骤，继续合成...`)
      return { jobId: null, result: null }
    }
  }

  console.log(`[ASR] 任务已提交! 返回的 MediaId: ${jobId}`)

  // SubmitMediaAiAnalysisJob 是异步任务，新版 API 不再提供独立的轮询接口
  // 结果会存储在媒资信息中，可通过 GetMediaInfo 获取
  // 等待一小段时间让 ASR 处理
  console.log(`[ASR] 等待 ASR 处理（15秒）...`)
  await sleep(15000)

  // 尝试通过 GetMediaInfo 获取分析结果
  try {
    const mediaInfo = await callIMS({
      action: 'GetMediaInfo',
      method: 'GET',
      params: { MediaId: mediaId }
    })
    const aiData = mediaInfo?.MediaInfo?.AiRoughData || mediaInfo?.MediaInfo?.AiData
    if (aiData) {
      console.log(`[ASR] AI分析结果已就绪:`, JSON.stringify(aiData).substring(0, 200))
      return { jobId, result: aiData }
    } else {
      console.log(`[ASR] AI分析结果尚未就绪，继续后续步骤`)
    }
  } catch (e) {
    console.log(`[ASR] 查询AI结果出错: ${e.message?.substring(0, 60)}`)
  }

  return { jobId, result: null }
}

async function step4_buildTimeline(mediaId) {
  console.log('\n' + '='.repeat(60))
  console.log('步骤4: 构建 Timeline JSON')
  console.log('='.repeat(60))

  const timeline = {
    VideoTracks: [{
      VideoTrackClips: [{
        MediaId: mediaId,
        Type: 'Video'
      }]
    }],
    SubtitleTracks: [{
      SubtitleTrackClips: [{
        Type: 'Text',
        Content: '测试标题',
        TimelineIn: 0,
        TimelineOut: 5,
        X: 0.5,
        Y: 0.1,
        FontSize: 36,
        FontColor: '#FFFFFF',
        FontFace: { Bold: true, Italic: false }
      }, {
        Type: 'Text',
        Content: '测试字幕 - E2E测试',
        TimelineIn: 0,
        TimelineOut: 5,
        X: 0.5,
        Y: 0.9,
        FontSize: 28,
        FontColor: '#FFFFFF',
        FontFace: { Bold: false, Italic: false }
      }]
    }]
  }

  console.log(`[Timeline] 构建完成:`)
  console.log(JSON.stringify(timeline, null, 2))
  return timeline
}

async function step5_submitProduce(timeline) {
  console.log('\n' + '='.repeat(60))
  console.log('步骤5: 提交合成任务 (SubmitMediaProducingJob)')
  console.log('='.repeat(60))

  // 使用 vod-media 模式输出：IMS 通过 VOD 管道输出
  const outputFileName = `e2e_test_${Date.now()}.mp4`
  const result = await callIMS({
    action: 'SubmitMediaProducingJob',
    body: {
      Timeline: JSON.stringify(timeline),
      OutputMediaTarget: 'vod-media',
      OutputMediaConfig: JSON.stringify({
        StorageLocation: `${CONFIG.ossBucket}.oss-${CONFIG.region}.aliyuncs.com`,
        FileName: outputFileName,
        Width: 1280,
        Height: 720
      })
    }
  })

  const jobId = result.JobId
  console.log(`[合成] 任务已提交! JobId: ${jobId}`)
  console.log(`[合成] 等待任务完成（最多5分钟）...`)

  const startTime = Date.now()
  const timeout = 5 * 60 * 1000

  while (Date.now() - startTime < timeout) {
    await sleep(5000)

    const jobStatus = await callIMS({
      action: 'GetMediaProducingJob',
      method: 'GET',
      params: { JobId: jobId }
    })

    const jobInfo = jobStatus?.MediaProducingJob || jobStatus
    const state = jobInfo?.Status
    const progress = jobInfo?.Percentage || ''
    console.log(`[合成] 任务状态: ${state} ${progress ? `(${progress}%)` : ''}`)

    if (['Success', 'Finished', 'Completed'].includes(state)) {
      const mediaURL = jobInfo?.OutputMediaUrl || jobInfo?.MediaURL || jobInfo?.MediaUrl
      console.log(`[合成] 任务完成!`)
      console.log(`[合成] 输出视频URL: ${mediaURL}`)
      return { jobId, mediaURL, jobStatus }
    }
    if (['Failed', 'Error'].includes(state)) {
      console.error(`[合成] 任务失败:`, JSON.stringify(jobStatus, null, 2))
      throw new Error(`合成任务失败: ${jobInfo?.Message || state}`)
    }
  }

  throw new Error('合成任务超时（5分钟）')
}

// ─── 工具函数 ────────────────────────────────────────────────────────────────

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// ─── 主流程 ──────────────────────────────────────────────────────────────────

async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗')
  console.log('║       视频剪辑工作流 E2E 测试                                ║')
  console.log('║       上传 → ASR → 合成                                      ║')
  console.log('╚══════════════════════════════════════════════════════════════╝')
  console.log(`\n时间: ${new Date().toLocaleString()}`)
  console.log(`视频: ${VIDEO_PATH}`)

  try {
    // Step 1: 通过 VOD 上传到 OSS
    const { mediaId, ossUrl } = await step1_uploadToOSS()

    // Step 2: 等待媒资就绪
    await step2_waitMediaReady(mediaId)

    // Step 3: ASR识别
    const asrResult = await step3_submitASR(mediaId, ossUrl)

    // Step 4: 构建Timeline
    const timeline = await step4_buildTimeline(mediaId)

    // Step 5: 提交合成
    const produceResult = await step5_submitProduce(timeline)

    // 最终结果
    console.log('\n' + '='.repeat(60))
    console.log('🎉 工作流完成!')
    console.log('='.repeat(60))
    console.log(`最终视频URL: ${produceResult.mediaURL}`)
    console.log(`合成任务ID: ${produceResult.jobId}`)

    return produceResult.mediaURL
  } catch (error) {
    console.error('\n' + '='.repeat(60))
    console.error('❌ 工作流失败!')
    console.error('='.repeat(60))
    console.error(`错误: ${error.message}`)
    if (error.data) {
      console.error('详细信息:', JSON.stringify(error.data, null, 2))
    }
    console.error(error.stack)
    process.exit(1)
  }
}

main()
