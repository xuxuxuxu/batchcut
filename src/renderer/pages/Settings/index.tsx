import { Card, Tabs, Form, Input, InputNumber, Slider, Button, Space, Select, Divider, App } from 'antd'
import {
  CloudOutlined,
  ExperimentOutlined,
  SettingOutlined,
  LoadingOutlined,
  VideoCameraOutlined
} from '@ant-design/icons'
import { useEffect, useState } from 'react'
import { useSettingsStore } from '@renderer/stores/settings-store'
import { testConnection } from '@renderer/api/endpoints/auth'
import { testIMSConnection, testWanxiangConnection } from '@renderer/api/aliyun/test-connection'
import { PageHeader } from '@renderer/components/common/PageHeader'
import { themeToken } from '@renderer/styles/theme'
import { logger } from '@renderer/utils/logger'
import type { CSSProperties } from 'react'

export function Settings() {
  const { message } = App.useApp()
  const settings = useSettingsStore()
  const setApiEndpoint = useSettingsStore((s) => s.setApiEndpoint)
  const setDefaultOutputDir = useSettingsStore((s) => s.setDefaultOutputDir)
  const setConcurrentLimit = useSettingsStore((s) => s.setConcurrentLimit)
  const setNotifications = useSettingsStore((s) => s.setNotifications)
  const setAliyunConfig = useSettingsStore((s) => s.setAliyunConfig)
  const setWanxiangConfig = useSettingsStore((s) => s.setWanxiangConfig)
  const setDefaultProducingConfig = useSettingsStore((s) => s.setDefaultProducingConfig)
  const setLightx2vConfig = useSettingsStore((s) => s.setLightx2vConfig)

  // 调试：页面加载时打印当前 aliyunConfig（验证 persist 是否正常加载默认值）
  useEffect(() => {
    logger.info('Settings', '页面加载', {
      aliyunConfig: {
        accessKeyId: settings.aliyunConfig.accessKeyId
          ? settings.aliyunConfig.accessKeyId.slice(0, 6) + '***'
          : '(空)',
        hasAccessKeySecret: !!settings.aliyunConfig.accessKeySecret,
        region: settings.aliyunConfig.region,
        ossBucket: settings.aliyunConfig.ossBucket
      }
    })
    // eslint-disable-next-line no-console
    console.log('[Settings] 当前 aliyunConfig:', settings.aliyunConfig)
  }, [
    settings.aliyunConfig.accessKeyId,
    settings.aliyunConfig.accessKeySecret,
    settings.aliyunConfig.region,
    settings.aliyunConfig.ossBucket
  ])

  const handleTestConnection = async () => {
    const ok = await testConnection()
    message[ok ? 'success' : 'error'](ok ? '连接成功' : '连接失败')
  }

  const handleSelectOutputDir = async () => {
    const dir = await window.api.selectFolder()
    if (dir) setDefaultOutputDir(dir)
  }

  const [testingIMS, setTestingIMS] = useState(false)
  const [testingWanxiang, setTestingWanxiang] = useState(false)
  const [testingLightx2v, setTestingLightx2v] = useState(false)
  const [loggingInLightx2v, setLoggingInLightx2v] = useState(false)

  const handleTestAliyunConnection = async () => {
    logger.info('Settings', '点击「测试连接」按钮（阿里云 IMS）')
    if (!settings.aliyunConfig.accessKeyId || !settings.aliyunConfig.accessKeySecret) {
      logger.warn('Settings', '未填写 AccessKey，中止测试')
      message.warning('请先填写 AccessKey ID 和 AccessKey Secret')
      return
    }
    setTestingIMS(true)
    try {
      const result = await testIMSConnection()
      logger.info('Settings', '测试连接结果', result)
      if (result.success) {
        message.success(result.message)
      } else {
        message.error(result.message)
      }
    } catch (error) {
      logger.error('Settings', '测试连接抛出异常', error)
      message.error(`测试失败: ${error instanceof Error ? error.message : '未知错误'}`)
    } finally {
      setTestingIMS(false)
    }
  }

  const handleTestWanxiangApi = async () => {
    logger.info('Settings', '点击「测试 API」按钮（通义万相）')
    if (!settings.wanxiangConfig.apiKey) {
      logger.warn('Settings', '未填写通义万相 API Key，中止测试')
      message.warning('请先填写 API Key')
      return
    }
    setTestingWanxiang(true)
    try {
      const result = await testWanxiangConnection()
      logger.info('Settings', '测试通义万相结果', result)
      if (result.success) {
        message.success(result.message)
      } else {
        message.error(result.message)
      }
    } catch (error) {
      logger.error('Settings', '测试通义万相抛出异常', error)
      message.error(`测试失败: ${error instanceof Error ? error.message : '未知错误'}`)
    } finally {
      setTestingWanxiang(false)
    }
  }

  const handleLightx2vLogin = async () => {
    logger.info('Settings', '点击「一键登录获取 Token」按钮（LightX2V）')
    setLoggingInLightx2v(true)
    try {
      const token = await window.api.lightx2vLogin()
      if (token) {
        setLightx2vConfig({ apiToken: token })
        message.success('Token 获取成功，已自动填入')
      } else {
        message.info('登录已取消')
      }
    } catch (error) {
      logger.error('Settings', 'LightX2V 登录异常', error)
      message.error(`登录失败: ${error instanceof Error ? error.message : '未知错误'}`)
    } finally {
      setLoggingInLightx2v(false)
    }
  }

  const handleTestLightx2vConnection = async () => {
    logger.info('Settings', '点击「测试连接」按钮（LightX2V）')
    if (!settings.lightx2vConfig.apiToken) {
      message.warning('请先填写 API Token')
      return
    }
    setTestingLightx2v(true)
    try {
      const baseUrl = settings.lightx2vConfig.baseUrl || 'https://x2v.light-ai.top'
      const resp = await fetch(`${baseUrl}/api/v1/model/list`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${settings.lightx2vConfig.apiToken}`
        }
      })
      if (resp.ok) {
        message.success('LightX2V 连接成功')
      } else {
        message.error(`LightX2V 连接失败: HTTP ${resp.status}`)
      }
    } catch (error) {
      logger.error('Settings', '测试 LightX2V 连接异常', error)
      message.error(`连接失败: ${error instanceof Error ? error.message : '网络错误'}`)
    } finally {
      setTestingLightx2v(false)
    }
  }

  const handleSaveConfig = () => {
    message.success('配置已保存')
  }

  const tabItems = [
    {
      key: 'general',
      label: '通用',
      children: (
        <Form layout="vertical" style={{ maxWidth: 500 }}>
          <Form.Item label={<span style={styles.label}>默认输出目录</span>}>
            <Space.Compact style={{ width: '100%' }}>
              <Input value={settings.defaultOutputDir} readOnly placeholder="选择默认输出目录" />
              <Button type="primary" onClick={handleSelectOutputDir}>浏览</Button>
            </Space.Compact>
          </Form.Item>
          <Form.Item label={<span style={styles.label}>并发任务数</span>}>
            <Slider
              min={1}
              max={10}
              value={settings.concurrentLimit}
              onChange={(v) => setConcurrentLimit(v)}
              marks={{ 1: '1', 3: '3', 5: '5', 10: '10' }}
            />
          </Form.Item>
          <Divider style={{ borderColor: themeToken.colors.borderBase }} />
          <h4 style={{ ...styles.label, marginBottom: 12 }}>通知设置</h4>
          <Space direction="vertical">
            <label style={{ color: '#a0a0b8', display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                checked={settings.notifications.taskComplete}
                onChange={(e) => setNotifications({ taskComplete: e.target.checked })}
              />
              任务完成通知
            </label>
            <label style={{ color: '#a0a0b8', display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                checked={settings.notifications.taskFailed}
                onChange={(e) => setNotifications({ taskFailed: e.target.checked })}
              />
              任务失败通知
            </label>
            <label style={{ color: '#a0a0b8', display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                checked={settings.notifications.updateAvailable}
                onChange={(e) => setNotifications({ updateAvailable: e.target.checked })}
              />
              更新可用通知
            </label>
          </Space>
        </Form>
      )
    },
    {
      key: 'account',
      label: '账户',
      children: (
        <Form layout="vertical" style={{ maxWidth: 500 }}>
          <Form.Item label={<span style={styles.label}>API 地址</span>}>
            <Input
              value={settings.apiEndpoint}
              onChange={(e) => setApiEndpoint(e.target.value)}
              placeholder="https://api.batchcut.com"
            />
          </Form.Item>
          <Form.Item label={<span style={styles.label}>认证 Token</span>}>
            <Input.Password
              value={settings.authToken}
              onChange={(e) => settings.setAuthToken(e.target.value)}
              placeholder="输入 API Token"
            />
          </Form.Item>
          <Form.Item>
            <Button type="primary" onClick={handleTestConnection}>
              测试连接
            </Button>
          </Form.Item>
        </Form>
      )
    },
    {
      key: 'aliyun',
      label: '阿里云服务',
      children: (
        <Form layout="vertical" style={{ maxWidth: 600 }}>
          <Card
            title={
              <span style={{ color: themeToken.colors.textPrimary }}>
                <CloudOutlined style={{ marginRight: 8, color: themeToken.colors.accentPrimary }} />
                IMS 智能媒体服务配置
              </span>
            }
            style={styles.sectionCard}
            styles={{ body: { paddingTop: 16 } }}
          >
            <Form.Item label={<span style={styles.label}>AccessKey ID</span>}>
              <Input
                value={settings.aliyunConfig.accessKeyId}
                onChange={(e) => setAliyunConfig({ accessKeyId: e.target.value })}
                placeholder="输入 AccessKey ID"
              />
            </Form.Item>
            <Form.Item label={<span style={styles.label}>AccessKey Secret</span>}>
              <Input.Password
                value={settings.aliyunConfig.accessKeySecret}
                onChange={(e) => setAliyunConfig({ accessKeySecret: e.target.value })}
                placeholder="输入 AccessKey Secret"
              />
            </Form.Item>
            <Form.Item label={<span style={styles.label}>Region</span>}>
              <Select
                value={settings.aliyunConfig.region}
                onChange={(v) => setAliyunConfig({ region: v })}
                options={[
                  { value: 'cn-shanghai', label: 'cn-shanghai' },
                  { value: 'cn-beijing', label: 'cn-beijing' },
                  { value: 'cn-hangzhou', label: 'cn-hangzhou' },
                  { value: 'cn-shenzhen', label: 'cn-shenzhen' }
                ]}
              />
            </Form.Item>
            <Form.Item label={<span style={styles.label}>OSS Bucket 名称</span>}>
              <Input
                value={settings.aliyunConfig.ossBucket}
                onChange={(e) => setAliyunConfig({ ossBucket: e.target.value })}
                placeholder="输入 OSS Bucket 名称"
              />
            </Form.Item>
            <Form.Item>
              <Button
                icon={testingIMS ? <LoadingOutlined /> : <CloudOutlined />}
                onClick={handleTestAliyunConnection}
                loading={testingIMS}
              >
                测试连接
              </Button>
            </Form.Item>
          </Card>

          <Card
            title={
              <span style={{ color: themeToken.colors.textPrimary }}>
                <ExperimentOutlined style={{ marginRight: 8, color: themeToken.colors.accentWarning }} />
                通义万相配置
              </span>
            }
            style={{ ...styles.sectionCard, marginTop: 20 }}
            styles={{ body: { paddingTop: 16 } }}
          >
            <Form.Item label={<span style={styles.label}>API Key</span>}>
              <Input.Password
                value={settings.wanxiangConfig.apiKey}
                onChange={(e) => setWanxiangConfig({ apiKey: e.target.value })}
                placeholder="输入通义万相 API Key"
              />
            </Form.Item>
            <Form.Item label={<span style={styles.label}>默认生成风格</span>}>
              <Select
                value={settings.wanxiangConfig.defaultStyle}
                onChange={(v) => setWanxiangConfig({ defaultStyle: v })}
                options={[
                  { value: '扁平插画', label: '扁平插画' },
                  { value: '写实摄影', label: '写实摄影' },
                  { value: '卡通动漫', label: '卡通动漫' },
                  { value: '水彩画', label: '水彩画' },
                  { value: '3D渲染', label: '3D渲染' }
                ]}
              />
            </Form.Item>
            <Form.Item>
              <Button
                icon={testingWanxiang ? <LoadingOutlined /> : <ExperimentOutlined />}
                onClick={handleTestWanxiangApi}
                loading={testingWanxiang}
              >
                测试API
              </Button>
            </Form.Item>
          </Card>

          <Card
            title={
              <span style={{ color: themeToken.colors.textPrimary }}>
                <SettingOutlined style={{ marginRight: 8, color: themeToken.colors.accentSuccess }} />
                默认配置
              </span>
            }
            style={{ ...styles.sectionCard, marginTop: 20 }}
            styles={{ body: { paddingTop: 16 } }}
          >
            <Form.Item label={<span style={styles.label}>默认BGM音量</span>}>
              <Slider
                min={0}
                max={100}
                value={settings.defaultProducingConfig.bgmVolume}
                onChange={(v) => setDefaultProducingConfig({ bgmVolume: v })}
                marks={{ 0: '0', 30: '30', 50: '50', 100: '100' }}
              />
            </Form.Item>
            <Form.Item label={<span style={styles.label}>默认人声音量</span>}>
              <Slider
                min={0}
                max={100}
                value={settings.defaultProducingConfig.voiceVolume}
                onChange={(v) => setDefaultProducingConfig({ voiceVolume: v })}
                marks={{ 0: '0', 50: '50', 100: '100' }}
              />
            </Form.Item>
            <Form.Item label={<span style={styles.label}>默认插图触发间隔</span>}>
              <InputNumber
                min={1}
                max={120}
                value={settings.defaultProducingConfig.illustrationInterval}
                onChange={(v) => v != null && setDefaultProducingConfig({ illustrationInterval: v })}
                addonAfter="秒"
                style={{ width: 200 }}
              />
            </Form.Item>
            <Form.Item label={<span style={styles.label}>默认输出分辨率</span>}>
              <Select
                value={settings.defaultProducingConfig.outputResolution}
                onChange={(v) => setDefaultProducingConfig({ outputResolution: v })}
                options={[
                  { value: '4K', label: '4K (3840×2160)' },
                  { value: '1080p', label: '1080p (1920×1080)' },
                  { value: '720p', label: '720p (1280×720)' }
                ]}
                style={{ width: 240 }}
              />
            </Form.Item>
          </Card>

          <Divider style={{ borderColor: themeToken.colors.borderBase }} />
          <Button type="primary" onClick={handleSaveConfig}>
            保存配置
          </Button>
        </Form>
      )
    },
    {
      key: 'lightx2v',
      label: '数字人服务',
      children: (
        <Form layout="vertical" style={{ maxWidth: 600 }}>
          <Card
            title={
              <span style={{ color: themeToken.colors.textPrimary }}>
                <VideoCameraOutlined style={{ marginRight: 8, color: themeToken.colors.accentPrimary }} />
                数字人服务 (LightX2V)
              </span>
            }
            style={styles.sectionCard}
            styles={{ body: { paddingTop: 16 } }}
          >
            <Form.Item label={<span style={styles.label}>API Token</span>}>
              <Space.Compact style={{ width: '100%' }}>
                <Input.Password
                  value={settings.lightx2vConfig.apiToken}
                  onChange={(e) => setLightx2vConfig({ apiToken: e.target.value })}
                  placeholder="输入 LightX2V API Token"
                  style={{ flex: 1 }}
                />
                <Button
                  type="primary"
                  onClick={handleLightx2vLogin}
                  loading={loggingInLightx2v}
                >
                  {loggingInLightx2v ? '等待登录...' : '一键登录获取'}
                </Button>
              </Space.Compact>
            </Form.Item>
            <Form.Item label={<span style={styles.label}>Base URL</span>}>
              <Input
                value={settings.lightx2vConfig.baseUrl}
                onChange={(e) => setLightx2vConfig({ baseUrl: e.target.value })}
                placeholder="https://x2v.light-ai.top"
              />
            </Form.Item>
            <Form.Item>
              <Button
                icon={testingLightx2v ? <LoadingOutlined /> : <VideoCameraOutlined />}
                onClick={handleTestLightx2vConnection}
                loading={testingLightx2v}
              >
                测试连接
              </Button>
            </Form.Item>
          </Card>
        </Form>
      )
    },
    {
      key: 'about',
      label: '关于',
      children: (
        <div style={{ maxWidth: 500 }}>
          <Descriptions />
          <div style={{ color: '#a0a0b8', lineHeight: 2 }}>
            <div>
              BatchCut <span style={{ color: '#e8e8f0' }}>v0.1.0</span>
            </div>
            <div>
              批量剪辑桌面客户端
            </div>
          </div>
        </div>
      )
    }
  ]

  return (
    <div>
      <PageHeader title="设置" subtitle="应用偏好与账户配置" />
      <Card style={styles.card}>
        <Tabs items={tabItems} />
      </Card>
    </div>
  )
}

function Descriptions() {
  return null
}

const styles: Record<string, CSSProperties> = {
  card: {
    background: themeToken.colors.bgSecondary,
    border: `1px solid ${themeToken.colors.borderBase}`,
    borderRadius: themeToken.borderRadius
  },
  sectionCard: {
    background: themeToken.colors.bgTertiary,
    border: `1px solid ${themeToken.colors.borderBase}`,
    borderRadius: themeToken.borderRadius
  },
  label: {
    color: '#a0a0b8'
  }
}
