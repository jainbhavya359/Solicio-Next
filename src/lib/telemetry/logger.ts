import pino from 'pino';
import TelemetryModel from '@/src/models/TelemetryModel';
import connect from '@/src/dbConfig/dbConnection';

const isDev = process.env.NODE_ENV !== 'production';

const pinoLogger = pino({
  level: isDev ? 'trace' : 'info',
  transport: isDev
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          ignore: 'pid,hostname',
        },
      }
    : undefined,
  base: {
    env: process.env.NODE_ENV,
    service: 'solicio-erp',
  },
  redact: {
    paths: ['password', 'token', 'secret', 'amount', 'creditCard', 'apiKey', '*.password', '*.token', '*.secret'],
    censor: '[REDACTED]',
  },
});

async function logToDb(level: 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal', message: string, metadata: Record<string, unknown>) {
  // Always log to terminal via Pino immediately
  pinoLogger[level](metadata || {}, message);

  try {
    // Ensure Mongoose is connected before creating a model entry
    await connect();

    await TelemetryModel.create({
      level,
      message,
      trace_id: metadata?.trace_id || metadata?.traceId || null,
      user_id: metadata?.user_id || metadata?.userId || null,
      metadata,
    }).catch(err => {
      pinoLogger.error({ error: err.message }, "MongoDB Telemetry Write Failed");
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown failure";
    pinoLogger.error({ error: reason }, "Telemetry DB connection failed");
  }
}

export const logger = {
  trace: (metadata: Record<string, unknown>, message: string) => logToDb('trace', message, metadata),
  debug: (metadata: Record<string, unknown>, message: string) => logToDb('debug', message, metadata),
  info: (metadata: Record<string, unknown>, message: string) => logToDb('info', message, metadata),
  warn: (metadata: Record<string, unknown>, message: string) => logToDb('warn', message, metadata),
  error: (metadata: Record<string, unknown>, message: string) => logToDb('error', message, metadata),
  fatal: (metadata: Record<string, unknown>, message: string) => logToDb('fatal', message, metadata),
};
