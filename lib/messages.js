'use strict';

const { formatHumanDate } = require('./util');

function inr(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function reminderMessage(member) {
  return (
    `Namaste ${member.name}, aapki gym membership ${formatHumanDate(member.expiry_date)} ko expire ho rahi hai. ` +
    'Renew karne ke liye gym par aayein ya contact karein. Dhanyavaad!'
  );
}

function welcomeMessage(member, gymName) {
  const gym = gymName || 'Gym';
  return [
    `Namaste ${member.name}, ${gym} me aapka swagat hai! 💪`,
    '',
    `Member ID: ${member.member_id}`,
    `Plan: ${member.plan} (${member.plan_months} month${member.plan_months === 1 ? '' : 's'})`,
    `Valid: ${formatHumanDate(member.start_date)} to ${formatHumanDate(member.expiry_date)}`,
    `Fee: ${inr(member.fee)}`,
    '',
    'Kisi bhi jaankari ke liye isi number par sampark karein. Dhanyavaad!',
  ].join('\n');
}

function checkinNudge(member) {
  return (
    `Namaste ${member.name}, humne aapko pichhle kuch dino se gym me nahi dekha. ` +
    'Aapki fitness journey important hai — aaj ek session ke liye aa jaiye. Milte hain! 💪'
  );
}

function enquiryMessage(enquiry, gymName) {
  const gym = gymName || 'Gym';
  const plan = enquiry.interest_plan ? ` ${enquiry.interest_plan} plan` : '';
  if (enquiry.trial_date) {
    return (
      `Namaste ${enquiry.name}, ${gym} me aapka${plan} trial ${formatHumanDate(enquiry.trial_date)} ko scheduled hai. ` +
      'Aapka swagat hai — comfortable clothes aur water bottle saath laiye. Dhanyavaad!'
    );
  }
  return (
    `Namaste ${enquiry.name}, ${gym} me aapki gym enquiry ke liye dhanyavaad! ` +
    `Hum aapko free trial aur${plan || ' membership'} details dena chahte hain. ` +
    'Aaj hi aa jaiye ya isi number par reply karein.'
  );
}

function passMessage(member, gymName, checkinUrl) {
  return [
    `${gymName || 'Gym'} — Digital Member Pass`,
    `Name: ${member.name}`,
    `Member ID: ${member.member_id}`,
    `Plan: ${member.plan} (${member.plan_months} month${member.plan_months === 1 ? '' : 's'})`,
    `Valid till: ${formatHumanDate(member.expiry_date)}`,
    member.pt_enabled ? `PT sessions left: ${member.pt_sessions_left}` : '',
    checkinUrl ? `Self check-in: ${checkinUrl}` : '',
    'Show this pass at the front desk. 💪',
  ]
    .filter(Boolean)
    .join('\n');
}

function receiptMessage(payment, member, gymName) {
  return [
    `${gymName || 'Gym'} — Payment Receipt`,
    `Member: ${member.name} (${member.member_id})`,
    `Amount: ${inr(payment.amount)}`,
    `Mode: ${payment.mode}`,
    `Type: ${payment.type}`,
    `Date: ${formatHumanDate(payment.date)}`,
    `Receipt ref: ${payment.payment_id}`,
    payment.type === 'Membership' ? `Valid till: ${formatHumanDate(payment.new_expiry)}` : '',
    'Dhanyavaad! 💪',
  ]
    .filter(Boolean)
    .join('\n');
}

function waLink(phone, text) {
  return `https://wa.me/${String(phone || '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}

module.exports = {
  reminderMessage,
  welcomeMessage,
  checkinNudge,
  enquiryMessage,
  passMessage,
  receiptMessage,
  waLink,
  inr,
};
