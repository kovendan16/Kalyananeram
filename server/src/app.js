const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const env = require('./config/env');
const routes = require('./routes');
const { limits, notFound, errorHandler } = require('./middleware');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.trustProxy);

  app.use(helmet());
  app.use(cors({ origin: env.clientOrigins, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  if (!env.isTest) {
    // Log path only (no query strings: they can carry signed media tokens).
    morgan.token('pathonly', (req) => req.originalUrl.split('?')[0]);
    app.use(morgan(':method :pathonly :status :response-time ms', { skip: (req) => req.path.startsWith('/api/media') }));
  }

  app.use('/api', limits.api, routes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
