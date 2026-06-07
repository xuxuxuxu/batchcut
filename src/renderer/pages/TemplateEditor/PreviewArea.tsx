import { useState, useRef, useEffect, type CSSProperties } from 'react'
import { Button, Upload, Progress } from 'antd'
import type { RcFile } from 'antd/es/upload'
import { InboxOutlined, SaveOutlined, EyeOutlined, AudioOutlined, PlayCircleOutlined } from '@ant-design/icons'
import type { EditingTemplate } from '@renderer/types/template'
import { themeToken } from '@renderer/styles/theme'
import { logger } from '@renderer/utils/logger'

/** 预览合成状态 */
export interface PreviewComposeState {
  /** 是否正在合成 */
  composing: boolean
  /** 合成进度 0-100 */
  progress: number
  /** 进度消息 */
  message: string
  /** 合成后的视频 URL */
  composedVideoUrl: string | null
}

export const INITIAL_PREVIEW_STATE: PreviewComposeState = {
  composing: false,
  progress: 0,
  message: '',
  composedVideoUrl: null
}

interface PreviewAreaProps {
  template: EditingTemplate
  onSave: () => void
  onPreview: () => void
  onRecognizeSubtitles?: () => void
  asrLoading?: boolean
  onVideoFileChange?: (file: File | null) => void
  /** 预览合成状态 */
  previewState?: PreviewComposeState
}

/** 计算插图占位框的位置 */
function getIllustrationStyle(
  position: EditingTemplate['illustrationConfig']['position'],
  size: number
): CSSProperties {
  // size 作为高度百分比，插图占据视频区域的下半部分
  const heightPercent = `${size}%`
  const base: CSSProperties = {
    position: 'absolute',
    left: 0,
    right: 0,
    height: heightPercent,
    background: `${themeToken.colors.accentWarning}33`,
    border: `1.5px dashed ${themeToken.colors.accentWarning}`,
    borderRadius: 6,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: themeToken.colors.accentWarning,
    fontSize: 13,
    fontWeight: 500,
    transition: 'all 0.3s',
    zIndex: 2
  }

  switch (position) {
    case 'bottom-right':
    case 'bottom-left':
      return { ...base, bottom: 0 }
    case 'top-right':
    case 'top-left':
      return { ...base, top: 0 }
    case 'right':
    case 'left':
      return { ...base, bottom: 0 }
    default:
      return { ...base, bottom: 0 }
  }
}

export function PreviewArea({ template, onSave, onPreview, onRecognizeSubtitles, asrLoading, onVideoFileChange, previewState }: PreviewAreaProps) {
  const { titleConfig, subtitleConfig, illustrationConfig } = template
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null)
  const [videoAspect, setVideoAspect] = useState<'landscape' | 'portrait'>('portrait')
  const videoRef = useRef<HTMLVideoElement>(null)

  const isComposing = previewState?.composing ?? false
  const composeProgress = previewState?.progress ?? 0
  const composeMessage = previewState?.message ?? ''
  const composedVideoUrl = previewState?.composedVideoUrl ?? null

  // 组件卸载时释放 object URL
  useEffect(() => {
    return () => {
      if (previewVideoUrl) {
        logger.info('PreviewArea', '组件卸载，释放预览URL', { url: previewVideoUrl })
        URL.revokeObjectURL(previewVideoUrl)
      }
    }
  }, [previewVideoUrl])

  const handleVideoUpload = (file: RcFile): false => {
    logger.info('PreviewArea', '用户选择预览视频', {
      name: file.name,
      size: file.size,
      type: file.type
    })

    // 释放之前的 URL
    if (previewVideoUrl) {
      logger.info('PreviewArea', '释放旧的预览URL', { url: previewVideoUrl })
      URL.revokeObjectURL(previewVideoUrl)
    }

    const videoUrl = URL.createObjectURL(file)
    logger.info('PreviewArea', '创建预览URL成功', { url: videoUrl })
    setPreviewVideoUrl(videoUrl)
    onVideoFileChange?.(file)

    return false // 阻止 Upload 组件的默认上传行为
  }

  const handleVideoLoaded = (): void => {
    const w = videoRef.current?.videoWidth || 0
    const h = videoRef.current?.videoHeight || 0
    const aspect = w >= h ? 'landscape' : 'portrait'
    setVideoAspect(aspect)
    logger.info('PreviewArea', '视频加载完成（canplay）', {
      duration: videoRef.current?.duration,
      videoWidth: w,
      videoHeight: h,
      aspect
    })
  }

  const handleVideoError = (): void => {
    const error = videoRef.current?.error
    logger.error('PreviewArea', '视频加载失败', {
      code: error?.code,
      message: error?.message
    })
  }

  return (
    <div style={styles.wrapper}>
      {/* 上传区域 */}
      <div style={styles.uploadRow}>
        <Upload
          showUploadList={false}
          accept="video/*"
          beforeUpload={handleVideoUpload}
        >
          <Button icon={<InboxOutlined />} style={styles.uploadBtn}>
            上传预览视频
          </Button>
        </Upload>
      </div>

      {/* 视频预览区域 - 左右并排 */}
      <div style={styles.videoRow}>
        {/* 左侧：原视频播放器 */}
        <div style={styles.originalVideoPanel}>
        <div style={{
          ...styles.videoArea,
          aspectRatio: videoAspect === 'portrait' ? '9 / 16' : '16 / 9'
        }}>
          {/* 原始视频播放层 - 始终只播放用户上传的原始视频 */}
          {previewVideoUrl && (
            <video
              ref={videoRef}
              src={previewVideoUrl}
              controls
              muted
              onCanPlay={handleVideoLoaded}
              onError={handleVideoError}
              style={styles.videoElement}
            />
          )}

          {/* 标题占位 */}
          {titleConfig.enabled && (
            <div
              style={{
                ...styles.titleOverlay,
                top: `${titleConfig.yPosition}%`,
                color: titleConfig.color,
                fontSize: Math.max(10, Math.round(titleConfig.fontSize * 0.4)),
                fontFamily: titleConfig.fontFamily
              }}
            >
              {titleConfig.text || '标题文本'}
              <span style={styles.overlayTag}>
                标题 · {titleConfig.animation === 'none' ? '无动效' : titleConfig.animation === 'fade' ? '淡入' : titleConfig.animation === 'slide' ? '滑动' : '打字机'}
              </span>
            </div>
          )}

          {/* 字幕占位 - 使用 yPosition */}
          {subtitleConfig.enabled && (
            <div
              style={{
                ...styles.subtitleOverlay,
                top: `${subtitleConfig.yPosition}%`,
                backgroundColor: subtitleConfig.bgColor,
                color: subtitleConfig.color,
                fontSize: Math.max(10, Math.round(subtitleConfig.fontSize * 0.4)),
                fontFamily: subtitleConfig.fontFamily
              }}
            >
              字幕文本示例
              <span style={styles.overlayTag}>
                字幕 · {subtitleConfig.style === 'default' ? '默认' : subtitleConfig.style === 'outline' ? '描边' : subtitleConfig.style === 'shadow' ? '阴影' : '底框'}
              </span>
            </div>
          )}

          {/* 插图占位 */}
          {illustrationConfig.enabled && (
            <div style={getIllustrationStyle(illustrationConfig.position, illustrationConfig.size)}>
              插图
            </div>
          )}

          {/* 中央提示（无视频时显示） */}
          {!previewVideoUrl && !isComposing && (
            <div style={styles.centerHint}>
              <InboxOutlined style={{ fontSize: 32, color: themeToken.colors.textTertiary, marginBottom: 8 }} />
              <div style={{ color: themeToken.colors.textTertiary, fontSize: 13 }}>
                上传视频以预览实际效果
              </div>
            </div>
          )}

        </div>
        </div>

        {/* 右侧：合成预览 */}
        <div style={styles.composePreviewPanel}>
        <div style={styles.composePreviewHeader}>
          <PlayCircleOutlined style={{ fontSize: 14, color: themeToken.colors.accentPrimary }} />
          <span>合成预览</span>
        </div>
        <div style={styles.composeVideoArea}>
          {/* 合成中：显示进度 */}
          {isComposing && (
            <div style={styles.composeProgressContent}>
              <Progress
                type="circle"
                percent={composeProgress}
                size={64}
                strokeColor={themeToken.colors.accentPrimary}
                format={(percent) => `${percent}%`}
              />
              <div style={{ color: themeToken.colors.textPrimary, fontSize: 12, marginTop: 8, textAlign: 'center' }}>
                {composeMessage || '合成中...'}
              </div>
            </div>
          )}

          {/* 合成完成：播放合成视频 */}
          {composedVideoUrl && !isComposing && (
            <video
              src={composedVideoUrl}
              controls
              autoPlay
              style={styles.composeVideoElement}
            />
          )}

          {/* 默认状态：占位提示 */}
          {!isComposing && !composedVideoUrl && (
            <div style={styles.composePlaceholder}>
              <PlayCircleOutlined style={{ fontSize: 24, color: themeToken.colors.textTertiary, marginBottom: 6 }} />
              <div style={{ color: themeToken.colors.textTertiary, fontSize: 12 }}>
                合成视频将在此播放
              </div>
            </div>
          )}
        </div>
        </div>
      </div>

      {/* 操作按钮 */}
      <div style={styles.actions}>
        <Button
          type="primary"
          icon={<SaveOutlined />}
          onClick={onSave}
          size="large"
          style={styles.saveBtn}
        >
          保存模板
        </Button>
        <Button
          icon={<EyeOutlined />}
          onClick={onPreview}
          size="large"
          style={styles.previewBtn}
          loading={isComposing}
          disabled={isComposing || !previewVideoUrl}
        >
          {isComposing ? `合成中 ${composeProgress}%` : '预览效果'}
        </Button>
        {previewVideoUrl && (
          <Button
            icon={<AudioOutlined />}
            onClick={onRecognizeSubtitles}
            loading={asrLoading}
            size="large"
            style={styles.previewBtn}
          >
            识别字幕
          </Button>
        )}
      </div>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  wrapper: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    gap: 16
  },
  uploadRow: {
    display: 'flex',
    justifyContent: 'flex-end'
  },
  uploadBtn: {
    background: themeToken.colors.bgTertiary,
    borderColor: themeToken.colors.borderBase,
    color: themeToken.colors.textSecondary
  },
  videoRow: {
    flex: 1,
    display: 'flex',
    flexDirection: 'row',
    gap: 16,
    minHeight: 0
  },
  originalVideoPanel: {
    flex: 1,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 0
  },
  videoArea: {
    position: 'relative' as const,
    height: '100%',
    aspectRatio: '9 / 16',
    maxWidth: '100%',
    maxHeight: '100%',
    background: themeToken.colors.bgTertiary,
    borderRadius: themeToken.borderRadius,
    border: `1px solid ${themeToken.colors.borderBase}`,
    overflow: 'hidden'
  },
  videoElement: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    objectFit: 'contain' as const,
    zIndex: 0
  },
  titleOverlay: {
    position: 'absolute' as const,
    left: 0,
    right: 0,
    padding: '8px 16px',
    fontWeight: 600,
    textAlign: 'center' as const,
    background: 'rgba(0,0,0,0.3)',
    zIndex: 2,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8
  },
  subtitleOverlay: {
    position: 'absolute' as const,
    left: 0,
    right: 0,
    padding: '6px 16px',
    textAlign: 'center' as const,
    fontSize: 14,
    zIndex: 2,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8
  },
  overlayTag: {
    fontSize: 10,
    opacity: 0.6,
    background: 'rgba(255,255,255,0.15)',
    padding: '1px 6px',
    borderRadius: 3
  },
  centerHint: {
    position: 'absolute' as const,
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    zIndex: 1,
    pointerEvents: 'none'
  },
  composePreviewPanel: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 8,
    minHeight: 0
  },
  composePreviewHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 13,
    fontWeight: 500,
    color: themeToken.colors.textSecondary
  },
  composeVideoArea: {
    flex: 1,
    minHeight: 0,
    aspectRatio: '9 / 16',
    maxWidth: '100%',
    background: themeToken.colors.bgTertiary,
    borderRadius: themeToken.borderRadius,
    border: `1.5px dashed ${themeToken.colors.borderBase}`,
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  composeProgressContent: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%',
    background: 'rgba(0, 0, 0, 0.5)'
  },
  composePlaceholder: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    pointerEvents: 'none'
  },
  composeVideoElement: {
    width: '100%',
    height: '100%',
    objectFit: 'contain' as const
  },
  actions: {
    display: 'flex',
    justifyContent: 'center',
    gap: 16,
    paddingTop: 8
  },
  saveBtn: {
    minWidth: 140
  },
  previewBtn: {
    minWidth: 140,
    background: themeToken.colors.bgTertiary,
    borderColor: themeToken.colors.borderBase,
    color: themeToken.colors.textSecondary
  }
}
