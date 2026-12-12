'use strict';

const express = require('express');
const crypto = require('node:crypto');
const QRCode = require('qrcode');
const { getDb, mutate, addLog, safeLog } = require('../lib/db');
const { HttpError, cleanText, memberView, parseAmount, toCsv, todayIST, wrap } = require('../lib/util');
const { applyPayment } = require('../lib/payments');
const { findMember } = require('../lib/members');
const { receiptMessage, waLink } = require('../lib/messages');

const router = express.Router();

function monthKey(date) {
  return String(date || '').slice(0, 7);
}

router.get(
  '/payments',
  wrap(async (req, res) => {
    const today = todayIST();
    const db = getDb();
    const requested = Number(req.query.limit);
    const limit = Number.isFinite(requested) ? Math.min(Math.max(Math.trunc(requested), 1), 500) : 100;
    const month = String(req.query.month || monthKey(today)).trim();
    const monthPayments = db.payments.filter((payment) => monthKey(payment.date) === month);
    const todayPayments = db.payments.filter((payment) => payment.date === today);
    const sum = (rows) => rows.reduce((total, payment) => total + (Number(payment.amount) || 0), 0);
    const byMode = {};
    for (const payment of db.payments) {
      byMode[payment.mode] = (byMode[payment.mode] || 0) + (Number(payment.amount) || 0);
    }

    res.json({
      ok: true,
      today,
      month,
      summary: {
        today_count: todayPayments.length,
        today_total: sum(todayPayments),
        month_count: monthPayments.length,
        month_total: sum(monthPayments),
        total_count: db.payments.length,
        total_amount: sum(db.payments),
        by_mode: byMode,
      },
      payments: db.payments.slice(0, limit),
    });
  }),
);

router.get(
  '/payments/export.csv',
  wrap(async (req, res) => {
    const today = todayIST();
    const db = getDb();
    const headers = ['Payment ID', 'Date', 'Member ID', 'Member Name', 'Phone', 'Amount (INR)', 'Mode', 'Type', 'Reference', 'Valid Till'];
    const rows = db.payments.map((payment) => [
      payment.payment_id,
      payment.date,
      payment.member_id,
      payment.member_name,
      payment.phone,
      payment.amount,
      payment.mode,
      payment.type,
      payment.ref || '',
      payment.type === 'Membership' ? payment.new_expiry || '' : '',
    ]);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="gym-payments-${today}.csv"`);
    res.status(200).send(`\uFEFF${toCsv(headers, rows)}`);
  }),
);

router.get(
  '/payments/upi-qr',
  wrap(async (req, res) => {
    const db = getDb();
    const upiId = String(db.settings.gym_upi_id || '').trim();
    if (!upiId) throw new HttpError(400, 'Add a UPI ID in Settings to show a payment QR');

    const rawAmount = String(req.query.amount == null ? '' : req.query.amount).trim();
    const amount = rawAmount ? parseAmount(rawAmount, 'Amount') : null;
    if (amount !== null && amount <= 0) throw new HttpError(400, 'Amount must be greater than zero');

    const params = new URLSearchParams({
      pa: upiId,
      pn: db.settings.gym_name || 'Gym',
      cu: 'INR',
      tn: 'Gym membership fee',
    });
    if (amount !== null) params.set('am', amount.toFixed(2));

    const uri = `upi://pay?${params.toString()}`;
    const qrDataUrl = await QRCode.toDataURL(uri, {
      margin: 1,
      width: 320,
      color: { dark: '#0b0f0d', light: '#ffffff' },
    });

    res.json({ ok: true, upi_id: upiId, amount, uri, qr_data_url: qrDataUrl });
  }),
);

router.post(
  '/payments/record',
  wrap(async (req, res) => {
    const body = req.body || {};
    const memberId = cleanText(body.member_id || body.memberId, 40);
    if (!memberId) throw new HttpError(400, 'Select a member first');

    const amount = parseAmount(body.amount, 'Amount');
    if (amount <= 0) throw new HttpError(400, 'Amount must be greater than zero');

    const mode = cleanText(body.mode || body.method, 12);
    if (!['Cash', 'UPI'].includes(mode)) {
      throw new HttpError(400, 'Payment mode must be Cash or UPI');
    }

    const type = cleanText(body.type, 12) || 'Membership';
    if (!['Membership', 'PT'].includes(type)) {
      throw new HttpError(400, 'Payment type must be Membership or PT');
    }

    const today = todayIST();
    const outcome = await mutate((db) => {
      const member = findMember(db, memberId);
      if (!member) throw new HttpError(404, 'Member not found');

      const ref = `manual-${Date.now()}`;
      const applied = applyPayment(db, member, { ref, amount, mode, type, source: 'manual', today });
      addLog(db, 'success', `${mode} ${type === 'PT' ? 'PT ' : ''}payment of ₹${amount} collected from ${member.name} (${member.member_id}).`, {
        member_id: member.member_id,
        ref,
        mode,
        type,
        amount,
      });
      return applied;
    });

    const settings = getDb().settings;
    const receiptText = receiptMessage(outcome.payment, outcome.member, settings.gym_name);

    res.status(201).json({
      ok: true,
      member: memberView(outcome.member, today),
      payment: outcome.payment,
      receipt_text: receiptText,
      receipt_url: waLink(outcome.member.phone, receiptText),
    });
  }),
);

/**
 * Razorpay webhook. Mounted in server.js with express.raw() so the HMAC can be
 * verified against the exact bytes Razorpay signed.
 */
async function razorpayWebhook(req, res) {
  try {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(typeof req.body === 'string' ? req.body : '');
    const db = getDb();
    const secret = String(db.settings.razorpay_webhook_secret || '').trim();

    if (!secret) {
      await safeLog('warn', 'Razorpay webhook received but no webhook secret is configured; signature was not verified.');
    } else {
      const signature = String(req.get('x-razorpay-signature') || '').trim();
      const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
      const provided = Buffer.from(signature, 'utf8');
      const computed = Buffer.from(expected, 'utf8');
      if (provided.length !== computed.length || !crypto.timingSafeEqual(provided, computed)) {
        await safeLog('error', 'Razorpay webhook rejected: signature verification failed.', { ip: req.ip });
        return res.status(400).json({ ok: false, error: 'Invalid Razorpay signature' });
      }
    }

    let payload;
    try {
      payload = JSON.parse(raw.toString('utf8') || '{}');
    } catch {
      return res.status(400).json({ ok: false, error: 'Invalid JSON payload' });
    }

    const event = String(payload.event || '');
    if (event !== 'payment_link.paid') {
      return res.json({ ok: true, ignored: true, event });
    }

    const entity = (payload.payload && payload.payload.payment_link && payload.payload.payment_link.entity) || {};
    const memberId = String(entity.reference_id || (entity.notes && entity.notes.member_id) || '').trim();
    const ref = String(entity.id || '').trim();
    const rawAmount = Number(entity.amount_paid != null ? entity.amount_paid : entity.amount);
    const amount = Number.isFinite(rawAmount) ? Math.round(rawAmount) / 100 : 0;

    if (!memberId || !ref) {
      await safeLog('error', 'Razorpay payment_link.paid is missing reference_id or payment link id; payment was not applied.', {
        event,
      });
      return res.json({ ok: true, ignored: true, reason: 'Missing reference_id or payment link id' });
    }
    if (!(amount > 0)) {
      await safeLog('error', `Razorpay payment ${ref} has an invalid amount; payment was not applied.`, {
        member_id: memberId,
        ref,
      });
      return res.json({ ok: true, ignored: true, reason: 'Invalid amount' });
    }

    const today = todayIST();
    const outcome = await mutate((draft) => {
      const member = findMember(draft, memberId);
      if (!member) return { notFound: true };

      const applied = applyPayment(draft, member, { ref, amount, mode: 'Razorpay', source: 'razorpay', today });
      if (applied.duplicate) {
        addLog(draft, 'warn', `Duplicate Razorpay webhook ignored for payment ${ref} (${member.name}).`, {
          member_id: member.member_id,
          ref,
        });
      } else {
        addLog(
          draft,
          'success',
          `Razorpay payment of ₹${amount} received for ${member.name} (${member.member_id}); expiry now ${member.expiry_date}.`,
          { member_id: member.member_id, ref, amount },
        );
      }
      return applied;
    });

    if (outcome.notFound) {
      await safeLog('error', `Razorpay payment ${ref} references unknown member "${memberId}".`, { ref });
      return res.json({ ok: true, ignored: true, reason: 'Unknown member reference' });
    }

    return res.json({
      ok: true,
      duplicate: Boolean(outcome.duplicate),
      member: memberView(outcome.member, today),
      payment: outcome.payment,
    });
  } catch (error) {
    console.error('[razorpay] webhook error:', error);
    await safeLog('error', `Razorpay webhook processing error: ${error.message}`);
    return res.status(500).json({ ok: false, error: 'Webhook processing failed' });
  }
}

module.exports = { router, razorpayWebhook };
