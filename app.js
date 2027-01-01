'use strict';
const $ = s => document.querySelector(s);
const KEY = 'msn3898-v1';
const STATUS = { online: 'Online', away: 'Away', busy: 'Busy', offline: 'Appear offline' };
const NAME_COLORS = ['#1a6fd1', '#d6208f', '#2e9d3a', '#e07b00', '#7a3fd0'];
const BGS = ['#ffffff', '#fff8e1', '#eaf7ff', '#f6ecff', 'linear-gradient(#cfe8ff,#fff 60%)'];

// ---------- sample data ----------
const CONTACTS = [
  { id: 'pixel', name: 'Pixel the Bot', av: 'cool', status: 'online', msg: 'Your guide to MSN3898! Say hi :)', np: null, bot: true },
  { id: 'mia', name: 'Mia', av: 'love', status: 'online', msg: 'Coffee first, questions later (C)', np: 'Daft Echo – Night Drive', replies: ['omg hi!! :D', 'haha yes tell me more :P', 'brb making coffee (C)', 'that is so true xD', 'lol you always say that ;)'] },
  { id: 'leo', name: 'Leo', av: 'nerd', status: 'away', msg: 'Compiling... please hold', np: null, replies: ['sorry, was afk :S', 'sounds good to me (Y)', 'wait what? :O', 'ok ok ok :P'] },
  { id: 'sofia', name: 'Sofia', av: 'party', status: 'online', msg: 'Weekend = <3', np: 'The Blue Hours – Summer Mix', replies: ['yesss (*)', 'hahaha stop :$', 'I miss the old days :\'(', 'send a wink!'] },
  { id: 'kai', name: 'Kai', av: 'sleepy', status: 'busy', msg: 'Exams. Do not disturb.', np: null, replies: ['can\'t talk, studying |-)', 'later? (S)', 'ok fine one minute :P'] },
  { id: 'nora', name: 'Nora', av: 'angel', status: 'offline', msg: 'Gone fishing', np: null, replies: ['hey!! just saw this :D'] },
  { id: 'zed', name: 'Zed', av: 'devil', status: 'offline', msg: 'Back at midnight (X)', np: 'Static Hearts – 3AM', replies: ['you called? :>', 'muahaha (F)'] },
];
const DPMAP = { pixel: 'robot', mia: 'daisy', leo: 'chess', sofia: 'sunset', kai: 'bike', nora: 'cat', zed: 'guitar' };
CONTACTS.forEach(c => c.dp = DPMAP[c.id]);
const BOT_LINES = [
  'Hi! I\'m Pixel :) Welcome to MSN3898!',
  'Tap 📳 to send a Nudge, the wink icon for Winks, and the smiley for emoticons. Try typing :D or <3 !',
  'Try the ⏳ Time Capsule: write a message that unlocks later. Switch Classic/Modern layout in Tools > Options.',
];
const DEFAULT = {
  user: null,
  settings: { theme: 'classic', layout: 'classic', sound: true, vib: true, toast: true, np: true, read: true, color: 0, bg: 0 },
  chats: {}, unread: {}, capsules: [], collapsed: {}, nudges: [],
};
let S = load();
function load() {
  try {
    const d = structuredClone(DEFAULT), s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return Object.assign(d, s, { settings: Object.assign(d.settings, s.settings) });
  } catch { return structuredClone(DEFAULT); }
}
const save = () => { localStorage.setItem(KEY, JSON.stringify(S, (k, v) => k === 'chats' && window.encStrip ? window.encStrip(v) : v)); if (window.encFlush) window.encFlush(); };
let live = Object.fromEntries(CONTACTS.map(c => [c.id, c.status]));
let current = null;

// ---------- sound ----------
// Sounds are synthesized live. If you place your own file in assets/sounds/<name>.mp3 it is used instead.
let ac;
function tone(freqs, { dur = .12, type = 'sine', gain = .15, gap = 0 } = {}) {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    let t = ac.currentTime;
    for (const f of freqs) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .02);
      t += dur + gap;
    }
  } catch { }
}
const synth = {
  msg: () => tone([880, 1175], { dur: .09, gain: .12 }),
  signin: () => tone([523, 659, 784, 1047], { dur: .12, type: 'triangle' }),
  nudge: () => tone([200, 260, 200, 260, 200, 260, 200], { dur: .06, type: 'square', gain: .09 }),
  wink: () => tone([660, 880, 1320, 1760], { dur: .1, type: 'triangle' }),
  kiss: () => tone([500, 900, 300], { dur: .07, type: 'sine', gain: .2 }),
  bow: () => tone([392, 330, 262], { dur: .18, type: 'triangle' }),
  unlock: () => tone([392, 523, 659], { dur: .15 }),
};
// Look once at start-up for user-supplied files (.wav or .mp3); fall back to the synth otherwise.
const fileURL = {};
Object.keys(synth).forEach(async k => {
  for (const ext of ['wav', 'mp3']) {
    try { const r = await fetch(`assets/sounds/${k}.${ext}`, { method: 'HEAD' }); if (r.ok && /audio|wav|mpeg/.test(r.headers.get('content-type') || '')) { fileURL[k] = `assets/sounds/${k}.${ext}`; return; } } catch { }
  }
});
const SND = Object.fromEntries(Object.keys(synth).map(k => [k, () => {
  if (!S.settings.sound) return;
  if (!fileURL[k]) return synth[k]();
  new Audio(fileURL[k]).play().catch(() => synth[k]());
}]));
const vibrate = p => { if (S.settings.vib && navigator.vibrate) { try { navigator.vibrate(p); } catch { } } };

// ---------- helpers ----------
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const time = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const loggedIn = () => !!S.user && !$('#s-signin').classList.contains('active');
const byId = id => CONTACTS.find(c => c.id === id) || (window.groupById && window.groupById(id));
function hue(id) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360; return `linear-gradient(135deg,hsl(${h} 80% 92%),hsl(${(h + 40) % 360} 70% 74%))`; }
const theirColor = id => ['#c2185b', '#2e7d32', '#6a1b9a', '#d84315', '#00838f', '#ad1457'][[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 6];
function picInner(c) { return c.photo ? `<div><img src="${c.photo}" alt=""></div>` : `<div>${ART.dp(c.dp || 'ducky')}</div>`; }
const myPic = () => { const d = S.user && S.user.dp; return d && d.k === 'photo' ? { photo: d.data } : { dp: d && d.id || 'ducky' }; };
// Original little "buddy" icon: green online, red-bar busy, clock away, orange offline
function person(st) { return `<img class="stico" src="assets/status/${st}.png" alt="${st}">`; }
const agoText = ms => { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
const prevLive = {};
function trackLive() {
  S.seen = S.seen || {}; S.just = S.just || {}; let ch = false;
  CONTACTS.forEach(c => { const p = prevLive[c.id], n = live[c.id];
    if (p && p !== n) { if (n === 'offline') { S.seen[c.id] = Date.now(); ch = true; } else if (p === 'offline') S.just[c.id] = Date.now(); }
    prevLive[c.id] = n; });
  if (ch) save();
}
function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }
function applyTheme() {
  document.body.dataset.theme = S.settings.theme; document.body.dataset.layout = S.settings.layout;
  $('#chat-wrap').style.background = BGS[S.settings.bg % BGS.length];
}
let toastT;
function toast(html, onclick) {
  const t = $('#toast'); t.innerHTML = html; t.hidden = false; t.onclick = () => { t.hidden = true; onclick && onclick(); };
  clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 4200);
}
const note = text => toast(`<div>${text}</div>`);

// ---------- corner notification (bottom-right) ----------
let popT;
function popup(c, line, openId, isMsg) {
  const p = $('#popup'), st = live[c.id] || 'online';
  p.innerHTML = `<div class="ph"><img src="assets/brand/icon.png" alt=""><span>MSN3898</span><u>✕</u></div><div class="pb"><div class="pic-frame ${st}">${picInner(c)}</div><div class="pt"><b>${esc(c.name)}</b>${isMsg ? 'says:' : line}<small>${isMsg ? esc(String(line).slice(0, 40)) : '(' + STATUS[st] + ')' + (c.msg ? ' ' + esc(c.msg) : '')}</small></div></div>`;
  p.hidden = false; p.onclick = e => { p.hidden = true; if (!e.target.closest('u')) openChat(openId); };
  clearTimeout(popT); popT = setTimeout(() => p.hidden = true, 5500);
}
function updateCounter() {
  const on = CONTACTS.filter(c => !c.hidden && live[c.id] !== 'offline').length, un = Object.entries(S.unread).filter(([k]) => k !== current).reduce((a, [, v]) => a + v, 0);
  const n = $('#cc-n'); if (n) n.textContent = on + '/' + CONTACTS.filter(c => !c.hidden).length;
  const b = $('#cc-badge'); if (b) { b.hidden = !un; b.textContent = un; }
}
$('#chat-contacts').onclick = () => $('#back').click();

// ---------- sign in ----------
// Demo sign-in: any e-mail works, the password is never read or stored.
$('#signin-form').onsubmit = e => {
  e.preventDefault();
  const email = $('#in-email').value.trim(), name = (email.split('@')[0] || 'Me').slice(0, 20);
  S.user = { name, email, status: $('#in-status').value, msg: (S.user && S.user.msg) || '' };
  S.auto = $('#in-auto').checked; S.lastEmail = $('#in-rem').checked || S.auto ? email : '';
  $('#in-pass').value = ''; save();
  const first = !(S.chats.pixel || []).length;
  $('#signing').hidden = false; $('.sg-fig').innerHTML = '<img src="assets/brand/signing.gif?'+Date.now()+'" alt="Signing in">';
  setTimeout(() => { $('#signing').hidden = true; SND.signin(); enterList(first); }, 2300);
};
$('#lnk-forgot').onclick = e => { e.preventDefault(); note('Password reset arrives with real accounts (stage 2).'); };
$('#lnk-status').onclick = e => { e.preventDefault(); note('Service status: all demo services are running.'); };
$('#lnk-new').onclick = e => { e.preventDefault(); note('Creating real accounts arrives in stage 2. For now any e-mail works.'); };
function enterList(first) {
  applyTheme(); show('s-list'); renderMe(); renderList();
  if (first && !(S.chats.pixel || []).length) BOT_LINES.forEach((t, i) => setTimeout(() => addMsg('pixel', { from: 'pixel', text: t, t: Date.now() }), 900 + i * 1600));
}

// ---------- menus (File / Tools ...) ----------
function sheet(items) {
  const m = $('#menu'); m.hidden = false;
  m.innerHTML = `<div class="sheet">${items.map(([k, label]) => `<button data-k="${k}">${label}</button>`).join('')}</div>`;
  return new Promise(res => { m.onclick = e => { const b = e.target.closest('button'); m.hidden = true; res(b ? b.dataset.k : null); }; });
}
document.querySelectorAll('.xp-menu button').forEach(b => b.onclick = async () => {
  const m = b.dataset.m;
  if (m === 'tools') return openSettings();
  if (m === 'file') { const k = await sheet([['out', 'Sign out'], ['x', 'Cancel']]); if (k === 'out') doSignout(); return; }
  if (m === 'actions' && current && $('#s-chat').classList.contains('active')) {
    const k = await sheet([['nudge', '📳 Send a nudge'], ['wink', '✨ Send a wink'], ['cap', '⏳ Time capsule'], ['x', 'Cancel']]);
    if (k === 'nudge') $('#btn-nudge').click(); if (k === 'wink') $('#btn-wink').click(); if (k === 'cap') $('#btn-capsule').click(); return;
  }
  if (m === 'help') return note('MSN3898 prototype. Tap a contact to chat. Tools opens Options.');
  note(`${b.textContent} menu: coming in the next stage.`);
});

// ---------- list ----------
function renderMe() {
  const u = S.user; $('#my-name').textContent = u.name;
  $('#my-status-btn span').textContent = `(${STATUS[u.status]})`;
  $('#my-msg').value = u.msg || '';
  $('#my-dp').innerHTML = picInner(myPic()); $('#my-dp').className = 'pic-frame ' + u.status;
  $('#inbox-n').textContent = Object.values(S.unread).reduce((a, b) => a + b, 0);
}
function renderList() {
  trackLive();
  const q = $('#search').value.toLowerCase();
  const vis = CONTACTS.filter(c => !c.hidden && c.name.toLowerCase().includes(q));
  const groups = [['Online', vis.filter(c => live[c.id] !== 'offline')], ['Offline', vis.filter(c => live[c.id] === 'offline')]];
  $('#groups').innerHTML = groups.map(([n, list]) => `
    <div class="grp ${S.collapsed[n] ? 'collapsed' : ''}" data-g="${n}">
      <div class="grp-h"><i class="tbox"></i>${n} (${list.length})</div>
      <div class="items">${list.map(row).join('')}</div></div>`).join('');
  $('#groups').querySelectorAll('.grp-h').forEach(h => h.onclick = () => { const g = h.parentElement.dataset.g; S.collapsed[g] = !S.collapsed[g]; save(); renderList(); });
  $('#groups').querySelectorAll('.contact').forEach(r => r.onclick = () => openChat(r.dataset.id));
  $('#inbox-n').textContent = Object.values(S.unread).reduce((a, b) => a + b, 0); updateCounter();
}
function row(c) {
  const st = live[c.id], un = S.unread[c.id], last = (S.chats[c.id] || []).slice(-1)[0];
  const chatting = st !== 'offline' && last && !last.sys && Date.now() - last.t < 180000, seen = st === 'offline' && (S.seen || {})[c.id], long = seen && Date.now() - seen > 864e5, just = st !== 'offline' && (S.just || {})[c.id] > Date.now() - 6000;
  const np = S.settings.np && c.np && st !== 'offline' ? `<div class="np">♪ ${esc(c.np)}</div>` : '';
  const stTxt = chatting ? ' <span class="st">(chatting)</span>' : st === 'online' ? '' : ` <span class="st">(${st === 'offline' ? 'Offline' : STATUS[st]}${seen ? ' · seen ' + agoText(Date.now() - seen) : ''})</span>`;
  return `<div class="contact${long ? ' long' : ''}${just ? ' just' : ''}" data-id="${c.id}"><span class="pi">${person(chatting ? 'chat' : st)}</span><div class="dp ${st}">${ART.dp(c.dp)}</div>
    <div class="info"><div class="nm">${esc(c.name)}${stTxt}</div>${c.msg ? `<div class="pmq"><span>${E.render(c.msg)}</span></div>` : ''}${np}</div>
    ${un ? `<span class="badge">${un}</span>` : ''}</div>`;
}
$('#search').oninput = () => renderList();
$('#srch-btn').onclick = () => $('#search').focus();
$('#my-msg').onchange = e => { S.user.msg = e.target.value; save(); };
$('#my-dp').onclick = $('#my-status-btn').onclick = async () => {
  const k = await sheet(Object.entries(STATUS).map(([k, v]) => [k, `<i class="dot ${k}"></i>${v}`]));
  if (k) { S.user.status = k; save(); renderMe(); }
};
$('#add-contact').onclick = () => note('Add a contact by invite link arrives in stage 2 (real accounts).');
$('#lnk-photos').onclick = () => note('My Space: photo sharing is planned for a later stage.');
$('#lnk-today').onclick = () => note('Today: daily news tile is planned for a later stage.');
$('#list-close').onclick = () => note('Use File > Sign out to leave.');

// side strip
const stripIcons = { contacts: person('online'), capsules: '<span style="font-size:22px">⏳</span>', packs: `<span class="emo">${E.byId.gift.svg}</span>`, settings: '<span style="font-size:22px">⚙</span>' };
document.querySelectorAll('#strip button').forEach(b => {
  b.innerHTML = stripIcons[b.dataset.tab];
  b.onclick = () => {
    const t = b.dataset.tab;
    if (t === 'settings') return openSettings();
    if (t === 'packs') return note('Emoticon &amp; theme packs: premium, coming in the Money stage.');
    document.querySelectorAll('#strip button').forEach(x => x.classList.toggle('on', x === b));
    $('#groups').hidden = t !== 'contacts'; $('#capsules').hidden = t !== 'capsules'; renderCapsules();
  };
});
function renderCapsules() {
  $('#capsules').innerHTML = S.capsules.length ? S.capsules.slice().reverse().map(c => {
    const open = Date.now() >= c.at;
    return `<div class="cap"><b>To ${esc(byId(c.to).name)}</b> ${open ? '🔓 delivered' : '🔒 sealed'}<br><small>${open ? 'Opened' : 'Unlocks'} ${new Date(c.at).toLocaleString()}</small>${open ? `<div>${E.render(c.text)}</div>` : ''}</div>`;
  }).join('') : '<p class="fine">No time capsules yet. Open a chat and tap ⏳ to write a message that unlocks later.</p>';
}

// ---------- chat window ----------
const TOOLS = [
  ['invite', 'Invite', '<svg viewBox="0 0 28 28"><circle cx="11" cy="9" r="5" fill="#8fd89a" stroke="#1f9a34" stroke-width="1.5"/><path d="M2 26 C2 16 20 16 20 26Z" fill="#8fd89a" stroke="#1f9a34" stroke-width="1.5"/><circle cx="22" cy="8" r="5" fill="#fff" stroke="#1a5fd0" stroke-width="1.5"/><path d="M22 5.5V10.5M19.5 8H24.5" stroke="#1a5fd0" stroke-width="1.8"/></svg>'],
  ['files', 'Send Files', '<svg viewBox="0 0 28 28"><rect x="3" y="5" width="22" height="18" rx="3" fill="#bfe3ff" stroke="#1a5fd0" stroke-width="1.6"/><circle cx="10" cy="11" r="2.5" fill="#ffd21a"/><path d="M4 21 L11 14 L16 18 L20 13 L25 20" fill="#4aa85a" stroke="#2d7a3b"/></svg>'],
  ['video', 'Video', '<svg viewBox="0 0 28 28"><rect x="3" y="7" width="17" height="14" rx="3" fill="#cfe3ff" stroke="#1a5fd0" stroke-width="1.6"/><path d="M21 12 L26 8 V20 L21 16Z" fill="#1a5fd0"/><circle cx="11.5" cy="14" r="3.5" fill="#ffb199" stroke="#a24a2a"/></svg>'],
  ['voice', 'Voice', '<svg viewBox="0 0 28 28"><circle cx="13" cy="9" r="5" fill="#8fd89a" stroke="#1f9a34" stroke-width="1.5"/><path d="M4 26 C4 16 22 16 22 26Z" fill="#8fd89a" stroke="#1f9a34" stroke-width="1.5"/><path d="M22 6 Q26 10 22 14" fill="none" stroke="#1a5fd0" stroke-width="2"/></svg>'],
  ['act', 'Activities', '<svg viewBox="0 0 28 28"><ellipse cx="8" cy="21" rx="5" ry="3.6" fill="#7a5cff" stroke="#3a1fa8"/><path d="M13 21 V6 L24 4 V19" fill="none" stroke="#3a1fa8" stroke-width="2.4"/><ellipse cx="19" cy="19" rx="5" ry="3.6" fill="#7a5cff" stroke="#3a1fa8"/></svg>'],
  ['games', 'Games', '<svg viewBox="0 0 28 28"><rect x="4" y="4" width="14" height="20" rx="2" fill="#fff" stroke="#333" stroke-width="1.4" transform="rotate(-10 11 14)"/><path d="M11 10 L14 14 L11 18 L8 14Z" fill="#d9363e" transform="rotate(-10 11 14)"/><rect x="12" y="6" width="13" height="19" rx="2" fill="#fff" stroke="#333" stroke-width="1.4"/><path d="M18.5 11 C14 15 17 19 18.5 17 C20 19 23 15 18.5 11Z" fill="#222"/></svg>'],
];
$('#toolbar').innerHTML = TOOLS.map(([k, l, s]) => `<button type="button" data-t="${k}">${s}<span>${l}</span></button>`).join('');
$('#toolbar').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return; const k = b.dataset.t;
  if (k === 'invite') { const link = 'https://msn3898.example/invite/' + Math.random().toString(36).slice(2, 8); try { await navigator.clipboard.writeText(link); } catch { } return note(`Invite link copied (demo): ${link}<br><small>Inviting a friend will unlock a free skin.</small>`); }
  note(`${b.textContent} arrives in a later stage (real accounts, files, calls).`);
};

function openChat(id) {
  current = id; const c = byId(id); S.unread[id] = 0; save();
  $('#chat-title').textContent = `${c.name} - Conversation`;
  $('#chat-to').textContent = c.name; $('#chat-st').textContent = `(${STATUS[live[id]]})`;
  $('#pic-them').innerHTML = picInner(c); $('#pic-them').className = 'pic-frame ' + live[id];
  $('#pic-me').innerHTML = picInner(myPic()); $('#pic-me').className = 'pic-frame ' + S.user.status;
  refreshLog(); ['#emo-panel', '#wink-panel', '#stk-panel'].forEach(p => $(p).hidden = true); updateCounter();
  $('#statusbar').textContent = 'Click for new emoticons and theme packs'; $('#btn-search').dataset.q = '';
  show('s-chat');
}
function addMsg(id, m) {
  (S.chats[id] = S.chats[id] || []).push(m);
  const inChat = current === id && $('#s-chat').classList.contains('active');
  if (inChat) { renderMsg(m); scrollLog(); if (m.from !== 'me' && !m.sys) $('#statusbar').textContent = `Last message received at ${time(m.t)} on ${new Date(m.t).toLocaleDateString()}.`; }
  else if (m.from !== 'me' && !m.sys) { S.unread[id] = (S.unread[id] || 0) + 1; if ($('#s-list').classList.contains('active')) renderList(); updateCounter(); if (loggedIn()) { SND.msg(); popup(byId(id), m.kind ? 'sent you a ' + m.kind : m.text, id, true); } }
  save();
}
function renderMsg(m) {
  const log = $('#log'), d = document.createElement('div');
  if (m.sys) { d.className = 'sys'; d.innerHTML = E.render(m.text); log.append(d); return; }
  const me = m.from === 'me', nm = me ? S.user.name : byId(m.from).name;
  if (m.kind && window.renderSpecial) { d.className = 'msg ' + (me ? 'me' : ''); d.innerHTML = `<span class="nm" style="color:${me ? NAME_COLORS[S.settings.color % NAME_COLORS.length] : theirColor(m.from)}">${esc(nm)}</span> : `; window.renderSpecial(d, m); log.append(d); return; }
  const col = me ? NAME_COLORS[S.settings.color % NAME_COLORS.length] : theirColor(m.from);
  d.className = 'msg ' + (me ? 'me' : ''); d.dataset.raw = m.text.toLowerCase();
  const tick = me ? (S.settings.read && m.read ? '<span class="tick">✓✓</span>' : '<span class="tick">✓</span>') : '';
  d.innerHTML = `<span class="nm" style="color:${col}">${esc(nm)}</span> : <span class="txt">${E.render(m.text)}</span><span class="ts">${time(m.t)}</span>${tick}`;
  log.append(d);
}
const scrollLog = () => { const l = $('#log'); l.scrollTop = l.scrollHeight; };
function refreshLog() { $('#log').innerHTML = ''; (S.chats[current] || []).forEach(renderMsg); scrollLog(); }
$('#back').onclick = () => { current = null; show('s-list'); renderList(); };
$('#pics-toggle').onclick = () => { const p = $('#pics'); p.classList.toggle('off'); $('#pics-toggle').textContent = p.classList.contains('off') ? '◂' : '▸'; };

$('#composer').onsubmit = e => {
  e.preventDefault(); const inp = $('#msg'), text = inp.value.trim(); if (!text) return;
  inp.value = ''; sendText(text); inp.focus();
};
$('#msg').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#composer').requestSubmit(); } };
function sendText(text) {
  const id = current, m = { from: 'me', text, t: Date.now(), read: false };
  addMsg(id, m); setTimeout(() => { m.read = true; save(); if (current === id) refreshLog(); }, 1500);
  botReply(id, text);
}
function botReply(id, text) {
  const c = byId(id);
  if (live[id] === 'offline') { setTimeout(() => addMsg(id, { sys: true, text: `${c.name} appears offline. They'll see your message later.` }), 700); return; }
  let reply;
  if (c.bot) {
    const t = text.toLowerCase();
    reply = /\b(hi|hello|hey)\b/.test(t) ? 'Hello! Try sending me a Nudge 📳' : /help|how/.test(t) ? 'Tools > Options has themes and the Classic/Modern layout. ⏳ makes a Time Capsule!' : 'Beep boop :D I only know a few tricks. Try a wink!';
  } else reply = c.replies[Math.floor(Math.random() * c.replies.length)];
  const delay = live[id] === 'away' ? 3500 : 1600;
  setTimeout(() => { if (current === id) { $('#typing').hidden = false; $('#typing').textContent = `${c.name} is typing a message…`; scrollLog(); } }, 500);
  setTimeout(() => { $('#typing').hidden = true; addMsg(id, { from: id, text: reply, t: Date.now() }); if (current === id) SND.msg(); }, delay + 800);
}

// composer tools
$('#stk-ico').innerHTML = E.byId.party.svg; $('#emo-ico').innerHTML = E.byId.smile.svg; $('#wink-ico').innerHTML = E.byId.wink.svg; $('#gift-ico').innerHTML = E.byId.gift.svg;
$('#btn-font').onclick = () => { S.settings.color = (S.settings.color + 1) % NAME_COLORS.length; save(); $('#btn-font b').style.color = NAME_COLORS[S.settings.color]; refreshLog(); };
$('#btn-font b').style.color = NAME_COLORS[S.settings.color];
$('#btn-bg').onclick = () => { S.settings.bg = (S.settings.bg + 1) % BGS.length; save(); applyTheme(); };
$('#btn-voice').onclick = () => note('Voice clips arrive in version 2.');
$('#btn-gift').onclick = $('#statusbar').onclick = () => note('Emoticon &amp; theme packs: premium, coming in the Money stage.');
$('#btn-search').onclick = () => {
  const q = $('#msg').value.trim().toLowerCase(); let n = 0;
  document.querySelectorAll('#log .msg').forEach(m => { const h = !!q && (m.dataset.raw || '').includes(q); m.classList.toggle('hit', h); if (h) { n++; if (n === 1) m.scrollIntoView({ block: 'center' }); } });
  $('#statusbar').textContent = q ? `${n} message${n === 1 ? '' : 's'} found for "${q}".` : 'Type a word in the message box, then tap Search.';
};

// emoticon panel
$('#emo-panel').innerHTML = Object.entries(E.cats).map(([cat, ids]) => `<h4>${cat}</h4><div class="egrid">${ids.map(i => `<button type="button" data-sc="${esc(E.byId[i].sc)}" title="${i} ${esc(E.byId[i].sc)}"><span class="emo">${E.byId[i].svg}</span></button>`).join('')}</div>`).join('');
$('#emo-panel').onclick = e => { const b = e.target.closest('button'); if (b) { $('#msg').value += b.dataset.sc + ' '; $('#msg').focus(); } };
$('#btn-emo').onclick = () => { $('#wink-panel').hidden = true; $('#emo-panel').hidden = !$('#emo-panel').hidden; };

// ---------- nudge ----------
$('#btn-nudge').onclick = () => {
  const now = Date.now(); S.nudges = S.nudges.filter(t => now - t < 60000);
  if (S.nudges.length >= 3) { addMsg(current, { sys: true, text: 'You may not send a nudge that often.' }); return; }
  S.nudges.push(now); const c = byId(current);
  doShake(); addMsg(current, { sys: true, text: `You have just sent ${c.name} a nudge!` });
  if (live[current] !== 'offline' && !byId(current).real && !window.ONG) setTimeout(() => { if (Math.random() < .5) { doShake(); addMsg(current, { sys: true, text: `${c.name} just sent you a nudge!` }); } }, 2500);
};
function doShake() {
  const p = $('#phone'); p.classList.remove('shake'); void p.offsetWidth; p.classList.add('shake');
  SND.nudge(); vibrate([80, 40, 80, 40, 120]); setTimeout(() => p.classList.remove('shake'), 700);
}

// ---------- winks (animated + sound). Drop assets/winks/<id>.gif to use your own animation. ----------
const WINKS = [
  ['kiss', 'Kiss', E.big.lips], ['hearts', 'Hearts', E.byId.heart.svg], ['fireworks', 'Fireworks', E.byId.star.svg], ['mascot', 'Bouncy', E.byId.cool.svg],
  ['bow', 'Bow', E.big.bow], ['thumbs', 'Thumbs up', E.byId.thumbsup.svg], ['fire', 'Fire', E.byId.fire.svg], ['party', 'Party', E.byId.party.svg],
];
// Real animated winks (transparent WebP + own sound) listed in assets/winks/winks.json
let REAL = [];
fetch('assets/winks/winks.json').then(r => r.ok ? r.json() : []).then(j => { REAL = j; renderWinkPanel(); }).catch(() => { });
function renderWinkPanel() {
  const real = REAL.length ? `<h4>My Winks</h4><div class="wgrid">${REAL.map(w => `<button type="button" data-w="${w.id}" data-real="1" title="${w.name}"><img src="assets/winks/${w.id}.png" alt="${w.name}" loading="lazy"></button>`).join('')}</div>` : '';
  $('#wink-panel').innerHTML = `${real}<h4>${REAL.length ? 'More' : 'My Winks'}</h4><div class="wgrid">${WINKS.map(([k, n, s]) => `<button type="button" data-w="${k}" title="${n}">${s}</button>`).join('')}</div><p class="wmore">Premium packs <span class="pro">PREMIUM</span> coming soon · all unlocked for now</p>`;
}
renderWinkPanel();
$('#wink-panel').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  playWink(b.dataset.w, !!b.dataset.real);
  addMsg(current, { sys: true, text: `You sent ${byId(current).name} a ${b.title.toLowerCase()} wink!` }); $('#wink-panel').hidden = true;
};
$('#btn-wink').onclick = () => { $('#emo-panel').hidden = true; $('#wink-panel').hidden = !$('#wink-panel').hidden; };
function fxEl(html, style, ms) {
  const d = document.createElement('div'); d.className = 'fx-item'; d.innerHTML = html; Object.assign(d.style, style); $('#fx').append(d); setTimeout(() => d.remove(), ms); return d;
}
function winkSound(k) { (synth[k] ? SND[k] : SND.wink)(); }
function playWink(kind, real) {
  vibrate(60);
  const w = real && REAL.find(x => x.id === kind);
  if (!w) return builtInWink(kind);
  // animated, transparent, with its own sound; "?t=" restarts the animation each time
  const el = fxEl(`<img src="assets/winks/${kind}.webp?t=${Date.now()}" alt="" style="display:block;width:100%">`, { left: '50%', top: '42%', width: `min(${w.w}px,88%)`, transform: 'translate(-50%,-50%)' }, w.dur * 1000 + 400);
  if (S.settings.sound) { const a = new Audio(`assets/winks/${kind}.mp3`); a.play().catch(() => { }); setTimeout(() => a.pause(), w.dur * 1000 + 300); }
}
function builtInWink(kind) {
  winkSound(kind);
  const pop = (svg, w) => fxEl(`<div style="width:${w}px">${svg}</div>`, { left: `calc(50% - ${w / 2}px)`, top: '28%', animation: 'pop 2.4s ease-in-out forwards' }, 2500);
  if (kind === 'kiss') { pop(E.big.lips, 300); setTimeout(SND.kiss, 900); }
  else if (kind === 'bow') { pop(E.big.bow, 240); setTimeout(SND.bow, 600); }
  else if (kind === 'thumbs') pop(E.byId.thumbsup.svg, 200);
  else if (kind === 'fire') pop(E.byId.fire.svg, 220);
  else if (kind === 'party') pop(E.byId.party.svg, 220);
  else if (kind === 'hearts') for (let i = 0; i < 26; i++) {
    const s = 24 + Math.random() * 36;
    fxEl(`<div class="emo" style="width:${s}px;height:${s}px">${E.byId.heart.svg}</div>`, { left: Math.random() * 90 + '%', bottom: '-60px', animation: `rise ${2.4 + Math.random() * 1.8}s ease-out ${Math.random() * 1.2}s forwards`, opacity: 0 }, 5600);
  }
  else if (kind === 'fireworks') for (let b = 0; b < 4; b++) setTimeout(() => {
    const x = 15 + Math.random() * 70, y = 15 + Math.random() * 40, h = Math.random() * 360; SND.wink();
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2, r = 70 + Math.random() * 50;
      fxEl(`<div class="emo" style="width:22px;height:22px">${E.byId.star.svg}</div>`, { left: x + '%', top: y + '%', filter: `hue-rotate(${h}deg)`, '--dx': Math.cos(a) * r + 'px', '--dy': Math.sin(a) * r + 'px', animation: 'burst 1.3s ease-out forwards' }, 1400);
    }
  }, b * 600);
  else if (kind === 'mascot') {
    fxEl(`<div class="emo" style="width:110px;height:110px">${E.byId.cool.svg}</div>`, { left: 'calc(50% - 55px)', bottom: '140px', animation: 'bounce .7s ease-in-out 4' }, 2900);
    for (let i = 0; i < 4; i++) setTimeout(SND.msg, i * 700);
  }
}

// ---------- time capsule ----------
$('#btn-capsule').onclick = () => {
  const m = $('#menu'), c = byId(current); m.hidden = false;
  m.innerHTML = `<div class="sheet"><b style="padding:8px 14px">⏳ Time Capsule to ${esc(c.name)}</b>
    <label style="padding:0 14px">Message<input id="cap-text" maxlength="200" placeholder="Open me later…"></label>
    <label style="padding:0 14px">Unlocks in<select id="cap-when"><option value="1">1 minute (demo)</option><option value="60">1 hour</option><option value="1440">1 day</option><option value="10080">1 week</option><option value="525600">1 year</option></select></label>
    <button data-ok="1" class="gbtn" style="margin:8px 14px;justify-content:center">Seal capsule</button><button data-no="1">Cancel</button></div>`;
  m.onclick = e => {
    if (e.target === m || e.target.dataset.no) { m.hidden = true; return; }
    if (e.target.dataset.ok) {
      const text = $('#cap-text').value.trim(); if (!text) return;
      const at = Date.now() + (+$('#cap-when').value) * 60000;
      S.capsules.push({ to: current, text, at, done: false }); save(); m.hidden = true;
      addMsg(current, { sys: true, text: `🔒 You sealed a time capsule for ${c.name}. It unlocks ${new Date(at).toLocaleString()}.` });
    }
  };
};
setInterval(() => {
  if (!loggedIn()) return;
  S.capsules.forEach(c => {
    if (!c.done && Date.now() >= c.at) {
      c.done = true; save(); SND.unlock(); vibrate(100);
      addMsg(c.to, { from: 'me', text: `⏳ (Time capsule) ${c.text}`, t: Date.now(), read: true });
      toast(`<span class="emo">${E.byId.gift.svg}</span><div><b>Time capsule unlocked!</b><br><small>To ${esc(byId(c.to).name)}</small></div>`, () => openChat(c.to));
      renderCapsules();
    }
  });
}, 3000);

// ---------- presence simulation (sign-in toast) ----------
setInterval(() => {
  if (!loggedIn()) return;
  const pool = CONTACTS.filter(x => !x.bot && !x.real && !x.hidden); if (!pool.length) return; const c = pool[Math.floor(Math.random() * pool.length)];
  const was = live[c.id]; live[c.id] = was === 'offline' ? 'online' : (Math.random() < .3 ? 'offline' : was);
  if (was === 'offline' && live[c.id] === 'online' && S.settings.toast) {
    SND.signin(); popup(c, 'has just signed in', c.id);
  }
  if ($('#s-list').classList.contains('active')) renderList(); updateCounter();
}, 15000);

// ---------- settings ----------
function openSettings() {
  $('#set-name').value = S.user.name; $('#set-theme').value = S.settings.theme; $('#set-layout').value = S.settings.layout;
  $('#set-sound').checked = S.settings.sound; $('#set-vib').checked = S.settings.vib; $('#set-toast').checked = S.settings.toast;
  $('#set-nowplaying').checked = S.settings.np; $('#set-read').checked = S.settings.read; show('s-settings');
}
$('#settings-back').onclick = () => { S.user.name = $('#set-name').value.trim() || S.user.name; save(); show('s-list'); renderMe(); renderList(); };
const bind = (id, k, prop = 'checked') => $(id).onchange = e => { S.settings[k] = e.target[prop]; save(); applyTheme(); };
bind('#set-theme', 'theme', 'value'); bind('#set-layout', 'layout', 'value'); bind('#set-sound', 'sound'); bind('#set-vib', 'vib'); bind('#set-toast', 'toast'); bind('#set-nowplaying', 'np'); bind('#set-read', 'read');
function doSignout() { S.auto = false; save(); prefillSignin(); show('s-signin'); }
function prefillSignin() {
  const em = S.lastEmail || ''; $('#in-email').value = em; $('#in-rem').checked = !!em; $('#in-auto').checked = false; $('#in-pass').value = '';
  if (S.user) $('#in-status').value = S.user.status === 'away' ? 'online' : S.user.status;
}
$('#signout').onclick = doSignout;
$('#reset').onclick = () => { if (confirm('Reset all demo data?')) { localStorage.removeItem(KEY); location.reload(); } };

// ---------- auto-away: Away after 150 s without input, back to Online on activity ----------
let lastInput = Date.now(), autoAway = false;
['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, () => {
  lastInput = Date.now();
  if (autoAway && loggedIn()) { autoAway = false; S.user.status = 'online'; save(); if ($('#s-list').classList.contains('active')) renderMe(); }
}, { passive: true }));
setInterval(() => {
  if (loggedIn() && !autoAway && S.user.status === 'online' && Date.now() - lastInput > 150000) {
    autoAway = true; S.user.status = 'away'; save(); if ($('#s-list').classList.contains('active')) renderMe();
  }
}, 5000);

// ---------- boot ----------
const BUD = '<img src="assets/brand/buddies.png" alt="">'; $('#si-avatar').innerHTML = BUD; $('#si-ghost').innerHTML = BUD;
applyTheme();
if (S.user && S.auto) enterList(false); else { prefillSignin(); show('s-signin'); }
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
