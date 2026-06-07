import { useState, useEffect, useRef, CSSProperties } from 'react'
import {
  Card,
  Select,
  Input,
  Button,
  Tag,
  Typography,
  Space,
  Badge,
  message,
  Avatar,
  Empty
} from 'antd'
import {
  PlayCircleOutlined,
  CopyOutlined,
  DeleteOutlined,
  RedoOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  LoadingOutlined,
  ClockCircleOutlined,
  LinkOutlined
} from '@ant-design/icons'
import { useSearchParams, useNavigate } from 'react-router'
import { PageHeader } from '@renderer/components/common/PageHeader'
import { useAvatarStore } from '@renderer/stores/avatar-store'
import { useFileStore } from '@renderer/stores/file-store'
import { generateAvatarVideo } from '@renderer/api/lightx2v'
import { themeToken } from '@renderer/styles/theme'
import type { AvatarModel, AvatarGenerationTask } from '@renderer/types/digital-avatar'

const { TextArea } = Input
const { Text, Paragraph } = Typography

const TEXT_SEPARATOR = '---'
const MAX_TEXT_LENGTH = 5000

export function AvatarGenerate() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const models = useAvatarStore((s) => s.models)
  const tasks = useAvatarStore((s) => s.tasks)
  const addTask = useAvatarStore((s) => s.addTask)
  const updateTask = useAvatarStore((s) => s.updateTask)
  const clearCompletedTasks = useAvatarStore((s) => s.clearCompletedTasks)
  const addFiles = useFileStore((s) => s.addFiles)

  const [selectedModelId, setSelectedModelId] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [generating, setGenerating] = useState(false)
  const abortRef = useRef(false)

  // 从 URL query 参数预选模特
  useEffect(() => {
    const modelId = searchParams.get('modelId')
    if (modelId) {
      const found = models.find((m) => m.id === modelId)
      if (found) {
        setSelectedModelId(modelId)
      }
    } else if (models.length > 0 && !selectedModelId) {
      setSelectedModelId(models[0].id)
    }
  }, [searchParams, models])

  const selectedModel = models.find((m) => m.id === selectedModelId) || null

  // 计算分段
  const segments = text
    .split(TEXT_SEPARATOR)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
  const isBatch = segments.length > 1

  // 排序后的任务列表（最新在上）
  const sortedTasks = [...tasks].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )

  const handleGenerate = async () => {
    if (!selectedModel) {
      message.warning('请先选择一个模特')
      return
    }
    if (segments.length === 0) {
      message.warning('请输入要播报的文本内容')
      return
    }

    setGenerating(true)
    abortRef.current = false

    // 顺序执行每段文本
    for (const segment of segments) {
      if (abortRef.current) break

      const task = addTask({
        modelId: selectedModel.id,
        text: segment,
        status: 'pending'
      })

      try {
        const videoUrl = await generateAvatarVideo({
          text: segment,
          imageUrl: selectedModel.imageUrl,
          voiceConfig: {
            speakerId: selectedModel.voiceConfig.speakerId,
            speed: selectedModel.voiceConfig.speed,
            volume: selectedModel.voiceConfig.volume,
            style: selectedModel.voiceConfig.style,
            language: selectedModel.voiceConfig.language
          },
          prompt: selectedModel.defaultPrompt,
          modelCls: selectedModel.generationModel,
          onProgress: (stage, detail) => {
            if (stage === 'tts' || stage === 'image' || stage === 'audio') {
              updateTask(task.id, { status: 'tts_processing' })
            } else if (stage === 'submit' || stage === 'processing') {
              updateTask(task.id, { status: 'video_processing' })
            } else if (stage === 'done' && detail) {
              updateTask(task.id, {
                status: 'completed',
                resultVideoUrl: detail,
                completedAt: new Date().toISOString()
              })
            }
          }
        })

        // 确保最终状态更新
        updateTask(task.id, {
          status: 'completed',
          resultVideoUrl: videoUrl,
          completedAt: new Date().toISOString()
        })
      } catch (error) {
        console.error('[AvatarGenerate] 生成失败:', error)
        const errMsg = error instanceof Error ? error.message : '生成失败'
        updateTask(task.id, { status: 'failed', error: errMsg })
      }
    }

    setGenerating(false)
  }

  const handleRetry = async (task: AvatarGenerationTask) => {
    const model = models.find((m) => m.id === task.modelId)
    if (!model) {
      message.error('关联的模特已被删除')
      return
    }

    updateTask(task.id, { status: 'pending', error: undefined })

    try {
      const videoUrl = await generateAvatarVideo({
        text: task.text,
        imageUrl: model.imageUrl,
        voiceConfig: {
          speakerId: model.voiceConfig.speakerId,
          speed: model.voiceConfig.speed,
          volume: model.voiceConfig.volume,
          style: model.voiceConfig.style,
          language: model.voiceConfig.language
        },
        prompt: model.defaultPrompt,
        modelCls: model.generationModel,
        onProgress: (stage, detail) => {
          if (stage === 'tts' || stage === 'image' || stage === 'audio') {
            updateTask(task.id, { status: 'tts_processing' })
          } else if (stage === 'submit' || stage === 'processing') {
            updateTask(task.id, { status: 'video_processing' })
          } else if (stage === 'done' && detail) {
            updateTask(task.id, {
              status: 'completed',
              resultVideoUrl: detail,
              completedAt: new Date().toISOString()
            })
          }
        }
      })

      updateTask(task.id, {
        status: 'completed',
        resultVideoUrl: videoUrl,
        completedAt: new Date().toISOString()
      })
    } catch (error) {
      console.error('[AvatarGenerate] 重试失败:', error)
      const errMsg = error instanceof Error ? error.message : '重试失败'
      updateTask(task.id, { status: 'failed', error: errMsg })
    }
  }

  const getStatusBadge = (status: AvatarGenerationTask['status']) => {
    switch (status) {
      case 'pending':
        return <Tag icon={<ClockCircleOutlined />} color="default">等待中</Tag>
      case 'tts_processing':
        return <Tag icon={<LoadingOutlined spin />} color="processing">语音合成中...</Tag>
      case 'video_processing':
        return <Tag icon={<LoadingOutlined spin />} color="processing">视频生成中...</Tag>
      case 'completed':
        return <Tag icon={<CheckCircleOutlined />} color="success">已完成</Tag>
      case 'failed':
        return <Tag icon={<CloseCircleOutlined />} color="error">失败</Tag>
    }
  }

  const completedCount = tasks.filter((t) => t.status === 'completed').length

  return (
    <div>
      <PageHeader
        title="数字人视频生成"
        subtitle="选择模特并输入文本，一键生成数字人播报视频"
      />

      <div style={styles.container}>
        {/* 左侧面板 - 配置区 */}
        <div style={styles.leftPanel}>
          <Card style={styles.configCard} styles={{ body: { padding: 20 } }}>
            {/* 模特选择 */}
            <div style={styles.sectionTitle}>选择模特</div>
            <Select
              style={{ width: '100%', marginBottom: 16 }}
              placeholder="选择一个模特"
              value={selectedModelId}
              onChange={(val) => setSelectedModelId(val)}
              options={models.map((m) => ({
                label: (
                  <Space>
                    <Avatar src={m.imageUrl} size="small" />
                    <span>{m.name}</span>
                  </Space>
                ),
                value: m.id
              }))}
              optionRender={(option) => {
                const model = models.find((m) => m.id === option.value)
                return (
                  <Space>
                    <Avatar src={model?.imageUrl} size="small" />
                    <span>{model?.name}</span>
                  </Space>
                )
              }}
            />

            {/* 选中模特预览 */}
            {selectedModel && (
              <div style={styles.modelPreview}>
                <img
                  src={selectedModel.imageUrl}
                  alt={selectedModel.name}
                  style={styles.modelImage}
                />
                <div style={styles.modelInfo}>
                  <Text style={{ color: themeToken.colors.textPrimary, fontWeight: 500 }}>
                    {selectedModel.name}
                  </Text>
                  <Text style={{ color: themeToken.colors.textTertiary, fontSize: 12 }}>
                    {selectedModel.voiceConfig.speakerName} · {selectedModel.generationModel}
                  </Text>
                </div>
              </div>
            )}

            {/* 文本输入区 */}
            <div style={{ ...styles.sectionTitle, marginTop: 24 }}>播报文本</div>
            <div style={{ position: 'relative' }}>
              <TextArea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="输入要播报的文本内容..."
                maxLength={MAX_TEXT_LENGTH}
                rows={8}
                showCount
                style={styles.textArea}
              />
              {isBatch && (
                <div style={styles.batchHint}>
                  使用 "---" 分隔多段文本，每段将独立生成一个视频
                </div>
              )}
            </div>

            {/* 生成按钮 */}
            <Button
              type="primary"
              size="large"
              block
              icon={<PlayCircleOutlined />}
              loading={generating}
              onClick={handleGenerate}
              style={styles.generateBtn}
            >
              {generating
                ? '生成中...'
                : isBatch
                  ? `批量生成 (${segments.length}个视频)`
                  : '生成视频'}
            </Button>
          </Card>
        </div>

        {/* 右侧面板 - 任务列表区 */}
        <div style={styles.rightPanel}>
          <Card style={styles.taskCard} styles={{ body: { padding: 20 } }}>
            <div style={styles.taskHeader}>
              <div style={styles.taskTitle}>
                生成任务
                <Badge
                  count={tasks.length}
                  style={{ backgroundColor: themeToken.colors.accentPrimary, marginLeft: 8 }}
                />
              </div>
              {completedCount > 0 && (
                <Button
                  type="text"
                  size="small"
                  icon={<DeleteOutlined />}
                  onClick={() => {
                    clearCompletedTasks()
                    message.success('已清除完成的任务')
                  }}
                  style={{ color: themeToken.colors.textSecondary }}
                >
                  清除已完成
                </Button>
              )}
            </div>

            {sortedTasks.length === 0 ? (
              <Empty
                description={
                  <Text style={{ color: themeToken.colors.textTertiary }}>
                    暂无生成任务
                  </Text>
                }
                style={{ marginTop: 60 }}
              />
            ) : (
              <div style={styles.taskList}>
                {sortedTasks.map((task) => (
                  <div key={task.id} style={styles.taskItem}>
                    <div style={styles.taskItemHeader}>
                      <Paragraph
                        style={styles.taskText}
                        ellipsis={{ rows: 2 }}
                      >
                        {task.text.length > 50
                          ? task.text.slice(0, 50) + '...'
                          : task.text}
                      </Paragraph>
                      {getStatusBadge(task.status)}
                    </div>

                    {/* 完成 - 显示视频URL */}
                    {task.status === 'completed' && task.resultVideoUrl && (
                      <div style={styles.resultArea}>
                        <Text
                          copyable={{ text: task.resultVideoUrl }}
                          style={styles.videoUrl}
                          ellipsis
                        >
                          <LinkOutlined style={{ marginRight: 4 }} />
                          {task.resultVideoUrl}
                        </Text>
                        <Space size={4} style={{ marginTop: 8 }}>
                          <Button
                            type="text"
                            size="small"
                            icon={<CopyOutlined />}
                            onClick={() => {
                              navigator.clipboard.writeText(task.resultVideoUrl!)
                              message.success('链接已复制')
                            }}
                            style={styles.smallBtn}
                          >
                            复制链接
                          </Button>
                          <Button
                            type="text"
                            size="small"
                            icon={<PlayCircleOutlined />}
                            onClick={() => {
                              addFiles([{
                                path: task.resultVideoUrl!,
                                name: `数字人视频_${task.id}.mp4`,
                                size: 0,
                                format: 'mp4'
                              }])
                              message.success('已添加到剪辑文件列表')
                              navigate('/tasks/new')
                            }}
                            style={{ ...styles.smallBtn, color: themeToken.colors.accentSuccess }}
                          >
                            应用到剪辑
                          </Button>
                        </Space>
                      </div>
                    )}

                    {/* 失败 - 显示错误和重试 */}
                    {task.status === 'failed' && (
                      <div style={styles.errorArea}>
                        <Text style={styles.errorText}>
                          {task.error || '未知错误'}
                        </Text>
                        <Button
                          type="text"
                          size="small"
                          icon={<RedoOutlined />}
                          onClick={() => handleRetry(task)}
                          style={{ ...styles.smallBtn, color: themeToken.colors.accentWarning }}
                        >
                          重试
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles: Record<string, CSSProperties> = {
  container: {
    display: 'flex',
    gap: 20,
    flexWrap: 'wrap'
  },
  leftPanel: {
    flex: '0 0 38%',
    minWidth: 320
  },
  rightPanel: {
    flex: 1,
    minWidth: 360
  },
  configCard: {
    background: themeToken.colors.bgSecondary,
    border: `1px solid ${themeToken.colors.borderBase}`,
    borderRadius: themeToken.borderRadius
  },
  taskCard: {
    background: themeToken.colors.bgSecondary,
    border: `1px solid ${themeToken.colors.borderBase}`,
    borderRadius: themeToken.borderRadius,
    minHeight: 500
  },
  sectionTitle: {
    color: themeToken.colors.textPrimary,
    fontSize: 14,
    fontWeight: 600,
    marginBottom: 12,
    paddingBottom: 8,
    borderBottom: `1px solid ${themeToken.colors.borderBase}`
  },
  modelPreview: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    background: themeToken.colors.bgTertiary,
    borderRadius: 8,
    marginBottom: 8
  },
  modelImage: {
    width: 48,
    height: 48,
    borderRadius: 8,
    objectFit: 'cover'
  },
  modelInfo: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 2
  },
  textArea: {
    background: themeToken.colors.bgTertiary,
    borderColor: themeToken.colors.borderBase,
    color: themeToken.colors.textPrimary,
    resize: 'vertical' as const
  },
  batchHint: {
    marginTop: 8,
    fontSize: 12,
    color: themeToken.colors.accentInfo
  },
  generateBtn: {
    marginTop: 20,
    height: 44,
    fontSize: 15,
    fontWeight: 600
  },
  taskHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16
  },
  taskTitle: {
    color: themeToken.colors.textPrimary,
    fontSize: 16,
    fontWeight: 600,
    display: 'flex',
    alignItems: 'center'
  },
  taskList: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 12
  },
  taskItem: {
    padding: 14,
    background: themeToken.colors.bgTertiary,
    borderRadius: 8,
    border: `1px solid ${themeToken.colors.borderLight}`
  },
  taskItemHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8
  },
  taskText: {
    color: themeToken.colors.textSecondary,
    fontSize: 13,
    margin: 0,
    flex: 1
  },
  resultArea: {
    marginTop: 10,
    padding: 10,
    background: themeToken.colors.bgSecondary,
    borderRadius: 6
  },
  videoUrl: {
    color: themeToken.colors.accentInfo,
    fontSize: 12,
    display: 'block',
    maxWidth: '100%'
  },
  smallBtn: {
    color: themeToken.colors.textSecondary,
    fontSize: 12,
    padding: '0 6px'
  },
  errorArea: {
    marginTop: 10,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  errorText: {
    color: themeToken.colors.accentError,
    fontSize: 12
  }
}
