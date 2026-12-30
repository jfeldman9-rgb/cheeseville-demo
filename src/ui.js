// DOM screens and HUD.
import { CARDS, SPOTS, SPOT, POSTS, AGES, NIGHTS } from './config.js';
import * as P from './plan.js';

export const $ = s => document.querySelector(s);
const ICON = {
  net: '<path d="M4 4h24v24H4zM12 4v24M20 4v24M4 12h24M4 20h24" fill="none" stroke="#ffd24d" stroke-width="2.6"/><g fill="#8a4d2c"><circle cx="4" cy="4" r="3"/><circle cx="28" cy="4" r="3"/><circle cx="4" cy="28" r="3"/><circle cx="28" cy="28" r="3"/></g>',
  wall: '<g fill="#ffb03a" stroke="#6b3210" stroke-width="1.5"><path d="M2 17h13v11H2zM17 17h13v11H17zM2 4h13v11H2zM17 4h13v11H17z"/></g><g fill="#b85a10"><circle cx="8" cy="9" r="2.4"/><circle cx="24" cy="22" r="2.4"/><circle cx="22" cy="9" r="1.6"/><circle cx="10" cy="23" r="1.6"/></g>',
  swiss: '<circle cx="16" cy="16" r="14" fill="#ffd24d" stroke="#6b3210" stroke-width="1.5"/><g fill="#2a1236"><circle cx="16" cy="17" r="4.5"/><circle cx="8" cy="11" r="3"/><circle cx="23" cy="10" r="3.4"/><circle cx="9" cy="22" r="2.6"/><circle cx="23" cy="23" r="2.6"/></g>',
  gouda: '<path d="M6 18L22 6l6 8-16 12z" fill="#ffb03a" stroke="#6b3210" stroke-width="1.5"/><circle cx="11" cy="24" r="6" fill="#e3173d" stroke="#6b3210" stroke-width="1.5"/><circle cx="11" cy="24" r="2" fill="#ffd24d"/>',
};
const svg = k => `<svg viewBox="0 0 32 32" aria-hidden="true">${ICON[k]}</svg>`;
const MARK = {
  paw: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="16" rx="5.5" ry="4.5"/><circle cx="5" cy="10" r="2.4"/><circle cx="9.5" cy="6" r="2.4"/><circle cx="14.5" cy="6" r="2.4"/><circle cx="19" cy="10" r="2.4"/></svg>',
  wheel: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffc53d"/><circle cx="9" cy="9" r="2.2" fill="#8a4a00"/><circle cx="15" cy="13" r="2.6" fill="#8a4a00"/><circle cx="9" cy="16" r="1.6" fill="#8a4a00"/></svg>',
};
const show = (el, on) => { if (el.hidden === on) el.hidden = !on; };

export class UI {
  constructor(view, on) {
    this.view = view; this.on = on; this.card = null; this.moving = null; this.sel = null;
    $('#cards').innerHTML = Object.entries(CARDS).map(([k, c]) => `<button data-card="${k}">${svg(k)}<span>${c.name}</span><b>${c.cost} wheels</b></button>`).join('');
    $('#posts').innerHTML = POSTS.map(p => `<button data-v="${p.id}">${p.name}</button>`).join('');
    $('#cards').onclick = e => { const b = e.target.closest('button'); if (!b) return; this.moving = null; this.card = this.card === b.dataset.card ? null : b.dataset.card; on.sound('ui'); this.tip(this.card ? `${CARDS[this.card].blurb} Tap a glowing spot.` : ''); this.refresh(); };
    $('#court').onclick = e => { const b = e.target.closest('button'); if (b) on.court(b.dataset.v); };
    $('#posts').onclick = e => { const b = e.target.closest('button'); if (b) on.post(b.dataset.v); };
    $('#undo').onclick = on.undo; $('#erase').onclick = on.erase; $('#ready').onclick = on.ready; $('#go').onclick = on.go; $('#fix').onclick = on.fix;
    $('#popMove').onclick = () => { this.moving = this.sel; this.card = null; this.closePop(); this.tip('Tap a new spot. Moving cheese makes it Fresh again.'); this.refresh(); };
    $('#popSell').onclick = () => { const s = this.sel; this.closePop(); on.sell(s); };
    this.spots = SPOTS.map(s => { const b = document.createElement('button'); b.dataset.spot = s.id; b.onclick = () => this.tapSpot(s.id); $('#spots').append(b); return { s, b }; });
    this.labels = ['main', 'alley'].map(r => { const d = document.createElement('div'); d.className = 'route'; $('#spots').append(d); return { r, d }; });
    this.edges = [0, 1, 2].map(() => { const d = document.createElement('div'); d.hidden = true; d.innerHTML = '<i></i><span></span>'; $('#edges').append(d); return d; });
    $('#winded').innerHTML = '<i></i>'.repeat(6);
    // Daisy's memory, pinned to the route the player defended most.
    this.memo = document.createElement('div'); this.memo.className = 'memo'; $('#spots').append(this.memo);
  }
  tip(t) { $('#tip').textContent = t || this.defaultTip || ''; }
  closePop() { this.sel = null; show($('#pop'), false); }
  tapSpot(id) {
    const g = this.plan, it = g.items[id];
    if (this.moving) { const from = this.moving; this.moving = null; if (from !== id) this.on.move(from, id); this.refresh(); return; }
    if (it) {
      this.card = null; this.sel = id; $('#popName').textContent = `${AGES[it.age]} ${CARDS[it.type].name}`; $('#popSell').textContent = `Pick up (+${CARDS[it.type].cost})`; $('#popMove').hidden = false; show($('#pop'), true); this.refresh(); return;
    }
    this.closePop();
    if (this.card) return this.on.place(this.card, id);
    if (this.chalk[id]) { this.on.place(this.chalk[id], id); return; }
    this.tip(SPOT[id].kind === 'cannon' ? 'A cannon post. Pick the Gouda Gun first.' : `${SPOT[id].name}. Pick a cheese card first.`);
  }
  // state: {plan, chalk, counts, fix, edited, canUndo}
  showPlan(state) {
    Object.assign(this, state);
    const g = this.plan;
    $('#planTitle').textContent = this.fix ? 'Change one thing?' : `${NIGHTS[g.night].title}: evening`;
    this.defaultTip = this.fix ? (this.edited ? 'That is your one change. Undo it, or go.' : 'Make one change, or go as you are.') : Object.keys(this.chalk).length ? 'Indy sketched a plan in chalk. Ready builds it, or change anything you like.' : 'Pick a cheese card, then tap a spot.';
    const m = g.memory; show($('#belief'), !!m && !this.fix);
    if (m) {
      const where = m.route === 'main' ? 'Main Street' : 'the side alley', trap = { net: 'nets', swiss: 'Swiss floor' }[m.trap];
      $('#belief').textContent = trap ? `Daisy remembers your ${trap} on ${where}. Every third cat will hop over ${m.trap === 'net' ? 'one' : 'it'}.` : `Daisy remembers how you guarded ${where}. More cats will come the other way.`;
      this.memo.innerHTML = `<img src="assets/portraits/por_daisy.png" alt="">${m.trap ? svg(m.trap) : ''}<span>Daisy<br>remembers</span>`;
    }
    this.memo.hidden = !m;
    show($('#erase'), !this.fix && Object.keys(g.chalk).length > 0); $('#ready').textContent = this.fix ? 'Go' : 'Ready';
    this.tip(); this.refresh();
  }
  refresh() {
    const g = this.plan; if (!g) return;
    const spend = Object.values(this.chalk).reduce((n, t) => n + CARDS[t].cost, 0), lock = this.fix && this.edited;
    $('#purse').textContent = spend ? `${g.wheels} wheels (chalk ${spend})` : `${g.wheels} wheels`;
    for (const b of $('#cards').children) { b.classList.toggle('on', b.dataset.card === this.card); const c = CARDS[b.dataset.card], moves = c.only && P.gunSpot(g); b.disabled = lock || (!moves && c.cost > g.wheels); b.lastElementChild.textContent = moves ? 'Move (free)' : `${c.cost} wheels`; }
    for (const b of $('#court').children) { b.classList.toggle('on', b.dataset.v === g.court); b.disabled = lock && b.dataset.v !== g.court; }
    for (const b of $('#posts').children) { b.classList.toggle('on', b.dataset.v === g.post); b.disabled = lock && b.dataset.v !== g.post; }
    $('#undo').disabled = !this.canUndo;
    const kind = this.card ? CARDS[this.card].kind : this.moving ? CARDS[g.items[this.moving].type].kind : null;
    for (const { s, b } of this.spots) {
      const it = g.items[s.id], ch = this.chalk[s.id];
      b.className = `${it ? 'has' : ch ? 'chalk' : ''} ${kind === s.kind && !it ? 'fit' : ''} ${this.sel === s.id || this.moving === s.id ? 'sel' : ''}`;
      b.disabled = lock; b.innerHTML = it ? `<small class="age${it.age}">${AGES[it.age]}</small>` : ch && !it ? '<small>chalk</small>' : '';
      b.setAttribute('aria-label', `${s.name}: ${it ? `${AGES[it.age]} ${CARDS[it.type].name}` : ch ? `chalk ${CARDS[ch].name}` : 'empty'}`);
    }
    for (const { r, d } of this.labels) { const n = this.counts[r]; d.hidden = !n; d.textContent = `${n} cats`; }
  }
  placeSpots() {
    const v = this.view;
    for (const { s, b } of this.spots) { const p = v.project(s.x, 0.3, s.z); b.style.left = p.x + 'px'; b.style.top = p.y + 'px'; if (s.id === this.sel) { const el = $('#pop'); el.style.left = Math.min(v.size.w - 110, Math.max(110, p.x)) + 'px'; el.style.top = Math.min(v.size.h - 120, p.y + 28) + 'px'; } }
    if (!this.memo.hidden) { const p = this.plan.memory.route === 'main' ? v.project(7.6, 0, 6.6) : v.project(-6.2, 0, 4.6); this.memo.style.left = p.x + 'px'; this.memo.style.top = p.y + 'px'; }
    for (const { r, d } of this.labels) { const p = r === 'main' ? v.project(2.6, 0, -20.2) : v.project(-8.5, 0, -15.2); d.style.left = p.x + 'px'; d.style.top = Math.max(14, p.y) + 'px'; }
  }

  // ---------- night ----------
  hud(sim, now) {
    const b = sim.bella;
    const tired = b.maxPluck - b.pluck, meter = $('#winded');
    [...meter.children].forEach((el, i) => el.style.setProperty('--f', Math.max(0, Math.min(1, tired - i)) * 100 + '%')); meter.setAttribute('aria-label', `Winded ${Math.round(tired)} of ${b.maxPluck}`);
    const left = sim.totalCats - sim.spawned + sim.cats.filter(c => sim.active(c)).length;
    $('#wheels').textContent = `${sim.wheels} wheels`; $('#nightInfo').textContent = `${left} cats left`; $('#waveInfo').textContent = `Wave ${sim.wave} of ${sim.waveCount}`;
    if (this.callUntil > now) { const y = this.view.yaw, dx = this.callAt.x - b.x, dz = this.callAt.z - b.z; $('#callDir').style.transform = `rotate(${Math.atan2(dx * Math.sin(y) + dz * Math.cos(y), dx * Math.cos(y) - dz * Math.sin(y))}rad)`; }
    const g = sim.great; show($('#haul'), g.s > 0.5); $('#haul b').style.width = (g.frac || 0) * 100 + '%'; $('#haul p').textContent = g.moving ? 'The Great Wheel is being stolen!' : 'The Great Wheel is rolling home';
    const k = sim.court, n = $('#bNow'), riders = sim.cats.filter(c => sim.hittable(c) && Math.hypot(c.x, c.z) < 6).length;
    n.classList.toggle('used', k.charges < 1); n.classList.toggle('lit', k.charges > 0 && riders >= 3); n.classList.toggle('tapped', this.tapUntil > now); n.lastElementChild.textContent = k.charges < 1 ? 'Used' : this.tapUntil > now ? 'Again!' : 'Tap twice';
    $('#bSquad span').textContent = sim.squad.mode === 'follow' ? 'With me' : { guarding: 'Holding', crewing: 'Crewing', repairing: 'Repairing', rewinding: 'Rewinding' }[sim.squad.job] || 'Holding';
    $('#bBark').classList.toggle('cool', b.barkCool > 0); $('#bRoll').classList.toggle('cool', b.rollCool > 0);
    show($('#call'), this.callUntil > now); show($('#shout'), this.shoutUntil > now); show($('#hint'), this.hintUntil > now);
  }
  call(e, now) { $('#call p').textContent = e.text; this.callAt = e; this.callBox = null; this.callUntil = now + 2.8; }
  hint(text, now, s = 5) { $('#hint').textContent = text; this.hintUntil = now + s; }
  // Up to three markers: a paw for attackers, a wheel for thieves.
  markers(sim) {
    const v = this.view, list = []; const g = sim.great;
    if (g.moving && !v.visible(g.x, g.z)) list.push({ x: g.x, z: g.z, k: 'wheel', p: -100 });
    for (const c of sim.cats) { if (!sim.active(c) || c.state === 'hole' || c.z < -19 || v.visible(c.x, c.z)) continue; const d = Math.hypot(c.x - sim.bella.x, c.z - sim.bella.z); list.push({ x: c.x, z: c.z, k: c.carry || c.state === 'haul' ? 'wheel' : 'paw', p: d - (c.carry ? 50 : 0) }); }
    list.sort((a, b) => a.p - b.p); if (this.callUntil > 0 && !$('#call').hidden) { if (!this.callBox) { const r = $('#call').getBoundingClientRect(), o = $('#game').getBoundingClientRect(); this.callBox = { l: r.left - o.left, r: r.right - o.left, t: r.top - o.top, b: r.bottom - o.top }; } } else this.callBox = null;
    const boxes = [...(v.hudBoxes || []), ...(this.callBox ? [this.callBox] : [])], { w, h } = v.size, out = [], s = v.safe || { l: 0, r: 0, t: 0, b: 0 }, cx = (w + s.l - s.r) / 2, cy = (h + s.t - s.b) / 2, hx = (w - s.l - s.r) / 2 - 38, hy = (h - s.t - s.b) / 2 - 38;
    for (const m of list) {
      if (out.length === 3) break;
      const q = v.project(m.x, 0.6, m.z); let dx = q.x - cx, dy = q.y - cy; if (!q.front) { dx = -dx; dy = Math.abs(dy) + h; }
      const k = Math.min(hx / Math.max(1, Math.abs(dx)), hy / Math.max(1, Math.abs(dy))), x = cx + dx * k; let y = cy + dy * k;
      // Slide clear of the HUD: down from the top blocks, up from the buttons.
      for (const r of boxes) if (x > r.l - 30 && x < r.r + 30 && y > r.t - 30 && y < r.b + 30) y = r.t < h / 3 ? r.b + 32 : r.t - 32;
      if (out.some(o => Math.hypot(o.x - x, o.y - y) < 60)) continue; out.push({ x, y, k: m.k, a: Math.atan2(dy, dx) });
    }
    this.edges.forEach((el, i) => { const m = out[i]; show(el, !!m); if (!m) return; el.style.left = m.x + 'px'; el.style.top = m.y + 'px'; el.firstElementChild.style.transform = `rotate(${m.a}rad)`; if (el.dataset.k !== m.k) { el.dataset.k = m.k; el.lastElementChild.innerHTML = MARK[m.k]; } });
  }
  minimap(sim) {
    const c = $('#mini canvas'), g = c.getContext('2d'), s = 3.6, X = x => 63 + x * s, Z = z => 70 + z * s; g.clearRect(0, 0, 132, 150);
    g.fillStyle = '#8f74b8'; for (const [x0, x1, z0, z1] of [[-16, 8, -17, -8], [-3, 3, -10, 13], [-15.2, -10.4, -10, 13], [4.5, 17.5, -2.8, 2.8], [-16, 12, 11.5, 21]]) g.fillRect(X(x0), Z(z0), (x1 - x0) * s, (z1 - z0) * s);
    g.fillStyle = '#c0a2d2'; g.beginPath(); g.arc(X(0), Z(0), 6.3 * s, 0, 7); g.fill(); g.strokeStyle = '#ffc53d'; g.lineWidth = 5; g.beginPath(); g.arc(X(0), Z(0), 6 * s, sim.court.angle - 0.6, sim.court.angle + 0.6); g.stroke();
    const dot = (x, z, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(X(x), Z(z), r, 0, 7); g.fill(); };
    for (const it of sim.items) if (!it.spent) dot(it.x, it.z, 5, '#ffd24d'); dot(sim.great.x, sim.great.z, 8, '#ffa02a'); for (const p of sim.poms) dot(p.x, p.z, 3.5, '#ff8a35');
    for (const k of sim.cats) if (sim.active(k) && k.z > -20) dot(k.x, k.z, k.type === 'chonk' ? 8 : 5, k.carry ? '#fff' : '#5a10a0'); dot(sim.bella.x, sim.bella.z, 7, '#d81f3c');
  }

  // ---------- cards between phases ----------
  panel(html, buttons) {
    const p = $('#panel'); p.innerHTML = html + `<div class="row">${buttons.map((b, i) => `<button data-i="${i}" class="${b.go ? 'go' : ''}">${b.t}</button>`).join('')}</div>`;
    p.querySelectorAll('button[data-i]').forEach(b => { b.onclick = () => buttons[b.dataset.i].f(); }); show(p, true); p.querySelector('.go')?.focus({ preventScroll: true });
  }
  dawn(night, r, d, buttons) {
    const names = { main: 'Main Street', alley: 'the side alley' }, ripe = d.ripened.map(x => `${SPOT[x.spot].name}: ${CARDS[x.type].name} is now ${AGES[x.age]}`);
    this.panel(`<div class="head"><img src="assets/portraits/por_bama.png" alt="Bama"><div><h2>Dawn after ${NIGHTS[night].title}</h2><p>Bama has counted the stores.</p></div></div>
      <dl><dt>Great Wheel</dt><dd>Safe</dd><dt>Cats netted</dt><dd>${r.netted}</dd><dt>Cats sent running</dt><dd>${r.chased}</dd><dt>Wheels stolen</dt><dd>${r.stolen}</dd><dt>Wheels won back</dt><dd>${r.recovered}</dd><dt>Wheels saved</dt><dd>${r.wheels}</dd><dt>Income: town ${d.income.base}, netted cats ${d.income.netted}, cellar ${d.income.cellar}</dt><dd>+${d.income.base + d.income.netted + d.income.cellar}</dd></dl>
      ${ripe.length ? `<div><h3>Ripened overnight</h3><p>${ripe.join('<br>')}</p></div>` : ''}<div><h3>What Daisy learned</h3><p>You guard ${names[d.memory.route]} most${d.memory.trap ? `, and the ${CARDS[d.memory.trap].name} did the most work` : ''}.</p></div>`, buttons);
  }
  // Both nights side by side.
  summary(history, buttons) {
    const rows = [['Cats netted', 'netted'], ['Cats sent running', 'chased'], ['Wheels stolen', 'stolen'], ['Wheels won back', 'recovered'], ['Wheels saved', 'saved'], ['Wheels earned', 'earned']];
    this.panel(`<div class="head"><img src="assets/portraits/por_bella.png" alt="Bella"><div><h2>The Gate held</h2><p>The Great Wheel is safe. Daisy is still out there, but tonight Cheeseville sleeps.</p></div></div>
      <table><tr><th></th>${history.map(n => `<th>${NIGHTS[n.night].title}</th>`).join('')}</tr>${rows.map(([t, k]) => `<tr><td>${t}</td>${history.map(n => `<td>${n[k]}</td>`).join('')}</tr>`).join('')}</table>`, buttons);
  }
}
