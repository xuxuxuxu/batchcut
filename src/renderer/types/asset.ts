export type AssetType = 'image' | 'bgm' | 'video'

export interface Asset {
  id: string
  name: string
  type: AssetType
  url: string            // OSS URL
  mediaId?: string       // IMS 媒资ID（上传到IMS后填充）
  thumbnail?: string     // 缩略图URL
  duration?: number      // BGM/视频时长(秒)
  tags: string[]         // 标签（用于关键词匹配）
  fileSize: number       // 文件大小(bytes)
  createdAt: string      // ISO日期字符串
}
