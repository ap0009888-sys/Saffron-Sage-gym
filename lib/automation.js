'use strict';

const { getDb, mutate, addLog } = require('./db');
const { daysBetween, formatHumanDate, memberView, todayIST } = require('./util');
const whatsapp = require('./whatsapp');
const { reminderMessage, inr, waLink } = require('./messages');

const REMINDER_WINDOW_DAYS = 3;

/** Members to remind today: opted in, not frozen, expiring in the window, not reminded today. */
function dueMembers(db, today, { grace = false } = {}) {
  const minDays = grace ? -3 : 0;
  return db.members
    .map((member) => memberView(member, today))
    .filter(
      (member) =>
        member.whatsapp_opt_in === true &&
        !member.frozen &&
        member.days_left >= minDays &&
        member.days_left <= REMINDER_WINDOW_DAYS &&
        member.last_reminder_date !== today,
    )
    .sort((a, b) => a.days_left - b.days_left || a.name.localeCompare(b.name));
}

function nameList(members, limit = 15) {
  const names = members.map((member) => member.name);
  if (names.length <= limit) return names.join(', ');
  return `${names.slice(0, limit).join(', ')} +${names.length - limit} more`;
}

function buildReport(db, today = todayIST()) {
  const members = db.members.map((member) => memberView(member, today));
  const active = members.filter((member) => member.active);
  const frozen = members.filter((member) => member.frozen);
  const expired = members
    .filter((member) => !member.frozen && member.days_left < 0)
    .sort((a, b) => a.days_left - b.days_left || a.name.localeCompare(b.name));
  const expiring = members
    .filter((member) => member.active && member.days_left <= 3)
    .sort((a, b) => a.days_left - b.days_left || a.name.localeCompare(b.name));
  const pending = members
    .filter((member) => member.payment_status === 'Pending')
    .sort((a, b) => a.name.localeCompare(b.name));
  const todayPayments = db.payments.filter((payment) => payment.date === today);
  const collectedToday = todayPayments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
  const addedToday = members.filter((member) => String(member.created_at || '').slice(0, 10) === today).length;
  const checkinsToday = db.checkins.filter((entry) => entry.date === today && entry.status !== 'Expired').length;

  const lines = [
    `📊 ${db.settings.gym_name || 'Gym'} — Daily Report`,
    `${formatHumanDate(today)} (IST)`,
    '',
    `👥 Total members: ${members.length}`,
    `✅ Active members: ${active.length}`,
    `⏳ Expiring in 3 days: ${expiring.length}${expiring.length ? ` — ${nameList(expiring)}` : ''}`,
    `⚠️ Expired members: ${expired.length}${expired.length ? ` — ${nameList(expired)}` : ''}`,
    `💸 Pending payments: ${pending.length}${pending.length ? ` — ${nameList(pending)}` : ''}`,
    `🏋️ Check-ins today: ${checkinsToday}`,
    `💰 Collected today: ${inr(collectedToday)} (${todayPayments.length} payment${todayPayments.length === 1 ? '' : 's'})`,
    `🆕 Joined today: ${addedToday}`,
    frozen.length ? `❄️ Frozen memberships: ${frozen.length}` : '',
  ].filter(Boolean);

  return {
    date: today,
    generated_at: new Date().toISOString(),
    total_members: members.length,
    active_count: active.length,
    expiring_count: expiring.length,
    expiring_names: expiring.map((member) => member.name),
    expired_count: expired.length,
    expired_names: expired.map((member) => member.name),
    pending_count: pending.length,
    pending_names: pending.map((member) => member.name),
    frozen_count: frozen.length,
    checkins_today: checkinsToday,
    collected_today: collectedToday,
    payments_today: todayPayments.length,
    members_added_today: addedToday,
    text: lines.join('\n'),
  };
}

function buildReminderQueue(db, today = todayIST(), settings = db.settings, options = {}) {
  return dueMembers(db, today, options).map((member) => {
    const message = reminderMessage(member);
    return {
      ...member,
      reminder_text: message,
      whatsapp_url: waLink(member.phone, message),
      gym_name: settings.gym_name || '',
    };
  });
}

/**
 * Send reminders through the WhatsApp Cloud API. Manual runs and the 09:00 IST
 * scheduler share this path; per-member last_reminder_date prevents duplicates.
 */
async function runReminders({ trigger = 'manual' } = {}) {
  const today = todayIST();
  const db = getDb();
  const settings = db.settings;

  if (!whatsapp.isConfigured(settings)) {
    return {
      ok: false,
      configured: false,
      error:
        'WhatsApp Cloud API is not configured. Add the token, phone number ID and template name in Settings, or use the 1-click WhatsApp queue.',
      sent: 0,
      failed: 0,
      due_count: dueMembers(db, today).length,
      results: [],
    };
  }

  const due = dueMembers(db, today);
  const results = [];

  for (const member of due) {
    try {
      const response = await whatsapp.sendTemplate(settings, {
        to: member.phone,
        params: [member.name, formatHumanDate(member.expiry_date), settings.gym_name || 'Gym'],
      });
      results.push({
        member_id: member.member_id,
        name: member.name,
        phone: member.phone,
        ok: true,
        message_id: response && response.messages && response.messages[0] ? response.messages[0].id : '',
      });
    } catch (error) {
      results.push({
        member_id: member.member_id,
        name: member.name,
        phone: member.phone,
        ok: false,
        error: error.message,
      });
    }
  }

  const sent = results.filter((result) => result.ok).length;
  const failed = results.length - sent;

  await mutate((draft) => {
    for (const result of results) {
      if (!result.ok) continue;
      const member = draft.members.find((item) => item.member_id === result.member_id);
      if (member) member.last_reminder_date = today;
    }
    for (const result of results) {
      addLog(
        draft,
        result.ok ? 'success' : 'error',
        result.ok
          ? `WhatsApp reminder sent to ${result.name} (${result.phone}).`
          : `WhatsApp reminder failed for ${result.name} (${result.phone}): ${result.error}`,
        { channel: 'whatsapp_cloud', trigger, member_id: result.member_id },
      );
    }
    addLog(
      draft,
      failed > 0 ? 'warn' : 'info',
      `Reminder automation (${trigger}): ${due.length} due, ${sent} sent, ${failed} failed.`,
      { trigger, due: due.length, sent, failed },
    );
    draft.meta.reminders_last_run = today;
    draft.meta.reminders_last_result = {
      at: new Date().toISOString(),
      trigger,
      sent,
      failed,
      due: due.length,
    };
  });

  return { ok: true, configured: true, sent, failed, due_count: due.length, results };
}

/**
 * Deliver the daily owner report through a webhook or the WhatsApp Cloud API.
 */
async function sendDailyReport({ channel = 'auto', trigger = 'manual' } = {}) {
  const today = todayIST();
  const db = getDb();
  const settings = db.settings;
  const report = buildReport(db, today);

  let delivery = channel;
  if (delivery === 'auto') {
    if (settings.report_webhook_url) delivery = 'webhook';
    else if (settings.whatsapp_token && settings.whatsapp_phone_number_id && settings.owner_whatsapp) delivery = 'whatsapp';
    else delivery = '';
  }

  if (!delivery) {
    return {
      ok: false,
      error:
        'No report delivery channel is configured. Add a Report Webhook URL or WhatsApp Cloud API details and the owner number in Settings.',
      report,
    };
  }

  let delivered = false;
  let errorText = '';

  try {
    if (delivery === 'webhook') {
      if (!settings.report_webhook_url) throw new Error('Report webhook URL is not set');
      const response = await fetch(settings.report_webhook_url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'gym_daily_report', text: report.text, report }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error(`Report webhook responded ${response.status}`);
      delivered = true;
    } else if (delivery === 'whatsapp') {
      if (!settings.owner_whatsapp) throw new Error('Owner WhatsApp number is not set');
      await whatsapp.sendText(settings, { to: settings.owner_whatsapp, body: report.text });
      delivered = true;
    } else {
      throw new Error(`Unknown delivery channel "${delivery}"`);
    }
  } catch (error) {
    errorText = error.message;
  }

  await mutate((draft) => {
    if (delivered) {
      addLog(draft, 'success', `Daily owner report sent via ${delivery} (${trigger}).`, { channel: delivery, trigger });
      draft.meta.report_last_run = today;
      draft.meta.report_last_result = {
        at: new Date().toISOString(),
        channel: delivery,
        ok: true,
        trigger,
      };
    } else {
      addLog(draft, 'error', `Daily owner report failed via ${delivery} (${trigger}): ${errorText}`, {
        channel: delivery,
        trigger,
      });
    }
  });

  if (!delivered) return { ok: false, error: errorText, channel: delivery, report };
  return { ok: true, channel: delivery, report };
}

module.exports = {
  REMINDER_WINDOW_DAYS,
  dueMembers,
  buildReport,
  buildReminderQueue,
  runReminders,
  sendDailyReport,
};
