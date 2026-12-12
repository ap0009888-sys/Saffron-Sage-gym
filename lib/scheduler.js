'use strict';

const { getDb, mutate, addLog } = require('./db');
const { nowISTTime, todayIST } = require('./util');
const { runReminders, sendDailyReport } = require('./automation');

const REPORT_HOUR = '08:00';
const REMINDER_HOUR = '09:00';
const MAX_REPORT_ATTEMPTS = 3;

let timer = null;
let ticking = false;

async function maybeSendReport(today) {
  const db = getDb();
  if (db.meta.report_last_run === today) return;

  const attempts =
    db.meta.report_attempts && db.meta.report_attempts.date === today ? Number(db.meta.report_attempts.count) || 0 : 0;
  if (attempts >= MAX_REPORT_ATTEMPTS) return;

  const result = await sendDailyReport({ channel: 'auto', trigger: 'scheduled' });

  await mutate((draft) => {
    draft.meta.report_attempts = { date: today, count: attempts + 1 };
    if (!result.ok && !result.channel) {
      draft.meta.report_last_run = today;
      addLog(draft, 'warn', `Scheduled owner report skipped: ${result.error}`);
    }
  });
}

async function maybeSendReminders(today) {
  const db = getDb();
  if (db.meta.reminders_last_run === today) return;

  const result = await runReminders({ trigger: 'scheduled' });

  if (!result.ok && !result.configured) {
    await mutate((draft) => {
      if (draft.meta.reminders_last_run === today) return;
      draft.meta.reminders_last_run = today;
      draft.meta.reminders_last_result = {
        at: new Date().toISOString(),
        trigger: 'scheduled',
        skipped: true,
        sent: 0,
        failed: 0,
      };
      addLog(draft, 'warn', `Scheduled reminder check skipped: ${result.error}`);
    });
  }
}

async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const today = todayIST();
    const time = nowISTTime();

    if (time >= REPORT_HOUR) await maybeSendReport(today);
    if (time >= REMINDER_HOUR) await maybeSendReminders(today);
  } catch (error) {
    console.error('[scheduler] tick failed:', error);
    try {
      await mutate((draft) => addLog(draft, 'error', `Scheduler error: ${error.message}`));
    } catch (logError) {
      console.error('[scheduler] could not log error:', logError.message);
    }
  } finally {
    ticking = false;
  }
}

function startScheduler() {
  if (timer) return timer;
  setTimeout(() => {
    tick().catch((error) => console.error('[scheduler] startup tick failed:', error));
  }, 4000).unref?.();

  timer = setInterval(() => {
    tick().catch((error) => console.error('[scheduler] tick failed:', error));
  }, 60000);
  timer.unref?.();

  console.log(`[scheduler] active — reminders at ${REMINDER_HOUR} IST, owner report at ${REPORT_HOUR} IST`);
  return timer;
}

function stopScheduler() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

module.exports = {
  REPORT_HOUR,
  REMINDER_HOUR,
  startScheduler,
  stopScheduler,
  tick,
};
