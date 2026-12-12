'use strict';

const express = require('express');
const { getDb } = require('../lib/db');
const { HttpError, todayIST, wrap } = require('../lib/util');
const { buildReport, sendDailyReport } = require('../lib/automation');
const { waLink } = require('../lib/messages');
const whatsapp = require('../lib/whatsapp');
const { REPORT_HOUR } = require('../lib/scheduler');

const router = express.Router();

function reportPayload() {
  const today = todayIST();
  const db = getDb();
  const report = buildReport(db, today);
  const settings = db.settings;
  return {
    report,
    owner_whatsapp: settings.owner_whatsapp || '',
    whatsapp_url: settings.owner_whatsapp ? waLink(settings.owner_whatsapp, report.text) : '',
    channels: {
      whatsapp: Boolean(settings.owner_whatsapp && settings.whatsapp_token && settings.whatsapp_phone_number_id),
      webhook: Boolean(settings.report_webhook_url),
    },
    schedule: {
      report_at: `${REPORT_HOUR} IST`,
      timezone: 'Asia/Kolkata',
      last_run: db.meta.report_last_run || '',
      last_result: db.meta.report_last_result || null,
    },
    gym_name: settings.gym_name || '',
  };
}

router.get(
  '/report',
  wrap(async (req, res) => {
    res.json({ ok: true, today: todayIST(), ...reportPayload() });
  }),
);

router.post(
  '/report/send',
  wrap(async (req, res) => {
    const channel = String((req.body && req.body.channel) || 'auto').toLowerCase();
    if (!['auto', 'whatsapp', 'webhook'].includes(channel)) {
      throw new HttpError(400, 'Channel must be auto, whatsapp or webhook');
    }

    const result = await sendDailyReport({ channel, trigger: 'manual' });
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error, report: result.report });
      return;
    }
    res.json({ ok: true, channel: result.channel, report: result.report, ...reportPayload() });
  }),
);

router.get(
  '/report/channels',
  wrap(async (req, res) => {
    const db = getDb();
    res.json({
      ok: true,
      whatsapp_cloud: whatsapp.isConfigured(db.settings),
      report_webhook: Boolean(db.settings.report_webhook_url),
      owner_whatsapp: db.settings.owner_whatsapp,
    });
  }),
);

module.exports = { router };
