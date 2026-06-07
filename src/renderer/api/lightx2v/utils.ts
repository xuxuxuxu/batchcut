/**
 * LightX2V 工具函数模块
 *
 * 提供 base64 编码转换等通用工具。
 */

import { logger } from '@renderer/utils/logger'

/**
 * 从 URL 下载图片并转为 base64 字符串（不含 data: 前缀）
 *
 * @param url 图片 URL
 * @returns 纯 base64 编码字符串
 */
export async function urlToBase64(url: string): Promise<string> {
  if (!url) {
    throw new Error('URL 不能为空')
  }

  logger.debug('LightX2V-Utils', '下载图片并转 base64', { url })

  try {
    const response = await fetch(url)

    if (!response.ok) {
      throw new Error(`下载失败: HTTP ${response.status} ${response.statusText}`)
    }

    const blob = await response.blob()

    if (blob.size === 0) {
      throw new Error('下载的图片数据为空')
    }

    const base64 = await blobToBase64(blob)

    logger.debug('LightX2V-Utils', '图片转 base64 完成', {
      url,
      blobSize: blob.size,
      base64Length: base64.length
    })

    return base64
  } catch (error) {
    if (error instanceof Error && error.message.includes('base64')) {
      throw error
    }
    const message = error instanceof Error ? error.message : '未知错误'
    logger.error('LightX2V-Utils', 'URL 转 base64 失败', { url, error: message })
    throw new Error(`图片下载转换失败: ${message}`)
  }
}

/**
 * 将 Blob 转为 base64 字符串（不含 data: 前缀）
 *
 * @param blob Blob 对象
 * @returns 纯 base64 编码字符串
 */
export async function blobToBase64(blob: Blob): Promise<string> {
  if (!blob || blob.size === 0) {
    throw new Error('Blob 数据为空')
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => {
      const result = reader.result as string
      // 去除 data:*/*;base64, 前缀
      const base64 = result.split(',')[1]
      if (!base64) {
        reject(new Error('base64 编码结果为空'))
        return
      }
      resolve(base64)
    }

    reader.onerror = () => {
      reject(new Error('FileReader 读取 Blob 失败'))
    }

    reader.readAsDataURL(blob)
  })
}
