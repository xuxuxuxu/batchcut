import { useState, CSSProperties } from 'react'
import { Row, Col, Card, Tag, Button, Popconfirm, message } from 'antd'
import {
  PlusOutlined,
  EditOutlined,
  CopyOutlined,
  DeleteOutlined,
  AppstoreOutlined
} from '@ant-design/icons'
import { useNavigate } from 'react-router'
import { PageHeader } from '@renderer/components/common/PageHeader'
import { EmptyState } from '@renderer/components/common/EmptyState'
import { useTemplateStore } from '@renderer/stores/template-store'
import { themeToken } from '@renderer/styles/theme'
import type { EditingTemplate } from '@renderer/types/template'

const FEATURE_LABELS: Record<string, string> = {
  title: '标题',
  subtitle: '字幕',
  illustration: '插图',
  bgm: 'BGM',
  sfx: '音效'
}

function getEnabledFeatures(template: EditingTemplate): string[] {
  const features: string[] = []
  if (template.titleConfig?.enabled) features.push('title')
  if (template.subtitleConfig?.enabled) features.push('subtitle')
  if (template.illustrationConfig?.enabled) features.push('illustration')
  if (template.bgmConfig?.enabled) features.push('bgm')
  if (template.sfxConfig?.enabled) features.push('sfx')
  return features
}

const GRADIENT_PRESETS = [
  'linear-gradient(135deg, #6c5ce7, #a29bfe)',
  'linear-gradient(135deg, #00cec9, #55efc4)',
  'linear-gradient(135deg, #fdcb6e, #f39c12)',
  'linear-gradient(135deg, #ff6b6b, #ee5a24)',
  'linear-gradient(135deg, #74b9ff, #0984e3)',
  'linear-gradient(135deg, #e17055, #d63031)',
  'linear-gradient(135deg, #a29bfe, #6c5ce7)',
  'linear-gradient(135deg, #55efc4, #00b894)'
]

function getGradient(id: string): string {
  const index = id ? id.charCodeAt(id.length - 1) % GRADIENT_PRESETS.length : 0
  return GRADIENT_PRESETS[index]
}

export function Templates() {
  const navigate = useNavigate()
  const templates = useTemplateStore((s) => s.templates)
  const deleteTemplate = useTemplateStore((s) => s.deleteTemplate)
  const [hoveredId, setHoveredId] = useState<string | null>(null)

  const handleDelete = (id: string) => {
    deleteTemplate(id)
    message.success('模板已删除')
  }

  const handleCopy = (template: EditingTemplate) => {
    navigate('/templates/editor', { state: { copyFrom: template.id } })
  }

  if (templates.length === 0) {
    return (
      <div>
        <PageHeader
          title="模板管理"
          subtitle="创建和管理剪辑模板"
          extra={
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/templates/editor')}>
              新建模板
            </Button>
          }
        />
        <EmptyState
          icon={<AppstoreOutlined />}
          title="暂无模板"
          description="创建你的第一个剪辑模板，快速复用配置进行批量合成"
          action={
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/templates/editor')}>
              新建模板
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="模板管理"
        subtitle="创建和管理剪辑模板"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/templates/editor')}>
            新建模板
          </Button>
        }
      />

      <Row gutter={[16, 16]}>
        {templates.map((template) => {
          const features = getEnabledFeatures(template)
          const isHovered = hoveredId === template.id
          const gradient = getGradient(template.id || '0')

          return (
            <Col key={template.id} xs={24} sm={12} md={8} lg={6}>
              <Card
                style={{
                  ...styles.card,
                  border: isHovered
                    ? `1px solid ${themeToken.colors.accentPrimary}`
                    : `1px solid ${themeToken.colors.borderBase}`
                }}
                styles={{ body: { padding: 0 } }}
                onMouseEnter={() => setHoveredId(template.id || null)}
                onMouseLeave={() => setHoveredId(null)}
              >
                {/* 预览缩略图区域 16:9 */}
                <div style={{ ...styles.preview, background: gradient }}>
                  <span style={styles.previewName}>{template.name}</span>
                </div>

                {/* 模板信息 */}
                <div style={styles.cardBody}>
                  <div style={styles.cardName}>{template.name}</div>
                  <div style={styles.cardDesc}>
                    {template.description || '无描述'}
                  </div>

                  {/* 功能标签 */}
                  {features.length > 0 && (
                    <div style={styles.tagRow}>
                      {features.map((f) => (
                        <Tag key={f} color={f === 'bgm' ? 'purple' : 'blue'} style={styles.tag}>
                          {FEATURE_LABELS[f]}
                        </Tag>
                      ))}
                    </div>
                  )}

                  {/* 操作按钮 */}
                  <div style={styles.actions}>
                    <Button
                      type="text"
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => navigate(`/templates/editor?id=${template.id}`)}
                      style={styles.actionBtn}
                    >
                      编辑
                    </Button>
                    <Button
                      type="text"
                      size="small"
                      icon={<CopyOutlined />}
                      onClick={() => handleCopy(template)}
                      style={styles.actionBtn}
                    >
                      复制
                    </Button>
                    <Popconfirm
                      title="确定删除此模板？"
                      onConfirm={() => handleDelete(template.id!)}
                      okText="删除"
                      cancelText="取消"
                    >
                      <Button
                        type="text"
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        style={styles.actionBtn}
                      >
                        删除
                      </Button>
                    </Popconfirm>
                  </div>
                </div>
              </Card>
            </Col>
          )
        })}
      </Row>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  card: {
    background: themeToken.colors.bgSecondary,
    borderRadius: themeToken.borderRadius,
    overflow: 'hidden',
    transition: 'border-color 0.2s ease'
  },
  preview: {
    width: '100%',
    aspectRatio: '16 / 9',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  previewName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 600,
    textShadow: '0 2px 8px rgba(0,0,0,0.3)'
  },
  cardBody: {
    padding: 12
  },
  cardName: {
    color: themeToken.colors.textPrimary,
    fontSize: 14,
    fontWeight: 600,
    marginBottom: 4,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },
  cardDesc: {
    color: themeToken.colors.textSecondary,
    fontSize: 12,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    marginBottom: 8
  },
  tagRow: {
    display: 'flex',
    gap: 4,
    marginBottom: 8,
    flexWrap: 'wrap'
  },
  tag: {
    fontSize: 11,
    margin: 0,
    borderRadius: 4
  },
  actions: {
    display: 'flex',
    gap: 4
  },
  actionBtn: {
    color: themeToken.colors.textSecondary,
    fontSize: 12,
    padding: '0 4px'
  }
}