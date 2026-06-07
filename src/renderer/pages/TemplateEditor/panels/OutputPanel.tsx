import type { CSSProperties } from 'react'
import { Select } from 'antd'
import type { EditingTemplate } from '@renderer/types/template'
import { themeToken } from '@renderer/styles/theme'

interface PanelProps {
  template: EditingTemplate
  onChange: (updates: Partial<EditingTemplate>) => void
}

const RESOLUTION_OPTIONS = [
  { value: '4k', label: '4K (3840×2160)' },
  { value: '1080p', label: '1080p (1920×1080)' },
  { value: '720p', label: '720p (1280×720)' }
]

const FORMAT_OPTIONS = [
  { value: 'mp4', label: 'MP4' },
  { value: 'mov', label: 'MOV' }
]

const QUALITY_OPTIONS = [
  { value: 'high', label: '高质量' },
  { value: 'medium', label: '中等质量' },
  { value: 'low', label: '低质量(小体积)' }
]

export function OutputPanel({ template, onChange }: PanelProps) {
  const cfg = template.outputConfig
  const update = (partial: Partial<EditingTemplate['outputConfig']>) =>
    onChange({ outputConfig: { ...cfg, ...partial } })

  return (
    <div style={styles.panel}>
      <div style={styles.field}>
        <label style={styles.label}>分辨率</label>
        <Select
          value={cfg.resolution}
          onChange={(v) => update({ resolution: v })}
          options={RESOLUTION_OPTIONS}
          style={styles.select}
          size="small"
        />
      </div>
      <div style={styles.field}>
        <label style={styles.label}>格式</label>
        <Select
          value={cfg.format}
          onChange={(v) => update({ format: v })}
          options={FORMAT_OPTIONS}
          style={styles.select}
          size="small"
        />
      </div>
      <div style={styles.field}>
        <label style={styles.label}>质量</label>
        <Select
          value={cfg.quality}
          onChange={(v) => update({ quality: v })}
          options={QUALITY_OPTIONS}
          style={styles.select}
          size="small"
        />
      </div>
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
  label: {
    color: themeToken.colors.textSecondary,
    fontSize: 13,
    flexShrink: 0,
    minWidth: 70
  },
  select: {
    width: '100%'
  }
}
