/**
 * 素材上传模块
 *
 * 封装完整的素材上传流程：OSS 上传 → IMS 媒资注册 → Asset Store 存储
 */

import { logger } from '@renderer/utils/logger'
import { useAssetStore } from '@renderer/stores/asset-store'
import type { Asset, AssetType } from '@renderer/types/asset'
import { uploadToOSS } from './oss-upload'
import { registerMedia } from './ims'

// ─── 类型定义 ────────────────────────────────────────────────────────

export interface UploadAssetOptions {
  file: File
  type: AssetType
  tags?: string[]
  onProgress?: (percent: number) => void
}

export interface UploadAssetResult {
  asset: Asset
  success: boolean
  error?: string
}

// ─── 工具函数 ────────────────────────────────────────────────────────

/**
 * 根据素材类型获取 OSS 目录前缀
 */
function getOSSFolder(type: AssetType): string {
  const folderMap: Record<AssetType, string> = {
    image: 'batchcut-assets/images',
    bgm: 'batchcut-assets/bgm',
    video: 'batchcut-assets/videos'
  }
  return folderMap[type]
}

/**
 * 将 AssetType 映射为 IMS 的 mediaType 参数
 */
function toIMSMediaType(type: AssetType): 'video' | 'image' | 'audio' {
  const map: Record<AssetType, 'video' | 'image' | 'audio'> = {
    image: 'image',
    bgm: 'audio',
    video: 'video'
  }
  return map[type]
}

/**
 * 获取音频/视频文件的时长（秒）
 * 使用 HTML5 Audio/Video API
 */
function getMediaDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const el = file.type.startsWith('audio')
      ? new Audio(url)
      : document.createElement('video')
    el.addEventListener('loadedmetadata', () => {
      resolve(el.duration)
      URL.revokeObjectURL(url)
    })
    el.addEventListener('error', () => {
      resolve(0)
      URL.revokeObjectURL(url)
    })
    el.src = url
  })
}

// ─── 核心上传函数 ─────────────────────────────────────────────────────

/**
 * 上传素材完整流程：
 * 1. 根据文件类型确定 OSS 路径前缀（images/bgm/videos）
 * 2. 上传到 OSS
 * 3. 注册为 IMS 媒资
 * 4. 创建 Asset 对象存入 store
 */
export async function uploadAsset(options: UploadAssetOptions): Promise<UploadAssetResult> {
  const { file, type, tags, onProgress } = options

  logger.info('asset-upload', `开始上传素材: ${file.name}, 类型: ${type}, 大小: ${file.size}`)

  try {
    // 1. 上传到 OSS
    const folder = getOSSFolder(type)
    logger.info('asset-upload', `上传到 OSS, 目录: ${folder}`)

    const ossResult = await uploadToOSS({
      file,
      folder,
      onProgress
    })

    logger.info('asset-upload', `OSS 上传完成: ${ossResult.url}`)

    // 2. 注册 IMS 媒资
    const imsMediaType = toIMSMediaType(type)
    logger.info('asset-upload', `注册 IMS 媒资, 类型: ${imsMediaType}`)

    let mediaId: string | undefined
    try {
      mediaId = await registerMedia(ossResult.url, file.name, imsMediaType)
      logger.info('asset-upload', `IMS 媒资注册成功, mediaId: ${mediaId}`)
    } catch (imsError) {
      // IMS 注册失败不应阻断整个流程，素材仍然可用
      logger.warn(
        'asset-upload',
        `IMS 媒资注册失败，素材仍可使用: ${imsError instanceof Error ? imsError.message : String(imsError)}`
      )
    }

    // 3. 获取素材元数据（时长等）
    let duration: number | undefined
    if (type !== 'image') {
      logger.info('asset-upload', '获取媒体时长...')
      duration = await getMediaDuration(file)
      logger.info('asset-upload', `媒体时长: ${duration}s`)
    }

    // 4. 创建 Asset 对象并存入 Store
    const asset: Asset = {
      id: crypto.randomUUID(),
      name: file.name,
      type,
      url: ossResult.url,
      mediaId,
      thumbnail: type === 'image' ? ossResult.url : undefined,
      duration: type !== 'image' ? duration : undefined,
      tags: tags || [],
      fileSize: file.size,
      createdAt: new Date().toISOString()
    }

    useAssetStore.getState().addAsset(asset)
    logger.info('asset-upload', `素材已存入 Store, id: ${asset.id}`)

    return { asset, success: true }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : '未知上传错误'
    logger.error('asset-upload', `素材上传失败: ${file.name}, 错误: ${errorMessage}`)
    return {
      asset: {} as Asset,
      success: false,
      error: errorMessage
    }
  }
}

// ─── 批量上传 ─────────────────────────────────────────────────────────

/**
 * 批量上传素材
 *
 * 逐个上传文件，单个文件失败不影响其他文件。
 * 通过 onProgress 回调报告整体进度。
 */
export async function uploadAssets(
  files: File[],
  type: AssetType,
  tags?: string[],
  onProgress?: (current: number, total: number, percent: number) => void
): Promise<UploadAssetResult[]> {
  const total = files.length
  const results: UploadAssetResult[] = []

  logger.info('asset-upload', `开始批量上传, 共 ${total} 个文件, 类型: ${type}`)

  for (let i = 0; i < total; i++) {
    const file = files[i]

    const result = await uploadAsset({
      file,
      type,
      tags,
      onProgress: (percent) => {
        // 计算整体进度：已完成文件 + 当前文件进度
        const overallPercent = Math.round(((i + percent / 100) / total) * 100)
        onProgress?.(i + 1, total, overallPercent)
      }
    })

    results.push(result)

    // 报告当前文件上传完成后的整体进度
    const overallPercent = Math.round(((i + 1) / total) * 100)
    onProgress?.(i + 1, total, overallPercent)

    if (result.success) {
      logger.info('asset-upload', `批量上传进度: ${i + 1}/${total} 完成`)
    } else {
      logger.warn('asset-upload', `批量上传进度: ${i + 1}/${total} 失败 - ${result.error}`)
    }
  }

  const successCount = results.filter((r) => r.success).length
  logger.info('asset-upload', `批量上传完成, 成功: ${successCount}/${total}`)

  return results
}
