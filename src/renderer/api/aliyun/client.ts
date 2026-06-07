/**
 * 阿里云客户端工厂模块
 *
 * 由于 @alicloud/ice20201109 SDK 依赖 Node.js 原生模块（crypto, http 等），
 * 无法在浏览器（Electron renderer）环境中运行。
 * 因此采用 axios + ACS3-HMAC-SHA256 签名方案直接调用阿里云 OpenAPI。
 *
 * 签名实现参考 @alicloud/openapi-util 官方 SDK：
 * - 签名密钥 = AccessKeySecret（直接使用，不做 HMAC 推导）
 * - V3 签名不包含 V1.0 公共参数（Action/Version/AccessKeyId 等在 header 中）
 * - URI 编码不编码 ~ 字符
 *
 * ali-oss 支持 browser 环境，可直接使用。
 */

import axios from 'axios'
import { useSettingsStore } from '@renderer/stores/settings-store'
import { logger } from '@renderer/utils/logger'

// ─── 类型定义 ────────────────────────────────────────────────────────

export interface AliyunConfig {
  accessKeyId: string
  accessKeySecret: string
  region: string
  ossBucket: string
}

/** 阿里云 OpenAPI 请求参数（支持 IMS / VOD 等不同服务） */
export interface IMSRequestOptions {
  /** API Action 名称，如 SubmitMediaProducingJob */
  action: string
  /** API 版本，默认 2020-11-09（IMS），VOD 使用 2017-03-21 */
  version?: string
  /** 请求参数 */
  params?: Record<string, unknown>
  /** HTTP 方法，默认 GET */
  method?: 'GET' | 'POST'
  /** 自定义 API endpoint，默认 ice.{region}.aliyuncs.com（IMS） */
  endpoint?: string
  /** 自定义代理路径，默认 /api/ims */
  proxyPath?: string
}

/** IMS API 响应结构 */
export interface IMSResponse<T = Record<string, unknown>> {
  RequestId: string
  [key: string]: T | string
}

/** IMS 客户端封装，提供常用 API 的高级方法 */
export interface IMSClient {
  /** 调用任意 IMS API */
  call: <T = Record<string, unknown>>(options: IMSRequestOptions) => Promise<IMSResponse<T>>
  /** 提交媒体制作任务 */
  submitMediaProducingJob: (params: Record<string, unknown>) => Promise<IMSResponse>
  /** 查询媒体制作任务 */
  getMediaProducingJob: (jobId: string) => Promise<IMSResponse>
  /** 查询媒体制作任务列表 */
  listMediaProducingJobs: (params?: Record<string, unknown>) => Promise<IMSResponse>
}

// ─── ACS3 签名工具（基于 Web Crypto API） ─────────────────────────────

const ALGORITHM = 'ACS3-HMAC-SHA256'

/** 将 ArrayBuffer 转为十六进制字符串 */
function bufToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** SHA256 哈希（返回 hex） */
async function sha256(message: string): Promise<string> {
  const encoded = new TextEncoder().encode(message)
  const hash = await crypto.subtle.digest('SHA-256', encoded)
  return bufToHex(hash)
}

/** HMAC-SHA256 签名（返回 hex 字符串） */
async function hmacSha256Hex(key: string, message: string): Promise<string> {
  const enc = new TextEncoder()
  const keyObj = await crypto.subtle.importKey(
    'raw',
    enc.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const signature = await crypto.subtle.sign('HMAC', keyObj, enc.encode(message))
  return bufToHex(signature)
}

/** URI 编码（符合阿里云 V3 签名规范：与 @alicloud/openapi-util 一致）
 *
 * 注意：不编码 ~ 字符（RFC 3986 unreserved character）
 */
function encodeParam(str: string): string {
  return encodeURIComponent(str)
    .replace(/!/g, '%21')
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29')
    .replace(/\*/g, '%2A')
}

/** 构建规范查询字符串
 *
 * 参考官方 SDK 的 getAuthorizationQueryString 实现：
 * - 按 key 排序
 * - 仅编码 value，key 不编码（阿里云 API 参数名均为 ASCII）
 * - undefined/null 值的参数保留 key=（无 value）
 */
function buildCanonicalQueryString(params: Record<string, unknown>): string {
  if (Object.keys(params).length === 0) return ''
  return Object.keys(params)
    .sort()
    .map((k) => {
      const v = params[k]
      if (v === undefined || v === null) {
        return `${k}=`
      }
      return `${k}=${encodeParam(String(v))}`
    })
    .join('&')
}

/** 构建规范头部
 *
 * 参考官方 SDK 的 getAuthorizationHeaders 实现：
 * - 仅签名 x-acs-* / host / content-type 头
 * - key 转小写并排序
 * - value 做 trim
 */
function buildCanonicalHeaders(headers: Record<string, string>): {
  canonicalHeaders: string
  signedHeaders: string
} {
  // 筛选需要签名的 header
  const filtered: Record<string, string[]> = {}
  for (const key of Object.keys(headers)) {
    const lowerKey = key.toLowerCase()
    if (
      lowerKey.startsWith('x-acs-') ||
      lowerKey === 'host' ||
      lowerKey === 'content-type'
    ) {
      const trimmed = (headers[key] || '').trim()
      if (filtered[lowerKey]) {
        filtered[lowerKey].push(trimmed)
      } else {
        filtered[lowerKey] = [trimmed]
      }
    }
  }

  const sortedKeys = Object.keys(filtered).sort()
  const canonicalHeaders = sortedKeys
    .map((k) => `${k}:${filtered[k].sort().join(',')}\n`)
    .join('')
  const signedHeaders = sortedKeys.join(';')
  return { canonicalHeaders, signedHeaders }
}

// ─── 获取配置 ─────────────────────────────────────────────────────────

/** 从 settings-store 获取阿里云配置，若未配置则抛出异常 */
export function getAliyunConfig(): AliyunConfig {
  const { aliyunConfig } = useSettingsStore.getState()
  logger.debug('AliyunConfig', '读取配置', {
    hasAccessKeyId: !!aliyunConfig.accessKeyId,
    accessKeyIdPrefix: aliyunConfig.accessKeyId ? aliyunConfig.accessKeyId.slice(0, 6) + '***' : '(空)',
    hasAccessKeySecret: !!aliyunConfig.accessKeySecret,
    region: aliyunConfig.region,
    ossBucket: aliyunConfig.ossBucket
  })
  if (!aliyunConfig.accessKeyId || !aliyunConfig.accessKeySecret) {
    logger.error('AliyunConfig', '未配置 AccessKey，无法发送请求')
    throw new Error('请先在设置中配置阿里云 AccessKey')
  }
  return aliyunConfig
}

// ─── IMS 客户端（HTTP + ACS3 签名） ──────────────────────────────────

/**
 * 构建 ACS3 签名并调用阿里云 OpenAPI
 *
 * 签名流程参考 @alicloud/openapi-util SDK 的 getAuthorization 方法：
 * 1. 构建规范请求（CanonicalRequest）
 * 2. 构建待签名字符串（StringToSign）
 * 3. 用 AccessKeySecret 直接作为 HMAC 密钥计算签名
 *
 * @see https://help.aliyun.com/document_detail/468937.html
 */
async function callOpenAPI<T = Record<string, unknown>>(
  options: IMSRequestOptions
): Promise<IMSResponse<T>> {
  const config = getAliyunConfig()
  const {
    action,
    version = '2020-11-09',
    params = {},
    method = 'GET',
    endpoint: customEndpoint,
    proxyPath: customProxyPath
  } = options

  const endpoint = customEndpoint || `ice.${config.region}.aliyuncs.com`
  const proxyPath = customProxyPath || '/api/ims'
  const host = endpoint

  console.log(`[API] >>> ${action} (${method}) -> ${endpoint}`)
  logger.debug('OpenAPI', `调用 ${action}`, { version, method, endpoint, params: Object.keys(params) })

  // ── 1. 构建请求参数 ────────────────────────────────────────────
  //
  // ACS3-HMAC-SHA256 (V3) 签名：
  // - Action / Version 仅在 header 中（x-acs-action / x-acs-version）
  // - AccessKeyId 仅在 Authorization header 中
  // - 不需要 V1.0 公共参数（SignatureMethod / SignatureVersion / SignatureNonce / Timestamp / Format）
  // - 业务参数：GET 在 query string，POST 在 form body

  const isoDate = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')

  let requestBody = ''
  let canonicalQueryString = ''
  let headersToSign: Record<string, string>

  if (method === 'GET') {
    // GET: 业务参数全部在 query string
    canonicalQueryString = buildCanonicalQueryString(params)
    headersToSign = {
      host,
      'x-acs-action': action,
      'x-acs-version': version,
      'x-acs-date': isoDate,
      'x-acs-signature-nonce': crypto.randomUUID()
    }
  } else {
    // POST: 业务参数在 form body，query string 为空
    canonicalQueryString = ''
    requestBody = buildCanonicalQueryString(params)
    headersToSign = {
      host,
      'content-type': 'application/x-www-form-urlencoded',
      'x-acs-action': action,
      'x-acs-version': version,
      'x-acs-date': isoDate,
      'x-acs-signature-nonce': crypto.randomUUID()
    }
  }

  // ── 2. 构建规范请求（CanonicalRequest） ─────────────────────────
  const canonicalUri = '/'
  const { canonicalHeaders, signedHeaders } = buildCanonicalHeaders(headersToSign)
  const hashedPayload = await sha256(requestBody)

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    hashedPayload
  ].join('\n')

  // ── 3. 构建待签名字符串（StringToSign） ─────────────────────────
  const hashedCanonicalRequest = await sha256(canonicalRequest)
  const stringToSign = `${ALGORITHM}\n${hashedCanonicalRequest}`

  // ── 4. 计算签名 ──────────────────────────────────────────────────
  //
  // 关键：签名密钥就是 AccessKeySecret 本身，不做 HMAC 推导！
  // 这与 @alicloud/openapi-util SDK 的 signatureMethod 实现一致：
  //   signature = HMAC-SHA256(AccessKeySecret, StringToSign)
  const signature = await hmacSha256Hex(config.accessKeySecret, stringToSign)

  // ── 5. 构建 Authorization 头 ─────────────────────────────────────
  const authorization = `${ALGORITHM} Credential=${config.accessKeyId},SignedHeaders=${signedHeaders},Signature=${signature}`

  // ── 6. 发送请求 ──────────────────────────────────────────────────
  // 使用 Vite proxy 代理请求，避免浏览器禁止设置 host header
  const url =
    method === 'GET'
      ? `${proxyPath}${canonicalQueryString ? `?${canonicalQueryString}` : ''}`
      : proxyPath

  // 实际发送的 headers 中不能包含 host（浏览器 forbidden header）
  // 签名计算中已包含 host，proxy 会自动设置正确的 Host 头转发到目标
  const requestHeaders: Record<string, string> = {
    ...headersToSign,
    Authorization: authorization
  }
  delete requestHeaders['host']

  logger.debug('OpenAPI', `请求详情 ${action}`, {
    method,
    url,
    endpoint,
    headers: { ...requestHeaders, Authorization: '***' },
    bodyLength: requestBody.length
  })
  
  try {
    const response = await axios.request<IMSResponse<T>>({
      url,
      method,
      headers: requestHeaders,
      data: method === 'POST' ? requestBody || undefined : undefined,
      timeout: 30000
    })
  
    console.log(`[API] <<< ${action} OK (RequestId: ${(response.data as Record<string, unknown> | undefined)?.RequestId || 'N/A'})`)
    logger.info('OpenAPI', `${action} 响应`, {
      status: response.status,
      requestId: (response.data as Record<string, unknown> | undefined)?.RequestId
    })

    const data = response.data as IMSResponse<T>

    // 检查 API 错误
    if ('Code' in data && data.Code !== 'success' && data.Code !== '200') {
      const errMsg = (data.Message as string) || '阿里云 API 调用失败'
      logger.error('IMSClient', `${action} 返回业务错误`, { code: data.Code, message: errMsg })
      throw new Error(`[${data.Code}] ${errMsg}`)
    }

    return data
  } catch (error) {
    console.error(`[API] <<< ${action} ERROR:`, error instanceof Error ? error.message : error)
    if (axios.isAxiosError(error)) {
      const errData = error.response?.data
      console.error(`[API] <<< ${action} status: ${error.response?.status}`, errData)
      logger.error('OpenAPI', `${action} 请求失败`, {
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: errData,
        message: error.message
      })
      if (errData && typeof errData === 'object' && 'Message' in errData) {
        throw new Error(
          `[${(errData as Record<string, unknown>).Code || 'Unknown'}] ${(errData as Record<string, unknown>).Message as string}`
        )
      }
      throw new Error(`阿里云 API 请求失败: ${error.message}`)
    }
    logger.error('OpenAPI', `${action} 未知错误`, error)
    throw error
  }
}

/**
 * 获取 IMS（智能媒体服务）客户端实例
 *
 * 由于 @alicloud/ice20201109 SDK 不兼容浏览器环境，
 * 此客户端基于 axios + ACS3-HMAC-SHA256 签名直接调用阿里云 OpenAPI。
 */
export function getIMSClient(): IMSClient {
  return {
    async call<T = Record<string, unknown>>(options: IMSRequestOptions) {
      return callOpenAPI<T>(options)
    },

    async submitMediaProducingJob(params: Record<string, unknown>) {
      return callOpenAPI({
        action: 'SubmitMediaProducingJob',
        method: 'POST',
        params
      })
    },

    async getMediaProducingJob(jobId: string) {
      return callOpenAPI({
        action: 'GetMediaProducingJob',
        params: { JobId: jobId }
      })
    },

    async listMediaProducingJobs(params: Record<string, unknown> = {}) {
      return callOpenAPI({
        action: 'ListMediaProducingJobs',
        params
      })
    }
  }
}

/**
 * 获取 VOD（视频点播）客户端实例
 *
 * 通过 /api/vod 代理路由，调用 VOD OpenAPI。
 * VOD API 版本默认 2017-03-21。
 */
export function getVodClient(): IMSClient {
  const vodEndpoint = 'vod.cn-shanghai.aliyuncs.com'
  return {
    async call<T = Record<string, unknown>>(options: IMSRequestOptions) {
      return callOpenAPI<T>({
        ...options,
        version: options.version || '2017-03-21',
        endpoint: vodEndpoint,
        proxyPath: '/api/vod'
      })
    },

    async submitMediaProducingJob() {
      throw new Error('VOD 客户端不支持 submitMediaProducingJob')
    },

    async getMediaProducingJob() {
      throw new Error('VOD 客户端不支持 getMediaProducingJob')
    },

    async listMediaProducingJobs() {
      throw new Error('VOD 客户端不支持 listMediaProducingJobs')
    }
  }
}
