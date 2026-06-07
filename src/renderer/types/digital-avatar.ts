// 生成模型类型
export type GenerationModel = 'SekoTalk' | 'SekoTalk-V2.7'

// 音色配置
export interface VoiceConfig {
  speakerId: string               // 如 "spk_68bfeef0_632_260408224207_siqemt"
  speakerName: string             // 如 "阿雅分享三餐的音色"
  style: string                   // 如 "正常"
  speed: number                   // 1.0-2.0
  volume: number                  // -50 to 100
  pitch: number                   // -12 to 12
  language: 'ZH_CN' | 'EN_US'
}

// 模特（数字人角色）
export interface AvatarModel {
  id: string
  name: string                    // 如 "1号模特"
  description?: string
  imageUrl: string                // 人物图片CDN URL
  imageBase64Cache?: string       // 缓存的base64（避免重复下载）
  voiceConfig: VoiceConfig        // 音色配置
  generationModel: GenerationModel
  defaultPrompt: string           // 默认提示词
  createdAt: string
  updatedAt: string
}

// 数字人视频生成任务
export interface AvatarGenerationTask {
  id: string
  modelId: string                 // 关联的模特ID
  text: string                    // 播报文本
  status: 'pending' | 'tts_processing' | 'video_processing' | 'completed' | 'failed'
  remoteTaskId?: string           // LightX2V 任务ID
  resultVideoUrl?: string         // 生成的视频CDN URL
  error?: string
  createdAt: string
  completedAt?: string
}

// 数字人任务状态类型
export type AvatarTaskStatus = AvatarGenerationTask['status']

// 默认音色配置
export const DEFAULT_VOICE_CONFIG: VoiceConfig = {
  speakerId: 'spk_68bfeef0_632_260408224207_siqemt',
  speakerName: '阿雅分享三餐的音色',
  style: '正常',
  speed: 1.3,
  volume: -4,
  pitch: 0,
  language: 'ZH_CN'
}

// 预置模特 - 1号模特
export const PRESET_MODEL_1: AvatarModel = {
  id: 'preset-model-1',
  name: '1号模特 - 阿雅',
  imageUrl: 'https://cdn.x2v.light-ai.top/lightx2v_data/bae98335-bf33-4278-aeb2-a8e6c6e0ade4-input_image.png',
  voiceConfig: DEFAULT_VOICE_CONFIG,
  generationModel: 'SekoTalk',
  defaultPrompt: '让角色根据音频内容自然说话',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
}
