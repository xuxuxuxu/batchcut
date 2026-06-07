import { Progress } from 'antd'

interface TaskProgressBarProps {
  percent: number
  status?: 'active' | 'success' | 'exception'
  size?: 'small' | 'default'
}

export function TaskProgressBar({ percent, status, size = 'small' }: TaskProgressBarProps) {
  const progressStatus = status ?? (percent >= 100 ? 'success' : percent < 0 ? 'exception' : 'active')

  return (
    <Progress
      percent={Math.max(0, Math.min(100, percent))}
      status={progressStatus}
      size={size === 'small' ? [120, 6] : undefined}
      strokeColor={
        percent >= 100
          ? '#00cec9'
          : percent < 0
            ? '#ff6b6b'
            : { from: '#6c5ce7', to: '#a29bfe' }
      }
      trailColor="#303055"
      showInfo={size !== 'small'}
    />
  )
}
