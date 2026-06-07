import { useState, useMemo, type CSSProperties } from 'react'
import { Switch, Select, Tag, Empty } from 'antd'
import { PictureOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router'
import type { EditingTemplate } from '@renderer/types/template'
import { AI_STYLE_OPTIONS } from '@renderer/types/template'
import { useAssetStore } from '@renderer/stores/asset-store'
import { themeToken } from '@renderer/styles/theme'

interface PanelProps {
  template: EditingTemplate
  onChange: (updates: Partial<EditingTemplate>) => void
}

const POSITION_OPTIONS = [
  { value: 'right', label: '右侧' },
  { value: 'left', label: '左侧' },
  { value: 'top-right', label: '右上' },
  { value: 'bottom-right', label: '右下' },
  { value: 'top-left', label: '左上' },
  { value: 'bottom-left', label: '左下' }
] as const

const ANIMATION_OPTIONS = [
  { value: 'none', label: '无' },
  { value: 'fade', label: '淡入' },
  { value: 'slide', label: '滑动' },
  { value: 'zoom', label: '缩放' }
] as const

const SOURCE_OPTIONS = [
  { value: 'library', label: '素材库' },
  { value: 'ai', label: 'AI生成' },
  { value: 'auto', label: '自动(先库后AI)' }
] as const

function LibraryPreview() {
  const navigate = useNavigate()
  const getAssetsByType = useAssetStore((s) => s.getAssetsByType)
  const images = getAssetsByType('image')
  const [selectedTag, setSelectedTag] = useState<string | null>(null)

  const allTags = useMemo(() => {
    const tagCount: Record<string, number> = {}
    images.forEach((img) => img.tags.forEach((t) => { tagCount[t] = (tagCount[t] || 0) + 1 }))
    return Object.entries(tagCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([tag]) => tag)
  }, [images])

  const filtered = useMemo(() => {
    if (!selectedTag) return images
    return images.filter((img) => img.tags.includes(selectedTag))
  }, [images, selectedTag])

  if (images.length === 0) {
    return (
      <div style={styles.libraryEmpty}>
        <Empty
          image={<PictureOutlined style={{ fontSize: 32, color: themeToken.colors.textTertiary }} />}
          description={
            <span style={{ color: themeToken.colors.textTertiary, fontSize: 12 }}>
              暂无图片素材，请先到素材库上传
            </span>
          }
        >
          <a onClick={() => navigate('/assets')} style={styles.link}>
            前往素材库
          </a>
        </Empty>
      </div>
    )
  }

  return (
    <div style={styles.librarySection}>
      {allTags.length > 0 && (
        <div style={styles.tagRow}>
          <Tag
            color={selectedTag === null ? themeToken.colors.accentPrimary : undefined}
            onClick={() => setSelectedTag(null)}
            style={styles.tag}
          >
            全部
          </Tag>
          {allTags.map((tag) => (
            <Tag
              key={tag}
              color={selectedTag === tag ? themeToken.colors.accentPrimary : undefined}
              onClick={() => setSelectedTag(tag === selectedTag ? null : tag)}
              style={styles.tag}
            >
              {tag}
            </Tag>
          ))}
        </div>
      )}
      <div style={styles.thumbGrid}>
        {filtered.slice(0, 12).map((asset) => (
          <div key={asset.id} style={styles.thumbItem}>
            <img
              src={asset.thumbnail || asset.url}
              alt={asset.name}
              style={styles.thumbImg}
            />
          </div>
        ))}
      </div>
      {filtered.length > 12 && (
        <span style={styles.moreHint}>还有 {filtered.length - 12} 张...</span>
      )}
      <p style={styles.matchHint}>
        系统将根据字幕关键词自动匹配标签相似的图片
      </p>
    </div>
  )
}

export function IllustrationPanel({ template, onChange }: PanelProps) {
  const cfg = template.illustrationConfig
  const update = (partial: Partial<EditingTemplate['illustrationConfig']>) =>
    onChange({ illustrationConfig: { ...cfg, ...partial } })

  return (
    <div style={styles.panel}>
      <div style={styles.fieldRow}>
        <label style={styles.label}>启用插图</label>
        <Switch checked={cfg.enabled} onChange={(v) => update({ enabled: v })} />
      </div>
      {cfg.enabled && (
        <>
          <div style={styles.fieldRow}>
            <label style={styles.label}>触发间隔</label>
            <div style={styles.inputSuffix}>
              <input
                type="number"
                value={cfg.triggerInterval}
                onChange={(e) => update({ triggerInterval: Number(e.target.value) })}
                style={styles.numInput}
                min={5}
                max={120}
              />
              <span style={styles.suffix}>秒</span>
            </div>
          </div>
          <div style={styles.fieldRow}>
            <label style={styles.label}>展示时长</label>
            <div style={styles.inputSuffix}>
              <input
                type="number"
                value={cfg.duration}
                onChange={(e) => update({ duration: Number(e.target.value) })}
                style={styles.numInput}
                min={1}
                max={30}
              />
              <span style={styles.suffix}>秒</span>
            </div>
          </div>
          <div style={styles.field}>
            <label style={styles.label}>位置</label>
            <Select
              value={cfg.position}
              onChange={(v) => update({ position: v })}
              options={[...POSITION_OPTIONS]}
              style={styles.select}
              size="small"
            />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>大小</label>
            <div style={styles.sliderRow}>
              <input
                type="range"
                min={10}
                max={50}
                value={cfg.size}
                onChange={(e) => update({ size: Number(e.target.value) })}
                style={styles.range}
              />
              <span style={styles.sliderValue}>{cfg.size}%</span>
            </div>
          </div>
          <div style={styles.field}>
            <label style={styles.label}>动效</label>
            <Select
              value={cfg.animation}
              onChange={(v) => update({ animation: v })}
              options={[...ANIMATION_OPTIONS]}
              style={styles.select}
              size="small"
            />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>来源</label>
            <Select
              value={cfg.source}
              onChange={(v) => update({ source: v })}
              options={[...SOURCE_OPTIONS]}
              style={styles.select}
              size="small"
            />
          </div>

          {/* source === 'ai': 仅显示AI风格 */}
          {cfg.source === 'ai' && (
            <div style={styles.field}>
              <label style={styles.label}>AI风格</label>
              <Select
                value={cfg.aiStyle}
                onChange={(v) => update({ aiStyle: v })}
                options={AI_STYLE_OPTIONS}
                style={styles.select}
                size="small"
                placeholder="选择AI生成风格"
                allowClear
              />
            </div>
          )}

          {/* source === 'library': 仅显示素材库预览 */}
          {cfg.source === 'library' && <LibraryPreview />}

          {/* source === 'auto': 同时显示素材库预览 + AI风格 */}
          {cfg.source === 'auto' && (
            <>
              <LibraryPreview />
              <div style={styles.field}>
                <label style={styles.label}>AI风格(备选)</label>
                <Select
                  value={cfg.aiStyle}
                  onChange={(v) => update({ aiStyle: v })}
                  options={AI_STYLE_OPTIONS}
                  style={styles.select}
                  size="small"
                  placeholder="素材库无匹配时使用AI生成"
                  allowClear
                />
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  panel: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6
  },
  fieldRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12
  },
  label: {
    color: themeToken.colors.textSecondary,
    fontSize: 13,
    flexShrink: 0,
    minWidth: 70
  },
  inputSuffix: {
    display: 'flex',
    alignItems: 'center',
    gap: 4
  },
  numInput: {
    width: 60,
    padding: '2px 6px',
    border: `1px solid ${themeToken.colors.borderBase}`,
    borderRadius: 4,
    background: themeToken.colors.bgTertiary,
    color: themeToken.colors.textPrimary,
    fontSize: 13,
    textAlign: 'center' as const
  },
  suffix: {
    color: themeToken.colors.textTertiary,
    fontSize: 12
  },
  select: {
    width: '100%'
  },
  sliderRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8
  },
  range: {
    flex: 1,
    accentColor: themeToken.colors.accentPrimary
  },
  sliderValue: {
    color: themeToken.colors.textSecondary,
    fontSize: 12,
    minWidth: 35,
    textAlign: 'right' as const
  },
  librarySection: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    padding: 10,
    background: themeToken.colors.bgTertiary,
    borderRadius: 6,
    border: `1px solid ${themeToken.colors.borderLight}`
  },
  libraryEmpty: {
    padding: '16px 0',
    textAlign: 'center' as const
  },
  tagRow: {
    display: 'flex',
    flexWrap: 'wrap' as const,
    gap: 4
  },
  tag: {
    cursor: 'pointer',
    marginInlineEnd: 0,
    fontSize: 11
  },
  thumbGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: 6
  },
  thumbItem: {
    aspectRatio: '1',
    borderRadius: 4,
    overflow: 'hidden',
    border: `1px solid ${themeToken.colors.borderLight}`
  },
  thumbImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover' as const
  },
  moreHint: {
    fontSize: 11,
    color: themeToken.colors.textTertiary,
    textAlign: 'right' as const
  },
  matchHint: {
    fontSize: 11,
    color: themeToken.colors.textTertiary,
    margin: 0,
    fontStyle: 'italic'
  },
  link: {
    fontSize: 12,
    color: themeToken.colors.accentPrimary
  }
}
