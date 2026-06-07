/**
 * 浏览器环境日志系统
 *
 * 设计目标：
 * - 支持 debug / info / warn / error 四种级别
 * - 同时输出到 console，并保留最近 N 条日志在内存中（便于后续在 UI 中展示）
 * - 每条日志包含 timestamp、level、module、message、data
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LogEntry {
  timestamp: string
  level: LogLevel
  module: string
  message: string
  data?: unknown
}

class Logger {
  private logs: LogEntry[] = []
  private maxLogs = 500

  log(level: LogLevel, module: string, message: string, data?: unknown): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      module,
      message,
      data
    }
    this.logs.push(entry)
    if (this.logs.length > this.maxLogs) this.logs.shift()

    const prefix = `[${entry.timestamp.slice(11, 19)}][${module}]`
    switch (level) {
      case 'debug':
        // eslint-disable-next-line no-console
        console.debug(prefix, message, data ?? '')
        break
      case 'info':
        // eslint-disable-next-line no-console
        console.info(prefix, message, data ?? '')
        break
      case 'warn':
        // eslint-disable-next-line no-console
        console.warn(prefix, message, data ?? '')
        break
      case 'error':
        // eslint-disable-next-line no-console
        console.error(prefix, message, data ?? '')
        break
    }
  }

  debug(module: string, message: string, data?: unknown): void {
    this.log('debug', module, message, data)
  }

  info(module: string, message: string, data?: unknown): void {
    this.log('info', module, message, data)
  }

  warn(module: string, message: string, data?: unknown): void {
    this.log('warn', module, message, data)
  }

  error(module: string, message: string, data?: unknown): void {
    this.log('error', module, message, data)
  }

  /** 获取最近的日志（返回拷贝，避免外部修改） */
  getLogs(): LogEntry[] {
    return [...this.logs]
  }

  /** 清空所有日志 */
  clear(): void {
    this.logs = []
  }
}

export const logger = new Logger()
