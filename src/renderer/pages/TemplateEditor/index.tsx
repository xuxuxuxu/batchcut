import { useState, useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { message } from 'antd'
import { useParams, useNavigate } from 'react-router'
import { PageHeader } from '@renderer/components/common/PageHeader'
import { useTemplateStore } from '@renderer/stores/template-store'
import { DEFAULT_TEMPLATE } from '@renderer/types/template'
import type { SubtitleSegment } from '@renderer/types/template'
import { themeToken } from '@renderer/styles/theme'
import { recognizeSubtitlesFromVideo } from '@renderer/api/aliyun/asr'
import { previewCompose } from '@renderer/api/aliyun/workflow'
import { useTemplateDraft } from '@renderer/hooks/useTemplateDraft'
import { ConfigPanel } from './ConfigPanel'
import { PreviewArea } from './PreviewArea'
import { SubtitleTimeline } from './SubtitleTimeline'
import type { PreviewComposeState } from './PreviewArea'

export function TemplateEditor() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const currentTemplate = useTemplateStore((s) => s.currentTemplate)
  const setCurrentTemplate = useTemplateStore((s) => s.setCurrentTemplate)
  const updateCurrentTemplate = useTemplateStore((s) => s.updateCurrentTemplate)
  const saveTemplate = useTemplateStore((s) => s.saveTemplate)
  const loadTemplate = useTemplateStore((s) => s.loadTemplate)

  // 字幕识别状态
  const [recognizedSubtitles, setRecognizedSubtitles] = useState<SubtitleSegment[]>([])
  const [asrLoading, setAsrLoading] = useState(false)
  const videoFileRef = useRef<File | null>(null)
  const videoMediaIdRef = useRef<string | undefined>(undefined)

  // 预览合成状态
  const [previewState, setPreviewState] = useState<PreviewComposeState>({
    composing: false,
    progress: 0,
    message: '',
    composedVideoUrl: null
  })

  // 草稿自动保存
  const { draftStatus, saveDraft, restoreDraft, clearDraft } = useTemplateDraft(id)
  const draftRestoredRef = useRef(false)

  useEffect(() => {
    if (id) {
      loadTemplate(id)
    } else {
      setCurrentTemplate({ ...DEFAULT_TEMPLATE })
    }
    return () => setCurrentTemplate(null)
  }, [id])

  // 页面加载后尝试恢复草稿
  useEffect(() => {
    if (draftRestoredRef.current) return
    if (!currentTemplate) return
    const draft = restoreDraft()
    if (draft) {
      setCurrentTemplate(draft)
      message.info('已恢复上次编辑的草稿')
    }
    draftRestoredRef.current = true
  }, [currentTemplate])

  // 模板变化时自动保存草稿
  useEffect(() => {
    if (!currentTemplate || !draftRestoredRef.current) return
    saveDraft(currentTemplate)
  }, [currentTemplate, saveDraft])

  const handleChange = (updates: Partial<typeof DEFAULT_TEMPLATE>) => {
    updateCurrentTemplate(updates)
  }

  const handleSave = () => {
    if (!currentTemplate) return
    if (!currentTemplate.name.trim()) {
      message.warning('请先输入模板名称')
      return
    }
    const saved = saveTemplate(currentTemplate)
    clearDraft()
    message.success('模板保存成功')
    if (!id) {
      navigate(`/templates/editor/${saved.id}`, { replace: true })
    }
  }

  const handlePreview = async () => {
    const videoFile = videoFileRef.current
    if (!videoFile) {
      message.warning('请先上传预览视频')
      return
    }
    if (!currentTemplate) return

    // 设置合成中状态
    setPreviewState({
      composing: true,
      progress: 0,
      message: '准备合成...',
      composedVideoUrl: null
    })

    try {
      // 如果没有识别字幕，先自动执行 ASR 识别
      let subtitles = recognizedSubtitles
      if (!subtitles || subtitles.length === 0) {
        setPreviewState((prev) => ({
          ...prev,
          message: '正在自动识别字幕...'
        }))
        setAsrLoading(true)
        try {
          const asrResult = await recognizeSubtitlesFromVideo(videoFile, (status) => {
            console.log('[TemplateEditor] 自动 ASR 进度:', status)
          })
          subtitles = asrResult.subtitles
          videoMediaIdRef.current = asrResult.mediaId
          setRecognizedSubtitles(subtitles)
          console.log('[TemplateEditor] 自动 ASR 识别结果:', { count: subtitles.length, mediaId: asrResult.mediaId })
          if (subtitles.length === 0) {
            message.warning('字幕识别完成但未识别到内容，将继续无字幕合成')
          } else {
            message.success(`自动识别字幕完成，共 ${subtitles.length} 条`)
          }
        } catch (asrError) {
          console.error('[TemplateEditor] 自动 ASR 识别失败:', asrError)
          message.warning('字幕自动识别失败，将继续无字幕合成')
          subtitles = []
        } finally {
          setAsrLoading(false)
        }
      }

      setPreviewState((prev) => ({
        ...prev,
        message: '开始合成...',
        progress: 0
      }))

      const result = await previewCompose({
        videoFile,
        template: currentTemplate,
        subtitles: subtitles.length > 0 ? subtitles : undefined,
        videoMediaId: videoMediaIdRef.current,
        onProgress: (stage, percent, msg) => {
          setPreviewState((prev) => ({
            ...prev,
            progress: percent,
            message: msg
          }))
        }
      })

      if (result.success && result.outputUrl) {
        setPreviewState({
          composing: false,
          progress: 100,
          message: '合成完成！',
          composedVideoUrl: result.outputUrl
        })
        message.success('预览合成完成！')
      } else {
        setPreviewState((prev) => ({
          ...prev,
          composing: false,
          message: ''
        }))
        message.error(`预览合成失败: ${result.error || '未知错误'}`)
      }
    } catch (error) {
      setPreviewState((prev) => ({
        ...prev,
        composing: false,
        message: ''
      }))
      message.error(`预览合成异常: ${error instanceof Error ? error.message : '未知错误'}`)
    }
  }

  const handleVideoFileChange = (file: File | null) => {
    videoFileRef.current = file
    videoMediaIdRef.current = undefined
    // 换了视频时清空之前的字幕
    setRecognizedSubtitles([])
  }

  const handleRecognizeSubtitles = async () => {
    const videoFile = videoFileRef.current
    if (!videoFile) {
      message.warning('请先上传预览视频')
      return
    }
    console.log('[TemplateEditor] 识别字幕按钮点击', {
      fileName: videoFile.name,
      fileSize: `${(videoFile.size / 1024 / 1024).toFixed(2)} MB`,
      fileType: videoFile.type
    })
    setAsrLoading(true)
    try {
      const result = await recognizeSubtitlesFromVideo(videoFile, (status) => {
        // 进度回调
        console.log('[TemplateEditor] ASR 进度:', status)
      })
      const subtitles = result.subtitles
      videoMediaIdRef.current = result.mediaId
      console.log('[TemplateEditor] ASR 识别结果:', { count: subtitles.length, subtitles: subtitles.slice(0, 3), mediaId: result.mediaId })
      setRecognizedSubtitles(subtitles)
      if (subtitles.length === 0) {
        message.warning('字幕识别完成但未识别到内容，请检查视频是否包含语音')
      } else {
        message.success(`字幕识别完成，共 ${subtitles.length} 条`)
      }
    } catch (error) {
      console.error('[TemplateEditor] ASR 识别失败:', error)
      message.error(`字幕识别失败: ${error instanceof Error ? error.message : '未知错误'}`)
    } finally {
      setAsrLoading(false)
    }
  }

  if (!currentTemplate) {
    return <div style={styles.loading}>加载中...</div>
  }

  return (
    <div style={styles.page}>
      <PageHeader
        title={id ? '编辑模板' : '新建模板'}
        subtitle={currentTemplate.name || '未命名模板'}
      />
      {draftStatus === 'saved' && (
        <div style={styles.draftHint}>草稿已保存</div>
      )}
      <div style={styles.body}>
        <div style={styles.left}>
          <ConfigPanel template={currentTemplate} onChange={handleChange} />
        </div>
        <div style={styles.right}>
          <div style={styles.previewSection}>
            <PreviewArea
              template={currentTemplate}
              onSave={handleSave}
              onPreview={handlePreview}
              onRecognizeSubtitles={handleRecognizeSubtitles}
              asrLoading={asrLoading}
              onVideoFileChange={handleVideoFileChange}
              previewState={previewState}
            />
          </div>
          <div style={styles.subtitleSection}>
            <SubtitleTimeline
              subtitles={recognizedSubtitles}
              loading={asrLoading}
              illustrationConfig={currentTemplate.illustrationConfig}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  page: {
    height: 'calc(100vh - 52px - 48px)',
    display: 'flex',
    flexDirection: 'column'
  },
  loading: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '50vh',
    color: themeToken.colors.textTertiary
  },
  draftHint: {
    fontSize: 12,
    color: themeToken.colors.textTertiary,
    textAlign: 'right' as const,
    marginTop: -4,
    marginBottom: 4,
    transition: 'opacity 0.3s',
    opacity: 0.8
  },
  body: {
    flex: 1,
    display: 'flex',
    gap: 20,
    minHeight: 0
  },
  left: {
    width: 380,
    flexShrink: 0,
    background: themeToken.colors.bgSecondary,
    borderRadius: themeToken.borderRadius,
    border: `1px solid ${themeToken.colors.borderBase}`,
    padding: 12,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column'
  },
  right: {
    flex: 1,
    display: 'flex',
    flexDirection: 'row',
    gap: 16,
    minWidth: 0
  },
  previewSection: {
    flex: 1,
    background: themeToken.colors.bgSecondary,
    borderRadius: themeToken.borderRadius,
    border: `1px solid ${themeToken.colors.borderBase}`,
    padding: 20,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0
  },
  subtitleSection: {
    width: 380,
    flexShrink: 0,
    background: themeToken.colors.bgSecondary,
    borderRadius: themeToken.borderRadius,
    border: `1px solid ${themeToken.colors.borderBase}`,
    padding: 16,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column'
  }
}
