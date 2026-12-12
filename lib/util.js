'use strict';

const IST_TZ = 'Asia/Kolkata';
const PLANS = ['Monthly', 'Quarterly', 'Half-yearly', 'Yearly'];
const GOALS = ['Weight Loss', 'Muscle Gain', 'General Fitness', 'Strength / Athletic'];
const PLAN_MONTHS = { Monthly: 1, Quarterly: 3, 'Half-yearly': 6, Yearly: 12 };
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const clockFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST_TZ,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const humanFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    if (details) this.details = details;
  }
}

/** Today's calendar date in Asia/Kolkata as YYYY-MM-DD. */
function todayIST(now = new Date()) {
  return dateFormatter.format(now);
}

/** Current wall-clock time in Asia/Kolkata as HH:mm (24h). */
function nowISTTime(now = new Date()) {
  return clockFormatter.format(now);
}

function parseISODate(value) {
  const match = DATE_RE.exec(String(value == null ? '' : value).trim());
  if (!match) return null;
  const y = Number(match[1]);
  const mo = Number(match[2]);
  const d = Number(match[3]);
  if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1) return null;
  const lastDay = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  if (d > lastDay) return null;
  return { y, mo, d };
}

function isValidDateStr(value) {
  return Boolean(parseISODate(value));
}

function assertDateStr(value, label = 'Date') {
  if (!isValidDateStr(value)) {
    throw new HttpError(400, `${label} must be a valid calendar date (YYYY-MM-DD)`);
  }
  return String(value).trim();
}

/** Whole days from one YYYY-MM-DD date to another (to - from). */
function daysBetween(from, to) {
  const a = parseISODate(from);
  const b = parseISODate(to);
  if (!a || !b) return 0;
  const start = Date.UTC(a.y, a.mo - 1, a.d);
  const end = Date.UTC(b.y, b.mo - 1, b.d);
  return Math.round((end - start) / 86400000);
}

/** Add calendar months with month-end clamping (2026-01-31 + 1 => 2026-02-28). */
function addMonths(dateStr, months) {
  const parsed = parseISODate(dateStr);
  if (!parsed) throw new HttpError(400, 'Cannot add months to an invalid date');
  const count = Number(months);
  if (!Number.isInteger(count)) throw new HttpError(400, 'Invalid month count');

  const total = parsed.y * 12 + (parsed.mo - 1) + count;
  const year = Math.floor(total / 12);
  const monthIndex = ((total % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const day = Math.min(parsed.d, lastDay);

  return `${String(year).padStart(4, '0')}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Add calendar days to a YYYY-MM-DD date. */
function addDays(dateStr, days) {
  const parsed = parseISODate(dateStr);
  if (!parsed) throw new HttpError(400, 'Invalid date');
  const stamp = Date.UTC(parsed.y, parsed.mo - 1, parsed.d) + Number(days) * 86400000;
  return new Date(stamp).toISOString().slice(0, 10);
}

function formatHumanDate(dateStr) {
  const parsed = parseISODate(dateStr);
  if (!parsed) return String(dateStr || '');
  return humanFormatter.format(new Date(Date.UTC(parsed.y, parsed.mo - 1, parsed.d)));
}

/**
 * Normalize an Indian WhatsApp number to 91XXXXXXXXXX.
 * Accepts +91 98765 43210, 098765 43210, 9876543210, 919876543210.
 */
function normalizePhone(raw) {
  const digits = String(raw == null ? '' : raw).replace(/\D/g, '');
  if (!digits) throw new HttpError(400, 'WhatsApp number is required');
  if (digits.length < 10) {
    throw new HttpError(400, 'WhatsApp number must have at least 10 digits');
  }
  if (digits.length > 12) {
    throw new HttpError(400, 'WhatsApp number is too long (include country code 91, max 12 digits)');
  }

  let value = digits;
  if (value.length === 11 && value.startsWith('0')) value = value.slice(1);
  if (value.length === 12) {
    if (!value.startsWith('91')) {
      throw new HttpError(400, 'WhatsApp number must be an Indian number starting with 91');
    }
    return value;
  }
  if (value.length === 10) return `91${value}`;

  throw new HttpError(400, 'WhatsApp number must be a 10-digit mobile number');
}

/** Map loose plan spellings from forms/CSV to the canonical plan name. */
function normalizePlan(raw) {
  const value = String(raw == null ? '' : raw).trim().toLowerCase();
  if (!value) return 'Monthly';

  if (value === 'monthly' || value === 'month' || value === '1' || value === '1 month' || value === 'm') {
    return 'Monthly';
  }
  if (value === 'quarterly' || value === 'quarter' || value === '3' || value === '3 months' || value === 'q') {
    return 'Quarterly';
  }
  if (
    value === 'half-yearly' ||
    value === 'half yearly' ||
    value === 'halfyearly' ||
    value === 'half' ||
    value === '6' ||
    value === '6 months' ||
    value === 'h'
  ) {
    return 'Half-yearly';
  }
  if (value === 'yearly' || value === 'year' || value === 'annual' || value === '12' || value === '12 months' || value === 'y') {
    return 'Yearly';
  }
  throw new HttpError(400, 'Plan must be Monthly, Quarterly, Half-yearly or Yearly');
}

function normalizeGoal(raw) {
  const value = cleanText(raw, 40).toLowerCase();
  if (!value) return '';
  const exact = GOALS.find((goal) => goal.toLowerCase() === value);
  if (exact) return exact;
  if (/weight|fat|loss|slim/.test(value)) return 'Weight Loss';
  if (/muscle|bulk|gain|mass/.test(value)) return 'Muscle Gain';
  if (/strength|athlet|power|sport/.test(value)) return 'Strength / Athletic';
  if (/general|fitness|health|stay/.test(value)) return 'General Fitness';
  throw new HttpError(400, 'Fitness goal must be Weight Loss, Muscle Gain, General Fitness or Strength / Athletic');
}

function planMonths(plan) {
  const normalized = normalizePlan(plan);
  return PLAN_MONTHS[normalized];
}

function cleanText(value, maxLength = 200) {
  return String(value == null ? '' : value)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function parseAmount(value, label = 'Amount') {
  if (value === '' || value === null || value === undefined) {
    throw new HttpError(400, `${label} is required`);
  }
  const number = Number(String(value).replace(/[₹,\s]/g, ''));
  if (!Number.isFinite(number) || number < 0) {
    throw new HttpError(400, `${label} must be a valid amount in rupees`);
  }
  if (number > 1000000) throw new HttpError(400, `${label} is too large`);
  return Math.round(number * 100) / 100;
}

function toBoolean(value) {
  if (typeof value === 'boolean') return value;
  const text = String(value == null ? '' : value).trim().toLowerCase();
  return ['true', '1', 'yes', 'y', 'on', 'paid'].includes(text);
}

function normalizePaymentStatus(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const text = String(value).trim().toLowerCase();
  if (['paid', 'success', 'completed', 'done'].includes(text)) return 'Paid';
  if (['pending', 'unpaid', 'due', 'no'].includes(text)) return 'Pending';
  throw new HttpError(400, 'Payment status must be Pending or Paid');
}

/** Small CSV parser with quoted-field support. */
function parseCsv(text) {
  const source = String(text == null ? '' : text).replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => String(cell).trim() !== ''));
}

function csvCell(value) {
  const text = String(value == null ? '' : value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(headers, rows) {
  const lines = [headers, ...rows].map((cells) => cells.map(csvCell).join(','));
  return `${lines.join('\r\n')}\r\n`;
}

function memberView(member, today) {
  const daysLeft = daysBetween(today, member.expiry_date);
  const frozen = Boolean(member.frozen);
  return {
    ...member,
    frozen,
    days_left: daysLeft,
    active: !frozen && daysLeft >= 0,
    state: frozen ? 'frozen' : daysLeft < 0 ? 'expired' : daysLeft <= 3 ? 'expiring' : 'active',
  };
}

function maskSecret(value) {
  const text = String(value == null ? '' : value);
  if (!text) return '';
  return `••••••${text.slice(-4)}`;
}

function wrap(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function uid(prefix) {
  return `${prefix}${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
}

module.exports = {
  IST_TZ,
  PLANS,
  PLAN_MONTHS,
  GOALS,
  addDays,
  normalizeGoal,
  HttpError,
  todayIST,
  nowISTTime,
  parseISODate,
  isValidDateStr,
  assertDateStr,
  daysBetween,
  addMonths,
  formatHumanDate,
  normalizePhone,
  normalizePlan,
  planMonths,
  cleanText,
  parseAmount,
  toBoolean,
  normalizePaymentStatus,
  parseCsv,
  toCsv,
  memberView,
  maskSecret,
  wrap,
  uid,
};
