const levels = { debug: 10, info: 20, warn: 30, error: 40 };
const selectedLevel = levels[process.env.LOG_LEVEL || 'info'] ?? levels.info;

function write(level, message, meta) {
  if (levels[level] < selectedLevel) return;
  const suffix = meta ? ` ${JSON.stringify(meta)}` : '';
  const line = `${new Date().toISOString()} ${level.toUpperCase()} ${message}${suffix}`;
  (level === 'error' ? console.error : console.log)(line);
}

export const logger = Object.freeze({
  debug: (message, meta) => write('debug', message, meta),
  info: (message, meta) => write('info', message, meta),
  warn: (message, meta) => write('warn', message, meta),
  error: (message, meta) => write('error', message, meta),
});
