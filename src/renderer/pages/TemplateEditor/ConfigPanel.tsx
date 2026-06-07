import type { CSSProperties } from 'react'
import { Collapse } from 'antd'
import {
  InfoCircleOutlined,
  FontSizeOutlined,
  FieldStringOutlined,
  PictureOutlined,
  CustomerServiceOutlined,
  SoundOutlined,
  AudioOutlined,
  ExportOutlined
} from '@ant-design/icons'
import type { EditingTemplate } from '@renderer/types/template'
import { themeToken } from '@renderer/styles/theme'
import { BasicInfoPanel, TitlePanel, SubtitlePanel } from './panels/TextPanels'
import { IllustrationPanel } from './panels/IllustrationPanel'
import { BgmPanel, SfxPanel, VoicePanel } from './panels/AudioPanels'
import { OutputPanel } from './panels/OutputPanel'

const iconStyle: CSSProperties = {
  color: themeToken.colors.accentPrimary,
  fontSize: 14,
  marginRight: 8
}

interface ConfigPanelProps {
  template: EditingTemplate
  onChange: (updates: Partial<EditingTemplate>) => void
}

const collapseItems = [
  {
    key: 'basic',
    label: '基本信息',
    icon: <InfoCircleOutlined style={iconStyle} />
  },
  {
    key: 'title',
    label: '标题设置',
    icon: <FontSizeOutlined style={iconStyle} />
  },
  {
    key: 'subtitle',
    label: '字幕设置',
    icon: <FieldStringOutlined style={iconStyle} />
  },
  {
    key: 'illustration',
    label: '插图设置',
    icon: <PictureOutlined style={iconStyle} />
  },
  {
    key: 'bgm',
    label: '音乐设置',
    icon: <CustomerServiceOutlined style={iconStyle} />
  },
  {
    key: 'sfx',
    label: '音效设置',
    icon: <SoundOutlined style={iconStyle} />
  },
  {
    key: 'voice',
    label: '人声设置',
    icon: <AudioOutlined style={iconStyle} />
  },
  {
    key: 'output',
    label: '输出设置',
    icon: <ExportOutlined style={iconStyle} />
  }
]

export function ConfigPanel({ template, onChange }: ConfigPanelProps) {
  const renderPanel = (key: string) => {
    switch (key) {
      case 'basic':
        return <BasicInfoPanel template={template} onChange={onChange} />
      case 'title':
        return <TitlePanel template={template} onChange={onChange} />
      case 'subtitle':
        return <SubtitlePanel template={template} onChange={onChange} />
      case 'illustration':
        return <IllustrationPanel template={template} onChange={onChange} />
      case 'bgm':
        return <BgmPanel template={template} onChange={onChange} />
      case 'sfx':
        return <SfxPanel template={template} onChange={onChange} />
      case 'voice':
        return <VoicePanel template={template} onChange={onChange} />
      case 'output':
        return <OutputPanel template={template} onChange={onChange} />
      default:
        return null
    }
  }

  return (
    <div style={styles.wrapper}>
      <Collapse
        defaultActiveKey={['basic', 'title', 'subtitle']}
        expandIconPosition="end"
        items={collapseItems.map((item) => ({
          ...item,
          children: renderPanel(item.key)
        }))}
        style={styles.collapse}
      />
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  wrapper: {
    height: '100%',
    overflowY: 'auto',
    paddingRight: 4
  },
  collapse: {
    background: 'transparent',
    border: 'none'
  }
}
