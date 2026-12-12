'use strict';

const express = require('express');
const QRCode = require('qrcode');
const { getDb, mutate, addLog } = require('../lib/db');
const {
  HttpError,
  addDays,
  daysBetween,
  formatHumanDate,
  memberView,
  nowISTTime,
  parseCsv,
  toCsv,
  todayIST,
  wrap,
} = require('../lib/util');
const {
  buildMemberFields,
  checkinMember,
  findMember,
  freezeMember,
  unfreezeMember,
  upsertMember,
} = require('../lib/members');
const {
  reminderMessage,
  welcomeMessage,
  checkinNudge,
  passMessage,
  waLink,
} = require('../lib/messages');

const router = express.Router();

const HEADER_ALIASES = {
  name: ['name', 'fullname', 'membername', 'member', 'customername'],
  phone: ['phone', 'mobile', 'whatsapp', 'whatsappnumber', 'number', 'contact', 'phoneno', 'mobileno', 'contactno'],
  goal: ['goal', 'fitnessgoal', 'target', 'objective'],
  plan: ['plan', 'membership', 'plantype', 'membershipplan', 'duration', 'pack'],
  fee: ['fee', 'amount', 'fees', 'price', 'charges', 'paymentamount'],
  start_date: ['startdate', 'start', 'joiningdate', 'joindate', 'date', 'startdt', 'from'],
  payment_status: ['paymentstatus', 'status', 'payment', 'paidstatus'],
};
const ALIAS_LOOKUP = new Map();
for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
  for (const alias of aliases) ALIAS_LOOKUP.set(alias.replace(/[^a-z0-9]/g, ''), field);
}

function normalizeKey(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function publicOrigin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`;
}

function withMessages(member, today, settings, origin) {
  const reminderText = reminderMessage(member);
  const welcomeText = welcomeMessage(member, settings.gym_name);
  const nudgeText = checkinNudge(member);
  const checkinUrl = origin ? `${origin}/checkin` : '';
  const passText = passMessage(member, settings.gym_name, checkinUrl);
  return {
    ...memberView(member, today),
    reminder_text: reminderText,
    welcome_text: welcomeText,
    nudge_text: nudgeText,
    pass_text: passText,
    reminder_url: waLink(member.phone, reminderText),
    welcome_url: waLink(member.phone, welcomeText),
    nudge_url: waLink(member.phone, nudgeText),
    pass_whatsapp_url: waLink(member.phone, passText),
  };
}

function sortForDashboard(a, b) {
  return a.days_left - b.days_left || a.name.localeCompare(b.name);
}

router.get(
  '/dashboard',
  wrap(async (req, res) => {
    const today = todayIST();
    const db = getDb();
    const settings = db.settings;
    const members = db.members.map((member) => withMessages(member, today, settings)).sort(sortForDashboard);
    const live = members.filter((member) => !member.frozen);
    const active = live.filter((member) => member.days_left >= 0);
    const expiring = active.filter((member) => member.days_left <= 3);
    const expired = live.filter((member) => member.days_left < 0);
    const pending = members.filter((member) => member.payment_status === 'Pending');

    const monthKey = today.slice(0, 7);
    const monthPayments = db.payments.filter((payment) => String(payment.date || '').slice(0, 7) === monthKey);
    const monthRevenue = monthPayments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);

    const sevenDaysEnd = addDays(today, 6);
    const renewalWindow = members.filter(
      (member) => !member.frozen && member.expiry_date >= today && member.expiry_date <= sevenDaysEnd,
    );
    const expectedRenewal = renewalWindow.reduce((sum, member) => sum + (Number(member.fee) || 0), 0);

    const churn = active
      .filter((member) => {
        const since = member.last_checkin_date ? daysBetween(member.last_checkin_date, today) : daysBetween(member.start_date, today);
        return since >= 10;
      })
      .map((member) => ({
        ...member,
        days_since_checkin: member.last_checkin_date
          ? daysBetween(member.last_checkin_date, today)
          : daysBetween(member.start_date, today),
        never_checked_in: !member.last_checkin_date,
      }))
      .sort((a, b) => b.days_since_checkin - a.days_since_checkin);

    const todayPayments = db.payments.filter((payment) => payment.date === today);
    const todayCheckins = db.checkins.filter((entry) => entry.date === today);

    res.json({
      ok: true,
      today,
      gym_name: settings.gym_name,
      gym_address: settings.gym_address || '',
      kpis: {
        total: members.length,
        active: active.length,
        expiring_soon: expiring.length,
        expired: expired.length,
        pending: pending.length,
        month_revenue: monthRevenue,
        month_payments: monthPayments.length,
        expected_renewal: expectedRenewal,
        renewal_window: renewalWindow.length,
        churn: churn.length,
        frozen: members.filter((member) => member.frozen).length,
        pt_active: members.filter((member) => member.pt_enabled && Number(member.pt_sessions_left) > 0).length,
        checkins_today: todayCheckins.length,
        collected_today: todayPayments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0),
        enquiries_open: db.enquiries.filter((enquiry) => !['Converted', 'Lost'].includes(enquiry.status)).length,
      },
      churn,
      members,
    });
  }),
);

router.get(
  '/members/export.csv',
  wrap(async (req, res) => {
    const today = todayIST();
    const db = getDb();
    const headers = [
      'Member ID',
      'Name',
      'WhatsApp',
      'Goal',
      'Plan',
      'Plan Months',
      'Fee (INR)',
      'PT Enabled',
      'PT Trainer',
      'PT Sessions Left',
      'Start Date',
      'Expiry Date',
      'Frozen',
      'Freeze Start',
      'Total Frozen Days',
      'Payment Status',
      'Last Payment Date',
      'Last Reminder Date',
      'Last Check-in',
      'Check-in Count',
      'WhatsApp Opt-in',
      'Created At',
    ];
    const rows = db.members.map((member) => [
      member.member_id,
      member.name,
      member.phone,
      member.goal || '',
      member.plan,
      member.plan_months,
      member.fee,
      member.pt_enabled ? 'Yes' : 'No',
      member.pt_trainer || '',
      Number(member.pt_sessions_left) || 0,
      member.start_date,
      member.expiry_date,
      member.frozen ? 'Yes' : 'No',
      member.freeze_start || '',
      Number(member.total_frozen_days) || 0,
      member.payment_status,
      member.last_payment_date || '',
      member.last_reminder_date || '',
      member.last_checkin_date || '',
      Number(member.checkin_count) || 0,
      member.whatsapp_opt_in ? 'Yes' : 'No',
      member.created_at,
    ]);
    const csv = `\uFEFF${toCsv(headers, rows)}`;

    await mutate((draft) => addLog(draft, 'info', `Member sheet exported (${rows.length} rows).`));

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="gym-members-${today}.csv"`);
    res.status(200).send(csv);
  }),
);

router.post(
  '/members/import',
  wrap(async (req, res) => {
    const body = req.body || {};
    const csvText = typeof body === 'string' ? body : body.csv;
    if (!csvText || !String(csvText).trim()) {
      throw new HttpError(400, 'Paste CSV rows or upload a .csv file first');
    }
    if (String(csvText).length > 1000000) {
      throw new HttpError(400, 'CSV file is too large (max 1 MB)');
    }

    const today = todayIST();
    const rows = parseCsv(csvText);
    if (!rows.length) throw new HttpError(400, 'No CSV rows found');
    if (rows.length > 2001) throw new HttpError(400, 'Import is limited to 2000 members per file');

    const firstRow = rows[0];
    const recognized = firstRow.filter((cell) => ALIAS_LOOKUP.has(normalizeKey(cell))).length;
    const hasHeader = recognized >= 2;

    const headerMap = hasHeader ? firstRow.map((cell) => ALIAS_LOOKUP.get(normalizeKey(cell)) || '') : [];
    const entries = [];
    const errors = [];

    for (let index = hasHeader ? 1 : 0; index < rows.length; index += 1) {
      const cells = rows[index];
      const row = {};

      if (hasHeader) {
        headerMap.forEach((field, cellIndex) => {
          if (field) row[field] = cells[cellIndex] !== undefined ? String(cells[cellIndex]).trim() : '';
        });
      } else {
        row.name = cells[0];
        row.phone = cells[1];
        row.goal = cells[2];
        row.plan = cells[3];
        row.fee = cells[4];
        row.start_date = cells[5];
        row.payment_status = cells[6];
      }

      try {
        if (!String(row.name || '').trim()) throw new HttpError(400, 'Full name is missing');
        if (!String(row.phone || '').trim()) throw new HttpError(400, 'Phone is missing');
        if (String(row.fee || '').trim() === '') row.fee = '0';
        entries.push(buildMemberFields(row, null, today));
      } catch (error) {
        errors.push({
          line: index + 1,
          error: error.message,
          row: cells.map((cell) => String(cell)).join(', ').slice(0, 160),
        });
      }
    }

    let created = 0;
    let updated = 0;

    if (entries.length) {
      const counts = await mutate((draft) => {
        let createdCount = 0;
        let updatedCount = 0;
        for (const fields of entries) {
          const outcome = upsertMember(draft, fields, today);
          if (outcome.updated) updatedCount += 1;
          else createdCount += 1;
        }
        addLog(
          draft,
          'info',
          `Bulk import finished: ${createdCount} created, ${updatedCount} updated, ${errors.length} skipped.`,
          { created: createdCount, updated: updatedCount, skipped: errors.length },
        );
        return { createdCount, updatedCount };
      });
      created = counts.createdCount;
      updated = counts.updatedCount;
    }

    res.status(entries.length ? 201 : 200).json({
      ok: true,
      created,
      updated,
      skipped: errors.length,
      total_rows: rows.length - (hasHeader ? 1 : 0),
      errors: errors.slice(0, 50),
      errors_truncated: errors.length > 50,
    });
  }),
);

router.get(
  '/members/:id',
  wrap(async (req, res) => {
    const today = todayIST();
    const db = getDb();
    const member = findMember(db, req.params.id);
    if (!member) throw new HttpError(404, 'Member not found');

    res.json({
      ok: true,
      today,
      member: withMessages(member, today, db.settings, publicOrigin(req)),
      payments: db.payments.filter((payment) => payment.member_id === member.member_id),
      checkins: db.checkins.filter((entry) => entry.member_id === member.member_id).slice(0, 20),
    });
  }),
);

router.get(
  '/members/:id/pass',
  wrap(async (req, res) => {
    const today = todayIST();
    const db = getDb();
    const member = findMember(db, req.params.id);
    if (!member) throw new HttpError(404, 'Member not found');

    const origin = publicOrigin(req);
    const checkinUrl = `${origin}/checkin`;
    const text = passMessage(member, db.settings.gym_name, checkinUrl);
    const qrDataUrl = await QRCode.toDataURL(
      [`${db.settings.gym_name || 'Gym'} · MEMBER PASS`, `ID ${member.member_id}`, `Name ${member.name}`, `Valid ${member.expiry_date}`, checkinUrl].join('\n'),
      { margin: 1, width: 300, color: { dark: '#0b0f0d', light: '#ffffff' } },
    );

    res.json({
      ok: true,
      member: withMessages(member, today, db.settings, origin),
      qr_data_url: qrDataUrl,
      checkin_url: checkinUrl,
      share_text: text,
      share_url: waLink(member.phone, text),
    });
  }),
);

router.get(
  '/members/:id/whatsapp-link',
  wrap(async (req, res) => {
    const kind = String(req.query.kind || 'reminder').toLowerCase();
    if (!['reminder', 'welcome', 'checkin', 'pass'].includes(kind)) {
      throw new HttpError(400, 'WhatsApp message type must be reminder, welcome, checkin or pass');
    }
    const db = getDb();
    const member = findMember(db, req.params.id);
    if (!member) throw new HttpError(404, 'Member not found');

    const origin = publicOrigin(req);
    const text =
      kind === 'welcome'
        ? welcomeMessage(member, db.settings.gym_name)
        : kind === 'checkin'
          ? checkinNudge(member)
          : kind === 'pass'
            ? passMessage(member, db.settings.gym_name, `${origin}/checkin`)
            : reminderMessage(member);
    res.json({ ok: true, kind, phone: member.phone, text, url: waLink(member.phone, text) });
  }),
);

router.post(
  '/members/:id/mark-reminded',
  wrap(async (req, res) => {
    const today = todayIST();
    const outcome = await mutate((db) => {
      const member = findMember(db, req.params.id);
      if (!member) throw new HttpError(404, 'Member not found');
      member.last_reminder_date = today;
      member.updated_at = new Date().toISOString();
      addLog(db, 'info', `WhatsApp reminder opened for ${member.name} (${member.member_id}).`, {
        member_id: member.member_id,
        channel: 'wa.me',
      });
      return member;
    });

    const settings = getDb().settings;
    const view = withMessages(outcome, today, settings, publicOrigin(req));
    res.json({ ok: true, member: view, whatsapp_url: view.reminder_url });
  }),
);

router.post(
  '/members/:id/freeze',
  wrap(async (req, res) => {
    const today = todayIST();
    const member = await mutate((db) => {
      const found = findMember(db, req.params.id);
      if (!found) throw new HttpError(404, 'Member not found');
      freezeMember(db, found, today);
      addLog(db, 'warn', `${found.name} (${found.member_id}) membership frozen from ${today}.`, {
        member_id: found.member_id,
      });
      return found;
    });
    res.json({ ok: true, member: memberView(member, today) });
  }),
);

router.post(
  '/members/:id/unfreeze',
  wrap(async (req, res) => {
    const today = todayIST();
    const outcome = await mutate((db) => {
      const found = findMember(db, req.params.id);
      if (!found) throw new HttpError(404, 'Member not found');
      const result = unfreezeMember(db, found, today);
      addLog(
        db,
        'success',
        `${found.name} (${found.member_id}) unfrozen after ${result.elapsed_days} day(s); expiry now ${found.expiry_date}.`,
        { member_id: found.member_id, elapsed_days: result.elapsed_days },
      );
      return result;
    });
    res.json({
      ok: true,
      elapsed_days: outcome.elapsed_days,
      member: memberView(outcome.member, today),
    });
  }),
);

router.post(
  '/members/:id/pt-session',
  wrap(async (req, res) => {
    const today = todayIST();
    const member = await mutate((db) => {
      const found = findMember(db, req.params.id);
      if (!found) throw new HttpError(404, 'Member not found');
      if (!found.pt_enabled) throw new HttpError(400, 'Personal training is not enabled for this member');
      const left = Number(found.pt_sessions_left) || 0;
      if (left <= 0) throw new HttpError(400, 'No PT sessions left. Add PT sessions in Edit member.');
      found.pt_sessions_left = left - 1;
      found.updated_at = new Date().toISOString();
      addLog(db, 'info', `PT session used by ${found.name} (${found.member_id}); ${found.pt_sessions_left} left.`, {
        member_id: found.member_id,
      });
      return found;
    });
    res.json({ ok: true, member: memberView(member, today) });
  }),
);

router.post(
  '/members/:id/checkin',
  wrap(async (req, res) => {
    const today = todayIST();
    const outcome = await mutate((db) => {
      const found = findMember(db, req.params.id);
      if (!found) throw new HttpError(404, 'Member not found');
      const result = checkinMember(db, found, { today, time: nowISTTime() });
      addLog(
        db,
        result.status === 'Allowed' ? 'success' : 'warn',
        `Check-in ${result.status.toLowerCase()} for ${found.name} (${found.member_id}).`,
        { member_id: found.member_id, status: result.status },
      );
      return { ...result, member: found };
    });
    res.json({
      ok: true,
      status: outcome.status,
      days_left: outcome.days_left,
      entry: outcome.entry,
      member: memberView(outcome.member, today),
    });
  }),
);

router.post(
  '/members',
  wrap(async (req, res) => {
    const today = todayIST();
    const fields = buildMemberFields(req.body || {}, null, today);

    const outcome = await mutate((db) => {
      const result = upsertMember(db, fields, today);
      addLog(
        db,
        result.updated ? 'info' : 'success',
        result.updated
          ? `Member updated from registration form: ${result.member.name} (${result.member.member_id}).`
          : `New member registered: ${result.member.name} (${result.member.member_id}), expiry ${result.member.expiry_date}.`,
        { member_id: result.member.member_id, plan: result.member.plan },
      );
      return result;
    });

    const settings = getDb().settings;
    res.status(outcome.updated ? 200 : 201).json({
      ok: true,
      updated: outcome.updated,
      member: withMessages(outcome.member, today, settings, publicOrigin(req)),
    });
  }),
);

router.put(
  '/members/:id',
  wrap(async (req, res) => {
    const today = todayIST();
    const db = getDb();
    const existing = findMember(db, req.params.id);
    if (!existing) throw new HttpError(404, 'Member not found');

    const fields = buildMemberFields(req.body || {}, existing, today);

    const updated = await mutate((draft) => {
      const member = findMember(draft, existing.member_id);
      if (!member) throw new HttpError(404, 'Member not found');

      const duplicate = draft.members.find(
        (item) => item.phone === fields.phone && item.member_id !== member.member_id,
      );
      if (duplicate) throw new HttpError(409, 'Another member already uses this WhatsApp number');

      member.name = fields.name;
      member.phone = fields.phone;
      member.goal = fields.goal || '';
      member.plan = fields.plan;
      member.plan_months = fields.plan_months;
      member.fee = fields.fee;
      member.start_date = fields.start_date;
      member.expiry_date = fields.expiry_date;
      member.pt_enabled = fields.pt_enabled;
      member.pt_trainer = fields.pt_trainer;
      member.pt_sessions_left = fields.pt_sessions_left;
      member.whatsapp_opt_in = fields.whatsapp_opt_in;
      member.updated_at = new Date().toISOString();

      addLog(draft, 'info', `Member details edited: ${member.name} (${member.member_id}).`, {
        member_id: member.member_id,
      });
      return member;
    });

    res.json({ ok: true, member: withMessages(updated, today, getDb().settings, publicOrigin(req)) });
  }),
);

router.delete(
  '/members/:id',
  wrap(async (req, res) => {
    const removed = await mutate((db) => {
      const index = db.members.findIndex((member) => member.member_id === String(req.params.id).trim());
      if (index === -1) throw new HttpError(404, 'Member not found');
      const [member] = db.members.splice(index, 1);
      addLog(db, 'warn', `Member deleted: ${member.name} (${member.member_id}).`, {
        member_id: member.member_id,
      });
      return member;
    });

    res.json({ ok: true, deleted: removed.member_id });
  }),
);

router.get(
  '/members/:id/payments',
  wrap(async (req, res) => {
    const db = getDb();
    const member = findMember(db, req.params.id);
    if (!member) throw new HttpError(404, 'Member not found');
    res.json({
      ok: true,
      payments: db.payments.filter((payment) => payment.member_id === member.member_id),
    });
  }),
);

module.exports = { router, withMessages, publicOrigin, formatHumanDate };
