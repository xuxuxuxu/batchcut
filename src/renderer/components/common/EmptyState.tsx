import { CSSProperties, ReactNode } from 'react'

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div style={styles.container}>
      {icon && <div style={styles.icon}>{icon}</div>}
      <h3 style={styles.title}>{title}</h3>
      {description && <p style={styles.description}>{description}</p>}
      {action && <div style={styles.action}>{action}</div>}
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '60px 20px'
  },
  icon: {
    fontSize: 48,
    color: '#6a6a88',
    marginBottom: 16
  },
  title: {
    color: '#a0a0b8',
    fontSize: 16,
    fontWeight: 500,
    margin: 0
  },
  description: {
    color: '#6a6a88',
    fontSize: 13,
    marginTop: 8,
    textAlign: 'center'
  },
  action: {
    marginTop: 20
  }
}
