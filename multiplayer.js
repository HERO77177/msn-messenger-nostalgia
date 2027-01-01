'use strict';
// Play games with a real friend (live). Moves travel over Supabase Realtime "broadcast" channels:
// every user listens on "inbox-<their id>"; to reach a friend we send to "inbox-<friend id>".
// Both people must have the app open. Nothing is stored.

const MPGAMES = [['ttt', '❌⭕', 'Tic-Tac-Toe'], ['rps', '✊✋', 'Rock Paper Scissors'], ['mem', '🃏', 'Memory Match']];
let MPinbox = null, MP = null; const MPout = {};
setInterval(() => {
  if (!ONLINE || !SB || !ME || MPinbox) return;
  MPinbox = SB.channel('inbox-' + ME.id).on('broadcast', { event: 'g' }, ({ payload }) => mpRecv(payload)).subscribe();
}, 2000);

function mpSend(uid, msg) {
  let o = MPout[uid];
  if (!o) { o = MPout[uid] = { c: SB.channel('inbox-' + uid) }; o.ready = new Promise(res => o.c.subscribe(s => { if (s === 'SUBSCRIBED') res(); })); }
  return o.ready.then(() => o.c.send({ type: 'broadcast', event: 'g', payload: { ...msg, from: ME.id } })).catch(() => { });
}
const mpName = g => (MPGAMES.find(x => x[0] === g) || [0, 0, g])[2];
const mpLog = text => { if (MP) addMsg(MP.cid, { sys: true, text }); };
function mpEnd(text) { if (!MP || MP.over) return; MP.over = true; if (text) { mpLog(`🎮 ${mpName(MP.game)}: ${text}`); } }

// ---- who to play with: friend or computer ----
const _og = openGames;
openGames = function () {
  const c = current && byId(current);
  if (!(ONLINE && c && c.real)) return _og();
  const dlg = fullDlg('🎮 Play games', `<div class="fd-body"><p class="fine" style="text-align:center">Who do you want to play with?</p><div class="gm-menu"><button data-w="f" type="button"><span style="font-size:34px">👫</span>${esc(c.name)}</button><button data-w="c" type="button"><span style="font-size:34px">🤖</span>Computer</button></div></div>`);
  dlg.el.querySelector('.gm-menu').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; dlg.close();
    if (b.dataset.w === 'c') return _og();
    if (live[c.id] === 'offline') return note(`${esc(c.name)} is offline. Games with a friend need both of you to have the app open.`);
    const d2 = fullDlg(`🎮 Play with ${c.name}`, `<div class="fd-body"><div class="gm-menu">${MPGAMES.map(([k, ic, n]) => `<button data-g="${k}" type="button"><span style="font-size:34px">${ic}</span>${n}</button>`).join('')}</div></div>`);
    d2.el.querySelector('.gm-menu').onclick = ev => { const g = ev.target.closest('button'); if (!g) return; d2.close(); mpInvite(c, g.dataset.g); };
  };
};

function mpInvite(c, game) {
  if (MP && !MP.over) return note('Finish your current game first.');
  const deck = game === 'mem' ? [...E.list.slice(0, 8).map(e => e[0]), ...E.list.slice(0, 8).map(e => e[0])].sort(() => Math.random() - .5) : null;
  MP = { uid: c.uid, cid: c.id, name: c.name, game, host: true, wait: true, deck };
  mpLog(`🎮 You invited ${c.name} to play ${mpName(game)}…`);
  mpSend(c.uid, { t: 'invite', game, deck, name: S.user.name });
  const me = MP, w = fullDlg('🎮 Waiting…', `<div class="fd-body"><div class="gm-status">Waiting for ${esc(c.name)} to accept ${esc(mpName(game))}…</div></div>`, () => { if (MP === me && me.wait) { me.over = true; mpSend(me.uid, { t: 'cancel' }); } });
  me.waitDlg = w; setTimeout(() => { if (MP === me && me.wait) { w.close(); mpLog(`${c.name} did not answer the game invite.`); } }, 60000);
}

async function mpRecv(p) {
  if (!p || !p.from) return;
  const c = byId('u-' + p.from); if (!c || !c.real) return;
  if (p.t === 'invite') {
    if (MP && !MP.over) return mpSend(p.from, { t: 'busy' });
    const yes = await ask({ title: '🎮 Game invitation', ok: 'Play', note: `<b>${esc(c.name)}</b> invites you to play <b>${esc(mpName(p.game))}</b>.` });
    if (!yes) return mpSend(p.from, { t: 'decline' });
    if (MP && !MP.over) return mpSend(p.from, { t: 'busy' });
    MP = { uid: p.from, cid: c.id, name: c.name, game: p.game, host: false, deck: p.deck };
    mpSend(p.from, { t: 'accept' }); mpLog(`🎮 You joined ${c.name}'s ${mpName(p.game)}.`); return mpStart();
  }
  if (!MP || MP.uid !== p.from) { if (p.t === 'accept') mpSend(p.from, { t: 'quit' }); return; }
  if (p.t === 'accept' && MP.wait) { MP.wait = false; if (MP.waitDlg) { MP.waitDlg.el.remove(); } return mpStart(); }
  if (p.t === 'decline' || p.t === 'busy') { if (MP.waitDlg) MP.waitDlg.el.remove(); mpLog(`${c.name} ${p.t === 'busy' ? 'is already in a game' : 'declined the game'}.`); MP.over = true; return; }
  if (p.t === 'cancel' || p.t === 'quit') { mpEnd(`${c.name} left the game.`); if (MP.onLeft) MP.onLeft(); return; }
  if (p.t === 'mv' && MP.onMove) MP.onMove(p);
}

function mpStart() {
  const g = MP.game, me = MP;
  const dlg = fullDlg(`🎮 ${mpName(g)} · ${me.name}`, '<div class="fd-body"><div class="gm-status" id="st"></div><div id="area"></div><div class="gm-status" id="sc" style="font-size:14px;font-weight:400"></div></div>', () => { if (!me.over) { mpSend(me.uid, { t: 'quit' }); mpEnd('you left the game.'); } });
  const st = dlg.el.querySelector('#st'), area = dlg.el.querySelector('#area'), sc = dlg.el.querySelector('#sc');
  me.onLeft = () => { st.textContent = `${me.name} left the game.`; };
  const finish = t => { st.textContent = t; mpEnd(t); };
  const send = o => mpSend(me.uid, { t: 'mv', ...o });

  if (g === 'ttt') {
    const mine = me.host ? 'X' : 'O', B = Array(9).fill(''); let turn = 'X';
    area.innerHTML = '<div class="ttt">' + '<button type="button"></button>'.repeat(9) + '</div>';
    const cells = [...area.firstChild.children];
    const draw = () => { cells.forEach((b, i) => { b.textContent = B[i]; b.className = B[i] === 'O' ? 'o' : ''; }); };
    const label = () => { st.textContent = turn === mine ? `Your move (${mine})` : `${me.name}'s move (${turn})`; };
    const apply = (i, who) => {
      B[i] = who; draw(); const w = tttWinner(B);
      if (w) return finish(w === 'draw' ? "It's a draw." : w === mine ? 'You won! 🎉' : `${me.name} won this time.`);
      turn = turn === 'X' ? 'O' : 'X'; label();
    };
    area.firstChild.onclick = e => { const i = cells.indexOf(e.target); if (me.over || i < 0 || B[i] || turn !== mine) return; apply(i, mine); send({ i }); };
    me.onMove = p => { if (!me.over && !B[p.i] && turn !== mine) apply(p.i, turn); };
    label();
  } else if (g === 'rps') {
    const ic = ['✊', '✋', '✌️']; let a = 0, b = 0, mineC = null, theirC = null;
    area.innerHTML = '<div class="rps"><button data-c="0" type="button">✊</button><button data-c="1" type="button">✋</button><button data-c="2" type="button">✌️</button></div>';
    st.textContent = 'Best of 3. Choose!'; sc.textContent = `You 0 – 0 ${me.name}`;
    const round = () => {
      if (mineC === null || theirC === null) return;
      const r = (mineC - theirC + 3) % 3; if (r === 1) a++; else if (r === 2) b++;
      st.textContent = `${ic[mineC]} vs ${ic[theirC]} — ${r === 0 ? 'Tie' : r === 1 ? 'You win the round' : me.name + ' wins the round'}`; sc.textContent = `You ${a} – ${b} ${me.name}`; mineC = theirC = null;
      if (a === 2 || b === 2) { me.over = true; mpEnd(`${a === 2 ? 'You won the match! 🎉' : me.name + ' won the match.'} (${a}–${b})`); st.textContent += a === 2 ? ' · You won the match! 🎉' : ` · ${me.name} won the match.`; }
    };
    area.firstChild.onclick = e => { const x = e.target.closest('button'); if (!x || me.over || mineC !== null) return; mineC = +x.dataset.c; send({ c: mineC }); st.textContent = theirC === null ? `You chose ${ic[mineC]}. Waiting for ${me.name}…` : ''; round(); };
    me.onMove = p => { if (me.over || theirC !== null) return; theirC = p.c; if (mineC === null) st.textContent = `${me.name} has chosen. Your turn!`; round(); };
  } else {
    const deck = me.deck; let turn = 'host', open = [], found = 0, lock = false; const score = { host: 0, guest: 0 }, mineR = me.host ? 'host' : 'guest';
    area.innerHTML = '<div class="mem">' + deck.map((id, i) => `<button type="button" data-i="${i}">?</button>`).join('') + '</div>';
    const cards = [...area.firstChild.children];
    const label = () => { st.textContent = turn === mineR ? 'Your turn' : `${me.name}'s turn`; sc.textContent = `You ${score[mineR]} – ${score[mineR === 'host' ? 'guest' : 'host']} ${me.name}`; };
    const flip = i => {
      const b = cards[i]; b.classList.add('up'); b.innerHTML = `<span class="emo">${E.byId[deck[i]].svg}</span>`; open.push(i);
      if (open.length < 2) return;
      if (deck[open[0]] === deck[open[1]]) {
        score[turn]++; open = []; label();
        if (++found === 8) { const m = score[mineR], t = score[mineR === 'host' ? 'guest' : 'host']; finish(m > t ? `You won ${m}–${t}! 🎉` : m < t ? `${me.name} won ${t}–${m}.` : `A tie, ${m}–${t}.`); }
      } else { lock = true; setTimeout(() => { open.forEach(x => { cards[x].classList.remove('up'); cards[x].textContent = '?'; }); open = []; lock = false; turn = turn === 'host' ? 'guest' : 'host'; label(); }, 900); }
    };
    area.firstChild.onclick = e => { const b = e.target.closest('button'); if (!b || me.over || lock || turn !== mineR || b.classList.contains('up')) return; const i = +b.dataset.i; flip(i); send({ i }); };
    me.onMove = p => { if (!me.over && !cards[p.i].classList.contains('up') && open.length < 2) flip(p.i); };
    label();
  }
}
