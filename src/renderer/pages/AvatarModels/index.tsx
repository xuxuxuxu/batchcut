import { useState, CSSProperties } from 'react'
import {
  Row,
  Col,
  Card,
  Tag,
  Button,
  Popconfirm,
  Modal,
  Form,
  Input,
  Slider,
  Select,
  message
} from 'antd'
import {
  PlusOutlined,
  EditOutlined,
  CopyOutlined,
  DeleteOutlined,
  UserOutlined,
  PlayCircleOutlined
} from '@ant-design/icons'
import { useNavigate } from 'react-router'
import { PageHeader } from '@renderer/components/common/PageHeader'
import { EmptyState } from '@renderer/components/common/EmptyState'
import { useAvatarStore } from '@renderer/stores/avatar-store'
import { themeToken } from '@renderer/styles/theme'
import type { AvatarModel, VoiceConfig, GenerationModel } from '@renderer/types/digital-avatar'
import { DEFAULT_VOICE_CONFIG } from '@renderer/types/digital-avatar'

const { TextArea } = Input

interface ModelFormValues {
  name: string
  description?: string
  imageUrl: string
  speakerId: string
  speakerName: string
  speed: number
  volume: number
  pitch: number
  language: 'ZH_CN' | 'EN_US'
  style: string
  generationModel: GenerationModel
  defaultPrompt: string
}

export function AvatarModels() {
  const navigate = useNavigate()
  const models = useAvatarStore((s) => s.models)
  const addModel = useAvatarStore((s) => s.addModel)
  const updateModel = useAvatarStore((s) => s.updateModel)
  const deleteModel = useAvatarStore((s) => s.deleteModel)

  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingModel, setEditingModel] = useState<AvatarModel | null>(null)
  const [form] = Form.useForm<ModelFormValues>()
  const [previewUrl, setPreviewUrl] = useState<string>('')

  const openAddModal = () => {
    setEditingModel(null)
    form.resetFields()
    form.setFieldsValue({
      speed: DEFAULT_VOICE_CONFIG.speed,
      volume: DEFAULT_VOICE_CONFIG.volume,
      pitch: DEFAULT_VOICE_CONFIG.pitch,
      language: DEFAULT_VOICE_CONFIG.language,
      style: DEFAULT_VOICE_CONFIG.style,
      generationModel: 'SekoTalk',
      defaultPrompt: '让角色根据音频内容自然说话'
    })
    setPreviewUrl('')
    setModalOpen(true)
  }

  const openEditModal = (model: AvatarModel) => {
    setEditingModel(model)
    form.setFieldsValue({
      name: model.name,
      description: model.description,
      imageUrl: model.imageUrl,
      speakerId: model.voiceConfig.speakerId,
      speakerName: model.voiceConfig.speakerName,
      speed: model.voiceConfig.speed,
      volume: model.voiceConfig.volume,
      pitch: model.voiceConfig.pitch,
      language: model.voiceConfig.language,
      style: model.voiceConfig.style,
      generationModel: model.generationModel,
      defaultPrompt: model.defaultPrompt
    })
    setPreviewUrl(model.imageUrl)
    setModalOpen(true)
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      const voiceConfig: VoiceConfig = {
        speakerId: values.speakerId,
        speakerName: values.speakerName,
        speed: values.speed,
        volume: values.volume,
        pitch: values.pitch,
        language: values.language,
        style: values.style
      }

      if (editingModel) {
        updateModel(editingModel.id, {
          name: values.name,
          description: values.description,
          imageUrl: values.imageUrl,
          voiceConfig,
          generationModel: values.generationModel,
          defaultPrompt: values.defaultPrompt
        })
        message.success('模特已更新')
      } else {
        addModel({
          name: values.name,
          description: values.description,
          imageUrl: values.imageUrl,
          voiceConfig,
          generationModel: values.generationModel,
          defaultPrompt: values.defaultPrompt
        })
        message.success('模特已添加')
      }
      setModalOpen(false)
    } catch {
      // form validation failed
    }
  }

  const handleDelete = (id: string) => {
    deleteModel(id)
    message.success('模特已删除')
  }

  const handleCopy = (model: AvatarModel) => {
    addModel({
      name: `${model.name} (副本)`,
      description: model.description,
      imageUrl: model.imageUrl,
      voiceConfig: { ...model.voiceConfig },
      generationModel: model.generationModel,
      defaultPrompt: model.defaultPrompt
    })
    message.success('模特已复制')
  }

  const headerExtra = (
    <Button type="primary" icon={<PlusOutlined />} onClick={openAddModal}>
      添加模特
    </Button>
  )

  if (models.length === 0) {
    return (
      <div>
        <PageHeader title="模特管理" subtitle="管理数字人角色形象、音色等配置" extra={headerExtra} />
        <EmptyState
          icon={<UserOutlined />}
          title="暂无模特"
          description="添加你的第一个数字人模特，配置形象和音色开始生成视频"
          action={
            <Button type="primary" icon={<PlusOutlined />} onClick={openAddModal}>
              添加模特
            </Button>
          }
        />
        {renderModal()}
      </div>
    )
  }

  return (
    <div>
      <PageHeader title="模特管理" subtitle="管理数字人角色形象、音色等配置" extra={headerExtra} />

      <Row gutter={[16, 16]}>
        {models.map((model) => {
          const isHovered = hoveredId === model.id
          return (
            <Col key={model.id} xs={24} sm={12} md={8} lg={6}>
              <Card
                style={{
                  ...styles.card,
                  border: isHovered
                    ? `1px solid ${themeToken.colors.accentPrimary}`
                    : `1px solid ${themeToken.colors.borderBase}`
                }}
                styles={{ body: { padding: 0 } }}
                onMouseEnter={() => setHoveredId(model.id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                {/* 人物图片预览 */}
                <div style={styles.imageWrapper}>
                  {model.imageUrl ? (
                    <img src={model.imageUrl} alt={model.name} style={styles.image} />
                  ) : (
                    <div style={styles.imagePlaceholder}>
                      <UserOutlined style={{ fontSize: 32, color: themeToken.colors.textTertiary }} />
                    </div>
                  )}
                </div>

                {/* 模特信息 */}
                <div style={styles.cardBody}>
                  <div style={styles.cardName}>{model.name}</div>
                  {model.description && (
                    <div style={styles.cardDesc}>{model.description}</div>
                  )}

                  {/* 标签信息 */}
                  <div style={styles.tagRow}>
                    <Tag color="blue" style={styles.tag}>
                      {model.voiceConfig.speakerName}
                    </Tag>
                    <Tag color="green" style={styles.tag}>
                      {model.voiceConfig.speed}x
                    </Tag>
                    <Tag color="purple" style={styles.tag}>
                      {model.generationModel}
                    </Tag>
                  </div>

                  {/* 操作按钮 */}
                  <div style={styles.actions}>
                    <Button
                      type="text"
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => openEditModal(model)}
                      style={styles.actionBtn}
                    >
                      编辑
                    </Button>
                    <Button
                      type="text"
                      size="small"
                      icon={<CopyOutlined />}
                      onClick={() => handleCopy(model)}
                      style={styles.actionBtn}
                    >
                      复制
                    </Button>
                    <Popconfirm
                      title="确定删除此模特？"
                      onConfirm={() => handleDelete(model.id)}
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
                    <Button
                      type="text"
                      size="small"
                      icon={<PlayCircleOutlined />}
                      onClick={() => navigate(`/avatars/generate?modelId=${model.id}`)}
                      style={{ ...styles.actionBtn, color: themeToken.colors.accentSuccess }}
                    >
                      去生成
                    </Button>
                  </div>
                </div>
              </Card>
            </Col>
          )
        })}
      </Row>

      {renderModal()}
    </div>
  )

  function renderModal() {
    return (
      <Modal
        title={editingModel ? '编辑模特' : '添加模特'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={handleSubmit}
        okText={editingModel ? '保存' : '添加'}
        cancelText="取消"
        width={640}
        destroyOnClose
        styles={{
          header: { background: themeToken.colors.bgSecondary, borderBottom: `1px solid ${themeToken.colors.borderBase}` },
          body: { background: themeToken.colors.bgSecondary, maxHeight: '60vh', overflowY: 'auto' },
          footer: { background: themeToken.colors.bgSecondary, borderTop: `1px solid ${themeToken.colors.borderBase}` },
          content: { background: themeToken.colors.bgSecondary }
        }}
      >
        <Form
          form={form}
          layout="vertical"
          style={{ marginTop: 16 }}
        >
          {/* 基本信息 */}
          <div style={styles.sectionTitle}>基本信息</div>
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入模特名称' }]}>
            <Input placeholder="如：1号模特 - 阿雅" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <TextArea placeholder="模特描述（可选）" rows={2} />
          </Form.Item>

          {/* 人物图片 */}
          <div style={styles.sectionTitle}>人物图片</div>
          <Form.Item name="imageUrl" label="图片URL" rules={[{ required: true, message: '请输入图片URL' }]}>
            <Input
              placeholder="输入人物图片CDN地址"
              onChange={(e) => setPreviewUrl(e.target.value)}
            />
          </Form.Item>
          {previewUrl && (
            <div style={styles.imagePreview}>
              <img
                src={previewUrl}
                alt="预览"
                style={{ maxWidth: '100%', maxHeight: 160, objectFit: 'contain', borderRadius: 6 }}
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
              />
            </div>
          )}

          {/* 音色配置 */}
          <div style={styles.sectionTitle}>音色配置</div>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="speakerId" label="音色ID" rules={[{ required: true, message: '请输入音色ID' }]}>
                <Input placeholder="音色ID" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="speakerName" label="音色名称" rules={[{ required: true, message: '请输入音色名称' }]}>
                <Input placeholder="如：阿雅分享三餐的音色" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="speed" label="语速 (0.5 - 2.0)">
            <Slider min={0.5} max={2.0} step={0.1} marks={{ 0.5: '0.5', 1.0: '1.0', 1.5: '1.5', 2.0: '2.0' }} />
          </Form.Item>
          <Form.Item name="volume" label="音量 (-50 - 100)">
            <Slider min={-50} max={100} marks={{ '-50': '-50', 0: '0', 50: '50', 100: '100' }} />
          </Form.Item>
          <Form.Item name="pitch" label="音调 (-12 - 12)">
            <Slider min={-12} max={12} marks={{ '-12': '-12', 0: '0', 12: '12' }} />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="language" label="语言">
                <Select
                  options={[
                    { label: '中文', value: 'ZH_CN' },
                    { label: 'English', value: 'EN_US' }
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="style" label="风格">
                <Input placeholder="如：正常" />
              </Form.Item>
            </Col>
          </Row>

          {/* 生成配置 */}
          <div style={styles.sectionTitle}>生成配置</div>
          <Form.Item name="generationModel" label="模型选择">
            <Select
              options={[
                { label: 'SekoTalk', value: 'SekoTalk' },
                { label: 'SekoTalk-V2.7', value: 'SekoTalk-V2.7' }
              ]}
            />
          </Form.Item>
          <Form.Item name="defaultPrompt" label="默认提示词">
            <TextArea placeholder="如：让角色根据音频内容自然说话" rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    )
  }
}

const styles: Record<string, CSSProperties> = {
  card: {
    background: themeToken.colors.bgSecondary,
    borderRadius: themeToken.borderRadius,
    overflow: 'hidden',
    transition: 'border-color 0.2s ease'
  },
  imageWrapper: {
    width: '100%',
    height: 180,
    overflow: 'hidden',
    background: themeToken.colors.bgTertiary,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  image: {
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },
  imagePlaceholder: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%'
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
    gap: 4,
    flexWrap: 'wrap'
  },
  actionBtn: {
    color: themeToken.colors.textSecondary,
    fontSize: 12,
    padding: '0 4px'
  },
  sectionTitle: {
    color: themeToken.colors.textPrimary,
    fontSize: 14,
    fontWeight: 600,
    marginBottom: 12,
    marginTop: 16,
    paddingBottom: 8,
    borderBottom: `1px solid ${themeToken.colors.borderBase}`
  },
  imagePreview: {
    marginBottom: 16,
    padding: 12,
    background: themeToken.colors.bgTertiary,
    borderRadius: 8,
    textAlign: 'center' as const
  }
}
