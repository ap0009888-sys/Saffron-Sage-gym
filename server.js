'use strict';

const path = require('node:path');
const express = require('express');
const { initDb, getDb, safeLog, DB_FILE } = require('./lib/db');
const { HttpError, todayIST } = require('./lib/util');
const { startScheduler, stopScheduler } = require('./lib/scheduler');
const { router: membersRouter } = require('./routes/members');
const { router: paymentsRouter, razorpayWebhook } = require('./routes/payments');
const { router: remindersRouter } = require('./routes/reminders');
const { router: reportRouter } = require('./routes/report');
const { router: settingsRouter } = require('./routes/settings');
const { router: checkinsRouter } = require('./routes/checkins');
const { router: enquiriesRouter } = require('./routes/enquiries');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const APP_HTML = path.join(PUBLIC_DIR, 'index.html');

const app = express();
app.disable('x-powered-by');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  );
  next();
});

// Razorpay signs the exact raw bytes, so this route must be registered before
// the JSON body parser.
app.post('/api/webhooks/razorpay', express.raw({ type: () => true, limit: '1mb' }), razorpayWebhook);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

const api = express.Router();

api.get('/health', (req, res) => {
  res.json({
    ok: true,
    status: 'ok',
    today: todayIST(),
    timezone: 'Asia/Kolkata',
    uptime_seconds: Math.round(process.uptime()),
  });
});

api.use(membersRouter);
api.use(paymentsRouter);
api.use(remindersRouter);
api.use(reportRouter);
api.use(settingsRouter);
api.use(checkinsRouter);
api.use(enquiriesRouter);

api.use((req, res) => {
  res.status(404).json({ ok: false, error: 'API route not found' });
});

app.use('/api', api);

app.use(express.static(PUBLIC_DIR, { index: false, etag: true, maxAge: 0 }));

app.get('*', (req, res, next) => {
  res.sendFile(APP_HTML, (error) => {
    if (error) next(error);
  });
});

app.all('*', (req, res) => {
  res.status(404).json({ ok: false, error: 'Not found' });
});

// Final JSON error boundary: no request is allowed to crash the process.
app.use((error, req, res, next) => {
  const status =
    error instanceof HttpError
      ? error.status
      : error && error.type === 'entity.parse.failed'
        ? 400
        : error && error.type === 'entity.too.large'
          ? 413
          : Number(error && (error.status || error.statusCode)) || 500;
  const message =
    error && error.type === 'entity.parse.failed'
      ? 'Invalid JSON body'
      : error && error.type === 'entity.too.large'
        ? 'Request body is too large'
        : status >= 500
          ? 'Unexpected server error. Please try again.'
          : (error && error.message) || 'Request failed';

  if (status >= 500) {
    console.error(`[api] ${req.method} ${req.originalUrl}:`, error);
    safeLog('error', `API error on ${req.method} ${req.originalUrl}: ${error && error.message ? error.message : 'unknown'}`);
  }

  if (res.headersSent) return;
  res.status(status).json({
    ok: false,
    error: message,
    ...(error && error.details ? { details: error.details } : {}),
  });
});

async function start() {
  await initDb();
  const db = getDb();
  console.log(`[db] ready: ${DB_FILE} (${db.members.length} members, ${db.payments.length} payments)`);

  startScheduler();

  const server = app.listen(PORT, HOST, () => {
    console.log(`Gym Manager listening on http://${HOST}:${PORT} (Asia/Kolkata)`);
  });

  server.on('error', (error) => {
    console.error('[server] failed to listen:', error.message);
    process.exitCode = 1;
  });

  const shutdown = (signal) => {
    console.log(`[server] ${signal} received, shutting down`);
    stopScheduler();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

process.on('unhandledRejection', (reason) => {
  console.error('[server] unhandled rejection:', reason);
  safeLog('error', `Unhandled rejection: ${reason && reason.message ? reason.message : String(reason)}`);
});

process.on('uncaughtException', (error) => {
  console.error('[server] uncaught exception:', error);
  safeLog('error', `Uncaught exception: ${error && error.message ? error.message : String(error)}`);
});

start().catch((error) => {
  console.error('[server] startup failed:', error);
  process.exit(1);
});

module.exports = app;
