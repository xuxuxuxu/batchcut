/**
 * OSS 文件上传模块
 *
 * 基于 ali-oss SDK 实现，ali-oss 支持 browser 环境（自带 crypto/fs shims）。
 * 使用 multipartUpload 分片上传，支持进度回调和 URL 下载转传。
 */

import OSS from 'ali-oss'
import { useSettingsStore } from '@renderer/stores/settings-store'
import { getAliyunConfig, getVodClient } from './client'

// ─── 类型定义 ────────────────────────────────────────────────────────

export interface UploadOptions {
  /** 浏览器 File 对象 */
  file: File
  /** OSS 中的目录前缀，如 'videos/', 'images/' */
  folder?: string
  /** 上传进度回调（0-100） */
  onProgress?: (percent: number) => void
}

export interface UploadResult {
  /** OSS 完整 URL：https://bucket.oss-region.aliyuncs.com/path/file */
  url: string
  /** OSS 内路径：folder/filename */
  ossPath: string
}

/** VOD 上传结果 */
export interface VodUploadResult {
  /** VOD VideoId */
  videoId: string
  /** OSS 完整 URL */
  ossUrl: string
  /** OSS 内路径 */
  ossPath: string
}

// ─── 工具函数 ────────────────────────────────────────────────────────

/**
 * 生成唯一文件名，避免 OSS 中同名覆盖
 * 格式：{timestamp}_{8位随机字符}.{原始扩展名}
 */
function generateUniqueFilename(originalName: string): string {
  const ext = originalName.includes('.') ? `.${originalName.split('.').pop()}` : ''
  const timestamp = Date.now().toString(36)
  const random = Math.random().toString(36).substring(2, 10)
  return `${timestamp}_${random}${ext}`
}

/**
 * 构建 OSS 对象完整路径
 */
function buildOssPath(folder: string | undefined, filename: string): string {
  const safeFolder = folder ? folder.replace(/\/+$/, '') + '/' : ''
  return `${safeFolder}${filename}`
}

/**
 * 构建 OSS 文件的完整访问 URL
 */
function buildOssUrl(bucket: string, region: string, ossPath: string): string {
  return `https://${bucket}.oss-${region}.aliyuncs.com/${ossPath}`
}

// ─── OSS 客户端缓存 ─────────────────────────────────────────────────

let cachedClient: OSS | null = null
let cachedConfigKey = ''

/**
 * 获取 ali-oss 客户端实例（带缓存）
 *
 * 仅当配置变更时才重建客户端，避免频繁创建。
 */
export function getOSSClient(): OSS {
  const config = getAliyunConfig()
  const configKey = `${config.accessKeyId}:${config.region}:${config.ossBucket}`

  if (cachedClient && cachedConfigKey === configKey) {
    return cachedClient
  }

  const client = new OSS({
    region: config.region,
    accessKeyId: config.accessKeyId,
    accessKeySecret: config.accessKeySecret,
    bucket: config.ossBucket,
    // 浏览器环境使用更安全的 stsToken 方式，但这里先用 AK 直连
    // 后续可升级为 STS 临时凭证
    secure: true // 强制 HTTPS
  })

  cachedClient = client
  cachedConfigKey = configKey
  return client
}

/**
 * 清除缓存的 OSS 客户端
 *
 * 当配置变更时调用，以便下次 getOSSClient() 创建新客户端。
 */
export function invalidateOSSClient(): void {
  cachedClient = null
  cachedConfigKey = ''
}

// ─── 核心上传函数 ─────────────────────────────────────────────────────

/**
 * 上传文件到 OSS（分片上传，支持大文件）
 *
 * - 自动生成唯一文件名避免冲突
 * - 使用 multipartUpload 分片上传，适合大文件场景
 * - 支持进度回调
 * - 返回完整的 OSS URL
 */
export async function uploadToOSS(options: UploadOptions): Promise<UploadResult> {
  const { file, folder, onProgress } = options
  const config = getAliyunConfig()

  if (!config.ossBucket) {
    throw new Error('请先在设置中配置 OSS Bucket')
  }

  const uniqueName = generateUniqueFilename(file.name)
  const ossPath = buildOssPath(folder, uniqueName)
  const client = getOSSClient()

  try {
    // 使用 multipartUpload 分片上传
    const result = await client.multipartUpload(ossPath, file, {
      progress: (percent: number) => {
        // ali-oss 的 progress 回调返回 0-1 之间的小数
        if (onProgress) {
          onProgress(Math.round(percent * 100))
        }
      },
      // 分片大小，默认 1MB，大文件可适当增大
      partSize: 1024 * 1024,
      // 并发上传数
      parallel: 3
    })

    // 验证上传结果
    if (result.res?.status !== 200) {
      throw new Error(`OSS 上传失败，HTTP 状态码: ${result.res?.status}`)
    }

    const url = buildOssUrl(config.ossBucket, config.region, ossPath)

    return { url, ossPath }
  } catch (error) {
    // ali-oss 错误处理
    if (error instanceof Error) {
      // 区分常见的 OSS 错误
      if (error.message.includes('AccessDenied')) {
        throw new Error('OSS 访问被拒绝，请检查 AccessKey 权限')
      }
      if (error.message.includes('NoSuchBucket')) {
        throw new Error('OSS Bucket 不存在，请检查配置')
      }
      if (error.message.includes('InvalidAccessKeyId')) {
        throw new Error('AccessKey ID 无效，请检查阿里云配置')
      }
      if (error.message.includes('RequestTimeTooSkewed')) {
        throw new Error('请求时间与服务器时间偏差过大，请检查本地时间')
      }
      throw new Error(`OSS 上传失败: ${error.message}`)
    }
    throw new Error('OSS 上传失败: 未知错误')
  }
}

/**
 * 通过 VOD 上传视频到 OSS（与 test-workflow.mjs step1 完全一致）
 *
 * 流程:
 * 1. 调用 VOD CreateUploadVideo 获取上传凭证（含 STS 临时 AK/SK/SecurityToken）
 * 2. 解码 UploadAddress 和 UploadAuth（Base64 → JSON）
 * 3. 使用 STS 临时凭证创建 ali-oss 客户端上传文件
 * 4. 构建完整的 OSS URL
 *
 * 这是阿里云推荐的 VOD 视频上传方式，不受 VOD 管控 bucket 权限限制。
 *
 * @param file 视频文件
 * @param onProgress 上传进度回调（0-100）
 * @returns 上传结果（videoId、ossUrl、ossPath）
 */
export async function uploadVideoViaVOD(
  file: File,
  onProgress?: (percent: number) => void
): Promise<VodUploadResult> {
  const config = getAliyunConfig()
  const vodClient = getVodClient()

  console.log('[VOD上传] 开始 VOD 上传流程...', {
    fileName: file.name,
    fileSize: `${(file.size / 1024 / 1024).toFixed(2)} MB`
  })

  // ── Step 1: 调用 VOD CreateUploadVideo 获取上传凭证 ───────
  console.log('[VOD上传] Step 1: 获取上传凭证 (CreateUploadVideo)...')
  const uploadResult = await vodClient.call({
    action: 'CreateUploadVideo',
    method: 'POST',
    params: {
      Title: `asr_${Date.now()}`,
      FileName: file.name
    }
  })

  const videoId = uploadResult.VideoId as string
  const uploadAddress = uploadResult.UploadAddress as string
  const uploadAuth = uploadResult.UploadAuth as string

  if (!videoId || !uploadAddress || !uploadAuth) {
    throw new Error(`VOD CreateUploadVideo 返回不完整: VideoId=${videoId}, hasAddress=${!!uploadAddress}, hasAuth=${!!uploadAuth}`)
  }

  console.log('[VOD上传] VideoId:', videoId)

  // ── Step 2: 解码上传地址和凭证（Base64 → JSON）──────────
  const addressInfo = JSON.parse(atob(uploadAddress)) as {
    Endpoint: string
    Bucket: string
    FileName: string
  }
  const authInfo = JSON.parse(atob(uploadAuth)) as {
    AccessKeyId: string
    AccessKeySecret: string
    SecurityToken: string
  }

  console.log('[VOD上传] 解码凭证:', {
    endpoint: addressInfo.Endpoint,
    bucket: addressInfo.Bucket,
    fileName: addressInfo.FileName,
    stsAkPrefix: authInfo.AccessKeyId?.slice(0, 12) + '***'
  })

  // ── Step 3: 使用 STS 临时凭证创建 ali-oss 客户端并上传 ──
  const ossClient = new OSS({
    region: `oss-${config.region}`,
    accessKeyId: authInfo.AccessKeyId,
    accessKeySecret: authInfo.AccessKeySecret,
    stsToken: authInfo.SecurityToken,
    bucket: addressInfo.Bucket,
    endpoint: addressInfo.Endpoint,
    secure: true
  })

  console.log('[VOD上传] Step 3: 开始上传到 OSS...')
  const ossResult = await ossClient.put(addressInfo.FileName, file)
  console.log('[VOD上传] OSS put 结果:', {
    status: ossResult.res?.status,
    url: ossResult.url ? ossResult.url.substring(0, 80) + '...' : '(无)'
  })

  if (ossResult.res?.status !== 200) {
    throw new Error(`VOD STS 上传失败，HTTP 状态码: ${ossResult.res?.status}`)
  }

  // ── Step 4: 构建完整的 OSS URL ────────────────────────────
  const ossUrl = `https://${addressInfo.Bucket}.oss-${config.region}.aliyuncs.com/${addressInfo.FileName}`
  const ossPath = addressInfo.FileName

  console.log('[VOD上传] Step 4: 上传完成!', { videoId, ossUrl })

  return { videoId, ossUrl, ossPath }
}

/**
 * 通过 URL 下载文件然后上传到 OSS
 *
 * 主要用于 AI 生成的图片等远程资源的转存。
 * 先通过 fetch 下载到内存，再上传至 OSS。
 */
export async function uploadFileFromUrl(
  url: string,
  folder?: string
): Promise<UploadResult> {
  if (!url) {
    throw new Error('下载 URL 不能为空')
  }

  let response: Response
  try {
    response = await fetch(url, {
      mode: 'cors',
      headers: {
        'Accept': '*/*'
      }
    })
  } catch (error) {
    throw new Error(
      `下载远程文件失败: ${error instanceof Error ? error.message : '网络错误'}`
    )
  }

  if (!response.ok) {
    throw new Error(`下载远程文件失败，HTTP 状态码: ${response.status}`)
  }

  // 从 URL 或 Content-Disposition 中提取文件名
  let filename = 'download'
  const contentDisposition = response.headers.get('Content-Disposition')
  if (contentDisposition) {
    const match = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/)
    if (match?.[1]) {
      filename = match[1].replace(/['"]/g, '')
    }
  }

  // 如果文件名没有扩展名，尝试从 Content-Type 推断
  if (!filename.includes('.')) {
    const contentType = response.headers.get('Content-Type') || ''
    const extMap: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'image/gif': '.gif',
      'video/mp4': '.mp4',
      'audio/mpeg': '.mp3',
      'audio/wav': '.wav'
    }
    const ext = extMap[contentType.split(';')[0].trim()] || ''
    filename += ext
  }

  // 如果仍无法从 header 获取，从 URL 路径中提取
  if (filename === 'download') {
    try {
      const urlPath = new URL(url).pathname
      const urlFilename = urlPath.split('/').pop()
      if (urlFilename && urlFilename.includes('.')) {
        filename = urlFilename
      }
    } catch {
      // URL 解析失败，保持默认文件名
    }
  }

  const blob = await response.blob()
  const file = new File([blob], filename, { type: blob.type })

  return uploadToOSS({ file, folder })
}
