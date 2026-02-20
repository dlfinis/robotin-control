import pino from 'pino';
import { getConfig } from '../config';

export interface LogEntry {
  id: string;
  level: 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';
  module: string;
  message: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

/**
 * Create a logger instance
 */
function createLogger() {
  const config = getConfig();
  
  return pino({
    level: config.logLevel,
    base: {
      pid: process.pid,
    },
  });
}

// Singleton logger instance
let loggerInstance: pino.Logger | null = null;

// Log callback for real-time streaming
let logCallback: ((entry: LogEntry) => void) | null = null;

/**
 * Get the logger singleton
 */
export function getLogger(): pino.Logger {
  if (!loggerInstance) {
    loggerInstance = createLogger();
  }
  return loggerInstance;
}

/**
 * Create a child logger with additional context
 */
export function getChildLogger(context: Record<string, unknown>): pino.Logger {
  return getLogger().child(context);
}

/**
 * Reset the logger singleton
 * Useful for testing
 */
export function resetLogger(): void {
  loggerInstance = null;
}

/**
 * Set callback for real-time log streaming
 */
export function setLogCallback(callback: ((entry: LogEntry) => void) | null): void {
  logCallback = callback;
}

/**
 * Create a module logger that captures logs for streaming
 */
export function createModuleLogger(module: string) {
  const baseLogger = getLogger().child({ module });
  
  const createLogEntry = (level: LogEntry['level'], message: string, metadata?: Record<string, unknown>): LogEntry => ({
    id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    level,
    module,
    message,
    timestamp: new Date().toISOString(),
    metadata,
  });
  
  return {
    trace: (msg: string, meta?: Record<string, unknown>) => {
      baseLogger.trace(meta, msg);
      if (logCallback) logCallback(createLogEntry('trace', msg, meta));
    },
    debug: (msg: string, meta?: Record<string, unknown>) => {
      baseLogger.debug(meta, msg);
      if (logCallback) logCallback(createLogEntry('debug', msg, meta));
    },
    info: (msg: string, meta?: Record<string, unknown>) => {
      baseLogger.info(meta, msg);
      if (logCallback) logCallback(createLogEntry('info', msg, meta));
    },
    warn: (msg: string, meta?: Record<string, unknown>) => {
      baseLogger.warn(meta, msg);
      if (logCallback) logCallback(createLogEntry('warn', msg, meta));
    },
    error: (msg: string, meta?: Record<string, unknown>) => {
      baseLogger.error(meta, msg);
      if (logCallback) logCallback(createLogEntry('error', msg, meta));
    },
    fatal: (msg: string, meta?: Record<string, unknown>) => {
      baseLogger.fatal(meta, msg);
      if (logCallback) logCallback(createLogEntry('fatal', msg, meta));
    },
    child: (ctx: Record<string, unknown>) => createModuleLogger(`${module}:${JSON.stringify(ctx)}`),
  };
}

// Export default logger with module support
export default {
  ...getLogger(),
  onLog: null as ((entry: LogEntry) => void) | null,
};
