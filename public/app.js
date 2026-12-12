'use strict';

(function () {
  const view = document.getElementById('view');
  const modalRoot = document.getElementById('modalRoot');
  const toastRoot = document.getElementById('toasts');

  const ROUTES = ['/', '/register', '/checkin', '/enquiries', '/reminders', '/payments', '/report', '/settings'];
  const ROUTE_META = {
    '/': { title: 'Dashboard', sub: 'Live member control room' },
    '/register': { title: 'Front desk', sub: 'Register a member or import your existing register' },
    '/checkin': { title: 'Check-in kiosk', sub: 'QR attendance for the front-desk tablet' },
    '/enquiries': { title: 'Enquiries', sub: 'Walk-ins, trials and follow-ups' },
    '/reminders': { title: 'Renewals', sub: 'Membership reminders, queued for WhatsApp' },
    '/payments': { title: 'Payments', sub: 'Collect cash or UPI and renew memberships' },
    '/report': { title: 'Daily report', sub: 'Today’s gym snapshot for the owner' },
    '/settings': { title: 'Settings', sub: 'Gym profile, API keys, backup and logs' },
  };
  const FILTERS = [
    { key: 'all', label: 'All' },
    { key: 'active', label: 'Active' },
    { key: 'expiring', label: 'Expiring soon' },
    { key: 'expired', label: 'Expired' },
    { key: 'pending', label: 'Pending fee' },
    { key: 'frozen', label: 'Frozen' },
    { key: 'pt', label: 'PT active' },
  ];
  const PLAN_MONTHS = { Monthly: 1, Quarterly: 3, 'Half-yearly': 6, Yearly: 12 };
  const GOALS = ['Weight Loss', 'Muscle Gain', 'General Fitness', 'Strength / Athletic'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const state = {
    today: '',
    route: '/',
    settings: null,
    dashboard: null,
    query: '',
    filter: 'all',
    enquiryFilter: 'due',
    remindersGrace: false,
    prefill: null,
    checkinPrefill: '',
  };

  const ICONS = {
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13A4 4 0 0 1 19 7a4 4 0 0 1-3 3.87"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    rupee: '<path d="M6 3h12M6 8h12M6 13l8.5 8M6 13h3a5 5 0 0 0 5-5"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    wallet: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5M12 3v12"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
    snow: '<path d="M12 2v20M4.2 6.5l15.6 11M19.8 6.5L4.2 17.5M9 4l3 3 3-3M9 20l3-3 3 3"/>',
    dumbbell: '<path d="M6 9v6M9 7v10M15 7v10M18 9v6M9 12h6"/>',
    ticket: '<path d="M3 9a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 2v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-2z"/><path d="M13 7v2M13 12v2M13 17v.01"/>',
    qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M14 20v.01M20 20v.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  };

  function icon(name, size) {
    const s = size || 18;
    return `<svg viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function pad(number) {
    return String(number).padStart(2, '0');
  }

  function parseDateParts(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!match) return null;
    return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
  }

  function fmtDate(iso) {
    const parts = parseDateParts(iso);
    if (!parts) return '—';
    return `${pad(parts.d)} ${MONTHS[parts.m - 1]} ${parts.y}`;
  }

  function fmtShort(iso) {
    const parts = parseDateParts(iso);
    if (!parts) return '—';
    return `${pad(parts.d)} ${MONTHS[parts.m - 1]}`;
  }

  function addMonths(iso, months) {
    const parts = parseDateParts(iso);
    if (!parts) return iso;
    const total = parts.y * 12 + (parts.m - 1) + Number(months || 0);
    const year = Math.floor(total / 12);
    const monthIndex = ((total % 12) + 12) % 12;
    const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    return `${year}-${pad(monthIndex + 1)}-${pad(Math.min(parts.d, lastDay))}`;
  }

  function inr(amount) {
    return `₹${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  }

  function phonePretty(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
    return digits || '—';
  }

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    return (parts.slice(0, 2).map((part) => part.charAt(0)).join('') || '?').toUpperCase();
  }

  function todayInIST() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }

  function setToday(iso) {
    if (iso) state.today = iso;
    const chip = document.getElementById('todayChip');
    if (chip) chip.textContent = `Today · ${fmtDate(state.today)}`;
  }

  function daysText(days) {
    if (days < 0) return `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} overdue`;
    if (days === 0) return 'Expires today';
    return `${days} day${days === 1 ? '' : 's'} left`;
  }

  function setBusy(button, busy, label) {
    if (!button) return;
    if (busy) {
      button.dataset.original = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `<span class="spinner" style="width:13px;height:13px;border-width:2px"></span> ${esc(label || 'Working…')}`;
    } else {
      button.disabled = false;
      if (button.dataset.original) {
        button.innerHTML = button.dataset.original;
        delete button.dataset.original;
      }
    }
  }

  async function api(path, options) {
    const config = { method: (options && options.method) || 'GET', headers: {} };
    if (options && options.body !== undefined) {
      config.headers['Content-Type'] = 'application/json';
      config.body = JSON.stringify(options.body);
    }
    let response;
    try {
      response = await fetch(path, config);
    } catch {
      throw new Error('Cannot reach the server. Check that it is running and try again.');
    }
    const text = await response.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      throw new Error('The server returned an unexpected response.');
    }
    if (!response.ok || data.ok === false) {
      throw new Error(data.error || `Request failed (${response.status})`);
    }
    return data;
  }

  function toast(message, type) {
    if (!toastRoot) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type || 'success'}`;
    el.innerHTML = `<span class="toast-dot"></span><span>${esc(message)}</span>`;
    toastRoot.appendChild(el);
    setTimeout(() => el.classList.add('out'), 4200);
    setTimeout(() => el.remove(), 4700);
  }

  function skeleton() {
    return '<div class="skeleton"><span style="height:110px"></span><span></span><span></span></div>';
  }

  function errorPanel(message) {
    return `<div class="error-panel">
      <h3>That did not load</h3>
      <p>${esc(message)}</p>
      <button class="btn btn-ghost" type="button" data-action="reload">Try again</button>
    </div>`;
  }

  function emptyState(title, text, actionHTML) {
    return `<div class="empty">
      <span class="empty-icon">${icon('users', 20)}</span>
      <h3>${esc(title)}</h3>
      <p>${esc(text)}</p>
      ${actionHTML || ''}
    </div>`;
  }

  /* ---------- modal ---------- */
  let modalOnClose = null;

  function openModal(options) {
    modalOnClose = null;
    const wide = options.wide ? ' modal-wide' : '';
    modalRoot.innerHTML = `
      <div class="modal-backdrop" data-modal-backdrop>
        <div class="modal${wide}" role="dialog" aria-modal="true" aria-label="${esc(options.title)}">
          <div class="modal-head">
            <div>
              <h2>${esc(options.title)}</h2>
              ${options.subtitle ? `<p>${esc(options.subtitle)}</p>` : ''}
            </div>
            <button class="icon-btn" type="button" data-modal-close aria-label="Close dialog">✕</button>
          </div>
          <div class="modal-body">${options.bodyHTML || ''}</div>
          ${options.actionsHTML ? `<div class="modal-actions">${options.actionsHTML}</div>` : ''}
        </div>
      </div>`;
    document.body.classList.add('modal-open');
    if (typeof options.onMount === 'function') options.onMount(modalRoot);
    const firstField = modalRoot.querySelector('input:not([type="hidden"]):not([type="checkbox"]), select, textarea');
    if (firstField) setTimeout(() => firstField.focus(), 40);
    return modalRoot;
  }

  function closeModal() {
    const callback = modalOnClose;
    modalOnClose = null;
    modalRoot.innerHTML = '';
    document.body.classList.remove('modal-open');
    if (callback) callback();
  }

  modalRoot.addEventListener('click', (event) => {
    if (event.target.closest('[data-modal-close]') || event.target.hasAttribute('data-modal-backdrop')) closeModal();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && modalRoot.innerHTML) closeModal();
  });

  function confirmDialog(options) {
    return new Promise((resolve) => {
      let answered = false;
      openModal({
        title: options.title,
        bodyHTML: `<p class="confirm-text">${esc(options.message)}</p>`,
        actionsHTML: `<button class="btn btn-ghost" type="button" data-modal-close>Cancel</button>
          <button class="btn ${options.danger ? 'btn-danger' : 'btn-primary'}" type="button" id="confirmYes">${esc(options.confirmLabel || 'Confirm')}</button>`,
        onMount(root) {
          const yes = root.querySelector('#confirmYes');
          if (yes) {
            yes.addEventListener('click', () => {
              answered = true;
              resolve(true);
              closeModal();
            });
          }
        },
      });
      modalOnClose = () => {
        if (!answered) resolve(false);
      };
    });
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      let copied = false;
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      area.remove();
      return copied;
    }
  }

  /* ---------- router ---------- */
  function currentPath() {
    return ROUTES.indexOf(location.pathname) !== -1 ? location.pathname : '/';
  }

  function navigate(path, replace) {
    if (ROUTES.indexOf(path) === -1) path = '/';
    if (replace) history.replaceState({}, '', path);
    else history.pushState({}, '', path);
    state.route = path;
    renderRoute();
  }

  async function renderRoute() {
    const path = currentPath();
    state.route = path;
    const meta = ROUTE_META[path];
    document.getElementById('pageTitle').textContent = meta.title;
    document.getElementById('pageSub').textContent = meta.sub;
    document.title = `${meta.title} · Gym Manager`;
    document.querySelectorAll('.nav-item').forEach((item) => {
      item.classList.toggle('active', item.getAttribute('data-route') === path);
    });
    view.innerHTML = skeleton();
    try {
      if (path === '/') await renderDashboard();
      else if (path === '/register') await renderRegister();
      else if (path === '/checkin') await renderCheckin();
      else if (path === '/enquiries') await renderEnquiries();
      else if (path === '/reminders') await renderReminders();
      else if (path === '/payments') await renderPayments();
      else if (path === '/report') await renderReport();
      else await renderSettings();
    } catch (error) {
      view.innerHTML = errorPanel(error.message);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  async function refreshCurrent() {
    await renderRoute();
  }

  async function ensureSettings(force) {
    if (state.settings && !force) return state.settings;
    const data = await api('/api/settings');
    state.settings = data.settings;
    setToday(data.today || todayInIST());
    applyBranding();
    return state.settings;
  }

  function applyBranding() {
    const name = state.settings && state.settings.gym_name ? state.settings.gym_name : 'Gym Manager';
    const element = document.getElementById('brandName');
    if (element) element.textContent = name;
  }

  function updateClock() {
    const clock = document.getElementById('istClock');
    if (!clock) return;
    try {
      clock.textContent = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(new Date());
    } catch {
      clock.textContent = '—:—';
    }
  }

  /* ---------- dashboard ---------- */
  function filteredMembers() {
    const members = (state.dashboard && state.dashboard.members) || [];
    const query = state.query.trim().toLowerCase();
    const digits = query.replace(/\D/g, '');

    return members.filter((member) => {
      let matchesQuery = true;
      if (query) {
        matchesQuery =
          member.name.toLowerCase().includes(query) ||
          member.member_id.toLowerCase().includes(query) ||
          (member.goal || '').toLowerCase().includes(query) ||
          (digits.length > 0 && member.phone.includes(digits));
      }
      let matchesFilter = true;
      if (state.filter === 'active') matchesFilter = member.active;
      else if (state.filter === 'expiring') matchesFilter = !member.frozen && member.days_left >= 0 && member.days_left <= 3;
      else if (state.filter === 'expired') matchesFilter = !member.frozen && member.days_left < 0;
      else if (state.filter === 'pending') matchesFilter = member.payment_status === 'Pending';
      else if (state.filter === 'frozen') matchesFilter = member.frozen;
      else if (state.filter === 'pt') matchesFilter = member.pt_enabled && Number(member.pt_sessions_left) > 0;
      return matchesQuery && matchesFilter;
    });
  }

  function kpiCard(key, label, value, note, iconName) {
    const filterable = Boolean(key);
    const tag = filterable ? 'button' : 'div';
    return `<${tag} class="kpi${filterable && state.filter === key ? ' active' : ''}"${filterable ? ` type="button" data-filter="${key}"` : ''}>
      <span class="kpi-top"><span class="kpi-label">${esc(label)}</span><span class="kpi-icon">${icon(iconName, 16)}</span></span>
      <span class="kpi-value">${value}</span>
      <span class="kpi-note">${esc(note)}</span>
    </${tag}>`;
  }

  function filterCount(key) {
    const members = (state.dashboard && state.dashboard.members) || [];
    if (key === 'active') return members.filter((member) => member.active).length;
    if (key === 'expiring') return members.filter((member) => !member.frozen && member.days_left >= 0 && member.days_left <= 3).length;
    if (key === 'expired') return members.filter((member) => !member.frozen && member.days_left < 0).length;
    if (key === 'pending') return members.filter((member) => member.payment_status === 'Pending').length;
    if (key === 'frozen') return members.filter((member) => member.frozen).length;
    if (key === 'pt') return members.filter((member) => member.pt_enabled && Number(member.pt_sessions_left) > 0).length;
    return members.length;
  }

  function memberRow(member) {
    const days = member.days_left;
    const paymentBadge =
      member.payment_status === 'Paid'
        ? '<span class="badge ok">Paid</span>'
        : '<span class="badge warn">Pending</span>';
    const flags = [
      member.frozen ? '<span class="badge info">Frozen</span>' : '',
      member.goal ? `<span class="badge plain">${esc(member.goal)}</span>` : '',
      member.pt_enabled ? `<span class="badge plain">PT ${Number(member.pt_sessions_left) || 0} left</span>` : '',
    ].join(' ');

    return `<tr>
      <td data-label="Member">
        <div class="member-cell">
          <span class="avatar">${esc(initials(member.name))}</span>
          <div><strong>${esc(member.name)}</strong><small>${esc(member.member_id)}</small></div>
        </div>
        ${flags ? `<div class="row-flags">${flags}</div>` : ''}
      </td>
      <td data-label="WhatsApp">
        <a class="phone" href="tel:+${esc(member.phone)}">${esc(phonePretty(member.phone))}</a>
        <small>${member.whatsapp_opt_in ? 'Opted in' : 'Not opted in'}${member.last_checkin_date ? ' · last visit ' + fmtShort(member.last_checkin_date) : ''}</small>
      </td>
      <td data-label="Plan"><span class="plan-tag">${esc(member.plan)}</span><small>${member.plan_months} month${member.plan_months === 1 ? '' : 's'}</small></td>
      <td data-label="Validity"><strong>${fmtDate(member.expiry_date)}</strong><small>${esc(daysText(days))}</small></td>
      <td data-label="Fee" class="num">${inr(member.fee)}</td>
      <td data-label="Payment">${paymentBadge}<small>${member.last_payment_date ? 'Last paid ' + fmtShort(member.last_payment_date) : 'No payment yet'}</small></td>
      <td data-label="Actions" class="cell-actions">
        <button class="btn btn-primary" type="button" data-action="collect" data-id="${esc(member.member_id)}">Collect</button>
        <button class="btn btn-ghost" type="button" data-action="remind" data-id="${esc(member.member_id)}">Remind</button>
        <button class="btn btn-ghost" type="button" data-action="pass" data-id="${esc(member.member_id)}">Pass</button>
        <button class="btn btn-ghost" type="button" data-action="${member.frozen ? 'unfreeze' : 'freeze'}" data-id="${esc(member.member_id)}">${member.frozen ? 'Unfreeze' : 'Freeze'}</button>
        ${member.pt_enabled && Number(member.pt_sessions_left) > 0 ? `<button class="btn btn-ghost" type="button" data-action="pt" data-id="${esc(member.member_id)}">PT −1</button>` : ''}
        <button class="btn btn-ghost" type="button" data-action="edit" data-id="${esc(member.member_id)}">Edit</button>
        <button class="btn btn-danger" type="button" data-action="delete" data-id="${esc(member.member_id)}">Delete</button>
      </td>
    </tr>`;
  }

  function renderMemberRows() {
    const body = document.getElementById('membersBody');
    if (!body) return;
    const members = filteredMembers();
    body.innerHTML = members.map(memberRow).join('');
    const empty = document.getElementById('membersEmpty');
    if (empty) empty.hidden = members.length > 0;
    const count = document.getElementById('memberCount');
    if (count) {
      const total = (state.dashboard && state.dashboard.members.length) || 0;
      count.textContent = `${members.length} of ${total} member${total === 1 ? '' : 's'}`;
    }
  }

  function syncFilterUi() {
    document.querySelectorAll('.pill[data-filter]').forEach((pill) => {
      pill.classList.toggle('active', pill.dataset.filter === state.filter);
    });
    document.querySelectorAll('.kpi[data-filter]').forEach((card) => {
      card.classList.toggle('active', card.dataset.filter === state.filter);
    });
  }

  function churnList(churn) {
    if (!churn.length) {
      return '<p class="churn-empty">No silent dropouts. Every active member checked in in the last 10 days, or joined recently.</p>';
    }
    return `<div class="churn-list">${churn
      .slice(0, 8)
      .map(
        (member) => `<div class="churn-item">
          <div class="member-cell">
            <span class="avatar">${esc(initials(member.name))}</span>
            <div><strong>${esc(member.name)}</strong><small>${esc(member.member_id)} · ${member.never_checked_in ? 'never checked in' : `last visit ${fmtShort(member.last_checkin_date)}`}</small></div>
          </div>
          <span class="badge ${member.days_since_checkin >= 21 ? 'danger' : 'warn'}">${member.days_since_checkin} days</span>
          <a class="btn btn-ghost" href="${esc(member.nudge_url)}" target="_blank" rel="noopener">${icon('send', 14)} Check-in on WhatsApp</a>
        </div>`,
      )
      .join('')}</div>
    ${churn.length > 8 ? `<p class="hint">Showing 8 of ${churn.length} at-risk members. Use the Active filter to see all.</p>` : ''}`;
  }

  async function renderDashboard() {
    const data = await api('/api/dashboard');
    state.dashboard = data;
    setToday(data.today);
    if (data.gym_name) {
      state.settings = Object.assign({}, state.settings || {}, { gym_name: data.gym_name });
      applyBranding();
    }

    view.innerHTML = `
      <section class="kpi-grid kpi-grid-6" aria-label="Key numbers">
        ${kpiCard('active', 'Active members', data.kpis.active, `of ${data.kpis.total} registered`, 'check')}
        ${kpiCard('expiring', 'Expiring in 3 days', data.kpis.expiring_soon, 'Renewal calls to make', 'clock')}
        ${kpiCard('expired', 'Expired members', data.kpis.expired, 'Win them back', 'alert')}
        ${kpiCard('pending', 'Pending payments', data.kpis.pending, 'Fees still to collect', 'rupee')}
        ${kpiCard('', 'This month revenue', inr(data.kpis.month_revenue), `${data.kpis.month_payments} payment${data.kpis.month_payments === 1 ? '' : 's'} · ${fmtShort(data.today)}`, 'wallet')}
        ${kpiCard('', 'Next 7-day renewals', inr(data.kpis.expected_renewal), `${data.kpis.renewal_window} member${data.kpis.renewal_window === 1 ? '' : 's'} expiring`, 'trend')}
      </section>

      <section class="card churn-card">
        <div class="card-head">
          <div><h2>${icon('target', 16)} Churn radar</h2><p>Active members with no check-in for 10+ days. Catch them before renewal time.</p></div>
          <span class="count-badge">${data.kpis.churn}</span>
        </div>
        ${churnList(data.churn)}
      </section>

      <section class="card table-card">
        <div class="card-head">
          <div>
            <h2>Members</h2>
            <p id="memberCount">${data.kpis.total} of ${data.kpis.total} members · ${data.kpis.checkins_today} check-in${data.kpis.checkins_today === 1 ? '' : 's'} today · ${data.kpis.enquiries_open} open enquir${data.kpis.enquiries_open === 1 ? 'y' : 'ies'}</p>
          </div>
          <div class="head-actions">
            <button class="btn btn-ghost" type="button" id="exportBtn">${icon('download', 15)} Export CSV</button>
            <a class="btn btn-primary" href="/register" data-route="/register">Register member</a>
          </div>
        </div>

        <div class="toolbar">
          <label class="search-field">
            ${icon('search', 16)}
            <input id="memberSearch" type="search" placeholder="Search name, phone, GYM-ID or goal" autocomplete="off" />
          </label>
          <div class="pills" id="filterPills">
            ${FILTERS.map(
              (filter) =>
                `<button class="pill${state.filter === filter.key ? ' active' : ''}" type="button" data-filter="${filter.key}">${esc(filter.label)}<span class="pill-count">${filterCount(filter.key)}</span></button>`,
            ).join('')}
          </div>
        </div>

        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Member</th><th>WhatsApp</th><th>Plan</th><th>Validity</th><th>Fee</th><th>Payment</th><th style="text-align:right">Actions</th>
              </tr>
            </thead>
            <tbody id="membersBody"></tbody>
          </table>
          <div id="membersEmpty" hidden>
            ${emptyState(
              data.members.length ? 'No members match this view' : 'No members yet',
              data.members.length
                ? 'Try a different search or filter, or clear the filters.'
                : 'Register your first member and the dashboard comes alive.',
              data.members.length ? '' : '<a class="btn btn-primary" href="/register" data-route="/register">Register a member</a>',
            )}
          </div>
        </div>
      </section>`;

    renderMemberRows();
    syncFilterUi();

    const search = document.getElementById('memberSearch');
    if (search) {
      search.value = state.query;
      search.addEventListener('input', (event) => {
        state.query = event.target.value;
        renderMemberRows();
      });
    }

    const pills = document.getElementById('filterPills');
    if (pills) {
      pills.addEventListener('click', (event) => {
        const button = event.target.closest('[data-filter]');
        if (!button) return;
        state.filter = button.dataset.filter;
        syncFilterUi();
        renderMemberRows();
      });
    }

    const kpiGrid = view.querySelector('.kpi-grid');
    if (kpiGrid) {
      kpiGrid.addEventListener('click', (event) => {
        const card = event.target.closest('[data-filter]');
        if (!card) return;
        state.filter = card.dataset.filter;
        syncFilterUi();
        renderMemberRows();
      });
    }

    const exportBtn = document.getElementById('exportBtn');
    if (exportBtn) exportBtn.addEventListener('click', () => { window.location.href = '/api/members/export.csv'; });
  }

  async function findMemberById(id) {
    if (state.dashboard) {
      const cached = state.dashboard.members.find((member) => member.member_id === id);
      if (cached) return cached;
    }
    const data = await api(`/api/members/${encodeURIComponent(id)}`);
    return data.member;
  }

  function showReceiptModal(result) {
    const payment = result.payment;
    openModal({
      title: 'Payment recorded',
      subtitle: `${inr(payment.amount)} ${payment.mode} · ${payment.type}`,
      bodyHTML: `
        <div class="mini-grid">
          <div class="mini"><small>Member</small><strong style="font-size:14px">${esc(payment.member_name)}</strong></div>
          <div class="mini"><small>Amount</small><strong>${inr(payment.amount)}</strong></div>
          <div class="mini"><small>Mode</small><strong style="font-size:14px">${esc(payment.mode)}</strong></div>
          <div class="mini"><small>Valid till</small><strong style="font-size:14px">${payment.type === 'Membership' ? fmtDate(payment.new_expiry) : '—'}</strong></div>
        </div>
        <pre class="report-text" style="max-height:240px">${esc(result.receipt_text || '')}</pre>
        <p class="hint">Receipt ref <code>${esc(payment.payment_id)}</code>. The WhatsApp message opens in the member's chat.</p>`,
      actionsHTML: `<button class="btn btn-ghost" type="button" id="copyReceipt">${icon('copy', 14)} Copy</button>
        <a class="btn btn-primary" href="${esc(result.receipt_url || '')}" target="_blank" rel="noopener">Share receipt on WhatsApp</a>
        <button class="btn btn-ghost" type="button" data-modal-close>Close</button>`,
      onMount(root) {
        const copyBtn = root.querySelector('#copyReceipt');
        copyBtn.addEventListener('click', async () => {
          const copied = await copyText(result.receipt_text || '');
          toast(copied ? 'Receipt copied' : 'Could not copy receipt', copied ? 'success' : 'error');
        });
      },
    });
  }

  async function collectFee(id, presetType) {
    const member = await findMemberById(id);
    const settings = await ensureSettings();
    const upiId = settings.gym_upi_id || '';
    let mode = 'Cash';
    let type = presetType || 'Membership';
    let qrTimer = null;

    openModal({
      title: 'Collect fee',
      subtitle: `${member.name} · ${member.member_id}`,
      wide: true,
      bodyHTML: `
        <div class="member-pick">
          <div class="member-cell">
            <span class="avatar">${esc(initials(member.name))}</span>
            <div><strong>${esc(member.name)}</strong><small>${esc(phonePretty(member.phone))}</small></div>
          </div>
          <div class="meta">
            <span>Expiry <strong>${fmtDate(member.expiry_date)}</strong></span>
            <span>Plan <strong>${esc(member.plan)}</strong></span>
            <span>PT <strong>${member.pt_enabled ? `${Number(member.pt_sessions_left) || 0} left` : 'Not enabled'}</strong></span>
          </div>
        </div>
        <form id="collectForm" class="form-stack" style="margin-top:16px" novalidate>
          <div class="field">
            <span>Payment for</span>
            <div class="segmented" id="collectType" role="group" aria-label="Payment type">
              <button type="button" class="seg active" data-type="Membership">Membership renewal</button>
              <button type="button" class="seg" data-type="PT"${member.pt_enabled ? '' : ' disabled'}>Personal training</button>
            </div>
          </div>
          <label class="field"><span>Amount (₹)</span><input id="collectAmount" type="number" min="1" step="1" value="${Number(member.fee) || 0}" required /></label>
          <div class="field">
            <span>Mode</span>
            <div class="segmented" id="collectMethod" role="group" aria-label="Payment mode">
              <button type="button" class="seg active" data-method="Cash">Cash</button>
              <button type="button" class="seg" data-method="UPI">UPI</button>
            </div>
          </div>
          <div class="upi-panel" id="collectUpi" hidden>
            ${
              upiId
                ? `<div class="upi-grid">
                    <div class="qr-box" id="collectQr"><span>Add an amount to generate the QR</span></div>
                    <div class="upi-copy"><strong>${esc(upiId)}</strong><span>Scan with any UPI app</span><small>The QR includes the amount entered above.</small></div>
                  </div>`
                : `<p class="hint">Set a <strong>UPI ID</strong> in <a href="/settings" data-route="/settings" data-modal-close>Settings</a> to show a scannable QR here. Cash collection still works.</p>`
            }
          </div>
          <p class="hint" id="collectHint">${
            member.payment_status === 'Paid'
              ? `Renewal adds ${member.plan_months} month${member.plan_months === 1 ? '' : 's'} from the later of today and the current expiry.`
              : 'First payment keeps the expiry already calculated from the start date.'
          }</p>
        </form>`,
      actionsHTML: `<button class="btn btn-ghost" type="button" data-modal-close>Cancel</button>
        <button class="btn btn-primary" type="button" id="collectConfirm">Confirm payment</button>`,
      onMount(root) {
        const methodGroup = root.querySelector('#collectMethod');
        const typeGroup = root.querySelector('#collectType');
        const upiPanel = root.querySelector('#collectUpi');
        const amountInput = root.querySelector('#collectAmount');
        const qrBox = root.querySelector('#collectQr');
        const hint = root.querySelector('#collectHint');

        function refreshHint() {
          hint.textContent =
            type === 'PT'
              ? 'The PT payment is added to the ledger. Membership expiry does not change.'
              : member.payment_status === 'Paid'
                ? `Renewal adds ${member.plan_months} month${member.plan_months === 1 ? '' : 's'} from the later of today and ${fmtDate(member.expiry_date)}.`
                : 'First payment keeps the expiry already calculated from the start date.';
        }

        function refreshQr() {
          if (!qrBox) return;
          const amount = Number(amountInput.value);
          if (!(amount > 0)) {
            qrBox.innerHTML = '<span>Enter an amount to generate the QR</span>';
            return;
          }
          qrBox.innerHTML = '<span>Generating QR…</span>';
          api(`/api/payments/upi-qr?amount=${encodeURIComponent(amount)}`)
            .then((data) => {
              qrBox.innerHTML = `<img src="${data.qr_data_url}" alt="UPI QR code for ${esc(inr(amount))}" />`;
            })
            .catch((error) => {
              qrBox.innerHTML = `<span>${esc(error.message)}</span>`;
            });
        }

        typeGroup.addEventListener('click', (event) => {
          const button = event.target.closest('[data-type]');
          if (!button || button.disabled) return;
          type = button.dataset.type;
          typeGroup.querySelectorAll('.seg').forEach((seg) => seg.classList.toggle('active', seg === button));
          refreshHint();
        });

        methodGroup.addEventListener('click', (event) => {
          const button = event.target.closest('[data-method]');
          if (!button) return;
          mode = button.dataset.method;
          methodGroup.querySelectorAll('.seg').forEach((seg) => seg.classList.toggle('active', seg === button));
          upiPanel.hidden = mode !== 'UPI';
          if (mode === 'UPI') refreshQr();
        });

        amountInput.addEventListener('input', () => {
          if (mode !== 'UPI') return;
          clearTimeout(qrTimer);
          qrTimer = setTimeout(refreshQr, 450);
        });

        root.querySelector('#collectConfirm').addEventListener('click', async (event) => {
          const button = event.currentTarget;
          const amount = Number(amountInput.value);
          if (!(amount > 0)) {
            toast('Enter an amount greater than zero', 'error');
            return;
          }
          setBusy(button, true, 'Recording…');
          try {
            const result = await api('/api/payments/record', {
              method: 'POST',
              body: { member_id: member.member_id, amount, mode, type },
            });
            closeModal();
            toast(`${inr(amount)} ${mode} collected · ${type === 'Membership' ? 'valid till ' + fmtDate(result.member.expiry_date) : 'PT ledger updated'}`);
            showReceiptModal(result);
            await refreshCurrent();
          } catch (error) {
            toast(error.message, 'error');
            setBusy(button, false);
          }
        });
      },
    });
  }

  async function editMember(id) {
    const member = await findMemberById(id);
    const planOptions = Object.keys(PLAN_MONTHS)
      .map((plan) => `<option value="${esc(plan)}"${member.plan === plan ? ' selected' : ''}>${esc(plan)}</option>`)
      .join('');
    const goalOptions = ['', ...GOALS]
      .map((goal) => `<option value="${esc(goal)}"${(member.goal || '') === goal ? ' selected' : ''}>${esc(goal || 'No goal set')}</option>`)
      .join('');

    openModal({
      title: 'Edit member',
      subtitle: member.member_id,
      wide: true,
      bodyHTML: `
        <form id="editForm" class="form-stack" novalidate>
          <div class="form-grid">
            <label class="field"><span>Full name</span><input name="name" value="${esc(member.name)}" required maxlength="80" /></label>
            <label class="field"><span>WhatsApp number</span><input name="phone" value="${esc(member.phone)}" required inputmode="numeric" /><small>10 digits or +91XXXXXXXXXX</small></label>
          </div>
          <div class="form-grid">
            <label class="field"><span>Fitness goal</span><select name="goal">${goalOptions}</select></label>
            <label class="field"><span>Plan</span><select name="plan">${planOptions}</select></label>
          </div>
          <div class="form-grid">
            <label class="field"><span>Fee (₹)</span><input name="fee" type="number" min="0" step="1" value="${Number(member.fee) || 0}" required /></label>
            <label class="field"><span>Start date</span><input name="start_date" type="date" value="${esc(member.start_date)}" required /></label>
          </div>
          <label class="field"><span>Expiry date</span><input name="expiry_date" type="date" value="${esc(member.expiry_date)}" required /><small>Change the plan or start date to recalculate automatically.</small></label>
          <label class="check"><input type="checkbox" name="pt_enabled"${member.pt_enabled ? ' checked' : ''} /><span>Personal training included</span></label>
          <div class="form-grid" id="editPtFields"${member.pt_enabled ? '' : ' hidden'}>
            <label class="field"><span>PT trainer</span><input name="pt_trainer" value="${esc(member.pt_trainer || '')}" maxlength="80" placeholder="Trainer name" /></label>
            <label class="field"><span>PT sessions left</span><input name="pt_sessions_left" type="number" min="1" step="1" value="${Number(member.pt_sessions_left) || 1}" /></label>
          </div>
          <label class="check"><input type="checkbox" name="whatsapp_opt_in"${member.whatsapp_opt_in ? ' checked' : ''} /><span>Member agrees to receive membership &amp; renewal updates on WhatsApp</span></label>
          <div class="form-error" id="editError" hidden></div>
        </form>`,
      actionsHTML: `<button class="btn btn-ghost" type="button" data-modal-close>Cancel</button>
        <button class="btn btn-primary" type="button" id="editSave">Save changes</button>`,
      onMount(root) {
        const form = root.querySelector('#editForm');
        const ptToggle = form.querySelector('[name="pt_enabled"]');
        const ptFields = root.querySelector('#editPtFields');
        ptToggle.addEventListener('change', () => {
          ptFields.hidden = !ptToggle.checked;
        });

        const saveBtn = root.querySelector('#editSave');
        saveBtn.addEventListener('click', async () => {
          const errorBox = root.querySelector('#editError');
          const data = new FormData(form);
          errorBox.hidden = true;
          setBusy(saveBtn, true, 'Saving…');
          try {
            const body = {
              name: String(data.get('name') || ''),
              phone: String(data.get('phone') || ''),
              goal: String(data.get('goal') || ''),
              plan: String(data.get('plan') || ''),
              fee: String(data.get('fee') || ''),
              start_date: String(data.get('start_date') || ''),
              expiry_date: String(data.get('expiry_date') || ''),
              pt_enabled: data.get('pt_enabled') === 'on',
              pt_trainer: String(data.get('pt_trainer') || ''),
              pt_sessions_left: String(data.get('pt_sessions_left') || ''),
              whatsapp_opt_in: data.get('whatsapp_opt_in') === 'on',
            };
            const result = await api(`/api/members/${encodeURIComponent(member.member_id)}`, { method: 'PUT', body });
            closeModal();
            toast(`${result.member.name} updated · expires ${fmtDate(result.member.expiry_date)}`);
            await refreshCurrent();
          } catch (error) {
            setBusy(saveBtn, false);
            errorBox.textContent = error.message;
            errorBox.hidden = false;
          }
        });
      },
    });
  }

  async function deleteMember(id) {
    const member = await findMemberById(id);
    const confirmed = await confirmDialog({
      title: 'Delete member',
      message: `Remove ${member.name} (${member.member_id}) from the register? Their payment history stays under Payments.`,
      confirmLabel: 'Delete member',
      danger: true,
    });
    if (!confirmed) return;
    await api(`/api/members/${encodeURIComponent(id)}`, { method: 'DELETE' });
    toast(`${member.name} deleted`, 'info');
    await refreshCurrent();
  }

  async function sendWhatsAppReminder(id) {
    const tab = window.open('about:blank', '_blank');
    if (tab) {
      try {
        tab.document.write('<title>WhatsApp</title><p style="font-family:system-ui;padding:24px;color:#333">Opening WhatsApp…</p>');
      } catch {
        /* cross-window write is best effort */
      }
    }
    try {
      const data = await api(`/api/members/${encodeURIComponent(id)}/mark-reminded`, { method: 'POST' });
      if (tab) tab.location.replace(data.whatsapp_url);
      else window.location.href = data.whatsapp_url;
      toast(`WhatsApp reminder ready for ${data.member.name}`);
      await refreshCurrent();
    } catch (error) {
      if (tab) tab.close();
      throw error;
    }
  }

  async function showPass(id) {
    const data = await api(`/api/members/${encodeURIComponent(id)}/pass`);
    const member = data.member;
    openModal({
      title: 'Digital member pass',
      subtitle: member.member_id,
      wide: true,
      bodyHTML: `
        <div class="pass-card">
          <div class="pass-qr"><img src="${data.qr_data_url}" alt="QR code for ${esc(member.name)}" /></div>
          <div class="pass-body">
            <span class="eyebrow">${esc((state.settings && state.settings.gym_name) || 'Gym')} membership</span>
            <h2>${esc(member.name)}</h2>
            <p class="pass-id">${esc(member.member_id)} · ${esc(phonePretty(member.phone))}</p>
            <div class="pass-grid">
              <div><small>Plan</small><strong>${esc(member.plan)}</strong></div>
              <div><small>Valid till</small><strong>${fmtDate(member.expiry_date)}</strong></div>
              <div><small>Status</small><strong>${member.frozen ? 'Frozen' : member.days_left < 0 ? 'Expired' : 'Active'}</strong></div>
              <div><small>PT left</small><strong>${member.pt_enabled ? Number(member.pt_sessions_left) || 0 : '—'}</strong></div>
            </div>
            <p class="hint">Show this QR at the front desk. The pass also opens the self check-in page.</p>
          </div>
        </div>`,
      actionsHTML: `<button class="btn btn-ghost" type="button" id="printPass">Print pass</button>
        <button class="btn btn-ghost" type="button" id="copyPass">${icon('copy', 14)} Copy details</button>
        <a class="btn btn-primary" href="${esc(data.share_url)}" target="_blank" rel="noopener">${icon('send', 14)} Share on WhatsApp</a>`,
      onMount(root) {
        root.querySelector('#copyPass').addEventListener('click', async () => {
          const copied = await copyText(data.share_text);
          toast(copied ? 'Pass details copied' : 'Could not copy', copied ? 'success' : 'error');
        });
        root.querySelector('#printPass').addEventListener('click', () => {
          const win = window.open('', '_blank');
          if (!win) {
            toast('Allow pop-ups to print the pass', 'error');
            return;
          }
          win.document.write(`<!doctype html><html><head><title>${esc(member.name)} — Member Pass</title>
            <style>body{font-family:system-ui,sans-serif;padding:32px;color:#111}h1{margin:0 0 4px}p{margin:2px 0;color:#555}img{width:240px;height:240px;margin:18px 0}strong{color:#111}</style>
            </head><body>
            <h1>${esc(member.name)}</h1>
            <p>${esc(member.member_id)} · ${esc(phonePretty(member.phone))}</p>
            <img src="${data.qr_data_url}" alt="Member QR" />
            <p><strong>${esc(member.plan)}</strong> · valid till ${fmtDate(member.expiry_date)}</p>
            <p>${esc((state.settings && state.settings.gym_name) || 'Gym')}${state.settings && state.settings.gym_address ? ' · ' + esc(state.settings.gym_address) : ''}</p>
            </body></html>`);
          win.document.close();
          win.focus();
          win.print();
        });
      },
    });
  }

  async function toggleFreeze(id, unfreeze) {
    const member = await findMemberById(id);
    if (!unfreeze) {
      const confirmed = await confirmDialog({
        title: 'Freeze membership',
        message: `Pause ${member.name}'s membership from today? Their expiry moves forward by the number of frozen days when you unfreeze.`,
        confirmLabel: 'Freeze membership',
      });
      if (!confirmed) return;
    }
    const data = await api(`/api/members/${encodeURIComponent(id)}/${unfreeze ? 'unfreeze' : 'freeze'}`, { method: 'POST' });
    toast(
      unfreeze
        ? `${member.name} unfrozen · ${data.elapsed_days} day${data.elapsed_days === 1 ? '' : 's'} added · valid till ${fmtDate(data.member.expiry_date)}`
        : `${member.name} frozen from today`,
    );
    await refreshCurrent();
  }

  async function usePtSession(id) {
    const member = await findMemberById(id);
    const data = await api(`/api/members/${encodeURIComponent(id)}/pt-session`, { method: 'POST' });
    toast(`PT session used by ${member.name} · ${data.member.pt_sessions_left} left`);
    await refreshCurrent();
  }

  /* ---------- registration ---------- */
  function renderRegister() {
    ensureSettings().catch(() => {});
    const today = state.today || todayInIST();
    const prefill = state.prefill;
    const planOptions = Object.keys(PLAN_MONTHS)
      .map((plan) => `<option value="${esc(plan)}"${prefill && prefill.interest_plan === plan ? ' selected' : ''}>${esc(plan)}</option>`)
      .join('');
    const goalOptions = ['', ...GOALS]
      .map((goal) => `<option value="${esc(goal)}">${esc(goal || 'Select a goal (optional)')}</option>`)
      .join('');

    view.innerHTML = `
      <div class="split">
        <section class="card">
          <div class="card-head">
            <div><h2>${prefill ? 'Convert enquiry to member' : 'New member'}</h2><p>${prefill ? `Enquiry from ${esc(prefill.name)} — confirm the plan and fee.` : 'Registration takes under a minute.'}</p></div>
            <span class="chip">Dates in IST</span>
          </div>
          <form id="registerForm" class="form-stack" novalidate>
            <label class="field">
              <span>Full name <em>*</em></span>
              <input name="name" required maxlength="80" placeholder="e.g. Rahul Sharma" autocomplete="name" value="${prefill ? esc(prefill.name) : ''}" />
            </label>
            <label class="field">
              <span>WhatsApp number <em>*</em></span>
              <div class="phone-input">
                <span>+91</span>
                <input name="phone" required inputmode="numeric" placeholder="98765 43210" autocomplete="tel" value="${prefill ? esc(String(prefill.phone || '').replace(/^91/, '')) : ''}" />
              </div>
              <small>Saved as 91XXXXXXXXXX. Used for welcome and renewal messages.</small>
            </label>
            <label class="field">
              <span>Fitness goal</span>
              <select name="goal">${goalOptions}</select>
            </label>
            <div class="form-grid">
              <label class="field">
                <span>Plan <em>*</em></span>
                <select name="plan">${planOptions}</select>
              </label>
              <label class="field">
                <span>Fee (₹) <em>*</em></span>
                <input name="fee" type="number" min="0" step="1" required placeholder="1200" inputmode="decimal" />
              </label>
            </div>
            <label class="field">
              <span>Start date <em>*</em></span>
              <input name="start_date" type="date" value="${esc(today)}" required />
              <small>Defaults to today in Asia/Kolkata.</small>
            </label>
            <label class="check">
              <input type="checkbox" name="pt_enabled" />
              <span>Add personal training</span>
            </label>
            <div class="form-grid" id="ptFields" hidden>
              <label class="field"><span>Trainer name</span><input name="pt_trainer" maxlength="80" placeholder="e.g. Coach Vikram" /></label>
              <label class="field"><span>Total PT sessions</span><input name="pt_sessions_left" type="number" min="1" step="1" value="10" /></label>
            </div>
            <label class="check">
              <input type="checkbox" name="whatsapp_opt_in" checked />
              <span>Member agrees to receive membership &amp; renewal updates on WhatsApp</span>
            </label>
            <div class="form-error" id="registerError" hidden></div>
            <button class="btn btn-primary btn-block" type="submit">Register member</button>
          </form>
        </section>

        <aside class="stack">
          <div class="card preview">
            <span class="eyebrow">Live membership preview</span>
            <div class="preview-id">Member ID is generated on save</div>
            <div class="preview-range">
              <div><small>Start</small><strong id="previewStart">—</strong></div>
              <span class="arrow">→</span>
              <div><small>Expires</small><strong id="previewExpiry">—</strong></div>
            </div>
            <div class="preview-meta"><span id="previewPlan">Monthly · 1 month</span><span id="previewFee">₹0</span></div>
            <p class="hint">Expiry uses month-end clamping: 31 Jan + 1 month = 28 Feb (29 Feb in a leap year).</p>
          </div>

          <div class="card">
            <div class="card-head">
              <div><h2>Bulk import</h2><p>Bring your paper register into the app.</p></div>
            </div>
            <div class="form-stack">
              <label class="file-drop" for="csvFile">
                ${icon('download', 20)}
                <strong>Choose a CSV file</strong>
                <span>or paste rows below</span>
                <input type="file" id="csvFile" accept=".csv,text/csv" hidden />
              </label>
              <textarea id="csvText" class="textarea" rows="5" placeholder="name,phone,goal,plan,fee,start_date,payment_status&#10;Rahul Sharma,9876543210,Weight Loss,Monthly,1200,2026-12-01,Paid"></textarea>
              <button class="btn btn-ghost btn-block" id="importBtn" type="button">Import members</button>
              <p class="hint">Columns: <code>name, phone, goal, plan, fee, start_date, payment_status</code>. Existing phone numbers are updated instead of duplicated.</p>
              <div id="importResult" class="import-result" hidden></div>
            </div>
          </div>
        </aside>
      </div>`;

    const form = document.getElementById('registerForm');
    const planSelect = form.querySelector('[name="plan"]');
    const startInput = form.querySelector('[name="start_date"]');
    const feeInput = form.querySelector('[name="fee"]');
    const errorBox = document.getElementById('registerError');
    const ptToggle = form.querySelector('[name="pt_enabled"]');
    const ptFields = document.getElementById('ptFields');

    ptToggle.addEventListener('change', () => {
      ptFields.hidden = !ptToggle.checked;
    });

    function updatePreview() {
      const start = startInput.value || state.today || todayInIST();
      const plan = planSelect.value;
      const months = PLAN_MONTHS[plan] || 1;
      document.getElementById('previewStart').textContent = fmtDate(start);
      document.getElementById('previewExpiry').textContent = fmtDate(addMonths(start, months));
      document.getElementById('previewPlan').textContent = `${plan} · ${months} month${months === 1 ? '' : 's'}`;
      document.getElementById('previewFee').textContent = inr(Number(feeInput.value) || 0);
    }

    planSelect.addEventListener('change', updatePreview);
    startInput.addEventListener('input', updatePreview);
    feeInput.addEventListener('input', updatePreview);
    updatePreview();

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submitBtn = form.querySelector('button[type="submit"]');
      errorBox.hidden = true;
      const data = new FormData(form);
      const body = {
        name: String(data.get('name') || ''),
        phone: String(data.get('phone') || ''),
        goal: String(data.get('goal') || ''),
        plan: String(data.get('plan') || 'Monthly'),
        fee: String(data.get('fee') || ''),
        start_date: String(data.get('start_date') || ''),
        pt_enabled: data.get('pt_enabled') === 'on',
        pt_trainer: String(data.get('pt_trainer') || ''),
        pt_sessions_left: String(data.get('pt_sessions_left') || ''),
        whatsapp_opt_in: data.get('whatsapp_opt_in') === 'on',
      };
      setBusy(submitBtn, true, 'Registering…');
      try {
        const result = await api('/api/members', { method: 'POST', body });
        const enquiry = state.prefill;
        state.prefill = null;
        if (enquiry && enquiry.enquiry_id) {
          try {
            await api(`/api/enquiries/${encodeURIComponent(enquiry.enquiry_id)}/convert`, { method: 'POST' });
          } catch {
            /* the member is saved even if the enquiry update fails */
          }
        }
        await showRegistrationSuccess(result);
      } catch (error) {
        errorBox.textContent = error.message;
        errorBox.hidden = false;
        setBusy(submitBtn, false);
      }
    });

    const csvFile = document.getElementById('csvFile');
    csvFile.addEventListener('change', () => {
      const file = csvFile.files && csvFile.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        document.getElementById('csvText').value = String(reader.result || '');
        toast(`${file.name} loaded. Review the rows, then import.`, 'info');
      };
      reader.onerror = () => toast('Could not read that file', 'error');
      reader.readAsText(file);
    });

    document.getElementById('importBtn').addEventListener('click', importCsv);
  }

  async function showRegistrationSuccess(result) {
    const member = result.member;
    let pass = null;
    try {
      pass = await api(`/api/members/${encodeURIComponent(member.member_id)}/pass`);
    } catch {
      pass = null;
    }

    view.innerHTML = `
      <section class="card" style="max-width:760px">
        <div class="card-head">
          <div>
            <span class="eyebrow">${result.updated ? 'Existing member updated' : 'Member registered'}</span>
            <h2>${esc(member.name)} is on the floor</h2>
            <p>${result.updated ? 'This number was already on the register, so the details were updated instead of creating a duplicate.' : 'The membership is saved and ready for renewals and check-ins.'}</p>
          </div>
          <span class="badge ${member.payment_status === 'Paid' ? 'ok' : 'warn'}">${esc(member.payment_status)}</span>
        </div>

        <div class="success-pass">
          ${pass ? `<div class="qr-box"><img src="${pass.qr_data_url}" alt="Member pass QR" /></div>` : ''}
          <div class="mini-grid" style="flex:1;margin:0">
            <div class="mini"><small>Member ID</small><strong style="font-family:var(--mono);font-size:13px">${esc(member.member_id)}</strong></div>
            <div class="mini"><small>Plan</small><strong style="font-size:15px">${esc(member.plan)}</strong></div>
            <div class="mini"><small>Expires</small><strong style="font-size:15px">${fmtDate(member.expiry_date)}</strong></div>
            <div class="mini"><small>Fee</small><strong style="font-size:15px">${inr(member.fee)}</strong></div>
          </div>
        </div>

        <ul class="detail-list">
          <li><span>WhatsApp</span><strong>${esc(phonePretty(member.phone))}</strong></li>
          <li><span>Fitness goal</span><strong>${member.goal ? esc(member.goal) : 'Not set'}</strong></li>
          <li><span>PT</span><strong>${member.pt_enabled ? `${esc(member.pt_trainer || 'Trainer')} · ${Number(member.pt_sessions_left) || 0} sessions` : 'Not included'}</strong></li>
          <li><span>Reminders</span><strong>${member.whatsapp_opt_in ? 'WhatsApp opted in' : 'Opted out'}</strong></li>
          <li><span>Payment</span><strong>${esc(member.payment_status)}</strong></li>
        </ul>

        <div class="btn-row">
          <a class="btn btn-primary" href="${esc(member.welcome_url)}" target="_blank" rel="noopener">Send welcome &amp; pass on WhatsApp</a>
          <a class="btn btn-ghost" href="/payments" data-route="/payments">Collect fee</a>
          <button class="btn btn-ghost" type="button" id="registerAnother">Register another</button>
          <button class="btn btn-ghost" type="button" id="goDashboard">Dashboard</button>
        </div>
        ${member.payment_status === 'Pending' ? '<p class="hint">Payment is pending. Collect it here or from the dashboard.</p>' : ''}
      </section>`;

    document.getElementById('registerAnother').addEventListener('click', renderRegister);
    document.getElementById('goDashboard').addEventListener('click', () => navigate('/'));
    toast(result.updated ? `${member.name} updated` : `${member.name} registered`);
  }

  async function importCsv() {
    const textarea = document.getElementById('csvText');
    const button = document.getElementById('importBtn');
    const resultBox = document.getElementById('importResult');
    const csv = textarea.value.trim();
    if (!csv) {
      toast('Paste CSV rows or choose a file first', 'error');
      return;
    }

    setBusy(button, true, 'Importing…');
    try {
      const data = await api('/api/members/import', { method: 'POST', body: { csv } });
      resultBox.hidden = false;
      resultBox.innerHTML = `<strong>${data.created} created · ${data.updated} updated${data.skipped ? ` · ${data.skipped} skipped` : ''}</strong>
        <div class="hint">${data.total_rows} row${data.total_rows === 1 ? '' : 's'} processed.</div>
        ${data.errors && data.errors.length ? `<ul>${data.errors.map((row) => `<li>Line ${row.line}: ${esc(row.error)}</li>`).join('')}</ul>` : ''}
        ${data.errors_truncated ? '<p class="hint">Showing the first 50 row errors.</p>' : ''}`;
      toast(`Import finished: ${data.created} created, ${data.updated} updated`);
      if (data.created || data.updated) textarea.value = '';
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setBusy(button, false);
    }
  }

  /* ---------- check-in kiosk ---------- */
  function checkinResultHTML(data) {
    const member = data.member;
    const tone = data.status === 'Allowed' ? 'ok' : data.status === 'PendingFee' ? 'warn' : 'danger';
    const headline =
      data.status === 'Allowed'
        ? 'Check-in allowed'
        : data.status === 'PendingFee'
          ? 'Check-in allowed · fee pending'
          : 'Membership expired';
    const note =
      data.status === 'Allowed'
        ? `${daysText(data.days_left)} on the membership.`
        : data.status === 'PendingFee'
          ? 'Let the member train today, then collect the pending fee at the desk.'
          : `Expired on ${fmtDate(member.expiry_date)}. Collect the renewal now.`;

    return `<div class="checkin-result ${tone}">
      <span class="checkin-flag">${data.status === 'Allowed' ? '✓' : data.status === 'PendingFee' ? '!' : '✕'} ${esc(headline)}</span>
      <h2>${esc(member.name)}</h2>
      <p class="hint">${esc(member.member_id)} · ${esc(phonePretty(member.phone))}</p>
      <div class="checkin-facts">
        <div><small>Validity</small><strong>${fmtDate(member.expiry_date)}</strong></div>
        <div><small>Days left</small><strong>${data.days_left}</strong></div>
        <div><small>Plan</small><strong>${esc(member.plan)}</strong></div>
        <div><small>Payment</small><strong>${esc(member.payment_status)}</strong></div>
        <div><small>PT left</small><strong>${member.pt_enabled ? Number(member.pt_sessions_left) || 0 : '—'}</strong></div>
      </div>
      <p class="hint">${esc(note)} Checked in at ${esc(data.time)} IST.</p>
      <div class="btn-row">
        <button class="btn btn-primary" type="button" data-action="collect" data-id="${esc(member.member_id)}">Collect fee</button>
        <button class="btn btn-ghost" type="button" data-action="pass" data-id="${esc(member.member_id)}">Member pass</button>
      </div>
    </div>`;
  }

  async function renderCheckin() {
    const [recent, qr] = await Promise.all([api('/api/checkins'), api('/api/checkin-qr')]);
    setToday(recent.today);

    view.innerHTML = `
      <div class="split-wide">
        <section class="card kiosk-card">
          <div class="card-head">
            <div><h2>Front-desk check-in</h2><p>Enter the member's 10-digit phone number or GYM-ID.</p></div>
            <span class="chip">${fmtDate(recent.today)}</span>
          </div>
          <form id="checkinForm" class="kiosk-form" novalidate>
            <label class="field">
              <span>Phone number or member ID</span>
              <input id="checkinInput" class="kiosk-input" name="identifier" inputmode="numeric" autocomplete="off" placeholder="98765 43210 or GYM-482910" value="${esc(state.checkinPrefill)}" />
            </label>
            <button class="btn btn-primary kiosk-btn" type="submit">Check in</button>
          </form>
          <div id="checkinResult" class="checkin-result-wrap">
            <p class="hint">The result appears here in green (allowed), amber (fee pending) or red (expired).</p>
          </div>
        </section>

        <aside class="stack">
          <section class="card">
            <div class="card-head">
              <div><h2>Self check-in QR</h2><p>Print this and keep it at the entrance.</p></div>
              <span class="badge plain">${icon('qr', 14)} Kiosk</span>
            </div>
            <div class="kiosk-qr">
              <div class="qr-box"><img src="${qr.qr_data_url}" alt="QR code that opens the check-in page" /></div>
              <div class="upi-copy">
                <strong>${esc(qr.url)}</strong>
                <span>Members can also scan this to reach the check-in page.</span>
              </div>
            </div>
            <button class="btn btn-ghost btn-block" type="button" id="printKioskQr" style="margin-top:12px">Print QR poster</button>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h2>Today's check-ins</h2><p>${recent.count} recorded · ${recent.allowed} allowed.</p></div>
            </div>
            <div id="recentCheckins">${recentListHTML(recent.checkins)}</div>
          </section>
        </aside>
      </div>`;

    const form = document.getElementById('checkinForm');
    const input = document.getElementById('checkinInput');
    const resultBox = document.getElementById('checkinResult');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const identifier = input.value.trim();
      if (!identifier) {
        toast('Enter a phone number or GYM-ID', 'error');
        return;
      }
      const button = form.querySelector('button[type="submit"]');
      setBusy(button, true, 'Checking…');
      try {
        const data = await api('/api/checkin', { method: 'POST', body: { identifier } });
        resultBox.innerHTML = checkinResultHTML(data);
        state.checkinPrefill = '';
        input.value = '';
        input.focus();
        await refreshRecentCheckins();
      } catch (error) {
        resultBox.innerHTML = `<div class="checkin-result danger"><span class="checkin-flag">✕ Not checked in</span><h2>${esc(error.message)}</h2><p class="hint">Check the number or register the member first.</p><div class="btn-row"><a class="btn btn-ghost" href="/register" data-route="/register">Register member</a></div></div>`;
        input.select();
      } finally {
        setBusy(button, false);
      }
    });

    document.getElementById('printKioskQr').addEventListener('click', () => {
      const win = window.open('', '_blank');
      if (!win) {
        toast('Allow pop-ups to print the QR', 'error');
        return;
      }
      win.document.write(`<!doctype html><html><head><title>Check-in QR</title>
        <style>body{font-family:system-ui,sans-serif;text-align:center;padding:40px}h1{font-size:26px;margin:0 0 6px}p{color:#555}img{width:320px;height:320px;margin:20px 0}</style>
        </head><body><h1>${esc((state.settings && state.settings.gym_name) || 'Gym')} check-in</h1>
        <p>Scan to check in</p><img src="${qr.qr_data_url}" alt="Check-in QR" /><p>${esc(qr.url)}</p></body></html>`);
      win.document.close();
      win.focus();
      win.print();
    });
  }

  function recentListHTML(checkins) {
    if (!checkins.length) return '<p class="hint">No check-ins yet today.</p>';
    return `<div class="recent-list">${checkins
      .map(
        (entry) => `<div class="recent-item">
          <div><strong>${esc(entry.member_name)}</strong><small>${esc(entry.member_id)} · ${esc(entry.time_ist)}</small></div>
          <span class="badge ${entry.status === 'Allowed' ? 'ok' : entry.status === 'PendingFee' ? 'warn' : 'danger'}">${esc(entry.status)}</span>
        </div>`,
      )
      .join('')}</div>`;
  }

  async function refreshRecentCheckins() {
    const box = document.getElementById('recentCheckins');
    if (!box) return;
    try {
      const recent = await api('/api/checkins');
      box.innerHTML = recentListHTML(recent.checkins);
      const head = box.closest('.card').querySelector('.card-head p');
      if (head) head.textContent = `${recent.count} recorded · ${recent.allowed} allowed.`;
    } catch {
      /* keep the existing list */
    }
  }

  /* ---------- enquiries ---------- */
  const ENQUIRY_FILTERS = [
    { key: 'due', label: 'Due today' },
    { key: 'trial', label: 'Trial scheduled' },
    { key: 'open', label: 'All open' },
    { key: 'converted', label: 'Converted' },
    { key: 'all', label: 'All' },
  ];

  function enquiryMatches(enquiry, filter, today) {
    const open = !['Converted', 'Lost'].includes(enquiry.status);
    if (filter === 'due') return open && enquiry.followup_date === today;
    if (filter === 'trial') return open && enquiry.trial_date && enquiry.trial_date >= today;
    if (filter === 'open') return open;
    if (filter === 'converted') return enquiry.status === 'Converted';
    return true;
  }

  function statusBadge(status) {
    const tone = status === 'Converted' ? 'ok' : status === 'Lost' ? 'danger' : status === 'New' ? 'info' : 'warn';
    return `<span class="badge ${tone}">${esc(status)}</span>`;
  }

  async function renderEnquiries() {
    const data = await api('/api/enquiries');
    setToday(data.today);
    const rows = data.enquiries.filter((enquiry) => enquiryMatches(enquiry, state.enquiryFilter, data.today));

    view.innerHTML = `
      <section class="card">
        <div class="card-head">
          <div><h2>Walk-in &amp; trial pipeline</h2><p>Follow up on time and convert more trials.</p></div>
          <div class="head-actions">
            <button class="btn btn-primary" type="button" id="addEnquiry">${icon('plus', 15)} Add enquiry</button>
          </div>
        </div>
        <div class="toolbar">
          <div class="pills" id="enquiryPills">
            ${ENQUIRY_FILTERS.map(
              (filter) =>
                `<button class="pill${state.enquiryFilter === filter.key ? ' active' : ''}" type="button" data-enquiry-filter="${filter.key}">${esc(filter.label)}<span class="pill-count">${
                  filter.key === 'due'
                    ? data.counts.due_today
                    : filter.key === 'trial'
                      ? data.counts.trial_scheduled
                      : filter.key === 'open'
                        ? data.counts.open
                        : filter.key === 'converted'
                          ? data.counts.converted
                          : data.counts.all
                }</span></button>`,
            ).join('')}
          </div>
        </div>

        ${
          rows.length
            ? `<div class="table-wrap">
                <table class="table">
                  <thead><tr><th>Enquiry</th><th>Interest</th><th>Trial</th><th>Follow-up</th><th>Status</th><th style="text-align:right">Actions</th></tr></thead>
                  <tbody>${rows
                    .map(
                      (enquiry) => `<tr>
                        <td data-label="Enquiry">
                          <div class="member-cell">
                            <span class="avatar">${esc(initials(enquiry.name))}</span>
                            <div><strong>${esc(enquiry.name)}</strong><small>${esc(enquiry.phone)} · ${esc(enquiry.source)}</small></div>
                          </div>
                          ${enquiry.notes ? `<small class="enquiry-note">${esc(enquiry.notes)}</small>` : ''}
                        </td>
                        <td data-label="Interest">${enquiry.interest_plan ? `<span class="plan-tag">${esc(enquiry.interest_plan)}</span>` : '—'}</td>
                        <td data-label="Trial">${enquiry.trial_date ? `<strong>${fmtShort(enquiry.trial_date)}</strong>` : '—'}</td>
                        <td data-label="Follow-up">${enquiry.followup_date ? `<strong${enquiry.followup_date === data.today ? ' style="color:var(--warn)"' : ''}>${fmtShort(enquiry.followup_date)}</strong>` : '—'}</td>
                        <td data-label="Status">${statusBadge(enquiry.status)}</td>
                        <td data-label="Actions" class="cell-actions">
                          <a class="btn btn-ghost" href="${esc(enquiry.whatsapp_url)}" target="_blank" rel="noopener">Follow-up</a>
                          ${enquiry.status !== 'Converted' ? `<button class="btn btn-primary" type="button" data-action="convert-enquiry" data-id="${esc(enquiry.enquiry_id)}">Convert</button>` : ''}
                          <button class="btn btn-ghost" type="button" data-action="edit-enquiry" data-id="${esc(enquiry.enquiry_id)}">Edit</button>
                          <button class="btn btn-danger" type="button" data-action="delete-enquiry" data-id="${esc(enquiry.enquiry_id)}">Delete</button>
                        </td>
                      </tr>`,
                    )
                    .join('')}</tbody>
                </table>
              </div>`
            : emptyState(
                state.enquiryFilter === 'due' ? 'No follow-ups due today' : 'No enquiries in this view',
                'Add walk-ins, Instagram and referral leads here so no trial is forgotten.',
                '<button class="btn btn-primary" type="button" id="addEnquiryEmpty">Add enquiry</button>',
              )
        }
      </section>`;

    const openAdd = () => enquiryModal(null);
    const addBtn = document.getElementById('addEnquiry');
    if (addBtn) addBtn.addEventListener('click', openAdd);
    const addEmpty = document.getElementById('addEnquiryEmpty');
    if (addEmpty) addEmpty.addEventListener('click', openAdd);

    const pills = document.getElementById('enquiryPills');
    pills.addEventListener('click', (event) => {
      const button = event.target.closest('[data-enquiry-filter]');
      if (!button) return;
      state.enquiryFilter = button.dataset.enquiryFilter;
      renderEnquiries();
    });

    state._enquiries = data.enquiries;
  }

  function enquiryModal(enquiry) {
    const editing = Boolean(enquiry);
    const sourceOptions = ['Walk-in', 'Instagram', 'Referral']
      .map((source) => `<option value="${source}"${(enquiry ? enquiry.source : 'Walk-in') === source ? ' selected' : ''}>${source}</option>`)
      .join('');
    const statusOptions = ['New', 'Trial Done', 'Follow-up', 'Converted', 'Lost']
      .map((status) => `<option value="${status}"${(enquiry ? enquiry.status : 'New') === status ? ' selected' : ''}>${status}</option>`)
      .join('');
    const planOptions = ['', ...Object.keys(PLAN_MONTHS)]
      .map((plan) => `<option value="${esc(plan)}"${(enquiry ? enquiry.interest_plan : '') === plan ? ' selected' : ''}>${esc(plan || 'Plan not decided')}</option>`)
      .join('');

    openModal({
      title: editing ? 'Edit enquiry' : 'New enquiry',
      subtitle: editing ? enquiry.enquiry_id : 'Walk-in, Instagram lead or referral',
      wide: true,
      bodyHTML: `<form id="enquiryForm" class="form-stack" novalidate>
        <div class="form-grid">
          <label class="field"><span>Name <em>*</em></span><input name="name" value="${esc(enquiry ? enquiry.name : '')}" required maxlength="80" /></label>
          <label class="field"><span>WhatsApp number <em>*</em></span><input name="phone" value="${esc(enquiry ? enquiry.phone : '')}" required inputmode="numeric" placeholder="98765 43210" /></label>
        </div>
        <div class="form-grid">
          <label class="field"><span>Interested plan</span><select name="interest_plan">${planOptions}</select></label>
          <label class="field"><span>Source</span><select name="source">${sourceOptions}</select></label>
        </div>
        <div class="form-grid">
          <label class="field"><span>Trial date</span><input name="trial_date" type="date" value="${esc(enquiry ? enquiry.trial_date : '')}" /></label>
          <label class="field"><span>Next follow-up</span><input name="followup_date" type="date" value="${esc(enquiry ? enquiry.followup_date : '')}" /></label>
        </div>
        <label class="field"><span>Status</span><select name="status">${statusOptions}</select></label>
        <label class="field"><span>Notes</span><textarea name="notes" rows="3" maxlength="500" placeholder="Budget, preferred timing, trial feedback…">${esc(enquiry ? enquiry.notes : '')}</textarea></label>
        <div class="form-error" id="enquiryError" hidden></div>
      </form>`,
      actionsHTML: `<button class="btn btn-ghost" type="button" data-modal-close>Cancel</button>
        <button class="btn btn-primary" type="button" id="enquirySave">${editing ? 'Save changes' : 'Add enquiry'}</button>`,
      onMount(root) {
        root.querySelector('#enquirySave').addEventListener('click', async (event) => {
          const button = event.currentTarget;
          const form = root.querySelector('#enquiryForm');
          const errorBox = root.querySelector('#enquiryError');
          const data = new FormData(form);
          const body = {
            name: String(data.get('name') || ''),
            phone: String(data.get('phone') || ''),
            interest_plan: String(data.get('interest_plan') || ''),
            source: String(data.get('source') || 'Walk-in'),
            trial_date: String(data.get('trial_date') || ''),
            followup_date: String(data.get('followup_date') || ''),
            status: String(data.get('status') || 'New'),
            notes: String(data.get('notes') || ''),
          };
          errorBox.hidden = true;
          setBusy(button, true, 'Saving…');
          try {
            await api(editing ? `/api/enquiries/${encodeURIComponent(enquiry.enquiry_id)}` : '/api/enquiries', {
              method: editing ? 'PUT' : 'POST',
              body,
            });
            closeModal();
            toast(editing ? 'Enquiry updated' : 'Enquiry added');
            await renderEnquiries();
          } catch (error) {
            setBusy(button, false);
            errorBox.textContent = error.message;
            errorBox.hidden = false;
          }
        });
      },
    });
  }

  async function convertEnquiry(id) {
    const enquiry = (state._enquiries || []).find((item) => item.enquiry_id === id);
    if (!enquiry) return;
    state.prefill = enquiry;
    navigate('/register');
    toast(`Fill the plan and fee to convert ${enquiry.name}`, 'info');
  }

  async function deleteEnquiry(id) {
    const confirmed = await confirmDialog({
      title: 'Delete enquiry',
      message: 'Remove this enquiry from the pipeline? This cannot be undone.',
      confirmLabel: 'Delete enquiry',
      danger: true,
    });
    if (!confirmed) return;
    await api(`/api/enquiries/${encodeURIComponent(id)}`, { method: 'DELETE' });
    toast('Enquiry deleted', 'info');
    await renderEnquiries();
  }

  /* ---------- reminders ---------- */
  function reminderCard(member) {
    const days = member.days_left;
    const label = days === 0 ? 'Expires today' : days > 0 ? `${days} day${days === 1 ? '' : 's'} left` : `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} overdue`;
    return `<article class="reminder-item">
      <div class="member-cell">
        <span class="avatar">${esc(initials(member.name))}</span>
        <div><strong>${esc(member.name)}</strong><small>${esc(member.member_id)} · ${esc(phonePretty(member.phone))}</small></div>
      </div>
      <div class="reminder-meta">
        <span class="badge ${days <= 0 ? 'danger' : 'warn'}">${esc(label)}</span>
        <small>${fmtDate(member.expiry_date)} · ${esc(member.plan)}</small>
      </div>
      <button class="btn btn-primary" type="button" data-action="remind" data-id="${esc(member.member_id)}">Send WhatsApp reminder</button>
    </article>`;
  }

  async function renderReminders() {
    const data = await api(`/api/reminders?grace=${state.remindersGrace ? 1 : 0}`);
    setToday(data.today);
    const automation = data.automation;

    view.innerHTML = `
      <div class="split-wide">
        <section class="card">
          <div class="card-head">
            <div><h2>Due for renewal</h2><p>Opted-in members expiring ${state.remindersGrace ? '3 days ago to 3 days ahead' : 'today or within the next 3 days'}.</p></div>
            <span class="count-badge">${data.due_count}</span>
          </div>
          <label class="check grace-toggle">
            <input type="checkbox" id="graceToggle"${state.remindersGrace ? ' checked' : ''} />
            <span>Include 3-day grace nudge for members who just expired</span>
          </label>
          ${
            data.due_count
              ? `<div class="reminder-list">${data.due.map(reminderCard).join('')}</div>`
              : emptyState(
                  'Nothing due right now',
                  'No opted-in member is expiring in this window — or everyone due has already been reminded today.',
                  '<a class="btn btn-ghost" href="/register" data-route="/register">Register a member</a>',
                )
          }
        </section>

        <aside class="stack">
          <section class="card">
            <div class="card-head">
              <div><h2>Automation</h2><p>Daily check at ${esc(automation.run_at)}.</p></div>
              <span class="badge ${automation.configured ? 'ok' : 'warn'}">${automation.configured ? 'Cloud API ready' : '1-click mode'}</span>
            </div>
            <ul class="detail-list">
              <li><span>WhatsApp Cloud API</span><strong>${automation.configured ? 'Configured' : 'Not configured'}</strong></li>
              <li><span>Template</span><strong>${automation.template_name ? esc(automation.template_name) : '—'}</strong></li>
              <li><span>Next scheduled run</span><strong>${esc(automation.run_at)}</strong></li>
              <li><span>Last automated run</span><strong>${automation.last_run ? fmtDate(automation.last_run) : 'Never'}</strong></li>
              <li><span>Opted-in members</span><strong>${data.opted_in_count}</strong></li>
              <li><span>Reminded today</span><strong>${data.reminded_today}</strong></li>
            </ul>
            <button class="btn btn-primary btn-block" type="button" id="runAutomation"${automation.configured ? '' : ' disabled'}>Run automated check now</button>
            <p class="hint" style="margin-top:10px">${
              automation.configured
                ? 'Sends the approved template to each due member and stores every API result in the activity log.'
                : 'Add WhatsApp Cloud API credentials in <a href="/settings" data-route="/settings">Settings</a> to enable automated sending. The buttons on the left need no setup.'
            }</p>
          </section>

          <section class="card">
            <div class="card-head"><div><h2>How reminders work</h2><p>No member is messaged twice in a day.</p></div></div>
            <ul class="detail-list">
              <li><span>1-click WhatsApp</span><strong>Opens wa.me</strong></li>
              <li><span>Window</span><strong>0–3 days before expiry</strong></li>
              <li><span>Grace nudge</span><strong>Optional 3 days</strong></li>
              <li><span>Opt-in required</span><strong>Yes</strong></li>
              <li><span>Duplicate guard</span><strong>Last reminder date</strong></li>
            </ul>
            <p class="hint">The one-click button marks today's reminder the moment WhatsApp opens, so the same member drops out of the queue until tomorrow.</p>
          </section>
        </aside>
      </div>`;

    document.getElementById('graceToggle').addEventListener('change', (event) => {
      state.remindersGrace = event.target.checked;
      renderReminders();
    });

    const runBtn = document.getElementById('runAutomation');
    if (runBtn && !runBtn.disabled) {
      runBtn.addEventListener('click', async () => {
        setBusy(runBtn, true, 'Sending…');
        try {
          const result = await api('/api/reminders/run', { method: 'POST' });
          await refreshCurrent();
          if (result.failed > 0) {
            openModal({
              title: 'Automated check finished',
              subtitle: `${result.sent} sent · ${result.failed} failed`,
              bodyHTML: `<ul class="detail-list">${result.results
                .map(
                  (row) =>
                    `<li><span>${esc(row.name)}</span><strong style="color:${row.ok ? 'var(--ok)' : 'var(--danger)'}">${row.ok ? 'Sent' : esc(row.error || 'Failed')}</strong></li>`,
                )
                .join('')}</ul><p class="hint">Full details are in the activity log under Settings.</p>`,
              actionsHTML: '<button class="btn btn-primary" type="button" data-modal-close>Close</button>',
            });
          } else {
            toast(result.sent ? `${result.sent} reminder${result.sent === 1 ? '' : 's'} sent` : 'No due reminders to send', result.sent ? 'success' : 'info');
          }
        } catch (error) {
          toast(error.message, 'error');
          setBusy(runBtn, false);
        }
      });
    }
  }

  /* ---------- payments ---------- */
  function paymentRow(payment) {
    return `<tr>
      <td data-label="Paid on"><strong>${fmtDate(payment.date)}</strong></td>
      <td data-label="Member">
        <div class="member-cell">
          <span class="avatar">${esc(initials(payment.member_name))}</span>
          <div><strong>${esc(payment.member_name)}</strong><small>${esc(payment.member_id)}</small></div>
        </div>
      </td>
      <td data-label="Amount" class="num">${inr(payment.amount)}</td>
      <td data-label="Mode"><span class="badge plain">${esc(payment.mode)}</span><small>${esc(payment.type || 'Membership')}</small></td>
      <td data-label="Reference"><code>${esc(payment.ref || '—')}</code></td>
      <td data-label="Valid till">${payment.type === 'PT' ? '—' : fmtDate(payment.new_expiry)}</td>
    </tr>`;
  }

  async function renderPayments() {
    const results = await Promise.all([api('/api/payments'), api('/api/dashboard'), ensureSettings()]);
    const data = results[0];
    const dashboard = results[1];
    const settings = results[2];
    state.dashboard = dashboard;
    setToday(data.today);
    const upiId = settings.gym_upi_id || '';
    const members = dashboard.members;
    let selected = null;
    let mode = 'Cash';
    let type = 'Membership';
    let qrTimer = null;

    view.innerHTML = `
      <div class="grid-pay">
        <section class="card">
          <div class="card-head">
            <div><h2>Collect payment</h2><p>Renew a membership or record a PT pack.</p></div>
            <span class="chip">${fmtDate(data.today)}</span>
          </div>

          <div class="field">
            <span>Find member</span>
            <div class="combo">
              <input id="payMemberSearch" class="input" placeholder="Search name, phone or GYM-ID" autocomplete="off" />
              <div id="payMemberResults" class="combo-list" hidden></div>
            </div>
          </div>
          <div id="payMemberCard"></div>

          <form id="payForm" class="form-stack" style="margin-top:14px" novalidate>
            <div class="field">
              <span>Payment for</span>
              <div class="segmented" id="payType" role="group" aria-label="Payment type">
                <button type="button" class="seg active" data-type="Membership">Membership</button>
                <button type="button" class="seg" data-type="PT">Personal training</button>
              </div>
            </div>
            <label class="field"><span>Amount (₹)</span><input id="payAmount" type="number" min="1" step="1" placeholder="1200" required /></label>
            <div class="field">
              <span>Mode</span>
              <div class="segmented" id="payMethod" role="group" aria-label="Payment mode">
                <button type="button" class="seg active" data-method="Cash">Cash</button>
                <button type="button" class="seg" data-method="UPI">UPI</button>
              </div>
            </div>
            <div class="upi-panel" id="payUpi" hidden>
              ${
                upiId
                  ? `<div class="upi-grid">
                      <div class="qr-box" id="payQr"><span>Enter an amount to generate the QR</span></div>
                      <div class="upi-copy"><strong>${esc(upiId)}</strong><span>Scan with any UPI app</span><small>Show this to the member, then confirm once paid.</small></div>
                    </div>`
                  : `<p class="hint">Add a <strong>UPI ID</strong> in <a href="/settings" data-route="/settings">Settings</a> to display a scannable QR for the member.</p>`
              }
            </div>
            <div class="form-error" id="payError" hidden></div>
            <button class="btn btn-primary btn-block" type="submit" id="paySubmit" disabled>Confirm payment</button>
            <p class="hint" id="payHint">Search and select a member to continue.</p>
          </form>
        </section>

        <section class="card">
          <div class="card-head">
            <div><h2>Payment ledger</h2><p>Every cash, UPI and Razorpay collection.</p></div>
            <div class="head-actions">
              <a class="btn btn-ghost btn-sm" href="/api/payments/export.csv">Export CSV</a>
              <span class="count-badge">${data.summary.total_count}</span>
            </div>
          </div>
          <div class="mini-grid">
            <div class="mini"><small>Today</small><strong>${inr(data.summary.today_total)}</strong></div>
            <div class="mini"><small>This month</small><strong>${inr(data.summary.month_total)}</strong></div>
            <div class="mini"><small>Lifetime</small><strong>${inr(data.summary.total_amount)}</strong></div>
            <div class="mini"><small>Payments</small><strong>${data.summary.total_count}</strong></div>
          </div>
          ${
            data.payments.length
              ? `<div class="table-wrap">
                  <table class="table">
                    <thead><tr><th>Paid on</th><th>Member</th><th>Amount</th><th>Mode</th><th>Reference</th><th>Valid till</th></tr></thead>
                    <tbody>${data.payments.map(paymentRow).join('')}</tbody>
                  </table>
                </div>`
              : emptyState('No payments yet', 'Collected fees will appear here with their reference IDs and new expiry dates.')
          }
        </section>
      </div>`;

    const searchInput = document.getElementById('payMemberSearch');
    const resultsBox = document.getElementById('payMemberResults');
    const memberCard = document.getElementById('payMemberCard');
    const amountInput = document.getElementById('payAmount');
    const submitBtn = document.getElementById('paySubmit');
    const hint = document.getElementById('payHint');
    const errorBox = document.getElementById('payError');
    const methodGroup = document.getElementById('payMethod');
    const typeGroup = document.getElementById('payType');
    const upiPanel = document.getElementById('payUpi');
    const qrBox = document.getElementById('payQr');

    function closeResults() {
      resultsBox.hidden = true;
      resultsBox.innerHTML = '';
    }

    function refreshQr() {
      if (!qrBox) return;
      const amount = Number(amountInput.value);
      if (!(amount > 0)) {
        qrBox.innerHTML = '<span>Enter an amount to generate the QR</span>';
        return;
      }
      qrBox.innerHTML = '<span>Generating QR…</span>';
      api(`/api/payments/upi-qr?amount=${encodeURIComponent(amount)}`)
        .then((qr) => {
          qrBox.innerHTML = `<img src="${qr.qr_data_url}" alt="UPI QR code for ${esc(inr(amount))}" />`;
        })
        .catch((error) => {
          qrBox.innerHTML = `<span>${esc(error.message)}</span>`;
        });
    }

    function refreshHint() {
      if (!selected) {
        hint.textContent = 'Search and select a member to continue.';
        return;
      }
      hint.textContent =
        type === 'PT'
          ? `Records a ${inr(Number(amountInput.value) || 0)} PT payment. Membership expiry does not change.`
          : selected.payment_status === 'Paid'
            ? `Renewal: ${selected.plan_months} month${selected.plan_months === 1 ? '' : 's'} will be added from the later of today and ${fmtDate(selected.expiry_date)}.`
            : 'First payment keeps the expiry already calculated from the start date.';
    }

    function selectMember(member) {
      selected = member;
      closeResults();
      searchInput.value = `${member.name} · ${member.member_id}`;
      amountInput.value = Number(member.fee) || '';
      submitBtn.disabled = false;
      memberCard.innerHTML = `<div class="member-pick">
        <div class="member-cell">
          <span class="avatar">${esc(initials(member.name))}</span>
          <div><strong>${esc(member.name)}</strong><small>${esc(member.member_id)} · ${esc(phonePretty(member.phone))}</small></div>
        </div>
        <div class="meta">
          <span>Plan <strong>${esc(member.plan)}</strong></span>
          <span>Expiry <strong>${fmtDate(member.expiry_date)}</strong></span>
          <span>Status <strong>${esc(member.payment_status)}</strong></span>
          <span>PT <strong>${member.pt_enabled ? `${Number(member.pt_sessions_left) || 0} left` : '—'}</strong></span>
        </div>
      </div>`;
      typeGroup.querySelector('[data-type="PT"]').disabled = !member.pt_enabled;
      refreshHint();
      if (mode === 'UPI') refreshQr();
    }

    function showResults(query) {
      const term = String(query || '').trim().toLowerCase();
      const digits = term.replace(/\D/g, '');
      const matches = members
        .filter((member) => {
          if (!term) return true;
          return (
            member.name.toLowerCase().includes(term) ||
            member.member_id.toLowerCase().includes(term) ||
            (digits.length > 0 && member.phone.includes(digits))
          );
        })
        .slice(0, 8);

      if (!matches.length) {
        resultsBox.innerHTML = '<div class="combo-empty">No member matches that search.</div>';
        resultsBox.hidden = false;
        return;
      }

      resultsBox.innerHTML = matches
        .map(
          (member) => `<button type="button" class="combo-option" data-member-id="${esc(member.member_id)}">
            <span>${esc(member.name)} · ${esc(inr(member.fee))}</span>
            <small>${esc(member.member_id)} · ${esc(phonePretty(member.phone))} · expires ${fmtDate(member.expiry_date)}</small>
          </button>`,
        )
        .join('');
      resultsBox.hidden = false;
    }

    searchInput.addEventListener('focus', () => showResults(searchInput.value === (selected ? `${selected.name} · ${selected.member_id}` : '') ? '' : searchInput.value));
    searchInput.addEventListener('input', () => {
      if (selected) {
        selected = null;
        submitBtn.disabled = true;
        memberCard.innerHTML = '';
        refreshHint();
      }
      showResults(searchInput.value);
    });

    resultsBox.addEventListener('click', (event) => {
      const option = event.target.closest('[data-member-id]');
      if (!option) return;
      const member = members.find((item) => item.member_id === option.dataset.memberId);
      if (member) selectMember(member);
    });

    document.addEventListener('click', function onOutsideClick(event) {
      if (!document.body.contains(resultsBox)) {
        document.removeEventListener('click', onOutsideClick);
        return;
      }
      if (!event.target.closest('.combo')) closeResults();
    });

    methodGroup.addEventListener('click', (event) => {
      const button = event.target.closest('[data-method]');
      if (!button) return;
      mode = button.dataset.method;
      methodGroup.querySelectorAll('.seg').forEach((seg) => seg.classList.toggle('active', seg === button));
      upiPanel.hidden = mode !== 'UPI';
      if (mode === 'UPI') refreshQr();
    });

    typeGroup.addEventListener('click', (event) => {
      const button = event.target.closest('[data-type]');
      if (!button || button.disabled) return;
      type = button.dataset.type;
      typeGroup.querySelectorAll('.seg').forEach((seg) => seg.classList.toggle('active', seg === button));
      refreshHint();
    });

    amountInput.addEventListener('input', () => {
      refreshHint();
      if (mode !== 'UPI') return;
      clearTimeout(qrTimer);
      qrTimer = setTimeout(refreshQr, 450);
    });

    document.getElementById('payForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      errorBox.hidden = true;
      if (!selected) {
        toast('Select a member first', 'error');
        return;
      }
      const amount = Number(amountInput.value);
      if (!(amount > 0)) {
        toast('Enter an amount greater than zero', 'error');
        return;
      }
      setBusy(submitBtn, true, 'Recording…');
      try {
        const result = await api('/api/payments/record', {
          method: 'POST',
          body: { member_id: selected.member_id, amount, mode, type },
        });
        toast(`${inr(amount)} ${mode} collected from ${result.member.name}`);
        showReceiptModal(result);
        await renderPayments();
      } catch (error) {
        setBusy(submitBtn, false);
        errorBox.textContent = error.message;
        errorBox.hidden = false;
      }
    });
  }

  /* ---------- daily report ---------- */
  function namesInline(names) {
    if (!names || !names.length) return '<span class="badge ok">None</span>';
    return names.map((name) => esc(name)).join(', ');
  }

  async function renderReport() {
    const data = await api('/api/report');
    setToday(data.today);
    const report = data.report;
    const channelLabel = data.channels.webhook ? 'webhook' : 'WhatsApp';

    view.innerHTML = `
      <div class="split">
        <section class="card">
          <div class="card-head">
            <div><h2>${esc(data.gym_name || 'Gym')} · owner report</h2><p>${fmtDate(report.date)} · Asia/Kolkata</p></div>
            <span class="chip">Auto at ${esc(data.schedule.report_at)}</span>
          </div>

          <div class="mini-grid">
            <div class="mini"><small>Active</small><strong>${report.active_count}</strong></div>
            <div class="mini"><small>Expiring soon</small><strong>${report.expiring_count}</strong></div>
            <div class="mini"><small>Expired</small><strong>${report.expired_count}</strong></div>
            <div class="mini"><small>Collected today</small><strong>${inr(report.collected_today)}</strong></div>
          </div>

          <div class="report-names">
            <div><span>Expiring soon</span><div>${namesInline(report.expiring_names)}</div></div>
            <div><span>Expired members</span><div>${namesInline(report.expired_names)}</div></div>
            <div><span>Pending payments</span><div>${namesInline(report.pending_names)}</div></div>
            <div><span>Check-ins today</span><div>${report.checkins_today}</div></div>
          </div>

          <pre class="report-text" id="reportText">${esc(report.text)}</pre>

          <div class="btn-row">
            <a class="btn btn-primary" ${data.whatsapp_url ? `href="${esc(data.whatsapp_url)}" target="_blank" rel="noopener"` : 'aria-disabled="true" title="Add the owner WhatsApp number in Settings"'}>${icon('send', 15)} Send report on WhatsApp</a>
            <button class="btn btn-ghost" type="button" id="copyReport">${icon('copy', 15)} Copy report</button>
            <button class="btn btn-ghost" type="button" id="sendReport"${data.channels.webhook || data.channels.whatsapp ? '' : ' disabled'}>Send via ${esc(channelLabel)}</button>
          </div>
          ${!data.owner_whatsapp ? '<p class="hint">Add the owner WhatsApp number in <a href="/settings" data-route="/settings">Settings</a> to enable the one-click WhatsApp report.</p>' : ''}
        </section>

        <aside class="stack">
          <section class="card">
            <div class="card-head"><div><h2>Delivery</h2><p>Where the 08:00 report goes.</p></div></div>
            <ul class="detail-list">
              <li><span>Owner WhatsApp</span><strong>${data.owner_whatsapp ? esc(phonePretty(data.owner_whatsapp)) : 'Not set'}</strong></li>
              <li><span>WhatsApp Cloud API</span><strong>${data.channels.whatsapp ? 'Ready' : 'Not configured'}</strong></li>
              <li><span>Report webhook</span><strong>${data.channels.webhook ? 'Ready' : 'Not configured'}</strong></li>
              <li><span>Last automated send</span><strong>${data.schedule.last_run ? fmtDate(data.schedule.last_run) : 'Never'}</strong></li>
            </ul>
            <p class="hint">The scheduled report sends through the webhook when one is set, otherwise through the WhatsApp Cloud API. Manual sending always works from the buttons on the left.</p>
          </section>

          <section class="card">
            <div class="card-head"><div><h2>What gets reported</h2><p>A single scroll-free snapshot.</p></div></div>
            <ul class="detail-list">
              <li><span>Active members</span><strong>Expiry today or later</strong></li>
              <li><span>Expiring in 3 days</span><strong>Count + names</strong></li>
              <li><span>Expired members</span><strong>Count + names</strong></li>
              <li><span>Pending payments</span><strong>Count + names</strong></li>
              <li><span>Check-ins</span><strong>Today's total</strong></li>
              <li><span>Collections</span><strong>Today's total</strong></li>
            </ul>
          </section>
        </aside>
      </div>`;

    document.getElementById('copyReport').addEventListener('click', async () => {
      const copied = await copyText(report.text);
      toast(copied ? 'Report copied to clipboard' : 'Could not copy the report', copied ? 'success' : 'error');
    });

    const sendBtn = document.getElementById('sendReport');
    sendBtn.addEventListener('click', async () => {
      setBusy(sendBtn, true, 'Sending…');
      try {
        const result = await api('/api/report/send', { method: 'POST', body: { channel: 'auto' } });
        toast(`Report sent via ${result.channel}`);
        await renderReport();
      } catch (error) {
        toast(error.message, 'error');
        setBusy(sendBtn, false);
      }
    });
  }

  /* ---------- settings & logs ---------- */
  function logRow(entry) {
    let when = '—';
    try {
      when = new Date(entry.created_at).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      when = String(entry.created_at || '');
    }
    const tone = entry.level === 'success' ? 'ok' : entry.level === 'error' ? 'danger' : entry.level === 'warn' ? 'warn' : 'info';
    return `<tr>
      <td data-label="When" class="log-time">${esc(when)}</td>
      <td data-label="Level"><span class="badge ${tone}">${esc(entry.level)}</span></td>
      <td data-label="Message" class="log-message">${esc(entry.message)}</td>
    </tr>`;
  }

  async function loadLogs(level) {
    const body = document.getElementById('logsBody');
    if (!body) return;
    body.innerHTML = '<tr><td colspan="3" class="log-message">Loading…</td></tr>';
    try {
      const data = await api(`/api/logs?level=${encodeURIComponent(level || 'all')}&limit=80`);
      body.innerHTML = data.logs.length
        ? data.logs.map(logRow).join('')
        : '<tr><td colspan="3" class="log-message">No entries for this level.</td></tr>';
    } catch (error) {
      body.innerHTML = `<tr><td colspan="3" class="log-message">${esc(error.message)}</td></tr>`;
    }
  }

  async function renderSettings() {
    const results = await Promise.all([api('/api/settings'), api('/api/logs?limit=60')]);
    const data = results[0];
    const logs = results[1];
    const s = data.settings;
    state.settings = s;
    setToday(data.today);
    applyBranding();
    const webhookUrl = `${location.origin}${data.webhook_path}`;

    view.innerHTML = `
      <div class="split">
        <form id="settingsForm" class="stack" novalidate>
          <section class="card">
            <div class="card-head"><div><h2>Gym profile</h2><p>Used across the dashboard and messages.</p></div></div>
            <div class="form-stack">
              <label class="field"><span>Gym name</span><input name="gym_name" value="${esc(s.gym_name)}" maxlength="80" placeholder="Iron House Fitness" /></label>
              <label class="field"><span>Gym address</span><input name="gym_address" value="${esc(s.gym_address || '')}" maxlength="200" placeholder="Shop 4, MG Road, Pune" /></label>
              <div class="form-grid">
                <label class="field"><span>Owner WhatsApp</span><input name="owner_whatsapp" value="${esc(s.owner_whatsapp)}" placeholder="919876543210" inputmode="numeric" /><small>Daily report destination.</small></label>
                <label class="field"><span>Gym UPI ID</span><input name="gym_upi_id" value="${esc(s.gym_upi_id)}" placeholder="ironhouse@okhdfcbank" /><small>Powers the front-desk UPI QR.</small></label>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h2>WhatsApp Cloud API</h2><p>Optional — enables automated reminders and owner reports.</p></div><span class="badge ${s.configured.whatsapp_cloud ? 'ok' : 'warn'}">${s.configured.whatsapp_cloud ? 'Ready' : 'Not configured'}</span></div>
            <div class="form-stack">
              <label class="field"><span>Access token</span><input name="whatsapp_token" type="password" autocomplete="off" placeholder="${s.has_whatsapp_token ? esc(s.whatsapp_token_preview) + ' saved — leave blank to keep' : 'Permanent access token'}" /><small>Stored only in the local database.</small></label>
              <div class="form-grid">
                <label class="field"><span>Phone number ID</span><input name="whatsapp_phone_number_id" value="${esc(s.whatsapp_phone_number_id)}" inputmode="numeric" placeholder="123456789012345" /></label>
                <label class="field"><span>Template name</span><input name="whatsapp_template_name" value="${esc(s.whatsapp_template_name)}" placeholder="membership_renewal" /><small>Body variables: {{1}} name, {{2}} expiry, {{3}} gym.</small></label>
              </div>
              ${s.has_whatsapp_token ? '<label class="check"><input type="checkbox" name="clear_whatsapp_token" /><span>Remove the stored access token</span></label>' : ''}
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h2>Payments &amp; Razorpay</h2><p>Verify payment link webhooks before renewals are applied.</p></div><span class="badge ${s.configured.razorpay_webhook ? 'ok' : 'warn'}">${s.configured.razorpay_webhook ? 'Verified' : 'Secret missing'}</span></div>
            <div class="form-stack">
              <label class="field"><span>Razorpay webhook secret</span><input name="razorpay_webhook_secret" type="password" autocomplete="off" placeholder="${s.has_razorpay_webhook_secret ? esc(s.razorpay_webhook_secret_preview) + ' saved — leave blank to keep' : 'Webhook secret'}" /></label>
              ${s.has_razorpay_webhook_secret ? '<label class="check"><input type="checkbox" name="clear_razorpay_webhook_secret" /><span>Remove the stored webhook secret</span></label>' : ''}
              <div>
                <span class="hint">Razorpay webhook URL</span>
                <div class="webhook-url">
                  <code id="webhookUrl">${esc(webhookUrl)}</code>
                  <button class="btn btn-ghost btn-sm" type="button" id="copyWebhook">${icon('copy', 14)} Copy</button>
                </div>
                <p class="hint">Subscribe to <code>payment_link.paid</code> and set the payment link <code>reference_id</code> to the member ID.</p>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h2>Daily report delivery</h2><p>Optional webhook that receives the 08:00 IST summary.</p></div></div>
            <label class="field"><span>Report webhook URL</span><input name="report_webhook_url" value="${esc(s.report_webhook_url)}" placeholder="https://hooks.example.com/gym-report" /><small>POSTs JSON with <code>text</code> and the full report.</small></label>
          </section>

          <div class="save-bar"><button class="btn btn-primary" type="submit">Save settings</button></div>
        </form>

        <aside class="stack">
          <section class="card">
            <div class="card-head"><div><h2>Status</h2><p>Live configuration check.</p></div></div>
            <ul class="detail-list">
              <li><span>Owner WhatsApp</span><strong>${s.configured.owner_whatsapp ? 'Ready' : 'Not set'}</strong></li>
              <li><span>UPI QR</span><strong>${s.configured.upi_qr ? 'Ready' : 'Not set'}</strong></li>
              <li><span>WhatsApp Cloud API</span><strong>${s.configured.whatsapp_cloud ? 'Ready' : 'Not configured'}</strong></li>
              <li><span>Razorpay secret</span><strong>${s.configured.razorpay_webhook ? 'Ready' : 'Not set'}</strong></li>
              <li><span>Report webhook</span><strong>${s.configured.report_webhook ? 'Ready' : 'Not set'}</strong></li>
            </ul>
            <p class="hint">Manual 1-click WhatsApp and cash/UPI collection work without any of these services.</p>
          </section>

          <section class="card">
            <div class="card-head"><div><h2>Backup &amp; restore</h2><p>Download a full JSON copy of the database.</p></div></div>
            <div class="form-stack">
              <a class="btn btn-ghost btn-block" href="/api/backup">${icon('download', 15)} Download backup</a>
              <label class="file-drop" for="restoreFile">
                ${icon('upload', 20)}
                <strong>Restore from backup</strong>
                <span>Choose a gym-backup JSON file</span>
                <input type="file" id="restoreFile" accept=".json,application/json" hidden />
              </label>
              <p class="hint">Restoring replaces members, enquiries, payments, check-ins and settings.</p>
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h2>Schedule</h2><p>Server-side jobs in Asia/Kolkata.</p></div></div>
            <ul class="detail-list">
              <li><span>Owner report</span><strong>${esc(data.schedule.report_at)}</strong></li>
              <li><span>Reminder check</span><strong>${esc(data.schedule.reminders_at)}</strong></li>
              <li><span>Report last run</span><strong>${data.meta.report_last_run ? fmtDate(data.meta.report_last_run) : 'Never'}</strong></li>
              <li><span>Reminders last run</span><strong>${data.meta.reminders_last_run ? fmtDate(data.meta.reminders_last_run) : 'Never'}</strong></li>
            </ul>
          </section>
        </aside>
      </div>

      <section class="card logs-card" id="logsCard">
        <div class="card-head">
          <div><h2>Activity &amp; error log</h2><p>Registrations, payments, reminders, check-ins and API failures.</p></div>
          <div class="logs-toolbar">
            <select id="logLevel" aria-label="Log level">
              <option value="all">All levels</option>
              <option value="success">Success</option>
              <option value="info">Info</option>
              <option value="warn">Warning</option>
              <option value="error">Error</option>
            </select>
            <button class="btn btn-ghost btn-sm" type="button" id="refreshLogs">Refresh</button>
            <button class="btn btn-danger btn-sm" type="button" id="clearLogs">Clear</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="table log-table">
            <thead><tr><th>When</th><th>Level</th><th>Message</th></tr></thead>
            <tbody id="logsBody">
              ${logs.logs.length ? logs.logs.map(logRow).join('') : '<tr><td colspan="3" class="log-message">No activity yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>`;

    document.getElementById('copyWebhook').addEventListener('click', async () => {
      const copied = await copyText(webhookUrl);
      toast(copied ? 'Webhook URL copied' : 'Could not copy the URL', copied ? 'success' : 'error');
    });

    const logLevel = document.getElementById('logLevel');
    logLevel.addEventListener('change', () => loadLogs(logLevel.value));
    document.getElementById('refreshLogs').addEventListener('click', () => loadLogs(logLevel.value));
    document.getElementById('clearLogs').addEventListener('click', async () => {
      const confirmed = await confirmDialog({
        title: 'Clear activity log',
        message: 'Remove every log entry? Members, payments and settings are not affected.',
        confirmLabel: 'Clear log',
        danger: true,
      });
      if (!confirmed) return;
      try {
        await api('/api/logs', { method: 'DELETE' });
        toast('Activity log cleared');
        await loadLogs(logLevel.value);
      } catch (error) {
        toast(error.message, 'error');
      }
    });

    const restoreInput = document.getElementById('restoreFile');
    restoreInput.addEventListener('change', () => {
      const file = restoreInput.files && restoreInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        let payload;
        try {
          payload = JSON.parse(String(reader.result || ''));
        } catch {
          toast('That file is not valid JSON', 'error');
          restoreInput.value = '';
          return;
        }
        const confirmed = await confirmDialog({
          title: 'Restore database',
          message: `Replace all current members, payments and settings with the contents of ${file.name}? This cannot be undone.`,
          confirmLabel: 'Restore backup',
          danger: true,
        });
        if (!confirmed) {
          restoreInput.value = '';
          return;
        }
        try {
          const result = await api('/api/restore', { method: 'POST', body: payload });
          toast(`Backup restored · ${result.restored.members} members, ${result.restored.payments} payments`);
          await renderSettings();
          await ensureSettings(true);
        } catch (error) {
          toast(error.message, 'error');
        }
      };
      reader.onerror = () => toast('Could not read that file', 'error');
      reader.readAsText(file);
    });

    const form = document.getElementById('settingsForm');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = form.querySelector('button[type="submit"]');
      const fields = new FormData(form);
      const body = {
        gym_name: String(fields.get('gym_name') || ''),
        gym_address: String(fields.get('gym_address') || ''),
        owner_whatsapp: String(fields.get('owner_whatsapp') || ''),
        gym_upi_id: String(fields.get('gym_upi_id') || ''),
        report_webhook_url: String(fields.get('report_webhook_url') || ''),
        whatsapp_phone_number_id: String(fields.get('whatsapp_phone_number_id') || ''),
        whatsapp_template_name: String(fields.get('whatsapp_template_name') || ''),
        whatsapp_token: String(fields.get('whatsapp_token') || ''),
        razorpay_webhook_secret: String(fields.get('razorpay_webhook_secret') || ''),
        clear_whatsapp_token: fields.get('clear_whatsapp_token') === 'on',
        clear_razorpay_webhook_secret: fields.get('clear_razorpay_webhook_secret') === 'on',
      };
      setBusy(button, true, 'Saving…');
      try {
        const result = await api('/api/settings', { method: 'PUT', body });
        state.settings = result.settings;
        applyBranding();
        toast('Settings saved');
        await renderSettings();
      } catch (error) {
        toast(error.message, 'error');
        setBusy(button, false);
      }
    });
  }

  /* ---------- global interactions ---------- */
  document.addEventListener('click', (event) => {
    const routeLink = event.target.closest('[data-route]');
    if (routeLink) {
      event.preventDefault();
      navigate(routeLink.getAttribute('data-route'));
      return;
    }
    const actionElement = event.target.closest('[data-action]');
    if (!actionElement) return;
    const action = actionElement.dataset.action;
    const id = actionElement.dataset.id;
    event.preventDefault();
    (async () => {
      try {
        if (action === 'collect') await collectFee(id);
        else if (action === 'edit') await editMember(id);
        else if (action === 'delete') await deleteMember(id);
        else if (action === 'remind') await sendWhatsAppReminder(id);
        else if (action === 'pass') await showPass(id);
        else if (action === 'freeze') await toggleFreeze(id, false);
        else if (action === 'unfreeze') await toggleFreeze(id, true);
        else if (action === 'pt') await usePtSession(id);
        else if (action === 'edit-enquiry') {
          const enquiry = (state._enquiries || []).find((item) => item.enquiry_id === id);
          if (enquiry) enquiryModal(enquiry);
        } else if (action === 'convert-enquiry') await convertEnquiry(id);
        else if (action === 'delete-enquiry') await deleteEnquiry(id);
        else if (action === 'reload') await renderRoute();
      } catch (error) {
        toast(error.message, 'error');
      }
    })();
  });

  window.addEventListener('popstate', () => {
    renderRoute();
  });

  function boot() {
    updateClock();
    setInterval(updateClock, 30000);
    setToday(todayInIST());
    try {
      state.checkinPrefill = new URLSearchParams(location.search).get('m') || '';
    } catch {
      state.checkinPrefill = '';
    }
    ensureSettings().catch(() => {});
    renderRoute();
  }

  boot();
})();
