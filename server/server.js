const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const app = require('./app');
const { startMonitorJob, stopMonitorJob } = require('./jobs/monitorJob');
const { startEscalationJob, stopEscalationJob } = require('./jobs/escalationJob');
const logger = require('./utils/logger');

let server;

const startServer = async () => {
  if (!env.JWT_SECRET) {
    logger.error('JWT_SECRET is missing. Copy server/.env.example to server/.env and configure JWT_SECRET.');
    process.exit(1);
  }

  try {
    await connectDB(env.MONGODB_URI);

    server = app.listen(env.PORT, () => {
      logger.info(`OpsPilot server listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
      if (env.ALLOW_DEMO_ENDPOINTS) {
        logger.info(`Demo monitoring endpoints enabled at http://localhost:${env.PORT}/api/demo/*`);
      }
      startMonitorJob();
      startEscalationJob();
    });
  } catch (err) {
    logger.error('Failed to start OpsPilot server', { message: err.message });
    process.exit(1);
  }
};

const shutdown = async (signal) => {
  logger.info(`Received ${signal}. Shutting down gracefully...`);
  stopMonitorJob();
  stopEscalationJob();
  if (server) {
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  } else {
    await disconnectDB();
    process.exit(0);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
