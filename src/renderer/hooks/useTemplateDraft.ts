import { useEffect, useRef, useState, useCallback } from 'react'
import type { EditingTemplate } from '@renderer/types/template'

const DRAFT_PREFIX = 'batchcut_template_draft_'
const DRAFT_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000 // 7 天过期

interface DraftData {
  template: EditingTemplate
  savedAt: number
}

function getDraftKey(templateId?: string): string {
  return `${DRAFT_PREFIX}${templateId || 'new'}`
}

/**
 * 模板编辑器自动保存草稿 hook
 * - 1秒防抖自动保存到 localStorage
 * - 页面加载时恢复草稿
 * - 正式保存后清除草稿
 * - 超过7天的草稿自动清除
 */
export function useTemplateDraft(templateId?: string) {
  const [draftStatus, setDraftStatus] = useState<'idle' | 'saved'>('idle')
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // 启动时清理所有过期草稿
  useEffect(() => {
    cleanExpiredDrafts()
  }, [])

  /** 保存草稿（带1秒防抖） */
  const saveDraft = useCallback(
    (template: EditingTemplate) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
      timerRef.current = setTimeout(() => {
        const key = getDraftKey(templateId)
        const data: DraftData = {
          template,
          savedAt: Date.now()
        }
        try {
          localStorage.setItem(key, JSON.stringify(data))
          setDraftStatus('saved')
          // 2秒后隐藏"草稿已保存"提示
          if (statusTimerRef.current) {
            clearTimeout(statusTimerRef.current)
          }
          statusTimerRef.current = setTimeout(() => {
            setDraftStatus('idle')
          }, 2000)
        } catch {
          // localStorage 写入失败时静默忽略
        }
      }, 1000)
    },
    [templateId]
  )

  /** 恢复草稿，返回保存的模板数据或 null */
  const restoreDraft = useCallback((): EditingTemplate | null => {
    const key = getDraftKey(templateId)
    try {
      const raw = localStorage.getItem(key)
      if (!raw) return null
      const data: DraftData = JSON.parse(raw)
      // 检查是否过期
      if (Date.now() - data.savedAt > DRAFT_EXPIRY_MS) {
        localStorage.removeItem(key)
        return null
      }
      return data.template
    } catch {
      return null
    }
  }, [templateId])

  /** 清除当前草稿（正式保存成功后调用） */
  const clearDraft = useCallback(() => {
    const key = getDraftKey(templateId)
    localStorage.removeItem(key)
    setDraftStatus('idle')
  }, [templateId])

  /** 清理所有过期草稿 */
  function cleanExpiredDrafts(): void {
    const now = Date.now()
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith(DRAFT_PREFIX)) {
        try {
          const raw = localStorage.getItem(key)
          if (raw) {
            const data: DraftData = JSON.parse(raw)
            if (now - data.savedAt > DRAFT_EXPIRY_MS) {
              localStorage.removeItem(key)
            }
          }
        } catch {
          // 解析失败的也清除
          localStorage.removeItem(key!)
        }
      }
    }
  }

  // 组件卸载时清理 timers
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
    }
  }, [])

  return {
    /** 当前草稿状态：idle 无提示, saved 刚保存 */
    draftStatus,
    /** 保存草稿（防抖1秒） */
    saveDraft,
    /** 恢复草稿 */
    restoreDraft,
    /** 清除草稿 */
    clearDraft
  }
}
