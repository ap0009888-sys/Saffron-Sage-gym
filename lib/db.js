'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'gym-db.json');
const MAX_LOGS = 800;

const DEFAULT_SETTINGS = {
  gym_name: '',
  gym_address: '',
  owner_whatsapp: '',
  gym_upi_id: '',
  whatsapp_token: '',
  whatsapp_phone_number_id: '',
  whatsapp_template_name: '',
  razorpay_webhook_secret: '',
  report_webhook_url: '',
};

function defaultDb() {
  return {
    version: 2,
    members: [],
    enquiries: [],
    payments: [],
    checkins: [],
    settings: { ...DEFAULT_SETTINGS },
    system_logs: [],
    meta: {
      reminders_last_run: '',
      reminders_last_result: null,
      report_last_run: '',
      report_last_result: null,
    },
  };
}

function objectsOnly(value) {
  return Array.isArray(value) ? value.filter((item) => item && typeof item === 'object' && !Array.isArray(item)) : [];
}

function normalizeDb(raw) {
  const base = defaultDb();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  return {
    version: 2,
    members: objectsOnly(raw.members),
    enquiries: objectsOnly(raw.enquiries || raw.leads),
    payments: objectsOnly(raw.payments),
    checkins: objectsOnly(raw.checkins || raw.attendance),
    // `logs` is the pre-1.0 key; migrate it on load.
    system_logs: objectsOnly(raw.system_logs || raw.logs).slice(0, MAX_LOGS),
    settings: { ...base.settings, ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) },
    meta: { ...base.meta, ...(raw.meta && typeof raw.meta === 'object' ? raw.meta : {}) },
  };
}

let cache = null;
let tail = Promise.resolve();

async function persist(db) {
  const tempFile = path.join(DATA_DIR, `.gym-db.tmp-${process.pid}-${Date.now()}.json`);
  const json = JSON.stringify(db, null, 2);
  let handle;
  try {
    handle = await fs.open(tempFile, 'w');
    await handle.writeFile(json, 'utf8');
    await handle.sync();
  } finally {
    if (handle) await handle.close().catch(() => {});
  }
  await fs.rename(tempFile, DB_FILE);
}

async function initDb() {
  await fs.mkdir(DATA_DIR, { recursive: true });

  let parsed = null;
  try {
    const text = await fs.readFile(DB_FILE, 'utf8');
    parsed = JSON.parse(text);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      // Keep a copy of unreadable data instead of losing it, then start clean.
      const backup = path.join(DATA_DIR, `gym-db.corrupt-${Date.now()}.json`);
      await fs.rename(DB_FILE, backup).catch(async () => {
        await fs.copyFile(DB_FILE, backup).catch(() => {});
      });
      console.error(`[db] Could not read ${DB_FILE}. Backup saved to ${backup}.`, error.message);
    }
    parsed = null;
  }

  cache = normalizeDb(parsed);
  if (!parsed) await persist(cache);
  return cache;
}

function getDb() {
  if (!cache) throw new Error('Database not initialized');
  return cache;
}

/**
 * Serialized read-modify-write. The callback receives a private draft, so a
 * validation error can never leave the in-memory database half-updated.
 */
function mutate(handler) {
  const run = tail.then(async () => {
    if (!cache) await initDb();
    const draft = JSON.parse(JSON.stringify(cache));
    const result = await handler(draft);
    await persist(draft);
    cache = draft;
    return result;
  });
  tail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function addLog(db, level, message, meta) {
  const entry = {
    id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    level: ['info', 'success', 'warn', 'error'].includes(level) ? level : 'info',
    message: String(message || '').slice(0, 1000),
    meta: meta && typeof meta === 'object' ? meta : {},
    created_at: new Date().toISOString(),
  };
  db.system_logs.unshift(entry);
  if (db.system_logs.length > MAX_LOGS) db.system_logs.length = MAX_LOGS;
  return entry;
}

/** Convenience for routes: append a log entry and persist. */
function log(level, message, meta) {
  return mutate((db) => addLog(db, level, message, meta));
}

async function safeLog(level, message, meta) {
  try {
    await log(level, message, meta);
  } catch (error) {
    console.error('[db] Failed to write log entry:', error.message, message);
  }
}

module.exports = {
  DB_FILE,
  DATA_DIR,
  DEFAULT_SETTINGS,
  defaultDb,
  normalizeDb,
  initDb,
  getDb,
  mutate,
  addLog,
  log,
  safeLog,
  MAX_LOGS,
};
