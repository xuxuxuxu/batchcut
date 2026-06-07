import { Card, Table, Tabs, Button, Input, Space, Statistic, Row, Col } from 'antd'
import {
  PlusOutlined,
  ThunderboltOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  DatabaseOutlined,
  SearchOutlined,
  AppstoreAddOutlined,
  AppstoreOutlined,
  FundProjectionScreenOutlined,
  RocketOutlined
} from '@ant-design/icons'
import { useNavigate } from 'react-router'
import { useTaskStore } from '@renderer/stores/task-store'
import { PageHeader } from '@renderer/components/common/PageHeader'
import { TaskStatusBadge } from '@renderer/components/task/TaskStatusBadge'
import { TaskProgressBar } from '@renderer/components/task/TaskProgressBar'
import { TaskActionMenu } from '@renderer/components/task/TaskActionMenu'
import { TASK_TYPE_LABELS } from '@renderer/types/task'
import { themeToken } from '@renderer/styles/theme'
import type { Task } from '@renderer/types/task'
import { CSSProperties } from 'react'

export function Dashboard() {
  const navigate = useNavigate()
  const tasks = useTaskStore((s) => s.tasks)
  const loading = useTaskStore((s) => s.loading)
  const activeCount = useTaskStore((s) => s.getActiveCount())
  const completedToday = useTaskStore((s) => s.getCompletedTodayCount())
  const failedCount = useTaskStore((s) => s.getFailedCount())

  // 模拟数据 - 后续对接真实接口
  const templateCount = 12
  const weeklyComposeCount = 86
  const todayComposeCount = 7

  const quickActions = [
    {
      key: 'new-template',
      title: '新建模板',
      icon: <AppstoreAddOutlined style={{ fontSize: 28, color: themeToken.colors.accentPrimary }} />,
      description: '创建新的剪辑模板',
      color: themeToken.colors.accentPrimary,
      onClick: () => navigate('/templates/editor')
    },
    {
      key: 'batch-compose',
      title: '批量合成',
      icon: <ThunderboltOutlined style={{ fontSize: 28, color: themeToken.colors.accentWarning }} />,
      description: '批量执行合成任务',
      color: themeToken.colors.accentWarning,
      onClick: () => navigate('/batch')
    },
    {
      key: 'template-manage',
      title: '模板管理',
      icon: <AppstoreOutlined style={{ fontSize: 28, color: themeToken.colors.accentSuccess }} />,
      description: '管理已有模板',
      color: themeToken.colors.accentSuccess,
      onClick: () => navigate('/templates')
    }
  ]

  const columns = [
    {
      title: '任务名称',
      dataIndex: 'name',
      key: 'name',
      ellipsis: true,
      render: (name: string, record: Task) => (
        <a onClick={() => navigate(`/tasks/${record.id}`)} style={{ color: themeToken.colors.accentPrimary }}>
          {name}
        </a>
      )
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 100,
      render: (type: Task['type']) => TASK_TYPE_LABELS[type]
    },
    {
      title: '文件数',
      dataIndex: 'files',
      key: 'files',
      width: 80,
      render: (files: Task['files']) => files.length
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: Task['status']) => <TaskStatusBadge status={status} />
    },
    {
      title: '进度',
      dataIndex: 'progress',
      key: 'progress',
      width: 160,
      render: (progress: number) => <TaskProgressBar percent={progress} />
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (date: string) => new Date(date).toLocaleString('zh-CN')
    },
    {
      title: '操作',
      key: 'action',
      width: 60,
      render: (_: unknown, record: Task) => (
        <TaskActionMenu
          taskId={record.id}
          status={record.status}
          onView={() => navigate(`/tasks/${record.id}`)}
        />
      )
    }
  ]

  return (
    <div>
      <PageHeader
        title="工作台"
        subtitle="管理和监控所有批量剪辑任务"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/tasks/new')}>
            创建任务
          </Button>
        }
      />

      {/* 快捷操作栏 */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        {quickActions.map((action) => (
          <Col span={8} key={action.key}>
            <Card
              hoverable
              style={styles.quickActionCard}
              styles={{ body: { padding: '20px 24px' } }}
              onClick={action.onClick}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <div style={{
                  ...styles.quickActionIconWrap,
                  borderColor: action.color
                }}>
                  {action.icon}
                </div>
                <div>
                  <div style={{ color: themeToken.colors.textPrimary, fontSize: 16, fontWeight: 500 }}>
                    {action.title}
                  </div>
                  <div style={{ color: themeToken.colors.textTertiary, fontSize: 13, marginTop: 2 }}>
                    {action.description}
                  </div>
                </div>
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      {/* 统计区域 - 第一行 */}
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card style={styles.statCard} styles={{ body: { padding: 20 } }}>
            <Statistic
              title={<span style={{ color: '#a0a0b8' }}>活跃任务</span>}
              value={activeCount}
              prefix={<ThunderboltOutlined style={{ color: themeToken.colors.accentPrimary }} />}
              valueStyle={{ color: themeToken.colors.accentPrimary }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card style={styles.statCard} styles={{ body: { padding: 20 } }}>
            <Statistic
              title={<span style={{ color: '#a0a0b8' }}>今日完成</span>}
              value={completedToday}
              prefix={<CheckCircleOutlined style={{ color: themeToken.colors.accentSuccess }} />}
              valueStyle={{ color: themeToken.colors.accentSuccess }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card style={styles.statCard} styles={{ body: { padding: 20 } }}>
            <Statistic
              title={<span style={{ color: '#a0a0b8' }}>失败任务</span>}
              value={failedCount}
              prefix={<WarningOutlined style={{ color: themeToken.colors.accentError }} />}
              valueStyle={{ color: themeToken.colors.accentError }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card style={styles.statCard} styles={{ body: { padding: 20 } }}>
            <Statistic
              title={<span style={{ color: '#a0a0b8' }}>总任务数</span>}
              value={tasks.length}
              prefix={<DatabaseOutlined style={{ color: themeToken.colors.accentInfo }} />}
              valueStyle={{ color: themeToken.colors.accentInfo }}
            />
          </Card>
        </Col>
      </Row>

      {/* 统计区域 - 第二行 */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={8}>
          <Card style={styles.statCard} styles={{ body: { padding: 20 } }}>
            <Statistic
              title={<span style={{ color: '#a0a0b8' }}>模板总数</span>}
              value={templateCount}
              prefix={<AppstoreOutlined style={{ color: themeToken.colors.accentPrimary }} />}
              valueStyle={{ color: themeToken.colors.accentPrimary }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card style={styles.statCard} styles={{ body: { padding: 20 } }}>
            <Statistic
              title={<span style={{ color: '#a0a0b8' }}>本周合成数</span>}
              value={weeklyComposeCount}
              prefix={<RocketOutlined style={{ color: themeToken.colors.accentWarning }} />}
              valueStyle={{ color: themeToken.colors.accentWarning }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card style={styles.statCard} styles={{ body: { padding: 20 } }}>
            <Statistic
              title={<span style={{ color: '#a0a0b8' }}>今日合成数</span>}
              value={todayComposeCount}
              prefix={<FundProjectionScreenOutlined style={{ color: themeToken.colors.accentSuccess }} />}
              valueStyle={{ color: themeToken.colors.accentSuccess }}
            />
          </Card>
        </Col>
      </Row>

      <Card style={styles.tableCard}>
        <Tabs
          defaultActiveKey="all"
          items={[
            { key: 'all', label: '全部' },
            { key: 'active', label: '活跃' },
            { key: 'completed', label: '已完成' },
            { key: 'failed', label: '失败' }
          ]}
          style={{ marginBottom: 16 }}
        />
        <Space style={{ marginBottom: 16 }}>
          <Input placeholder="搜索任务..." prefix={<SearchOutlined />} style={{ width: 240 }} />
        </Space>
        <Table
          dataSource={tasks}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{ pageSize: 20, showTotal: (total) => `共 ${total} 个任务` }}
        />
      </Card>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  quickActionCard: {
    background: themeToken.colors.bgSecondary,
    border: `1px solid ${themeToken.colors.borderBase}`,
    borderRadius: themeToken.borderRadius,
    cursor: 'pointer'
  },
  quickActionIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 12,
    border: `1px solid`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: `${themeToken.colors.bgTertiary}`
  },
  statCard: {
    background: themeToken.colors.bgSecondary,
    border: `1px solid ${themeToken.colors.borderBase}`,
    borderRadius: themeToken.borderRadius
  },
  tableCard: {
    background: themeToken.colors.bgSecondary,
    border: `1px solid ${themeToken.colors.borderBase}`,
    borderRadius: themeToken.borderRadius
  }
}
