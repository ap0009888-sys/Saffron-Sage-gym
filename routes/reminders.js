'use strict';

const express = require('express');
const { getDb } = require('../lib/db');
const { todayIST, wrap } = require('../lib/util');
const { buildReminderQueue, runReminders } = require('../lib/automation');
const whatsapp = require('../lib/whatsapp');
const { REPORT_HOUR, REMINDER_HOUR } = require('../lib/scheduler');

const router = express.Router();

router.get(
  '/reminders',
  wrap(async (req, res) => {
    const today = todayIST();
    const db = getDb();
    const grace = String(req.query.grace || '') === '1';
    const queue = buildReminderQueue(db, today, db.settings, { grace });
    const remindedToday = db.members.filter(
      (member) => member.whatsapp_opt_in && member.last_reminder_date === today,
    ).length;

    res.json({
      ok: true,
      today,
      due_count: queue.length,
      grace,
      due: queue,
      reminded_today: remindedToday,
      opted_in_count: db.members.filter((member) => member.whatsapp_opt_in).length,
      automation: {
        configured: whatsapp.isConfigured(db.settings),
        template_name: db.settings.whatsapp_template_name || '',
        run_at: `${REMINDER_HOUR} IST`,
        report_at: `${REPORT_HOUR} IST`,
        timezone: 'Asia/Kolkata',
        last_run: db.meta.reminders_last_run || '',
        last_result: db.meta.reminders_last_result || null,
      },
      gym_name: db.settings.gym_name,
    });
  }),
);

router.post(
  '/reminders/run',
  wrap(async (req, res) => {
    const result = await runReminders({ trigger: 'manual' });
    if (!result.ok) {
      res.status(result.configured === false ? 400 : 500).json({ ok: false, error: result.error, ...result });
      return;
    }
    res.json({ ok: true, ...result });
  }),
);

module.exports = { router };
