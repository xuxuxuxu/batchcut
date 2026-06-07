import client from '../client'
import type { ApiResponse, TaskListParams, TaskListResponse, CreateTaskRequest } from '@renderer/types/api'
import type { Task } from '@renderer/types/task'

export async function getTasks(params: TaskListParams): Promise<TaskListResponse> {
  const res = await client.get<ApiResponse<TaskListResponse>>('/tasks', { params })
  return res.data.data
}

export async function getTask(id: string): Promise<Task> {
  const res = await client.get<ApiResponse<Task>>(`/tasks/${id}`)
  return res.data.data
}

export async function createTask(data: CreateTaskRequest): Promise<Task> {
  const res = await client.post<ApiResponse<Task>>('/tasks', data)
  return res.data.data
}

export async function cancelTask(id: string): Promise<void> {
  await client.post(`/tasks/${id}/cancel`)
}

export async function retryTask(id: string): Promise<Task> {
  const res = await client.post<ApiResponse<Task>>(`/tasks/${id}/retry`)
  return res.data.data
}

export async function deleteTask(id: string): Promise<void> {
  await client.delete(`/tasks/${id}`)
}
