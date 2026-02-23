/**
 * Logger utility with strategic logging levels
 * 
 * Philosophy: Log enough to trace errors and understand decisions,
 * without saturating output or exposing sensitive data.
 */

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

const LOG_LEVELS: Record<LogLevel, number> = {
  DEBUG: 0,
  INFO: 1,
  WARN: 2,
  ERROR: 3,
};

const CURRENT_LEVEL = (process.env.LOG_LEVEL as LogLevel) || 'INFO';

function shouldLog(level: LogLevel): boolean {
  return LOG_LEVELS[level] >= LOG_LEVELS[CURRENT_LEVEL];
}

function formatMessage(
  level: LogLevel,
  component: string,
  message: string,
  context?: Record<string, any>
): string {
  const timestamp = new Date().toISOString();
  const contextStr = context ? ' ' + JSON.stringify(context) : '';
  return `[${timestamp}] [${level}] [${component}] ${message}${contextStr}`;
}

export const logger = {
  debug(component: string, message: string, context?: Record<string, any>) {
    if (shouldLog('DEBUG')) {
      console.log(formatMessage('DEBUG', component, message, context));
    }
  },

  info(component: string, message: string, context?: Record<string, any>) {
    if (shouldLog('INFO')) {
      console.log(formatMessage('INFO', component, message, context));
    }
  },

  warn(component: string, message: string, context?: Record<string, any>) {
    if (shouldLog('WARN')) {
      console.warn(formatMessage('WARN', component, message, context));
    }
  },

  error(component: string, message: string, context?: Record<string, any>) {
    if (shouldLog('ERROR')) {
      console.error(formatMessage('ERROR', component, message, context));
    }
  },

  /**
   * Log function entry/exit for tracing
   */
  trace<T>(
    component: string,
    operation: string,
    fn: () => T,
    context?: Record<string, any>
  ): T {
    this.debug(component, `${operation} - START`, context);
    const start = Date.now();
    try {
      const result = fn();
      const duration = Date.now() - start;
      this.debug(component, `${operation} - END`, { duration, ...context });
      return result;
    } catch (error) {
      const duration = Date.now() - start;
      this.error(component, `${operation} - FAILED`, { 
        duration, 
        error: error instanceof Error ? error.message : 'Unknown',
        ...context 
      });
      throw error;
    }
  },

  /**
   * Log async function entry/exit for tracing
   */
  async traceAsync<T>(
    component: string,
    operation: string,
    fn: () => Promise<T>,
    context?: Record<string, any>
  ): Promise<T> {
    this.debug(component, `${operation} - START`, context);
    const start = Date.now();
    try {
      const result = await fn();
      const duration = Date.now() - start;
      this.debug(component, `${operation} - END`, { duration, ...context });
      return result;
    } catch (error) {
      const duration = Date.now() - start;
      this.error(component, `${operation} - FAILED`, { 
        duration, 
        error: error instanceof Error ? error.message : 'Unknown',
        ...context 
      });
      throw error;
    }
  },
};

/**
 * Sanitize sensitive data from logs
 */
export function sanitizeForLog(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj;
  
  const sensitiveKeys = ['apiKey', 'api_key', 'password', 'token', 'secret', 'authorization'];
  const sanitized: any = {};
  
  for (const [key, value] of Object.entries(obj)) {
    if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
      sanitized[key] = '***REDACTED***';
    } else if (typeof value === 'object') {
      sanitized[key] = sanitizeForLog(value);
    } else {
      sanitized[key] = value;
    }
  }
  
  return sanitized;
}
