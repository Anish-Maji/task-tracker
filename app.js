(() => {
'use strict';

/* =========================================================
   Storage layer — the ONLY place that reads/writes data.
   Right now it uses the browser's localStorage.
   To move to Firebase later, replace load()/save() with
   Firestore calls; nothing else in the app needs to change.
   ========================================================= */
const KEY = 'studio-tracker:v1';
const Store = {
  load() { try { return JSON.parse(window.localStorage.getItem(KEY)); } catch (e) { return null; } },
  save(data) {
    try { window.localStorage.setItem(KEY, JSON.stringify(data)); }
    catch (e) { console.warn('Could not save (storage blocked in this browser).', e); }
  },
};

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const today = () => ymd(new Date());
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const AREA_COLORS = ['#6366f1', '#d97706', '#10b981', '#db2777', '#0ea5e9', '#8b5cf6', '#ef4444', '#14b8a6'];

function dayLabel(s) {
  const t = today();
  if (s === t) return 'Today';
  if (s === addDays(t, 1)) return 'Tomorrow';
  if (s === addDays(t, -1)) return 'Yesterday';
  return DOW_LONG[parse(s).getDay()];
}
const dateSub = s => { const d = parse(s); return `${DOW[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`; };
function fmtTime(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${(h % 12) || 12}${m ? ':' + pad(m) : ''} ${h >= 12 ? 'pm' : 'am'}`;
}

/* ---------- demo data ---------- */
function seed() {
  const t = today();
  const nodes = [];
  const add = (name, parentId = null, color) => { const n = { id: uid(), name, parentId, color: color || null }; nodes.push(n); return n.id; };

  const biz = add('Business', null, AREA_COLORS[0]);
  const web = add('Website', biz);
  const home = add('Homepage', web);
  const hero = add('Hero header', home);
  const feat = add('Features section', home);
  add('About page', web);
  const app = add('App', biz);
  const illus = add('Illustrations', app);
  const onb = add('Onboarding', app);

  const ops = add('Operations', null, AREA_COLORS[1]);
  const swap = add('Swap Stations', ops);
  const swapDecals = add('Decals', swap);
  const scoot = add('Scooters', ops);
  const scootDecals = add('Decals', scoot);

  const brand = add('Branding', null, AREA_COLORS[2]);
  const guide = add('Brand guidelines', brand);

  const social = add('Social Media', null, AREA_COLORS[3]);
  const insta = add('Instagram', social);
  const li = add('LinkedIn', social);

  const T = (title, nodeId, dOff, time, extra = {}) => ({
    id: uid(), title, nodeId, date: dOff === null ? null : addDays(t, dOff), time: time || null,
    duration: 60, priority: 'med', notes: '', done: false, doneAt: null, createdAt: Date.now(), ...extra,
  });

  const tasks = [
    T('Hero header moodboard', hero, -3, '11:00', { done: true, doneAt: Date.now() }),
    T('Get decal measurements from ops team', swapDecals, -1, '16:00', { priority: 'high' }),
    T('Hero header — final visual + headline', hero, 0, '11:00', { priority: 'high', duration: 120 }),
    T('Review call with marketing (Google Meet)', hero, 0, '15:30', { duration: 30, notes: 'Walk through hero options A/B' }),
    T('Festive post set — 3 frames', insta, 0, '18:00'),
    T('Swap station decal — print-ready files', swapDecals, 1, '10:00', { priority: 'high', duration: 180 }),
    T('Empty-state illustrations (x3)', illus, 1, '14:00', { duration: 120 }),
    T('Scooter decal colour variants', scootDecals, 2, null),
    T('Feature icons set', feat, 3, '12:00', { duration: 90 }),
    T('Onboarding screens illustrations', onb, 4, null),
    T('LinkedIn carousel — product launch', li, 5, '11:30'),
    T('Update logo usage page', guide, null, null, { priority: 'low' }),
  ];
  return { nodes, tasks, ui: {} };
}

/* ---------- state ---------- */
let state = Store.load() || seed();
const ui = Object.assign({ view: 'timeline', filter: null, showDone: false, collapsed: {} }, state.ui || {});
ui.editing = null;
ui.weekStart = null;

function save() {
  state.ui = { view: ui.view, filter: ui.filter, showDone: ui.showDone, collapsed: ui.collapsed };
  Store.save(state);
}

/* ---------- tree helpers ---------- */
const nodeById = id => state.nodes.find(n => n.id === id);
const childrenOf = id => state.nodes.filter(n => (n.parentId || null) === (id || null));
function pathOf(id) { const p = []; let n = nodeById(id); while (n) { p.unshift(n); n = nodeById(n.parentId); } return p; }
const rootColor = id => pathOf(id)[0]?.color || '#94a3b8';
function subtree(id) {
  const s = new Set([id]);
  const walk = pid => childrenOf(pid).forEach(c => { s.add(c.id); walk(c.id); });
  walk(id);
  return s;
}
const pathText = id => (id && nodeById(id)) ? pathOf(id).map(n => n.name).join(' › ') : 'Inbox';
function pathHTML(id) {
  if (!id || !nodeById(id)) return '<span class="path"><b>Inbox</b></span>';
  const p = pathOf(id);
  return '<span class="path">' + p.map((n, i) => i === p.length - 1 ? `<b>${esc(n.name)}</b>` : esc(n.name)).join('<i>›</i>') + '</span>';
}
function flatNodes(pid = null, out = []) {
  childrenOf(pid).forEach(n => { out.push(n); flatNodes(n.id, out); });
  return out;
}
const openCount = id => { const s = subtree(id); return state.tasks.filter(t => !t.done && s.has(t.nodeId)).length; };

/* ---------- task helpers ---------- */
function scopeTasks() {
  if (!ui.filter) return state.tasks;
  const s = subtree(ui.filter);
  return state.tasks.filter(t => s.has(t.nodeId));
}
const visibleTasks = () => scopeTasks().filter(t => ui.showDone || !t.done);
const PRIO = { high: 0, med: 1, low: 2 };
function cmp(a, b) {
  if ((a.date || '9') !== (b.date || '9')) return (a.date || '9') < (b.date || '9') ? -1 : 1;
  if ((a.time || '99') !== (b.time || '99')) return (a.time || '99') < (b.time || '99') ? -1 : 1;
  return PRIO[a.priority] - PRIO[b.priority];
}

function card(t, { showDate = false } = {}) {
  const late = !t.done && t.date && t.date < today();
  return `<div class="card ${t.done ? 'done' : ''}" style="--c:${rootColor(t.nodeId)}" data-action="open" data-id="${t.id}">
    <button class="check" data-action="toggle" data-id="${t.id}" title="${t.done ? 'Mark not done' : 'Mark done'}">${t.done ? '✓' : ''}</button>
    <div class="card-main">
      <div class="card-title">${t.source === 'gcal' ? '<span class="meet-tag">Meeting</span>' : ''}${esc(t.title)}</div>
      ${pathHTML(t.nodeId)}
    </div>
    <div class="card-meta">
      ${t.meetLink && !t.done ? `<a class="chip join" href="${esc(t.meetLink)}" target="_blank" rel="noopener" data-action="link">Join ↗</a>` : ''}
      ${t.priority === 'high' ? '<span class="chip high">High</span>' : ''}
      ${showDate && t.date ? `<span class="chip ${late ? 'late' : ''}">${dayLabel(t.date) === DOW_LONG[parse(t.date).getDay()] ? dateSub(t.date) : dayLabel(t.date)}</span>` : ''}
      ${t.time ? `<span class="chip time">${fmtTime(t.time)}</span>` : ''}
    </div>
  </div>`;
}

/* =========================================================
   Rendering
   ========================================================= */
function render() {
  $('#nav').innerHTML = `<button class="nav-item ${!ui.filter ? 'active' : ''}" data-action="filter" data-id="">
      <span class="dot" style="background:#37352f"></span>All work<span class="tree-count">${state.tasks.filter(t => !t.done).length}</span></button>`;
  $('#tree').innerHTML = renderTree(null, 0) + (ui.editing?.mode === 'add' && !ui.editing.parent ? editRow(0, '') : '');
  $('#gcal').innerHTML = renderGcal();
  $('#topbar').innerHTML = renderTopbar();
  $('#view').innerHTML = ui.view === 'week' ? renderWeek() : ui.view === 'projects' ? renderProjects() : renderTimeline();
  const inp = $('[data-edit]');
  if (inp) { inp.focus(); inp.select(); }
}

const editRow = (depth, value) => `<div class="tree-row" style="--d:${depth}"><span class="caret hidden"></span><input class="tree-input" data-edit value="${esc(value)}" placeholder="Folder name"></div>`;

function renderTree(pid, depth) {
  return childrenOf(pid).map(n => {
    const kids = childrenOf(n.id);
    const collapsed = ui.collapsed[n.id];
    const cnt = openCount(n.id);
    const renaming = ui.editing?.mode === 'rename' && ui.editing.id === n.id;
    const adding = ui.editing?.mode === 'add' && ui.editing.parent === n.id;
    if (renaming) return editRow(depth, n.name) + (collapsed ? '' : renderTree(n.id, depth + 1));
    return `<div class="tree-row ${ui.filter === n.id ? 'active' : ''}" style="--d:${depth}" data-action="filter" data-id="${n.id}">
        <button class="caret ${kids.length || adding ? '' : 'hidden'} ${collapsed ? '' : 'open'}" data-action="collapse" data-id="${n.id}">▶</button>
        ${depth === 0 ? `<span class="dot" style="background:${n.color}"></span>` : ''}
        <span class="tree-name">${esc(n.name)}</span>
        ${cnt ? `<span class="tree-count">${cnt}</span>` : ''}
        <span class="tree-actions">
          <button data-action="add-node" data-parent="${n.id}" title="Add sub-folder">+</button>
          <button data-action="rename-node" data-id="${n.id}" title="Rename">✎</button>
          <button data-action="del-node" data-id="${n.id}" title="Delete folder">×</button>
        </span>
      </div>` + (collapsed ? '' : renderTree(n.id, depth + 1)) + (adding ? editRow(depth + 1, '') : '');
  }).join('');
}

function renderTopbar() {
  const scope = scopeTasks();
  const t = today();
  const todayN = scope.filter(x => !x.done && x.date === t).length;
  const lateN = scope.filter(x => !x.done && x.date && x.date < t).length;
  const doneN = scope.filter(x => x.done).length;
  const p = ui.filter ? pathOf(ui.filter) : [];
  const title = p.length ? p[p.length - 1].name : 'All work';
  const trail = p.length > 1 ? p.slice(0, -1).map(n => esc(n.name)).join(' › ') : (p.length ? 'Area' : 'Everything across all areas');
  return `<div class="crumb">
      <div class="trail">${trail}</div>
      <h1>${p.length ? `<span class="dot" style="background:${rootColor(ui.filter)}"></span>` : ''}${esc(title)}</h1>
      <div class="stats">${todayN} due today${lateN ? ` · <span class="late">${lateN} overdue</span>` : ''} · ${doneN} completed</div>
    </div>
    <div class="seg">
      ${[['timeline', 'Timeline'], ['week', 'Week'], ['projects', 'Projects']].map(([v, l]) => `<button class="${ui.view === v ? 'on' : ''}" data-action="view" data-view="${v}">${l}</button>`).join('')}
    </div>
    <button class="toggle ${ui.showDone ? 'on' : ''}" data-action="show-done"><span class="switch"></span>Show completed</button>
    <button class="btn primary" data-action="new">+ New task<kbd>N</kbd></button>`;
}

/* ----- Timeline: a vertical line of days, tasks hang off each day ----- */
function renderTimeline() {
  const ts = visibleTasks();
  const t = today();
  const groups = new Map();
  ts.filter(x => x.date).forEach(x => { if (!groups.has(x.date)) groups.set(x.date, []); groups.get(x.date).push(x); });
  if (!groups.has(t)) groups.set(t, []);
  const keys = [...groups.keys()].sort();
  const undated = ts.filter(x => !x.date).sort(cmp);

  let html = '<div class="timeline">';
  for (const k of keys) {
    const items = groups.get(k).sort(cmp);
    const past = k < t, isToday = k === t;
    const late = past && items.some(x => !x.done);
    let list = '';
    if (!items.length) list = '<div class="empty-day">Nothing scheduled — click “+ Add” to plan something.</div>';
    else if (isToday) {
      const now = nowHM(); let placed = false;
      for (const x of items) {
        if (!placed && (!x.time || x.time > now)) { list += `<div class="now-line">Now · ${fmtTime(now)}</div>`; placed = true; }
        list += card(x);
      }
      if (!placed) list += `<div class="now-line">Now · ${fmtTime(now)}</div>`;
    } else list = items.map(x => card(x)).join('');

    html += `<div class="tl-day ${isToday ? 'is-today' : ''} ${late ? 'is-late' : ''}">
      <div class="tl-node"></div>
      <div class="tl-head">
        <h3>${dayLabel(k)}</h3><span class="sub">${dateSub(k)}</span>
        ${late ? '<span class="badge late">Overdue</span>' : ''}
        <span class="count">${items.filter(x => !x.done).length} open</span>
        <button class="btn ghost sm add" data-action="new" data-date="${k}">+ Add</button>
      </div>
      <div class="tl-items">${list}</div>
    </div>`;
  }
  if (undated.length) {
    html += `<div class="tl-day"><div class="tl-node"></div>
      <div class="tl-head"><h3>No date</h3><span class="sub">Someday / backlog</span><span class="count">${undated.filter(x => !x.done).length} open</span>
      <button class="btn ghost sm add" data-action="new" data-date="">+ Add</button></div>
      <div class="tl-items">${undated.map(x => card(x)).join('')}</div></div>`;
  }
  return html + '</div>';
}

/* ----- Week: calendar grid like Google Calendar ----- */
const H0 = 7, H1 = 23, PX = 52;
function mondayOf(s) { const d = parse(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return ymd(d); }

function renderWeek() {
  const ws = ui.weekStart || mondayOf(today());
  const days = [...Array(7)].map((_, i) => addDays(ws, i));
  const t = today();
  const ts = visibleTasks();
  const end = parse(days[6]);
  const range = `${parse(ws).getDate()} ${MON[parse(ws).getMonth()]} – ${end.getDate()} ${MON[end.getMonth()]} ${end.getFullYear()}`;

  const head = days.map(d => { const dt = parse(d); return `<div class="wk-dh ${d === t ? 'today' : ''}">${DOW[dt.getDay()]}<b>${dt.getDate()}</b></div>`; }).join('');
  const allDay = days.map(d => `<div class="wk-ad" data-action="new" data-date="${d}">${ts.filter(x => x.date === d && !x.time).sort(cmp).map(x =>
    `<div class="pill ${x.done ? 'done' : ''}" style="--c:${rootColor(x.nodeId)}" data-action="open" data-id="${x.id}" title="${esc(pathText(x.nodeId))}">${esc(x.title)}</div>`).join('')}</div>`).join('');
  const hours = [...Array(H1 - H0)].map((_, i) => `<div class="h"><span>${fmtTime(pad(H0 + i) + ':00')}</span></div>`).join('');

  const cols = days.map(d => {
    const evs = ts.filter(x => x.date === d && x.time).sort(cmp);
    // simple lane layout for overlapping events
    const lanes = [];
    const placed = evs.map(x => {
      const [h, m] = x.time.split(':').map(Number);
      const start = Math.max(0, (h - H0) * 60 + m), stop = start + Math.max(20, x.duration || 60);
      let lane = lanes.findIndex(e => e <= start);
      if (lane === -1) { lane = lanes.length; lanes.push(stop); } else lanes[lane] = stop;
      return { x, start, stop, lane };
    });
    const n = Math.max(1, lanes.length);
    const evHTML = placed.map(({ x, start, stop, lane }) => {
      const top = start / 60 * PX, height = Math.max(24, (stop - start) / 60 * PX - 2);
      const last = pathOf(x.nodeId).slice(-1)[0];
      return `<div class="ev ${x.done ? 'done' : ''}" style="--c:${rootColor(x.nodeId)};top:${top}px;height:${height}px;left:calc(${lane / n * 100}% + 3px);width:calc(${100 / n}% - 6px)" data-action="open" data-id="${x.id}" title="${esc(x.title)} — ${esc(pathText(x.nodeId))}">
        <b>${esc(x.title)}</b><small>${fmtTime(x.time)}${last ? ' · ' + esc(last.name) : ''}</small></div>`;
    }).join('');
    let now = '';
    if (d === t) { const dt = new Date(); const mins = (dt.getHours() - H0) * 60 + dt.getMinutes(); if (mins >= 0 && mins <= (H1 - H0) * 60) now = `<div class="wk-now" style="top:${mins / 60 * PX}px"></div>`; }
    return `<div class="wk-col ${d === t ? 'today' : ''}" data-action="slot" data-date="${d}" style="height:${(H1 - H0) * PX}px">${evHTML}${now}</div>`;
  }).join('');

  return `<div class="wk-nav">
      <button class="btn ghost sm" data-action="wk-prev">◀</button>
      <button class="btn ghost sm" data-action="wk-today">This week</button>
      <button class="btn ghost sm" data-action="wk-next">▶</button>
      <h2>${range}</h2>
    </div>
    <div class="week">
      <div class="wk-row"><div></div>${head}</div>
      <div class="wk-row"><div class="gutter wk-ad-label">All day</div>${allDay}</div>
      <div class="wk-row"><div class="gutter wk-hours">${hours}</div>${cols}</div>
    </div>`;
}

/* ----- Projects: the folder structure as a flow tree with its tasks ----- */
function renderProjects() {
  const ts = visibleTasks();
  const byNode = {};
  ts.forEach(x => { (byNode[x.nodeId || ''] ||= []).push(x); });
  const block = (n, depth) => {
    const own = (byNode[n.id] || []).sort(cmp);
    const kids = childrenOf(n.id);
    const cnt = openCount(n.id);
    return `<div class="pj ${depth === 0 ? 'root' : ''}" style="--c:${rootColor(n.id)}">
      <div class="pj-head"><span class="pj-dot"></span><b>${esc(n.name)}</b>${cnt ? `<span class="count">${cnt} open</span>` : ''}
        <button class="btn ghost sm add" data-action="new" data-node="${n.id}">+ Task</button>
        <button class="btn ghost sm add" data-action="add-node" data-parent="${n.id}">+ Sub-folder</button></div>
      ${own.length ? `<div class="pj-tasks">${own.map(x => card(x, { showDate: true })).join('')}</div>` : ''}
      ${kids.length ? `<div class="pj-kids">${kids.map(k => block(k, depth + 1)).join('')}</div>` : ''}
    </div>`;
  };
  const roots = ui.filter ? [nodeById(ui.filter)] : childrenOf(null);
  let html = '<div class="pj-wrap">' + roots.map(n => block(n, 0)).join('');
  if (!ui.filter && byNode['']?.length) {
    html += `<div class="pj root" style="--c:#94a3b8"><div class="pj-head"><span class="pj-dot"></span><b>Inbox</b><span class="count">not filed yet</span></div>
      <div class="pj-tasks">${byNode[''].sort(cmp).map(x => card(x, { showDate: true })).join('')}</div></div>`;
  }
  return html + '</div>';
}

/* =========================================================
   Google Calendar sync (read-only: pulls your meetings in)
   ========================================================= */
const CLIENT_ID = (window.TRACKER_CONFIG || {}).googleClientId || '';
const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const SYNC_BACK = 7, SYNC_AHEAD = 60;          // days of calendar to mirror
const SYNC_EVERY = 5 * 60 * 1000;              // auto re-sync every 5 min
const GCAL = { token: null, expires: 0, syncing: false, error: null };
let tokenClient = null;

// keep the sign-in alive across page refreshes (Google tokens last ~1 hour)
try {
  const saved = JSON.parse(sessionStorage.getItem(KEY + ':gtoken'));
  if (saved && saved.expires > Date.now()) Object.assign(GCAL, saved);
} catch (e) { /* storage blocked */ }
const gcalLive = () => !!GCAL.token && Date.now() < GCAL.expires;

function gcalConnect() {
  if (!CLIENT_ID) return showGcalSetup();
  if (!window.google?.accounts?.oauth2) return toast('Google sign-in is still loading. Try again in a moment.');
  if (!tokenClient) {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: resp => {
        if (resp.error) { GCAL.error = 'Sign-in cancelled'; render(); return; }
        GCAL.token = resp.access_token;
        GCAL.expires = Date.now() + (Number(resp.expires_in) - 60) * 1000;
        GCAL.error = null;
        try { sessionStorage.setItem(KEY + ':gtoken', JSON.stringify({ token: GCAL.token, expires: GCAL.expires })); } catch (e) {}
        state.gcal = { ...(state.gcal || {}), connected: true };
        save();
        gcalSync();
      },
    });
  }
  tokenClient.requestAccessToken({ prompt: state.gcal?.connected ? '' : 'consent' });
}

async function gcalSync() {
  if (!gcalLive()) { GCAL.token = null; render(); return; }
  if (GCAL.syncing) return;
  GCAL.syncing = true; render();
  try {
    const from = addDays(today(), -SYNC_BACK), to = addDays(today(), SYNC_AHEAD);
    const items = [];
    let pageToken = '';
    do {
      const q = new URLSearchParams({
        timeMin: parse(from).toISOString(), timeMax: parse(addDays(to, 1)).toISOString(),
        singleEvents: 'true', orderBy: 'startTime', maxResults: '250',
      });
      if (pageToken) q.set('pageToken', pageToken);
      const r = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?' + q, {
        headers: { Authorization: 'Bearer ' + GCAL.token },
      });
      if (r.status === 401) { GCAL.token = null; throw new Error('Google session expired. Reconnect.'); }
      if (!r.ok) throw new Error('Google Calendar error ' + r.status);
      const data = await r.json();
      items.push(...(data.items || []));
      pageToken = data.nextPageToken || '';
    } while (pageToken);
    applyGcalEvents(items, from, to);
    state.gcal = { ...(state.gcal || {}), connected: true, lastSync: Date.now() };
    GCAL.error = null;
    save();
  } catch (e) {
    GCAL.error = e.message;
  }
  GCAL.syncing = false;
  render();
}

// Merge Google events into tasks. Google owns title/date/time;
// the folder, priority and notes you set here are kept on every sync.
function applyGcalEvents(items, from, to) {
  const seen = new Set();
  for (const ev of items) {
    if (ev.status === 'cancelled' || !ev.start) continue;
    const me = (ev.attendees || []).find(a => a.self);
    if (me && me.responseStatus === 'declined') continue;   // skip meetings you declined
    let date, time = null, duration = 60, endMs;
    if (ev.start.date) {                                     // all-day event
      date = ev.start.date;
      endMs = parse(ev.end?.date || addDays(date, 1)).getTime();
    } else {
      const s = new Date(ev.start.dateTime), e = new Date(ev.end?.dateTime || ev.start.dateTime);
      date = ymd(s); time = `${pad(s.getHours())}:${pad(s.getMinutes())}`;
      duration = Math.max(15, Math.round((e - s) / 60000));
      endMs = e.getTime();
    }
    const meetLink = ev.hangoutLink || (ev.conferenceData?.entryPoints || []).find(p => p.entryPointType === 'video')?.uri || null;
    const fields = { title: ev.summary || '(No title)', date, time, duration, meetLink, gcalLink: ev.htmlLink || null };
    seen.add(ev.id);
    let t = state.tasks.find(x => x.gcalId === ev.id);
    if (t) Object.assign(t, fields);
    else {
      t = { id: uid(), ...fields, nodeId: null, priority: 'med', notes: '', done: false, doneAt: null, createdAt: Date.now(), source: 'gcal', gcalId: ev.id };
      state.tasks.push(t);
    }
    // meetings that already ended tick themselves off (kept in history, not deleted)
    if (!t.done && endMs < Date.now()) { t.done = true; t.doneAt = endMs; }
  }
  // removed or declined in Google: drop it here too, unless it already happened
  state.tasks = state.tasks.filter(t => !(t.source === 'gcal' && !seen.has(t.gcalId) && !t.done && t.date >= from && t.date <= to));
}

function ago(ts) {
  if (!ts) return 'never';
  const m = Math.round((Date.now() - ts) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function renderGcal() {
  const connected = state.gcal?.connected;
  const live = gcalLive();
  let status;
  if (!CLIENT_ID) status = 'Not set up yet';
  else if (GCAL.syncing) status = 'Syncing…';
  else if (GCAL.error) status = `<span class="err">${esc(GCAL.error)}</span>`;
  else if (live) status = `Synced ${ago(state.gcal?.lastSync)} · auto every 5 min`;
  else if (connected) status = 'Paused. Reconnect to keep meetings up to date.';
  else status = 'Pull your meetings in automatically';
  const n = state.tasks.filter(t => t.source === 'gcal' && !t.done).length;
  return `<div class="gcal-box">
    <div class="gcal-title"><span class="gcal-icon"></span>Google Calendar${n ? `<span class="tree-count">${n} upcoming</span>` : ''}</div>
    <div class="gcal-status">${status}</div>
    ${live
      ? `<button class="btn sm outline" data-action="gcal-sync" ${GCAL.syncing ? 'disabled' : ''}>Sync now</button>`
      : `<button class="btn sm outline" data-action="gcal-connect">${connected ? 'Reconnect' : 'Connect'}</button>`}
  </div>`;
}

function showGcalSetup() {
  const w = modal(`<h2>Connect Google Calendar</h2>
    <p>The app needs a Google <b>Client ID</b> before it can read your calendar. It is a one-time, ~10 minute setup in Google Cloud (free).<br><br>
    Follow the steps in <b>GOOGLE_CALENDAR_SETUP.md</b> in the project folder, then paste the ID into <b>config.js</b> and reload this page.</p>
    <div class="modal-actions"><span class="spacer"></span><button class="btn primary" data-m="ok">Got it</button></div>`);
  w.querySelector('[data-m=ok]').onclick = closeModal;
}

/* =========================================================
   Actions
   ========================================================= */
let completing = false;
function toggleDone(id, btn) {
  const t = state.tasks.find(x => x.id === id);
  if (!t || completing) return;
  t.done = !t.done;
  t.doneAt = t.done ? Date.now() : null;
  save();
  if (t.done && !ui.showDone) {
    const c = btn.closest('.card');
    if (c) { completing = true; c.classList.add('completing'); }
    setTimeout(() => { completing = false; render(); }, c ? 320 : 0);
    toast(`Done — “${t.title}” is hidden, not deleted`, () => { t.done = false; t.doneAt = null; save(); render(); });
  } else render();
}

function commitEdit(value) {
  const ed = ui.editing;
  if (!ed) return;
  ui.editing = null;
  const name = (value || '').trim();
  if (name) {
    if (ed.mode === 'add') {
      const color = ed.parent ? null : AREA_COLORS[childrenOf(null).length % AREA_COLORS.length];
      state.nodes.push({ id: uid(), name, parentId: ed.parent || null, color });
    } else {
      const n = nodeById(ed.id); if (n) n.name = name;
    }
    save();
  }
  render();
}

function deleteNode(id) {
  const n = nodeById(id);
  const ids = subtree(id);
  const moved = state.tasks.filter(t => ids.has(t.nodeId));
  const dest = n.parentId ? pathText(n.parentId) : 'Inbox';
  confirmBox(`Delete “${n.name}”?`,
    `This removes the folder${ids.size > 1 ? ` and its ${ids.size - 1} sub-folder(s)` : ''}. ${moved.length ? `Its ${moved.length} task(s) are kept and moved to <b>${esc(dest)}</b>.` : 'It has no tasks.'}`,
    'Delete folder', () => {
      moved.forEach(t => { t.nodeId = n.parentId || null; });
      state.nodes = state.nodes.filter(x => !ids.has(x.id));
      if (ids.has(ui.filter)) ui.filter = null;
      save(); render();
    });
}

/* ---------- modals ---------- */
function modal(html) {
  $('#modal-root').innerHTML = `<div class="modal-wrap"><div class="modal">${html}</div></div>`;
  const wrap = $('#modal-root .modal-wrap');
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) closeModal(); });
  return wrap;
}
const closeModal = () => { $('#modal-root').innerHTML = ''; };

function confirmBox(title, msg, okLabel, onOk) {
  const w = modal(`<h2>${esc(title)}</h2><p>${msg}</p><div class="modal-actions"><span class="spacer"></span>
    <button class="btn ghost" data-m="cancel">Cancel</button><button class="btn primary" data-m="ok">${esc(okLabel)}</button></div>`);
  w.querySelector('[data-m=cancel]').onclick = closeModal;
  w.querySelector('[data-m=ok]').onclick = () => { closeModal(); onOk(); };
}

function openTask(id, preset = {}) {
  const existing = id && state.tasks.find(x => x.id === id);
  const t = existing || {
    title: '', nodeId: preset.nodeId !== undefined ? preset.nodeId : ui.filter,
    date: preset.date !== undefined ? preset.date : today(), time: preset.time || '',
    duration: 60, priority: 'med', notes: '',
  };
  const opts = ['<option value="">Inbox (not filed)</option>']
    .concat(flatNodes().map(n => `<option value="${n.id}" ${n.id === t.nodeId ? 'selected' : ''}>${esc(pathText(n.id))}</option>`)).join('');
  const durs = [15, 30, 45, 60, 90, 120, 180, 240, 480];
  const durLabel = m => m < 60 ? `${m} min` : `${m / 60} hr${m > 60 ? 's' : ''}`;
  const isG = existing?.source === 'gcal';
  const lock = isG ? 'disabled' : '';
  if (isG && !durs.includes(t.duration)) durs.push(t.duration);
  const w = modal(`<form class="task-form">
    <input class="title-input" name="title" placeholder="What needs to be done?" value="${esc(t.title)}" required autocomplete="off" ${lock}>
    ${isG ? `<div class="gcal-note">Synced from Google Calendar. Change the title or time there and it updates here.
      ${t.meetLink ? `<a href="${esc(t.meetLink)}" target="_blank" rel="noopener">Join meeting ↗</a>` : ''}
      ${t.gcalLink ? `<a href="${esc(t.gcalLink)}" target="_blank" rel="noopener">Open in Calendar ↗</a>` : ''}</div>` : ''}
    <div class="field-grid">
      <label class="wide">Where it lives<select name="nodeId">${opts}</select></label>
      <label>Date<input type="date" name="date" value="${t.date || ''}" ${lock}></label>
      <label>Time<input type="time" name="time" value="${t.time || ''}" ${lock}></label>
      <label>Duration<select name="duration" ${lock}>${durs.map(d => `<option value="${d}" ${d === (t.duration || 60) ? 'selected' : ''}>${durLabel(d)}</option>`).join('')}</select></label>
      <label>Priority<select name="priority">${[['high', 'High'], ['med', 'Normal'], ['low', 'Low']].map(([v, l]) => `<option value="${v}" ${v === t.priority ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
    <label>Notes / links<textarea name="notes" rows="3" placeholder="Brief, Figma link, meeting link…">${esc(t.notes)}</textarea></label>
    ${existing?.done ? `<div class="done-note">✓ Completed ${new Date(existing.doneAt).toLocaleString()} — hidden from views unless “Show completed” is on.</div>` : ''}
    <div class="modal-actions">
      ${existing && !isG ? '<button type="button" class="btn danger" data-m="delete">Delete</button>' : ''}
      ${existing ? `<button type="button" class="btn ghost" data-m="toggle">${existing.done ? 'Mark not done' : 'Mark done'}</button>` : ''}
      <span class="spacer"></span>
      <button type="button" class="btn ghost" data-m="cancel">Cancel</button>
      <button class="btn primary">${existing ? 'Save' : 'Add task'}</button>
    </div>
  </form>`);
  const f = w.querySelector('form');
  f.title.focus();
  w.querySelector('[data-m=cancel]').onclick = closeModal;
  if (existing) {
    w.querySelector('[data-m=toggle]').onclick = () => { closeModal(); toggleDone(existing.id, document.body); };
    if (!isG) w.querySelector('[data-m=delete]').onclick = () => confirmBox('Delete this task for good?',
      'Tip: ticking it as done keeps it in your history instead. Deleting removes it permanently.', 'Delete',
      () => { state.tasks = state.tasks.filter(x => x.id !== existing.id); save(); render(); });
  }
  f.onsubmit = e => {
    e.preventDefault();
    const v = {
      title: f.title.value.trim(), nodeId: f.nodeId.value || null, date: f.date.value || null,
      time: f.time.value || null, duration: +f.duration.value, priority: f.priority.value, notes: f.notes.value,
    };
    if (isG) { Object.assign(existing, { nodeId: v.nodeId, priority: v.priority, notes: v.notes }); save(); closeModal(); render(); return; }
    if (!v.title) return;
    if (existing) Object.assign(existing, v);
    else state.tasks.push({ id: uid(), ...v, done: false, doneAt: null, createdAt: Date.now() });
    save(); closeModal(); render();
  };
}

/* ---------- toast ---------- */
let toastTimer;
function toast(msg, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Undo</button>' : ''}`;
  el.classList.add('show');
  if (undo) el.querySelector('button').onclick = () => { undo(); el.classList.remove('show'); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 5000);
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  if (e.target.closest('#modal-root') || e.target.matches('input')) return;
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action, id = el.dataset.id;
  switch (a) {
    case 'filter': ui.filter = id || null; ui.editing = null; break;
    case 'collapse': e.stopPropagation(); ui.collapsed[id] = !ui.collapsed[id]; break;
    case 'add-node': ui.editing = { mode: 'add', parent: el.dataset.parent || null }; if (ui.editing.parent) ui.collapsed[ui.editing.parent] = false; break;
    case 'rename-node': ui.editing = { mode: 'rename', id }; break;
    case 'del-node': return deleteNode(id);
    case 'view': ui.view = el.dataset.view; break;
    case 'show-done': ui.showDone = !ui.showDone; break;
    case 'new': return openTask(null, { date: el.dataset.date, nodeId: el.dataset.node });
    case 'open': return openTask(id);
    case 'toggle': return toggleDone(id, el);
    case 'slot': {
      const r = el.getBoundingClientRect();
      const mins = H0 * 60 + Math.max(0, Math.floor((e.clientY - r.top) / PX * 2) * 30);
      return openTask(null, { date: el.dataset.date, time: `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}` });
    }
    case 'link': return;                       // let the Join link open normally
    case 'gcal-connect': return gcalConnect();
    case 'gcal-sync': return gcalSync();
    case 'wk-prev': ui.weekStart = addDays(ui.weekStart || mondayOf(today()), -7); break;
    case 'wk-next': ui.weekStart = addDays(ui.weekStart || mondayOf(today()), 7); break;
    case 'wk-today': ui.weekStart = null; break;
    case 'export': {
      const blob = new Blob([JSON.stringify({ nodes: state.nodes, tasks: state.tasks }, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob); link.download = `studio-tracker-${today()}.json`; link.click();
      return;
    }
    case 'reset': return confirmBox('Reset to demo data?', 'This replaces everything you have entered with the sample folders and tasks.', 'Reset',
      () => { state = seed(); ui.filter = null; save(); render(); });
    default: return;
  }
  save(); render();
});

document.addEventListener('keydown', e => {
  if (e.target.matches('[data-edit]')) {
    if (e.key === 'Enter') commitEdit(e.target.value);
    if (e.key === 'Escape') { ui.editing = null; render(); }
    return;
  }
  if (e.key === 'Escape') return closeModal();
  if (e.target.closest('input, textarea, select') || $('#modal-root').innerHTML) return;
  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); openTask(null); }
});
document.addEventListener('focusout', e => { if (e.target.matches('[data-edit]')) commitEdit(e.target.value); });

// keep "Now" markers fresh, and re-pull Google Calendar every few minutes
const due = () => gcalLive() && Date.now() - (state.gcal?.lastSync || 0) > SYNC_EVERY;
setInterval(() => {
  if (due()) return gcalSync();
  if (!ui.editing && !$('#modal-root').innerHTML) render();
}, 60000);
window.addEventListener('focus', () => { if (gcalLive() && Date.now() - (state.gcal?.lastSync || 0) > 60000) gcalSync(); });

// Developer hook: feed Google-style events in without signing in (used for testing).
window.StudioTracker = {
  importCalendarEvents(items) {
    applyGcalEvents(items, addDays(today(), -SYNC_BACK), addDays(today(), SYNC_AHEAD));
    save(); render();
  },
};

render();
if (gcalLive()) gcalSync();
})();
