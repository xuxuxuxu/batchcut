import axios from 'axios'
import { useSettingsStore } from '@renderer/stores/settings-store'

const client = axios.create({
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
})

client.interceptors.request.use((config) => {
  const { apiEndpoint, authToken } = useSettingsStore.getState()
  config.baseURL = apiEndpoint
  if (authToken) {
    config.headers.Authorization = `Bearer ${authToken}`
  }
  return config
})

client.interceptors.response.use(
  (response) => {
    const { data } = response
    if (data.code !== undefined && data.code !== 0) {
      return Promise.reject(new Error(data.message || '请求失败'))
    }
    return data
  },
  (error) => {
    if (error.response?.status === 401) {
      useSettingsStore.getState().setAuthToken('')
    }
    const message = error.response?.data?.message || error.message || '网络错误'
    return Promise.reject(new Error(message))
  }
)

export default client
