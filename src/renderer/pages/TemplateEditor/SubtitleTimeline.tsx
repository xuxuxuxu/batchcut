import { useMemo } from 'react'
import type { CSSProperties } from 'react'
import { Spin } from 'antd'
import { LoadingOutlined } from '@ant-design/icons'
import type { SubtitleSegment } from '@renderer/types/template'
import type { EditingTemplate } from '@renderer/types/template'
import { themeToken } from '@renderer/styles/theme'
import { analyzeIllustrationSlots } from '@renderer/api/aliyun/workflow'
import { useAssetStore } from '@renderer/stores/asset-store'

interface SubtitleTimelineProps {
  subtitles: SubtitleSegment[]
  loading?: boolean
  illustrationConfig?: EditingTemplate['illustrationConfig']
}

interface AnnotationInfo {
  type: 'library' | 'ai'
  assetName?: string
  thumbnail?: string
  style?: string
}

/** 毫秒转 MM:SS 格式 */
function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`
}

export function SubtitleTimeline({ subtitles, loading, illustrationConfig }: SubtitleTimelineProps) {
  const matchAssetsByKeywords = useAssetStore((s) => s.matchAssetsByKeywords)

  // 计算每个字幕行的插图触发信息
  const subtitleAnnotations = useMemo(() => {
    if (!illustrationConfig?.enabled || subtitles.length === 0) return []

    const slots = analyzeIllustrationSlots(subtitles, illustrationConfig.triggerInterval)

    return subtitles.map((sub): AnnotationInfo | null => {
      const midTime = (sub.startTime + sub.endTime) / 2
      const matchedSlot = slots.find((slot) => Math.abs(slot.insertTime - midTime) < 5000)

      if (!matchedSlot) return null

      // AI 模式：直接显示 AI 标签
      if (illustrationConfig.source === 'ai') {
        return { type: 'ai', style: illustrationConfig.aiStyle || '默认' }
      }

      // library 或 auto: 先尝试匹配素材库
      const matched = matchAssetsByKeywords(matchedSlot.keywords, 'image')
      if (matched.length > 0) {
        return {
          type: 'library',
          assetName: matched[0].name,
          thumbnail: matched[0].thumbnail || matched[0].url
        }
      }

      // auto 模式下无匹配则 AI 补充
      if (illustrationConfig.source === 'auto') {
        return { type: 'ai', style: illustrationConfig.aiStyle || '默认' }
      }

      // library 模式无匹配则不显示
      return null
    })
  }, [subtitles, illustrationConfig, matchAssetsByKeywords])

  // Loading 状态
  if (loading) {
    return (
      <div style={styles.wrapper}>
        <div style={styles.loadingContainer}>
          <Spin indicator={<LoadingOutlined style={{ fontSize: 20, color: themeToken.colors.accentPrimary }} />} />
          <span style={styles.loadingText}>正在识别字幕...</span>
        </div>
      </div>
    )
  }

  // 空状态
  if (subtitles.length === 0) {
    return (
      <div style={styles.wrapper}>
        <div style={styles.emptyState}>
          <span style={styles.emptyText}>暂无字幕数据</span>
          <span style={styles.emptyHint}>上传视频后点击"识别字幕"按钮</span>
        </div>
      </div>
    )
  }

  // 字幕列表
  return (
    <div style={styles.wrapper}>
      <div style={styles.header}>
        <span style={styles.headerTitle}>字幕时间轴</span>
        <span style={styles.headerCount}>{subtitles.length} 条</span>
      </div>
      <div style={styles.list}>
        {subtitles.map((sub, index) => {
          const annotation = subtitleAnnotations[index] || null
          return (
            <div key={index} style={styles.item}>
              <div style={styles.itemLeft}>
                <span style={styles.timeRange}>
                  [{formatTime(sub.startTime)}-{formatTime(sub.endTime)}]
                </span>
                <span style={styles.text}>{sub.text}</span>
              </div>
              {annotation && (
                <div style={styles.itemRight}>
                  {annotation.type === 'library' ? (
                    <div style={styles.tagLibrary}>
                      <span style={styles.tagLabel}>📷 素材库</span>
                      {annotation.assetName && (
                        <span style={styles.tagDetail}>{annotation.assetName}</span>
                      )}
                    </div>
                  ) : (
                    <div style={styles.tagAi}>
                      <span style={styles.tagLabel}>🎨 AI生成</span>
                      {annotation.style && (
                        <span style={styles.tagDetail}>{annotation.style}</span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  wrapper: {
    background: themeToken.colors.bgTertiary,
    borderRadius: themeToken.borderRadius,
    border: `1px solid ${themeToken.colors.borderBase}`,
    flex: 1,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden'
  },
  loadingContainer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: '24px 16px'
  },
  loadingText: {
    color: themeToken.colors.textSecondary,
    fontSize: 13
  },
  emptyState: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px 16px',
    gap: 4
  },
  emptyText: {
    color: themeToken.colors.textTertiary,
    fontSize: 13
  },
  emptyHint: {
    color: themeToken.colors.textTertiary,
    fontSize: 11,
    opacity: 0.7
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 14px',
    borderBottom: `1px solid ${themeToken.colors.borderBase}`
  },
  headerTitle: {
    color: themeToken.colors.textSecondary,
    fontSize: 12,
    fontWeight: 500
  },
  headerCount: {
    color: themeToken.colors.textTertiary,
    fontSize: 11
  },
  list: {
    flex: 1,
    overflowY: 'auto',
    padding: '8px 0'
  },
  item: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    padding: '6px 14px',
    transition: 'background 0.15s'
  },
  itemLeft: {
    flex: 1,
    display: 'flex',
    alignItems: 'flex-start',
    gap: 8,
    minWidth: 0
  },
  itemRight: {
    flexShrink: 0,
    marginLeft: 8
  },
  timeRange: {
    color: themeToken.colors.textTertiary,
    fontSize: 11,
    fontFamily: 'monospace',
    whiteSpace: 'nowrap',
    flexShrink: 0,
    lineHeight: '20px'
  },
  text: {
    color: themeToken.colors.textPrimary,
    fontSize: 13,
    lineHeight: '20px',
    wordBreak: 'break-all'
  },
  tagLibrary: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 2,
    background: 'rgba(59, 130, 246, 0.12)',
    border: '1px solid rgba(59, 130, 246, 0.3)',
    borderRadius: 6,
    padding: '3px 8px'
  },
  tagAi: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 2,
    background: 'rgba(168, 85, 247, 0.12)',
    border: '1px solid rgba(168, 85, 247, 0.3)',
    borderRadius: 6,
    padding: '3px 8px'
  },
  tagLabel: {
    fontSize: 11,
    fontWeight: 500,
    whiteSpace: 'nowrap',
    lineHeight: '16px'
  },
  tagDetail: {
    fontSize: 10,
    color: themeToken.colors.textTertiary,
    whiteSpace: 'nowrap',
    maxWidth: 100,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    lineHeight: '14px'
  }
}
