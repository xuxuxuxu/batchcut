import { Tag } from 'antd'
import type { TaskStatus } from '@shared/constants/app'
import { TASK_STATUS_LABELS, TASK_STATUS_COLORS } from '@renderer/types/task'

interface TaskStatusBadgeProps {
  status: TaskStatus
}

export function TaskStatusBadge({ status }: TaskStatusBadgeProps) {
  return (
    <Tag color={TASK_STATUS_COLORS[status]} style={{ margin: 0 }}>
      {TASK_STATUS_LABELS[status]}
    </Tag>
  )
}
