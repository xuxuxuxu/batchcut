import { useState, useMemo, CSSProperties } from 'react'
import {
  Card,
  Button,
  Input,
  Tag,
  Select,
  Checkbox,
  Table,
  Space,
  Progress,
  Collapse,
  Empty,
  App
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  ThunderboltOutlined,
  SearchOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  SyncOutlined,
  CloseCircleOutlined,
  PlayCircleOutlined,
  DownloadOutlined,
  RedoOutlined,
  ScissorOutlined
} from '@ant-design/icons'
import { PageHeader } from '@renderer/components/common/PageHeader'
import { useVideoStore } from '@renderer/stores/video-store'
import { useTemplateStore } from '@renderer/stores/template-store'
import { themeToken } from '@renderer/styles/theme'
import { executeWorkflow } from '@renderer/api/aliyun/workflow'
import type { GeneratedVideo } from '@renderer/stores/video-store'
import type { EditingTemplate } from '@renderer/types/template'

// ─── 类型定义 ────────────────────────────────────────────────────────

type BatchTaskStatus = 'pending' | 'processing' | 'completed' | 'failed'

interface BatchTaskItem {
  id: string
  videoId: string
  videoName: string
  templateName: string
  status: BatchTaskStatus
  progress: number
  startTime: string
  completedTime?: string
  outputUrl?: string
  error?: string
}

// ─── 工具函数 ────────────────────────────────────────────────────────

const FEATURE_LABELS: Record<string, string> = {
  title: '标题',
  subtitle: '字幕',
  illustration: '插图',
  bgm: 'BGM',
  sfx: '音效'
}

function getEnabledFeatures(template: EditingTemplate): string[] {
  const features: string[] = []
  if (template.titleConfig?.enabled) features.push('title')
  if (template.subtitleConfig?.enabled) features.push('subtitle')
  if (template.illustrationConfig?.enabled) features.push('illustration')
  if (template.bgmConfig?.enabled) features.push('bgm')
  if (template.sfxConfig?.enabled) features.push('sfx')
  return features
}

function formatDuration(seconds?: number): string {
  if (!seconds) return '--'
  const m = Math.floor(seconds / 60)
  const s = Math.round(seconds % 60)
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

// ─── 组件 ────────────────────────────────────────────────────────────

export function BatchTask() {
  const { message } = App.useApp()
  const videos = useVideoStore((s) => s.videos)
  const templates = useTemplateStore((s) => s.templates)

  // 上半部分：发起新任务
  const [selectedVideoIds, setSelectedVideoIds] = useState<string[]>([])
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null)
  const [searchText, setSearchText] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // 下半部分：任务列表
  const [tasks, setTasks] = useState<BatchTaskItem[]>([])
  const [statusFilter, setStatusFilter] = useState<BatchTaskStatus | 'all'>('all')

  // 筛选出 source=avatar 且 completed 的视频
  const avatarVideos = useMemo(
    () => videos.filter((v) => v.source === 'avatar' && v.status === 'completed'),
    [videos]
  )

  // 搜索过滤
  const filteredVideos = useMemo(() => {
    if (!searchText.trim()) return avatarVideos
    const keyword = searchText.toLowerCase()
    return avatarVideos.filter((v) => v.title.toLowerCase().includes(keyword))
  }, [avatarVideos, searchText])

  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId)

  // 全选/反选
  const allSelected = filteredVideos.length > 0 && filteredVideos.every((v) => selectedVideoIds.includes(v.id))
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      const allIds = filteredVideos.map((v) => v.id)
      setSelectedVideoIds((prev) => Array.from(new Set([...prev, ...allIds])))
    } else {
      const filteredIds = new Set(filteredVideos.map((v) => v.id))
      setSelectedVideoIds((prev) => prev.filter((id) => !filteredIds.has(id)))
    }
  }

  const handleToggleVideo = (videoId: string, checked: boolean) => {
    if (checked) {
      setSelectedVideoIds((prev) => [...prev, videoId])
    } else {
      setSelectedVideoIds((prev) => prev.filter((id) => id !== videoId))
    }
  }

  // 发起批量剪辑
  const handleStartBatch = async () => {
    if (selectedVideoIds.length === 0) {
      message.warning('请至少选择一个视频')
      return
    }
    if (!selectedTemplate) {
      message.warning('请选择一个剪辑模板')
      return
    }

    setSubmitting(true)
    const selectedVids = avatarVideos.filter((v) => selectedVideoIds.includes(v.id))
    const batchId = Date.now().toString()

    // 创建任务记录
    const newTasks: BatchTaskItem[] = selectedVids.map((v, idx) => ({
      id: `${batchId}-${idx}`,
      videoId: v.id,
      videoName: v.title,
      templateName: selectedTemplate.name,
      status: 'pending' as BatchTaskStatus,
      progress: 0,
      startTime: new Date().toISOString()
    }))

    setTasks((prev) => [...newTasks, ...prev])

    // 逐个执行剪辑
    for (let i = 0; i < selectedVids.length; i++) {
      const video = selectedVids[i]
      const taskId = newTasks[i].id

      // 更新为处理中
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: 'processing' as BatchTaskStatus } : t))
      )

      try {
        // 调用 executeWorkflow —— 由于该模块正在被修改，这里用 try/catch 保护
        // video 来自 video-store，是已生成的数字人视频，需要把 videoUrl 转为 File 对象
        // 实际调用时需要适配，这里先用 placeholder 模式：
        const result = await executeWorkflow({
          videoFile: new File([], video.title), // placeholder: 实际应从URL获取
          template: selectedTemplate,
          taskName: `batch-${video.title}`,
          onProgress: (_stage, progress, _msg) => {
            setTasks((prev) =>
              prev.map((t) => (t.id === taskId ? { ...t, progress } : t))
            )
          }
        })

        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: result.success ? 'completed' : 'failed',
                  progress: result.success ? 100 : t.progress,
                  completedTime: new Date().toISOString(),
                  outputUrl: result.outputUrl,
                  error: result.error
                }
              : t
          )
        )
      } catch (error) {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: 'failed',
                  error: error instanceof Error ? error.message : '处理失败',
                  completedTime: new Date().toISOString()
                }
              : t
          )
        )
      }
    }

    setSubmitting(false)
    setSelectedVideoIds([])
    message.success('批量剪辑已完成')
  }

  // 重试失败任务
  const handleRetry = (taskItem: BatchTaskItem) => {
    // 将任务状态重置为 pending，然后重新执行
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskItem.id ? { ...t, status: 'pending', progress: 0, error: undefined } : t
      )
    )
    message.info('重试功能将在工作流稳定后完善')
  }

  // 任务状态筛选
  const filteredTasks = useMemo(() => {
    if (statusFilter === 'all') return tasks
    return tasks.filter((t) => t.status === statusFilter)
  }, [tasks, statusFilter])

  // 表格列定义
  const columns: ColumnsType<BatchTaskItem> = [
    {
      title: '视频名称',
      dataIndex: 'videoName',
      key: 'videoName',
      ellipsis: true,
      width: 200
    },
    {
      title: '使用模板',
      dataIndex: 'templateName',
      key: 'templateName',
      width: 140
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (status: BatchTaskStatus) => {
        const map: Record<BatchTaskStatus, { color: string; icon: React.ReactNode; text: string }> = {
          pending: { color: 'default', icon: <ClockCircleOutlined />, text: '等待中' },
          processing: { color: 'processing', icon: <SyncOutlined spin />, text: '处理中' },
          completed: { color: 'success', icon: <CheckCircleOutlined />, text: '已完成' },
          failed: { color: 'error', icon: <CloseCircleOutlined />, text: '失败' }
        }
        const item = map[status]
        return <Tag color={item.color} icon={item.icon}>{item.text}</Tag>
      }
    },
    {
      title: '进度',
      dataIndex: 'progress',
      key: 'progress',
      width: 160,
      render: (progress: number, record: BatchTaskItem) => {
        if (record.status === 'pending') return <span style={{ color: themeToken.colors.textTertiary }}>--</span>
        return (
          <Progress
            percent={progress}
            size="small"
            strokeColor={
              record.status === 'failed'
                ? themeToken.colors.accentError
                : record.status === 'completed'
                  ? themeToken.colors.accentSuccess
                  : themeToken.colors.accentPrimary
            }
            trailColor={themeToken.colors.bgElevated}
          />
        )
      }
    },
    {
      title: '开始时间',
      dataIndex: 'startTime',
      key: 'startTime',
      width: 130,
      render: (t: string) => <span style={{ color: themeToken.colors.textSecondary }}>{formatTime(t)}</span>
    },
    {
      title: '完成时间',
      dataIndex: 'completedTime',
      key: 'completedTime',
      width: 130,
      render: (t?: string) => (
        <span style={{ color: themeToken.colors.textSecondary }}>{t ? formatTime(t) : '--'}</span>
      )
    },
    {
      title: '操作',
      key: 'actions',
      width: 140,
      render: (_: unknown, record: BatchTaskItem) => {
        if (record.status === 'completed') {
          return (
            <Space size={4}>
              <Button
                type="link"
                size="small"
                icon={<PlayCircleOutlined />}
                onClick={() => record.outputUrl && window.open(record.outputUrl)}
              >
                预览
              </Button>
              <Button
                type="link"
                size="small"
                icon={<DownloadOutlined />}
                onClick={() => record.outputUrl && window.open(record.outputUrl)}
              >
                下载
              </Button>
            </Space>
          )
        }
        if (record.status === 'failed') {
          return (
            <Button type="link" size="small" icon={<RedoOutlined />} onClick={() => handleRetry(record)}>
              重试
            </Button>
          )
        }
        return null
      }
    }
  ]

  const canSubmit = selectedVideoIds.length > 0 && selectedTemplate != null && !submitting

  return (
    <div>
      <PageHeader title="批量任务" subtitle="批量选中数字人视频，一键按模板剪辑" />

      {/* ── 上半部分：发起新任务 ─────────────────────────── */}
      <Collapse
        defaultActiveKey={['create']}
        style={{ marginBottom: 24, background: themeToken.colors.bgSecondary, border: `1px solid ${themeToken.colors.borderBase}` }}
        items={[
          {
            key: 'create',
            label: (
              <span style={{ color: themeToken.colors.textPrimary, fontWeight: 600 }}>
                <ThunderboltOutlined style={{ marginRight: 8 }} />
                发起新的批量剪辑
              </span>
            ),
            children: (
              <div style={styles.createSection}>
                <div style={styles.createBody}>
                  {/* 左侧：视频选择 */}
                  <div style={styles.videoSelectArea}>
                    <div style={styles.sectionHeader}>
                      <span style={styles.sectionTitle}>选择数字人视频</span>
                      <Checkbox
                        checked={allSelected}
                        indeterminate={selectedVideoIds.length > 0 && !allSelected}
                        onChange={(e) => handleSelectAll(e.target.checked)}
                      >
                        <span style={{ color: themeToken.colors.textSecondary, fontSize: 12 }}>全选</span>
                      </Checkbox>
                    </div>

                    <Input
                      prefix={<SearchOutlined style={{ color: themeToken.colors.textTertiary }} />}
                      placeholder="搜索视频名称..."
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      style={{ marginBottom: 12 }}
                      allowClear
                    />

                    <div style={styles.videoList}>
                      {filteredVideos.length === 0 ? (
                        <Empty
                          description="暂无可用的数字人视频"
                          image={Empty.PRESENTED_IMAGE_SIMPLE}
                          style={{ padding: 24 }}
                        />
                      ) : (
                        filteredVideos.map((video) => (
                          <div
                            key={video.id}
                            style={{
                              ...styles.videoItem,
                              border: selectedVideoIds.includes(video.id)
                                ? `1px solid ${themeToken.colors.accentPrimary}`
                                : `1px solid ${themeToken.colors.borderBase}`
                            }}
                          >
                            <Checkbox
                              checked={selectedVideoIds.includes(video.id)}
                              onChange={(e) => handleToggleVideo(video.id, e.target.checked)}
                            />
                            <div style={styles.videoThumb}>
                              {video.thumbnailUrl ? (
                                <img src={video.thumbnailUrl} alt="" style={styles.thumbImg} />
                              ) : (
                                <div style={styles.thumbPlaceholder}>
                                  <PlayCircleOutlined style={{ fontSize: 16, color: themeToken.colors.textTertiary }} />
                                </div>
                              )}
                            </div>
                            <div style={styles.videoInfo}>
                              <div style={styles.videoName}>{video.title}</div>
                              <div style={styles.videoMeta}>
                                {formatDuration(video.duration)} · {formatTime(video.createdAt)}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div style={styles.selectedCount}>
                      已选中 <span style={{ color: themeToken.colors.accentPrimary, fontWeight: 600 }}>{selectedVideoIds.length}</span> 个视频
                    </div>
                  </div>

                  {/* 右侧：模板选择 */}
                  <div style={styles.templateSelectArea}>
                    <div style={styles.sectionHeader}>
                      <span style={styles.sectionTitle}>选择剪辑模板</span>
                    </div>

                    <Select
                      placeholder="请选择模板"
                      value={selectedTemplateId}
                      onChange={(val) => setSelectedTemplateId(val)}
                      style={{ width: '100%', marginBottom: 16 }}
                      options={templates.map((t) => ({ value: t.id, label: t.name }))}
                      allowClear
                    />

                    {selectedTemplate && (
                      <Card size="small" style={styles.templateInfo}>
                        <div style={styles.templateInfoName}>{selectedTemplate.name}</div>
                        {selectedTemplate.description && (
                          <div style={styles.templateInfoDesc}>{selectedTemplate.description}</div>
                        )}
                        <div style={styles.templateFeatures}>
                          {getEnabledFeatures(selectedTemplate).map((f) => (
                            <Tag key={f} style={styles.featureTag}>
                              {FEATURE_LABELS[f]}
                            </Tag>
                          ))}
                        </div>
                        <div style={styles.templateMeta}>
                          输出: {selectedTemplate.outputConfig?.resolution} / {selectedTemplate.outputConfig?.quality}
                        </div>
                      </Card>
                    )}
                  </div>
                </div>

                {/* 底部操作栏 */}
                <div style={styles.actionBar}>
                  <Button
                    type="primary"
                    size="large"
                    icon={<ScissorOutlined />}
                    disabled={!canSubmit}
                    loading={submitting}
                    onClick={handleStartBatch}
                  >
                    开始批量剪辑
                  </Button>
                </div>
              </div>
            )
          }
        ]}
      />

      {/* ── 下半部分：任务状态列表 ─────────────────────── */}
      <Card
        style={styles.taskCard}
        title={
          <span style={{ color: themeToken.colors.textPrimary }}>
            <ScissorOutlined style={{ marginRight: 8 }} />
            剪辑任务列表
          </span>
        }
        extra={
          <Select
            value={statusFilter}
            onChange={(val) => setStatusFilter(val)}
            style={{ width: 120 }}
            options={[
              { value: 'all', label: '全部' },
              { value: 'pending', label: '等待中' },
              { value: 'processing', label: '处理中' },
              { value: 'completed', label: '已完成' },
              { value: 'failed', label: '失败' }
            ]}
          />
        }
      >
        <Table
          dataSource={filteredTasks}
          columns={columns}
          rowKey="id"
          size="small"
          pagination={{ pageSize: 10 }}
          locale={{ emptyText: <Empty description="暂无任务记录" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
        />
      </Card>
    </div>
  )
}

// ─── 样式 ────────────────────────────────────────────────────────────

const styles: Record<string, CSSProperties> = {
  createSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16
  },
  createBody: {
    display: 'flex',
    gap: 24
  },
  videoSelectArea: {
    flex: 1,
    minWidth: 0
  },
  templateSelectArea: {
    width: 300,
    flexShrink: 0
  },
  sectionHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  sectionTitle: {
    color: themeToken.colors.textPrimary,
    fontSize: 14,
    fontWeight: 600
  },
  videoList: {
    maxHeight: 320,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 8
  },
  videoItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '8px 12px',
    borderRadius: themeToken.borderRadius,
    background: themeToken.colors.bgTertiary,
    cursor: 'pointer',
    transition: 'border-color 0.2s'
  },
  videoThumb: {
    width: 48,
    height: 36,
    borderRadius: 4,
    overflow: 'hidden',
    flexShrink: 0,
    background: themeToken.colors.bgElevated,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  thumbImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },
  thumbPlaceholder: {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  videoInfo: {
    flex: 1,
    minWidth: 0
  },
  videoName: {
    color: themeToken.colors.textPrimary,
    fontSize: 13,
    fontWeight: 500,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },
  videoMeta: {
    color: themeToken.colors.textTertiary,
    fontSize: 11,
    marginTop: 2
  },
  selectedCount: {
    color: themeToken.colors.textSecondary,
    fontSize: 13,
    marginTop: 12,
    paddingTop: 8,
    borderTop: `1px solid ${themeToken.colors.borderBase}`
  },
  templateInfo: {
    background: themeToken.colors.bgTertiary,
    border: `1px solid ${themeToken.colors.borderBase}`
  },
  templateInfoName: {
    color: themeToken.colors.textPrimary,
    fontSize: 14,
    fontWeight: 600,
    marginBottom: 4
  },
  templateInfoDesc: {
    color: themeToken.colors.textSecondary,
    fontSize: 12,
    marginBottom: 8
  },
  templateFeatures: {
    display: 'flex',
    gap: 4,
    flexWrap: 'wrap',
    marginBottom: 8
  },
  featureTag: {
    fontSize: 11,
    borderRadius: 4,
    margin: 0
  },
  templateMeta: {
    color: themeToken.colors.textTertiary,
    fontSize: 11
  },
  actionBar: {
    display: 'flex',
    justifyContent: 'flex-end',
    paddingTop: 16,
    borderTop: `1px solid ${themeToken.colors.borderBase}`
  },
  taskCard: {
    background: themeToken.colors.bgSecondary,
    border: `1px solid ${themeToken.colors.borderBase}`,
    borderRadius: themeToken.borderRadius
  }
}
