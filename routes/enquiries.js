'use strict';

const express = require('express');
const { getDb, mutate, addLog } = require('../lib/db');
const {
  HttpError,
  assertDateStr,
  cleanText,
  normalizePhone,
  normalizePlan,
  todayIST,
  wrap,
} = require('../lib/util');
const { enquiryMessage, waLink } = require('../lib/messages');

const router = express.Router();

const SOURCES = ['Walk-in', 'Instagram', 'Referral'];
const STATUSES = ['New', 'Trial Done', 'Follow-up', 'Converted', 'Lost'];

function normalizeSource(value) {
  const text = cleanText(value, 30).toLowerCase();
  if (!text) return 'Walk-in';
  const exact = SOURCES.find((source) => source.toLowerCase() === text);
  if (exact) return exact;
  if (/insta|ig|social/.test(text)) return 'Instagram';
  if (/refer|friend|member/.test(text)) return 'Referral';
  if (/walk|gym|door|visit/.test(text)) return 'Walk-in';
  throw new HttpError(400, 'Source must be Walk-in, Instagram or Referral');
}

function normalizeStatus(value, fallback = 'New') {
  const text = cleanText(value, 30).toLowerCase();
  if (!text) return fallback;
  const exact = STATUSES.find((status) => status.toLowerCase() === text);
  if (exact) return exact;
  throw new HttpError(400, `Status must be one of: ${STATUSES.join(', ')}`);
}

function optionalDate(value, label) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return '';
  return assertDateStr(text, label);
}

function buildEnquiryFields(body = {}, existing = null) {
  const name = cleanText(body.name !== undefined ? body.name : existing ? existing.name : '', 120);
  if (!name) throw new HttpError(400, 'Name is required');

  const phoneRaw = body.phone !== undefined ? body.phone : existing ? existing.phone : '';
  const phone = normalizePhone(phoneRaw);

  const planRaw = body.interest_plan !== undefined ? body.interest_plan : existing ? existing.interest_plan : '';
  const interest_plan = planRaw ? normalizePlan(planRaw) : existing ? existing.interest_plan || '' : '';

  const source = normalizeSource(body.source !== undefined ? body.source : existing ? existing.source : 'Walk-in');

  const trial_date = optionalDate(
    body.trial_date !== undefined ? body.trial_date : existing ? existing.trial_date : '',
    'Trial date',
  );
  const followup_date = optionalDate(
    body.followup_date !== undefined ? body.followup_date : existing ? existing.followup_date : '',
    'Follow-up date',
  );
  const status = normalizeStatus(
    body.status !== undefined ? body.status : existing ? existing.status : 'New',
    existing ? existing.status : 'New',
  );
  const notes = cleanText(body.notes !== undefined ? body.notes : existing ? existing.notes : '', 500);

  return { name, phone, interest_plan, source, trial_date, followup_date, status, notes };
}

function nextEnquiryId(db) {
  const base = Number(String(Date.now()).slice(-6));
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const id = `ENQ-${String((base + attempt) % 1000000).padStart(6, '0')}`;
    if (!db.enquiries.some((enquiry) => enquiry.enquiry_id === id)) return id;
  }
  throw new HttpError(500, 'Could not allocate an enquiry ID, please retry');
}

function withMessage(enquiry, settings) {
  const text = enquiryMessage(enquiry, settings.gym_name);
  return { ...enquiry, whatsapp_text: text, whatsapp_url: waLink(enquiry.phone, text) };
}

router.get(
  '/enquiries',
  wrap(async (req, res) => {
    const today = todayIST();
    const db = getDb();
    const enquiries = db.enquiries
      .map((enquiry) => withMessage(enquiry, db.settings))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    res.json({
      ok: true,
      today,
      enquiries,
      counts: {
        all: enquiries.length,
        open: enquiries.filter((enquiry) => !['Converted', 'Lost'].includes(enquiry.status)).length,
        due_today: enquiries.filter(
          (enquiry) => enquiry.followup_date === today && !['Converted', 'Lost'].includes(enquiry.status),
        ).length,
        trial_scheduled: enquiries.filter((enquiry) => enquiry.trial_date && enquiry.trial_date >= today).length,
        converted: enquiries.filter((enquiry) => enquiry.status === 'Converted').length,
      },
      sources: SOURCES,
      statuses: STATUSES,
    });
  }),
);

router.post(
  '/enquiries',
  wrap(async (req, res) => {
    const fields = buildEnquiryFields(req.body || {});
    const created = await mutate((db) => {
      const now = new Date().toISOString();
      const enquiry = {
        enquiry_id: nextEnquiryId(db),
        ...fields,
        created_at: now,
        updated_at: now,
      };
      db.enquiries.unshift(enquiry);
      addLog(db, 'info', `New walk-in enquiry: ${enquiry.name} (${enquiry.phone}) via ${enquiry.source}.`, {
        enquiry_id: enquiry.enquiry_id,
      });
      return enquiry;
    });

    res.status(201).json({ ok: true, enquiry: withMessage(created, getDb().settings) });
  }),
);

router.put(
  '/enquiries/:id',
  wrap(async (req, res) => {
    const updated = await mutate((db) => {
      const enquiry = db.enquiries.find((item) => item.enquiry_id === String(req.params.id).trim());
      if (!enquiry) throw new HttpError(404, 'Enquiry not found');
      Object.assign(enquiry, buildEnquiryFields(req.body || {}, enquiry), { updated_at: new Date().toISOString() });
      addLog(db, 'info', `Enquiry updated: ${enquiry.name} (${enquiry.enquiry_id}) · ${enquiry.status}.`, {
        enquiry_id: enquiry.enquiry_id,
      });
      return enquiry;
    });
    res.json({ ok: true, enquiry: withMessage(updated, getDb().settings) });
  }),
);

router.post(
  '/enquiries/:id/convert',
  wrap(async (req, res) => {
    const converted = await mutate((db) => {
      const enquiry = db.enquiries.find((item) => item.enquiry_id === String(req.params.id).trim());
      if (!enquiry) throw new HttpError(404, 'Enquiry not found');
      enquiry.status = 'Converted';
      enquiry.updated_at = new Date().toISOString();
      addLog(db, 'success', `Enquiry converted to member: ${enquiry.name} (${enquiry.enquiry_id}).`, {
        enquiry_id: enquiry.enquiry_id,
      });
      return enquiry;
    });
    res.json({ ok: true, enquiry: withMessage(converted, getDb().settings) });
  }),
);

router.delete(
  '/enquiries/:id',
  wrap(async (req, res) => {
    const removed = await mutate((db) => {
      const index = db.enquiries.findIndex((item) => item.enquiry_id === String(req.params.id).trim());
      if (index === -1) throw new HttpError(404, 'Enquiry not found');
      const [enquiry] = db.enquiries.splice(index, 1);
      addLog(db, 'warn', `Enquiry deleted: ${enquiry.name} (${enquiry.enquiry_id}).`, {
        enquiry_id: enquiry.enquiry_id,
      });
      return enquiry;
    });
    res.json({ ok: true, deleted: removed.enquiry_id });
  }),
);

module.exports = { router, SOURCES, STATUSES };
