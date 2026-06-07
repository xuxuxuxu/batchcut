import client from '../client'
import type { ApiResponse, Template } from '@renderer/types/api'

export async function getTemplates(): Promise<Template[]> {
  const res = await client.get<ApiResponse<Template[]>>('/templates')
  return res.data.data
}

export async function createTemplate(data: Omit<Template, 'id' | 'createdAt'>): Promise<Template> {
  const res = await client.post<ApiResponse<Template>>('/templates', data)
  return res.data.data
}

export async function deleteTemplate(id: string): Promise<void> {
  await client.delete(`/templates/${id}`)
}
