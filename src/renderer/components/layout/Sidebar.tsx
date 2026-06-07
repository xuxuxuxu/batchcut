import { CSSProperties } from 'react'
import { Layout, Menu } from 'antd'
import {
  DashboardOutlined,
  ThunderboltOutlined,
  AppstoreOutlined,
  TeamOutlined,
  PictureOutlined,
  VideoCameraOutlined,
  DatabaseOutlined,
  SettingOutlined,
  PlaySquareOutlined,
  ScissorOutlined
} from '@ant-design/icons'
import { useNavigate, useLocation } from 'react-router'
import { themeToken } from '@renderer/styles/theme'

const { Sider } = Layout

const menuItems = [
  { key: '/', icon: <DashboardOutlined />, label: '概览' },
  { key: '/batch', icon: <ThunderboltOutlined />, label: '批量任务' },
  { key: '/templates', icon: <AppstoreOutlined />, label: '模板管理' },
  { key: '/assets', icon: <DatabaseOutlined />, label: '素材库' },
  {
    key: 'avatars-group',
    icon: <TeamOutlined />,
    label: '数字人',
    children: [
      { key: '/avatars', icon: <PictureOutlined />, label: '模特管理' },
      { key: '/avatars/generate', icon: <VideoCameraOutlined />, label: '生成视频' },
      { key: '/videos/avatar', icon: <PlaySquareOutlined />, label: '视频管理' }
    ]
  },
  { key: '/videos/batch', icon: <ScissorOutlined />, label: '剪辑成品' },
  { key: '/settings', icon: <SettingOutlined />, label: '设置' }
]

interface SidebarProps {
  collapsed: boolean
}

export function Sidebar({ collapsed }: SidebarProps) {
  const navigate = useNavigate()
  const location = useLocation()

  return (
    <Sider
      collapsed={collapsed}
      width={themeToken.sidebarWidth}
      style={styles.sider}
      trigger={null}
    >
      <div style={styles.logo}>
        <span style={styles.logoIcon}>BC</span>
        {!collapsed && <span style={styles.logoText}>BatchCut</span>}
      </div>
      <Menu
        mode="inline"
        selectedKeys={[location.pathname]}
        items={menuItems}
        onClick={({ key }) => navigate(key)}
        style={styles.menu}
        theme="dark"
      />
    </Sider>
  )
}

const styles: Record<string, CSSProperties> = {
  sider: {
    background: themeToken.colors.bgSecondary,
    borderRight: `1px solid ${themeToken.colors.borderBase}`,
    height: '100vh',
    position: 'sticky',
    top: 0,
    left: 0
  },
  logo: {
    height: themeToken.headerHeight,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderBottom: `1px solid ${themeToken.colors.borderBase}`,
    padding: '0 16px'
  },
  logoIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    background: `linear-gradient(135deg, ${themeToken.colors.accentPrimary}, #a29bfe)`,
    color: '#fff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 700,
    fontSize: 14
  },
  logoText: {
    color: themeToken.colors.textPrimary,
    fontSize: 18,
    fontWeight: 600,
    letterSpacing: 1
  },
  menu: {
    background: 'transparent',
    border: 'none'
  }
}
