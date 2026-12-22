const mongoose = require('mongoose');
const logger = require('../utils/logger');

const connectDB = async (uri) => {
  if (!uri) {
    throw new Error(
      'MONGODB_URI is not configured. Copy server/.env.example to server/.env and set your MongoDB Atlas connection string.'
    );
  }

  mongoose.set('strictQuery', true);

  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB connection error', { message: err.message });
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });

  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  logger.info(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
};

const disconnectDB = async () => {
  await mongoose.connection.close();
};

module.exports = { connectDB, disconnectDB };
