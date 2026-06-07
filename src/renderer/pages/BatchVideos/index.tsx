import { useState, useMemo, CSSProperties } from 'react'
import { Row, Col, Card, Tag, Button, Input, Select, Modal, Popconfirm, App } from 'antd'
import {
  PlayCircleOutlined,
  DownloadOutlined,
  DeleteOutlined,
  SearchOutlined,
  ScissorOutlined
} from '@ant-design/icons'
import { PageHeader } from '@renderer/components/common/PageHeader'
import { EmptyState } from '@renderer/components/common/EmptyState'
import { useVideoStore, GeneratedVideo } from '@renderer/stores/video-store'
import { themeToken } from '@renderer/styles/theme'

const STATUS_MAP: Record<string, { color: string; label: string }> = {
  generating: { color: 'blue', label: '生成中' },
  completed: { color: 'green', label: '已完成' },
  failed: { color: 'red', label: '失败' }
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

function formatDuration(seconds?: number): string {
  if (!seconds) return '--'
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function BatchVideos() {
  const { message } = App.useApp()
  const videos = useVideoStore((s) => s.videos)
  const removeVideo = useVideoStore((s) => s.removeVideo)

  const [search, setSearch] = useState('')
  const [templateFilter, setTemplateFilter] = useState('all')
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [previewVideo, setPreviewVideo] = useState<GeneratedVideo | null>(null)

  // 获取所有模板名称用于筛选
  const templateOptions = useMemo(() => {
    const names = new Set(
      videos
        .filter((v) => v.source === 'batch-edit' && v.templateName)
        .map((v) => v.templateName!)
    )
    return [
      { value: 'all', label: '全部模板' },
      ...Array.from(names).map((name) => ({ value: name, label: name }))
    ]
  }, [videos])

  const filteredVideos = useMemo(() => {
    return videos
      .filter((v) => v.source === 'batch-edit')
      .filter((v) => templateFilter === 'all' || v.templateName === templateFilter)
      .filter(
        (v) =>
          !search ||
          v.title.toLowerCase().includes(search.toLowerCase()) ||
          v.templateName?.toLowerCase().includes(search.toLowerCase())
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  }, [videos, search, templateFilter])

  const handleDelete = (id: string) => {
    removeVideo(id)
    message.success('视频已删除')
  }

  const handleDownload = (video: GeneratedVideo) => {
    if (video.videoUrl) {
      window.open(video.videoUrl, '_blank')
    }
  }

  return (
    <div>
      <PageHeader title="剪辑成品" subtitle="查看批量剪辑完成的视频" />

      {/* 工具栏 */}
      <div style={styles.toolbar}>
        <Input
          placeholder="搜索视频名称或模板..."
          prefix={<SearchOutlined />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={styles.searchInput}
          allowClear
        />
        <Select
          value={templateFilter}
          onChange={setTemplateFilter}
          options={templateOptions}
          style={styles.templateSelect}
        />
      </div>

      {/* 内容区 */}
      {filteredVideos.length === 0 ? (
        <EmptyState
          icon={<ScissorOutlined />}
          title="暂无成品视频"
          description="通过批量任务合成视频后，将在此处展示"
        />
      ) : (
        <Row gutter={[16, 16]}>
          {filteredVideos.map((video) => {
            const isHovered = hoveredId === video.id
            const gradient = getGradient(video.id)
            const statusInfo = STATUS_MAP[video.status]

            return (
              <Col key={video.id} xs={24} sm={12} md={8} lg={6}>
                <Card
                  style={{
                    ...styles.card,
                    border: isHovered
                      ? `1px solid ${themeToken.colors.accentPrimary}`
                      : `1px solid ${themeToken.colors.borderBase}`
                  }}
                  styles={{ body: { padding: 0 } }}
                  onMouseEnter={() => setHoveredId(video.id)}
                  onMouseLeave={() => setHoveredId(null)}
                >
                  {/* 封面区域 */}
                  <div
                    style={{
                      ...styles.cover,
                      background: video.thumbnailUrl
                        ? `url(${video.thumbnailUrl}) center/cover`
                        : gradient
                    }}
                  >
                    {!video.thumbnailUrl && (
                      <ScissorOutlined style={styles.coverIcon} />
                    )}
                    {/* 播放按钮覆盖层 */}
                    {isHovered && video.status === 'completed' && (
                      <div
                        style={styles.playOverlay}
                        onClick={() => setPreviewVideo(video)}
                      >
                        <PlayCircleOutlined style={styles.playIcon} />
                      </div>
                    )}
                    {/* 时长标签 */}
                    {video.duration && (
                      <span style={styles.durationBadge}>
                        {formatDuration(video.duration)}
                      </span>
                    )}
                  </div>

                  {/* 信息区域 */}
                  <div style={styles.cardBody}>
                    <div style={styles.cardTitle}>{video.title}</div>
                    {video.templateName && (
                      <div style={styles.cardMeta}>模板：{video.templateName}</div>
                    )}
                    <div style={styles.cardMeta}>{formatTime(video.createdAt)}</div>
                    <div style={styles.cardFooter}>
                      <Tag color={statusInfo.color} style={styles.tag}>
                        {statusInfo.label}
                      </Tag>
                      <div style={styles.actions}>
                        {video.status === 'completed' && (
                          <>
                            <Button
                              type="text"
                              size="small"
                              icon={<PlayCircleOutlined />}
                              onClick={() => setPreviewVideo(video)}
                              style={styles.actionBtn}
                            />
                            <Button
                              type="text"
                              size="small"
                              icon={<DownloadOutlined />}
                              onClick={() => handleDownload(video)}
                              style={styles.actionBtn}
                            />
                          </>
                        )}
                        <Popconfirm
                          title="确定删除此视频？"
                          onConfirm={() => handleDelete(video.id)}
                          okText="删除"
                          cancelText="取消"
                        >
                          <Button
                            type="text"
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            style={styles.actionBtn}
                          />
                        </Popconfirm>
                      </div>
                    </div>
                  </div>
                </Card>
              </Col>
            )
          })}
        </Row>
      )}

      {/* 预览 Modal */}
      <Modal
        open={!!previewVideo}
        onCancel={() => setPreviewVideo(null)}
        footer={null}
        title={previewVideo?.title}
        width={720}
        destroyOnClose
      >
        {previewVideo && (
          <video
            src={previewVideo.videoUrl}
            controls
            autoPlay
            style={styles.videoPlayer}
          />
        )}
      </Modal>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  toolbar: {
    display: 'flex',
    gap: 12,
    marginBottom: 20
  },
  searchInput: {
    width: 260
  },
  templateSelect: {
    width: 160
  },
  card: {
    background: themeToken.colors.bgSecondary,
    borderRadius: themeToken.borderRadius,
    overflow: 'hidden',
    transition: 'border-color 0.2s ease'
  },
  cover: {
    width: '100%',
    aspectRatio: '16 / 9',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative'
  },
  coverIcon: {
    fontSize: 36,
    color: 'rgba(255,255,255,0.6)'
  },
  playOverlay: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(0,0,0,0.45)',
    cursor: 'pointer',
    transition: 'opacity 0.2s'
  },
  playIcon: {
    fontSize: 42,
    color: '#fff'
  },
  durationBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    background: 'rgba(0,0,0,0.7)',
    color: '#fff',
    fontSize: 11,
    padding: '2px 6px',
    borderRadius: 4
  },
  cardBody: {
    padding: 12
  },
  cardTitle: {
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
    marginBottom: 4,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },
  cardFooter: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8
  },
  tag: {
    fontSize: 11,
    margin: 0,
    borderRadius: 4
  },
  actions: {
    display: 'flex',
    gap: 2
  },
  actionBtn: {
    color: themeToken.colors.textSecondary,
    fontSize: 14,
    padding: '0 4px'
  },
  videoPlayer: {
    width: '100%',
    borderRadius: 8,
    maxHeight: '70vh'
  }
}
