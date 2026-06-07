export interface EditingTemplate {
  id?: string
  name: string
  description?: string
  titleConfig: {
    enabled: boolean
    text: string
    fontFamily: string
    fontSize: number
    color: string
    position: 'top' | 'bottom' | 'center'
    yPosition: number
    animation: 'none' | 'fade' | 'slide' | 'typewriter'
    duration: number
  }
  subtitleConfig: {
    enabled: boolean
    fontFamily: string
    fontSize: number
    color: string
    bgColor: string
    position: 'bottom' | 'top'
    yPosition: number
    style: 'default' | 'outline' | 'shadow' | 'box'
  }
  illustrationConfig: {
    enabled: boolean
    triggerInterval: number
    duration: number
    position: 'right' | 'left' | 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left'
    size: number
    animation: 'none' | 'fade' | 'slide' | 'zoom'
    source: 'library' | 'ai' | 'auto'
    aiStyle?: string
  }
  bgmConfig: {
    enabled: boolean
    mediaId?: string
    mediaName?: string
    bgmAssetId?: string   // 素材库BGM的asset ID
    volume: number
    fadeIn: number
    fadeOut: number
    loop: boolean
  }
  sfxConfig: {
    enabled: boolean
    transitionSound: boolean
    volume: number
  }
  voiceConfig: {
    volume: number
    noiseReduction: boolean
  }
  outputConfig: {
    resolution: '1080p' | '720p' | '4k'
    format: 'mp4' | 'mov'
    quality: 'high' | 'medium' | 'low'
  }
  createdAt?: string
  updatedAt?: string
}

export const DEFAULT_TEMPLATE: EditingTemplate = {
  name: '',
  titleConfig: {
    enabled: true,
    text: '',
    fontFamily: '思源黑体',
    fontSize: 36,
    color: '#ffffff',
    position: 'top',
    yPosition: 5,
    animation: 'fade',
    duration: 5
  },
  subtitleConfig: {
    enabled: true,
    fontFamily: '思源黑体',
    fontSize: 30,
    color: '#ffffff',
    bgColor: 'rgba(0,0,0,0.6)',
    position: 'bottom',
    yPosition: 75,
    style: 'box'
  },
  illustrationConfig: {
    enabled: true,
    triggerInterval: 15,
    duration: 4,
    position: 'right',
    size: 30,
    animation: 'fade',
    source: 'auto'
  },
  bgmConfig: {
    enabled: true,
    volume: 30,
    fadeIn: 2,
    fadeOut: 3,
    loop: true
  },
  sfxConfig: {
    enabled: false,
    transitionSound: true,
    volume: 50
  },
  voiceConfig: {
    volume: 100,
    noiseReduction: false
  },
  outputConfig: {
    resolution: '1080p',
    format: 'mp4',
    quality: 'high'
  }
}

export const FONT_OPTIONS = [
  { value: '思源黑体', label: '思源黑体' },
  { value: '思源宋体', label: '思源宋体' },
  { value: '阿里巴巴普惠体', label: '阿里巴巴普惠体' },
  { value: '站酷快乐体', label: '站酷快乐体' },
  { value: '微软雅黑', label: '微软雅黑' },
  { value: '苹方', label: '苹方' }
]

/** ASR 字幕片段（re-export from ims for convenience） */
export interface SubtitleSegment {
  /** 识别的文本 */
  text: string
  /** 开始时间（毫秒） */
  startTime: number
  /** 结束时间（毫秒） */
  endTime: number
}

export const AI_STYLE_OPTIONS = [
  { value: 'anime', label: '二次元动漫' },
  { value: 'realistic', label: '写实风格' },
  { value: 'watercolor', label: '水彩画风' },
  { value: 'sketch', label: '素描线稿' },
  { value: 'pixel', label: '像素风格' },
  { value: 'oil-painting', label: '油画风格' }
]
