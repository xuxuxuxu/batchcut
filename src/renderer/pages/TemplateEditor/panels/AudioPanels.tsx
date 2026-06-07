import { useState, type CSSProperties } from 'react'
import { Switch, Slider, Button, Modal, List } from 'antd'
import { SoundOutlined, CustomerServiceOutlined, PlayCircleOutlined } from '@ant-design/icons'
import type { EditingTemplate } from '@renderer/types/template'
import { useAssetStore } from '@renderer/stores/asset-store'
import { themeToken } from '@renderer/styles/theme'

interface PanelProps {
  template: EditingTemplate
  onChange: (updates: Partial<EditingTemplate>) => void
}

export function BgmPanel({ template, onChange }: PanelProps) {
  const cfg = template.bgmConfig
  const update = (partial: Partial<EditingTemplate['bgmConfig']>) =>
    onChange({ bgmConfig: { ...cfg, ...partial } })

  const [modalOpen, setModalOpen] = useState(false)
  const [playingId, setPlayingId] = useState<string | null>(null)
  const getAssetsByType = useAssetStore((s) => s.getAssetsByType)
  const bgmAssets = getAssetsByType('bgm')

  const handleSelectBgm = (asset: { id: string; name: string; url: string }) => {
    update({ bgmAssetId: asset.id, mediaName: asset.name })
    setModalOpen(false)
    setPlayingId(null)
  }

  const togglePlay = (assetId: string) => {
    setPlayingId(playingId === assetId ? null : assetId)
  }

  const formatDuration = (seconds?: number) => {
    if (!seconds) return '--:--'
    const m = Math.floor(seconds / 60)
    const s = Math.round(seconds % 60)
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  return (
    <div style={styles.panel}>
      <div style={styles.fieldRow}>
        <label style={styles.label}>启用BGM</label>
        <Switch checked={cfg.enabled} onChange={(v) => update({ enabled: v })} />
      </div>
      {cfg.enabled && (
        <>
          <div style={styles.field}>
            <label style={styles.label}>选择BGM</label>
            <Button icon={<SoundOutlined />} style={styles.bgmBtn}>
              {cfg.mediaName || '选择背景音乐'}
            </Button>
          </div>
          <div style={styles.field}>
            <Button
              icon={<CustomerServiceOutlined />}
              onClick={() => setModalOpen(true)}
              size="small"
              style={styles.libraryBtn}
            >
              从素材库选择
            </Button>
          </div>
          <div style={styles.field}>
            <label style={styles.label}>音量 {cfg.volume}%</label>
            <Slider
              min={0}
              max={100}
              value={cfg.volume}
              onChange={(v) => update({ volume: v })}
              styles={{
                track: { background: themeToken.colors.accentPrimary },
                rail: { background: themeToken.colors.bgTertiary }
              }}
            />
          </div>
          <div style={styles.fieldRow}>
            <label style={styles.label}>淡入</label>
            <div style={styles.inputSuffix}>
              <input
                type="number"
                value={cfg.fadeIn}
                onChange={(e) => update({ fadeIn: Number(e.target.value) })}
                style={styles.numInput}
                min={0}
                max={10}
              />
              <span style={styles.suffix}>秒</span>
            </div>
          </div>
          <div style={styles.fieldRow}>
            <label style={styles.label}>淡出</label>
            <div style={styles.inputSuffix}>
              <input
                type="number"
                value={cfg.fadeOut}
                onChange={(e) => update({ fadeOut: Number(e.target.value) })}
                style={styles.numInput}
                min={0}
                max={10}
              />
              <span style={styles.suffix}>秒</span>
            </div>
          </div>
          <div style={styles.fieldRow}>
            <label style={styles.label}>循环播放</label>
            <Switch checked={cfg.loop} onChange={(v) => update({ loop: v })} />
          </div>

          <Modal
            title="从素材库选择BGM"
            open={modalOpen}
            onCancel={() => { setModalOpen(false); setPlayingId(null) }}
            footer={null}
            width={480}
            destroyOnClose
          >
            {bgmAssets.length === 0 ? (
              <div style={styles.emptyModal}>
                <p style={{ color: themeToken.colors.textTertiary }}>
                  暂无BGM素材，请先到素材库上传音乐文件
                </p>
              </div>
            ) : (
              <List
                dataSource={bgmAssets}
                renderItem={(item) => (
                  <List.Item
                    key={item.id}
                    actions={[
                      <Button
                        key="play"
                        type="text"
                        size="small"
                        icon={<PlayCircleOutlined />}
                        onClick={() => togglePlay(item.id)}
                        style={{
                          color: playingId === item.id
                            ? themeToken.colors.accentPrimary
                            : undefined
                        }}
                      >
                        {playingId === item.id ? '停止' : '试听'}
                      </Button>,
                      <Button
                        key="select"
                        type="primary"
                        size="small"
                        onClick={() => handleSelectBgm(item)}
                      >
                        选择
                      </Button>
                    ]}
                  >
                    <List.Item.Meta
                      avatar={<CustomerServiceOutlined style={{ fontSize: 20 }} />}
                      title={item.name}
                      description={`时长: ${formatDuration(item.duration)}`}
                    />
                  </List.Item>
                )}
              />
            )}
          </Modal>
        </>
      )}
    </div>
  )
}

export function SfxPanel({ template, onChange }: PanelProps) {
  const cfg = template.sfxConfig
  const update = (partial: Partial<EditingTemplate['sfxConfig']>) =>
    onChange({ sfxConfig: { ...cfg, ...partial } })

  return (
    <div style={styles.panel}>
      <div style={styles.fieldRow}>
        <label style={styles.label}>启用音效</label>
        <Switch checked={cfg.enabled} onChange={(v) => update({ enabled: v })} />
      </div>
      {cfg.enabled && (
        <>
          <div style={styles.fieldRow}>
            <label style={styles.label}>转场音效</label>
            <Switch
              checked={cfg.transitionSound}
              onChange={(v) => update({ transitionSound: v })}
            />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>音量 {cfg.volume}%</label>
            <Slider
              min={0}
              max={100}
              value={cfg.volume}
              onChange={(v) => update({ volume: v })}
              styles={{
                track: { background: themeToken.colors.accentPrimary },
                rail: { background: themeToken.colors.bgTertiary }
              }}
            />
          </div>
        </>
      )}
    </div>
  )
}

export function VoicePanel({ template, onChange }: PanelProps) {
  const cfg = template.voiceConfig
  const update = (partial: Partial<EditingTemplate['voiceConfig']>) =>
    onChange({ voiceConfig: { ...cfg, ...partial } })

  return (
    <div style={styles.panel}>
      <div style={styles.field}>
        <label style={styles.label}>人声音量 {cfg.volume}%</label>
        <Slider
          min={0}
          max={100}
          value={cfg.volume}
          onChange={(v) => update({ volume: v })}
          styles={{
            track: { background: themeToken.colors.accentPrimary },
            rail: { background: themeToken.colors.bgTertiary }
          }}
        />
      </div>
      <div style={styles.fieldRow}>
        <label style={styles.label}>降噪</label>
        <Switch
          checked={cfg.noiseReduction}
          onChange={(v) => update({ noiseReduction: v })}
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
  bgmBtn: {
    width: '100%',
    textAlign: 'left' as const,
    background: themeToken.colors.bgTertiary,
    borderColor: themeToken.colors.borderBase,
    color: themeToken.colors.textSecondary
  },
  libraryBtn: {
    width: '100%',
    borderColor: themeToken.colors.accentPrimary,
    color: themeToken.colors.accentPrimary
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
  emptyModal: {
    textAlign: 'center' as const,
    padding: '24px 0'
  }
}
