import { CSSProperties, ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  subtitle?: string
  extra?: ReactNode
}

export function PageHeader({ title, subtitle, extra }: PageHeaderProps) {
  return (
    <div style={styles.header}>
      <div>
        <h2 style={styles.title}>{title}</h2>
        {subtitle && <p style={styles.subtitle}>{subtitle}</p>}
      </div>
      {extra && <div>{extra}</div>}
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24
  },
  title: {
    color: '#e8e8f0',
    fontSize: 22,
    fontWeight: 600,
    margin: 0
  },
  subtitle: {
    color: '#a0a0b8',
    fontSize: 14,
    margin: '4px 0 0'
  }
}
