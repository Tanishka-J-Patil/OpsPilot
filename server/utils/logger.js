const formatTimestamp = () => new Date().toISOString();

const write = (level, message, meta) => {
  if (process.env.NODE_ENV === 'test' && level !== 'ERROR') return;
  const suffix = meta ? ` ${JSON.stringify(meta)}` : '';
  const line = `[${formatTimestamp()}] [${level}] ${message}${suffix}`;
  if (level === 'ERROR') {
    console.error(line);
  } else if (level === 'WARN') {
    console.warn(line);
  } else {
    console.log(line);
  }
};

const logger = {
  info: (msg, meta) => write('INFO', msg, meta),
  warn: (msg, meta) => write('WARN', msg, meta),
  error: (msg, meta) => write('ERROR', msg, meta),
};

module.exports = logger;
