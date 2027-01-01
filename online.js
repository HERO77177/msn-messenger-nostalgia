'use strict';
// Real accounts (Supabase): friends, live messages, winks/nudges, photos/voice/stickers, groups, status, notifications.
// Active only after a real e-mail sign-in. Everything else in the app keeps working offline/demo.

let ONLINE = false, ME = null, SB = null, pch = null, pstate = {}, firstSync = true, lastPush = '', lastStatus = '';
let ovT = null, pushState = 'off', hideT = null, pollSince = 0, rtState = 'starting', pollTick = 0, groupsT = null;
const asked = new Set(), MEDIA = 'chat-media';
const cid = uid => 'u-' + uid;
const isGroupId = id => String(id).startsWith('g-');
const realContacts = () => CONTACTS.filter(c => c.real);
const haveSid = (id, sid) => (S.chats[id] || []).some(x => x.sid === sid);

async function startOnline() {
  if (ONLINE || !S.user) return;
  const client = await getSb().catch(() => null); if (!client) return;
  const { data } = await client.auth.getSession(); if (!data.session) return;
  ONLINE = true; SB = client; ME = data.session.user; window.ONG = [];
  CONTACTS.splice(0, CONTACTS.length, ...CONTACTS.filter(c => c.bot)); // online mode: Pixel helper bot + real friends only
  const { data: prof } = await SB.from('profiles').select('*').eq('id', ME.id).single();
  if (prof) { S.user.name = prof.display_name; if (prof.personal_message) S.user.msg = prof.personal_message; }
  save(); snapshot();
  await loadFriends(); await loadGroups(); await loadHistory();
  subscribe(); setInterval(poll, 3000);
  if ($('#s-list').classList.contains('active')) { renderMe(); renderList(); }
  setTimeout(askNotify, 4000);
}
const snapshot = () => { lastPush = JSON.stringify([S.user.name, S.user.msg || '', S.user.status]); };

// ---------- group-mates who are not friends: hidden contacts so names/pictures resolve ----------
function ensureMember(uid, p) {
  const id = cid(uid); let c = CONTACTS.find(x => x.id === id);
  if (!c) { c = { id, uid, hidden: true, member: true, replies: [], np: '', msg: '', name: 'Member', dp: 'daisy' }; CONTACTS.push(c); live[id] = 'online'; }
  if (p) Object.assign(c, { name: p.display_name, dp: p.avatar || 'daisy' });
  c.member = true; return c;
}

// ---------- friends ----------
// what I see for a friend: the name/message THEY chose for me (per-chat override) or their general ones
const applyProfile = c => { c.name = (c.ov && c.ov.display_name) || c.gname || c.name; c.msg = (c.ov && c.ov.personal_message) || c.gmsg || ''; };
async function loadFriends() {
  const { data: fr } = await SB.from('friendships').select('*'); if (!fr) return;
  const ids = [...new Set(fr.map(f => f.requester === ME.id ? f.addressee : f.requester))];
  const { data: ps } = ids.length ? await SB.from('profiles').select('*').in('id', ids) : { data: [] };
  const pm = Object.fromEntries((ps || []).map(p => [p.id, p]));
  const { data: ovs } = await SB.from('profile_overrides').select('*'), ovIn = {}, ovOut = {};
  (ovs || []).forEach(x => { if (x.viewer === ME.id) ovIn[x.owner] = x; else ovOut[x.viewer] = x; });
  for (const f of fr) {
    const uid = f.requester === ME.id ? f.addressee : f.requester, p = pm[uid]; if (!p) continue; const id = cid(uid);
    if (f.status === 'accepted') {
      let c = CONTACTS.find(x => x.id === id);
      if (!c) { c = { id, uid, replies: [], np: '' }; CONTACTS.push(c); }
      Object.assign(c, { real: true, hidden: false, gname: p.display_name, gmsg: p.personal_message || '', dp: p.avatar || 'daisy', ov: ovIn[uid] || null, myov: ovOut[uid] || null }); applyProfile(c);
      live[id] = pstate[uid] || 'offline';
    } else if (f.addressee === ME.id && !asked.has(f.id)) { asked.add(f.id); askRequest(f, p); }
  }
  const keep = new Set(fr.filter(f => f.status === 'accepted').map(f => cid(f.requester === ME.id ? f.addressee : f.requester)));
  realContacts().filter(c => !keep.has(c.id)).forEach(c => {
    if (c.member) { c.real = false; c.hidden = true; live[c.id] = 'online'; } else { CONTACTS.splice(CONTACTS.indexOf(c), 1); delete live[c.id]; }
    if (current === c.id) $('#back').click();
  });
  if ($('#s-list').classList.contains('active')) renderList(); updateCounter();
}
async function askRequest(f, p) {
  const yes = await ask({ title: '👥 Friend request', note: `<b>${esc(p.display_name)}</b> wants to add you as a contact.`, ok: 'Accept' });
  if (!yes) return note('Request kept. You will be asked again next time you sign in.');
  const { error } = await SB.from('friendships').update({ status: 'accepted' }).eq('id', f.id);
  if (error) return note('Could not accept: ' + esc(error.message));
  note(`You and ${esc(p.display_name)} are now contacts.`); loadFriends();
}
$('#add-contact').onclick = async () => {
  if (!ONLINE) return note('Sign in with your e-mail account to add real friends.');
  const email = await ask({ title: 'Add a contact', note: 'Type the e-mail they used to sign up for MSN3898.', body: '<label>Friend\'s e-mail<input id="fe" type="email" autocapitalize="off" autocomplete="off"></label>', ok: 'Send request', collect: m => m.querySelector('#fe').value.trim() || false });
  if (!email) return;
  const { data, error } = await SB.rpc('find_user_by_email', { p_email: email });
  if (error) return note('Search failed: ' + esc(error.message));
  if (!data || !data.length) return note('Nobody has signed up with that e-mail yet. Ask them to create an account first.');
  const { error: e2 } = await SB.from('friendships').insert({ addressee: data[0].id });
  if (e2) return note(e2.code === '23505' ? 'You already sent a request, or you are already contacts.' : 'Could not send: ' + esc(e2.message));
  note(`Request sent to <b>${esc(data[0].display_name)}</b>. They will appear in your list when they accept.`);
};

// ---------- where does a chat go? (friend or group) ----------
function target(id) {
  if (!ONLINE) return null;
  if (isGroupId(id)) { const g = (window.ONG || []).find(x => x.id === id); return g ? { table: 'group_messages', to: { group_id: g.gid }, folder: g.gid, group: true } : null; }
  const c = CONTACTS.find(x => x.id === id); return c && c.real ? { table: 'messages', to: { recipient: c.uid }, folder: c.uid } : null;
}
async function pushRow(id, m, fields) {
  const t = target(id); if (!t) return false; m.sent = true;
  const { data, error } = await SB.from(t.table).insert({ ...t.to, ...fields }).select().single();
  if (error) { m.failed = true; note('Message not sent: ' + esc(error.message)); return false; }
  m.sid = data.id; save(); return true;
}
async function upload(t, blob) {
  const mime = (blob.type || 'application/octet-stream').split(';')[0];
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3' }[mime] || 'bin';
  const path = `${ME.id}/${t.folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await SB.storage.from(MEDIA).upload(path, blob, { contentType: mime }); if (error) throw error; return path;
}
async function sendRich(id, m) {
  m.sent = true;
  try {
    if (m.kind === 'sticker') {
      const s = findStk(m.stk), t = target(id);
      if (s && !s.fn) { // a sticker the user made: upload its picture (and sound)
        const img = await upload(t, await mGet(s.img)), snd = s.snd ? await upload(t, await mGet(s.snd)) : null;
        return pushRow(id, m, { kind: 'sticker', body: s.name, payload: { custom: true, name: s.name, img, snd } });
      }
      return pushRow(id, m, { kind: 'sticker', body: '', payload: { stk: m.stk } });
    }
    const blob = await mGet(m.media); if (!blob) throw new Error('file not found');
    const path = await upload(target(id), blob);
    return pushRow(id, m, { kind: m.kind, body: '', payload: { path, mime: blob.type || '', dur: m.dur || 0 } });
  } catch (e) { m.failed = true; note('Could not send: ' + esc(e.message || String(e))); }
}
// text + links go through botReply (that is how the app sends them); stickers/photos/voice through addMsg
const _bot2 = botReply;
botReply = function (id, text) {
  if (!target(id)) return _bot2(id, text);
  const m = [...(S.chats[id] || [])].reverse().find(x => x.from === 'me' && !x.sid && !x.sent && !x.sys); if (!m) return;
  if (m.kind === 'link') pushRow(id, m, { kind: 'link', body: m.title || '', payload: { url: m.url, title: m.title, snippet: m.snippet } });
  else if (!m.kind) pushRow(id, m, { body: m.text });
};
const _add = addMsg;
addMsg = function (id, m) {
  _add(id, m);
  if (ONLINE && m && m.from === 'me' && !m.sid && !m.sent && !m.sys && ['sticker', 'photo', 'voice'].includes(m.kind) && target(id)) sendRich(id, m);
};
// winks and nudges: send in addition to the local animation
$('#wink-panel').addEventListener('click', e => {
  const b = e.target.closest('button'), t = b && current && target(current); if (!t) return;
  SB.from(t.table).insert({ ...t.to, kind: 'wink', body: b.title || '', payload: { id: b.dataset.w, real: !!b.dataset.real, name: b.title || '' } }).then(({ error }) => { if (error) note('Wink not sent: ' + esc(error.message)); });
}, true);
$('#btn-nudge').addEventListener('click', () => {
  const t = current && target(current); if (!t) return;
  if (S.nudges.filter(x => Date.now() - x < 60000).length >= 3) return;
  SB.from(t.table).insert({ ...t.to, kind: 'nudge', body: '', payload: {} }).then(({ error }) => { if (error) note('Nudge not sent: ' + esc(error.message)); });
}, true);

// ---------- receiving ----------
const toLocal = r => {
  const mine = r.sender === ME.id, p = r.payload || {}, m = { sid: r.id, from: mine ? 'me' : cid(r.sender), t: +new Date(r.created_at), read: true };
  if (r.deleted) { m.deleted = true; m.text = ''; return m; }
  const who = mine ? 'You' : (CONTACTS.find(c => c.id === m.from) || {}).name || 'Someone';
  if (r.kind === 'link') Object.assign(m, { kind: 'link', url: p.url, title: p.title || r.body, snippet: p.snippet || '' });
  else if (r.kind === 'sticker') Object.assign(m, p.custom ? { kind: 'sticker', stk: 'x-' + r.id, rname: p.name, rimg: 'r:' + p.img, rsnd: p.snd ? 'r:' + p.snd : null } : { kind: 'sticker', stk: p.stk });
  else if (r.kind === 'photo') Object.assign(m, { kind: 'photo', media: 'r:' + p.path });
  else if (r.kind === 'voice') Object.assign(m, { kind: 'voice', media: 'r:' + p.path, dur: p.dur || 0 });
  else if (r.kind === 'wink') Object.assign(m, { sys: true, nk: 'wink', wink: p, text: `${who} sent you a ${(p.name || 'wink').toLowerCase().replace(/ wink$/, '')} wink!` });
  else if (r.kind === 'nudge') Object.assign(m, { sys: true, nk: 'nudge', text: `${who} just sent you a nudge!` });
  else m.text = r.body;
  return m;
};
const _mURL = mURL; // photos/voice/stickers received from others are downloaded on first use
mURL = async function (id) {
  const u = await _mURL(id); if (u || !String(id || '').startsWith('r:') || !SB) return u;
  try { const { data, error } = await SB.storage.from(MEDIA).download(id.slice(2)); if (error || !data) return null; await mPut(id, data); return await _mURL(id); } catch { return null; }
};
const _rs2 = window.renderSpecial;
window.renderSpecial = function (d, m) {
  if (m.kind === 'sticker' && m.rimg) {
    d.insertAdjacentHTML('beforeend', `<span class="stk-msg"><img data-m="${m.rimg}" alt=""><small>${esc(m.rname || 'Sticker')}</small></span><span class="ts">${time(m.t)}</span>`);
    d.querySelector('.stk-msg').onclick = async () => { if (m.rsnd) playUrl(await mURL(m.rsnd)); else synth.msg(); }; hydrate(d); return;
  }
  _rs2(d, m);
};
function notifySystem(title, body, id) {
  if (!pushWanted()) return;
  if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
  navigator.serviceWorker.ready.then(reg => reg.showNotification(title, { body, icon: 'assets/brand/icon-192.png', badge: 'assets/brand/icon-192.png', tag: id, renotify: true, data: { id } }))
    .catch(() => { try { new Notification(title, { body }); } catch { } });
}
function handleIncoming(id, r) {
  const m = toLocal(r), sender = byId(m.from), grp = isGroupId(id), line = m.nk ? m.text : m.kind ? `sent you a ${m.kind}` : m.text;
  if (m.nk) {
    if (grp) m.text = m.text.replace('sent you', 'sent the group');
    addMsg(id, m);
    if (m.nk === 'nudge') doShake();
    else if (current === id && !document.hidden) playWink(m.wink.id, !!m.wink.real);
    else { S.pw = S.pw || {}; S.pw[id] = { w: m.wink, t: Date.now() }; }
    if (current !== id || document.hidden) { SND.msg(); if (sender) popup(sender, m.text.replace(/^.*? (sent|just)/, '$1'), id, true); }
  } else { addMsg(id, m); if (current === id && !document.hidden) SND.msg(); }
  notifySystem(grp ? `${(byId(id) || {}).name} · ${(sender || {}).name}` : (sender || {}).name || 'MSN3898', ENC[id] ? 'New message' : (m.text || line), id);
}
async function incoming(r) {
  const id = cid(r.sender); let c = CONTACTS.find(x => x.id === id && x.real);
  if (!c) { await loadFriends(); c = CONTACTS.find(x => x.id === id && x.real); } if (!c || haveSid(id, r.id)) return;
  handleIncoming(id, r);
}
async function incomingGroup(r, retry) {
  if (r.sender === ME.id) return; const id = 'g-' + r.group_id;
  if (!(window.ONG || []).some(g => g.id === id)) { if (!retry) { await loadGroups(); incomingGroup(r, true); } return; }
  if (haveSid(id, r.id)) return;
  if (!CONTACTS.some(c => c.id === cid(r.sender))) {
    const { data } = await SB.from('profiles').select('*').eq('id', r.sender).single(); ensureMember(r.sender, data || { display_name: 'Member' });
  }
  handleIncoming(id, r);
}
const advance = r => { pollSince = Math.max(pollSince, +new Date(r.created_at)); };
async function loadHistory() {
  const since = S.lastSync || 0, mk = (rows, grp) => rows.reverse().forEach(r => {
    advance(r); const id = grp ? 'g-' + r.group_id : cid(r.sender === ME.id ? r.recipient : r.sender);
    if (grp ? !(window.ONG || []).some(g => g.id === id) : !CONTACTS.some(c => c.id === id && c.real)) return;
    const list = (S.chats[id] = S.chats[id] || []), have = list.find(x => x.sid === r.id);
    if (have) { if (r.deleted && !have.deleted) { have.deleted = true; have.text = ''; delete have.kind; } return; }
    if ((r.kind === 'wink' || r.kind === 'nudge') && r.sender === ME.id) return; // already shown locally when sent
    if (grp && r.sender !== ME.id && !CONTACTS.some(c => c.id === cid(r.sender))) ensureMember(r.sender, null);
    const m = toLocal(r); if (m.nk && r.sender !== ME.id) m.text = m.text.replace(/ just sent you a nudge!| sent you a [^!]*wink!/, x => grp ? x.replace('sent you', 'sent the group') : x);
    list.push(m); if (r.sender !== ME.id && +new Date(r.created_at) > since && !m.sys) S.unread[id] = (S.unread[id] || 0) + 1;
  });
  const a = await SB.from('messages').select('*').order('created_at', { ascending: false }).limit(500); mk(a.data || [], false);
  if ((window.ONG || []).length) { const b = await SB.from('group_messages').select('*').order('created_at', { ascending: false }).limit(500); mk(b.data || [], true); }
  Object.values(S.chats).forEach(l => l.sort((x, y) => x.t - y.t));
  if (!pollSince) pollSince = Date.now() - 600000;
  S.lastSync = Date.now(); save();
}
// backup to live updates: ask the server every 3 s, so messages arrive even if the live connection is blocked
async function poll() {
  if (!ONLINE) return; pollTick++;
  try {
    const since = new Date(pollSince).toISOString();
    const [a, b] = await Promise.all([
      SB.from('messages').select('*').gt('created_at', since).order('created_at').limit(100),
      (window.ONG || []).length ? SB.from('group_messages').select('*').gt('created_at', since).order('created_at').limit(100) : { data: [] }]);
    for (const r of a.data || []) { advance(r); if (r.sender !== ME.id) await incoming(r); }
    for (const r of b.data || []) { advance(r); await incomingGroup(r); }
    if (pollTick % 5 === 0) await loadFriends();
    if (pollTick % 10 === 0) await loadGroups();
  } catch { }
}
window.onDeleteAll = m => { if (ONLINE && m.sid && current) SB.from(isGroupId(current) ? 'group_messages' : 'messages').update({ deleted: true }).eq('id', m.sid).then(() => { }); };
const _oc2 = openChat; // play a wink that arrived while you were elsewhere
openChat = function (id) {
  _oc2(id); const pw = (S.pw || {})[id];
  if (pw) { delete S.pw[id]; if (Date.now() - pw.t < 180000) setTimeout(() => playWink(pw.w.id, !!pw.w.real), 500); }
};

// ---------- live updates + presence ----------
function subscribe() {
  const markDel = (id, sid) => { const m = (S.chats[id] || []).find(x => x.sid === sid); if (m) { m.deleted = true; m.text = ''; delete m.kind; save(); if (current === id) refreshLog(); } };
  const reGroups = () => { clearTimeout(groupsT); groupsT = setTimeout(loadGroups, 600); };
  SB.channel('db-' + ME.id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `recipient=eq.${ME.id}` }, p => { advance(p.new); incoming(p.new); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `recipient=eq.${ME.id}` }, p => { if (p.new.deleted) markDel(cid(p.new.sender), p.new.id); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'group_messages' }, p => { advance(p.new); incomingGroup(p.new); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'group_messages' }, p => { if (p.new.deleted && p.new.sender !== ME.id) markDel('g-' + p.new.group_id, p.new.id); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members' }, reGroups)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'friendships', filter: `addressee=eq.${ME.id}` }, loadFriends)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'friendships', filter: `requester=eq.${ME.id}` }, loadFriends)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'friendships' }, loadFriends)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profile_overrides' }, () => { clearTimeout(ovT); ovT = setTimeout(loadFriends, 500); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, p => {
      const c = CONTACTS.find(x => x.uid === p.new.id); if (!c) return;
      Object.assign(c, { gname: p.new.display_name, gmsg: p.new.personal_message || '', dp: p.new.avatar || c.dp }); applyProfile(c);
      if ($('#s-list').classList.contains('active')) renderList();
    }).subscribe(s => { rtState = s; });
  pch = SB.channel('msn3898-presence', { config: { presence: { key: ME.id } } });
  pch.on('presence', { event: 'sync' }, () => {
    pstate = {}; for (const [k, v] of Object.entries(pch.presenceState())) pstate[k] = (v[v.length - 1] || {}).status || 'online';
    realContacts().forEach(c => {
      const was = live[c.id]; live[c.id] = pstate[c.uid] || 'offline';
      if (!firstSync && was === 'offline' && live[c.id] !== 'offline' && S.settings.toast && loggedIn()) { SND.signin(); popup(c, 'has just signed in', c.id); }
    });
    firstSync = false; if ($('#s-list').classList.contains('active')) renderList(); updateCounter();
  }).subscribe(s => { if (s === 'SUBSCRIBED') trackStatus(); });
}
const trackStatus = () => { if (!pch) return; lastStatus = S.user.status; if (S.user.status === 'offline') pch.untrack(); else pch.track({ status: S.user.status }); };
setInterval(() => {
  if (!ONLINE || !S.user) return;
  const now = JSON.stringify([S.user.name, S.user.msg || '', S.user.status]);
  if (now !== lastPush) { lastPush = now; SB.from('profiles').update({ display_name: S.user.name, personal_message: S.user.msg || '', status: S.user.status }).eq('id', ME.id).then(() => { }); }
  if (S.user.status !== lastStatus) trackStatus();
  const un = Object.values(S.unread).reduce((a, b) => a + b, 0); document.title = un ? `(${un}) MSN3898` : 'MSN3898';
}, 4000);

// ---------- groups (public = searchable, private = invite code) ----------
async function loadGroups() {
  if (!ONLINE) return;
  const { data: mem } = await SB.from('group_members').select('group_id, user_id, role'); if (!mem) return;
  const gids = [...new Set(mem.filter(m => m.user_id === ME.id).map(m => m.group_id))];
  const { data: gs } = gids.length ? await SB.from('groups').select('*').in('id', gids) : { data: [] };
  const uids = [...new Set(mem.map(m => m.user_id).filter(u => u !== ME.id))];
  const { data: ps } = uids.length ? await SB.from('profiles').select('*').in('id', uids) : { data: [] };
  (ps || []).forEach(p => ensureMember(p.id, p));
  window.ONG = (gs || []).map(g => ({ id: 'g-' + g.id, gid: g.id, name: g.name, desc: g.description, pub: g.is_public, dp: g.avatar, code: g.invite_code, owner: g.owner === ME.id ? 'me' : g.owner, extra: 0, members: mem.filter(m => m.group_id === g.id && m.user_id !== ME.id).map(m => cid(m.user_id)) }));
  window.ONG.forEach(g => { live[g.id] = 'online'; });
  if (!$('#grp-view').hidden) renderOnlineGroups();
}
let gT;
window.renderOnlineGroups = () => { clearTimeout(gT); gT = setTimeout(drawGroups, 200); };
async function drawGroups() {
  const q = $('#grp-search').value.trim(), mine = (window.ONG || []).filter(g => !q || (g.name + ' ' + g.desc).toLowerCase().includes(q.toLowerCase()));
  const { data } = await SB.rpc('search_groups', { p_query: q });
  const disc = (data || []).filter(g => !g.is_member).map(g => ({ id: 'g-' + g.id, name: g.name, desc: g.description, pub: true, dp: g.avatar, members: [], extra: Number(g.member_count) - 1 }));
  $('#grp-list').innerHTML = `<div class="grp-h2">My groups (${mine.length})</div>${mine.map(g => gRow(g, true)).join('') || '<p class="fine">No groups yet. Create one, join a public group below, or tap 🔑 to use an invite code.</p>'}<div class="grp-h2">Discover public groups</div>${disc.map(g => gRow(g, false)).join('') || '<p class="fine">No public groups match your search.</p>'}`;
}
{
  const _gl = $('#grp-list').onclick, _gn = $('#grp-new').onclick;
  $('#grp-list').onclick = async e => {
    if (!window.ONG) return _gl && _gl(e);
    const j = e.target.closest('[data-join]');
    if (j) { const { error } = await SB.rpc('join_group', { p_group: j.dataset.join.slice(2) }); if (error) return note(esc(error.message)); await loadGroups(); await loadHistory(); return note('Joined the group.'); }
    const r = e.target.closest('[data-g]'); if (r) openChat(r.dataset.g);
  };
  $('#grp-new').onclick = async () => {
    if (!window.ONG) return _gn();
    const r = await ask({
      title: 'Create a group', ok: 'Create',
      body: `<label>Group name<input id="g-name" maxlength="40"></label><label>Description<input id="g-desc" maxlength="120"></label><div class="rad"><label><input type="radio" name="vis" value="pub" checked> Public</label><label><input type="radio" name="vis" value="priv"> Private</label></div><small style="color:var(--muted)">Public: anyone can find it in group search and join. Private: only people you give the invite code to.</small>`,
      collect: m => { const name = m.querySelector('#g-name').value.trim(); if (!name) { askErr(m, 'Give the group a name.'); return false; } return { name, desc: m.querySelector('#g-desc').value.trim(), pub: m.querySelector('input[name=vis]:checked').value === 'pub' }; },
    });
    if (!r) return;
    const { data, error } = await SB.rpc('create_group', { p_name: r.name, p_desc: r.desc, p_public: r.pub, p_avatar: ART.DPS[Math.floor(Math.random() * ART.DPS.length)].id });
    if (error) return note('Could not create: ' + esc(error.message));
    await loadGroups(); const g = window.ONG.find(x => x.gid === data);
    if (g) { openChat(g.id); note(r.pub ? 'Group created. Others can find it in search.' : `Private group created. Invite code: <b>${esc(g.code)}</b> (Actions → Copy invite code).`); }
  };
  const codeBtn = document.createElement('button'); codeBtn.className = 'xbtn'; codeBtn.type = 'button'; codeBtn.id = 'grp-code'; codeBtn.textContent = '🔑'; codeBtn.title = 'Join with an invite code';
  $('#grp-new').after(codeBtn);
  codeBtn.onclick = async () => {
    if (!ONLINE) return note('Sign in with your e-mail account to join groups.');
    const code = await ask({ title: 'Join with invite code', body: '<label>Invite code<input id="ic" autocapitalize="off" autocomplete="off"></label>', ok: 'Join', collect: m => m.querySelector('#ic').value.trim() || false });
    if (!code) return;
    const { data, error } = await SB.rpc('join_group_by_code', { p_code: code }); if (error) return note(esc(error.message));
    await loadGroups(); await loadHistory(); openChat('g-' + data);
  };
}

// ---------- remove contact / block / unblock / group actions ----------
async function editHere(c) {
  const mo = c.myov || {};
  const r = await ask({
    title: `My name in this chat`, ok: 'Save', note: `Only <b>${esc(c.name)}</b> sees this. Leave both empty to use your general name and message.`,
    body: `<label>Nickname for this chat<input id="on" maxlength="30" placeholder="${esc(S.user.name)}" value="${esc(mo.display_name || '')}"></label><label>Personal message for this chat<input id="om" maxlength="120" placeholder="${esc(S.user.msg || '')}" value="${esc(mo.personal_message || '')}"></label>`,
    collect: m => ({ n: m.querySelector('#on').value.trim(), msg: m.querySelector('#om').value.trim() }),
  });
  if (!r) return;
  if (!r.n && !r.msg) { await SB.from('profile_overrides').delete().eq('owner', ME.id).eq('viewer', c.uid); c.myov = null; return note('This chat now uses your general name and message.'); }
  const row = { owner: ME.id, viewer: c.uid, display_name: r.n || null, personal_message: r.msg || null, updated_at: new Date().toISOString() };
  const { error } = await SB.from('profile_overrides').upsert(row, { onConflict: 'owner,viewer' });
  if (error) return note('Could not save: ' + esc(error.message));
  c.myov = row; note(`${esc(c.name)} now sees you as <b>${esc(r.n || S.user.name)}</b> in this chat.`);
}
window.extraActions = id => { const c = byId(id); return c && c.real ? [['myname', '✏️ My name & message in this chat'], ['rmfriend', '👋 Remove contact'], ['block', '<img class="stico" style="width:22px;height:22px;vertical-align:middle" src="assets/status/blocked.png"> Block contact']] : []; };
const unfriend = uid => SB.from('friendships').delete().or(`and(requester.eq.${ME.id},addressee.eq.${uid}),and(requester.eq.${uid},addressee.eq.${ME.id})`);
window.onAction = async (k, id) => {
  const g = ONLINE && (window.ONG || []).find(x => x.id === id);
  if (g && k === 'invite') { try { await navigator.clipboard.writeText(g.code); } catch { } note(`Invite code <b>${esc(g.code)}</b> copied. Friends tap 🔑 on the Groups tab and type it.`); return true; }
  if (g && k === 'leave') {
    const mine = g.owner === 'me';
    if (!await ask({ title: mine ? 'Delete group' : 'Leave group', ok: mine ? 'Delete' : 'Leave', note: mine ? `Delete <b>${esc(g.name)}</b> for everyone? This cannot be undone.` : `Leave <b>${esc(g.name)}</b>?` })) return true;
    const { error } = mine ? await SB.from('groups').delete().eq('id', g.gid) : await SB.from('group_members').delete().eq('group_id', g.gid).eq('user_id', ME.id);
    if (error) { note('Could not do that: ' + esc(error.message)); return true; }
    delete S.chats[id]; save(); $('#back').click(); await loadGroups(); return true;
  }
  if (k === 'myname') { const c0 = byId(id); if (c0 && c0.real) editHere(c0); return true; }
  if (k !== 'rmfriend' && k !== 'block') return false;
  const c = byId(id); if (!c || !c.real) return true;
  const block = k === 'block';
  const yes = await ask({
    title: block ? 'Block contact' : 'Remove contact', ok: block ? 'Block' : 'Remove',
    note: block ? `Block <b>${esc(c.name)}</b>? They are removed from your contacts and can no longer message you or send requests. You can unblock later from the Actions menu on the contact list.`
      : `Remove <b>${esc(c.name)}</b> from your contacts? You can add each other again later. Your old messages stay on this phone.`,
  });
  if (!yes) return true;
  if (block) { const { error } = await SB.from('blocks').insert({ blocked: c.uid, blocked_name: c.name }); if (error && error.code !== '23505') { note('Could not block: ' + esc(error.message)); return true; } }
  const { error } = await unfriend(c.uid); if (error) { note('Could not remove: ' + esc(error.message)); return true; }
  note(block ? `${esc(c.name)} is blocked.` : `${esc(c.name)} was removed.`);
  await loadFriends(); return true;
};
document.querySelector('#s-list .xp-menu [data-m=actions]').addEventListener('click', async e => {
  e.stopImmediatePropagation();
  const k = await sheet([['add', '➕ Add a contact'], ['blocked', '⛔ Blocked contacts'], ['x', 'Cancel']]);
  if (k === 'add') $('#add-contact').click();
  else if (k === 'blocked') {
    if (!ONLINE) return note('Sign in with your e-mail account to manage blocked contacts.');
    const { data } = await SB.from('blocks').select('*'); if (!data || !data.length) return note('You have not blocked anyone.');
    const k2 = await sheet([...data.map(b => ['ub:' + b.blocked, '<img class="stico" style="width:22px;height:22px;vertical-align:middle" src="assets/status/blocked.png"> Unblock ' + esc(b.blocked_name || 'contact')]), ['x', 'Close']]);
    if (k2 && k2.startsWith('ub:')) { const { error } = await SB.from('blocks').delete().eq('blocked', k2.slice(3)); note(error ? 'Could not unblock: ' + esc(error.message) : 'Unblocked. They can send you a new contact request.'); }
  }
}, true);

// ---------- notifications ----------
const b64uToU8 = s => { const b = (s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(b), c => c.charCodeAt(0)); };
// real push: lets the server wake this phone even when the app is closed
const pushWanted = () => S.settings.push !== false;
async function dropPush() {
  try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) { if (SB) await SB.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); } } catch { }
  pushState = 'off';
}
async function ensurePush() {
  if (!pushWanted()) return;
  if (!ONLINE || !CFG.supabaseUrl || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready; let sub = await reg.pushManager.getSubscription();
    if (!sub) { const { publicKey } = await (await fetch(CFG.supabaseUrl + '/functions/v1/push')).json(); sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToU8(publicKey) }); }
    const j = sub.toJSON();
    const { error } = await SB.from('push_subscriptions').upsert({ user_id: ME.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' });
    pushState = error ? 'error: ' + error.message : 'on';
  } catch (e) { pushState = 'error: ' + (e.message || e); }
}
async function askNotify() {
  ensurePush();
  if (!('Notification' in window) || Notification.permission !== 'default' || S.notifAsked) return;
  S.notifAsked = true; save();
  const yes = await ask({ title: '🔔 Notifications', note: 'Show a pop-up when a friend writes to you, even when MSN3898 is closed? Your status shows Offline until you open the app again.', ok: 'Turn on' });
  if (yes) Notification.requestPermission().then(ensurePush);
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.open && loggedIn()) openChat(e.data.open); });
document.querySelectorAll('.xp-menu [data-m=help]').forEach(b => b.addEventListener('click', e => {
  e.stopImmediatePropagation();
  note(ONLINE ? `Signed in as <b>${esc(S.user.email || S.user.name)}</b><br>Live connection: ${esc(rtState)} (backup check every 3 s)<br>Friends: ${realContacts().length} · Groups: ${(window.ONG || []).length}<br>Notifications: ${'Notification' in window ? Notification.permission : 'not supported'} · Push: ${esc(pushState)}` : 'MSN3898. Sign in with your e-mail to chat with real friends. Tap a contact to chat.');
}, true));

// ---------- start / stop ----------
const _ps = providerSignIn;
providerSignIn = function (...a) { _ps(...a); startOnline(); };
getSb().then(c => { if (c) startOnline(); }).catch(() => { });
const _so = doSignout;
doSignout = async function () {
  if (ONLINE) {
    try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) await SB.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); } catch { }
    try { await SB.auth.signOut(); } catch { } location.reload(); return;
  }
  _so();
};
$('#signout').onclick = () => doSignout();

// ---------- e-mail only: account links + password reset ----------
$('#lnk-new').onclick = e => { e.preventDefault(); note('Type your e-mail and a password (6+ characters), then tap Sign In. If the account is new, you will be offered to create it.'); };
$('#lnk-forgot').onclick = async e => {
  e.preventDefault();
  const email = await ask({ title: 'Reset password', note: 'We will e-mail you a link to choose a new password.', body: '<label>Your e-mail<input id="re" type="email" autocapitalize="off"></label>', ok: 'Send link', collect: m => m.querySelector('#re').value.trim() || false });
  if (!email) return;
  const c = await getSb().catch(() => null); if (!c) return note('Could not reach the online service.');
  const { error } = await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  note(error ? 'Could not send: ' + esc(error.message) : 'If that e-mail has an account, a reset link is on its way.');
};
getSb().then(c => c && c.auth.onAuthStateChange(async ev => {
  if (ev !== 'PASSWORD_RECOVERY') return;
  const pw = await ask({ title: 'Choose a new password', body: '<label>New password (6+ characters)<input id="np" type="password" autocomplete="new-password"></label>', ok: 'Save', collect: m => m.querySelector('#np').value.length >= 6 ? m.querySelector('#np').value : (askErr(m, 'Use at least 6 characters.'), false) });
  if (!pw) return; const { error } = await c.auth.updateUser({ password: pw }); note(error ? 'Could not change: ' + esc(error.message) : 'Password changed.');
})).catch(() => { });

// ---------- if the app is not in front, show Offline (after 2 min), until it is opened again ----------
document.addEventListener('visibilitychange', () => {
  clearTimeout(hideT); if (!ONLINE) return;
  if (document.hidden) hideT = setTimeout(() => { if (pch) pch.untrack(); }, 120000); else { trackStatus(); poll(); }
});
addEventListener('pagehide', () => { if (pch) pch.untrack(); });

// ---------- Options: message notifications switch ----------
function refreshPushUI() {
  const box = $('#set-push'), info = $('#push-info'), supported = 'Notification' in window && 'serviceWorker' in navigator;
  box.disabled = !supported; $('#push-test').hidden = !supported;
  if (!supported) { box.checked = false; info.textContent = 'This browser cannot show notifications. On iPhone, first add the app to the Home Screen (iOS 16.4 or newer).'; return; }
  const p = Notification.permission; box.checked = p === 'granted' && pushWanted();
  info.textContent = p === 'denied' ? 'Blocked in your browser settings. Allow notifications for this site there, then switch this on.'
    : p === 'default' ? 'Off. Switch it on and your browser will ask for permission.'
    : !pushWanted() ? 'Off. You will not get message pop-ups.'
    : !ONLINE ? 'On for this device. Sign in with your e-mail to receive messages when the app is closed.'
    : pushState === 'on' ? 'On. You get a pop-up when a friend writes, even when the app is closed. You show as Offline until you open it.'
    : pushState === 'off' ? 'Setting up…' : 'Problem: ' + pushState;
}
const _os = openSettings; openSettings = function () { _os(); refreshPushUI(); setTimeout(refreshPushUI, 1500); };
$('#set-push').onchange = async e => {
  if (e.target.checked) {
    let p = Notification.permission; if (p === 'default') p = await Notification.requestPermission();
    if (p !== 'granted') { S.settings.push = false; save(); return refreshPushUI(); }
    S.settings.push = true; save(); await ensurePush();
  } else { S.settings.push = false; save(); await dropPush(); }
  refreshPushUI();
};
$('#push-test').onclick = async () => {
  if (Notification.permission !== 'granted') return note('Switch message notifications on first.');
  try { const reg = await navigator.serviceWorker.ready; await reg.showNotification('MSN3898 test', { body: 'Notifications work on this device. ✨', icon: 'assets/brand/icon-192.png', tag: 'test' }); } catch (e) { note('Could not show it: ' + esc(e.message || String(e))); }
};

// ---------- opening a chat always shows the newest message (not the first) ----------
{
  const _oc4 = openChat;
  openChat = function (id) {
    _oc4(id);
    const l = $('#log'), down = () => { l.scrollTop = l.scrollHeight; };
    down(); requestAnimationFrame(down); [80, 300, 800].forEach(ms => setTimeout(() => { if (current === id) down(); }, ms));
    setTimeout(() => { if (current === id && l.scrollHeight - l.scrollTop - l.clientHeight < 80) down(); }, 2300);
    l.querySelectorAll('img,audio').forEach(m => m.addEventListener('load', down, { once: true }));
  };
}
