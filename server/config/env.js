const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const parseCsv = (value, fallback = []) => {
  if (!value) return fallback;
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const normalizeOrigin = (value) => value.trim().replace(/\/+$/, '');

const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173').trim();
const clientOrigins = parseCsv(clientUrl, ['http://localhost:5173'])
  .map(normalizeOrigin)
  .filter(Boolean);

const env = {
  PORT: parseInt(process.env.PORT || '5000', 10),
  NODE_ENV: process.env.NODE_ENV || 'development',
  MONGODB_URI: process.env.MONGODB_URI || '',
  JWT_SECRET:
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === 'test' ? 'test-jwt-secret-key-for-opspilot-32chars' : ''),
  JWT_EXPIRES_IN: (process.env.JWT_EXPIRES_IN || '').trim(),
  CLIENT_URL: clientUrl,
  CLIENT_ORIGINS: clientOrigins,
  MONITOR_INTERVAL: parseInt(process.env.MONITOR_INTERVAL || '60', 10),
  ESCALATION_INTERVAL: parseInt(process.env.ESCALATION_INTERVAL || '60', 10),
  ESCALATION_TIMEOUT_MINUTES: parseInt(process.env.ESCALATION_TIMEOUT_MINUTES || '15', 10),
  ALERT_GROUP_WINDOW_MINUTES: parseInt(process.env.ALERT_GROUP_WINDOW_MINUTES || '30', 10),
  HEALTH_CHECK_TIMEOUT_MS: parseInt(process.env.HEALTH_CHECK_TIMEOUT_MS || '5000', 10),
  ALLOW_DEMO_ENDPOINTS:
    process.env.ALLOW_DEMO_ENDPOINTS !== undefined
      ? process.env.ALLOW_DEMO_ENDPOINTS === 'true'
      : process.env.NODE_ENV !== 'production',
  ALLOWED_DEMO_ORIGINS: parseCsv(
    process.env.ALLOWED_DEMO_ORIGINS,
    ['http://localhost:5000', 'http://127.0.0.1:5000']
  ),
  DEMO_SLOW_DELAY_MS: parseInt(process.env.DEMO_SLOW_DELAY_MS || '1800', 10),
  ALLOW_PUBLIC_REGISTRATION: process.env.ALLOW_PUBLIC_REGISTRATION === 'true',
};

module.exports = env;
