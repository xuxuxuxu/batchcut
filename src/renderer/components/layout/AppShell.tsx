import { CSSProperties, ReactNode } from 'react'
import { Layout } from 'antd'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { useUiStore } from '@renderer/stores/ui-store'
import { themeToken } from '@renderer/styles/theme'

const { Content } = Layout

export function AppShell({ children }: { children: ReactNode }) {
  const collapsed = useUiStore((s) => s.sidebarCollapsed)

  return (
    <Layout style={styles.root}>
      <Sidebar collapsed={collapsed} />
      <Layout style={styles.main}>
        <Header />
        <Content style={styles.content}>{children}</Content>
      </Layout>
    </Layout>
  )
}

const styles: Record<string, CSSProperties> = {
  root: {
    height: '100vh',
    background: themeToken.colors.bgPrimary
  },
  main: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    background: themeToken.colors.bgPrimary
  },
  content: {
    flex: 1,
    overflow: 'auto',
    padding: 24
  }
}
