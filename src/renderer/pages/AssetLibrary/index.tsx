import { useState, useRef, CSSProperties } from 'react'
import { Row, Col, Card, Button, Tabs, Upload, Modal, Select, App, Popconfirm } from 'antd'
import {
  UploadOutlined,
  DeleteOutlined,
  TagOutlined,
  PlayCircleOutlined,
  PauseCircleOutlined,
  SoundOutlined,
  VideoCameraOutlined,
  EyeOutlined,
  FolderOutlined
} from '@ant-design/icons'
import { PageHeader } from '@renderer/components/common/PageHeader'
import { EmptyState } from '@renderer/components/common/EmptyState'
import { useAssetStore } from '@renderer/stores/asset-store'
import { themeToken } from '@renderer/styles/theme'
import type { Asset, AssetType } from '@renderer/types/asset'

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

const GRADIENT_PRESETS = [
  'linear-gradient(135deg, #6c5ce7, #a29bfe)',
  'linear-gradient(135deg, #00cec9, #55efc4)',
  'linear-gradient(135deg, #fdcb6e, #f39c12)',
  'linear-gradient(135deg, #ff6b6b, #ee5a24)',
  'linear-gradient(135deg, #74b9ff, #0984e3)',
  'linear-gradient(135deg, #e17055, #d63031)'
]

function getGradient(id: string): string {
  const index = id ? id.charCodeAt(id.length - 1) % GRADIENT_PRESETS.length : 0
  return GRADIENT_PRESETS[index]
}

const ACCEPT_MAP: Record<AssetType, string> = {
  image: 'image/*',
  bgm: 'audio/*',
  video: 'video/*'
}

export function AssetLibrary() {
  const { message } = App.useApp()
  const [activeTab, setActiveTab] = useState<AssetType>('image')
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [tagModalOpen, setTagModalOpen] = useState(false)
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null)
  const [editingTags, setEditingTags] = useState<string[]>([])
  const [playingId, setPlayingId] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const assets = useAssetStore((s) => s.assets)
  const addAsset = useAssetStore((s) => s.addAsset)
  const removeAsset = useAssetStore((s) => s.removeAsset)
  const updateAsset = useAssetStore((s) => s.updateAsset)

  const filteredAssets = assets.filter((a) => a.type === activeTab)

  const generateVideoThumbnail = (url: string): Promise<string> => {
    return new Promise((resolve) => {
      const video = document.createElement('video')
      video.crossOrigin = 'anonymous'
      video.src = url
      video.muted = true
      video.currentTime = 1 // 截取第1秒的帧
      video.addEventListener('seeked', () => {
        try {
          const canvas = document.createElement('canvas')
          canvas.width = video.videoWidth || 320
          canvas.height = video.videoHeight || 180
          const ctx = canvas.getContext('2d')
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
            resolve(canvas.toDataURL('image/jpeg', 0.7))
          } else {
            resolve('')
          }
        } catch {
          resolve('')
        }
      })
      video.addEventListener('error', () => resolve(''))
      video.load()
    })
  }

  const handleUpload = async (file: File) => {
    const url = URL.createObjectURL(file)
    const newAsset: Asset = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 8),
      name: file.name,
      type: activeTab,
      url,
      thumbnail: activeTab === 'image' ? url : undefined,
      tags: [],
      fileSize: file.size,
      createdAt: new Date().toISOString()
    }

    // For audio/video, get duration; for video, also generate thumbnail
    if (activeTab === 'bgm' || activeTab === 'video') {
      const el = activeTab === 'bgm' ? new Audio() : document.createElement('video')
      el.src = url
      el.addEventListener('loadedmetadata', () => {
        updateAsset(newAsset.id, { duration: el.duration })
      })
      if (activeTab === 'video') {
        generateVideoThumbnail(url).then((thumb) => {
          if (thumb) updateAsset(newAsset.id, { thumbnail: thumb })
        })
      }
    }

    addAsset(newAsset)
    message.success(`已添加素材: ${file.name}`)
    return false // prevent default upload
  }

  const handleDelete = (id: string) => {
    removeAsset(id)
    message.success('素材已删除')
  }

  const openTagModal = (asset: Asset) => {
    setEditingAsset(asset)
    setEditingTags([...asset.tags])
    setTagModalOpen(true)
  }

  const handleTagSave = () => {
    if (editingAsset) {
      updateAsset(editingAsset.id, { tags: editingTags })
      message.success('标签已更新')
    }
    setTagModalOpen(false)
    setEditingAsset(null)
  }

  const togglePlay = (asset: Asset) => {
    if (playingId === asset.id) {
      audioRef.current?.pause()
      setPlayingId(null)
    } else {
      if (audioRef.current) {
        audioRef.current.pause()
      }
      const audio = new Audio(asset.url)
      audio.play()
      audio.addEventListener('ended', () => setPlayingId(null))
      audioRef.current = audio
      setPlayingId(asset.id)
    }
  }

  const renderImageCard = (asset: Asset) => {
    const isHovered = hoveredId === asset.id
    return (
      <Col key={asset.id} xs={24} sm={12} md={8} lg={6}>
        <Card
          style={{
            ...styles.card,
            border: isHovered
              ? `1px solid ${themeToken.colors.accentPrimary}`
              : `1px solid ${themeToken.colors.borderBase}`
          }}
          styles={{ body: { padding: 0 } }}
          onMouseEnter={() => setHoveredId(asset.id)}
          onMouseLeave={() => setHoveredId(null)}
        >
          <div style={styles.preview}>
            <img src={asset.url} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          </div>
          <div style={styles.cardBody}>
            <div style={styles.cardName}>{asset.name}</div>
            <div style={styles.cardMeta}>{formatFileSize(asset.fileSize)}</div>
            {asset.tags.length > 0 && (
              <div style={styles.tagRow}>
                {asset.tags.map((tag) => (
                  <span key={tag} style={styles.tagChip}>{tag}</span>
                ))}
              </div>
            )}
            {isHovered && (
              <div style={styles.actions}>
                <Button type="text" size="small" icon={<TagOutlined />} onClick={() => openTagModal(asset)} style={styles.actionBtn}>
                  标签
                </Button>
                <Popconfirm title="确定删除此素材？" onConfirm={() => handleDelete(asset.id)} okText="删除" cancelText="取消">
                  <Button type="text" size="small" danger icon={<DeleteOutlined />} style={styles.actionBtn}>
                    删除
                  </Button>
                </Popconfirm>
              </div>
            )}
          </div>
        </Card>
      </Col>
    )
  }

  const renderBgmCard = (asset: Asset) => {
    const isHovered = hoveredId === asset.id
    const isPlaying = playingId === asset.id
    return (
      <Col key={asset.id} xs={24} sm={12} md={8} lg={6}>
        <Card
          style={{
            ...styles.card,
            border: isHovered
              ? `1px solid ${themeToken.colors.accentPrimary}`
              : `1px solid ${themeToken.colors.borderBase}`
          }}
          styles={{ body: { padding: 0 } }}
          onMouseEnter={() => setHoveredId(asset.id)}
          onMouseLeave={() => setHoveredId(null)}
        >
          <div
            style={{ ...styles.preview, background: getGradient(asset.id), cursor: 'pointer' }}
            onClick={() => togglePlay(asset)}
          >
            <div style={styles.audioIconWrap}>
              <SoundOutlined style={{ fontSize: 24, color: '#fff' }} />
              {isPlaying ? (
                <PauseCircleOutlined style={{ fontSize: 32, color: '#fff', marginTop: 8 }} />
              ) : (
                <PlayCircleOutlined style={{ fontSize: 32, color: '#fff', marginTop: 8 }} />
              )}
            </div>
          </div>
          <div style={styles.cardBody}>
            <div style={styles.cardName}>{asset.name}</div>
            <div style={styles.cardMeta}>
              {asset.duration != null && <span>{formatDuration(asset.duration)} · </span>}
              {formatFileSize(asset.fileSize)}
            </div>
            {asset.tags.length > 0 && (
              <div style={styles.tagRow}>
                {asset.tags.map((tag) => (
                  <span key={tag} style={styles.tagChip}>{tag}</span>
                ))}
              </div>
            )}
            {isHovered && (
              <div style={styles.actions}>
                <Button type="text" size="small" icon={<TagOutlined />} onClick={() => openTagModal(asset)} style={styles.actionBtn}>
                  标签
                </Button>
                <Popconfirm title="确定删除此素材？" onConfirm={() => handleDelete(asset.id)} okText="删除" cancelText="取消">
                  <Button type="text" size="small" danger icon={<DeleteOutlined />} style={styles.actionBtn}>
                    删除
                  </Button>
                </Popconfirm>
              </div>
            )}
          </div>
        </Card>
      </Col>
    )
  }

  const renderVideoCard = (asset: Asset) => {
    const isHovered = hoveredId === asset.id
    return (
      <Col key={asset.id} xs={24} sm={12} md={8} lg={6}>
        <Card
          style={{
            ...styles.card,
            border: isHovered
              ? `1px solid ${themeToken.colors.accentPrimary}`
              : `1px solid ${themeToken.colors.borderBase}`
          }}
          styles={{ body: { padding: 0 } }}
          onMouseEnter={() => setHoveredId(asset.id)}
          onMouseLeave={() => setHoveredId(null)}
        >
          {asset.thumbnail ? (
            <div style={styles.preview}>
              <img src={asset.thumbnail} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            </div>
          ) : (
            <div style={{ ...styles.preview, background: getGradient(asset.id), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <VideoCameraOutlined style={{ fontSize: 32, color: '#fff' }} />
            </div>
          )}
          <div style={styles.cardBody}>
            <div style={styles.cardName}>{asset.name}</div>
            <div style={styles.cardMeta}>
              {asset.duration != null && <span>{formatDuration(asset.duration)} · </span>}
              {formatFileSize(asset.fileSize)}
            </div>
            {asset.tags.length > 0 && (
              <div style={styles.tagRow}>
                {asset.tags.map((tag) => (
                  <span key={tag} style={styles.tagChip}>{tag}</span>
                ))}
              </div>
            )}
            {isHovered && (
              <div style={styles.actions}>
                <Button type="text" size="small" icon={<EyeOutlined />} onClick={() => window.open(asset.url, '_blank')} style={styles.actionBtn}>
                  预览
                </Button>
                <Button type="text" size="small" icon={<TagOutlined />} onClick={() => openTagModal(asset)} style={styles.actionBtn}>
                  标签
                </Button>
                <Popconfirm title="确定删除此素材？" onConfirm={() => handleDelete(asset.id)} okText="删除" cancelText="取消">
                  <Button type="text" size="small" danger icon={<DeleteOutlined />} style={styles.actionBtn}>
                    删除
                  </Button>
                </Popconfirm>
              </div>
            )}
          </div>
        </Card>
      </Col>
    )
  }

  const renderContent = () => {
    if (filteredAssets.length === 0) {
      return (
        <EmptyState
          icon={<FolderOutlined />}
          title="暂无素材"
          description={`上传你的第一个${activeTab === 'image' ? '图片' : activeTab === 'bgm' ? 'BGM' : '视频'}素材`}
          action={
            <Upload
              accept={ACCEPT_MAP[activeTab]}
              multiple
              showUploadList={false}
              beforeUpload={handleUpload}
            >
              <Button type="primary" icon={<UploadOutlined />}>上传素材</Button>
            </Upload>
          }
        />
      )
    }

    return (
      <Row gutter={[16, 16]}>
        {filteredAssets.map((asset) => {
          if (asset.type === 'image') return renderImageCard(asset)
          if (asset.type === 'bgm') return renderBgmCard(asset)
          return renderVideoCard(asset)
        })}
      </Row>
    )
  }

  const tabItems = [
    { key: 'image', label: '图片' },
    { key: 'bgm', label: 'BGM' },
    { key: 'video', label: '视频' }
  ]

  return (
    <div>
      <PageHeader title="素材库" subtitle="管理图片、BGM和视频素材" />

      <Tabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as AssetType)}
        items={tabItems}
        tabBarExtraContent={
          <Upload
            accept={ACCEPT_MAP[activeTab]}
            multiple
            showUploadList={false}
            beforeUpload={handleUpload}
          >
            <Button type="primary" icon={<UploadOutlined />}>上传素材</Button>
          </Upload>
        }
      />

      {renderContent()}

      <Modal
        title="编辑标签"
        open={tagModalOpen}
        onOk={handleTagSave}
        onCancel={() => { setTagModalOpen(false); setEditingAsset(null) }}
        okText="保存"
        cancelText="取消"
      >
        <p style={{ color: themeToken.colors.textSecondary, marginBottom: 12 }}>
          添加标签用于工作流中关键词匹配素材
        </p>
        <Select
          mode="tags"
          style={{ width: '100%' }}
          placeholder="输入标签后按回车添加"
          value={editingTags}
          onChange={setEditingTags}
        />
      </Modal>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  card: {
    background: themeToken.colors.bgSecondary,
    borderRadius: themeToken.borderRadius,
    overflow: 'hidden',
    transition: 'border-color 0.2s ease'
  },
  preview: {
    width: '100%',
    aspectRatio: '16 / 9',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  audioIconWrap: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cardBody: {
    padding: 12
  },
  cardName: {
    color: themeToken.colors.textPrimary,
    fontSize: 14,
    fontWeight: 600,
    marginBottom: 4,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },
  cardMeta: {
    color: themeToken.colors.textSecondary,
    fontSize: 12,
    marginBottom: 6
  },
  tagRow: {
    display: 'flex',
    gap: 4,
    marginBottom: 8,
    flexWrap: 'wrap'
  },
  tagChip: {
    background: themeToken.colors.bgTertiary,
    color: themeToken.colors.textSecondary,
    fontSize: 11,
    padding: '1px 6px',
    borderRadius: 4
  },
  actions: {
    display: 'flex',
    gap: 4,
    marginTop: 4
  },
  actionBtn: {
    color: themeToken.colors.textSecondary,
    fontSize: 12,
    padding: '0 4px'
  }
}
