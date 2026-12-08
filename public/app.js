// Innovation Check-Ins: front end
// Talks to /api/entries (a Netlify Function backed by Netlify Blobs).
const API = '/api/entries';
const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

let entries = [];
let toolSeq = 0;
let lastSavedId = null;

/* ---------- small helpers ---------- */
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) if (c != null) node.append(c);
  return node;
}
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
// Partial-fill stars so averages like 4.5 show four and a half stars.
const starBar = (avg) => {
  const pct = Math.max(0, Math.min(100, (avg / 5) * 100));
  return el('span', { class: 'starbar', role: 'img', 'aria-label': `${avg.toFixed(1)} out of 5 stars` },
    el('span', { class: 'sb-base', text: '★★★★★' }),
    el('span', { class: 'sb-fill', style: `width:${pct}%`, text: '★★★★★' }));
};
const fmtDate = (iso) => new Date(iso + (iso.length === 10 ? 'T12:00:00' : '')).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const fmtTime = (iso) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const safeUrl = (u) => (/^https?:\/\//i.test(u) ? u : null);

function mondayOf(d = new Date()) {
  const m = new Date(d);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(m.getDate()).padStart(2, '0')}`;
}

function toast(msg, kind = 'ok', ms = 4000) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast ${kind}`;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), ms);
}

// Remembers name/team on this browser only, as a convenience.
const remember = {
  get(k) { try { return localStorage.getItem('checkins.' + k) || ''; } catch { return ''; } },
  set(k, v) { try { localStorage.setItem('checkins.' + k, v); } catch { /* storage blocked: fine */ } },
};

/* ---------- views ---------- */
function show(view) {
  $$('.tab').forEach((b) => {
    const on = b.dataset.view === view;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('#view-form').hidden = view !== 'form';
  $('#view-dashboard').hidden = view !== 'dashboard';
  if (view === 'dashboard') loadEntries();
}

/* ---------- tool rows ---------- */
function addTool() {
  const node = $('#toolTpl').content.firstElementChild.cloneNode(true);
  const id = ++toolSeq;
  const starBox = $('.stars', node);
  for (let i = 1; i <= 5; i++) {
    const inputId = `r${id}-${i}`;
    const input = el('input', { type: 'radio', name: `rating-${id}`, value: String(i), id: inputId });
    const label = el('label', { for: inputId, title: `${i} star${i > 1 ? 's' : ''} – ${RATING_WORDS[i]}`, text: '★' });
    starBox.append(input, label);
  }
  starBox.addEventListener('change', (e) => {
    const v = Number(e.target.value);
    starBox.dataset.value = v;
    $('.rating-text', node).textContent = `${v}/5 · ${RATING_WORDS[v]}`;
  });
  $('.remove', node).addEventListener('click', () => { node.remove(); renumberTools(); });
  $('#toolList').append(node);
  renumberTools();
  return node;
}
function renumberTools() {
  const rows = $$('#toolList .tool');
  rows.forEach((r, i) => {
    $('.tool-num', r).textContent = `Tool ${i + 1}`;
    $('.remove', r).hidden = rows.length === 1;
  });
}
function readTools() {
  return $$('#toolList .tool').map((r) => ({
    name: $('[data-f=name]', r).value,
    description: $('[data-f=description]', r).value,
    link: $('[data-f=link]', r).value,
    rating: Number($('.stars', r).dataset.value || 0),
  }));
}

/* ---------- form ---------- */
function resetForm() {
  const f = $('#checkinForm');
  f.reset();
  $('#toolList').innerHTML = '';
  addTool();
  f.name.value = remember.get('name');
  f.team.value = remember.get('team');
  f.weekOf.value = mondayOf();
  $('#formErrors').hidden = true;
}

async function submitForm(e) {
  e.preventDefault();
  const f = e.target;
  const payload = {
    name: f.name.value, team: f.team.value, weekOf: f.weekOf.value,
    accomplishments: f.accomplishments.value, goals: f.goals.value, blockers: f.blockers.value,
    tools: readTools(),
  };
  const btn = $('#submitBtn');
  btn.disabled = true; btn.textContent = 'Saving…';
  try {
    const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showErrors(data.errors || ['Something went wrong saving your check-in. Please try again.']);
      return;
    }
    remember.set('name', payload.name.trim());
    remember.set('team', payload.team.trim());
    resetForm();
    lastSavedId = data.id;
    show('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast(`✓ Thanks ${data.name.split(' ')[0]}! Your check-in was saved and is now on the dashboard.`, 'ok', 7000);
  } catch {
    showErrors(['Could not reach the server. Check your connection and try again.']);
  } finally {
    btn.disabled = false; btn.textContent = 'Submit check-in';
  }
}
function showErrors(list) {
  const box = $('#formErrors');
  box.replaceChildren(el('strong', { text: 'Please fix the following:' }), el('ul', {}, ...list.map((m) => el('li', { text: m }))));
  box.hidden = false;
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/* ---------- dashboard ---------- */
async function loadEntries() {
  try {
    const res = await fetch(API, { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    entries = await res.json();
    $('#lastLoaded').textContent = `Last loaded ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;
  } catch {
    toast('Could not load check-ins from the database.', 'err');
  }
  $('#countBadge').textContent = entries.length;
  fillFilterOptions();
  renderDashboard();
}

function fillFilterOptions() {
  const keep = (sel, values, label) => {
    const s = $(sel), cur = s.value;
    s.replaceChildren(el('option', { value: '', text: label }), ...values.map((v) => el('option', { value: v, text: sel === '#fWeek' ? fmtDate(v) : v })));
    s.value = values.includes(cur) ? cur : '';
  };
  keep('#fTeam', [...new Set(entries.map((e) => e.team))].sort(), 'All teams');
  keep('#fWeek', [...new Set(entries.map((e) => e.weekOf))].sort().reverse(), 'All weeks');
}

function filtered() {
  const q = $('#fSearch').value.trim().toLowerCase();
  const team = $('#fTeam').value, week = $('#fWeek').value;
  return entries.filter((e) => {
    if (team && e.team !== team) return false;
    if (week && e.weekOf !== week) return false;
    if (!q) return true;
    const hay = [e.name, e.team, e.accomplishments, e.goals, e.blockers, ...e.tools.flatMap((t) => [t.name, t.description])].join(' ').toLowerCase();
    return hay.includes(q);
  });
}

function renderDashboard() {
  const list = filtered();
  const tools = list.flatMap((e) => e.tools.map((t) => ({ ...t, by: e.name })));
  const avg = tools.length ? (tools.reduce((s, t) => s + t.rating, 0) / tools.length).toFixed(1) : '–';

  $('#stats').replaceChildren(
    ...[
      ['Check-ins', list.length],
      ['People', new Set(list.map((e) => e.name.toLowerCase())).size],
      ['Tools evaluated', tools.length],
      ['Average rating', avg === '–' ? avg : `${avg} ★`],
    ].map(([k, v]) => el('div', { class: 'stat' }, el('span', { class: 'stat-v', text: String(v) }), el('span', { class: 'stat-k', text: k })))
  );
  $('#shownCount').textContent = list.length === entries.length ? `(${list.length})` : `(${list.length} of ${entries.length})`;
  $('#exportCsv').textContent = `⤓ Export CSV (${list.length})`;

  // Submissions table with expandable detail rows
  const tbody = $('#entryTable tbody');
  tbody.replaceChildren();
  $('#emptyState').hidden = list.length > 0;
  for (const e of list) {
    const row = el('tr', { class: 'entry-row' + (e.id === lastSavedId ? ' new' : ''), tabindex: '0', 'aria-expanded': 'false' },
      el('td', { 'data-label': 'Week of', text: fmtDate(e.weekOf) }),
      el('td', { 'data-label': 'Name' }, el('strong', { text: e.name })),
      el('td', { 'data-label': 'Team' }, el('span', { class: 'pill', text: e.team })),
      el('td', { 'data-label': 'Accomplishments' }, el('div', { class: 'clip', text: e.accomplishments })),
      el('td', { 'data-label': 'Tools' }, ...e.tools.map((t) => el('span', { class: 'chip', title: `${t.rating}/5` }, `${t.name} `, el('span', { class: 'chip-stars', text: stars(t.rating) })))),
      el('td', { 'data-label': 'Submitted', class: 'muted', text: fmtTime(e.submittedAt) }),
    );
    const detail = el('tr', { class: 'detail-row', hidden: '' }, el('td', { colspan: '6' }, detailView(e)));
    const toggle = () => {
      const open = detail.hidden;
      detail.hidden = !open;
      row.setAttribute('aria-expanded', String(open));
      row.classList.toggle('open', open);
    };
    row.addEventListener('click', toggle);
    row.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(); } });
    tbody.append(row, detail);
  }

  // Tools leaderboard
  const byTool = new Map();
  for (const t of tools) {
    const key = t.name.trim().toLowerCase();
    const g = byTool.get(key) || { name: t.name.trim(), link: null, ratings: [], people: new Set() };
    g.ratings.push(t.rating); g.people.add(t.by);
    g.link = g.link || safeUrl(t.link);
    byTool.set(key, g);
  }
  const rows = [...byTool.values()]
    .map((g) => ({ ...g, avg: g.ratings.reduce((a, b) => a + b, 0) / g.ratings.length }))
    .sort((a, b) => b.avg - a.avg || b.ratings.length - a.ratings.length);
  $('#toolTable tbody').replaceChildren(...(rows.length ? rows.map((g) => el('tr', {},
    el('td', { 'data-label': 'Tool' }, g.link ? el('a', { href: g.link, target: '_blank', rel: 'noopener', text: g.name }) : el('span', { text: g.name })),
    el('td', { 'data-label': 'Times evaluated', text: String(g.ratings.length) }),
    el('td', { 'data-label': 'Average rating' }, starBar(g.avg), ` ${g.avg.toFixed(1)}`),
    el('td', { 'data-label': 'Evaluated by', class: 'muted', text: [...g.people].join(', ') }),
  )) : [el('tr', {}, el('td', { colspan: '4', class: 'muted', text: 'No tools yet.' }))]));
}

function detailView(e) {
  const block = (title, text) => el('div', { class: 'd-block' }, el('h4', { text: title }), el('p', { text }));
  return el('div', { class: 'detail' },
    el('div', { class: 'd-grid' },
      block('Weekly accomplishments', e.accomplishments),
      block('Goals for next week', e.goals),
      block('Challenges / blockers', e.blockers),
    ),
    el('h4', { text: `Tools & technologies evaluated (${e.tools.length})` }),
    el('div', { class: 'd-tools' }, ...e.tools.map((t) => {
      const url = safeUrl(t.link);
      return el('div', { class: 'd-tool' },
        el('div', { class: 'd-tool-head' },
          url ? el('a', { href: url, target: '_blank', rel: 'noopener', text: t.name }) : el('strong', { text: t.name }),
          el('span', { class: 'chip-stars', title: `${t.rating}/5`, text: `${stars(t.rating)} ${RATING_WORDS[t.rating]}` })),
        el('p', { text: t.description }));
    })),
  );
}

/* ---------- export ---------- */
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const stamp = () => new Date().toISOString().slice(0, 10);

function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function exportCsv() {
  // One row per tool evaluation, so the file drops straight into a pivot table or dashboard.
  const head = ['Submitted At', 'Week Of', 'Name', 'Team', 'Accomplishments', 'Goals', 'Blockers', 'Tool Name', 'Tool Description', 'Tool Link', 'Tool Rating'];
  const lines = [head];
  for (const e of filtered()) {
    const base = [e.submittedAt, e.weekOf, e.name, e.team, e.accomplishments, e.goals, e.blockers];
    if (!e.tools.length) lines.push([...base, '', '', '', '']);
    for (const t of e.tools) lines.push([...base, t.name, t.description, t.link, t.rating]);
  }
  download(`weekly-checkins-${stamp()}.csv`, '﻿' + lines.map((r) => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  toast('CSV downloaded. It opens in Excel or Google Sheets.');
}
function exportJson() {
  download(`weekly-checkins-${stamp()}.json`, JSON.stringify(filtered(), null, 2), 'application/json');
  toast('JSON downloaded.');
}

/* ---------- start ---------- */
document.addEventListener('DOMContentLoaded', () => {
  $$('.tab').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));
  $('#addTool').addEventListener('click', () => $('[data-f=name]', addTool()).focus());
  $('#checkinForm').addEventListener('submit', submitForm);
  $('#checkinForm').addEventListener('reset', (e) => { e.preventDefault(); resetForm(); });
  $('#refreshBtn').addEventListener('click', () => loadEntries().then(() => toast('Dashboard refreshed from the database.')));
  $('#exportCsv').addEventListener('click', exportCsv);
  $('#exportJson').addEventListener('click', exportJson);
  ['#fSearch', '#fTeam', '#fWeek'].forEach((s) => $(s).addEventListener('input', renderDashboard));
  resetForm();
  loadEntries();
});
