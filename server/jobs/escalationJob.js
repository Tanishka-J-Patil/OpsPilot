const cron = require('node-cron');
const env = require('../config/env');
const { runEscalationCheck } = require('../services/escalationService');
const logger = require('../utils/logger');

let task = null;

const startEscalationJob = () => {
  if (task) return task;
  const minutes = Math.max(1, Math.round((Number(env.ESCALATION_INTERVAL) || 60) / 60));
  const expression = `*/${minutes} * * * *`;
  task = cron.schedule(expression, async () => {
    await runEscalationCheck();
  });
  logger.info(`Escalation cron job scheduled (${expression})`);
  return task;
};

const stopEscalationJob = () => {
  if (task) {
    task.stop();
    task = null;
  }
};

module.exports = { startEscalationJob, stopEscalationJob };
