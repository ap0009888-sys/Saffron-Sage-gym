'use strict';

const { addMonths, HttpError } = require('./util');

/**
 * Apply a successful payment to a member and append it to payment history.
 * - Idempotent on a non-empty reference.
 * - Membership: first payment keeps the start-date expiry, later payments renew.
 * - PT: recorded in the ledger only, the membership expiry is not extended.
 */
function applyPayment(db, member, options = {}) {
  const { ref = '', amount, mode = 'Cash', type = 'Membership', source = 'manual', today } = options;

  if (!today) throw new HttpError(500, 'Payment date is required');
  if (!member) throw new HttpError(404, 'Member not found');

  if (ref && member.last_payment_ref && member.last_payment_ref === ref) {
    return { duplicate: true, member, payment: null };
  }

  const isMembership = type !== 'PT';
  const previousExpiry = member.expiry_date;
  let newExpiry = member.expiry_date;

  if (isMembership && member.last_payment_date) {
    const baseDate = member.expiry_date > today ? member.expiry_date : today;
    newExpiry = addMonths(baseDate, member.plan_months);
  }

  const now = new Date().toISOString();
  const payment = {
    payment_id: `PAY-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    member_id: member.member_id,
    member_name: member.name,
    phone: member.phone,
    amount: Number(amount) || 0,
    mode,
    type: isMembership ? 'Membership' : 'PT',
    ref: ref || '',
    date: today,
    created_at: now,
    previous_expiry: previousExpiry,
    new_expiry: newExpiry,
  };

  if (isMembership) {
    member.payment_status = 'Paid';
    member.last_payment_date = today;
    member.last_payment_ref = ref || '';
    member.expiry_date = newExpiry;
  }
  member.updated_at = now;

  db.payments.unshift(payment);

  return { duplicate: false, member, payment };
}

module.exports = { applyPayment };
