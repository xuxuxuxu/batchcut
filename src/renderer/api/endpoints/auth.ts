import client from '../client'
import type { ApiResponse, LoginRequest, LoginResponse } from '@renderer/types/api'

export async function login(data: LoginRequest): Promise<LoginResponse> {
  const res = await client.post<ApiResponse<LoginResponse>>('/auth/login', data)
  return res.data.data
}

export async function refreshToken(token: string): Promise<LoginResponse> {
  const res = await client.post<ApiResponse<LoginResponse>>('/auth/refresh', { refreshToken: token })
  return res.data.data
}

export async function testConnection(): Promise<boolean> {
  try {
    await client.get('/health')
    return true
  } catch {
    return false
  }
}
