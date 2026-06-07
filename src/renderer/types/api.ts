import type { Task, TaskConfig } from './task'

export interface ApiResponse<T> {
  code: number
  data: T
  message: string
}

export interface CreateTaskRequest {
  name: string
  type: TaskConfig['type']
  files: Array<{ path: string; name: string; size: number }>
  config: TaskConfig
  outputDir: string
}

export interface TaskListParams {
  page: number
  limit: number
  status?: string
  type?: string
  search?: string
}

export interface TaskListResponse {
  items: Task[]
  total: number
  page: number
  limit: number
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  refreshToken: string
  expiresIn: number
}

export interface Template {
  id: string
  name: string
  type: TaskConfig['type']
  config: TaskConfig
  createdAt: string
}
