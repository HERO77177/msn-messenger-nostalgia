'use strict';
// Games, in-app browser, web search and link cards. All game code is original.

function fullDlg(title, bodyHtml, onClose) {
  const d = document.createElement('div'); d.className = 'fulldlg';
  d.innerHTML = `<div class="xp-title"><span>${esc(title)}</span><button type="button" data-x class="xbtn" style="min-height:30px;padding:0 12px">✕</button></div>${bodyHtml}`;
  $('#phone').append(d);
  const close = () => { if (onClose) onClose(); d.remove(); };
  d.querySelector('[data-x]').onclick = close;
  return { el: d, close };
}
const gameNote = text => { if (current) addMsg(current, { sys: true, text }); };
const rnd = n => Math.floor(Math.random() * n);

// ---------- link cards ----------
const _rs = window.renderSpecial;
window.renderSpecial = function (d, m) {
  if (m.kind !== 'link') return _rs(d, m);
  const a = document.createElement('a'); a.className = 'link-card'; a.href = '#';
  let host = ''; try { host = new URL(m.url).hostname; } catch { }
  a.innerHTML = `<b>🔗 ${esc(m.title || host)}</b>${m.snippet ? `<span>${esc(m.snippet)}</span>` : ''}<small>${esc(host)}</small>`;
  a.onclick = e => { e.preventDefault(); openBrowser(m.url); };
  d.append(a);
};
function sendLink(url, title, snippet) {
  if (!current) return;
  const m = { from: 'me', kind: 'link', url, title, snippet: (snippet || '').slice(0, 160), t: Date.now() };
  addMsg(current, m); botReply(current, title);
}
const safeUrl = u => {
  u = u.trim(); if (!u) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
  try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; }
};

// ---------- in-app browser ----------
function openBrowser(start) {
  const dlg = fullDlg('🌐 MSN3898 Browser', `<div class="fd-bar"><input id="br-url" placeholder="Type a web address" inputmode="url" autocapitalize="off"><button class="xbtn" id="br-go" type="button">Go</button></div>
  <div class="quick"><button data-u="https://en.m.wikipedia.org">Wikipedia</button><button data-u="https://www.openstreetmap.org/export/embed.html">Map</button><button data-u="https://archive.org">Archive</button><button data-u="https://www.google.com/search?q=">Google ↗</button></div>
  <iframe class="fd-frame" id="br-fr" sandbox="allow-scripts allow-forms allow-popups allow-same-origin" referrerpolicy="no-referrer"></iframe>
  <div class="fd-bar"><button class="xbtn" id="br-ext" type="button" style="flex:1">Open outside app ↗</button><button class="xbtn" id="br-send" type="button" style="flex:1">Send link to chat</button></div>
  <small style="padding:4px 10px;color:var(--muted)">Some sites (Google, Facebook…) refuse to be shown inside other apps. If a page stays blank, use "Open outside app".</small>`);
  const u = dlg.el.querySelector('#br-url'), fr = dlg.el.querySelector('#br-fr'); let cur = '';
  const go = raw => { const url = safeUrl(raw); if (!url) return note('Please enter a web address starting with http or https.'); cur = url; u.value = url; fr.src = url; };
  dlg.el.querySelector('#br-go').onclick = () => go(u.value);
  u.onkeydown = e => { if (e.key === 'Enter') go(u.value); };
  dlg.el.querySelector('.quick').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const url = b.dataset.u;
    if (url.includes('google.com')) window.open(url + encodeURIComponent($('#msg').value.trim()), '_blank', 'noopener'); else go(url);
  };
  dlg.el.querySelector('#br-ext').onclick = () => cur ? window.open(cur, '_blank', 'noopener') : note('Open a page first.');
  dlg.el.querySelector('#br-send').onclick = () => { if (!cur) return note('Open a page first.'); sendLink(cur, cur.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)); dlg.close(); };
  if (start) go(start); else u.focus();
}

// ---------- web search (Wikipedia in-app + Google outside) ----------
function openWeb(q0) {
  const dlg = fullDlg('🔎 Search the web', `<div class="fd-bar"><input id="ws-q" type="search" placeholder="Search for anything" enterkeyhint="search"><button class="xbtn" id="ws-go" type="button">Search</button></div>
  <div class="fd-body" id="ws-res"><p class="fine">Type a question. Results from Wikipedia appear here, and "Google ↗" opens the full Google results in your browser. Tap <b>Send</b> to put any result into the chat.</p></div>
  <div class="fd-bar"><button class="xbtn" id="ws-g" type="button" style="flex:1">Search Google ↗</button><button class="xbtn" id="ws-paste" type="button" style="flex:1">Send a pasted link</button></div>`);
  const q = dlg.el.querySelector('#ws-q'), out = dlg.el.querySelector('#ws-res'); q.value = q0 || $('#msg').value.trim();
  const run = async () => {
    const s = q.value.trim(); if (!s) return;
    out.innerHTML = '<p class="fine">Searching…</p>';
    try {
      const r = await fetch('https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=8&srsearch=' + encodeURIComponent(s));
      const j = await r.json(), list = (j.query && j.query.search) || [];
      out.innerHTML = list.length ? list.map((x, i) => `<div class="res"><b>${esc(x.title)}</b><p>${esc(x.snippet.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&'))}…</p><div class="rb"><button class="xbtn" data-o="${i}" type="button">Open</button><button class="xbtn" data-s="${i}" type="button">Send</button></div></div>`).join('') : '<p class="fine">No Wikipedia results. Try "Search Google".</p>';
      out._list = list;
    } catch { out.innerHTML = '<p class="fine">Could not reach the search service (are you offline?). Try "Search Google ↗".</p>'; }
  };
  const urlOf = x => 'https://en.m.wikipedia.org/wiki/' + encodeURIComponent(x.title.replace(/ /g, '_'));
  dlg.el.querySelector('#ws-go').onclick = run; q.onkeydown = e => { if (e.key === 'Enter') run(); };
  out.onclick = e => {
    const o = e.target.closest('[data-o]'), s = e.target.closest('[data-s]'), x = out._list && out._list[+(o || s || { dataset: {} }).dataset[o ? 'o' : 's']];
    if (!x) return;
    if (o) { dlg.close(); openBrowser(urlOf(x)); } else { sendLink(urlOf(x), x.title, x.snippet.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&')); dlg.close(); }
  };
  dlg.el.querySelector('#ws-g').onclick = () => { const s = q.value.trim(); if (!s) return note('Type something to search.'); window.open('https://www.google.com/search?q=' + encodeURIComponent(s), '_blank', 'noopener'); };
  dlg.el.querySelector('#ws-paste').onclick = async () => {
    const r = await ask({ title: 'Send a link', note: 'Found something on Google? Copy its address, paste it here and send it to the chat.', body: '<label>Web address<input id="lk" inputmode="url" autocapitalize="off"></label><label>Title (optional)<input id="lt"></label>', ok: 'Send', collect: m => { const url = safeUrl(m.querySelector('#lk').value); if (!url) { askErr(m, 'That does not look like a web address.'); return false; } return { url, title: m.querySelector('#lt').value.trim() }; } });
    if (r) { sendLink(r.url, r.title || r.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)); dlg.close(); }
  };
  if (q.value) run(); else q.focus();
}
$('#btn-search').onclick = () => openWeb();

// ---------- games ----------
const GAMES = [['ttt', '❌⭕', 'Tic-Tac-Toe'], ['rps', '✊✋', 'Rock Paper Scissors'], ['mem', '🃏', 'Memory Match'], ['snk', '🐍', 'Snake']];
function openGames() {
  const dlg = fullDlg('🎮 Games', `<div class="fd-body"><div class="gm-menu">${GAMES.map(([k, ic, n]) => `<button data-g="${k}" type="button"><span style="font-size:34px">${ic}</span>${n}</button>`).join('')}</div><p class="fine" style="text-align:center">Play against ${esc((byId(current) || {}).name || 'the bot')}. Results are posted into the chat.</p></div>`);
  dlg.el.querySelector('.gm-menu').onclick = e => { const b = e.target.closest('button'); if (!b) return; dlg.close(); ({ ttt: gTTT, rps: gRPS, mem: gMem, snk: gSnake })[b.dataset.g](); };
}
$('#toolbar').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.t === 'games') { e.stopImmediatePropagation(); openGames(); }
  else if (b.dataset.t === 'act') { e.stopImmediatePropagation(); openBrowser(); }
}, true);

function gameShell(title, inner, again) {
  const dlg = fullDlg(title, `<div class="fd-body">${inner}<div style="text-align:center;margin-top:10px"><button class="xbtn" data-again type="button">Play again</button> <button class="xbtn" data-menu type="button">Games menu</button></div></div>`);
  dlg.el.querySelector('[data-again]').onclick = () => { dlg.close(); again(); };
  dlg.el.querySelector('[data-menu]').onclick = () => { dlg.close(); openGames(); };
  return dlg;
}
const WINS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const tttWinner = b => { for (const [a, c, d] of WINS) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a]; return b.every(Boolean) ? 'draw' : null; };
function gTTT() {
  const dlg = gameShell('❌⭕ Tic-Tac-Toe', '<div class="gm-status" id="st">Your move (X)</div><div class="ttt" id="bd">' + '<button type="button"></button>'.repeat(9) + '</div>', gTTT);
  const bd = dlg.el.querySelector('#bd'), st = dlg.el.querySelector('#st'), cells = [...bd.children], B = Array(9).fill(''); let over = false;
  const draw = () => cells.forEach((c, i) => { c.textContent = B[i]; c.className = B[i] === 'O' ? 'o' : ''; });
  const end = w => { over = true; const t = w === 'X' ? 'You won! 🎉' : w === 'O' ? 'You lost this time.' : "It's a draw."; st.textContent = t; gameNote(`🎮 Tic-Tac-Toe: ${t}`); if (w === 'X') SND.signin && SND.signin(); };
  const botMove = () => {
    const find = p => { for (const [a, c, d] of WINS) { const l = [a, c, d], v = l.map(i => B[i]); if (v.filter(x => x === p).length === 2 && v.includes('')) return l[v.indexOf('')]; } return -1; };
    let m = find('O'); if (m < 0) m = find('X'); if (m < 0 && !B[4]) m = 4; if (m < 0) { const f = B.map((v, i) => v ? -1 : i).filter(i => i >= 0); m = f[rnd(f.length)]; }
    B[m] = 'O'; draw(); const w = tttWinner(B); if (w) end(w); else st.textContent = 'Your move (X)';
  };
  bd.onclick = e => {
    const i = cells.indexOf(e.target); if (over || i < 0 || B[i]) return; B[i] = 'X'; draw();
    const w = tttWinner(B); if (w) return end(w); st.textContent = 'Thinking…'; setTimeout(botMove, 450);
  };
}
function gRPS() {
  const dlg = gameShell('✊✋ Rock Paper Scissors', '<div class="gm-status" id="st">Best of 3. Choose!</div><div class="rps"><button data-c="0" type="button">✊</button><button data-c="1" type="button">✋</button><button data-c="2" type="button">✌️</button></div><div class="gm-status" id="sc">You 0 – 0 Them</div>', gRPS);
  const st = dlg.el.querySelector('#st'), sc = dlg.el.querySelector('#sc'), ic = ['✊', '✋', '✌️']; let a = 0, b = 0, over = false;
  dlg.el.querySelector('.rps').onclick = e => {
    const x = e.target.closest('button'); if (!x || over) return; const me = +x.dataset.c, them = rnd(3), r = (me - them + 3) % 3;
    if (r === 1) a++; else if (r === 2) b++;
    st.textContent = `${ic[me]} vs ${ic[them]} — ${r === 0 ? 'Tie' : r === 1 ? 'You win the round' : 'They win the round'}`; sc.textContent = `You ${a} – ${b} Them`;
    if (a === 2 || b === 2) { over = true; const t = a === 2 ? 'You won the match! 🎉' : 'They won the match.'; st.textContent = t; gameNote(`🎮 Rock Paper Scissors: ${t} (${a}–${b})`); }
  };
}
function gMem() {
  const ids = E.list.slice(0, 8).map(e => e[0]), deck = [...ids, ...ids].sort(() => Math.random() - .5);
  const dlg = gameShell('🃏 Memory Match', '<div class="gm-status" id="st">Moves: 0</div><div class="mem" id="bd">' + deck.map((id, i) => `<button type="button" data-i="${i}">?</button>`).join('') + '</div>', gMem);
  const bd = dlg.el.querySelector('#bd'), st = dlg.el.querySelector('#st'); let open = [], moves = 0, found = 0, lock = false;
  bd.onclick = e => {
    const b = e.target.closest('button'); if (!b || lock || b.classList.contains('up')) return; const i = +b.dataset.i;
    b.classList.add('up'); b.innerHTML = `<span class="emo">${E.byId[deck[i]].svg}</span>`; open.push(b);
    if (open.length === 2) {
      moves++; st.textContent = `Moves: ${moves}`;
      if (deck[+open[0].dataset.i] === deck[+open[1].dataset.i]) { open = []; if (++found === 8) { st.textContent = `Done in ${moves} moves! 🎉`; gameNote(`🎮 Memory Match: finished in ${moves} moves.`); } }
      else { lock = true; setTimeout(() => { open.forEach(x => { x.classList.remove('up'); x.textContent = '?'; }); open = []; lock = false; }, 800); }
    }
  };
}
function gSnake() {
  const dlg = gameShell('🐍 Snake', '<div class="gm-status" id="st">Swipe or use the arrows</div><canvas class="snake" id="cv" width="240" height="240"></canvas><div class="dpad"><span></span><button data-d="0,-1" type="button">▲</button><span></span><button data-d="-1,0" type="button">◀</button><button data-d="0,1" type="button">▼</button><button data-d="1,0" type="button">▶</button></div>', gSnake);
  const cv = dlg.el.querySelector('#cv'), g = cv.getContext('2d'), st = dlg.el.querySelector('#st'), N = 15, S0 = 16;
  let sn = [[7, 7], [6, 7], [5, 7]], dir = [1, 0], nd = dir, food = [11, 7], score = 0, dead = false;
  const place = () => { do { food = [rnd(N), rnd(N)]; } while (sn.some(s => s[0] === food[0] && s[1] === food[1])); };
  const turn = d => { if (d[0] !== -dir[0] || d[1] !== -dir[1]) nd = d; };
  dlg.el.querySelector('.dpad').onclick = e => { const b = e.target.closest('button'); if (b) turn(b.dataset.d.split(',').map(Number)); };
  const key = e => { const m = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (m) { e.preventDefault(); turn(m); } };
  document.addEventListener('keydown', key);
  let sx, sy; cv.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
  cv.addEventListener('pointerup', e => { const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return; turn(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]); });
  const paint = () => {
    g.fillStyle = '#f4fff0'; g.fillRect(0, 0, 240, 240); g.fillStyle = '#d9363e'; g.beginPath(); g.arc(food[0] * S0 + 8, food[1] * S0 + 8, 6, 0, 7); g.fill();
    sn.forEach((s, i) => { g.fillStyle = i ? '#2d9a3b' : '#1a6a28'; g.fillRect(s[0] * S0 + 1, s[1] * S0 + 1, S0 - 2, S0 - 2); });
  };
  const tick = setInterval(() => {
    if (!dlg.el.isConnected) { clearInterval(tick); document.removeEventListener('keydown', key); return; }
    if (dead) return; dir = nd; const h = [sn[0][0] + dir[0], sn[0][1] + dir[1]];
    if (h[0] < 0 || h[1] < 0 || h[0] >= N || h[1] >= N || sn.some(s => s[0] === h[0] && s[1] === h[1])) { dead = true; st.textContent = `Game over! Score ${score}`; gameNote(`🎮 Snake: scored ${score}.`); return; }
    sn.unshift(h); if (h[0] === food[0] && h[1] === food[1]) { score++; st.textContent = `Score ${score}`; place(); } else sn.pop(); paint();
  }, 150);
  paint();
}
