'use strict';

const express = require('express');
const QRCode = require('qrcode');
const { getDb, mutate, addLog } = require('../lib/db');
const { HttpError, nowISTTime, todayIST, wrap } = require('../lib/util');
const { checkinMember, findMemberByIdentifier } = require('../lib/members');
const { memberView } = require('../lib/util');
const { publicOrigin } = require('./members');

const router = express.Router();

/** Front-desk kiosk check-in by phone number or GYM-ID. */
router.post(
  '/checkin',
  wrap(async (req, res) => {
    const body = req.body || {};
    const identifier = String(body.identifier || body.phone || body.member_id || '').trim();
    if (!identifier) throw new HttpError(400, 'Enter a phone number or GYM-ID');

    const today = todayIST();
    const time = nowISTTime();
    const outcome = await mutate((db) => {
      const member = findMemberByIdentifier(db, identifier);
      if (!member) throw new HttpError(404, 'No member found with that phone number or ID');
      const result = checkinMember(db, member, { today, time });
      addLog(
        db,
        result.status === 'Allowed' ? 'success' : 'warn',
        `Kiosk check-in ${result.status.toLowerCase()} for ${member.name} (${member.member_id}).`,
        { member_id: member.member_id, status: result.status, channel: 'kiosk' },
      );
      return { ...result, member };
    });

    res.json({
      ok: true,
      status: outcome.status,
      days_left: outcome.days_left,
      time: time,
      entry: outcome.entry,
      member: memberView(outcome.member, today),
    });
  }),
);

router.get(
  '/checkins',
  wrap(async (req, res) => {
    const today = todayIST();
    const date = String(req.query.date || today).trim();
    const db = getDb();
    const rows = db.checkins.filter((entry) => entry.date === date);
    res.json({
      ok: true,
      today,
      date,
      count: rows.length,
      allowed: rows.filter((entry) => entry.status === 'Allowed').length,
      checkins: rows.slice(0, 100),
    });
  }),
);

/** QR code that opens the kiosk on a front-desk tablet. */
router.get(
  '/checkin-qr',
  wrap(async (req, res) => {
    const origin = publicOrigin(req);
    const url = `${origin}/checkin`;
    const qr = await QRCode.toDataURL(url, {
      margin: 1,
      width: 320,
      color: { dark: '#0b0f0d', light: '#ffffff' },
    });
    res.json({ ok: true, url, qr_data_url: qr });
  }),
);

module.exports = { router };
