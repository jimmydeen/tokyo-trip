// Itinerary planner: pure functions, no DOM. Works in the browser (window.Planner) and in node (module.exports).
(function (root) {
  const DAYS = [28, 29, 30];
  const DN = { 28: 'Mon 28', 29: 'Tue 29', 30: 'Wed 30' };
  const HOTEL = 'hotel';
  const MEAL = { B: [420, 630], L: [660, 870], D: [1050, 1290], X: [1260, 1620] };
  const MEALNAME = { B: 'Breakfast', L: 'Lunch', D: 'Dinner', X: 'Late bite' };
  // Day-specific meal windows: on arrival day lunch is late, right after reaching the hotel.
  const MEALDAY = { 28: { L: [840, 975] } };
  const mealWin = (d, s) => (MEALDAY[d] && MEALDAY[d][s]) || MEAL[s];
  const DAYEND = 1410;      // 23:30 for ordinary things
  const LATEEND = 1620;     // 03:00 for night / late food
  const LEAVE30 = 960;      // must be back in Shibuya by 16:00 on the 30th
  const RANK = { o: 0, l: 1, u: 2, c: 3 };
  const MEALSLOTS = { 28: ['L', 'D'], 29: ['L', 'D'], 30: ['L'] };   // meals every day must have
  const TRAVELW = 1.5;     // travel minutes count extra: zig-zagging across town wastes the day

  const t2m = s => { const [h, m] = String(s).split(':'); return (+h) * 60 + (+(m || 0)); };
  const m2t = m => { const h = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0'); return h >= 24 ? `${h - 24}:${mm}` : `${h}:${mm}`; };
  const parseWins = s => String(s || '').split('|').filter(Boolean).map(w => w.split('-').map(t2m));

  function ctx(areas, acts, weather, hotel) {
    const A = {};
    areas = { ...areas, hotel: hotel ? [hotel.name, hotel.lat, hotel.lng] : (areas.hotel || areas.shibuya) };
    for (const k in areas) { const [name, lat, lng, x, hub, far] = areas[k]; A[k] = { name, lat, lng, x: x || 0, hub, far: far || 0 }; }
    const ACT = {}; for (const a of acts) ACT[a.id] = a;
    const hav = (p, q) => { const R = 6371, r = Math.PI / 180, dl = (q.lat - p.lat) * r, dg = (q.lng - p.lng) * r;
      const h = Math.sin(dl / 2) ** 2 + Math.cos(p.lat * r) * Math.cos(q.lat * r) * Math.sin(dg / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
    const dist = (a, b) => (A[a] && A[b]) ? hav(A[a], A[b]) : 99;
    function travel(a, b) {
      if (!a || !b || a === b) return a === b ? 6 : 0;
      const P = A[a], Q = A[b]; if (!P || !Q) return 30;
      if (P.hub && Q.hub) return P.far + Q.far + travel(P.hub, Q.hub);
      if (P.hub) return P.far + (P.hub === b ? 0 : travel(P.hub, b));
      if (Q.hub) return travel(b, a);
      const km = hav(P, Q);
      return Math.round(km < 1.3 ? km * 14 + 4 : 9 + km * 2.7 + P.x + Q.x);
    }
    // Travel between exact spots when we know them (a place's own coordinates), else neighbourhood centres.
    function travelP(p, q) {
      if (!p || !q) return 0;
      const P = A[p.a], Q = A[q.a];
      if (!P || !Q || P.hub || Q.hub || !(p.lat && q.lat)) return travel(p.a, q.a);
      const km = hav(p, q);
      if (km < 0.08) return 3;
      return Math.round(km < 1.3 ? km * 14 + 4 : 9 + km * 2.7 + (p.a === q.a ? 0 : P.x + Q.x));
    }
    const posOf = u => { const p = u.parts && u.parts[0]; const a = A[u.area]; return p && p.lat ? { a: u.area, lat: p.lat, lng: p.lng } : a ? { a: u.area, lat: a.lat, lng: a.lng } : null; };
    const mode = (a, b) => (A[a]?.hub || A[b]?.hub) ? 'train' : (dist(a, b) < 1.3 ? 'walk' : 'train');
    return { A, ACT, dist, travel, travelP, posOf, mode, W: weather || {} };
  }

  const status = (act, d) => (act.y || 'uuu')[DAYS.indexOf(d)] || 'u';
  const actWins = (act, d) => status(act, d) === 'c' ? [] : parseWins((act.hx && act.hx[d]) || act.h || '0-24');
  function intersect(a, b) { const out = []; for (const [s1, e1] of a) for (const [s2, e2] of b) { const s = Math.max(s1, s2), e = Math.min(e1, e2); if (e > s) out.push([s, e]); } return out; }

  function unitWins(u, d) {
    if (u.ph) return [[0, 2000]];
    let w = actWins(u.parts[0], d);
    for (const p of u.parts.slice(1)) w = intersect(w, actWins(p, d));
    return w;
  }
  function unitStatus(u, d) { if (u.ph) return 'o'; let s = 'o'; for (const p of u.parts) { const t = status(p, d); if (RANK[t] > RANK[s]) s = t; } return s; }
  const isLate = u => u.parts?.some(p => p.c === 'night' || (p.c === 'food' && /X/.test(p.m || '')));

  // Build planning units from picks. Solo picks with disjoint travellers and nearby areas run in parallel.
  function buildUnits(C, picks, trav) {
    const out = [], solo = [];
    for (const id of Object.keys(picks)) {
      const a = C.ACT[id], p = picks[id]; if (!a || !p || !p.p) continue;
      const who = p.who && p.who.length && p.who.length < trav.length ? p.who.filter(w => trav.includes(w)) : null;
      const u = { key: id, parts: [a], ids: [id], who, whoParts: null, must: p.p === 'must', pin: p.pin || null, lock: p.lock || null,
        dur: a.d, area: a.fl ? null : a.a, float: !!a.fl, food: a.c === 'food', m: a.c === 'food' ? (a.m || 'S') : '' };
      if (who && who.length && !u.food && !u.pin) solo.push(u); else out.push(u);
    }
    const used = new Set();
    solo.sort((x, y) => y.dur - x.dur);
    for (let i = 0; i < solo.length; i++) {
      if (used.has(i)) continue;
      let best = -1, bd = 1e9; const X = solo[i];
      for (let j = i + 1; j < solo.length; j++) {
        if (used.has(j)) continue; const Y = solo[j];
        if (X.who.some(w => Y.who.includes(w))) continue;
        const km = C.dist(X.area, Y.area); if (km > 4) continue;
        if (X.lock && Y.lock && X.lock !== Y.lock) continue;
        if (!DAYS.some(d => actWins(X.parts[0], d).length && actWins(Y.parts[0], d).length)) continue;
        const score = km + Math.abs(X.dur - Y.dur) / 60;
        if (score < bd) { bd = score; best = j; }
      }
      used.add(i);
      if (best >= 0) {
        used.add(best); const Y = solo[best];
        out.push({ key: X.key + '+' + Y.key, parts: [X.parts[0], Y.parts[0]], ids: [X.key, Y.key], who: null, whoParts: [X.who, Y.who],
          must: X.must || Y.must, pin: null, lock: X.lock || Y.lock, dur: Math.max(X.dur, Y.dur), area: X.area, food: false, m: '', pair: true });
      } else out.push(X);
    }
    return out;
  }

  function placeholder(d, slot, quick) { return { key: `meal:${d}:${slot}${quick ? ':q' : ''}`, ph: slot, quick: !!quick, parts: [], ids: [], dur: quick ? 30 : 60, area: null, food: true, m: slot, lock: d, must: false }; }

  // Lay out one day's units in order; returns times, conflicts and cost.
  function simulate(C, day, units, start) {
    const H = { a: HOTEL, lat: C.A[HOTEL].lat, lng: C.A[HOTEL].lng };
    let t = start, loc = HOTEL, pos = H; const used = {}; const rows = []; let travelSum = 0, wait = 0, pen = 0, nconf = 0;
    for (const u of units) {
      const upos = (u.ph || u.float) ? null : (u.pos || (u.pos = C.posOf(u)));
      const tr = upos ? C.travelP(pos, upos) : 0;
      const arrive = t + tr; const conf = [];
      const W = unitWins(u, day); let cands = [];
      if (!W.length) conf.push(`Closed on ${DN[day]}`);
      else if (u.food) {
        for (const s of u.m) {
          if (s === 'S') { for (const [a, b] of W) cands.push([a, b - Math.min(u.dur, 30), null]); continue; }
          if (used[s] || !MEAL[s]) continue;
          const mw = mealWin(day, s); for (const [a, b] of W) { const lo = Math.max(a, mw[0]), hi = Math.min(b - Math.min(u.dur, 45), mw[1]); if (hi >= lo) cands.push([lo, hi, s]); }
        }
        if (!cands.length && W.length) conf.push(u.m.replace(/S/g, '').split('').some(s => used[s]) ? `Already have ${u.m.split('').filter(s => used[s]).map(s => MEALNAME[s].toLowerCase()).join('/')} this day` : 'Not open at a meal time');
      } else for (const [a, b] of W) cands.push([a, b - u.dur, null]);
      let st = null, slot = null;
      if (u.pin && u.pin.d == day) {
        st = t2m(u.pin.t);
        if (st < arrive - 2) conf.push(`Can't reach the pinned ${m2t(st)} — earliest ${m2t(arrive)}`);
        const c = cands.find(([a, b]) => st >= a && st <= b); if (c) slot = c[2]; else if (W.length && !conf.length) conf.push(`Not open at the pinned ${m2t(st)}`);
      } else {
        cands.sort((x, y) => Math.max(x[0], arrive) - Math.max(y[0], arrive));
        const c = cands.find(([a, b]) => Math.max(a, arrive) <= b);
        if (c) { st = Math.max(c[0], arrive); slot = c[2]; }
        else { st = arrive; if (W.length && !conf.length) { const lastClose = Math.max(...W.map(w => w[1])); conf.push(arrive >= lastClose - 15 ? `Closes ${m2t(lastClose)} — too late by then` : 'Opening hours don’t fit here'); } }
      }
      const end = st + u.dur;
      if (day !== 30 && end > (isLate(u) ? LATEEND : DAYEND)) conf.push('Runs past the end of the day');
      if (slot) used[slot] = 1;
      const s = unitStatus(u, day); pen += s === 'u' ? 30 : s === 'l' ? 4 : 0;
      if (slot === 'X' && /D/.test(u.m)) pen += 80;
      if (slot === 'D' && st > 1200) pen += (st - 1200) / 2;
      if (slot === 'L' && st > mealWin(day, 'L')[1] - 60) pen += (st - (mealWin(day, 'L')[1] - 60)) / 2;
      const wx = C.W[day];
      if (wx) for (const p of u.parts) {
        if (p.out && wx.rain >= 50) pen += 45; else if (p.out && wx.rain >= 30) pen += 15;
        if (p.wind && wx.wind >= 30) pen += 35;
        if (p.clear && wx.rain < 30 && wx.cloud < 50) pen -= 10;
      }
      if (slot === 'B' && /L/.test(u.m) && st > 600) pen += 10;
      for (const p of u.parts) if (p.bw && !parseWins(p.bw).some(([a, b]) => st >= a && st <= b)) pen += 55;
      for (const p of u.parts) if (p.c === 'night' && st < 1080) pen += 70;   // karaoke and bars belong in the evening
      if (u.parts.length && u.parts.some(p => p.pref && p.pref[day])) pen += u.parts.reduce((a, p) => a + ((p.pref && p.pref[day]) || 0), 0);
      wait += Math.max(0, st - arrive); travelSum += tr; nconf += conf.length;
      rows.push({ u, tr, from: loc, arrive, start: st, end, slot, conf, status: s });
      t = end; if (upos) { loc = u.area; pos = upos; }
    }
    const back = C.travelP(pos, H);
    // a day without its lunch/dinner is never acceptable: score it as very bad so no step can drop a meal
    const missingMeals = (MEALSLOTS[day] || []).filter(sl => !rows.some(r => r.slot === sl));
    pen += missingMeals.length * 800;
    for (const r of rows) if (r.u.quick) pen += 60;   // a 30-min quick meal is a last resort
    let endConf = null;
    if (day === 30 && t + back > LEAVE30) { endConf = `Back at the hotel at ${m2t(t + back)} — you need to leave for Narita by 16:00`; nconf++; }
    const load = units.reduce((a, u) => a + u.dur, 0);
    return { rows, endConf, back, nconf, missingMeals, end: t, cost: (travelSum + back) * TRAVELW + wait * 0.35 + pen + load * load / 9000 };
  }

  function allowedDays(u, starts) {
    return DAYS.filter(d => (!u.pin || +u.pin.d === d) && (!u.lock || +u.lock === d) && unitWins(u, d).length);
  }

  function bestInsert(C, plan, u, starts) {
    let best = null;
    for (const d of allowedDays(u, starts)) {
      const base = simulate(C, d, plan[d], starts[d]);
      for (let i = 0; i <= plan[d].length; i++) {
        const trial = plan[d].slice(); trial.splice(i, 0, u);
        const r = simulate(C, d, trial, starts[d]);
        if (r.nconf > base.nconf) continue;
        const cost = r.cost - base.cost;
        if (!best || cost < best.cost) best = { d, i, cost };
      }
    }
    return best;
  }

  function reason(C, u, starts) {
    const open = DAYS.filter(d => unitWins(u, d).length);
    if (!open.length) return 'Closed all three days' + (u.parts.some(p => (p.y || '').includes('c')) ? ' (year-end closure)' : '');
    if (u.pin) return `Doesn’t work at the pinned ${DN[u.pin.d]} ${u.pin.t} — check it’s open then and reachable`;
    if (u.lock && !open.includes(+u.lock)) return `Closed on ${DN[u.lock]}, the day you moved it to`;
    if (u.lock) return `No room on ${DN[u.lock]}, the day you moved it to`;
    if (u.food) return `No free ${u.m.split('').filter(s => s !== 'S').map(s => MEALNAME[s].toLowerCase()).join(' or ')} slot left on ${open.map(d => DN[d]).join(', ')}`;
    return `No room left on ${open.map(d => DN[d]).join(', ')} — drop a Keen or pin it`;
  }


  // If a pin can't be reached from the hotel at the day's start time, start that day earlier (not before 6:00).
  function startsForPins(C, units, starts) {
    const out = { ...starts }; const H = { a: HOTEL, lat: C.A[HOTEL].lat, lng: C.A[HOTEL].lng };
    for (const u of units) if (u.pin) { const d = +u.pin.d; const need = t2m(u.pin.t) - C.travelP(H, C.posOf(u)) - 5; if (d !== 28 && need < out[d]) out[d] = Math.max(360, Math.floor(need / 5) * 5); }
    return out;
  }

  function autoPlan(C, picks, trav, starts0, budgetMs = 350) {
    const units = buildUnits(C, picks, trav);
    const starts = startsForPins(C, units, starts0);
    let best = null, seed = 1; const t0 = Date.now();
    for (let k = 0; k < 40; k++) {
      const r = planOnce(C, units, starts, k === 0 ? null : () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; });
      if (!best || r.score < best.score) best = r;
      if (Date.now() - t0 > budgetMs) break;
    }
    exactOrder(C, best.plan, starts);
    return { days: { 28: best.plan[28].map(u => u.key), 29: best.plan[29].map(u => u.key), 30: best.plan[30].map(u => u.key) }, uns: best.uns, starts };
  }

  function planOnce(C, units, starts, rnd) {
    const plan = { 28: [], 29: [], 30: [] }; const uns = [];
    const flex = u => allowedDays(u, starts).length;
    const sortU = arr => arr.map(u => [u, rnd ? rnd() * 2.5 : 0]).sort((x, y) => (flex(x[0]) + x[1]) - (flex(y[0]) + y[1]) || y[0].dur - x[0].dur).map(x => x[0]);
    const place = u => { const r = bestInsert(C, plan, u, starts); if (r) { plan[r.d].splice(r.i, 0, u); return true; } return false; };
    const groups = [
      units.filter(u => u.pin),
      sortU(units.filter(u => !u.pin && u.must)),
      sortU(units.filter(u => !u.pin && !u.must && u.food)),
      'meals',
      sortU(units.filter(u => !u.pin && !u.must && !u.food)),
    ];
    for (const g of groups) {
      if (g === 'meals') {
        for (const d of DAYS) for (const s of MEALSLOTS[d]) {
          const r = simulate(C, d, plan[d], starts[d]);
          if (!r.rows.some(x => x.slot === s)) place(placeholder(d, s));
        }
        continue;
      }
      for (const u of g) {
        if (place(u)) continue;
        if (u.pin) { const d = +u.pin.d; let bi = 0, bv = Infinity; for (let i = 0; i <= plan[d].length; i++) { const tr = plan[d].slice(); tr.splice(i, 0, u); const r = simulate(C, d, tr, starts[d]); const v = r.cost + r.nconf * 300; if (v < bv) { bv = v; bi = i; } } plan[d].splice(bi, 0, u); continue; }
        uns.push({ key: u.key, reason: reason(C, u, starts), must: u.must, unit: u });
      }
    }
    // improvement: pull each unit out and re-insert it where it costs least
    for (let pass = 0; pass < 2; pass++) for (const d of DAYS) for (const u of plan[d].slice()) {
      if (u.pin || u.ph) continue;
      const i = plan[d].indexOf(u); plan[d].splice(i, 1);
      if (!place(u)) plan[d].splice(i, 0, u);
    }
    // every day keeps its meals: if a slot is missing, bump the least important non-food Keen to make room
    const bumped = [];
    for (const d of DAYS) for (const sl of MEALSLOTS[d]) {
      const has = () => simulate(C, d, plan[d], starts[d]).rows.some(x => x.slot === sl);
      if (has()) continue;
      if (place(placeholder(d, sl)) && has()) continue;
      if (place(placeholder(d, sl, true)) && has()) continue;
      const kick = plan[d].filter(u => !u.must && !u.pin && !u.food && !u.ph).sort((x, y) => y.dur - x.dur);
      for (const k of kick) {
        plan[d].splice(plan[d].indexOf(k), 1); bumped.push(k);
        if ((place(placeholder(d, sl)) || place(placeholder(d, sl, true))) && has()) break;
      }
    }
    for (const k of bumped) if (!place(k)) uns.push({ key: k.key, reason: 'Bumped to keep time for meals — drop something else or pin it', must: false });
    localSearch(C, plan, starts, uns);
    let score = uns.reduce((a, x) => a + (x.must ? 2000 : 500), 0);
    for (const d of DAYS) { const r = simulate(C, d, plan[d], starts[d]); score += r.cost + r.nconf * 300 + r.back * 0.5; }
    return { plan, uns: uns.map(({ unit, ...x }) => x), score };
  }

  // Clean-up after greedy placement: move stops, swap stops between days, and reverse runs of stops,
  // keeping any change that lowers the plan's total cost. This is what untangles cross-town zig-zags.
  function localSearch(C, plan, starts, uns) {
    const dayScore = d => { const r = simulate(C, d, plan[d], starts[d]); return r.cost + r.nconf * 300; };
    const okDay = (u, d) => allowedDays(u, starts).includes(d);
    const sc = {}; for (const d of DAYS) sc[d] = dayScore(d);
    const bestPos = (d, u) => { let best = null; for (let i = 0; i <= plan[d].length; i++) { plan[d].splice(i, 0, u); const v = dayScore(d); plan[d].splice(i, 1); if (!best || v < best.v) best = { i, v }; } return best; };
    const t0 = Date.now();
    for (let pass = 0, improved = true; improved && pass < 6 && Date.now() - t0 < 250; pass++) {
      improved = false;
      // 1. reverse a run of stops within a day (2-opt)
      for (const d of DAYS) for (let i = 0; i < plan[d].length - 1; i++) for (let j = i + 1; j < plan[d].length; j++) {
        const seg = plan[d].slice(i, j + 1); if (seg.some(u => u.pin)) continue;
        const old = plan[d].slice(); plan[d].splice(i, seg.length, ...seg.reverse());
        const v = dayScore(d); if (v < sc[d] - 0.5) { sc[d] = v; improved = true; } else plan[d] = old;
      }
      // 2. move one stop to its best spot on any allowed day
      for (const d of DAYS) for (const u of plan[d].slice()) {
        if (u.pin) continue; const i = plan[d].indexOf(u); if (i < 0) continue; plan[d].splice(i, 1); const without = dayScore(d);
        let best = { d, i, gain: 0 };
        for (const e of DAYS) { if (u.ph ? e !== d : !okDay(u, e)) continue; const b = bestPos(e, u); const gain = sc[d] + (e === d ? 0 : sc[e]) - (without + (e === d ? b.v - without : b.v)) - (e === d ? 0 : 0);
          const tot = e === d ? b.v : without + b.v; const was = e === d ? sc[d] : sc[d] + sc[e]; const g = was - (e === d ? b.v : without + b.v);
          if (g > best.gain + 0.5) best = { d: e, i: b.i, gain: g }; }
        plan[best.d].splice(best.i, 0, u);
        if (best.gain > 0) { improved = true; for (const x of DAYS) sc[x] = dayScore(x); }
      }
      // 3. swap two stops on different days, each going to its best spot
      for (const d of DAYS) for (const e of DAYS) { if (e <= d) continue;
        for (const u of plan[d].slice()) for (const v of plan[e].slice()) {
          if (!plan[d].includes(u) || !plan[e].includes(v)) continue;   // already moved by an earlier swap
          if (u.pin || v.pin || u.ph || v.ph || !okDay(u, e) || !okDay(v, d)) continue;
          const A = plan[d].slice(), B = plan[e].slice();
          plan[d].splice(plan[d].indexOf(u), 1); plan[e].splice(plan[e].indexOf(v), 1);
          const bv = bestPos(d, v); plan[d].splice(bv.i, 0, v); const bu = bestPos(e, u); plan[e].splice(bu.i, 0, u);
          const nd = dayScore(d), ne = dayScore(e);
          if (nd + ne < sc[d] + sc[e] - 0.5) { sc[d] = nd; sc[e] = ne; improved = true; } else { plan[d] = A; plan[e] = B; }
        } }
    }
    // try once more to fit anything left unscheduled into the tidier days
    for (const x of uns.slice()) { const u = x.unit; if (!u) continue; const r = bestInsert(C, plan, u, starts); if (r) { plan[r.d].splice(r.i, 0, u); uns.splice(uns.indexOf(x), 1); } }
  }

  // Final step: for each day with up to 8 stops, try every order and keep the best one.
  function exactOrder(C, plan, starts) {
    for (const d of DAYS) {
      const us = plan[d]; if (us.length < 3 || us.length > 8) continue;
      let best = us.slice(), bv = simulate(C, d, us, starts[d]); bv = bv.cost + bv.nconf * 300;
      const a = us.slice(), n = a.length, c = new Array(n).fill(0); let i = 0;
      while (i < n) {           // Heap's algorithm
        if (c[i] < i) { const j = i % 2 ? c[i] : 0; [a[j], a[i]] = [a[i], a[j]];
          const r = simulate(C, d, a, starts[d]); const v = r.cost + r.nconf * 300; if (v < bv - 0.01) { bv = v; best = a.slice(); }
          c[i]++; i = 0; } else { c[i] = 0; i++; }
      }
      plan[d] = best;
    }
  }

  // Best order for one day's stops (up to 8), for the "is this the best order?" check in the app.
  function bestDayOrder(C, d, units, start) {
    if (units.length < 2 || units.length > 8) return null;
    const score = us => { const r = simulate(C, d, us, start); return r.cost + r.nconf * 300; };
    let best = units.slice(), bv = score(units);
    const a = units.slice(), n = a.length, c = new Array(n).fill(0); let i = 0;
    while (i < n) { if (c[i] < i) { const j = i % 2 ? c[i] : 0; [a[j], a[i]] = [a[i], a[j]]; const v = score(a); if (v < bv - 0.01) { bv = v; best = a.slice(); } c[i]++; i = 0; } else { c[i] = 0; i++; } }
    return best;
  }
  const travelOf = r => r.rows.reduce((a, x) => a + x.tr, 0) + r.back;

  // Stops that can trade places without new clashes: same day (swap order) or across days (swap days).
  function swapOptions(C, days, starts, maxExtra = 20) {
    const out = {}; const sim = d => simulate(C, d, days[d], starts[d]);
    const base = {}; for (const d of DAYS) base[d] = sim(d);
    const ok = u => u && !u.ph && !u.pin;
    const add = (k, o) => (out[k] = out[k] || []).push(o);
    for (const d of DAYS) {
      const us = days[d];
      for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
        if (!ok(us[i]) || !ok(us[j]) || !!us[i].food !== !!us[j].food) continue;
        const t = us.slice(); [t[i], t[j]] = [t[j], t[i]];
        const r = simulate(C, d, t, starts[d]); if (r.nconf > base[d].nconf) continue;
        const extra = travelOf(r) - travelOf(base[d]); if (extra > maxExtra) continue;
        add(us[i].key, { with: us[j].key, d, e: d, extra }); add(us[j].key, { with: us[i].key, d, e: d, extra });
      }
    }
    for (const d of DAYS) for (const e of DAYS) { if (e <= d) continue;
      days[d].forEach((u, i) => days[e].forEach((v, j) => {
        if (!ok(u) || !ok(v) || !!u.food !== !!v.food) return;   // food trades with food, sights with sights
        if (!allowedDaysLoose(u, e) || !allowedDaysLoose(v, d)) return;
        const A = days[d].slice(), B = days[e].slice(); A[i] = v; B[j] = u;
        const ra = simulate(C, d, A, starts[d]), rb = simulate(C, e, B, starts[e]);
        if (ra.nconf + rb.nconf > base[d].nconf + base[e].nconf) return;
        const extra = travelOf(ra) + travelOf(rb) - travelOf(base[d]) - travelOf(base[e]); if (extra > maxExtra) return;
        add(u.key, { with: v.key, d, e, extra }); add(v.key, { with: u.key, d: e, e: d, extra });
      }));
    }
    for (const k in out) out[k].sort((x, y) => x.extra - y.extra);
    return out;
  }
  const allowedDaysLoose = (u, d) => !u.pin && unitWins(u, d).length > 0;

  function resolve(C, keys, unitsByKey) {
    return keys.map(k => { if (k.startsWith('meal:')) { const [, d, s, q] = k.split(':'); return placeholder(+d, s, q === 'q'); } return unitsByKey[k]; }).filter(Boolean);
  }

  const api = { DAYS, DN, HOTEL, MEAL, MEALNAME, mealWin, startsForPins, bestDayOrder, swapOptions, travelOf, t2m, m2t, parseWins, ctx, status, actWins, buildUnits, simulate, autoPlan, resolve, unitWins, unitStatus };
  if (typeof module !== 'undefined') module.exports = api; else root.Planner = api;
})(typeof window !== 'undefined' ? window : globalThis);
