'use strict';

const {
  PLAN_MONTHS,
  HttpError,
  addDays,
  addMonths,
  assertDateStr,
  cleanText,
  daysBetween,
  normalizeGoal,
  normalizePhone,
  normalizePlan,
  normalizePaymentStatus,
  parseAmount,
  todayIST,
  toBoolean,
} = require('./util');

function nextMemberId(db) {
  const base = Number(String(Date.now()).slice(-6));
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const id = `GYM-${String((base + attempt) % 1000000).padStart(6, '0')}`;
    if (!db.members.some((member) => member.member_id === id)) return id;
  }
  throw new HttpError(500, 'Could not allocate a member ID, please retry');
}

function parseSessions(value, fallback = 0) {
  if (value === '' || value === null || value === undefined) return fallback;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1000) {
    throw new HttpError(400, 'PT sessions must be a whole number between 0 and 1000');
  }
  return Math.round(number);
}

/**
 * Validate and normalize member input. When `existing` is provided, missing
 * fields fall back to that member's current values (used by the edit form).
 */
function buildMemberFields(body, existing = null, today = todayIST()) {
  const source = body && typeof body === 'object' ? body : {};
  const has = (key) => Object.prototype.hasOwnProperty.call(source, key);

  const name = cleanText(has('name') ? source.name : existing ? existing.name : '', 120);
  if (!name) throw new HttpError(400, 'Full name is required');

  const phoneRaw = has('phone') ? source.phone : existing ? existing.phone : '';
  const phone = normalizePhone(phoneRaw);

  const plan = normalizePlan(has('plan') ? source.plan : existing ? existing.plan : 'Monthly');
  const planMonthsValue = PLAN_MONTHS[plan];

  const feeRaw = has('fee') ? source.fee : existing ? existing.fee : '';
  const fee = parseAmount(feeRaw, 'Fee');

  const startRaw = has('start_date') ? source.start_date : existing ? existing.start_date : today;
  const start_date = startRaw ? assertDateStr(startRaw, 'Start date') : today;

  const goal = has('goal') ? normalizeGoal(source.goal) : existing ? existing.goal || '' : '';

  const optIn = has('whatsapp_opt_in')
    ? toBoolean(source.whatsapp_opt_in)
    : existing
      ? Boolean(existing.whatsapp_opt_in)
      : false;

  const ptRaw = has('pt_enabled') ? toBoolean(source.pt_enabled) : existing ? Boolean(existing.pt_enabled) : false;
  const pt_trainer = cleanText(has('pt_trainer') ? source.pt_trainer : existing ? existing.pt_trainer : '', 80);
  const pt_sessions_left = has('pt_sessions_left')
    ? parseSessions(source.pt_sessions_left, 0)
    : existing
      ? Number(existing.pt_sessions_left) || 0
      : 0;

  if (ptRaw && pt_sessions_left <= 0) {
    throw new HttpError(400, 'Add the total number of PT sessions for this member');
  }

  const computedExpiry = addMonths(start_date, planMonthsValue);
  const planChanged = Boolean(existing) && plan !== existing.plan;
  const startChanged = Boolean(existing) && start_date !== existing.start_date;

  let expiry_date;
  if (has('expiry_date') && String(source.expiry_date || '').trim()) {
    expiry_date = assertDateStr(source.expiry_date, 'Expiry date');
    if (expiry_date < start_date) {
      throw new HttpError(400, 'Expiry date cannot be before the start date');
    }
  } else if (!existing || planChanged || startChanged) {
    expiry_date = computedExpiry;
  } else {
    // An unrelated edit (phone, name, fee) must not wipe out renewal extensions.
    expiry_date = existing.expiry_date || computedExpiry;
  }

  return {
    name,
    phone,
    goal,
    plan,
    plan_months: planMonthsValue,
    fee,
    start_date,
    expiry_date,
    pt_enabled: ptRaw,
    pt_trainer: ptRaw ? pt_trainer : '',
    pt_sessions_left: ptRaw ? pt_sessions_left : 0,
    whatsapp_opt_in: optIn,
    payment_status: has('payment_status') ? normalizePaymentStatus(source.payment_status) : null,
  };
}

function createMemberRecord(db, fields, today = todayIST()) {
  const now = new Date().toISOString();
  const member = {
    member_id: nextMemberId(db),
    name: fields.name,
    phone: fields.phone,
    goal: fields.goal || '',
    plan: fields.plan,
    plan_months: fields.plan_months,
    fee: fields.fee,
    pt_enabled: Boolean(fields.pt_enabled),
    pt_trainer: fields.pt_trainer || '',
    pt_sessions_left: Number(fields.pt_sessions_left) || 0,
    start_date: fields.start_date,
    expiry_date: fields.expiry_date,
    frozen: false,
    freeze_start: '',
    total_frozen_days: 0,
    payment_status: fields.payment_status || 'Pending',
    last_payment_date: '',
    last_reminder_date: '',
    last_checkin_date: '',
    checkin_count: 0,
    last_payment_ref: '',
    whatsapp_opt_in: Boolean(fields.whatsapp_opt_in),
    created_at: now,
    updated_at: now,
  };
  db.members.push(member);
  return member;
}

/**
 * Register or update by phone. Re-registering an existing number never creates
 * a duplicate; a new expiry starts a fresh payment cycle (Pending).
 */
function upsertMember(db, fields, today = todayIST()) {
  const existing = db.members.find((member) => member.phone === fields.phone);
  if (!existing) {
    return { member: createMemberRecord(db, fields, today), updated: false, previous_expiry: '' };
  }

  const previousExpiry = existing.expiry_date;
  const expiryChanged = previousExpiry !== fields.expiry_date;

  existing.name = fields.name;
  existing.goal = fields.goal || existing.goal || '';
  existing.plan = fields.plan;
  existing.plan_months = fields.plan_months;
  existing.fee = fields.fee;
  existing.start_date = fields.start_date;
  existing.expiry_date = fields.expiry_date;
  existing.pt_enabled = Boolean(fields.pt_enabled);
  existing.pt_trainer = fields.pt_trainer || '';
  existing.pt_sessions_left = Number(fields.pt_sessions_left) || 0;
  existing.whatsapp_opt_in = Boolean(fields.whatsapp_opt_in);
  existing.updated_at = new Date().toISOString();

  if (expiryChanged) {
    existing.payment_status = fields.payment_status || 'Pending';
    existing.last_payment_date = '';
    existing.last_payment_ref = '';
  } else if (fields.payment_status) {
    existing.payment_status = fields.payment_status;
  }

  return { member: existing, updated: true, previous_expiry: previousExpiry };
}

function findMember(db, id) {
  const key = String(id == null ? '' : id).trim();
  if (!key) return null;
  return (
    db.members.find((member) => member.member_id === key) ||
    db.members.find((member) => member.member_id === key.toUpperCase()) ||
    null
  );
}

/** Find a member by GYM-ID or by the last 10 digits of the phone number. */
function findMemberByIdentifier(db, identifier) {
  const raw = String(identifier == null ? '' : identifier).trim();
  if (!raw) return null;
  if (/^gym-/i.test(raw)) return findMember(db, raw.toUpperCase());
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10) return null;
  const last10 = digits.slice(-10);
  return db.members.find((member) => String(member.phone).endsWith(last10)) || null;
}

function freezeMember(db, member, today = todayIST()) {
  if (member.frozen) throw new HttpError(400, 'This membership is already frozen');
  member.frozen = true;
  member.freeze_start = today;
  member.updated_at = new Date().toISOString();
  return member;
}

function unfreezeMember(db, member, today = todayIST()) {
  if (!member.frozen) throw new HttpError(400, 'This membership is not frozen');
  const start = member.freeze_start || today;
  const elapsed = Math.max(0, daysBetween(start, today));
  member.frozen = false;
  member.freeze_start = '';
  member.total_frozen_days = (Number(member.total_frozen_days) || 0) + elapsed;
  if (elapsed > 0) member.expiry_date = addDays(member.expiry_date, elapsed);
  member.updated_at = new Date().toISOString();
  return { member, elapsed_days: elapsed };
}

/** Front-desk check-in result: Allowed, PendingFee or Expired. */
function checkinMember(db, member, { today = todayIST(), time = '', id } = {}) {
  const daysLeft = daysBetween(today, member.expiry_date);
  let status = 'Allowed';
  if (daysLeft < 0) status = 'Expired';
  else if (member.payment_status === 'Pending') status = 'PendingFee';

  const entry = {
    id: id || `CHK-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    member_id: member.member_id,
    member_name: member.name,
    phone: member.phone,
    date: today,
    time_ist: time,
    status,
  };
  db.checkins.unshift(entry);
  if (db.checkins.length > 5000) db.checkins.length = 5000;

  if (status !== 'Expired') {
    member.last_checkin_date = today;
    member.checkin_count = (Number(member.checkin_count) || 0) + 1;
    member.updated_at = new Date().toISOString();
  }

  return { entry, status, days_left: daysLeft };
}

module.exports = {
  nextMemberId,
  buildMemberFields,
  createMemberRecord,
  upsertMember,
  findMember,
  findMemberByIdentifier,
  freezeMember,
  unfreezeMember,
  checkinMember,
  parseSessions,
};
