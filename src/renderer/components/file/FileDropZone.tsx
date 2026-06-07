import { Upload, Button } from 'antd'
import { InboxOutlined } from '@ant-design/icons'
import { useFileStore } from '@renderer/stores/file-store'
import type { SelectedFile } from '@renderer/stores/file-store'

const { Dragger } = Upload

interface FileDropZoneProps {
  onBrowse?: () => Promise<string[]>
}

export function FileDropZone({ onBrowse }: FileDropZoneProps) {
  const addFiles = useFileStore((s) => s.addFiles)

  const handleBrowse = async () => {
    if (!onBrowse) return
    const paths = await onBrowse()
    if (paths.length > 0) {
      const files: SelectedFile[] = paths.map((p) => ({
        path: p,
        name: p.split('/').pop() || p,
        size: 0
      }))
      addFiles(files)
    }
  }

  return (
    <Dragger
      multiple
      showUploadList={false}
      beforeUpload={() => false}
      customRequest={async ({ file }) => {
        const f = file as File
        addFiles([{ path: f.name, name: f.name, size: f.size, file: f }])
      }}
      style={{ background: 'transparent', border: '1px dashed #303055' }}
    >
      <p style={{ fontSize: 40, color: '#6c5ce7' }}>
        <InboxOutlined />
      </p>
      <p style={{ color: '#a0a0b8', fontSize: 16 }}>拖拽视频文件到此处，或点击选择文件</p>
      <p style={{ color: '#6a6a88', fontSize: 13 }}>支持 MP4、AVI、MOV、MKV 等格式</p>
    </Dragger>
  )
}
