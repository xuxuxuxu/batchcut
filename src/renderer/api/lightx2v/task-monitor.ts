/**
 * LightX2V 任务状态监控模块
 *
 * 轮询任务状态直到完成或失败。
 */

import { lightx2vClient } from './client'
import { logger } from '@renderer/utils/logger'

// ─── 类型定义 ────────────────────────────────────────────────────────────

export interface PollOptions {
  /** 轮询间隔 ms，默认 5000 */
  interval?: number
  /** 最大尝试次数，默认 180（15分钟） */
  maxAttempts?: number
  /** 进度回调，用于通知 UI 当前状态 */
  onProgress?: (status: string, attempt: number) => void
}

interface TaskQueryResponse {
  task_id: string
  status: string
  [key: string]: unknown
}

// ─── 工具函数 ─────────────────────────────────────────────────────────────

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// ─── API 调用 ─────────────────────────────────────────────────────────────

/**
 * 轮询任务状态直到任务完成或失败
 *
 * @param taskId 任务 ID
 * @param options 轮询配置
 * @returns 最终任务状态：'SUCCEED' 或 'FAILED'
 */
export async function pollTaskStatus(
  taskId: string,
  options?: PollOptions
): Promise<'SUCCEED' | 'FAILED'> {
  const { interval = 5000, maxAttempts = 180, onProgress } = options || {}

  if (!taskId) {
    throw new Error('taskId 不能为空')
  }

  logger.info('LightX2V-Monitor', '开始轮询任务状态', {
    taskId,
    interval,
    maxAttempts,
    maxWaitMinutes: (interval * maxAttempts) / 60000
  })

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await lightx2vClient.get<TaskQueryResponse[]>('/api/v1/task/query', {
        params: { task_ids: taskId }
      })

      const tasks = response.data
      const task = Array.isArray(tasks) ? tasks[0] : tasks

      if (!task) {
        logger.warn('LightX2V-Monitor', '查询任务返回空结果', { taskId, attempt })
        onProgress?.('UNKNOWN', attempt)
        await delay(interval)
        continue
      }

      const status = task.status || 'UNKNOWN'

      logger.debug('LightX2V-Monitor', `任务状态: ${status}`, {
        taskId,
        attempt,
        status
      })

      onProgress?.(status, attempt)

      // 终态判断
      if (status === 'SUCCEED') {
        logger.info('LightX2V-Monitor', '任务完成', {
          taskId,
          totalAttempts: attempt,
          elapsedSeconds: (attempt * interval) / 1000
        })
        return 'SUCCEED'
      }

      if (status === 'FAILED' || status === 'ERROR' || status === 'CANCELLED') {
        logger.error('LightX2V-Monitor', '任务失败', {
          taskId,
          status,
          attempt
        })
        return 'FAILED'
      }

      // 非终态，继续等待
      await delay(interval)
    } catch (error) {
      const message = error instanceof Error ? error.message : '未知错误'
      logger.warn('LightX2V-Monitor', `轮询请求失败 (attempt ${attempt})`, {
        taskId,
        error: message
      })

      // 网络错误不立即失败，继续重试
      onProgress?.('QUERY_ERROR', attempt)
      await delay(interval)
    }
  }

  // 超时
  logger.error('LightX2V-Monitor', '任务轮询超时', {
    taskId,
    maxAttempts,
    totalWaitSeconds: (maxAttempts * interval) / 1000
  })
  throw new Error(
    `任务超时：已等待 ${(maxAttempts * interval) / 60000} 分钟，任务仍未完成 (taskId: ${taskId})`
  )
}
