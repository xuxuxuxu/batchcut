/**
 * 阿里云服务连接测试
 *
 * 验证 IMS 和通义万相的认证配置是否有效。
 */

import { getIMSClient } from './client'
import { getAliyunConfig } from './client'
import axios from 'axios'
import { useSettingsStore } from '@renderer/stores/settings-store'
import { logger } from '@renderer/utils/logger'

// ─── IMS 连接测试 ────────────────────────────────────────────────────

/**
 * 测试阿里云 AK/SK 是否有效
 *
 * 调用 ListMediaProducingJobs 接口验证认证是否通过。
 * 如果返回权限/签名类错误说明认证失败，其他错误（如缺参数）也视为连接成功（说明认证通过）。
 */
export async function testIMSConnection(): Promise<{ success: boolean; message: string }> {
  logger.info('TestConnection', '开始测试 IMS 连接...')
  try {
    const config = getAliyunConfig()

    if (!config.accessKeyId || !config.accessKeySecret) {
      logger.warn('TestConnection', 'AccessKey 未填写')
      return { success: false, message: '请先填写 AccessKey ID 和 AccessKey Secret' }
    }

    if (!config.region) {
      logger.warn('TestConnection', 'Region 未填写')
      return { success: false, message: '请先选择 Region' }
    }

    logger.debug('TestConnection', '使用配置', {
      region: config.region,
      accessKeyId: config.accessKeyId.slice(0, 6) + '***',
      ossBucket: config.ossBucket
    })

    const client = getIMSClient()

    logger.info('TestConnection', '发送请求到 IMS API (ListMediaBasicInfos)...')

    // 调用一个轻量级接口来验证认证
    // ListMediaBasicInfos 不需要必填参数，直接返回 200 表示认证成功
    const response = await client.call({
      action: 'ListMediaBasicInfos',
      params: {
        PageSize: 1,
        PageNo: 1
      }
    })

    logger.info('TestConnection', 'IMS 连接成功', { requestId: response.RequestId })
    return { success: true, message: 'IMS 连接成功' }
  } catch (error) {
    logger.error('TestConnection', 'IMS 连接失败', error)
    if (error instanceof Error) {
      const msg = error.message

      // 认证/签名类错误 → 连接失败
      if (msg.includes('InvalidAccessKeyId') || msg.includes('InvalidAccessKeySecret')) {
        return { success: false, message: 'AccessKey 无效，请检查 ID 和 Secret 是否正确' }
      }
      if (msg.includes('SignatureDoesNotMatch') || msg.includes('Signature')) {
        return { success: false, message: '签名验证失败，请检查 AccessKey Secret 是否正确' }
      }
      if (msg.includes('Forbidden') || msg.includes('AccessDenied') || msg.includes('Forbidden.RAM')) {
        return { success: false, message: '权限不足，请检查 AccessKey 是否有 IMS 相关权限（需 AliyunICEFullAccess）' }
      }
      if (msg.includes('InvalidAK')) {
        return { success: false, message: 'AccessKey 无效，请检查是否正确' }
      }

      // 参数错误 / 资源不存在 → 认证已通过，连接成功
      if (msg.includes('MissingParameter') || msg.includes('InvalidParameter')) {
        return { success: true, message: 'IMS 连接成功（认证通过）' }
      }

      // 网络错误
      if (msg.includes('NetworkError') || msg.includes('timeout') || msg.includes('网络') || msg.includes('Network Error')) {
        return { success: false, message: '网络连接失败，请检查网络设置' }
      }

      // 其他错误，如果是 4xx 错误（非认证类），通常意味着连接成功
      // 如果是 [InvalidParameter] 或 [MissingParameter] 等业务错误
      if (/^\[.*\]/.test(msg) && !msg.includes('Signature') && !msg.includes('AccessKey') && !msg.includes('Forbidden') && !msg.includes('AccessDenied')) {
        return { success: true, message: 'IMS 连接成功（认证通过）' }
      }

      return { success: false, message: `连接失败: ${msg}` }
    }

    return { success: false, message: '连接失败: 未知错误' }
  }
}

// ─── 通义万相连接测试 ────────────────────────────────────────────────

/**
 * 测试通义万相 API Key 是否有效
 *
 * 调用 DashScope 的一个轻量接口验证 API Key 有效性。
 * 使用查询任务接口（传入无效 ID 不会产生费用，仅验证认证）。
 */
export async function testWanxiangConnection(): Promise<{ success: boolean; message: string }> {
  logger.info('TestConnection', '开始测试通义万相连接...')
  const { wanxiangConfig } = useSettingsStore.getState()

  if (!wanxiangConfig.apiKey) {
    logger.warn('TestConnection', '通义万相 API Key 未填写')
    return { success: false, message: '请先填写 API Key' }
  }

  logger.debug('TestConnection', '使用配置', {
    apiKeyPrefix: wanxiangConfig.apiKey.slice(0, 6) + '***'
  })

  try {
    // DashScope 不支持 CORS，开发环境通过 Vite proxy 转发
    const dashScopeBase = import.meta.env.DEV
      ? '/api/dashscope'
      : 'https://dashscope.aliyuncs.com'

    logger.info('TestConnection', '发送请求到通义万相 API...', { base: dashScopeBase })

    // 使用 DashScope 查询接口验证 API Key
    // 传入一个不存在的任务 ID，仅验证认证是否通过
    const response = await axios.get(`${dashScopeBase}/api/v1/tasks/test-connection-probe`, {
      headers: {
        Authorization: `Bearer ${wanxiangConfig.apiKey}`
      },
      timeout: 15000,
      validateStatus: () => true // 不抛出 HTTP 错误，我们自己处理
    })

    const status = response.status
    const data = response.data as Record<string, unknown> | undefined

    logger.info('TestConnection', '通义万相响应', { status, code: data?.code })

    // 401 = API Key 无效
    if (status === 401 || status === 403) {
      return { success: false, message: 'API Key 无效或已过期，请检查后重试' }
    }

    // 400 / 404 = 认证通过但参数错误（任务 ID 不存在），说明 Key 有效
    if (status === 400 || status === 404) {
      return { success: true, message: '通义万相 API 连接成功' }
    }

    // 200 = 正常响应（不太可能，但也算成功）
    if (status === 200) {
      return { success: true, message: '通义万相 API 连接成功' }
    }

    // 其他状态码
    const code = (data?.code as string) || ''
    const message = (data?.message as string) || ''
    if (code === 'InvalidApiKey' || code === 'Unauthorized') {
      return { success: false, message: 'API Key 无效或已过期' }
    }

    return { success: false, message: `连接异常: HTTP ${status} ${message}` }
  } catch (error) {
    logger.error('TestConnection', '通义万相连接失败', error)
    if (error instanceof Error) {
      if (error.message.includes('Network Error') || error.message.includes('timeout')) {
        return { success: false, message: '网络连接失败，请检查网络设置' }
      }
      return { success: false, message: `连接失败: ${error.message}` }
    }
    return { success: false, message: '连接失败: 未知错误' }
  }
}
