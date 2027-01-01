'use strict';
// Groups, message delete/react, scheduled send, per-chat encryption, sign-in providers, Actions menu.

// ---------- small modal helper ----------
function ask({ title, note: n, body = '', ok = 'OK', collect = () => ({}) }) {
  return new Promise(res => {
    const m = document.createElement('div'); m.className = 'modal'; m.style.zIndex = 70;
    m.innerHTML = `<div class="dlg"><div class="xp-title"><span>${esc(title)}</span></div><div class="dlg-f">${n ? `<p style="margin:0;font-size:14px">${n}</p>` : ''}${body}<small id="ask-err" style="color:#c0261c"></small></div><div class="dlg-b"><span class="sp"></span><button class="xbtn" data-ok type="button">${ok}</button><button class="xbtn" data-no type="button">Cancel</button></div></div>`;
    $('#phone').append(m); const f = m.querySelector('input,textarea'); if (f) f.focus();
    m.onclick = e => {
      if (e.target === m || e.target.dataset.no !== undefined) { m.remove(); res(null); }
      else if (e.target.dataset.ok !== undefined) { const v = collect(m); if (v === false) return; m.remove(); res(v); }
    };
  });
}
const askErr = (m, t) => { m.querySelector('#ask-err').textContent = t; };

// ---------- chat pictures: change mine, view theirs ----------
$('#pic-me').onclick = () => openDpDialog();
$('#dp-ok').addEventListener('click', () => setTimeout(() => { $('#pic-me').innerHTML = picInner(myPic()); $('#pic-me').className = 'pic-frame ' + S.user.status; }, 0));
$('#pic-them').onclick = () => {
  const c = byId(current); if (!c) return;
  ask({ title: c.name, body: `<div style="width:200px;height:200px;margin:auto;border:1px solid var(--line);background:#fff">${picInner(c)}</div><small style="text-align:center;color:var(--muted)">Each person changes their own picture from their side.</small>`, ok: 'Close' });
};

// ---------- message ids, delete, react ----------
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const _render = renderMsg;
renderMsg = function (m) {
  _render(m); const el = $('#log').lastElementChild; if (!el || m.sys) return;
  m.id = m.id || newId(); el.dataset.mid = m.id;
  if (m.deleted) { el.classList.add('del'); el.innerHTML = '🚫 This message was deleted'; }
  else if (m.react) el.insertAdjacentHTML('beforeend', `<span class="rx">${m.react}</span>`);
};
function msgMenu(el) {
  const arr = S.chats[current] || [], m = arr.find(x => x.id === el.dataset.mid); if (!m || m.deleted) return;
  const mine = m.from === 'me', mm = $('#menu'); mm.hidden = false;
  mm.innerHTML = `<div class="sheet"><div class="react-row">${['👍', '❤️', '😂', '😮', '😢', '🙏'].map(r => `<button data-r="${r}">${r}</button>`).join('')}</div>${m.text ? '<button data-k="copy">📋 Copy text</button>' : ''}<button data-k="del">🗑 Delete for me</button>${mine ? '<button data-k="delall">🗑 Delete for everyone</button>' : ''}<button data-k="x">Cancel</button></div>`;
  mm.onclick = e => {
    const b = e.target.closest('button'); mm.hidden = true; if (!b || b.dataset.k === 'x') return;
    if (b.dataset.r) m.react = m.react === b.dataset.r ? '' : b.dataset.r;
    else if (b.dataset.k === 'copy') { try { navigator.clipboard.writeText(m.text); } catch { } }
    else if (b.dataset.k === 'del') S.chats[current] = arr.filter(x => x !== m);
    else if (b.dataset.k === 'delall') { m.deleted = true; m.text = ''; delete m.kind; if (window.onDeleteAll) window.onDeleteAll(m); }
    save(); refreshLog();
  };
}
{
  const log = $('#log'); let t, xy;
  log.addEventListener('pointerdown', e => { const el = e.target.closest('.msg'); if (!el) return; xy = [e.clientX, e.clientY]; t = setTimeout(() => { t = null; msgMenu(el); }, 550); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => log.addEventListener(ev, () => clearTimeout(t)));
  log.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - xy[0], e.clientY - xy[1]) > 10) clearTimeout(t); });
  log.addEventListener('contextmenu', e => { const el = e.target.closest('.msg'); if (el) { e.preventDefault(); clearTimeout(t); msgMenu(el); } });
}

// ---------- scheduled send (long-press Send) ----------
S.sched = S.sched || [];
{
  const sb = $('#composer .xbtn[type=submit]'); let t, fired = false;
  sb.addEventListener('pointerdown', () => { fired = false; t = setTimeout(() => { fired = true; scheduleDialog(); }, 600); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => sb.addEventListener(ev, () => clearTimeout(t)));
  sb.addEventListener('click', e => { if (fired) { e.preventDefault(); e.stopImmediatePropagation(); fired = false; } }, true);
}
async function scheduleDialog() {
  const text = $('#msg').value.trim(); if (!text) return note('Type your message first, then long-press Send to schedule it.');
  const to = current, tomorrow = new Date(Date.now() + 864e5); tomorrow.setHours(9, 0, 0, 0);
  const r = await ask({
    title: '⏰ Schedule message', note: `"${esc(text.slice(0, 80))}"`,
    body: `<label>Send<select id="sc-when"><option value="1">In 1 minute (demo)</option><option value="60">In 1 hour</option><option value="${Math.round((tomorrow - Date.now()) / 60000)}">Tomorrow at 9:00</option><option value="custom">Pick date and time…</option></select></label><label id="sc-c" hidden>Date and time<input id="sc-dt" type="datetime-local"></label>`,
    ok: 'Schedule',
    collect: m => { const w = m.querySelector('#sc-when').value; if (w !== 'custom') return Date.now() + (+w) * 60000; const v = m.querySelector('#sc-dt').value; const at = v ? new Date(v).getTime() : 0; if (!at || at < Date.now() + 30000) { askErr(m, 'Pick a time at least a minute from now.'); return false; } return at; },
  });
  if (!r) return;
  S.sched.push({ id: newId(), chat: to, text, at: r }); $('#msg').value = ''; save();
  addMsg(to, { sys: true, text: `⏰ Message scheduled for ${new Date(r).toLocaleString()}.` });
}
$('#msg').addEventListener('change', () => { });
// the Send button hint
$('#composer .xbtn[type=submit]').title = 'Tap to send. Long-press to schedule.';
setInterval(() => {
  if (!loggedIn()) return; const now = Date.now();
  S.sched.filter(s => s.at <= now && !(ENC[s.chat] && !KEYS[s.chat])).forEach(s => {
    S.sched = S.sched.filter(x => x !== s); save();
    addMsg(s.chat, { from: 'me', text: s.text, t: Date.now(), read: false }); botReply(s.chat, s.text);
    note(`⏰ Scheduled message sent to ${esc((byId(s.chat) || {}).name || 'chat')}.`); SND.unlock();
  });
}, 5000);
const _rc = renderCapsules;
renderCapsules = function () {
  _rc();
  const list = (S.sched || []).map(s => `<div class="cap"><b>⏰ To ${esc((byId(s.chat) || {}).name || '?')}</b><br><small>Sends ${new Date(s.at).toLocaleString()}</small><div>${esc(s.text)}</div><button class="xbtn" data-cancel="${s.id}" type="button" style="margin-top:6px;min-height:30px">Cancel</button></div>`).join('');
  if (list) $('#capsules').insertAdjacentHTML('beforeend', `<h4 style="margin:10px 0 4px;color:var(--accent)">Scheduled messages</h4>${list}`);
};
$('#capsules').addEventListener('click', e => { const b = e.target.closest('[data-cancel]'); if (b) { S.sched = S.sched.filter(s => s.id !== b.dataset.cancel); save(); renderCapsules(); } });

// ---------- groups ----------
S.groups = S.groups || []; S.joined = S.joined || {};
const SEED = [
  { id: 'g-90s', name: '90s Kids Forever', desc: 'Nudges, winks and old songs', pub: true, dp: 'guitar', members: ['pixel', 'mia', 'sofia', 'leo'], extra: 124 },
  { id: 'g-game', name: 'Game Night', desc: 'Tic-tac-toe champions wanted', pub: true, dp: 'soccer', members: ['pixel', 'leo', 'kai'], extra: 58 },
  { id: 'g-music', name: 'Music Lovers', desc: 'Share what you are listening to', pub: true, dp: 'sunset', members: ['pixel', 'mia', 'sofia'], extra: 212 },
  { id: 'g-study', name: 'Study Hall', desc: 'Quiet focus, quick breaks', pub: true, dp: 'chess', members: ['pixel', 'kai', 'leo'], extra: 77 },
  { id: 'g-pets', name: 'Pet Pictures', desc: 'Dogs, cats and ducks', pub: true, dp: 'dog', members: ['pixel', 'nora', 'mia'], extra: 301 },
  { id: 'g-travel', name: 'Travel Buddies', desc: 'Trips, tips and beach chairs', pub: true, dp: 'beach', members: ['pixel', 'sofia', 'zed'], extra: 95 },
];
const allGroups = () => window.ONG || [...S.groups, ...SEED];
window.groupById = id => { const g = allGroups().find(x => x.id === id); if (g) live[id] = 'online'; return g; };
window.senderFor = id => {
  const g = window.groupById(id); if (!g) return id;
  const on = g.members.filter(m => live[m] !== 'offline'), p = on.length ? on : g.members; return p[Math.floor(Math.random() * p.length)];
};
const _bot = botReply;
botReply = function (id, text) {
  const g = groupById(id); if (!g) return _bot(id, text);
  const sender = senderFor(id), c = byId(sender); if (!c) return;
  const lines = c.replies || ['Hello everyone! :D', 'Try the Games button in the toolbar!', 'Welcome to the group (*)'];
  setTimeout(() => { if (current === id) { $('#typing').hidden = false; $('#typing').textContent = `${c.name} is typing a message…`; scrollLog(); } }, 600);
  setTimeout(() => { $('#typing').hidden = true; addMsg(id, { from: sender, text: lines[Math.floor(Math.random() * lines.length)], t: Date.now() }); if (current === id) SND.msg(); }, 2000);
};
{
  const gv = document.createElement('div'); gv.id = 'grp-view'; gv.hidden = true; gv.style.cssText = 'flex:1;overflow:auto';
  gv.innerHTML = '<div class="grp-bar"><input id="grp-search" type="search" placeholder="Search groups…"><button class="xbtn" id="grp-new" type="button">＋ Create</button></div><div id="grp-list"></div>';
  $('.lwrap').append(gv);
  $('#strip [data-tab=groups]').innerHTML = '<span style="font-size:22px">👥</span>';
  $('#strip').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const t = b.dataset.tab; gv.hidden = t !== 'groups';
    if (t === 'groups') { $('#groups').hidden = true; $('#capsules').hidden = true; renderGroups(); }
  });
}
const gRow = (g, joined) => `<div class="grp-row" data-g="${g.id}"><span class="th">${ART.dp(g.dp)}</span><div class="gi"><b>${esc(g.name)}<span class="${g.pub ? 'tag-pub' : 'tag-priv'}">${g.pub ? 'PUBLIC' : 'PRIVATE'}</span></b><small>${esc(g.desc || '')} · ${g.members.length + 1 + (g.extra || 0)} members</small></div>${joined ? '' : `<button class="xbtn" data-join="${g.id}" type="button">Join</button>`}</div>`;
function renderGroups() {
  if (window.ONG && window.renderOnlineGroups) return window.renderOnlineGroups();
  const q = $('#grp-search').value.trim().toLowerCase(), match = g => !q || (g.name + ' ' + (g.desc || '')).toLowerCase().includes(q);
  const mine = [...S.groups, ...SEED.filter(g => S.joined[g.id])].filter(match), disc = SEED.filter(g => !S.joined[g.id] && g.pub && match(g));
  $('#grp-list').innerHTML = `<div class="grp-h2">My groups (${mine.length})</div>${mine.map(g => gRow(g, true)).join('') || '<p class="fine">No groups yet. Create one or join a public group below.</p>'}<div class="grp-h2">Discover public groups</div>${disc.map(g => gRow(g, false)).join('') || '<p class="fine">No public groups match your search.</p>'}`;
}
$('#grp-search').oninput = renderGroups;
$('#grp-list').onclick = e => {
  const j = e.target.closest('[data-join]');
  if (j) { S.joined[j.dataset.join] = true; save(); renderGroups(); return note(`Joined "${esc(groupById(j.dataset.join).name)}".`); }
  const r = e.target.closest('[data-g]'); if (r) openChat(r.dataset.g);
};
$('#grp-new').onclick = async () => {
  const r = await ask({
    title: 'Create a group', ok: 'Create',
    body: `<label>Group name<input id="g-name" maxlength="30"></label><label>Description<input id="g-desc" maxlength="60"></label><div class="rad"><label><input type="radio" name="vis" value="pub" checked> Public</label><label><input type="radio" name="vis" value="priv"> Private</label></div><small style="color:var(--muted)">Public: anyone can find it in group search and join. Private: only people you invite with the link.</small><small style="color:var(--muted)">Add members:</small><div class="chk-list">${CONTACTS.filter(c => !c.bot).map(c => `<label><input type="checkbox" value="${c.id}"> ${esc(c.name)}</label>`).join('')}</div>`,
    collect: m => { const name = m.querySelector('#g-name').value.trim(); if (!name) { askErr(m, 'Give the group a name.'); return false; } return { name, desc: m.querySelector('#g-desc').value.trim(), pub: m.querySelector('input[name=vis]:checked').value === 'pub', members: [...m.querySelectorAll('.chk-list input:checked')].map(i => i.value) }; },
  });
  if (!r) return;
  const g = { id: 'g-' + Date.now().toString(36), ...r, owner: 'me', dp: ART.DPS[Math.floor(Math.random() * ART.DPS.length)].id, members: ['pixel', ...r.members] };
  S.groups.push(g); save(); renderGroups();
  addMsg(g.id, { from: 'pixel', text: `Welcome to ${g.name}! This group is ${g.pub ? 'public (anyone can find it)' : 'private (invite only)'}. :)`, t: Date.now() });
  openChat(g.id);
};

// ---------- chat lock / encryption ----------
const ENC = JSON.parse(localStorage.getItem('msn3898-enc') || '{}'), KEYS = {};
const saveEnc = () => localStorage.setItem('msn3898-enc', JSON.stringify(ENC));
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveKey(pass, salt) {
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encObj(key, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)))) }; }
async function decObj(key, o) { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, key, unb64(o.ct)))); }
window.encStrip = chats => { const c = { ...chats }; Object.keys(ENC).forEach(id => { c[id] = []; }); return c; };
const flushOne = async id => { if (KEYS[id]) localStorage.setItem('msn3898-encd-' + id, JSON.stringify(await encObj(KEYS[id], S.chats[id] || []))); };
let flT; window.encFlush = () => { clearTimeout(flT); flT = setTimeout(() => Object.keys(ENC).forEach(flushOne), 250); };
const _popup = popup;
popup = function (c, line, openId, isMsg) { _popup(c, isMsg && ENC[openId] ? '🔒 Encrypted message' : line, openId, isMsg); };
async function unlockChat(id) {
  const pass = await ask({ title: '🔓 Unlock chat', body: '<label>Passphrase<input id="pp" type="password" autocomplete="off"></label>', ok: 'Unlock', collect: m => m.querySelector('#pp').value || false });
  if (!pass) return false;
  try {
    const key = await deriveKey(pass, unb64(ENC[id].salt)), raw = localStorage.getItem('msn3898-encd-' + id);
    S.chats[id] = raw ? await decObj(key, JSON.parse(raw)) : []; KEYS[id] = key; return true;
  } catch { note('Wrong passphrase.'); return false; }
}
async function enableEnc(id) {
  const pass = await ask({
    title: '🔒 Encrypt this chat', ok: 'Encrypt',
    note: 'Messages in this chat will be stored <b>encrypted on this device</b> (AES-256-GCM, key made from your passphrase). If you forget the passphrase they cannot be recovered. This protects history on this phone; it is <b>not</b> end-to-end encryption between people (that needs the online version).',
    body: '<label>Passphrase (6+ characters)<input id="p1" type="password" autocomplete="off"></label><label>Repeat passphrase<input id="p2" type="password" autocomplete="off"></label>',
    collect: m => { const a = m.querySelector('#p1').value, b = m.querySelector('#p2').value; if (a.length < 6) { askErr(m, 'Use at least 6 characters.'); return false; } if (a !== b) { askErr(m, 'The passphrases do not match.'); return false; } return a; },
  });
  if (!pass) return;
  const salt = crypto.getRandomValues(new Uint8Array(16)); KEYS[id] = await deriveKey(pass, salt); ENC[id] = { salt: b64(salt) }; saveEnc(); save();
  addMsg(id, { sys: true, text: '🔒 This chat is now encrypted on this device.' }); $('#chat-title').textContent += ' 🔒';
}
async function lockNow(id) { await flushOne(id); delete KEYS[id]; S.chats[id] = []; $('#back').click(); note('Chat locked. Open it again to unlock.'); }
function removeEnc(id) { delete ENC[id]; delete KEYS[id]; localStorage.removeItem('msn3898-encd-' + id); saveEnc(); save(); $('#chat-title').textContent = $('#chat-title').textContent.replace(' 🔒', ''); note('Encryption removed. This chat is stored normally again.'); }
const _open = openChat;
openChat = function (id) {
  if (ENC[id] && !KEYS[id]) { unlockChat(id).then(ok => { if (ok) openChat(id); }); return; }
  _open(id);
  const g = groupById(id);
  if (g) { $('#chat-st').textContent = `(${g.members.length + 1 + (g.extra || 0)} members · ${g.pub ? 'Public' : 'Private'})`; $('#chat-title').textContent = g.name + ' - Group'; }
  if (ENC[id]) $('#chat-title').textContent += ' 🔒';
};

// ---------- Actions menu (chat) ----------
$('#s-chat .xp-menu [data-m=actions]').addEventListener('click', async e => {
  e.stopImmediatePropagation(); const id = current, g = groupById(id);
  const items = [['nudge', '📳 Send a nudge'], ['wink', '✨ Send a wink'], ['games', '🎮 Play a game'], ['web', '🌐 Search / browse the web'], ['find', '🔍 Search in conversation'], ['cap', '⏳ Time capsule']];
  if (g) items.push(['invite', '🔗 Copy invite link'], ['leave', g.owner === 'me' ? '🗑 Delete group' : '🚪 Leave group']);
  if (!ENC[id]) items.push(['enc', '🔒 Encrypt this chat…']); else if (KEYS[id]) items.push(['lock', '🔒 Lock this chat now'], ['encoff', '🔓 Remove encryption']);
  if (window.extraActions) items.push(...window.extraActions(id));
  items.push(['clear', '🧹 Clear conversation'], ['x', 'Cancel']);
  const k = await sheet(items);
  if (window.onAction && await window.onAction(k, id)) return;
  if (k === 'nudge') $('#btn-nudge').click(); else if (k === 'wink') $('#btn-wink').click(); else if (k === 'cap') $('#btn-capsule').click();
  else if (k === 'games') openGames(); else if (k === 'web') openWeb();
  else if (k === 'find') { const r = await ask({ title: 'Search in conversation', body: '<label>Find<input id="q" autocomplete="off"></label>', ok: 'Find', collect: m => m.querySelector('#q').value.trim() || false }); if (r) { const q = r.toLowerCase(); let n = 0; document.querySelectorAll('#log .msg').forEach(m => { const h = (m.dataset.raw || '').includes(q); m.classList.toggle('hit', h); if (h && ++n === 1) m.scrollIntoView({ block: 'center' }); }); $('#statusbar').textContent = `${n} message${n === 1 ? '' : 's'} found for "${r}".`; } }
  else if (k === 'invite') { const link = `https://msn3898.example/g/${id}`; try { await navigator.clipboard.writeText(link); } catch { } note(`Invite link copied (demo): ${esc(link)}`); }
  else if (k === 'leave') { if (g.owner === 'me') S.groups = S.groups.filter(x => x !== g); else S.joined[id] = false; delete S.chats[id]; save(); $('#back').click(); renderGroups(); }
  else if (k === 'enc') enableEnc(id); else if (k === 'lock') lockNow(id); else if (k === 'encoff') removeEnc(id);
  else if (k === 'clear') { if (confirm('Clear this conversation on this device?')) { S.chats[id] = []; save(); refreshLog(); } }
}, true);

// ---------- sign in with Google / Facebook / Apple / phone ----------
const CFG = window.MSN_CONFIG || {}; let sbClient = null;
async function getSb() {
  if (sbClient) return sbClient; if (!CFG.supabaseUrl || !CFG.supabaseAnonKey) return null;
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'; s.onload = ok; s.onerror = no; document.head.append(s); });
  return (sbClient = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey));
}
function providerSignIn(name, provider, email = '') {
  S.user = { name: String(name).slice(0, 20), email, provider, status: $('#in-status').value, msg: (S.user && S.user.msg) || '' }; save();
  const first = !(S.chats.pixel || []).length; $('#signing').hidden = false; $('.sg-fig').innerHTML = '<img src="assets/brand/signing.gif?'+Date.now()+'" alt="Signing in">';
  setTimeout(() => { $('#signing').hidden = true; SND.signin(); enterList(first); }, 2300);
}
// Email + password through Supabase (only when config.js is filled in; otherwise the demo form is used)
$('#s-signin form').addEventListener('submit', async e => {
  if (!CFG.supabaseUrl) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const email = $('#in-email').value.trim(), pw = $('#in-pass').value;
  if (!/^\S+@\S+\.\S+$/.test(email)) return note('Please type a real e-mail address.');
  if (pw.length < 6) return note('Password needs at least 6 characters.');
  const client = await getSb().catch(() => null); if (!client) return note('Could not reach the online service. Check your internet.');
  try {
    let r = await client.auth.signInWithPassword({ email, password: pw });
    if (r.error) {
      if (!/invalid login/i.test(r.error.message)) throw r.error;
      const yes = await ask({ title: 'New here?', note: `No account matches <b>${esc(email)}</b> with that password. Create a new account with this e-mail and password?`, ok: 'Create account' });
      if (!yes) return;
      r = await client.auth.signUp({ email, password: pw });
      if (r.error) throw r.error;
      if (!r.data.session) return note('Account created. Check your e-mail and tap the confirmation link, then sign in.');
    }
    providerSignIn(email.split('@')[0], 'email', email);
  } catch (err) { note('Sign-in failed: ' + esc(err.message || String(err))); }
}, true);
document.querySelectorAll('.si-sb button').forEach(b => b.onclick = async () => {
  const p = b.dataset.p, label = { google: 'Google', facebook: 'Facebook', apple: 'Apple', phone: 'phone number' }[p];
  const client = await getSb().catch(() => null);
  if (!client) {
    let who = (p === 'phone' ? 'Phone' : label) + ' user';
    if (p === 'phone') { const r = await ask({ title: 'Sign in with phone number', note: 'Online sign-in is <b>not set up yet</b>, so this is a demo: no SMS is sent.', body: '<label>Phone number<input id="ph" type="tel" placeholder="+1 555 123 4567"></label>', collect: m => m.querySelector('#ph').value.trim() || false }); if (!r) return; who = r; }
    else if (!await ask({ title: `Sign in with ${label}`, note: `Online sign-in is <b>not set up yet</b>, so this creates a demo profile on this device. To enable real ${label} sign-in, follow SETUP.md.`, ok: 'Continue as demo' })) return;
    return providerSignIn(who, p);
  }
  try {
    if (p === 'phone') {
      const ph = await ask({ title: 'Sign in with phone number', body: '<label>Phone number (with country code)<input id="ph" type="tel" placeholder="+1 555 123 4567"></label>', collect: m => m.querySelector('#ph').value.trim() || false }); if (!ph) return;
      const { error } = await client.auth.signInWithOtp({ phone: ph }); if (error) throw error;
      const code = await ask({ title: 'Enter the code', note: 'We sent a code by SMS.', body: '<label>Code<input id="cd" inputmode="numeric" autocomplete="one-time-code"></label>', collect: m => m.querySelector('#cd').value.trim() || false }); if (!code) return;
      const r = await client.auth.verifyOtp({ phone: ph, token: code, type: 'sms' }); if (r.error) throw r.error; providerSignIn(ph, 'phone');
    } else { const { error } = await client.auth.signInWithOAuth({ provider: p, options: { redirectTo: location.origin + location.pathname } }); if (error) throw error; }
  } catch (e) { note('Sign-in failed: ' + esc(e.message || String(e))); }
});
getSb().then(async c => { if (!c) return; const { data } = await c.auth.getSession(); const u = data && data.session && data.session.user; if (u && !loggedIn()) providerSignIn((u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || (u.email || 'user').split('@')[0], (u.app_metadata && u.app_metadata.provider) || 'online'); }).catch(() => { });

// ---------- status icon in the chat header ("To: [icon] Name") ----------
{
  $('#chat-to').insertAdjacentHTML('beforebegin', '<span id="chat-ico"></span>');
  const upd = () => {
    if (!current) return; const st = live[current] || 'online', last = (S.chats[current] || []).slice(-1)[0];
    const chatting = st !== 'offline' && last && !last.sys && Date.now() - last.t < 180000;
    $('#chat-ico').innerHTML = person(chatting ? 'chat' : st);
  };
  const _oc = openChat; openChat = function (id) { _oc(id); upd(); };
  setInterval(upd, 3000);
}

// ---------- scrolling personal messages + profile editing ----------
window.runMarquees = root => requestAnimationFrame(() => (root || document).querySelectorAll('.pmq').forEach(box => {
  box.classList.remove('run'); const s = box.firstElementChild; if (!s) return;
  const d = s.scrollWidth - box.clientWidth; if (d > 4) { box.style.setProperty('--d', -(d + 10) + 'px'); box.style.setProperty('--t', Math.max(5, d / 22 + 3) + 's'); box.classList.add('run'); }
}));
{
  const _rl = renderList; renderList = function () { _rl(); runMarquees($('#groups')); };
  const mi = $('#my-msg'), fit = () => {
    mi.classList.remove('mq-run'); if (document.activeElement === mi) return;
    const d = mi.scrollWidth - mi.clientWidth; if (d > 4) { mi.style.setProperty('--d', -(d + 10) + 'px'); mi.style.setProperty('--t', Math.max(5, d / 22 + 3) + 's'); mi.classList.add('mq-run'); }
  };
  mi.addEventListener('focus', () => mi.classList.remove('mq-run')); mi.addEventListener('blur', () => setTimeout(fit, 50));
  const _rm = renderMe; renderMe = function () { _rm(); setTimeout(fit, 60); };
  window.fitMyMsg = fit;
  // tap my name to edit my nickname + personal message (general: what everyone sees unless a chat has its own)
  $('#my-name').onclick = async () => {
    const r = await ask({
      title: 'My name & message', ok: 'Save',
      note: 'This is what your contacts see. You can also set a different name and message for one chat from that chat\'s Actions menu.',
      body: `<label>Nickname<input id="pn" maxlength="30" value="${esc(S.user.name || '')}"></label><label>Personal message<input id="pmm" maxlength="120" value="${esc(S.user.msg || '')}"></label>`,
      collect: m => { const n = m.querySelector('#pn').value.trim(); if (!n) { askErr(m, 'Please type a nickname.'); return false; } return { n, msg: m.querySelector('#pmm').value.trim() }; },
    });
    if (!r) return; S.user.name = r.n; S.user.msg = r.msg; save(); renderMe();
  };
  // the other person's personal message under "To:" in a chat
  const upd = () => {
    const el = $('#chat-pm'), c = current && byId(current), txt = c ? (c.msg || c.desc || '') : '';
    if (!c || !txt) { el.hidden = true; el.innerHTML = ''; return; }
    if (el.dataset.t !== txt) { el.dataset.t = txt; el.innerHTML = `<span>${E.render(txt)}</span>`; el.hidden = false; runMarquees(el.parentElement); }
  };
  const _oc3 = openChat; openChat = function (id) { $('#chat-pm').dataset.t = ''; _oc3(id); upd(); };
  setInterval(upd, 2000);
}
