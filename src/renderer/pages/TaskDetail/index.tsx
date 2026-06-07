import { useEffect } from 'react'
import { useParams, useNavigate } from 'react-router'
import { Card, Button, Descriptions, Timeline, Table, Space, Tag } from 'antd'
import {
  ArrowLeftOutlined,
  DownloadOutlined,
  FolderOpenOutlined,
  RedoOutlined,
  PauseCircleOutlined
} from '@ant-design/icons'
import { PageHeader } from '@renderer/components/common/PageHeader'
import { TaskStatusBadge } from '@renderer/components/task/TaskStatusBadge'
import { TaskProgressBar } from '@renderer/components/task/TaskProgressBar'
import { useTaskStore } from '@renderer/stores/task-store'
import { pollerManager } from '@renderer/api/poller'
import { getTask, cancelTask, retryTask } from '@renderer/api/endpoints/tasks'
import { TASK_TYPE_LABELS } from '@renderer/types/task'
import { themeToken } from '@renderer/styles/theme'
import { message } from 'antd'
import type { Task } from '@renderer/types/task'
import type { CSSProperties } from 'react'

export function TaskDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const currentTask = useTaskStore((s) => s.currentTask)
  const setCurrentTask = useTaskStore((s) => s.setCurrentTask)
  const updateTask = useTaskStore((s) => s.updateTask)

  useEffect(() => {
    if (!id) return
    getTask(id).then(setCurrentTask).catch(() => message.error('加载任务失败'))
    pollerManager.startPolling(id)
    return () => {
      pollerManager.stopPolling(id)
      setCurrentTask(null)
    }
  }, [id])

  if (!currentTask) {
    return <div style={{ color: '#a0a0b8', textAlign: 'center', padding: 60 }}>加载中...</div>
  }

  const task = currentTask

  const handleCancel = async () => {
    try {
      await cancelTask(task.id)
      updateTask(task.id, { status: 'cancelled' })
      message.success('任务已取消')
    } catch {
      message.error('取消失败')
    }
  }

  const handleRetry = async () => {
    try {
      const updated = await retryTask(task.id)
      updateTask(task.id, updated)
      pollerManager.startPolling(task.id)
      message.success('任务已重试')
    } catch {
      message.error('重试失败')
    }
  }

  const handleOpenFolder = () => {
    if (task.outputDir) {
      window.api.openFolder(task.outputDir)
    }
  }

  const fileColumns = [
    {
      title: '文件名',
      dataIndex: 'name',
      key: 'name',
      ellipsis: true
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: Task['files'][0]['status']) => {
        const colorMap: Record<string, string> = {
          pending: '#8c8c8c',
          processing: '#1890ff',
          completed: '#52c41a',
          failed: '#ff4d4f'
        }
        const labelMap: Record<string, string> = {
          pending: '等待中',
          processing: '处理中',
          completed: '已完成',
          failed: '失败'
        }
        return <Tag color={colorMap[status]}>{labelMap[status]}</Tag>
      }
    },
    {
      title: '进度',
      dataIndex: 'progress',
      key: 'progress',
      width: 140,
      render: (progress: number) => <TaskProgressBar percent={progress} />
    },
    {
      title: '错误',
      dataIndex: 'error',
      key: 'error',
      width: 200,
      render: (error: string | undefined) =>
        error ? <span style={{ color: themeToken.colors.accentError }}>{error}</span> : '-'
    }
  ]

  return (
    <div>
      <PageHeader
        title={task.name}
        extra={
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/')}>
            返回列表
          </Button>
        }
      />

      <div style={{ display: 'flex', gap: 24 }}>
        <div style={{ flex: 7 }}>
          <Card style={styles.card} title="任务进度" styles={{ header: styles.cardHeader }}>
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ color: '#a0a0b8' }}>总体进度</span>
                <span style={{ color: '#e8e8f0' }}>{task.progress}%</span>
              </div>
              <TaskProgressBar percent={task.progress} status={task.status === 'failed' ? 'exception' : undefined} size="default" />
            </div>
            <Table
              dataSource={task.files}
              columns={fileColumns}
              rowKey="id"
              size="small"
              pagination={false}
            />
          </Card>
        </div>

        <div style={{ flex: 3 }}>
          <Card style={styles.card} title="任务信息" styles={{ header: styles.cardHeader }}>
            <Descriptions column={1} size="small">
              <Descriptions.Item label="状态"><TaskStatusBadge status={task.status} /></Descriptions.Item>
              <Descriptions.Item label="类型">{TASK_TYPE_LABELS[task.type]}</Descriptions.Item>
              <Descriptions.Item label="文件数">{task.files.length}</Descriptions.Item>
              <Descriptions.Item label="创建时间">{new Date(task.createdAt).toLocaleString('zh-CN')}</Descriptions.Item>
              {task.completedAt && (
                <Descriptions.Item label="完成时间">{new Date(task.completedAt).toLocaleString('zh-CN')}</Descriptions.Item>
              )}
            </Descriptions>
          </Card>

          <Card style={{ ...styles.card, marginTop: 16 }} title="操作" styles={{ header: styles.cardHeader }}>
            <Space direction="vertical" style={{ width: '100%' }}>
              {task.status === 'failed' && (
                <Button icon={<RedoOutlined />} block onClick={handleRetry}>重试失败文件</Button>
              )}
              {(task.status === 'queued' || task.status === 'processing') && (
                <Button icon={<PauseCircleOutlined />} danger block onClick={handleCancel}>取消任务</Button>
              )}
              {task.status === 'completed' && (
                <>
                  <Button type="primary" icon={<DownloadOutlined />} block>下载结果</Button>
                  <Button icon={<FolderOpenOutlined />} block onClick={handleOpenFolder}>打开输出目录</Button>
                </>
              )}
            </Space>
          </Card>

          <Card style={{ ...styles.card, marginTop: 16 }} title="事件时间线" styles={{ header: styles.cardHeader }}>
            <Timeline
              items={[
                { children: '任务已创建', color: 'blue' },
                task.status !== 'queued' ? { children: '开始处理', color: 'blue' } : null,
                task.status === 'completed' ? { children: '处理完成', color: 'green' } : null,
                task.status === 'failed' ? { children: '处理失败', color: 'red' } : null
              ].filter((item): item is NonNullable<typeof item> => Boolean(item))}
            />
          </Card>
        </div>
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
  cardHeader: {
    borderBottom: `1px solid ${themeToken.colors.borderBase}`,
    color: '#e8e8f0'
  }
}
