import type { TaskType, TaskStatus } from '@shared/constants/app'
export type { TaskType, TaskStatus }

export interface TaskFile {
  id: string
  name: string
  path: string
  size: number
  status: FileStatus
  progress: number
  error?: string
  outputUrl?: string
}

export type FileStatus = 'pending' | 'processing' | 'completed' | 'failed'

export interface Task {
  id: string
  name: string
  type: TaskType
  status: TaskStatus
  progress: number
  files: TaskFile[]
  config: TaskConfig
  outputDir: string
  createdAt: string
  updatedAt: string
  completedAt?: string
  error?: string
}

export type TaskConfig = TrimConfig | WatermarkConfig | TranscodeConfig | SubtitleConfig | DigitalAvatarConfig

export interface TrimConfig {
  type: 'trim'
  segments: Array<{ start: number; end: number }>
}

export interface WatermarkConfig {
  type: 'watermark'
  imagePath: string
  position: 'top-left' | 'top-center' | 'top-right' | 'center-left' | 'center' | 'center-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'
  opacity: number
}

export interface TranscodeConfig {
  type: 'transcode'
  format: string
  resolution: string
  bitrate: string
  codec: string
}

export interface SubtitleConfig {
  type: 'subtitle'
  subtitlePath: string
  fontSize: number
  position: 'top' | 'bottom'
}

export interface DigitalAvatarConfig {
  type: 'digital_avatar'
  modelId: string           // 关联的模特ID
  text: string              // 播报文本
  prompt?: string           // 生成提示词
}

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  trim: '裁剪截取',
  watermark: '添加水印',
  transcode: '转码转换',
  subtitle: '添加字幕',
  digital_avatar: '数字人视频'
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  queued: '排队中',
  processing: '处理中',
  completed: '已完成',
  failed: '失败',
  cancelled: '已取消'
}

export const TASK_STATUS_COLORS: Record<TaskStatus, string> = {
  queued: '#faad14',
  processing: '#1890ff',
  completed: '#52c41a',
  failed: '#ff4d4f',
  cancelled: '#8c8c8c'
}
