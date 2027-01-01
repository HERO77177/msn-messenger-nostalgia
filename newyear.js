'use strict';
// Seasonal: Santa hat + "Happy New Year 2027" countdown. Removes itself after 2 January 2027 (local time).
(() => {
  const NY = new Date(2027, 0, 1, 0, 0, 0), END = new Date(2027, 0, 3, 0, 0, 0); // END = end of 2 Jan
  if (Date.now() >= END) return;
  const HAT = '<svg viewBox="0 0 64 48" aria-hidden="true"><path d="M6 38 C10 10 34 2 50 14 C44 14 40 20 40 30 Z" fill="#d9262c"/><path d="M6 38 C10 10 34 2 50 14 C48 12 44 12 40 14 C28 10 14 18 10 34Z" fill="#ef4a4f" opacity=".7"/><rect x="2" y="32" width="44" height="12" rx="6" fill="#fff"/><circle cx="52" cy="14" r="7" fill="#fff"/></svg>';
  const css = document.createElement('style');
  css.textContent = `.ny-hat{position:absolute;width:30px;height:23px;pointer-events:none;z-index:6;transform:rotate(-14deg);filter:drop-shadow(0 1px 1px rgba(0,0,0,.35))}.ny-hat svg{width:100%;height:100%;display:block}
.ny-hat.big{width:46px;height:35px}.ny-host{position:relative}
.ny-bar{margin:0;padding:4px 8px;text-align:center;font-size:12.5px;font-weight:700;color:#fff;background:linear-gradient(90deg,#b3141b,#d9262c 40%,#1f7a3d 100%);text-shadow:0 1px 1px rgba(0,0,0,.4);letter-spacing:.2px}
.ny-bar b{font-variant-numeric:tabular-nums;background:rgba(0,0,0,.25);border-radius:4px;padding:0 5px;margin-left:3px}`;
  document.head.append(css);
  const hat = (host, cls, style) => { if (!host || host.querySelector(':scope > .ny-hat')) return; host.classList.add('ny-host'); const h = document.createElement('i'); h.className = 'ny-hat ' + (cls || ''); h.innerHTML = HAT; if (style) h.style.cssText += style; host.append(h); };
  const bars = [];
  const bar = (before) => { if (!before || before.previousElementSibling?.classList.contains('ny-bar')) return; const d = document.createElement('div'); d.className = 'ny-bar'; before.before(d); bars.push(d); };
  const pad = n => String(n).padStart(2, '0');
  const tick = () => {
    const now = Date.now();
    if (now >= END) { document.querySelectorAll('.ny-hat,.ny-bar').forEach(x => x.remove()); document.querySelectorAll('.ny-host').forEach(x => x.classList.remove('ny-host')); clearInterval(t); css.remove(); return; }
    let txt;
    if (now >= NY) txt = '🎆 Happy New Year 2027! 🎆';
    else { const s = Math.floor((NY - now) / 1000), d = Math.floor(s / 86400); txt = `🎅 Happy New Year 2027 in <b>${d}d ${pad(Math.floor(s % 86400 / 3600))}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}</b>`; }
    bars.forEach(b => { if (b.innerHTML !== txt) b.innerHTML = txt; });
  };
  const setup = () => {
    hat(document.querySelector('.si-brand .brand-mark'), '', 'left:-6px;top:-9px');
    hat(document.querySelector('#signing .brand-mark'), 'big', 'left:-8px;top:-16px');
    hat(document.querySelector('#s-list .hdr'), '', 'left:10px;top:1px;width:34px;height:26px');
    bar(document.querySelector('.signin-bg .si-form')); bar(document.querySelector('#s-list .hdr')); tick();
  };
  const t = setInterval(tick, 1000);
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', setup) : setup();
})();
