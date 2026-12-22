const cron = require('node-cron');
const env = require('../config/env');
const { runMonitoringSweep } = require('../services/monitorService');
const logger = require('../utils/logger');

let task = null;

const secondsToCronExpression = (seconds) => {
  const safe = Math.max(15, Number(seconds) || 60);
  if (safe < 60) {
    return `*/${safe} * * * * *`;
  }
  const minutes = Math.max(1, Math.round(safe / 60));
  return `*/${minutes} * * * *`;
};

const startMonitorJob = () => {
  if (task) return task;
  const expression = secondsToCronExpression(env.MONITOR_INTERVAL);
  task = cron.schedule(expression, async () => {
    await runMonitoringSweep();
  });
  logger.info(`Monitoring cron job scheduled (${expression})`);
  return task;
};

const stopMonitorJob = () => {
  if (task) {
    task.stop();
    task = null;
  }
};

module.exports = { startMonitorJob, stopMonitorJob };
