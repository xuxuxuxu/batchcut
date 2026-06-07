import { CSSProperties } from 'react'
import { Button } from 'antd'
import { MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons'
import { useUiStore } from '@renderer/stores/ui-store'
import { themeToken } from '@renderer/styles/theme'

export function Header() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)

  return (
    <div className="drag-region" style={styles.header}>
      <Button
        type="text"
        icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
        onClick={toggleSidebar}
        className="no-drag"
        style={styles.toggleBtn}
      />
      <div style={styles.spacer} />
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  header: {
    height: themeToken.headerHeight,
    display: 'flex',
    alignItems: 'center',
    padding: '0 16px',
    borderBottom: `1px solid ${themeToken.colors.borderBase}`,
    background: themeToken.colors.bgSecondary,
    flexShrink: 0
  },
  toggleBtn: {
    color: themeToken.colors.textSecondary,
    fontSize: 16
  },
  spacer: {
    flex: 1
  }
}
