'use strict';

const express = require('express');
const { getDb, mutate, addLog, defaultDb, normalizeDb } = require('../lib/db');
const { HttpError, cleanText, maskSecret, normalizePhone, todayIST, wrap } = require('../lib/util');
const whatsapp = require('../lib/whatsapp');
const { REPORT_HOUR, REMINDER_HOUR } = require('../lib/scheduler');

const router = express.Router();

const UPI_RE = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z][a-zA-Z0-9.-]{1,}$/;

function maskSettings(settings) {
  return {
    gym_name: settings.gym_name || '',
    gym_address: settings.gym_address || '',
    owner_whatsapp: settings.owner_whatsapp || '',
    gym_upi_id: settings.gym_upi_id || '',
    report_webhook_url: settings.report_webhook_url || '',
    whatsapp_phone_number_id: settings.whatsapp_phone_number_id || '',
    whatsapp_template_name: settings.whatsapp_template_name || '',
    has_whatsapp_token: Boolean(settings.whatsapp_token),
    whatsapp_token_preview: maskSecret(settings.whatsapp_token),
    has_razorpay_webhook_secret: Boolean(settings.razorpay_webhook_secret),
    razorpay_webhook_secret_preview: maskSecret(settings.razorpay_webhook_secret),
    configured: {
      whatsapp_cloud: whatsapp.isConfigured(settings),
      razorpay_webhook: Boolean(settings.razorpay_webhook_secret),
      upi_qr: Boolean(settings.gym_upi_id),
      report_webhook: Boolean(settings.report_webhook_url),
      owner_whatsapp: Boolean(settings.owner_whatsapp),
    },
  };
}

function validateHttpUrl(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new HttpError(400, 'Webhook URL must be a valid http(s) URL');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new HttpError(400, 'Webhook URL must start with http:// or https://');
  }
  return parsed.toString();
}

router.get(
  '/settings',
  wrap(async (req, res) => {
    const db = getDb();
    res.json({
      ok: true,
      settings: maskSettings(db.settings),
      today: todayIST(),
      webhook_path: '/api/webhooks/razorpay',
      schedule: {
        timezone: 'Asia/Kolkata',
        reminders_at: `${REMINDER_HOUR} IST`,
        report_at: `${REPORT_HOUR} IST`,
      },
      meta: {
        reminders_last_run: db.meta.reminders_last_run || '',
        report_last_run: db.meta.report_last_run || '',
      },
    });
  }),
);

router.put(
  '/settings',
  wrap(async (req, res) => {
    const body = req.body || {};
    const current = getDb().settings;
    const next = { ...current };
    const changed = [];

    if ('gym_name' in body) {
      next.gym_name = cleanText(body.gym_name, 80);
      changed.push('gym_name');
    }

    if ('gym_address' in body) {
      next.gym_address = cleanText(body.gym_address, 200);
      changed.push('gym_address');
    }

    if ('owner_whatsapp' in body) {
      const raw = String(body.owner_whatsapp == null ? '' : body.owner_whatsapp).trim();
      next.owner_whatsapp = raw ? normalizePhone(raw) : '';
      changed.push('owner_whatsapp');
    }

    if ('gym_upi_id' in body) {
      const upi = cleanText(body.gym_upi_id, 100);
      if (upi && !UPI_RE.test(upi)) {
        throw new HttpError(400, 'UPI ID looks invalid. Example: yourgym@okhdfcbank');
      }
      next.gym_upi_id = upi;
      changed.push('gym_upi_id');
    }

    if ('report_webhook_url' in body) {
      const url = String(body.report_webhook_url == null ? '' : body.report_webhook_url).trim();
      next.report_webhook_url = url ? validateHttpUrl(url) : '';
      changed.push('report_webhook_url');
    }

    if ('whatsapp_phone_number_id' in body) {
      const id = cleanText(body.whatsapp_phone_number_id, 40);
      if (id && !/^\d{5,40}$/.test(id)) {
        throw new HttpError(400, 'WhatsApp phone number ID should be the numeric ID from Meta');
      }
      next.whatsapp_phone_number_id = id;
      changed.push('whatsapp_phone_number_id');
    }

    if ('whatsapp_template_name' in body) {
      const name = cleanText(body.whatsapp_template_name, 80);
      if (name && !/^[a-z0-9_]+$/i.test(name)) {
        throw new HttpError(400, 'Template name can only contain letters, numbers and underscores');
      }
      next.whatsapp_template_name = name;
      changed.push('whatsapp_template_name');
    }

    if ('whatsapp_token' in body) {
      const token = String(body.whatsapp_token == null ? '' : body.whatsapp_token).trim();
      if (token) {
        next.whatsapp_token = token;
        changed.push('whatsapp_token');
      }
    }

    if ('razorpay_webhook_secret' in body) {
      const secret = String(body.razorpay_webhook_secret == null ? '' : body.razorpay_webhook_secret).trim();
      if (secret) {
        next.razorpay_webhook_secret = secret;
        changed.push('razorpay_webhook_secret');
      }
    }

    if (body.clear_whatsapp_token === true) {
      next.whatsapp_token = '';
      changed.push('whatsapp_token (cleared)');
    }
    if (body.clear_razorpay_webhook_secret === true) {
      next.razorpay_webhook_secret = '';
      changed.push('razorpay_webhook_secret (cleared)');
    }

    const saved = await mutate((db) => {
      db.settings = next;
      addLog(db, 'info', `Settings saved${changed.length ? `: ${changed.join(', ')}` : ''}.`);
      return db.settings;
    });

    res.json({
      ok: true,
      settings: maskSettings(saved),
      webhook_path: '/api/webhooks/razorpay',
      schedule: {
        timezone: 'Asia/Kolkata',
        reminders_at: `${REMINDER_HOUR} IST`,
        report_at: `${REPORT_HOUR} IST`,
      },
    });
  }),
);

router.get(
  '/logs',
  wrap(async (req, res) => {
    const db = getDb();
    const level = String(req.query.level || 'all').toLowerCase();
    const requested = Number(req.query.limit);
    const limit = Number.isFinite(requested) ? Math.min(Math.max(Math.trunc(requested), 1), 500) : 100;
    const filtered = level === 'all' ? db.system_logs : db.system_logs.filter((entry) => entry.level === level);
    res.json({ ok: true, count: filtered.length, logs: filtered.slice(0, limit) });
  }),
);

router.get(
  '/backup',
  wrap(async (req, res) => {
    const db = getDb();
    const payload = {
      ...db,
      backup_created_at: new Date().toISOString(),
    };
    const stamp = todayIST();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="gym-backup-${stamp}.json"`);
    res.status(200).send(JSON.stringify(payload, null, 2));
  }),
);

router.post(
  '/restore',
  wrap(async (req, res) => {
    const payload = req.body && typeof req.body === 'object' ? req.body : null;
    if (!payload) throw new HttpError(400, 'Upload a JSON backup file first');
    if (!Array.isArray(payload.members) || !Array.isArray(payload.payments)) {
      throw new HttpError(400, 'This file is not a Gym Manager backup (members and payments are required)');
    }

    const normalized = normalizeDb(payload);
    const restored = await mutate((db) => {
      db.members = normalized.members;
      db.enquiries = normalized.enquiries;
      db.payments = normalized.payments;
      db.checkins = normalized.checkins;
      db.settings = normalized.settings;
      db.meta = { ...defaultDb().meta, ...normalized.meta };
      addLog(
        db,
        'warn',
        `Database restored from backup: ${db.members.length} members, ${db.payments.length} payments, ${db.checkins.length} check-ins.`,
      );
      return {
        members: db.members.length,
        payments: db.payments.length,
        enquiries: db.enquiries.length,
        checkins: db.checkins.length,
      };
    });

    res.json({ ok: true, restored });
  }),
);

router.delete(
  '/logs',
  wrap(async (req, res) => {
    const removed = await mutate((db) => {
      const count = db.system_logs.length;
      db.system_logs = [];
      addLog(db, 'info', `Activity log cleared (${count} entries removed).`);
      return count;
    });
    res.json({ ok: true, cleared: removed });
  }),
);

module.exports = { router, maskSettings };
