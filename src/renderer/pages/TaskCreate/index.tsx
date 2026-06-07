import { useState } from 'react'
import { Steps, Button, Space, Card, InputNumber, Select, Slider, Upload, Radio, Input, message } from 'antd'
import { useNavigate } from 'react-router'
import { PageHeader } from '@renderer/components/common/PageHeader'
import { FileDropZone } from '@renderer/components/file/FileDropZone'
import { FileListTable } from '@renderer/components/file/FileListTable'
import { useFileStore } from '@renderer/stores/file-store'
import { useTaskStore } from '@renderer/stores/task-store'
import { createTask } from '@renderer/api/endpoints/tasks'
import { TASK_TYPE_LABELS } from '@renderer/types/task'
import { themeToken } from '@renderer/styles/theme'
import type { TaskType, TaskConfig } from '@renderer/types/task'
import type { CSSProperties } from 'react'

const taskTypes: { value: TaskType; label: string; desc: string }[] = [
  { value: 'trim', label: TASK_TYPE_LABELS.trim, desc: '裁剪视频片段，设置起止时间' },
  { value: 'watermark', label: TASK_TYPE_LABELS.watermark, desc: '批量添加文字或图片水印' },
  { value: 'transcode', label: TASK_TYPE_LABELS.transcode, desc: '转换格式、分辨率、码率' },
  { value: 'subtitle', label: TASK_TYPE_LABELS.subtitle, desc: '添加字幕文件，自定义样式' }
]

export function TaskCreate() {
  const navigate = useNavigate()
  const files = useFileStore((s) => s.files)
  const clearFiles = useFileStore((s) => s.clearFiles)
  const addTask = useTaskStore((s) => s.addTask)
  const [current, setCurrent] = useState(0)
  const [taskType, setTaskType] = useState<TaskType>('trim')
  const [taskName, setTaskName] = useState('')
  const [outputDir, setOutputDir] = useState('')
  const [namingPattern, setNamingPattern] = useState('{original}_{type}')
  const [submitting, setSubmitting] = useState(false)
  const [config, setConfig] = useState<TaskConfig>({
    type: 'trim',
    segments: [{ start: 0, end: 0 }]
  })

  const steps = [
    { title: '选择文件', description: '添加要处理的视频文件' },
    { title: '配置操作', description: '设置处理参数' },
    { title: '确认提交', description: '检查并提交任务' }
  ]

  const canNext = () => {
    if (current === 0) return files.length > 0
    if (current === 1) return true
    return false
  }

  const handleBrowse = async () => {
    const paths = await window.api.selectFiles()
    return paths
  }

  const handleSelectOutputDir = async () => {
    const dir = await window.api.selectFolder()
    if (dir) setOutputDir(dir)
  }

  const handleSubmit = async () => {
    if (!taskName) {
      message.warning('请输入任务名称')
      return
    }
    setSubmitting(true)
    try {
      const task = await createTask({
        name: taskName,
        type: taskType,
        files: files.map((f) => ({ path: f.path, name: f.name, size: f.size })),
        config,
        outputDir
      })
      addTask(task)
      message.success('任务创建成功')
      navigate(`/tasks/${task.id}`)
    } catch (err) {
      message.error(err instanceof Error ? err.message : '创建失败')
    } finally {
      setSubmitting(false)
    }
  }

  const renderStepContent = () => {
    switch (current) {
      case 0:
        return (
          <Card style={styles.card}>
            <FileDropZone onBrowse={handleBrowse} />
            {files.length > 0 && <FileListTable />}
          </Card>
        )
      case 1:
        return (
          <Card style={styles.card}>
            <div style={{ marginBottom: 24 }}>
              <h3 style={{ color: '#e8e8f0', marginBottom: 16 }}>选择操作类型</h3>
              <Radio.Group
                value={taskType}
                onChange={(e) => {
                  setTaskType(e.target.value)
                }}
                style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}
              >
                {taskTypes.map((t) => (
                  <Radio.Button key={t.value} value={t.value} style={styles.typeRadio}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{t.label}</div>
                      <div style={{ fontSize: 12, color: '#a0a0b8', marginTop: 4 }}>{t.desc}</div>
                    </div>
                  </Radio.Button>
                ))}
              </Radio.Group>
            </div>
            {renderConfigPanel()}
          </Card>
        )
      case 2:
        return (
          <Card style={styles.card}>
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              <div>
                <label style={styles.label}>任务名称</label>
                <Input
                  value={taskName}
                  onChange={(e) => setTaskName(e.target.value)}
                  placeholder="请输入任务名称"
                  style={{ marginTop: 4 }}
                />
              </div>
              <div>
                <label style={styles.label}>输出目录</label>
                <Space.Compact style={{ width: '100%', marginTop: 4 }}>
                  <Input value={outputDir} readOnly placeholder="选择输出目录" />
                  <Button type="primary" onClick={handleSelectOutputDir}>
                    浏览
                  </Button>
                </Space.Compact>
              </div>
              <div>
                <label style={styles.label}>命名规则</label>
                <Input
                  value={namingPattern}
                  onChange={(e) => setNamingPattern(e.target.value)}
                  placeholder="{original}_{type}"
                  style={{ marginTop: 4 }}
                />
                <div style={{ color: '#6a6a88', fontSize: 12, marginTop: 4 }}>
                  可用变量: {'{original}'} 原文件名, {'{type}'} 操作类型, {'{date}'} 日期
                </div>
              </div>
              <div style={styles.summary}>
                <div style={{ color: '#a0a0b8' }}>
                  文件数: <span style={{ color: '#e8e8f0' }}>{files.length}</span>
                </div>
                <div style={{ color: '#a0a0b8' }}>
                  操作类型: <span style={{ color: '#e8e8f0' }}>{TASK_TYPE_LABELS[taskType]}</span>
                </div>
              </div>
            </Space>
          </Card>
        )
      default:
        return null
    }
  }

  const renderConfigPanel = () => {
    switch (taskType) {
      case 'trim':
        return (
          <div>
            <h3 style={{ color: '#e8e8f0', marginBottom: 16 }}>裁剪配置</h3>
            <Space direction="vertical" size={12}>
              <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                <span style={{ color: '#a0a0b8' }}>开始时间(秒):</span>
                <InputNumber
                  min={0}
                  value={(config as { segments: Array<{ start: number; end: number }> }).segments[0]?.start ?? 0}
                  onChange={(v) =>
                    setConfig({ ...config, segments: [{ start: v ?? 0, end: (config as { segments: Array<{ start: number; end: number }> }).segments[0]?.end ?? 0 }] } as TaskConfig)
                  }
                />
                <span style={{ color: '#a0a0b8' }}>结束时间(秒):</span>
                <InputNumber
                  min={0}
                  value={(config as { segments: Array<{ start: number; end: number }> }).segments[0]?.end ?? 0}
                  onChange={(v) =>
                    setConfig({ ...config, segments: [{ start: (config as { segments: Array<{ start: number; end: number }> }).segments[0]?.start ?? 0, end: v ?? 0 }] } as TaskConfig)
                  }
                />
              </div>
            </Space>
          </div>
        )
      case 'watermark':
        return (
          <div>
            <h3 style={{ color: '#e8e8f0', marginBottom: 16 }}>水印配置</h3>
            <Space direction="vertical" size={12}>
              <Upload beforeUpload={() => false} maxCount={1}>
                <Button>选择水印图片</Button>
              </Upload>
              <div>
                <span style={{ color: '#a0a0b8' }}>位置:</span>
                <Select
                  style={{ width: 160, marginLeft: 8 }}
                  value={(config as { position: string }).position ?? 'bottom-right'}
                  onChange={(v) => setConfig({ ...config, position: v } as TaskConfig)}
                  options={[
                    { value: 'top-left', label: '左上' },
                    { value: 'top-center', label: '上中' },
                    { value: 'top-right', label: '右上' },
                    { value: 'center', label: '居中' },
                    { value: 'bottom-left', label: '左下' },
                    { value: 'bottom-center', label: '下中' },
                    { value: 'bottom-right', label: '右下' }
                  ]}
                />
              </div>
              <div>
                <span style={{ color: '#a0a0b8' }}>透明度:</span>
                <Slider
                  min={0}
                  max={100}
                  value={(config as { opacity: number }).opacity ?? 80}
                  onChange={(v) => setConfig({ ...config, opacity: v } as TaskConfig)}
                  style={{ width: 200, marginLeft: 8, display: 'inline-block', verticalAlign: 'middle' }}
                />
              </div>
            </Space>
          </div>
        )
      case 'transcode':
        return (
          <div>
            <h3 style={{ color: '#e8e8f0', marginBottom: 16 }}>转码配置</h3>
            <Space direction="vertical" size={12}>
              <div>
                <span style={{ color: '#a0a0b8' }}>输出格式:</span>
                <Select
                  style={{ width: 120, marginLeft: 8 }}
                  value={(config as { format: string }).format ?? 'mp4'}
                  onChange={(v) => setConfig({ ...config, format: v } as TaskConfig)}
                  options={[
                    { value: 'mp4', label: 'MP4' },
                    { value: 'avi', label: 'AVI' },
                    { value: 'mov', label: 'MOV' },
                    { value: 'mkv', label: 'MKV' },
                    { value: 'webm', label: 'WebM' }
                  ]}
                />
              </div>
              <div>
                <span style={{ color: '#a0a0b8' }}>分辨率:</span>
                <Select
                  style={{ width: 160, marginLeft: 8 }}
                  value={(config as { resolution: string }).resolution ?? '1080p'}
                  onChange={(v) => setConfig({ ...config, resolution: v } as TaskConfig)}
                  options={[
                    { value: '4k', label: '4K (3840x2160)' },
                    { value: '1080p', label: '1080p (1920x1080)' },
                    { value: '720p', label: '720p (1280x720)' },
                    { value: '480p', label: '480p (854x480)' }
                  ]}
                />
              </div>
              <div>
                <span style={{ color: '#a0a0b8' }}>编码器:</span>
                <Select
                  style={{ width: 120, marginLeft: 8 }}
                  value={(config as { codec: string }).codec ?? 'h264'}
                  onChange={(v) => setConfig({ ...config, codec: v } as TaskConfig)}
                  options={[
                    { value: 'h264', label: 'H.264' },
                    { value: 'h265', label: 'H.265' },
                    { value: 'vp9', label: 'VP9' },
                    { value: 'av1', label: 'AV1' }
                  ]}
                />
              </div>
            </Space>
          </div>
        )
      case 'subtitle':
        return (
          <div>
            <h3 style={{ color: '#e8e8f0', marginBottom: 16 }}>字幕配置</h3>
            <Space direction="vertical" size={12}>
              <Upload beforeUpload={() => false} maxCount={1} accept=".srt,.ass,.vtt">
                <Button>选择字幕文件</Button>
              </Upload>
              <div>
                <span style={{ color: '#a0a0b8' }}>字体大小:</span>
                <InputNumber
                  min={12}
                  max={72}
                  value={(config as { fontSize: number }).fontSize ?? 24}
                  onChange={(v) => setConfig({ ...config, fontSize: v ?? 24 } as TaskConfig)}
                  style={{ marginLeft: 8 }}
                />
              </div>
              <div>
                <span style={{ color: '#a0a0b8' }}>位置:</span>
                <Select
                  style={{ width: 120, marginLeft: 8 }}
                  value={(config as { position: string }).position ?? 'bottom'}
                  onChange={(v) => setConfig({ ...config, position: v as 'top' | 'bottom' } as TaskConfig)}
                  options={[
                    { value: 'top', label: '顶部' },
                    { value: 'bottom', label: '底部' }
                  ]}
                />
              </div>
            </Space>
          </div>
        )
    }
  }

  return (
    <div>
      <PageHeader title="创建任务" subtitle="配置并提交批量剪辑任务" />

      <Steps current={current} items={steps} style={{ marginBottom: 32 }} />

      {renderStepContent()}

      <div style={{ marginTop: 24, display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
        {current > 0 && (
          <Button onClick={() => setCurrent(current - 1)}>上一步</Button>
        )}
        {current < steps.length - 1 && (
          <Button type="primary" disabled={!canNext()} onClick={() => setCurrent(current + 1)}>
            下一步
          </Button>
        )}
        {current === steps.length - 1 && (
          <Button type="primary" loading={submitting} onClick={handleSubmit}>
            提交任务
          </Button>
        )}
        <Button onClick={() => { clearFiles(); navigate('/') }}>取消</Button>
      </div>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  card: {
    background: themeToken.colors.bgSecondary,
    border: `1px solid ${themeToken.colors.borderBase}`,
    borderRadius: themeToken.borderRadius
  },
  typeRadio: {
    height: 'auto',
    padding: '12px 20px',
    background: themeToken.colors.bgTertiary
  },
  label: {
    color: '#a0a0b8',
    fontSize: 13
  },
  summary: {
    display: 'flex',
    gap: 32,
    padding: 16,
    background: themeToken.colors.bgTertiary,
    borderRadius: themeToken.borderRadius,
    marginTop: 8
  }
}
