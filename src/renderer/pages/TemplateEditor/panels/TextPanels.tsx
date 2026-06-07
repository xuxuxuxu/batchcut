import type { CSSProperties } from 'react'
import { Input, InputNumber, Slider, Switch } from 'antd'
import type { EditingTemplate } from '@renderer/types/template'
import { themeToken } from '@renderer/styles/theme'

interface PanelProps {
  template: EditingTemplate
  onChange: (updates: Partial<EditingTemplate>) => void
}

export function BasicInfoPanel({ template, onChange }: PanelProps) {
  return (
    <div style={styles.panel}>
      <div style={styles.field}>
        <label style={styles.label}>模板名称</label>
        <Input
          value={template.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="请输入模板名称"
          style={styles.input}
        />
      </div>
      <div style={styles.field}>
        <label style={styles.label}>模板描述</label>
        <Input.TextArea
          value={template.description ?? ''}
          onChange={(e) => onChange({ description: e.target.value })}
          placeholder="可选，描述模板用途"
          rows={3}
          style={styles.textArea}
        />
      </div>
    </div>
  )
}

export function TitlePanel({ template, onChange }: PanelProps) {
  const cfg = template.titleConfig
  const update = (partial: Partial<EditingTemplate['titleConfig']>) =>
    onChange({ titleConfig: { ...cfg, ...partial } })

  return (
    <div style={styles.panel}>
      <div style={styles.fieldRow}>
        <label style={styles.label}>启用标题</label>
        <Switch checked={cfg.enabled} onChange={(v) => update({ enabled: v })} />
      </div>
      {cfg.enabled && (
        <>
          <div style={styles.field}>
            <label style={styles.label}>标题文本</label>
            <Input
              value={cfg.text}
              onChange={(e) => update({ text: e.target.value })}
              placeholder="请输入标题文本"
              style={styles.input}
            />
          </div>
          <div style={styles.fieldRow}>
            <label style={styles.label}>字体</label>
            <Input
              value={cfg.fontFamily}
              onChange={(e) => update({ fontFamily: e.target.value })}
              style={{ ...styles.input, width: 150 }}
            />
          </div>
          <div style={styles.fieldRow}>
            <label style={styles.label}>字号</label>
            <Input
              type="number"
              value={cfg.fontSize}
              onChange={(e) => update({ fontSize: Number(e.target.value) })}
              style={{ ...styles.input, width: 80 }}
              min={12}
              max={120}
            />
          </div>
          <div style={styles.fieldRow}>
            <label style={styles.label}>颜色</label>
            <input
              type="color"
              value={cfg.color}
              onChange={(e) => update({ color: e.target.value })}
              style={styles.colorInput}
            />
          </div>
          <div style={styles.field}>
            <div style={styles.fieldRow}>
              <label style={styles.label}>Y位置</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
                <Slider
                  min={0}
                  max={100}
                  step={1}
                  value={cfg.yPosition}
                  onChange={(v) => update({ yPosition: v, position: v <= 20 ? 'top' : v >= 70 ? 'bottom' : 'center' })}
                  style={{ flex: 1 }}
                />
                <InputNumber
                  min={0}
                  max={100}
                  step={1}
                  value={cfg.yPosition}
                  onChange={(v) => {
                    const val = v ?? 5
                    update({ yPosition: val, position: val <= 20 ? 'top' : val >= 70 ? 'bottom' : 'center' })
                  }}
                  style={{ width: 70 }}
                  suffix="%"
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              {([{ label: '顶部', value: 5 }, { label: '居中', value: 50 }, { label: '底部', value: 90 }] as const).map((preset) => (
                <button
                  key={preset.label}
                  style={{
                    ...styles.btnGroupItem,
                    ...(cfg.yPosition === preset.value ? styles.btnGroupItemActive : {})
                  }}
                  onClick={() => update({ yPosition: preset.value, position: preset.value <= 20 ? 'top' : preset.value >= 70 ? 'bottom' : 'center' })}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <div style={styles.fieldRow}>
            <label style={styles.label}>动效</label>
            <div style={styles.btnGroup}>
              {(['none', 'fade', 'slide', 'typewriter'] as const).map((anim) => (
                <button
                  key={anim}
                  style={{
                    ...styles.btnGroupItem,
                    ...(cfg.animation === anim ? styles.btnGroupItemActive : {})
                  }}
                  onClick={() => update({ animation: anim })}
                >
                  {anim === 'none' ? '无' : anim === 'fade' ? '淡入' : anim === 'slide' ? '滑动' : '打字机'}
                </button>
              ))}
            </div>
          </div>
          <div style={styles.fieldRow}>
            <label style={styles.label}>展示时长</label>
            <Input
              type="number"
              value={cfg.duration}
              onChange={(e) => update({ duration: Number(e.target.value) })}
              style={{ ...styles.input, width: 80 }}
              min={1}
              max={30}
              suffix="秒"
            />
          </div>
        </>
      )}
    </div>
  )
}

export function SubtitlePanel({ template, onChange }: PanelProps) {
  const cfg = template.subtitleConfig
  const update = (partial: Partial<EditingTemplate['subtitleConfig']>) =>
    onChange({ subtitleConfig: { ...cfg, ...partial } })

  return (
    <div style={styles.panel}>
      <div style={styles.fieldRow}>
        <label style={styles.label}>启用字幕</label>
        <Switch checked={cfg.enabled} onChange={(v) => update({ enabled: v })} />
      </div>
      {cfg.enabled && (
        <>
          <div style={styles.fieldRow}>
            <label style={styles.label}>字体</label>
            <Input
              value={cfg.fontFamily}
              onChange={(e) => update({ fontFamily: e.target.value })}
              style={{ ...styles.input, width: 150 }}
            />
          </div>
          <div style={styles.fieldRow}>
            <label style={styles.label}>字号</label>
            <Input
              type="number"
              value={cfg.fontSize}
              onChange={(e) => update({ fontSize: Number(e.target.value) })}
              style={{ ...styles.input, width: 80 }}
              min={12}
              max={72}
            />
          </div>
          <div style={styles.fieldRow}>
            <label style={styles.label}>文字颜色</label>
            <input
              type="color"
              value={cfg.color}
              onChange={(e) => update({ color: e.target.value })}
              style={styles.colorInput}
            />
          </div>
          <div style={styles.fieldRow}>
            <label style={styles.label}>背景色</label>
            <Input
              value={cfg.bgColor}
              onChange={(e) => update({ bgColor: e.target.value })}
              style={{ ...styles.input, width: 150 }}
              placeholder="rgba(0,0,0,0.6)"
            />
          </div>
          <div style={styles.field}>
            <div style={styles.fieldRow}>
              <label style={styles.label}>Y位置</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
                <Slider
                  min={0}
                  max={100}
                  step={1}
                  value={cfg.yPosition}
                  onChange={(v) => update({ yPosition: v, position: v >= 50 ? 'bottom' : 'top' })}
                  style={{ flex: 1 }}
                />
                <InputNumber
                  min={0}
                  max={100}
                  step={1}
                  value={cfg.yPosition}
                  onChange={(v) => {
                    const val = v ?? 75
                    update({ yPosition: val, position: val >= 50 ? 'bottom' : 'top' })
                  }}
                  style={{ width: 70 }}
                  suffix="%"
                />
              </div>
            </div>
          </div>
          <div style={styles.fieldRow}>
            <label style={styles.label}>样式</label>
            <div style={styles.btnGroup}>
              {(['default', 'outline', 'shadow', 'box'] as const).map((s) => (
                <button
                  key={s}
                  style={{
                    ...styles.btnGroupItem,
                    ...(cfg.style === s ? styles.btnGroupItemActive : {})
                  }}
                  onClick={() => update({ style: s })}
                >
                  {s === 'default' ? '默认' : s === 'outline' ? '描边' : s === 'shadow' ? '阴影' : '底框'}
                </button>
              ))}
            </div>
          </div>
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
  input: {
    flex: 1
  },
  textArea: {
    flex: 1,
    resize: 'vertical' as const
  },
  colorInput: {
    width: 36,
    height: 28,
    padding: 1,
    border: `1px solid ${themeToken.colors.borderBase}`,
    borderRadius: 4,
    background: 'transparent',
    cursor: 'pointer'
  },
  btnGroup: {
    display: 'flex',
    gap: 4,
    flex: 1
  },
  btnGroupItem: {
    flex: 1,
    padding: '4px 8px',
    border: `1px solid ${themeToken.colors.borderBase}`,
    borderRadius: 4,
    background: themeToken.colors.bgTertiary,
    color: themeToken.colors.textSecondary,
    fontSize: 12,
    cursor: 'pointer',
    textAlign: 'center' as const,
    transition: 'all 0.2s'
  },
  btnGroupItemActive: {
    background: themeToken.colors.accentPrimary,
    borderColor: themeToken.colors.accentPrimary,
    color: '#ffffff'
  }
}
