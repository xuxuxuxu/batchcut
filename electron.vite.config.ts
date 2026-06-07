import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@shared': resolve('src/shared')
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@shared': resolve('src/shared')
      }
    }
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer'),
        '@shared': resolve('src/shared')
      }
    },
    plugins: [react()],
    server: {
      port: 6755,
      proxy: {
        '/api/dashscope': {
          target: 'https://dashscope.aliyuncs.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/dashscope/, '')
        },
        '/api/ims': {
          target: 'https://ice.cn-shanghai.aliyuncs.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/ims/, '')
        },
        '/api/vod': {
          target: 'https://vod.cn-shanghai.aliyuncs.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/vod/, '')
        }
      }
    }
  }
})
