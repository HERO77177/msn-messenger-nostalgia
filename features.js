'use strict';
// Features that need device storage: stickers (with sound), photos, voice clips, display picture dialog.
// Media blobs live in IndexedDB; only small metadata goes in localStorage (S).

// ---------- IndexedDB media store ----------
const idb = new Promise(res => { try { const r = indexedDB.open('msn3898', 1); r.onupgradeneeded = () => r.result.createObjectStore('media'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch { res(null); } });
async function idbTx(mode, fn) {
  const db = await idb; if (!db) return null;
  return new Promise(res => { const t = db.transaction('media', mode); const r = fn(t.objectStore('media')); t.oncomplete = () => res(r && r.result); t.onerror = t.onabort = () => res(null); });
}
const mPut = (id, blob) => idbTx('readwrite', st => st.put(blob, id));
const mGet = id => idbTx('readonly', st => st.get(id));
const mDel = id => idbTx('readwrite', st => st.delete(id));
const URLS = {};
async function mURL(id) { if (!id) return null; if (URLS[id]) return URLS[id]; const b = await mGet(id); return b ? (URLS[id] = URL.createObjectURL(b)) : null; }
const hydrate = root => root.querySelectorAll('img[data-m]').forEach(i => mURL(i.dataset.m).then(u => { if (u) i.src = u; }));
const soundOn = () => S.settings.sound;
const playUrl = u => { if (soundOn() && u) new Audio(u).play().catch(() => { }); };

async function prepImage(file, max, type) {
  if (!type && /gif|webp/.test(file.type) && file.size < 700000) return file; // keep small animated files as they are
  const bmp = await createImageBitmap(file), sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * sc)); c.height = Math.max(1, Math.round(bmp.height * sc));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, type || 'image/png', .86));
}
async function squareData(file, size) {
  const bmp = await createImageBitmap(file), s = Math.min(bmp.width, bmp.height), c = document.createElement('canvas'); c.width = c.height = size;
  c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL('image/jpeg', .85);
}

// ---------- built-in stickers (original art + synthesized sound) ----------
function sweep(freqs, dur, type = 'triangle', gain = .16) {
  if (!soundOn()) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime, step = dur / (freqs.length - 1 || 1);
    o.type = type; o.frequency.setValueAtTime(freqs[0], t); freqs.slice(1).forEach((f, i) => o.frequency.exponentialRampToValueAtTime(f, t + step * (i + 1)));
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + dur + .05);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .08);
  } catch { }
}
const T = (f, o) => soundOn() && tone(f, o);
const BUILT = [
  ['boing', 'Boing!', 'party', () => sweep([180, 700, 260, 520, 300], .7)],
  ['fanfare', 'Fanfare', 'crown', () => T([523, 523, 523, 659, 784, 659, 784], { dur: .13, type: 'square', gain: .07 })],
  ['sadtrombone', 'Womp womp', 'cry', () => sweep([392, 370, 349, 330, 300], 1.3, 'sawtooth', .09)],
  ['drumroll', 'Drum roll', 'trophy', () => T([90, 90, 90, 90, 90, 90, 90, 90, 140, 110], { dur: .07, type: 'square', gain: .12 })],
  ['ding', 'Ding!', 'bulb', () => T([1568, 2093], { dur: .35, gain: .12 })],
  ['haha', 'Haha', 'lol', () => T([440, 520, 440, 520, 440, 520, 440], { dur: .09, type: 'triangle', gain: .12 })],
  ['muah', 'Muah', 'lips', () => synth.kiss()],
  ['alarm', 'Alarm', 'fire', () => T([880, 660, 880, 660, 880, 660], { dur: .12, type: 'square', gain: .07 })],
  ['wow', 'Wow', 'surprised', () => sweep([300, 900], .35, 'sine')],
  ['yay', 'Yay!', 'thumbsup', () => T([523, 659, 784, 1047, 1319], { dur: .1, type: 'triangle', gain: .12 })],
  ['zzz', 'Zzz', 'sleepy', () => sweep([500, 380, 300, 240], .9, 'sine', .1)],
  ['bomb', 'Boom', 'bomb', () => sweep([220, 60], .6, 'sawtooth', .2)],
];
S.stickers = S.stickers || [];
const findStk = id => { const b = BUILT.find(x => x[0] === id); return b ? { id, name: b[1], emo: b[2], fn: b[3] } : S.stickers.find(x => x.id === id); };
async function playSticker(id) {
  const s = findStk(id); if (!s) return;
  if (s.fn) return s.fn();
  if (s.snd) playUrl(await mURL(s.snd)); else synth.msg();
}
function stickerHTML(id) {
  const s = findStk(id); if (!s) return '<small>[sticker removed]</small>';
  return s.emo ? `<span class="emo">${E.byId[s.emo].svg}</span><small>${esc(s.name)}</small>` : `<img data-m="${s.img}" alt="${esc(s.name)}"><small>${esc(s.name)}</small>`;
}

// ---------- special chat messages (sticker / photo / voice) ----------
window.renderSpecial = (d, m) => {
  const ts = `<span class="ts">${time(m.t)}</span>`;
  if (m.kind === 'sticker') { d.insertAdjacentHTML('beforeend', `<span class="stk-msg" data-s="${m.stk}">${stickerHTML(m.stk)}</span>${ts}`); d.querySelector('.stk-msg').onclick = () => playSticker(m.stk); }
  else if (m.kind === 'photo') d.insertAdjacentHTML('beforeend', `<div class="photo-msg"><img data-m="${m.media}" alt="photo"></div>${ts}`);
  else if (m.kind === 'voice') {
    d.insertAdjacentHTML('beforeend', `<span class="voice-msg"><button type="button" aria-label="Play">▶</button><small>0:${String(m.dur || 0).padStart(2, '0')}</small></span>${ts}`);
    d.querySelector('button').onclick = async () => playUrl(await mURL(m.media));
  }
  hydrate(d);
};
const isFake = id => { const c = byId(id); return !(c && c.real) && !(window.ONG && String(id).startsWith('g-')); };
const botSays = (id, text, delay = 1800) => setTimeout(() => { if (live[id] === 'offline' || !isFake(id)) return; addMsg(id, { from: window.senderFor ? senderFor(id) : id, text, t: Date.now() }); if (current === id) SND.msg(); }, delay);
function sendSticker(id) {
  if (!current) return; const to = current;
  addMsg(to, { from: 'me', kind: 'sticker', stk: id, t: Date.now(), read: false }); playSticker(id);
  if (live[to] !== 'offline' && isFake(to)) setTimeout(() => { const b = BUILT[Math.floor(Math.random() * BUILT.length)]; addMsg(to, { from: window.senderFor ? senderFor(to) : to, kind: 'sticker', stk: b[0], t: Date.now() }); if (current === to) playSticker(b[0]); }, 2200);
}

// ---------- sticker panel + creator ----------
function renderStk() {
  const mine = S.stickers.map(s => `<button type="button" class="stk-tile" data-s="${s.id}"><img data-m="${s.img}" alt=""><small>${esc(s.name)}</small><span class="x" data-del="${s.id}">✕</span></button>`).join('');
  const built = BUILT.map(([id, n, e]) => `<button type="button" class="stk-tile" data-s="${id}"><span class="emo">${E.byId[e].svg}</span><small>${n}</small></button>`).join('');
  $('#stk-panel').innerHTML = `<h4>Stickers <button class="xbtn" id="stk-edit" type="button" style="min-height:24px;padding:0 10px;margin-left:8px">Edit</button></h4><div class="stk-grid" id="stk-grid"><button type="button" class="stk-tile add" id="stk-add"><span style="font-size:24px">＋</span><small>New sticker</small></button>${mine}${built}</div>`;
  hydrate($('#stk-panel'));
}
$('#btn-stk').onclick = () => { $('#emo-panel').hidden = true; $('#wink-panel').hidden = true; const p = $('#stk-panel'); p.hidden = !p.hidden; if (!p.hidden) renderStk(); };
['#btn-emo', '#btn-wink'].forEach(b => $(b).addEventListener('click', () => { $('#stk-panel').hidden = true; }));
$('#stk-panel').onclick = async e => {
  if (e.target.closest('#stk-edit')) return $('#stk-grid').classList.toggle('edit');
  if (e.target.closest('#stk-add')) return openStkDialog();
  const del = e.target.closest('[data-del]');
  if (del) { const s = S.stickers.find(x => x.id === del.dataset.del); if (s && confirm(`Delete sticker "${s.name}"?`)) { await mDel(s.img); if (s.snd) await mDel(s.snd); S.stickers = S.stickers.filter(x => x !== s); save(); renderStk(); } return; }
  const t = e.target.closest('[data-s]'); if (t) { sendSticker(t.dataset.s); $('#stk-panel').hidden = true; }
};
let stkImg = null, stkSnd = null;
function openStkDialog() {
  stkImg = stkSnd = null; $('#stk-name').value = ''; $('#stk-img').value = ''; $('#stk-snd').value = ''; $('#stk-prev').innerHTML = '<small>Pick a picture to preview it.</small>'; $('#stk-dlg').hidden = false;
}
$('#stk-img').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; stkImg = f;
  $('#stk-prev').innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`; if (!$('#stk-name').value) $('#stk-name').value = f.name.replace(/\.[^.]+$/, '').slice(0, 16);
};
$('#stk-snd').onchange = e => { const f = e.target.files[0]; if (!f) return; if (f.size > 1000000) { note('Sound is too big (max 1 MB).'); e.target.value = ''; stkSnd = null; return; } stkSnd = f; playUrl(URL.createObjectURL(f)); };
$('#stk-cancel').onclick = () => $('#stk-dlg').hidden = true;
$('#stk-save').onclick = async () => {
  if (!stkImg) return note('Pick a picture for the sticker first.');
  const id = 's-' + Date.now(), blob = await prepImage(stkImg, 256);
  if (!blob) return note('Could not read that picture.');
  await mPut(id + '-i', blob); if (stkSnd) await mPut(id + '-s', stkSnd);
  S.stickers.push({ id, name: $('#stk-name').value.trim() || 'Sticker', img: id + '-i', snd: stkSnd ? id + '-s' : null }); save();
  $('#stk-dlg').hidden = true; renderStk(); note('Sticker added! Tap it to send.');
};

// ---------- photos (Send Files) ----------
$('#toolbar').addEventListener('click', e => { const b = e.target.closest('button'); if (b && b.dataset.t === 'files') { e.stopImmediatePropagation(); $('#file-in').click(); } }, true);
$('#file-in').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || !current) return;
  const to = current, blob = await prepImage(f, 640, 'image/jpeg'); if (!blob) return note('Could not read that picture.');
  const id = 'p-' + Date.now(); await mPut(id, blob);
  addMsg(to, { from: 'me', kind: 'photo', media: id, t: Date.now(), read: false }); botSays(to, ['nice pic! :D', 'haha love it (Y)', 'wow :O', 'send more! ;)'][Math.floor(Math.random() * 4)]);
};

// ---------- voice clips ----------
let rec = null; const vBtn = $('#btn-voice'), vHTML = vBtn.innerHTML;
vBtn.onclick = async () => {
  if (rec) return rec.stop();
  if (!current) return;
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: true }), mr = new MediaRecorder(st), chunks = [], t0 = Date.now(), to = current;
    rec = mr; vBtn.classList.add('rec'); vBtn.innerHTML = '● <small>Stop</small>';
    mr.ondataavailable = ev => chunks.push(ev.data);
    mr.onstop = async () => {
      st.getTracks().forEach(t => t.stop()); rec = null; vBtn.classList.remove('rec'); vBtn.innerHTML = vHTML;
      const dur = Math.max(1, Math.round((Date.now() - t0) / 1000)), id = 'v-' + Date.now();
      await mPut(id, new Blob(chunks, { type: mr.mimeType }));
      addMsg(to, { from: 'me', kind: 'voice', media: id, dur, t: Date.now(), read: false }); botSays(to, 'got your voice clip! :)', 2200);
    };
    mr.start(); setTimeout(() => { if (rec === mr) mr.stop(); }, 15000);
  } catch { note('Microphone permission is needed for voice clips.'); }
};

// ---------- display picture dialog ----------
function openDpDialog() {
  let sel = S.user.dp ? { ...S.user.dp } : { k: 'stock', id: 'ducky' }; const list = $('#dp-list');
  const draw = () => {
    list.innerHTML = (sel.k === 'photo' ? `<div class="dp-row sel"><span class="th"><img src="${sel.data}" alt=""></span>My photo</div>` : '') +
      ART.DPS.map(d => `<div class="dp-row ${sel.k === 'stock' && sel.id === d.id ? 'sel' : ''}" data-id="${d.id}"><span class="th">${ART.dp(d.id)}</span>${d.name}</div>`).join('');
  };
  draw();
  list.onclick = e => { const r = e.target.closest('.dp-row'); if (r && r.dataset.id) { sel = { k: 'stock', id: r.dataset.id }; draw(); } };
  $('#dp-browse').onclick = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async () => { if (inp.files[0]) { sel = { k: 'photo', data: await squareData(inp.files[0], 128) }; draw(); } }; inp.click();
  };
  $('#dp-ok').onclick = () => { S.user.dp = sel; save(); renderMe(); $('#dp-dlg').hidden = true; };
  $('#dp-cancel').onclick = () => $('#dp-dlg').hidden = true;
  $('#dp-dlg').hidden = false;
}
$('#my-dp').onclick = openDpDialog;
