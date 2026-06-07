import { Button, Dropdown } from 'antd'
import { EllipsisOutlined } from '@ant-design/icons'
import type { MenuProps } from 'antd'

interface TaskActionMenuProps {
  taskId: string
  status: string
  onView?: () => void
  onRetry?: () => void
  onCancel?: () => void
  onDelete?: () => void
}

export function TaskActionMenu({ status, onView, onRetry, onCancel, onDelete }: TaskActionMenuProps) {
  const items: MenuProps['items'] = [
    { key: 'view', label: '查看详情', onClick: onView },
    ...(status === 'failed' ? [{ key: 'retry', label: '重试', onClick: onRetry }] : []),
    ...(status === 'queued' || status === 'processing'
      ? [{ key: 'cancel', label: '取消任务', onClick: onCancel, danger: true }]
      : []),
    ...(status === 'completed' || status === 'failed' || status === 'cancelled'
      ? [{ key: 'delete', label: '删除', onClick: onDelete, danger: true }]
      : [])
  ]

  return (
    <Dropdown menu={{ items }} trigger={['click']}>
      <Button type="text" icon={<EllipsisOutlined />} size="small" />
    </Dropdown>
  )
}
