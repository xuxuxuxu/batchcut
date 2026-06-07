import { Table, Button } from 'antd'
import { DeleteOutlined } from '@ant-design/icons'
import { useFileStore } from '@renderer/stores/file-store'
import type { SelectedFile } from '@renderer/stores/file-store'

export function FileListTable() {
  const files = useFileStore((s) => s.files)
  const removeFile = useFileStore((s) => s.removeFile)

  const columns = [
    {
      title: '文件名',
      dataIndex: 'name',
      key: 'name',
      ellipsis: true
    },
    {
      title: '大小',
      dataIndex: 'size',
      key: 'size',
      width: 120,
      render: (size: number) => {
        if (size === 0) return '-'
        if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
        if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`
        return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`
      }
    },
    {
      title: '操作',
      key: 'action',
      width: 60,
      render: (_: unknown, record: SelectedFile) => (
        <Button type="text" danger icon={<DeleteOutlined />} size="small" onClick={() => removeFile(record.path)} />
      )
    }
  ]

  return (
    <Table
      dataSource={files}
      columns={columns}
      rowKey="path"
      size="small"
      pagination={false}
      style={{ marginTop: 16 }}
    />
  )
}
