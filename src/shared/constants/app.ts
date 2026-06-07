export const APP_NAME = 'BatchCut'
export const APP_ID = 'com.batchcut.app'

export const TASK_TYPES = ['trim', 'watermark', 'transcode', 'subtitle', 'digital_avatar'] as const
export type TaskType = (typeof TASK_TYPES)[number]

export const TASK_STATUSES = ['queued', 'processing', 'completed', 'failed', 'cancelled'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export const VIDEO_EXTENSIONS = [
  'mp4',
  'avi',
  'mov',
  'mkv',
  'flv',
  'wmv',
  'webm',
  'm4v',
  'mpg',
  'mpeg',
  '3gp',
  'ts'
] as const

export const AVATAR_GENERATION_STATUSES = ['pending', 'tts_processing', 'video_processing', 'completed', 'failed'] as const
export const LIGHTX2V_BASE_URL = 'https://x2v.light-ai.top'

export const DEFAULT_POLLING_INTERVALS: Record<string, number> = {
  queued: 10000,
  processing: 3000,
  finishing: 1000
}
