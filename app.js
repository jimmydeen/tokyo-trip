{
const { useState, useMemo, useEffect, useRef } = React;
const html = htm.bind(React.createElement);
const P = window.Planner;
const { DAYS, DN, m2t, t2m } = P;

const CATS = {
  food: ['Food', '#ff8a3d'], fashion: ['Fashion', '#b9a2ff'], watch: ['Watches', '#7fb2ff'],
  golf: ['Golf shop', '#5fd3dc'], sight: ['Sights', '#ff8b81'], season: ['Seasonal', '#ffc928'],
  night: ['Night', '#c7b8ff'], trip: ['Day trips', '#ff9fd0'],
};
// Simple drawn icons, one per category (24×24, stroked).
const ICONS = {
  food: 'M3 11h18a9 9 0 0 1-18 0z M14 3l-3 6 M19 3l-5 6',
  fashion: 'M8 3L3 6l2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z',
  watch: 'M9 2h6l1 4H8z M8 18h8l-1 4H9z M12 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12z M12 9v3l2 1.5',
  golf: 'M7 21V3l10 4-10 4 M3 21h9',
  sight: 'M2 5c7 1.5 13 1.5 20 0 M4 9.5h16 M7 5.5V21 M17 5.5V21',
  season: 'M12 2v20 M3.3 7l17.4 10 M3.3 17L20.7 7',
  night: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
  trip: 'M2 20l7-12 3 4 2-3 8 11z M7.2 11h3.6',
};
const TRAV0 = ['JD', 'Irene', 'May', 'Anna', 'JP', 'Gomo'];
const AVC = ['#ffc928', '#ff8b81', '#b9a2ff', '#7fd4ff', '#ffb36b', '#ff9fd0'];
const STATUS = { o: 'open', l: 'likely open', u: 'check', c: 'closed' };
const START0 = { 28: 870, 29: 540, 30: 540 };
const KEY = 'jtrip.v1';
const DAYINFO = { 28: ['Mon', 'Land at Narita 11:35 · free from about 14:30'], 29: ['Tue', 'The big full day'], 30: ['Wed', 'Leave the hotel 16:00 · fly home 19:40'] };
const INAME = Object.fromEntries(INTERESTS);
const CATTAG = { food: 'food_inst', fashion: 'vintage', watch: 'watches', golf: 'golf', sight: 'photo', season: 'lights', night: 'night', trip: 'daytrip' };
const tagsOf = a => (ITAGS[a.id] || a.t || CATTAG[a.c] || '').split(' ').filter(Boolean);
const mapsQ = a => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a.q ? (/tokyo|kamakura|fuji|pagoda|yomiuri/i.test(a.q) ? a.q : a.q + ' Tokyo') : `${a.n} ${(AREAS[a.a] || [''])[0]} Tokyo`);
function MapBtn({ a, label }) {
  return html`<a class="mapbtn" href=${mapsQ(a)} target="_blank" rel="noopener" aria-label=${'Open ' + a.n + ' in Google Maps'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z" /><circle cx="12" cy="10" r="2.6" /></svg>${label || 'Google Maps'}</a>`;
}
const dirs = (from, to) => `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from === 'hotel' ? (AREAS.hotel[0] + ' Tokyo') : (AREAS[from] || [''])[0] + ' Station Tokyo')}&destination=${encodeURIComponent(to)}&travelmode=transit`;
// Is a craving a proper meal (lunch/dinner) or a snack (any time)? Snack words win: "wagyu sando" is a snack.
function cravingSlot(t) {
  const x = String(t || '').toLowerCase();
  if (/matcha|coffee|caf[eé]|kissa|dessert|sweet|sando|sandwich|crepe|taiyaki|ice ?cream|soft ?serve|parfait|pancake|cake|mochi|dango|onigiri|bakery|bread|donut|doughnut|pudding|tea\b|bubble|boba|snack|melon ?pan|cheesecake|kakigori|beer|sake|cocktail|bar\b/.test(x)) return 'S';
  if (/ramen|tsukemen|udon|soba|sushi|sashimi|kaisen|katsu|tonkatsu|gyukatsu|yakiniku|wagyu|steak|tempura|unagi|eel|yakitori|curry|okonomiyaki|monja|shabu|sukiyaki|izakaya|gyoza|dumpling|donburi|\bdon\b|omakase|kaiseki|teppanyaki|hamburg|burger|pizza|pasta|bbq|hotpot|nabe|oden|teishoku|lunch|dinner|meal/.test(x)) return 'LD';
  return null;
}
function fixCraving(a) {
  if (!a || !a.fl || a.m !== 'S' || cravingSlot(a.craving || a.n) !== 'LD') return a;
  return { ...a, m: 'LD', d: Math.max(a.d || 0, 60), h: '11-22' };
}
const keyErr = e => ['no_key', 'bad_key', 'no_credit'].includes(e?.code) ? e.message : null;
const safeUrl = u => /^https:\/\//.test(u || '') ? u : null;
const pop = a => a.custom ? 101 : (POP[a.id] || 40);
// Our own places first (newest first), then most recommended online down to least.
const byBuzz = (x, y) => (y.custom ? 1 : 0) - (x.custom ? 1 : 0) || (x.custom && y.custom ? y.id.localeCompare(x.id) : pop(y) - pop(x));
function Buzz({ a }) {
  if (a.custom) return html`<div class="buzz"><span class="k">Your pick</span></div>`;
  const v = POP[a.id] || 40, ev = POPEV[a.id];
  return html`<div class="buzz" title=${ev ? 'Based on: ' + ev : 'Online consensus score'}><span class="k">Buzz</span><span class="bar"><i style=${{ width: v + '%' }}></i></span><b>${v}</b>${ev ? html`<span class="ev">${ev}</span>` : null}</div>`;
}
const avc = (trav, t) => AVC[Math.max(0, trav.indexOf(t)) % AVC.length];

// Pack the plan into a link so it opens on the GitHub Pages copy (where printing works). It travels in the #hash, so it never reaches a server.
const SITE = 'https://jimmydeen.github.io/tokyo-trip/';
const packState = S => { const j = JSON.stringify({ v: 1, picks: S.picks, custom: S.custom, starts: S.starts, trav: S.trav, hotel: S.hotel, people: S.people, plan: S.plan }); return btoa(unescape(encodeURIComponent(j))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unpackState = t => { try { return JSON.parse(decodeURIComponent(escape(atob(t.replace(/-/g, '+').replace(/_/g, '/'))))); } catch (e) { return null; } };
// claude.ai features (null on the website): resolve once, early, so a tap doesn't wait.
const capCache = {};
const useCap = name => (capCache[name] ??= (async () => { try { return (await window.claude?.use?.(name)) ?? null; } catch (e) { return null; } })());
// Save a file: claude.ai's downloads when there, a normal browser download otherwise.
async function saveFile(name, data, toast) {
  const d = await useCap('downloads');
  if (d) { try { await d.save({ filename: name, data }); toast?.(`Saved ${name}`); } catch (e) { if (e?.code !== 'declined') toast?.(`Couldn’t save ${name} here (${e?.code || 'error'})`); } return; }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.download = name; document.body.appendChild(a); a.click(); a.remove(); toast?.(`Saved ${name}`); }
  catch (e) { toast?.('Downloads are blocked here'); }
}
const loadScript = src => new Promise((ok, no) => { const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = no; document.head.appendChild(el); });
// Turn the on-screen booklet into a real PDF file (text, clickable links), no print dialog needed.
async function bookletPdf(root) {
  if (!window.jspdf) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
  const M = 40, W = 595 - 2 * M, B = 842 - M; let y = M;
  const clean = t => String(t || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[→➔]/g, '->').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...').replace(/•/g, '-').replace(/[^\x0a\x20-\x7e\xa0-\xff]/g, '').replace(/[ \t\n]+/g, ' ').trim();
  const put = (text, o = {}) => {
    const size = o.size || 9.5, x = M + (o.x || 0); text = clean(text); if (!text) return;
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...(o.color || [25, 25, 25]));
    const lh = size * 1.32;
    for (const ln of doc.splitTextToSize(text, W - (o.x || 0))) { if (y + lh > B) { doc.addPage(); y = M; } doc.text(ln, x, y + size); if (o.url) doc.link(x, y, doc.getTextWidth(ln), lh, { url: o.url }); y += lh; }
    y += o.after || 1;
  };
  const BLUE = [11, 79, 124], RED = [160, 16, 16];
  const body = (el, x) => { let buf = '';
    const flush = () => { if (buf.trim()) put(buf, { x, bold: true, size: 11.5 }); buf = ''; };
    for (const n of el.childNodes) {
      if (n.nodeType !== 1 || n.tagName !== 'DIV') { buf += (n.classList?.contains('bk-tag') ? '· ' : '') + n.textContent + ' '; continue; }
      flush();
      const go = n.classList.contains('bk-go'), warn = n.classList.contains('bk-warn');
      const own = [...n.childNodes].filter(c => c.tagName !== 'A').map(c => c.textContent).join('').replace(/\s*·\s*$/, '');
      if (own.replace(/[·\s]/g, '')) put(own, { x, bold: go || warn, color: go ? BLUE : warn ? RED : undefined });
      for (const a of n.querySelectorAll('a')) put(a.textContent + ' >', { x, url: a.href, color: BLUE, size: 9 });
    }
    flush(); };
  let firstDay = true;
  for (const n of root.children) {
    if (n.classList.contains('noprint')) continue;
    if (n.classList.contains('bk-title')) put(n.textContent, { size: 20, bold: true, after: 4 });
    else if (n.classList.contains('bk-sub') || n.classList.contains('bk-foot')) put(n.textContent, { size: 9, color: [90, 90, 90], after: 10 });
    else if (n.tagName === 'SECTION') {
      if (n.dataset.day) { if (!firstDay) { doc.addPage(); y = M; } firstDay = false; } else y += 14;
      for (const c of n.children) {
        if (c.tagName === 'H2') { put(c.textContent, { size: 15, bold: true }); doc.setDrawColor(40, 40, 40); doc.setLineWidth(1.2); doc.line(M, y + 1, M + W, y + 1); y += 8; }
        else if (c.classList.contains('bk-stop')) {
          if (y > B - 90) { doc.addPage(); y = M; }
          const t = c.querySelector('.bk-time'), y0 = y;
          put(t.firstChild?.textContent, { bold: true, size: 11 }); const sm = t.querySelector('small'); if (sm) put(sm.textContent, { size: 8, color: [90, 90, 90] });
          const yT = y, pg = doc.getNumberOfPages(); y = y0;
          body(c.children[1], 58);
          if (doc.getNumberOfPages() === pg) y = Math.max(y, yT);
          doc.setDrawColor(200, 200, 200); doc.setLineWidth(0.5); doc.line(M, y + 3, M + W, y + 3); y += 9;
        }
        else put(c.textContent, { bold: c.classList.contains('bk-fixed'), after: 4 });
      }
    }
  }
  return doc.output('blob');
}
window.__bookletPdf = bookletPdf;   // used by the export check
function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
function fresh() { return { hotel: { ...HOTEL0 }, weather: WEATHER0, people: JSON.parse(JSON.stringify(PEOPLE0)), ideas: null, picks: JSON.parse(JSON.stringify(STARTER)), custom: [], starts: { ...START0 }, trav: TRAV0, plan: null, starter: true }; }

function Icon({ c, small }) {
  const [, col] = CATS[c] || CATS.sight;
  return html`<span class=${'ico' + (small ? ' s' : '')} style=${{ background: col }} aria-hidden="true"><svg viewBox="0 0 24 24"><path d=${ICONS[c] || ICONS.sight} /></svg></span>`;
}
function YE({ a }) {
  return html`<div class="ye" aria-label="Year-end opening">${DAYS.map((d, i) => { const s = (a.y || 'uuu')[i];
    return html`<span key=${d} class=${s} title=${DN[d] + ': ' + STATUS[s]}>${d} ${s === 'o' ? 'open' : s === 'l' ? 'likely' : s === 'u' ? 'check' : 'shut'}</span>`; })}</div>`;
}
function Av({ t, trav, size }) {
  return html`<span class="av" style=${{ background: avc(trav, t), width: size, height: size }}>${t.slice(0, 2)}</span>`;
}

// Illustrated skyline: Fuji, Skytree, Tokyo Tower, a torii, sun and clouds.
function City() {
  const far = [[0, 150, 70], [60, 120, 50], [110, 160, 60], [380, 130, 70], [450, 165, 40], [960, 140, 60], [1020, 120, 70], [1090, 150, 110]];
  const near = [[0, 185, 90], [90, 200, 60], [150, 175, 70], [340, 190, 80], [420, 170, 60], [480, 195, 70], [880, 185, 70], [950, 170, 80], [1030, 195, 60], [1090, 180, 110]];
  return html`<svg class="city" viewBox="0 0 1200 240" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <circle cx="1010" cy="70" r="44" fill="var(--sunc)" stroke="#2b2140" stroke-width="3" />
    <g fill="#fff" stroke="#2b2140" stroke-width="3"><path d="M150 70a22 22 0 0 1 40-12a18 18 0 0 1 32 10a14 14 0 0 1-2 28h-66a14 14 0 0 1-4-26z" /><path d="M1080 130a16 16 0 0 1 30-8a13 13 0 0 1 24 8a10 10 0 0 1-2 20h-48a10 10 0 0 1-4-20z" /></g>
    <path d="M520 240L700 72q12-12 24 0L905 240z" fill="var(--fuji)" stroke="#2b2140" stroke-width="3" />
    <path d="M650 120L700 72q12-12 24 0L774 120q-18-10-30 2q-14-14-28 0q-14-14-28 0q-16-12-38-2z" fill="#fff" stroke="#2b2140" stroke-width="3" />
    <g fill="var(--far)" stroke="#2b2140" stroke-width="2.5">${far.map(([x, y, w], i) => html`<rect key=${i} x=${x} y=${y} width=${w} height=${240 - y} rx="6" />`)}</g>
    <g stroke="#2b2140" stroke-width="3">
      <path d="M292 240L300 50h8l8 190z" fill="#e9eefc" /><rect x="289" y="110" width="30" height="12" rx="5" fill="#e9eefc" /><rect x="292" y="80" width="24" height="9" rx="4" fill="#e9eefc" /><path d="M304 50V18" />
      <path d="M800 240L818 120L822 80h6l4 40L850 240z" fill="#ff5b4f" /><rect x="810" y="150" width="30" height="10" rx="3" fill="#fff" /><rect x="816" y="110" width="18" height="8" rx="3" fill="#fff" /><path d="M825 80V52" />
    </g>
    <g fill="var(--near)" stroke="#2b2140" stroke-width="2.5">${near.map(([x, y, w], i) => html`<rect key=${i} x=${x} y=${y} width=${w} height=${240 - y} rx="6" />`)}</g>
    <g fill="#ff5b4f" stroke="#2b2140" stroke-width="3"><path d="M556 168q60 10 120 0l-4 12q-56 8-112 0z" /><rect x="566" y="190" width="100" height="9" rx="3" /><rect x="578" y="176" width="11" height="64" /><rect x="643" y="176" width="11" height="64" /></g>
    <rect x="0" y="232" width="1200" height="8" fill="#2b2140" />
  </svg>`;
}

function App({ boot }) {
  const [S, setS] = useState(boot);
  const [tab, setTabRaw] = useState(() => ['crew', 'pick', 'plan', 'map', 'book', 'pdf'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'crew');
  const setTab = k => { setTabRaw(k); try { history.replaceState(null, '', '#' + k); } catch (e) {} };
  useEffect(() => { const f = () => { const h = location.hash.slice(1); if (['crew', 'pick', 'plan', 'map', 'book', 'pdf'].includes(h)) setTabRaw(h); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [toast, setToast] = useState(null);
  const [draft, setDraft] = useState(null);
  const [wide, setWide] = useState(() => matchMedia('(min-width:1080px)').matches);
  useEffect(() => { const m = matchMedia('(min-width:1080px)'); const f = () => setWide(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  // Saving: this browser always; plus the claude.ai account when inside claude.ai (its own storage isn't kept reliably there).
  const [cloud, setCloud] = useState(window.__standalone ? null : 'loading');
  const dbRef = useRef(null), first = useRef(true);
  useEffect(() => { useCap('downloads'); let off = false; const t = setTimeout(() => { if (!dbRef.current && !off) setCloud(c => c === 'loading' ? 'off' : c); }, 12000);
    (async () => { const db = await useCap('db'); if (off) return; if (!db) { setCloud(window.__standalone ? null : 'off'); return; }
      try { const snap = await db.doc('trip/state').get(); if (off) return;
        if (!snap.exists && snap.metadata?.fromCache) { setCloud('off'); return; }   // couldn't reach the saved copy: don't overwrite it
        const localAt = +(localStorage.getItem(KEY + '.at') || 0);
        if (snap.exists) { const d = snap.data(); if (d.at > localAt && d.json) { const got = JSON.parse(d.json); setS(s => ({ ...s, ...got })); } }
        dbRef.current = db; setCloud('saved');
      } catch (e) { setCloud('off'); } })();
    return () => { off = true; clearTimeout(t); }; }, []);
  useEffect(() => {
    const now = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(S)); if (!first.current) localStorage.setItem(KEY + '.at', String(now)); } catch (e) {}
    first.current = false; window.claude?.hot?.snapshot?.(() => S);
    const db = dbRef.current; if (!db) return;
    const t = setTimeout(() => { setCloud('saving'); db.doc('trip/state').set({ json: JSON.stringify(S), at: now }).then(() => setCloud('saved'), () => setCloud('off')); }, 1200);
    return () => clearTimeout(t); }, [S]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t); }, [toast]);

  const acts = useMemo(() => [...CATALOG, ...S.custom], [S.custom]);
  const hotel = S.hotel || HOTEL0;
  AREAS.hotel = [hotel.name || 'Our hotel', hotel.lat, hotel.lng];
  const C = useMemo(() => P.ctx(AREAS, acts, S.weather, hotel), [acts, S.weather, hotel.name, hotel.lat, hotel.lng]);
  const ACT = C.ACT;
  const sig = useMemo(() => JSON.stringify(['v8', S.picks, S.custom.map(c => c.id + c.a + c.h + c.d + c.y), S.starts, S.trav, S.weather, S.hotel]), [S.picks, S.custom, S.starts, S.trav, S.weather, S.hotel]);

  // Re-plan whenever picks change; day moves and pins stay as constraints.
  useEffect(() => {
    if (S.plan && S.plan.sig === sig) return;
    const r = P.autoPlan(C, S.picks, S.trav, S.starts);
    setS(s => ({ ...s, plan: { ...r, sig, manual: false } }));
  }, [sig]);

  const units = useMemo(() => P.buildUnits(C, S.picks, S.trav), [C, S.picks, S.trav]);
  const byKey = useMemo(() => Object.fromEntries(units.map(u => [u.key, u])), [units]);
  const sims = useMemo(() => {
    if (!S.plan) return null; const o = {};
    for (const d of DAYS) o[d] = P.simulate(C, d, P.resolve(C, S.plan.days[d] || [], byKey), (S.plan.starts && S.plan.starts[d]) ?? S.starts[d]);
    return o;
  }, [S.plan, byKey, C, S.starts]);
  const dayOf = id => { if (!S.plan) return null; for (const d of DAYS) if ((S.plan.days[d] || []).some(k => k.split('+').includes(id))) return d; return null; };

  const upd = f => setS(s => { const n = { ...s, picks: { ...s.picks } }; f(n); return n; });
  const setPick = (id, patch) => upd(n => { const cur = n.picks[id] || {}; const nx = { ...cur, ...patch }; for (const k in nx) if (nx[k] === undefined) delete nx[k]; if (!nx.p) delete n.picks[id]; else n.picks[id] = nx; });
  const lockAll = (keys, d) => upd(n => { for (const k of keys) if (n.picks[k]) n.picks[k] = { ...n.picks[k], lock: d }; });
  const swap = (oldId, newId) => { const d = dayOf(oldId); upd(n => { const o = n.picks[oldId]; delete n.picks[oldId]; n.picks[newId] = { p: o?.p || 'keen', ...(o?.who ? { who: o.who } : {}), ...(d ? { lock: d } : {}) }; }); setToast(`Swapped in ${ACT[newId].n}`); };
  const settle = (oldId, place, d, start) => {
    const isNew = typeof place === 'object'; const id = isNew ? place.id : place;
    setS(s => { const o = s.picks[oldId] || {}; const picks = { ...s.picks }; delete picks[oldId];
      picks[id] = { p: o.p || 'keen', ...(o.who ? { who: o.who } : {}), pin: { d, t: m2t(start).padStart(5, '0') } };
      return { ...s, custom: isNew ? [...s.custom, place] : s.custom, picks }; });
    setToast(`${isNew ? place.n : ACT[id].n} it is, ${DN[d]} ${m2t(start)}`);
  };
  const addFor = (id, d, who, p = 'keen') => { upd(n => { n.picks[id] = { p, ...(who ? { who } : {}), lock: d }; }); setToast(`Added ${ACT[id].n} on ${DN[d]}`); };
  const reorder = (d, i, dir) => setS(s => { const arr = [...s.plan.days[d]]; const j = i + dir; if (j < 0 || j >= arr.length) return s; [arr[i], arr[j]] = [arr[j], arr[i]]; return { ...s, plan: { ...s.plan, days: { ...s.plan.days, [d]: arr }, manual: true } }; });
  const replan = () => { setS(s => ({ ...s, plan: { ...P.autoPlan(C, s.picks, s.trav, s.starts, 700), sig, manual: false } })); setToast('Re-planned around your pins and day moves'); };
  const clearLocks = () => upd(n => { for (const k in n.picks) { const { lock, ...rest } = n.picks[k]; n.picks[k] = rest; } });

  const nPicked = Object.keys(S.picks).filter(k => ACT[k]).length;
  const planned = S.plan ? DAYS.reduce((a, d) => a + (S.plan.days[d] || []).filter(k => !k.startsWith('meal:')).reduce((b, k) => b + k.split('+').length, 0), 0) : 0;

  const pickPane = html`<${PickView} ...${{ S, ACT, cat, setCat, q, setQ, setPick, setS, setDraft }} />`;
  const planPane = html`<${PlanView} ...${{ S, setS, ACT, C, sims, byKey, dayOf, reorder, replan, lockAll, setPick, swap, addFor, settle, clearLocks, setToast, nPicked }} />`;
  const tabs = [['crew', 'Our crew'], ['pick', wide ? 'Pick & plan' : 'Pick', nPicked], ...(wide ? [] : [['plan', 'Plan', planned]]), ['map', 'Map'], ['book', 'Book now'], ['pdf', 'PDF']];
  const cur = wide && tab === 'plan' ? 'pick' : tab;

  return html`
  <header class="top"><${City} />
    <div class="wrap">
      <div><h1>Tokyo, 28–30 Dec</h1><p>Six cousins, three days, one big plan. Tell it what you love and it maps the fun out for you.</p></div>
      <div class="crew">${S.trav.map(t => html`<${Av} key=${t} t=${t} trav=${S.trav} />`)}</div>
    </div>
  </header>
  <nav class="tabs" aria-label="Views"><div class="wrap" role="tablist">
    ${tabs.map(([k, l, n]) => html`<button key=${k} role="tab" aria-selected=${cur === k} onClick=${() => { setTab(k); scrollTo({ top: 0 }); }}>${l}${n != null ? html`<span class="count">${n}</span>` : ''}</button>`)}
  </div></nav>
  <main><div class="wrap">
    ${cur === 'crew' ? html`<${CrewView} ...${{ S, setS, ACT, setPick, setToast, goPlan: () => setTab(wide ? 'pick' : 'plan') }} />`
      : cur === 'book' ? html`<${BookView} ...${{ S, ACT }} />`
      : cur === 'map' ? html`<${MapView} ...${{ S, C, sims, setToast }} />`
      : cur === 'pdf' ? html`<${Booklet} ...${{ S, ACT, C, sims, setToast }} />`
      : wide ? html`<div class="split both"><div>${pickPane}</div><div class="planpane">${planPane}</div></div>`
      : cur === 'plan' ? planPane : pickPane}
  </div></main>
  <footer class="wrap" style=${{ padding: '10px 16px 40px' }}><span class="hint" style=${{ margin: 0 }}>${window.__standalone ? 'Picks are saved in this browser on this device.'
    : cloud === 'saved' ? '✓ Everything (picks, pins, own places, plan) is saved to your claude.ai account.' : cloud === 'saving' ? 'Saving…' : cloud === 'loading' ? 'Loading your saved trip…' : 'Couldn’t reach your saved trip just now: changes are kept in this browser only.'}</span></footer>
  ${draft && html`<${Draft} ...${{ draft, setDraft, setS, setToast }} />`}
  ${toast && html`<div class="toast" role="status">${toast}</div>`}`;
}

/* ---------------- CREW: interests → top ideas ---------------- */
function scoreFor(person, a) {
  if ((a.y || '') === 'ccc') return [0, []];
  const tags = tagsOf(a); const hit = tags.filter(t => person.tags.includes(t));
  let s = hit.length * 10;
  const words = (person.note || '').toLowerCase().match(/[a-z]{4,}/g) || [];
  const hay = [a.n, a.s, a.w].join(' ').toLowerCase();
  const wordHits = words.filter(w => hay.includes(w));
  s += wordHits.length * 7;
  if (!s) return [0, []];
  if (person.first && a.ft) s += 4;
  s += (POP[a.id] || 40) / 25;
  if (a.ls) s -= 3;
  s -= ((a.y || '').match(/u/g) || []).length * 1.5;
  return [s, [...hit.map(t => INAME[t]), ...wordHits.map(w => `“${w}”`)]];
}
function localIdeas(people, trav, ACT) {
  const by = {};
  const all = Object.values(ACT);
  for (const t of trav) {
    const p = people[t] || { tags: [] };
    const ranked = all.map(a => { const [s, why] = scoreFor(p, a); return { id: a.id, c: a.c, s, why: why.length ? 'Because: ' + why.join(', ') : '' }; })
      .filter(x => x.s > 0).sort((x, y) => y.s - x.s);
    // keep it varied: at most 2 per category until the list is full
    const out = [], per = {};
    for (const x of ranked) { if ((per[x.c] || 0) >= 2) continue; per[x.c] = (per[x.c] || 0) + 1; out.push(x); if (out.length === 6) break; }
    for (const x of ranked) { if (out.length >= 6) break; if (!out.includes(x)) out.push(x); }
    by[t] = out;
  }
  const group = all.map(a => { const fans = trav.filter(t => scoreFor(people[t] || { tags: [] }, a)[0] >= 10);
    return { id: a.id, fans, s: fans.length * 10 + (a.ft ? 3 : 0) }; })
    .filter(x => x.fans.length >= 2).sort((x, y) => y.s - x.s).slice(0, 8)
    .map(x => ({ id: x.id, why: `${x.fans.join(', ')} would all enjoy this`, fans: x.fans }));
  return { by, group, src: 'local' };
}

function CrewView({ S, setS, ACT, setPick, setToast, goPlan }) {
  const [who, setWho] = useState(S.trav[0]);
  const [sample, setSample] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { let on = true; (async () => { try { const s = await window.claude?.use?.('sample'); if (on && s) setSample(() => s); } catch (e) {} })(); return () => { on = false; }; }, []);
  const person = S.people[who] || { tags: [], note: '', first: true };
  const setPerson = patch => setS(s => ({ ...s, people: { ...s.people, [who]: { ...(s.people[who] || { tags: [], note: '', first: true }), ...patch } } }));
  const toggleTag = t => setPerson({ tags: person.tags.includes(t) ? person.tags.filter(x => x !== t) : [...person.tags, t] });
  const local = useMemo(() => localIdeas(S.people, S.trav, ACT), [S.people, S.trav, ACT]);
  const peopleSig = JSON.stringify(S.people);
  const claudeFresh = S.ideas && S.ideas.sig === peopleSig;
  const ideas = claudeFresh ? S.ideas : local;
  const filled = S.trav.filter(t => (S.people[t]?.tags.length || S.people[t]?.note));

  const askClaude = async () => {
    setBusy(true);
    try {
      const cat = Object.values(ACT).filter(a => a.y !== 'ccc').map(a => `${a.id} | ${a.n} | ${a.s} | ${(AREAS[a.a] || [''])[0]} | ${tagsOf(a).join(',')}${a.ft ? ' | first-timer fave' : ''}`).join('\n');
      const ppl = S.trav.map(t => { const p = S.people[t] || { tags: [] }; return `${t}: ${p.first ? 'first time in Tokyo' : 'been before'}; likes ${p.tags.map(x => INAME[x]).join(', ') || 'not said'}${p.note ? '; notes: ' + p.note : ''}`; }).join('\n');
      const r = await sample.json(`Six cousins are spending 28–30 Dec 2026 in Tokyo, staying in Shibuya. Using ONLY the catalogue ids below, suggest the best ideas for each person and a short list everyone would enjoy together. Favour variety, things open over year-end, and first-timer classics for those visiting for the first time. Keep each "why" to one warm, specific sentence that mentions what that person said they like.
Return ONLY JSON: {"by": {"<name>": [{"id": "...", "why": "..."}]  (5 to 6 each)}, "group": [{"id": "...", "why": "..."}] (6 to 8)}
People:
${ppl}
Catalogue (id | name | type | area | tags):
${cat}`, { modelTier: 'default' });
      const ok = x => x && ACT[x.id] && typeof x.why === 'string';
      const by = {}; for (const t of S.trav) by[t] = (r?.by?.[t] || []).filter(ok).slice(0, 6).map(x => ({ id: x.id, why: x.why.slice(0, 220) }));
      const group = (r?.group || []).filter(ok).slice(0, 8).map(x => ({ id: x.id, why: x.why.slice(0, 220) }));
      if (!group.length && !Object.values(by).some(v => v.length)) throw new Error('empty');
      setS(s => ({ ...s, ideas: { by, group, src: 'claude', sig: peopleSig } }));
      setToast('Fresh ideas from Claude for everyone');
    } catch (e) {
      if (e?.code === 'not_granted') setSample(null);
      if (keyErr(e)) return setToast(keyErr(e));
      setToast(e?.code === 'rate_limited' ? 'Claude is busy — try again in a minute' : 'Couldn’t get ideas from Claude — showing our own matches');
    } finally { setBusy(false); }
  };

  const IdeaRow = ({ x, i, forWho }) => { const a = ACT[x.id]; if (!a) return null; const pk = S.picks[a.id];
    return html`<div class="idea"><${Icon} c=${a.c} />
      <div style=${{ display: 'grid', gap: '6px' }}>
        <h4>${i + 1}. ${a.n}</h4>
        <div class="because">${(AREAS[a.a] || [''])[0]} · ${a.s}</div>
        ${x.why && html`<div style=${{ fontSize: '15px' }}>${x.why}</div>`}
        <div class="mini">
          <button class="btn sm" aria-pressed=${pk?.p === 'keen'} style=${pk?.p === 'keen' ? { background: 'var(--sky)', color: '#10243a' } : null} onClick=${() => setPick(a.id, { p: pk?.p === 'keen' ? undefined : 'keen' })}>${pk?.p === 'keen' ? 'Keen ✓' : 'Keen'}</button>
          <button class="btn sm" aria-pressed=${pk?.p === 'must'} style=${pk?.p === 'must' ? { background: 'var(--tomato)', color: '#fff' } : null} onClick=${() => setPick(a.id, { p: pk?.p === 'must' ? undefined : 'must' })}>${pk?.p === 'must' ? 'Must ✓' : 'Must'}</button>
          <${MapBtn} a=${a} />
          ${forWho && html`<button class="btn sm" onClick=${() => setPick(a.id, { p: pk?.p || 'keen', who: pk?.who?.length === 1 && pk.who[0] === forWho ? undefined : [forWho] })}>${pk?.who?.length === 1 && pk.who[0] === forWho ? `Just ${forWho} ✓` : `Just ${forWho}`}</button>`}
        </div>
      </div></div>`; };

  return html`
  <div class="sectionhead"><h2>Who’s into what?</h2>
    <div class="planbar">${sample && html`<button class="btn sun" disabled=${busy || !filled.length} onClick=${askClaude}>${busy ? html`<span class="spin"></span> Thinking up ideas` : 'Ask Claude for top ideas'}</button>`}
    <button class="btn pri" onClick=${goPlan}>See the plan</button></div></div>
  <p class="hint" style=${{ marginTop: '-6px', marginBottom: '14px' }}>Pass the phone around. Each person taps their face, picks what they love, and gets their own top ideas. Anything you tick goes straight into the plan.</p>
  <div class="who-row" role="group" aria-label="Choose a person">
    ${S.trav.map(t => html`<button key=${t} class="pp" aria-pressed=${who === t} onClick=${() => setWho(t)}><${Av} t=${t} trav=${S.trav} size="56px" />${t}${(S.people[t]?.tags.length || 0) ? ` · ${S.people[t].tags.length}` : ''}</button>`)}
  </div>
  <section class="person" aria-label=${who + "'s interests"}>
    <div style=${{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
      <h3>${who} loves…</h3>
      <label class="toggle"><input type="checkbox" id=${'first-' + who} checked=${!!person.first} onChange=${e => setPerson({ first: e.target.checked })} /> First time in Tokyo</label>
    </div>
    <div class="tagcloud">${INTERESTS.map(([k, l]) => html`<button key=${k} class="tag" aria-pressed=${person.tags.includes(k)} onClick=${() => toggleTag(k)}>${l}</button>`)}</div>
    <${FindBox} ...${{ who, person, S, setS, ACT, setPick, setToast }} />
    <div>
      <h3 style=${{ fontSize: '22px', marginBottom: '10px' }}>Top ideas for ${who}${claudeFresh ? ' (from Claude)' : ''}</h3>
      ${(ideas.by[who] || []).length ? html`<div class="ideas">${ideas.by[who].map((x, i) => html`<${IdeaRow} key=${x.id} x=${x} i=${i} forWho=${who} />`)}</div>`
        : html`<div class="empty">Tap a few interests above and ideas pop up here.</div>`}
    </div>
  </section>
  <section class="crowd">
    <h3>Crowd-pleasers</h3>
    <p class="hint" style=${{ marginBottom: '12px' }}>${ideas.group.length ? 'Ideas that suit more than one of you. Great for doing together.' : 'Once two or more people pick interests, shared ideas show up here.'}</p>
    ${ideas.group.length ? html`<div class="ideas">${ideas.group.map((x, i) => html`<${IdeaRow} key=${x.id} x=${x} i=${i} />`)}</div>` : null}
  </section>`;
}

/* ---------------- PICK ---------------- */
function PickView({ S, ACT, cat, setCat, q, setQ, setPick, setS, setDraft }) {
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return Object.values(ACT).sort(byBuzz).filter(a =>
      (cat === 'all' || (cat === 'picked' ? S.picks[a.id] : cat === 'ft' ? a.ft : a.c === cat)) &&
      (!ql || [a.n, a.s, a.w, (AREAS[a.a] || [''])[0]].join(' ').toLowerCase().includes(ql)));
  }, [ACT, cat, q, S.picks]);
  return html`
  <div class="sectionhead"><h2>What shall we do?</h2>
    ${S.starter && html`<button class="btn sm" onClick=${() => setS(s => ({ ...s, picks: {}, starter: false }))}>Clear starter picks</button>`}</div>
  ${S.starter && html`<p class="hint" style=${{ marginTop: '-6px', marginBottom: '12px' }}>A few suggested picks are already in so you can see how it works. Change anything, or clear them and start fresh.</p>`}
  <${AddBox} setDraft=${setDraft} />
  <${CravingBox} setS=${setS} />
  <div class="chips" role="group" aria-label="Filter">
    ${[['all', 'Everything'], ['picked', 'Our picks'], ['ft', 'First-timer faves'], ...Object.entries(CATS).map(([k, v]) => [k, v[0], v[1]])].map(([k, l, col]) =>
      html`<button key=${k} class="chip" aria-pressed=${cat === k} onClick=${() => setCat(k)}>${col && html`<span class="dot" style=${{ background: col }}></span>`}${l}</button>`)}
  </div>
  <p class="hint" style=${{ margin: '0 0 8px' }}>Your own places first, then the most recommended and talked-about online, down to the niche finds.</p>
  <input class="txt search" id="search" type="search" placeholder="Search ramen, denim, Rolex, Ginza…" value=${q} onInput=${e => setQ(e.target.value)} />
  <div class="grid">${list.map(a => html`<${Card} key=${a.id} a=${a} pick=${S.picks[a.id]} trav=${S.trav} setPick=${setPick} ACT=${ACT} />`)}</div>
  ${!list.length && html`<div class="empty">Nothing matches. Try another filter, or add it as your own place above.</div>`}`;
}

function Card({ a, pick, trav, setPick, ACT }) {
  const p = pick?.p; const who = pick?.who;
  const allIn = !who || who.length === trav.length;
  const toggleWho = t => { const cur = who && who.length ? who : trav; const nx = cur.includes(t) ? cur.filter(x => x !== t) : [...cur, t]; setPick(a.id, { who: nx.length === trav.length || !nx.length ? undefined : nx }); };
  return html`<article class=${'card' + (p === 'must' ? ' must' : p ? ' on' : '')}>
    <div class="chead"><${Icon} c=${a.c} /><div style=${{ flex: 1 }}><h3>${a.n}</h3><div class="sub">${a.s}</div></div><${MapBtn} a=${a} label="Map" /></div>
    <div class="meta">
      <span class="pill">${a.fl ? 'Near wherever we are' : (AREAS[a.a] || ['?'])[0]}</span><span class="pill">${a.d >= 60 ? (a.d / 60).toFixed(a.d % 60 ? 1 : 0) + ' h' : a.d + ' min'}</span>
      ${a.p && html`<span class="pill">${a.p}</span>`}
      ${a.tag && html`<span class="pill gr">${a.tag}</span>`}
      ${a.ls && html`<span class="pill red">Long shot</span>`}
      ${a.g6 && html`<span class="pill warn">Hard for 6</span>`}
      ${a.ft && html`<span class="pill">First-timer fave</span>`}
      ${a.custom && html`<span class="pill ink">Ours</span>`}
    </div>
    <p class="why">${a.w}</p>
    <${Buzz} a=${a} />
    <${YE} a=${a} />
    <div class="seg" role="group" aria-label=${'Pick ' + a.n}>
      <button class="x" aria-pressed=${!p} onClick=${() => setPick(a.id, { p: undefined })}>Skip</button>
      <button class="k" aria-pressed=${p === 'keen'} onClick=${() => setPick(a.id, { p: 'keen' })}>Keen</button>
      <button class="m" aria-pressed=${p === 'must'} onClick=${() => setPick(a.id, { p: 'must' })}>Must</button>
    </div>
    ${p && html`<div class="whobtns"><span class="k">Who’s going:</span>
      ${trav.map(t => html`<button key=${t} aria-pressed=${allIn || who.includes(t)} onClick=${() => toggleWho(t)}>${t}</button>`)}
      ${!allIn && html`<span class="pill warn">Solo block</span>`}</div>
      <div class="pinrow"><span class="k">Pin a time:</span>
        <select id=${'pd-' + a.id} value=${pick.pin?.d || ''} onChange=${e => setPick(a.id, { pin: e.target.value ? { d: +e.target.value, t: pick.pin?.t || '12:00' } : undefined })}>
          <option value="">Any time</option>${DAYS.map(d => html`<option key=${d} value=${d}>${DN[d]}</option>`)}</select>
        ${pick.pin && html`<input id=${'pt-' + a.id} type="time" value=${pick.pin.t} onChange=${e => setPick(a.id, { pin: { ...pick.pin, t: e.target.value || '12:00' } })} />`}
        ${pick.lock && !pick.pin && html`<span class="pill">Kept on ${DN[pick.lock]}</span><button class="btn sm" onClick=${() => setPick(a.id, { lock: undefined })}>Any day</button>`}
      </div>`}
    <details class="more"><summary>Booking, swaps and plan B</summary><div>
      ${a.b && html`<span><span class="k">How: </span>${a.b}</span>`}
      ${a.best && html`<span><span class="k">Best time: </span>${a.best}</span>`}
      ${a.note && html`<span><span class="k">Heads up: </span>${a.note}</span>`}
      ${a.sw?.length ? html`<span><span class="k">Swaps: </span>${a.sw.filter(x => ACT[x]).map(x => ACT[x].n).join(' · ')}</span>` : null}
      ${a.fb && html`<span><span class="k">Plan B: </span>${a.fb}</span>`}
      <span>${(a.src || []).map((u, i) => safeUrl(u) && html` · <a key=${i} href=${u} target="_blank" rel="noopener">source ${i + 1}</a>`)}</span>
    </div></details>
  </article>`;
}

/* --------- add your own place (Claude interprets free text) --------- */
function AddBox({ setDraft }) {
  const [txt, setTxt] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [sample, setSample] = useState(undefined);
  useEffect(() => { let on = true; (async () => { try { const s = await window.claude?.use?.('sample'); if (on) setSample(() => s || null); } catch (e) { if (on) setSample(null); } })(); return () => { on = false; }; }, []);
  const go = async e => {
    e.preventDefault(); const t = txt.trim(); if (!t) return;
    if (!sample) { setDraft({ n: t, c: 'sight', s: '', a: 'shibuya', d: 60, h: '10-20', y: 'lll', m: '', w: '', manual: true }); setTxt(''); return; }
    setBusy(true); setErr('');
    try {
      let web = false; try { web = !!(await sample.limits())?.webSearch; } catch (e2) {}
      const areaList = Object.entries(AREAS).filter(([k]) => k !== 'hotel').map(([k, v]) => `${k} = ${v[0]}`).join('; ');
      const prompt = `You are helping six adults plan a Tokyo trip on Mon 28 – Wed 30 December 2026, staying in Shibuya. Identify the real place or activity described below${web ? ', checking current facts on the web' : ''}, and return ONLY a JSON object with these keys:
{"found": true or false, "n": "official name in English", "c": one of "food","fashion","watch","golf","sight","season","night","trip", "s": "short type label", "a": one area id from the list, "d": typical visit length in minutes, "h": "usual weekday opening hours, 24h clock, like '11-20' or '11:30-14|17-22'; past midnight write 25, 26", "y": "three letters for 28, 29, 30 Dec: o open, l likely open, u unknown, c closed (Japanese year-end closures often start 29–31 Dec)", "m": "food only: meal slots from B L D X S, e.g. 'LD'; otherwise ''", "p": "price per person in yen", "b": "how to book or queue, honestly", "w": "one line on why go", "note": "what is uncertain, especially year-end hours", "q": "a Google Maps search query that finds it", "src": ["https URLs you relied on"]}
Area ids: ${areaList}. Pick the closest area. If ambiguous, choose the most likely place and say so in "note". If you cannot identify it, set "found": false and explain in "note".
Description: """${t.replace(/"""/g, '')}"""`;
      const r = await sample.json(prompt, { webSearch: web || undefined, modelTier: 'default' });
      if (!r || typeof r !== 'object') throw new Error('No answer');
      setDraft({ ...r, a: AREAS[r.a] ? r.a : 'shibuya', c: CATS[r.c] ? r.c : 'sight', d: Math.max(15, Math.min(600, +r.d || 60)), y: /^[oluc]{3}$/.test(r.y || '') ? r.y : 'uuu', src: Array.isArray(r.src) ? r.src : [] });
      setTxt('');
    } catch (e2) {
      if (keyErr(e2)) return setErr(keyErr(e2));
      setErr(e2?.code === 'not_granted' ? 'Claude isn’t available here — fill the details in yourself.' : e2?.code === 'rate_limited' ? 'Claude is busy — try again in a minute.' : 'Couldn’t work that one out — try adding the area, or fill it in yourself.');
      if (e2?.code === 'not_granted') setSample(null);
    } finally { setBusy(false); }
  };
  return html`<form class="addbox" onSubmit=${go}>
    <label for="addtxt">Got a place in mind?</label>
    <div class="addrow"><input class="txt" id="addtxt" value=${txt} onInput=${e => setTxt(e.target.value)} placeholder="e.g. that hand-roll sushi bar in Ebisu" />
      <button class="btn sun" disabled=${busy || !txt.trim()}>${busy ? html`<span class="spin"></span> Looking it up` : sample ? 'Ask Claude to add it' : 'Add it'}</button></div>
    <p class="hint">${sample ? 'Claude works out where it is, how long it takes and whether it’s open over New Year, then shows you to check.' : sample === null ? 'Type the name, then fill in the details.' : 'Checking whether Claude can help on this page…'}</p>
    ${err && html`<p class="cf">${err}</p>`}
  </form>`;
}

const AREA_IDS = () => Object.entries(AREAS).filter(([k]) => k !== 'hotel').map(([k, v]) => `${k} = ${v[0]}`).join('; ');
function mkCustom(f) {
  const c = CATS[f.c] ? f.c : 'sight';
  return { id: 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), n: String(f.n || 'Our place').slice(0, 80), c, s: String(f.s || 'Our pick').slice(0, 60),
    a: AREAS[f.a] ? f.a : 'shibuya', d: Math.max(15, Math.min(600, +f.d || 60)), h: /^[\d:|\-]+$/.test(f.h || '') ? f.h : '10-20', y: /^[oluc]{3}$/.test(f.y || '') ? f.y : 'uuu',
    m: c === 'food' ? (String(f.m || 'LD').toUpperCase().replace(/[^BLDXS]/g, '') || 'LD') : '', p: String(f.p || '').slice(0, 40), b: String(f.b || '').slice(0, 200),
    w: String(f.w || 'Our own find.').slice(0, 200), note: String(f.note || '').slice(0, 200), q: String(f.q || '').slice(0, 120),
    src: (Array.isArray(f.src) ? f.src : []).filter(safeUrl).slice(0, 4), sw: [], fb: '', custom: 1,
    ...(+f.lat > 34.5 && +f.lat < 36.6 && +f.lng > 138.4 && +f.lng < 140.6 ? { lat: +f.lat, lng: +f.lng } : {}) };
}

// "Anything else?" box: Claude finds places for what someone typed, from the list or brand new.
function FindBox({ who, person, S, setS, ACT, setPick, setToast }) {
  const [sample, setSample] = useState(undefined); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { let on = true; (async () => { try { const s = await window.claude?.use?.('sample'); if (on) setSample(() => s || null); } catch (e) { if (on) setSample(null); } })(); return () => { on = false; }; }, []);
  const res = S.finds?.[who];
  const text = (person.note || '').trim();
  const setNote = v => setS(st => ({ ...st, people: { ...st.people, [who]: { ...(st.people[who] || { tags: [], first: true }), note: v } } }));
  const go = async () => {
    if (!text || !sample) return;
    setBusy(true); setErr('');
    try {
      let web = false; try { web = !!(await sample.limits())?.webSearch; } catch (e) {}
      const cat = Object.values(ACT).filter(a => a.y !== 'ccc').map(a => `${a.id} | ${a.n} | ${a.s} | ${(AREAS[a.a] || [''])[0]}`).join('\n');
      const ask = text.replace(/[<>]/g, '');
      const prompt = w => `${who} is in Tokyo 28–30 Dec 2026 with five cousins, staying in Shibuya. They said they would love: <request>${ask}</request>. Suggest the best real places in Tokyo for exactly that${w ? ', checking current facts on the web' : ''}. First pick any matching ids from the catalogue below (it may have none), then add 3 to 5 well-loved real places that are NOT in the catalogue. Prefer places near Shibuya or central Tokyo that are likely open over year-end (many small places close 29–31 Dec).
Reply with ONLY a JSON object, no prose, in this shape: {"catalog": [{"id": "...", "why": "one sentence"}], "new": [{"n": "name", "c": "food", "s": "short type", "a": "shibuya", "d": 60, "h": "11-20", "y": "llu", "m": "LD", "p": "¥1–2k", "b": "booking or queue tip", "w": "why it fits what they asked for", "note": "uncertainties, especially year-end hours", "q": "Google Maps search query", "lat": 35.66, "lng": 139.70, "src": ["https://..."]}]}
Field rules: c is one of food, fashion, watch, golf, sight, season, night, trip. a is one area id from the list. d is minutes. h is weekday hours on a 24h clock. y is three letters for 28/29/30 Dec: o open, l likely, u unknown, c closed. m is meal slots from B L D X S for food, otherwise "".
Area ids: ${AREA_IDS()}
Catalogue (id | name | type | area):
${cat}`;
      const parse = v => { if (typeof v === 'string') { const m = v.match(/\{[\s\S]*\}/); try { v = m ? JSON.parse(m[0]) : null; } catch (e) { v = null; } } return v && typeof v === 'object' ? v : null; };
      const shape = r => {
        if (Array.isArray(r)) r = { new: r };
        const c = r?.catalog || r?.catalogue || r?.matches || r?.existing || [];
        const n = r?.new || r?.new_places || r?.places || r?.suggestions || [];
        return { catOut: (Array.isArray(c) ? c : []).map(x => typeof x === 'string' ? { id: x } : x).filter(x => x && ACT[x.id]).slice(0, 5).map(x => ({ id: x.id, why: String(x.why || '').slice(0, 200) })),
          fresh: (Array.isArray(n) ? n : []).filter(x => x && (x.n || x.name)).map(x => ({ ...x, n: x.n || x.name })).slice(0, 5) };
      };
      const tries = [
        () => sample.json(prompt(web), { webSearch: web || undefined, modelTier: 'default' }),
        () => sample.json(prompt(false), { modelTier: 'default' }),
        async () => (await sample(prompt(false), { modelTier: 'default' })).text,
      ];
      let out = null, lastErr = null;
      for (const t of web ? tries : tries.slice(1)) {
        try { const r = parse(await t()); if (r) { const s2 = shape(r); if (s2.catOut.length || s2.fresh.length) { out = s2; break; } } }
        catch (e) { lastErr = e; if (e?.code === 'not_granted' || e?.code === 'rate_limited' || keyErr(e)) break; }
      }
      if (!out) throw lastErr || new Error('empty');
      setS(s => ({ ...s, finds: { ...(s.finds || {}), [who]: { q: text, catalog: out.catOut, fresh: out.fresh } } }));
    } catch (e) {
      if (keyErr(e)) setErr(keyErr(e));
      else if (e?.code === 'not_granted') { setSample(null); setErr('Claude needs permission on this page. Reload and allow it when asked.'); }
      else if (e?.code === 'rate_limited') setErr('Claude is busy, try again in a minute.');
      else setErr(`Couldn’t get places back from Claude${e?.message && e.message !== 'empty' ? ` (${String(e.code || e.message).slice(0, 80)})` : ''}. Try again, or add a place from the Pick tab.`);
    } finally { setBusy(false); }
  };
  const addNew = (f, p) => { const a = mkCustom(f); setS(s => ({ ...s, custom: [...s.custom, a], picks: { ...s.picks, [a.id]: { p } }, finds: { ...s.finds, [who]: { ...s.finds[who], fresh: s.finds[who].fresh.filter(x => x !== f) } } })); setToast(`Added ${a.n} as a ${p === 'must' ? 'Must' : 'Keen'}`); };
  return html`<div style=${{ display: 'grid', gap: '10px' }}>
    <label for=${'note-' + who} style=${{ fontWeight: 800 }}>Anything else? Places, foods, must-dos</label>
    <textarea class="txt" id=${'note-' + who} value=${person.note} onInput=${e => setNote(e.target.value)} placeholder="e.g. matcha everything, a photo with the Gundam, cheap sneakers"></textarea>
    <div class="mini" style=${{ alignItems: 'center' }}>
      ${sample ? html`<button class="btn sun" disabled=${busy || !text} onClick=${go}>${busy ? html`<span class="spin"></span> Finding places` : 'Find places for this'}</button>` : null}
      <span class="hint" style=${{ margin: 0 }}>${sample ? 'Type anything, then tap the button. Claude finds places for it, even ones that aren’t in our list yet.' : sample === null ? 'Type anything and matching places from our list show below, plus a Google Maps search.' : ''}</span>
    </div>
    ${err && html`<div class="cf">${err}</div>`}
    ${sample === null && text && (() => {
      const words = cravingWords(text);
      const hits = words.length ? Object.values(ACT).filter(a => !a.fl && words.some(w => [a.n, a.s, a.w, (typeof ITAGS !== 'undefined' && ITAGS[a.id]) || ''].join(' ').toLowerCase().includes(w))).sort(byBuzz).slice(0, 5) : [];
      return html`<div style=${{ display: 'grid', gap: '10px' }}>
        ${hits.map(a => { const pk = S.picks[a.id]; return html`<div key=${a.id} class="idea"><${Icon} c=${a.c} />
          <div style=${{ display: 'grid', gap: '6px' }}><h4>${a.n}</h4><div class="because">${(AREAS[a.a] || [''])[0]} · ${a.s}</div>
            <div class="mini"><${MapBtn} a=${a} /><button class="btn sm" onClick=${() => setPick(a.id, { p: pk?.p === 'keen' ? undefined : 'keen' })}>${pk?.p === 'keen' ? 'Keen ✓' : 'Keen'}</button><button class="btn sm" onClick=${() => setPick(a.id, { p: pk?.p === 'must' ? undefined : 'must' })}>${pk?.p === 'must' ? 'Must ✓' : 'Must'}</button></div></div></div>`; })}
        <div class="mini"><${MapBtn} a=${{ n: text, q: text.slice(0, 80) + ' near Shibuya Station Tokyo' }} label=${`Search “${text.length > 24 ? text.slice(0, 24) + '…' : text}” on Google Maps`} /></div>
        <p class="hint" style=${{ margin: 0 }}>${hits.length ? 'From our list. ' : 'Nothing in our list matches yet. '}Found somewhere on Google Maps? Add it under “Got a place in mind?” on the Pick tab. For a food, add it under “Hungry for something?” and the plan finds it near wherever you are.</p>
      </div>`; })()}
    ${res && html`<div style=${{ display: 'grid', gap: '10px' }}>
      <h3 style=${{ fontSize: '20px' }}>For “${res.q.length > 40 ? res.q.slice(0, 40) + '…' : res.q}”</h3>
      ${res.fresh.map((f, i) => { const c = CATS[f.c] ? f.c : 'sight'; return html`<div key=${'n' + i} class="idea"><${Icon} c=${c} />
        <div style=${{ display: 'grid', gap: '6px' }}><h4>${String(f.n)}</h4><div class="because">${(AREAS[f.a] || ['Tokyo'])[0]} · ${String(f.s || '')} <span class="pill ink">New find</span></div>
          ${f.w && html`<div style=${{ fontSize: '15px' }}>${String(f.w)}</div>`}${f.note && html`<div class="fb">${String(f.note)}</div>`}
          <div class="mini"><${MapBtn} a=${{ n: String(f.n), a: f.a, q: f.q ? String(f.q) : '' }} /><button class="btn sm" onClick=${() => addNew(f, 'keen')}>Add as Keen</button><button class="btn sm red" onClick=${() => addNew(f, 'must')}>Add as Must</button>
          ${(Array.isArray(f.src) ? f.src : []).filter(safeUrl).slice(0, 2).map((u, j) => html`<a key=${j} class="btn sm" href=${u} target="_blank" rel="noopener">Source ↗</a>`)}</div></div></div>`; })}
      ${res.catalog.map(x => { const a = ACT[x.id]; const pk = S.picks[x.id]; return a && html`<div key=${x.id} class="idea"><${Icon} c=${a.c} />
        <div style=${{ display: 'grid', gap: '6px' }}><h4>${a.n}</h4><div class="because">${(AREAS[a.a] || [''])[0]} · ${a.s}</div>${x.why && html`<div style=${{ fontSize: '15px' }}>${x.why}</div>`}
          <div class="mini"><${MapBtn} a=${a} /><button class="btn sm" onClick=${() => setPick(a.id, { p: pk?.p === 'keen' ? undefined : 'keen' })}>${pk?.p === 'keen' ? 'Keen ✓' : 'Keen'}</button><button class="btn sm" onClick=${() => setPick(a.id, { p: pk?.p === 'must' ? undefined : 'must' })}>${pk?.p === 'must' ? 'Must ✓' : 'Must'}</button></div></div></div>`; })}
      ${!res.fresh.length && !res.catalog.length && html`<div class="empty">All added!</div>`}
    </div>`}
  </div>`;
}

function Draft({ draft, setDraft, setS, setToast }) {
  const [f, setF] = useState(draft);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const save = e => {
    e.preventDefault();
    const id = 'c_' + Date.now().toString(36);
    const a = { id, n: f.n || 'Our place', c: f.c, s: f.s || 'Our pick', a: f.a, d: +f.d || 60, h: f.h || '10-20', y: /^[oluc]{3}$/.test(f.y) ? f.y : 'uuu',
      m: f.c === 'food' ? (f.m || 'LD') : '', p: f.p || '', b: f.b || '', w: f.w || 'Our own find.', note: f.note || '', q: f.q || '', src: (f.src || []).filter(safeUrl).slice(0, 4), sw: [], fb: '', custom: 1 };
    setS(s => ({ ...s, custom: [...s.custom, a], picks: { ...s.picks, [id]: { p: 'must' } } }));
    setDraft(null); setToast(`Added ${a.n} as a Must`);
  };
  return html`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="dh" onClick=${e => e.target === e.currentTarget && setDraft(null)}>
    <form class="sheet" onSubmit=${save}>
      <h2 id="dh">${draft.manual ? 'Add your place' : draft.found === false ? 'Hmm, not sure about this one' : 'Is this the place?'}</h2>
      ${draft.note && html`<p class="hint" style=${{ margin: 0 }}>${draft.note}</p>`}
      <div class="fgrid">
        <label class="full">Name<input id="dn" value=${f.n || ''} onInput=${e => set('n', e.target.value)} required /></label>
        <label>Type<select id="dc" value=${f.c} onChange=${e => set('c', e.target.value)}>${Object.entries(CATS).map(([k, v]) => html`<option key=${k} value=${k}>${v[0]}</option>`)}</select></label>
        <label>Area<select id="da" value=${f.a} onChange=${e => set('a', e.target.value)}>${Object.entries(AREAS).filter(([k]) => k !== 'hotel').map(([k, v]) => html`<option key=${k} value=${k}>${v[0]}</option>`)}</select></label>
        <label>Minutes there<input id="dd" type="number" min="15" max="600" step="5" value=${f.d} onInput=${e => set('d', e.target.value)} /></label>
        <label>Hours (e.g. 11-20 or 11:30-14|17-22)<input id="dhr" value=${f.h || ''} onInput=${e => set('h', e.target.value)} /></label>
        ${DAYS.map((d, i) => html`<label key=${d}>${DN[d]}<select id=${'dy' + d} value=${(f.y || 'uuu')[i]} onChange=${e => { const y = (f.y || 'uuu').split(''); y[i] = e.target.value; set('y', y.join('')); }}>
          ${Object.entries(STATUS).map(([k, v]) => html`<option key=${k} value=${k}>${v}</option>`)}</select></label>`)}
        ${f.c === 'food' && html`<label>Meals (B L D X S)<input id="dm" value=${f.m || ''} onInput=${e => set('m', e.target.value.toUpperCase().replace(/[^BLDXS]/g, ''))} /></label>`}
        <label class="full">Why go<input id="dw" value=${f.w || ''} onInput=${e => set('w', e.target.value)} /></label>
        <label class="full">Booking / queue<input id="db" value=${f.b || ''} onInput=${e => set('b', e.target.value)} /></label>
      </div>
      ${(f.src || []).length ? html`<p class="hint" style=${{ margin: 0 }}>Sources: ${f.src.filter(safeUrl).map((u, i) => html`<a key=${i} href=${u} target="_blank" rel="noopener">${(() => { try { return new URL(u).hostname; } catch (e) { return 'link'; } })()}</a>${' '}`)}</p>` : null}
      <div class="acts" style=${{ justifyContent: 'flex-end' }}><button type="button" class="btn" onClick=${() => setDraft(null)}>Cancel</button><button class="btn red">Add as a Must</button></div>
    </form></div>`;
}

/* ---------------- PLAN ---------------- */
function PlanView({ S, setS, ACT, C, sims, byKey, dayOf, reorder, replan, lockAll, setPick, swap, addFor, settle, clearLocks, setToast, nPicked }) {
  const [exp, setExp] = useState(false);
  const startOf = d => (S.plan?.starts && S.plan.starts[d]) ?? S.starts[d];
  const dayUnits = useMemo(() => sims ? Object.fromEntries(DAYS.map(d => [d, sims[d].rows.map(r => r.u)])) : null, [sims]);
  const mood = useMemo(() => {
    if (!dayUnits) return {};
    const o = P.swapOptions(C, dayUnits, Object.fromEntries(DAYS.map(d => [d, startOf(d)])));
    const nm = {}; for (const d of DAYS) for (const u of dayUnits[d]) if (!u.ph) nm[u.key] = u.parts.map(p => p.craving ? p.n + ' (craving)' : p.n).join(' + ');
    for (const k in o) o[k] = o[k].map(x => ({ ...x, label: nm[x.with] || x.with }));
    return o;
  }, [dayUnits, C]);
  const best = useMemo(() => {
    const o = {}; if (!dayUnits) return o;
    for (const d of DAYS) {
      const us = dayUnits[d]; const b = P.bestDayOrder(C, d, us, startOf(d));
      if (!b) { o[d] = us.length > 8 ? { big: true } : { ok: true }; continue; }
      const cur = sims[d], nb = P.simulate(C, d, b, startOf(d));
      const save = P.travelOf(cur) - P.travelOf(nb), gain = (cur.cost + cur.nconf * 300) - (nb.cost + nb.nconf * 300);
      o[d] = gain > 1 ? { save, fixes: cur.nconf - nb.nconf, keys: b.map(u => u.key) } : { ok: true };
    }
    return o;
  }, [dayUnits, C]);
  const useOrder = (d, keys) => setS(s => ({ ...s, plan: { ...s.plan, days: { ...s.plan.days, [d]: keys }, manual: true } }));
  const swapStops = o => {
    const a = o.from, b = o.with;
    if (o.d === o.e) { setS(s => { const arr = [...s.plan.days[o.d]]; const i = arr.indexOf(a), j = arr.indexOf(b); if (i < 0 || j < 0) return s; [arr[i], arr[j]] = [arr[j], arr[i]]; return { ...s, plan: { ...s.plan, days: { ...s.plan.days, [o.d]: arr }, manual: true } }; }); setToast('Swapped the order'); return; }
    // across days: keep each on its new day from now on
    setS(s => { const picks = { ...s.picks };
      for (const id of a.split('+')) if (picks[id]) picks[id] = { ...picks[id], lock: o.e };
      for (const id of b.split('+')) if (picks[id]) picks[id] = { ...picks[id], lock: o.d };
      return { ...s, picks }; });
    setToast(`Swapped days: now on ${DN[o.e]} and ${DN[o.d]}`);
  };
  if (!sims) return html`<div class="empty">Drawing the route…</div>`;
  const nConf = DAYS.reduce((a, d) => a + sims[d].nconf, 0);
  const anyLock = Object.values(S.picks).some(p => p.lock);
  const copy = async () => {
    const lines = ['Tokyo 28–30 Dec'];
    for (const d of DAYS) { lines.push('', DN[d]); for (const r of sims[d].rows) lines.push(`${m2t(r.start)}–${m2t(r.end)}  ${r.u.ph ? P.MEALNAME[r.u.ph] + ' nearby' : r.u.parts.map((p, i) => p.n + (r.u.whoParts ? ` (${r.u.whoParts[i].join(', ')})` : r.u.who ? ` (${r.u.who.join(', ')})` : '')).join(' + ')}`); }
    try { await navigator.clipboard.writeText(lines.join('\n')); setToast('Plan copied — paste it in the group chat'); } catch (e) { setToast('Copy was blocked by the browser'); }
  };
  return html`
  <div class="sectionhead"><h2>The plan</h2>
    <div class="planbar"><${WxRefresh} setS=${setS} setToast=${setToast} asof=${S.weather?.asof} /><button class="btn sm pri" onClick=${replan}>Shuffle a new plan</button><button class="btn sm" onClick=${copy}>Copy plan</button><button class="btn sm" onClick=${() => setExp(true)}>Export picks</button></div></div>
  ${exp && html`<${ExportBox} S=${S} onClose=${() => setExp(false)} />`}
  <${HotelCard} S=${S} setS=${setS} />
  ${S.plan?.manual && html`<div class=${'banner ' + (nConf ? 'warn' : 'info')}><span>${nConf ? `Your reorder made ${nConf} clash${nConf > 1 ? 'es' : ''} (marked in red).` : 'Your reorder works, no clashes.'}</span><button class="btn sm" onClick=${replan}>Re-plan around my changes</button></div>`}
  ${anyLock && html`<div class="banner info"><span>Some picks are kept on the day you moved them to.</span><button class="btn sm" onClick=${clearLocks}>Let the planner choose</button></div>`}
  ${!nPicked && html`<div class="empty">Pick a few things first. Musts always go in, Keens fill the gaps.</div>`}
  ${DAYS.map(d => html`<${Day} key=${d} ...${{ d, S, setS, sim: sims[d], ACT, C, reorder, lockAll, setPick, swap, addFor, settle, mood, best: best[d], swapStops, useOrder, replanDay: replan }} />`)}
  ${S.plan?.uns?.length ? html`<div class="uns"><h3>Didn’t fit</h3><ul>${S.plan.uns.map(x => { const u = byKey[x.key]; if (!u) return null;
    return html`<li key=${x.key}><b style=${{ color: x.must ? 'var(--red)' : 'inherit' }}>${u.parts.map(p => p.n).join(' + ')}</b>${x.must ? ' (Must)' : ''}: ${x.reason}
      <div class="acts" style=${{ marginTop: '6px' }}>${DAYS.filter(dd => P.unitWins(u, dd).length).map(dd => html`<button key=${dd} onClick=${() => lockAll(u.ids, dd)}>Squeeze into ${DN[dd]}</button>`)}
      <button onClick=${() => u.ids.forEach(id => setPick(id, { p: undefined }))}>Drop it</button></div></li>`; })}</ul></div>` : null}`;
}

function Day({ d, S, setS, sim, ACT, C, reorder, lockAll, setPick, swap, addFor, settle, mood, best, swapStops, useOrder, replanDay }) {
  const [name, sub] = DAYINFO[d];
  const wx = S.weather?.[d];
  const pickedIds = new Set(Object.keys(S.picks));
  const nearby = (area, filt, n = 3) => Object.values(ACT).filter(a => !pickedIds.has(a.id) && filt(a))
    .map(a => [a, C.dist(area, a.a)]).filter(x => x[1] < 2.6).sort((x, y) => x[1] - y[1] || (y[0].ft || 0) - (x[0].ft || 0)).slice(0, n).map(x => x[0]);
  const openAt = (a, t, dur) => P.actWins(a, d).some(([s, e]) => t >= s && t + Math.min(dur, a.d) <= e);
  return html`<section class=${'day d' + d} aria-label=${DN[d]}>
    <div class="sign"><div class="num">${d}<small>${name}</small></div>
      <div><div class="dn">${sim.rows.filter(r => !r.u.ph).length} stops · ${sub}</div>
        ${wx && html`<div class="wx"><span class=${'sunico' + (wx.rain >= 50 ? ' rain' : wx.cloud >= 50 ? ' cloud' : '')}></span>${wx.cond} ${wx.hi}° / ${wx.lo}° · rain ${wx.rain}%${wx.wind >= 25 ? ' · windy' : ''}<span class="note">· ${wx.note}</span></div>`}
        ${S.plan?.starts && S.plan.starts[d] < S.starts[d] && html`<div class="wx">Heading out at ${m2t(S.plan.starts[d])} to make a pinned time.</div>`}
        <label class="starttime">Start at<input id=${'start' + d} type="time" value=${m2t(S.starts[d]).padStart(5, '0')} onChange=${e => e.target.value && setS(s => ({ ...s, starts: { ...s.starts, [d]: t2m(e.target.value) } }))} /></label></div></div>
    ${sim.missingMeals && sim.missingMeals.length ? html`<div class="banner warn" style=${{ marginBottom: '10px' }}><span>No ${sim.missingMeals.map(x => P.MEALNAME[x].toLowerCase()).join(' or ')} planned on this day.</span><button class="btn sm" onClick=${replanDay}>Fix it</button></div>` : null}
    ${best && (best.keys ? html`<div class="banner warn" style=${{ marginBottom: '10px' }}><span>${best.fixes > 0 ? `A different order clears ${best.fixes} clash${best.fixes > 1 ? 'es' : ''}` : best.save > 0 ? `A different order saves ${best.save} min of travel` : 'A different order fits opening hours and meals better'}.</span><button class="btn sm" onClick=${() => useOrder(d, best.keys)}>Use the best order</button></div>`
      : best.ok && sim.rows.length > 1 ? html`<div class="hint" style=${{ margin: '0 0 8px 4px' }}>✓ Best order for this day (least travel that still fits opening hours and meals).</div>` : null)}
    <div class="route">
      ${d === 28 && html`<div class="stop fixed"><span class="st"></span><div class="tt">11:35</div><div class="sbody"><h3>Land at Narita from Busan</h3><div class="fb">Immigration, then Narita Express or Skyliner to Shibuya (about 2.5 h). Drop bags at ${AREAS.hotel[0]}.</div></div></div>`}
      ${d !== 28 && html`<div class="stop fixed"><span class="st"></span><div class="tt">${m2t((S.plan?.starts && S.plan.starts[d]) ?? S.starts[d])}</div><div class="sbody"><h3>Head out from ${AREAS.hotel[0]}</h3></div></div>`}
      ${!sim.rows.length && html`<div class="stop fixed"><span class="st"></span><div class="sbody"><div class="fb">Nothing planned yet. Free time!</div></div></div>`}
      ${sim.rows.map((r, i) => html`<${Stop} key=${r.u.key} ...${{ r, i, d, n: sim.rows.length, S, ACT, C, reorder, lockAll, setPick, swap, addFor, settle, nearby, openAt, mood: mood?.[r.u.key] || [], swapStops, unitName: k => (sim.rows.find(x => x.u.key === k) || {}).u }} />`)}
      <div class="leg">↓ ${sim.back} min back to the hotel</div>
      ${d === 30 ? html`<div class=${'stop fixed' + (sim.endConf ? ' conf' : '')}><span class="st"></span><div class="tt">16:00</div><div class="sbody"><h3>Grab bags at ${AREAS.hotel[0]}, off to Narita</h3>
          <div class="fb">Narita Express about 80 min, at NRT by 17:40 for the 19:40 flight. Do the tax-free customs kiosk before check-in and keep purchases in hand luggage.</div>${sim.endConf && html`<div class="cf">${sim.endConf}</div>`}</div></div>`
        : html`<div class="stop fixed"><span class="st"></span><div class="tt">${m2t(sim.end + sim.back)}</div><div class="sbody"><h3>Back at ${AREAS.hotel[0]}</h3></div></div>`}
    </div></section>`;
}

function Stop({ r, i, d, n, S, ACT, C, reorder, lockAll, setPick, swap, addFor, settle, nearby, openAt , mood, swapStops, unitName}) {
  const u = r.u; const conf = r.conf.length > 0;
  const col = u.ph ? CATS.food[1] : (CATS[u.parts[0].c] || CATS.sight)[1];
  const leg = r.tr > 0 && html`<div class="leg">↓ ${r.tr} min ${C.mode(r.from, u.area)}${r.start - r.arrive > 10 ? ` · ${r.start - r.arrive} min spare` : ''} · <a href=${dirs(r.from, u.parts[0] ? u.parts[0].q || u.parts[0].n + ' ' + AREAS[u.area][0] + ' Tokyo' : '')} target="_blank" rel="noopener">directions</a></div>`;
  if (u.ph) {
    const ideas = nearby(r.from, a => a.c === 'food' && (a.m || '').includes(u.ph) && openAt(a, r.start, 45), 4);
    return html`${leg}<div class="stop meal"><span class="st" style=${{ background: col }}></span><div class="tt">${m2t(r.start)}</div>
      <div class="sbody"><h3>${u.quick ? 'Quick ' + P.MEALNAME[u.ph].toLowerCase() : P.MEALNAME[u.ph]} somewhere nearby</h3>${u.quick ? html`<div class="fb">The day is packed, so this is a quick 30 minutes: a konbini, a depachika counter or a standing noodle bar.</div>` : null}<div class="fb">Time saved for food near ${nearName(r.from)}.</div>
      <div class="mini"><${MapBtn} a=${{ n: 'food', q: `${P.MEALNAME[u.ph].toLowerCase()} near ${nearQ(r.from)}` }} label=${'Food near ' + nearName(r.from)} /></div>
      ${ideas.length ? html`<div class="swaps"><span class="k">Ideas:</span>${ideas.map(a => html`<button key=${a.id} onClick=${() => addFor(a.id, d)}>+ ${a.n}</button>`)}</div>` : null}</div></div>`;
  }
  if (u.float) return html`<${CravingStop} ...${{ r, i, d, n, S, ACT, reorder, lockAll, setPick, settle, nearby, openAt, col }} />`;
  const others = u.who ? S.trav.filter(t => !u.who.includes(t)) : null;
  const swaps = (() => { if (u.pair) return []; const a = u.parts[0];
    const ex = (a.sw || []).map(x => ACT[x]).filter(x => x && !S.picks[x.id] && P.actWins(x, d).length);
    const auto = nearby(a.a, x => x.c === a.c && x.id !== a.id && P.actWins(x, d).length && (a.c !== 'food' || (x.m || '').split('').some(s => (a.m || '').includes(s))), 3);
    return [...new Map([...ex, ...auto].map(x => [x.id, x])).values()].slice(0, 3); })();
  const meanwhile = others ? nearby(u.area, a => a.c !== 'food' && a.c !== 'trip' && openAt(a, r.start, u.dur) && Math.abs(a.d - u.dur) < 90, 3) : [];
  const warnStatus = r.status === 'u' ? 'Check it’s open (year-end hours unconfirmed)' : r.status === 'l' ? 'Likely open, confirm the day before' : null;
  const pinned = u.pin; const p0 = u.parts[0];
  const wx = S.weather?.[d]; const tips = [];
  if (wx) for (const p of u.parts) {
    if (p.out && wx.rain >= 40) tips.push(`${wx.rain}% chance of rain: bring umbrellas or swap indoors`);
    if (p.out && (r.end > 1020 || r.start < 540)) tips.push(`Chilly out (about ${r.end > 1020 ? Math.round((wx.lo + wx.hi) / 2 - 3) : wx.lo}°C), layer up`);
    if (p.wind && wx.wind >= 25) tips.push('Windy day: the open-air deck can close in strong wind');
    if (p.clear && wx.cloud < 50 && wx.rain < 30) tips.push('Clear skies forecast, look west for Mt Fuji');
  }
  return html`${leg}<div class=${'stop' + (conf ? ' conf' : '')}><span class="st" style=${{ background: conf ? 'var(--tomato)' : col }}></span>
    <div class="tt">${m2t(r.start)}–${m2t(r.end)}${pinned ? ' · pinned' : ''}${r.slot ? ' · ' + P.MEALNAME[r.slot] : ''}</div>
    <div class="sbody">
      ${u.pair ? html`<div class="pair">${u.parts.map((p, j) => html`<div key=${p.id}><div class="w">${u.whoParts[j].join(', ')}</div><b>${p.n}</b><div class="fb">${p.s}</div><div style=${{ marginTop: '6px' }}><${MapBtn} a=${p} label="Map" /></div></div>`)}</div>`
        : html`<div class="chead"><${Icon} c=${p0.c} small /><div style=${{ flex: 1 }}><h3>${p0.n}</h3><div class="sub">${AREAS[p0.a][0]} · ${p0.s}</div></div><${MapBtn} a=${p0} label="Map" /></div>`}
      <div class="meta">
        ${u.must ? html`<span class="pill red">Must</span>` : html`<span class="pill">Keen</span>`}
        ${u.who && html`<span class="pill gr">Solo: ${u.who.join(', ')}</span>`}
        ${warnStatus && html`<span class="pill warn">${warnStatus}</span>`}
        ${u.parts.some(p => p.g6) && html`<span class="pill warn">Hard for 6: split 3+3</span>`}
        ${u.parts.some(p => p.ls) && html`<span class="pill red">Long shot: chase cancellations</span>`}
      </div>
      ${r.conf.map((c, j) => html`<div key=${j} class="cf">${c}</div>`)}
      ${[...new Set(tips)].map((t, j) => html`<div key=${'w' + j} class="wxtip">${t}</div>`)}
      ${!u.pair && p0.b && html`<div class="fb">${p0.b}</div>`}
      ${others && html`<div class="swaps"><span class="k">Meanwhile, ${others.length > 2 ? 'the others' : others.join(' & ')}:</span>${meanwhile.length ? meanwhile.map(a => html`<button key=${a.id} onClick=${() => addFor(a.id, d, others)}>+ ${a.n}</button>`) : html`<span>free time nearby</span>`}</div>`}
      ${swaps.length ? html`<div class="swaps"><span class="k">Swap for:</span>${swaps.map(a => html`<button key=${a.id} onClick=${() => swap(p0.id, a.id)}>${a.n}</button>`)}</div>` : null}
      ${!u.pair && p0.fb && html`<div class="fb"><span class="k">Plan B if it’s shut or the queue’s mad:</span> ${p0.fb}</div>`}
      ${mood && mood.length ? html`<div class="swaps"><span class="k">Not feeling it? Trade places with:</span>${mood.slice(0, 4).map(o => { const nm = o.name || o.with; return html`<button key=${o.with} title="No clashes with opening hours or meals" onClick=${() => swapStops({ ...o, from: u.key })}>${o.label}${o.d !== o.e ? ' · ' + DN[o.e].slice(0, 3) : ''} ${o.extra > 0 ? '+' + o.extra : o.extra < 0 ? '−' + (-o.extra) : '±0'} min</button>`; })}</div>` : null}
      <div class="acts">
        <button aria-label="Move earlier" disabled=${i === 0} onClick=${() => reorder(d, i, -1)}>↑</button>
        <button aria-label="Move later" disabled=${i === n - 1} onClick=${() => reorder(d, i, 1)}>↓</button>
        ${DAYS.filter(x => x !== d && P.unitWins(u, x).length).map(x => html`<button key=${x} onClick=${() => { u.ids.forEach(id => S.picks[id]?.pin && setPick(id, { pin: undefined })); lockAll(u.ids, x); }}>→ ${DN[x]}</button>`)}
        ${!u.pair && html`<button onClick=${() => setPick(p0.id, { pin: pinned ? undefined : { d, t: m2t(r.start).padStart(5, '0') } })}>${pinned ? 'Unpin' : 'Pin this time'}</button>`}
        <button onClick=${() => u.ids.forEach(id => setPick(id, { p: undefined }))}>Remove</button>
      </div>
    </div></div>`;
}

const nearName = k => k === 'hotel' ? 'the hotel' : (AREAS[k] || ['here'])[0];
const nearQ = k => k === 'hotel' ? AREAS.hotel[0] + ' Tokyo' : (AREAS[k] || ['Shibuya'])[0].split(' / ')[0] + ' Station Tokyo';
const WHEN = [['S', 'Whenever we’re near one'], ['L', 'At lunch'], ['D', 'At dinner'], ['LD', 'Lunch or dinner'], ['X', 'Late night']];
const cravingWords = t => String(t).toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !['and', 'the', 'some', 'good', 'best', 'near', 'want', 'with'].includes(w));

// "Hungry for…": a food type, not a place. The planner slots it in and we find a spot near wherever we are then.
function CravingBox({ setS }) {
  const [food, setFood] = useState(''); const [m, setMRaw] = useState('S'); const [touched, setTouched] = useState(false);
  const setM = v => { setMRaw(v); setTouched(true); };
  useEffect(() => { if (!touched) setMRaw(cravingSlot(food) || 'S'); }, [food]); const [day, setDay] = useState(''); const [p, setP] = useState('keen');
  const add = e => {
    e.preventDefault(); const f = food.trim(); if (!f) return;
    const nice = f.charAt(0).toUpperCase() + f.slice(1);
    const a = { id: 'k_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), n: nice, c: 'food', s: 'Craving · a spot near wherever we are', a: 'shibuya', fl: 1, craving: f.slice(0, 60),
      d: m === 'S' ? 40 : 70, h: m === 'X' ? '17-27' : m === 'S' ? '10:30-22' : '11-22', y: 'ooo', m, w: `We’ll find ${f} close to wherever the plan has us at the time.`, b: '', sw: [], fb: '', custom: 1 };
    setS(s => ({ ...s, custom: [...s.custom, a], picks: { ...s.picks, [a.id]: { p, ...(day ? { lock: +day } : {}) } } }));
    setFood(''); setTouched(false); setMRaw('S');
  };
  return html`<form class="addbox" onSubmit=${add} style=${{ background: 'light-dark(#ffe9ee,#3a2530)' }}>
    <h3>Hungry for something?</h3>
    <div class="row"><input class="txt" id="craving" value=${food} onInput=${e => setFood(e.target.value)} placeholder="e.g. matcha, ramen, wagyu sando" maxlength="60" />
      <button class="btn red" disabled=${!food.trim()}>Add craving</button></div>
    <div class="fgrid" style=${{ marginTop: '10px' }}>
      <label>When<select id="cwhen" value=${m} onChange=${e => setM(e.target.value)}>${WHEN.map(([k, l]) => html`<option key=${k} value=${k}>${l}</option>`)}</select></label>
      <label>Day<select id="cday" value=${day} onChange=${e => setDay(e.target.value)}><option value="">Any day</option>${DAYS.map(d => html`<option key=${d} value=${d}>${DN[d]}</option>`)}</select></label>
      <label>How keen<select id="ckeen" value=${p} onChange=${e => setP(e.target.value)}><option value="keen">Keen</option><option value="must">Must</option></select></label>
    </div>
    <p class="hint" style=${{ margin: '8px 0 0' }}>Type a food, not a place. The plan saves time for it, then shows spots near where you’ll be right then.</p>
  </form>`;
}

function CravingStop({ r, i, d, n, S, ACT, reorder, lockAll, setPick, settle, nearby, openAt, col }) {
  const u = r.u; const a = u.parts[0]; const what = a.craving || a.n;
  const words = cravingWords(what);
  const ours = nearby(r.from, x => x.c === 'food' && !x.fl && openAt(x, r.start, 30) && words.some(w => [x.n, x.s, x.w, (typeof ITAGS !== 'undefined' && ITAGS[x.id]) || ''].join(' ').toLowerCase().includes(w)), 3);
  const [sample, setSample] = useState(undefined); const [busy, setBusy] = useState(false); const [res, setRes] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { let on = true; (async () => { try { const s = await window.claude?.use?.('sample'); if (on) setSample(() => s || null); } catch (e) { if (on) setSample(null); } })(); return () => { on = false; }; }, []);
  const area = r.from === 'hotel' ? ((S.hotel || HOTEL0).a || 'shibuya') : r.from;
  const ask = async () => {
    setBusy(true); setErr('');
    try {
      let web = false; try { web = !!(await sample.limits())?.webSearch; } catch (e) {}
      const near = r.from === 'hotel' ? AREAS.hotel[0] + ', Shibuya' : AREAS[r.from][0];
      const out = await sample.json(`A family group of six is in Tokyo on ${DN[d]} December 2026 and will be near ${near} at about ${m2t(r.start)}. They want: <craving>${what.replace(/[<>]/g, '')}</craving>. Suggest the 3 best real places for exactly that within about a 10-minute walk of ${near}${web ? ', checking on the web that they exist and their hours' : ''}. Prefer places open at that time that can fit 6 people; note year-end closures (many close 29–31 Dec).
Reply with ONLY a JSON array: [{"n": "place name", "s": "short description", "walk": "about 5 min walk", "h": "hours on a 24h clock like 11-21", "p": "price per person", "b": "queue or booking tip", "note": "uncertainty, especially year-end hours", "q": "Google Maps search query", "lat": 35.66, "lng": 139.70, "src": ["https://..."]}]` + " lat/lng are the place's coordinates as best you know them.", { webSearch: web || undefined, modelTier: 'default' });
      const list = (Array.isArray(out) ? out : out?.places || out?.new || []).filter(x => x && (x.n || x.name)).slice(0, 3).map(x => ({ ...x, n: x.n || x.name }));
      if (!list.length) throw { code: 'empty' };
      setRes(list);
    } catch (e) {
      if (keyErr(e)) setErr(keyErr(e));
      else if (e?.code === 'not_granted') { setSample(null); setErr('Claude needs permission on this page. Reload and allow it when asked.'); }
      else setErr(e?.code === 'rate_limited' ? 'Claude is busy, try again in a minute.' : `Couldn’t get spots back${e?.code && e.code !== 'empty' ? ` (${e.code})` : ''}. Use the Google Maps button instead.`);
    } finally { setBusy(false); }
  };
  const pickNew = x => settle(a.id, mkCustom({ ...x, c: 'food', a: area, d: a.d, m: a.m === 'S' ? 'LDS' : a.m, y: 'lll', w: `${what} near ${nearName(r.from)}. ${x.walk || ''}`.trim(), note: x.note }), d, r.start);
  return html`<div class="stop meal"><span class="st" style=${{ background: col }}></span>
    <div class="tt">${m2t(r.start)}–${m2t(r.end)}${r.slot ? ' · ' + P.MEALNAME[r.slot] : ''}</div>
    <div class="sbody">
      <div class="chead"><${Icon} c="food" small /><div style=${{ flex: 1 }}><h3>${a.n} near ${nearName(r.from)}</h3><div class="sub">Craving · find a spot close by</div></div></div>
      <div class="meta">${u.must ? html`<span class="pill red">Must</span>` : html`<span class="pill">Keen</span>`}</div>
      ${r.conf.map((c, j) => html`<div key=${j} class="cf">${c}</div>`)}
      <div class="mini"><${MapBtn} a=${{ n: what, q: `${what} near ${nearQ(r.from)}` }} label=${`${a.n} near ${nearName(r.from)}`} />
        ${sample && !res && html`<button class="btn sm sun" disabled=${busy} onClick=${ask}>${busy ? html`<span class="spin"></span> Finding spots` : 'Ask Claude for the best spots'}</button>`}</div>
      ${ours.length ? html`<div class="swaps"><span class="k">From our list, nearby:</span>${ours.map(x => html`<button key=${x.id} onClick=${() => settle(a.id, x.id, d, r.start)}>${x.n}</button>`)}</div>` : null}
      ${err && html`<div class="cf">${err}</div>`}
      ${res && res.map((x, j) => html`<div key=${j} class="idea" style=${{ padding: '10px' }}><${Icon} c="food" small />
        <div style=${{ display: 'grid', gap: '4px' }}><h4>${String(x.n)}</h4><div class="because">${[x.s, x.walk, x.p].filter(Boolean).map(String).join(' · ')}</div>
          ${x.b && html`<div class="fb">${String(x.b)}</div>`}${x.note && html`<div class="fb">${String(x.note)}</div>`}
          <div class="mini"><button class="btn sm red" onClick=${() => pickNew(x)}>Go here</button><${MapBtn} a=${{ n: String(x.n), q: x.q ? String(x.q) : String(x.n) }} label="Map" />
          ${(Array.isArray(x.src) ? x.src : []).filter(safeUrl).slice(0, 1).map((s2, k) => html`<a key=${k} class="btn sm" href=${s2} target="_blank" rel="noopener">Source ↗</a>`)}</div></div></div>`)}
      <div class="acts">
        <button aria-label="Move earlier" disabled=${i === 0} onClick=${() => reorder(d, i, -1)}>↑</button>
        <button aria-label="Move later" disabled=${i === n - 1} onClick=${() => reorder(d, i, 1)}>↓</button>
        ${DAYS.filter(x => x !== d).map(x => html`<button key=${x} onClick=${() => { setPick(a.id, { pin: undefined }); lockAll([a.id], x); }}>→ ${DN[x]}</button>`)}
        <button onClick=${() => setPick(a.id, { p: undefined })}>Remove</button>
      </div>
    </div></div>`;
}

// ---------- Map: numbered stops per day, a drawn overview plus real Google Maps routes ----------
const DAYCOL = { 28: '#ff5a4e', 29: '#38b6ff', 30: '#9b7bff' };
const placeQ = a => a.q ? (/tokyo|kamakura|fuji|pagoda|yomiuri/i.test(a.q) ? a.q : a.q + ' Tokyo') : `${a.n} ${(AREAS[a.a] || [''])[0].split(' / ')[0]} Tokyo`;
const hashN = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

function stopsOf(sims, d) {
  const out = []; let n = 0;
  for (const r of (sims?.[d]?.rows || [])) {
    if (r.u.ph) continue; n++;
    const parts = r.u.float ? [{ id: r.u.key, n: `${r.u.parts[0].n} near ${nearName(r.from)}`, a: r.from === 'hotel' ? 'hotel' : r.from, q: `${r.u.parts[0].craving || r.u.parts[0].n} near ${nearQ(r.from)}`, c: 'food', craving: 1 }] : r.u.parts;
    parts.forEach((p, j) => out.push({ d, n, sub: parts.length > 1 ? 'ab'[j] : '', p, start: r.start, end: r.end, who: r.u.whoParts ? r.u.whoParts[j] : r.u.who }));
  }
  return out;
}

// Real street map (standalone only: claude.ai pages can't load map tiles).
function LMap({ days, sims, C }) {
  const el = React.useRef(null); const mp = React.useRef(null); const lay = React.useRef(null);
  useEffect(() => {
    const m = L.map(el.current, { scrollWheelZoom: false });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(m);
    mp.current = m; lay.current = L.layerGroup().addTo(m);
    return () => m.remove();
  }, []);
  useEffect(() => {
    const m = mp.current, g = lay.current; if (!m) return; g.clearLayers();
    const H = C.A.hotel; const hll = [H.lat, H.lng]; const all = [hll];
    const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const used = {};
    for (const d of days) {
      let prev = hll; const line = [hll];
      for (const x of stopsOf(sims, d)) {
        let ll;
        if (x.p.lat && x.p.lng) ll = [x.p.lat, x.p.lng];
        else if (x.p.craving) ll = [prev[0] + 0.0012, prev[1] + 0.0012];
        else { const A = C.A[x.p.a] || H; const k = (used[x.p.a] = (used[x.p.a] || 0) + 1); const ang = k * 2.1; ll = [A.lat + Math.sin(ang) * 0.0015 * Math.ceil(k / 3), A.lng + Math.cos(ang) * 0.0018 * Math.ceil(k / 3)]; }
        const ck = ll[0].toFixed(4) + ',' + ll[1].toFixed(4); const dup = (used['@' + ck] = (used['@' + ck] || 0) + 1) - 1;
        if (dup) ll = [ll[0] + 0.0005 * dup, ll[1] + 0.0007 * dup];
        if (!x.sub || x.sub === 'a') { line.push(ll); prev = ll; }
        all.push(ll);
        const icon = L.divIcon({ className: '', html: `<div class="lpin" style="background:${DAYCOL[d]}">${x.n}${x.sub}</div>`, iconSize: [34, 34], iconAnchor: [17, 17] });
        const url = mapsQ({ ...x.p, q: placeQ(x.p) });
        L.marker(ll, { icon, title: `${x.n}${x.sub} ${x.p.n}` }).addTo(g).bindPopup(`<b>${esc(x.n + x.sub + '. ' + x.p.n)}</b><br>${esc(DN[d])} · ${esc(m2t(x.start) + '–' + m2t(x.end))}${x.who ? '<br>' + esc(x.who.join(', ')) : ''}${x.p.lat ? '' : '<br><i>Approximate spot</i>'}<br><a href="${esc(url)}" target="_blank" rel="noopener">Open in Google Maps ↗</a>`);
      }
      line.push(hll);
      if (line.length > 2) L.polyline(line, { color: DAYCOL[d], weight: 4, dashArray: '2 10', lineCap: 'round' }).addTo(g);
    }
    L.marker(hll, { icon: L.divIcon({ className: '', html: '<div class="lpin h">H</div>', iconSize: [34, 34], iconAnchor: [17, 17] }), title: AREAS.hotel[0] }).addTo(g).bindPopup(`<b>${esc(AREAS.hotel[0])}</b>`);
    m.fitBounds(L.latLngBounds(all), { padding: [30, 30], maxZoom: 15 });
  }, [days.join(), sims, C]);
  return html`<div ref=${el} class="lmap" role="region" aria-label="Map of planned stops"></div>`;
}

function MapView({ S, C, sims, setToast }) {
  const [day, setDay] = useState('all');
  const days = day === 'all' ? DAYS : [+day];
  const stops = days.flatMap(d => stopsOf(sims, d));
  const hotel = C.A.hotel;
  const pts = stops.map(s => { const A = C.A[s.p.a] || hotel; return { ...s, ll: [A.lat, A.lng] }; });
  const all = [[hotel.lat, hotel.lng], ...pts.map(x => x.ll)];
  let [la0, la1, lo0, lo1] = [Math.min(...all.map(x => x[0])), Math.max(...all.map(x => x[0])), Math.min(...all.map(x => x[1])), Math.max(...all.map(x => x[1]))];
  const padLa = Math.max(0.01, (la1 - la0) * 0.16), padLo = Math.max(0.012, (lo1 - lo0) * 0.12); la0 -= padLa; la1 += padLa; lo0 -= padLo; lo1 += padLo;
  const W = 1000, kx = Math.cos(35.68 * Math.PI / 180);
  const sc = Math.min(W / ((lo1 - lo0) * kx), 760 / (la1 - la0)); const H = Math.round((la1 - la0) * sc) + 0;
  const xy = ([la, lo]) => [((lo - lo0) * kx * sc) + (W - (lo1 - lo0) * kx * sc) / 2, (la1 - la) * sc];
  // spread stops that share a neighbourhood in a ring around it, in pixels, so every number stays readable
  const hxy = xy([hotel.lat, hotel.lng]); const ring = {};
  for (const x of pts) (ring[x.p.a] = ring[x.p.a] || []).push(x);
  const rad = {};
  for (const [a, list] of Object.entries(ring)) {
    const [cx, cy] = xy(list[0].ll); const nearH = Math.hypot(cx - hxy[0], cy - hxy[1]) < 50;
    const k = list.length + (nearH ? 1 : 0); const r = k > 1 ? 34 + 7 * k : 0; rad[a] = r;
    list.forEach((x, i) => { const ang = -Math.PI / 2 + (2 * Math.PI * (i + (nearH ? 1 : 0))) / k; x.px = [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]; });
  }
  const areasShown = [...new Set(pts.map(x => x.p.a).filter(a => a !== 'hotel'))];
  const routeUrls = d => {
    const st = stopsOf(sims, d); const qs = st.map(x => placeQ(x.p));
    const chunks = []; for (let i = 0; i < qs.length; i += 9) chunks.push(qs.slice(i, i + 9));
    const H0 = AREAS.hotel[0] + ' Tokyo';
    return chunks.map((c, i) => {
      const origin = i === 0 ? H0 : chunks[i - 1][chunks[i - 1].length - 1];
      const last = i === chunks.length - 1; const dest = last ? H0 : c[c.length - 1]; const way = last ? c : c.slice(0, -1);
      return { label: chunks.length > 1 ? (c.length > 1 ? `Stops ${i * 9 + 1}–${i * 9 + c.length}` : `Stop ${i * 9 + 1}`) : 'Whole day', url: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}${way.length ? '&waypoints=' + encodeURIComponent(way.join('|')) : ''}&travelmode=transit` };
    });
  };
  const csv = ds => {
    const esc = v => { const t = String(v ?? ''); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const H = C.A.hotel;
    const rows = [['Label', 'Latitude', 'Longitude', 'Day', 'Time', 'Who', 'Notes', 'Google Maps']];
    for (const d of ds) for (const x of stopsOf(sims, d)) { const A = C.A[x.p.a] || H;
      rows.push([`${x.n}${x.sub}. ${x.p.n}`, x.p.lat || A.lat, x.p.lng || A.lng, DN[d], `${m2t(x.start)}-${m2t(x.end)}`, x.who ? x.who.join(' ') : 'Everyone', [x.p.b, x.p.fb ? 'Plan B: ' + x.p.fb : ''].filter(Boolean).join(' · '), mapsQ({ ...x.p, q: placeQ(x.p) })]); }
    rows.push([`H. ${AREAS.hotel[0]}`, H.lat, H.lng, 'All', '', '', 'Our hotel', mapsQ({ n: AREAS.hotel[0], q: AREAS.hotel[0] })]);
    return rows.map(r => r.map(esc).join(',')).join('\n');
  };
  // KML for Google My Maps: exact pins, numbered names, day colours, times and links in each description.
  const kml = ds => {
    const x = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
    const col = d => { const h = DAYCOL[d].slice(1); return 'ff' + h.slice(4, 6) + h.slice(2, 4) + h.slice(0, 2); };   // KML is aabbggrr
    const H = C.A.hotel; let out = '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Tokyo 28–30 Dec</name>';
    for (const d of ds) out += `<Style id="d${d}"><IconStyle><color>${col(d)}</color><scale>1.2</scale></IconStyle><LineStyle><color>${col(d)}</color><width>4</width></LineStyle></Style>`;
    out += `<Style id="h"><IconStyle><color>ff28c9ff</color><scale>1.3</scale></IconStyle></Style>`;
    for (const d of ds) {
      out += `<Folder><name>${x(DN[d])}</name>`;
      const line = [[H.lng, H.lat]];
      for (const s of stopsOf(sims, d)) {
        const A = C.A[s.p.a] || H; const lat = s.p.lat || A.lat, lng = s.p.lng || A.lng; if (!s.sub || s.sub === 'a') line.push([lng, lat]);
        const desc = [`${DN[d]} ${m2t(s.start)}–${m2t(s.end)}`, s.who ? 'Who: ' + s.who.join(', ') : '', s.p.s || '', s.p.b || '', s.p.fb ? 'Plan B: ' + s.p.fb : '', s.p.lat ? '' : 'Pin is approximate (neighbourhood).', mapsQ({ ...s.p, q: placeQ(s.p) })].filter(Boolean).join('\n');
        out += `<Placemark><name>${x(`${s.n}${s.sub}. ${s.p.n}`)}</name><description>${x(desc)}</description><styleUrl>#d${d}</styleUrl><Point><coordinates>${lng},${lat},0</coordinates></Point></Placemark>`;
      }
      line.push([H.lng, H.lat]);
      if (line.length > 2) out += `<Placemark><name>${x(DN[d] + ' route')}</name><styleUrl>#d${d}</styleUrl><LineString><tessellate>1</tessellate><coordinates>${line.map(c => c.join(',') + ',0').join(' ')}</coordinates></LineString></Placemark>`;
      out += '</Folder>';
    }
    out += `<Placemark><name>${x('H. ' + AREAS.hotel[0])}</name><styleUrl>#h</styleUrl><Point><coordinates>${H.lng},${H.lat},0</coordinates></Point></Placemark></Document></kml>`;
    return out;
  };
  window.__jtripKml = kml;   // used by the export check
  const mapFile = !window.__standalone ? 'csv' : 'kml';   // claude.ai only lets pages save .csv, not .kml; My Maps takes both
  const download = ds => { const name = `tokyo-${ds.length > 1 ? 'all-days' : 'dec-' + ds[0]}.${mapFile}`; saveFile(name, mapFile === 'csv' ? csv(ds) : kml(ds), setToast); };
  const copy = ds => navigator.clipboard?.writeText(csv(ds)).then(() => setToast('Copied as CSV.'), () => setToast('Couldn’t copy here'));
  return html`<div>
    <div class="sectionhead"><h2>Where we’re going</h2></div>
    <div class="chips" role="group" aria-label="Show day">
      ${[['all', 'All days'], ...DAYS.map(d => [String(d), DN[d]])].map(([k, l]) => html`<button key=${k} class="chip" aria-pressed=${day === k} onClick=${() => setDay(k)}>${k !== 'all' && html`<span class="dot" style=${{ background: DAYCOL[k] }}></span>`}${l}</button>`)}
    </div>
    ${window.__standalone && window.L ? html`<div class="mapcard"><${LMap} ...${{ days, sims, C }} />
      <p class="hint" style=${{ margin: '8px 4px 0' }}>Tap a pin for the time and a link to the Google Maps listing. H is ${AREAS.hotel[0]}. Map data © OpenStreetMap contributors.</p></div>`
    : html`<div class="mapcard">
      <svg viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Numbered map of planned stops">
        <defs><pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" fill="none" stroke="var(--grid)" stroke-width="1.5" /></pattern></defs>
        <rect width=${W} height=${H} fill="url(#grid)" />
        ${areasShown.map(a => { const [x, y] = xy([C.A[a].lat, C.A[a].lng]); return html`<text key=${'l' + a} x=${x} y=${y + Math.max(46, (rad[a] || 0) + 50)} class="alabel" text-anchor="middle">${C.A[a].name.split(' / ')[0]}</text>`; })}
        ${days.map(d => { const ps = pts.filter(x => x.d === d && !x.sub || x.d === d && x.sub === 'a'); if (!ps.length) return null;
          const line = [hxy, ...ps.map(x => x.px), hxy].map(p => p.join(',')).join(' ');
          return html`<polyline key=${'r' + d} points=${line} fill="none" stroke=${DAYCOL[d]} stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round" />`; })}
        ${(() => { const [x, y] = xy([hotel.lat, hotel.lng]); return html`<g><rect x=${x - 22} y=${y - 22} width="44" height="44" rx="10" fill="var(--sun)" stroke="var(--line)" stroke-width="4" /><text x=${x} y=${y + 8} text-anchor="middle" class="pnum">H</text></g>`; })()}
        ${pts.map((s, i) => { const [x, y] = s.px; return html`<a key=${i} href=${mapsQ({ ...s.p, q: placeQ(s.p) })} target="_blank" rel="noopener">
          <title>${`${DN[s.d]} · ${s.n}${s.sub} · ${m2t(s.start)} ${s.p.n}`}</title>
          <circle cx=${x} cy=${y} r="21" fill=${DAYCOL[s.d]} stroke="var(--line)" stroke-width="4" /><text x=${x} y=${y + 8} text-anchor="middle" class="pnum light">${s.n}${s.sub}</text></a>`; })}
      </svg>
      <p class="hint" style=${{ margin: '8px 4px 0' }}>Pins sit in the right neighbourhood but not on the exact door. Tap one to open the real place in Google Maps. H is ${AREAS.hotel[0]}.</p>
    </div>`}
    ${days.map(d => { const st = stopsOf(sims, d); return html`<section key=${d} class="maplist">
      <div class="mlhead"><h3><span class="dot big" style=${{ background: DAYCOL[d] }}></span>${DN[d]}</h3>
        <div class="mini">${st.length ? routeUrls(d).map(r => html`<a key=${r.label} class="btn sm sun" href=${r.url} target="_blank" rel="noopener">Route in Google Maps${routeUrls(d).length > 1 ? ' · ' + r.label : ''} ↗</a>`) : null}</div></div>
      ${!st.length && html`<div class="fb">Nothing planned this day yet.</div>`}
      <ol>${st.map((x, i) => html`<li key=${i}><span class="num" style=${{ background: DAYCOL[d] }}>${x.n}${x.sub}</span>
        <div><b>${x.p.n}</b><div class="fb">${m2t(x.start)}–${m2t(x.end)} · ${nearName(x.p.a)}${x.who ? ' · ' + x.who.join(', ') : ''}</div></div>
        <${MapBtn} a=${{ ...x.p, q: placeQ(x.p) }} label="Map" /></li>`)}</ol>
    </section>`; })}
    <section class="maplist">
      <h3>Keep it as a Google map</h3>
      <p class="fb">Google My Maps turns these files into a real Google map: every stop pinned at its spot and numbered in visit order, in its day’s colour, with the time, booking tip and plan B when you tap it. One file per day becomes one layer, so you can switch days on and off.</p>
      <div class="mini">${DAYS.map(d => html`<button key=${d} class="btn sm" onClick=${() => download([d])}>${DN[d]} map file</button>`)}<button class="btn sm" onClick=${() => download(DAYS)}>All days in one file</button></div>
      <ol class="steps"><li>Download the three day files (on a computer is easiest).</li>
        <li>Open <a href="https://www.google.com/maps/d/" target="_blank" rel="noopener">Google My Maps</a>, tap <b>Create a new map</b> and name it “Tokyo”.</li>
        <li>In the first layer tap <b>Import</b> and choose the Mon 28 file. Then <b>Add layer</b> → Import Tue 29, and again for Wed 30.${mapFile === 'csv' ? html` When asked, tick <b>Latitude</b> and <b>Longitude</b> for the position, and <b>Label</b> for the title.` : null}</li>
        <li>On your phone, open the Google Maps app → <b>Saved</b> → <b>Maps</b> → Tokyo. Tap the layers button to show one day at a time.</li>
        <li>Share it with the family from My Maps (<b>Share</b>) so everyone has it on their phone.</li></ol>
      <p class="hint" style=${{ margin: 0 }}>Re-download and re-import if you change the plan: the map is a snapshot.</p>
    </section>
  </div>`;
}

// Everything that shapes the plan, as one block of text to paste to Claude for a check.
function ExportBox({ S, onClose }) {
  const data = { v: 1, picks: S.picks, custom: S.custom, starts: S.starts, trav: S.trav, hotel: S.hotel, plan: S.plan ? { days: S.plan.days, manual: !!S.plan.manual } : null };
  const text = 'JTRIP-PICKS ' + JSON.stringify(data);
  const [msg, setMsg] = useState('');
  const copy = async () => { try { await navigator.clipboard.writeText(text); setMsg('Copied. Paste it into your chat with Claude.'); } catch (e) { setMsg('Copy was blocked here: tap in the box, select all, and copy.'); } };
  return html`<div class="banner info" style=${{ display: 'grid', gap: '8px' }}>
    <b>Your picks, pins, own places and plan</b>
    <textarea class="txt" readonly rows="4" style=${{ fontSize: '12px' }} onFocus=${e => e.target.select()} value=${text}></textarea>
    <div class="mini"><button class="btn sm red" onClick=${copy}>Copy</button><button class="btn sm" onClick=${onClose}>Close</button>${msg && html`<span class="hint" style=${{ margin: 0 }}>${msg}</span>`}</div>
  </div>`;
}

function HotelCard({ S, setS }) {
  const h = S.hotel || HOTEL0;
  const [open, setOpen] = useState(false);
  const set = patch => setS(s => ({ ...s, hotel: { ...(s.hotel || HOTEL0), ...patch } }));
  const areaOpts = Object.entries(AREAS).filter(([k]) => k !== 'hotel' && !AREAS[k][4]);
  return html`<div class="banner info" style=${{ alignItems: 'center' }}>
    <div style=${{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}><span class="k">Our hotel:</span><b>${h.name}</b><span class="fb">${(AREAS[h.a] || ['Tokyo'])[0]}</span></div>
    <div class="mini" style=${{ marginTop: 0 }}><${MapBtn} a=${{ n: h.name, a: h.a, q: h.q || h.name }} label="Map" /><button class="btn sm" onClick=${() => setOpen(!open)}>${open ? 'Done' : 'Change'}</button></div>
    ${open && html`<div class="fgrid" style=${{ flexBasis: '100%' }}>
      <label>Hotel name<input id="hotelname" value=${h.name} onInput=${e => set({ name: e.target.value, q: e.target.value })} /></label>
      <label>Neighbourhood<select id="hotelarea" value=${h.a} onChange=${e => { const A = AREAS[e.target.value]; set({ a: e.target.value, lat: A[1], lng: A[2] }); }}>
        ${areaOpts.map(([k, v]) => html`<option key=${k} value=${k}>${v[0]}</option>`)}</select></label>
      <p class="hint full" style=${{ margin: 0 }}>The plan starts and ends here each day, and travel times are worked out from here. Picking a neighbourhood places the hotel at its centre.</p>
    </div>`}
  </div>`;
}

function WxRefresh({ setS, setToast, asof }) {
  const [sample, setSample] = useState(null); const [busy, setBusy] = useState(false);
  useEffect(() => { let on = true; (async () => { try { const s = await window.claude?.use?.('sample'); if (on && s) { const l = await s.limits().catch(() => null); if (l?.webSearch) setSample(() => s); } } catch (e) {} })(); return () => { on = false; }; }, []);
  if (!sample) return html`<span class="hint" style=${{ margin: 0 }}>Forecast as of ${asof}</span>`;
  const go = async () => {
    setBusy(true);
    try {
      const r = await sample.json(`Look up the latest weather forecast for central Tokyo, Japan for 28, 29 and 30 December 2026. Return ONLY JSON: {"28": {"cond": "short condition, e.g. Sunny or Light rain", "hi": high °C integer, "lo": low °C integer, "rain": chance of precipitation % integer, "cloud": cloud cover % integer, "wind": max wind km/h integer, "note": "one short line on what it means for sightseeing"}, "29": {...}, "30": {...}}.`, { webSearch: true, modelTier: 'default' });
      if (!(r && DAYS.every(d => r[d] && Number.isFinite(+r[d].hi)))) throw new Error('bad');
      const w = { asof: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) };
      for (const d of DAYS) { const x = r[d]; w[d] = { cond: String(x.cond || '').slice(0, 40), hi: Math.round(+x.hi), lo: Math.round(+x.lo || 0), rain: Math.round(+x.rain || 0), cloud: Math.round(+x.cloud || 0), wind: Math.round(+x.wind || 0), note: String(x.note || '').slice(0, 120) }; }
      setS(s => ({ ...s, weather: w })); setToast('Forecast updated, the plan adjusts to it');
    } catch (e) { setToast(keyErr(e) || (e?.code === 'rate_limited' ? 'Claude is busy, try again shortly' : 'Couldn’t refresh the forecast')); }
    finally { setBusy(false); }
  };
  return html`<button class="btn sm" disabled=${busy} onClick=${go}>${busy ? html`<span class="spin"></span> Checking` : `Refresh weather (${asof})`}</button>`;
}

/* ---------------- BOOK NOW ---------------- */
// ---------- PDF booklet: the whole plan with alternatives and how to get to each stop ----------
function Booklet({ S, ACT, C, sims, setToast }) {
  const ref = useRef(null); const [busy, setBusy] = useState(false);
  const pdf = async () => { setBusy(true); try { const blob = await bookletPdf(ref.current); await saveFile('Tokyo plan 28-30 Dec.pdf', blob, setToast); } catch (e) { setToast('Couldn’t make the PDF: ' + (e?.message || 'error')); } setBusy(false); };
  if (!sims || !S.plan) return html`<div class="empty">Drawing the route…</div>`;
  const H = { lat: C.A.hotel.lat, lng: C.A.hotel.lng, name: AREAS.hotel[0] };
  const at = (p, fromArea) => { const a = p.craving ? fromArea : p.a; const A = C.A[a] || C.A.hotel; return { lat: p.lat || A.lat, lng: p.lng || A.lng }; };
  const startOf = d => (S.plan.starts && S.plan.starts[d]) ?? S.starts[d];
  const dayUnits = Object.fromEntries(DAYS.map(d => [d, sims[d].rows.map(r => r.u)]));
  const mood = P.swapOptions(C, dayUnits, Object.fromEntries(DAYS.map(d => [d, startOf(d)])));
  const nm = {}; for (const d of DAYS) for (const u of dayUnits[d]) if (!u.ph) nm[u.key] = u.parts.map(p => p.n).join(' + ');
  const nearFood = (area, slot, n = 3) => Object.values(ACT).filter(a => a.c === 'food' && !a.fl && (a.m || '').includes(slot) && !S.picks[a.id]).map(a => [a, C.dist(area, a.a)]).filter(x => x[1] < 2).sort((x, y) => x[1] - y[1]).slice(0, n).map(x => x[0].n);
  const how = (from, to) => { const r = Transit.route(from, to); return r ? Transit.describe(r) : ''; };
  const dirUrl = (fromQ, toQ) => `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(fromQ)}&destination=${encodeURIComponent(toQ)}&travelmode=transit`;
  const uns = (S.plan.uns || []).filter(x => x.key);
  const unitByKey = {}; for (const d of DAYS) for (const u of dayUnits[d]) unitByKey[u.key] = u;
  const booking = Object.keys(S.picks).map(k => ACT[k]).filter(a => a && (a.ls || /book|ticket|reserv|wristband|cancellation/i.test(a.b || '')));
  return html`<div class="booklet" ref=${ref}>
    <div class="noprint banner info" style=${{ marginBottom: '14px' }}><span>Your whole plan as a PDF: times, how to get to each stop, alternatives and booking tips. Links stay clickable.</span>
      <div class="mini"><button class="btn sm red" disabled=${busy} onClick=${pdf}>${busy ? 'Making the PDF…' : 'Download PDF'}</button>${window.__standalone ? html`<button class="btn sm" onClick=${() => window.print()}>Print</button>` : null}</div></div>
    ${window.__imported ? html`<p class="noprint hint" style=${{ marginTop: '-6px' }}>Loaded your plan from claude.ai. It’s also saved in this browser now.</p>` : null}
    <h1 class="bk-title">Tokyo · 28–30 December 2026</h1>
    <p class="bk-sub">${S.trav.join(', ')} · staying at ${AREAS.hotel[0]} · Fly in PUS→NRT Mon 28 (lands 11:35) · Fly out NRT→PUS Wed 30, 19:40</p>
    ${DAYS.map(d => { const sim = sims[d]; const wx = S.weather?.[d]; let prev = H, prevQ = AREAS.hotel[0] + ' Tokyo', prevArea = 'hotel'; return html`<section key=${d} class="bk-day" data-day=${d}>
      <h2><span class="dot big" style=${{ background: DAYCOL[d] }}></span>${DN[d]} ${wx ? html`<small> · ${wx.cond}, ${wx.hi}°/${wx.lo}°, rain ${wx.rain}%</small>` : null}</h2>
      ${d === 28 ? html`<div class="bk-fixed">11:35 Land at Narita. Narita Express or Skyliner to Shibuya (about 2.5 h with immigration). Drop bags at ${AREAS.hotel[0]}.</div>` : html`<div class="bk-fixed">${m2t(startOf(d))} Head out from ${AREAS.hotel[0]}.</div>`}
      ${sim.rows.map((r, i) => { const u = r.u;
        if (u.ph) { const ideas = nearFood(r.from, u.ph); return html`<div key=${i} class="bk-stop meal"><div class="bk-time">${m2t(r.start)}</div><div>
          <b>${u.quick ? 'Quick ' + P.MEALNAME[u.ph].toLowerCase() : P.MEALNAME[u.ph]} near ${nearName(r.from)}</b>${ideas.length ? html`<div>Ideas nearby: ${ideas.join(' · ')}</div>` : null}
          <div><a href=${mapsQ({ n: 'food', q: `${P.MEALNAME[u.ph].toLowerCase()} near ${nearQ(r.from)}` })}>Search food nearby on Google Maps</a></div></div></div>`; }
        const parts = u.parts; const p0 = parts[0]; const to = at(p0, r.from); const toQ = placeQ(p0.craving ? { ...p0, q: `${p0.craving} near ${nearQ(r.from)}` } : p0);
        const go = how(prev, to); const fromQ = prevQ; prev = to; prevQ = toQ;
        const alts = [...(p0.sw || []).map(id => ACT[id]?.n).filter(Boolean)];
        const trades = (mood[u.key] || []).slice(0, 3).map(o => `${nm[o.with]}${o.d !== o.e ? ' (' + DN[o.e] + ')' : ''}`);
        const st = Transit.nearest(to.lat, to.lng, 1)[0];
        return html`<div key=${i} class="bk-stop">
          <div class="bk-time">${m2t(r.start)}<br /><small>to ${m2t(r.end)}</small></div>
          <div>
            <div class="bk-go">Getting there: ${go || 'Walk'} · <a href=${dirUrl(fromQ, toQ)}>Directions</a></div>
            <b class="bk-name">${parts.map(p => p.n).join('  |  ')}</b> ${u.must ? html`<span class="bk-tag">Must</span>` : null}${u.pin ? html`<span class="bk-tag">Pinned</span>` : null}
            <div>${(AREAS[p0.a] || [''])[0]}${p0.s ? ' · ' + p0.s : ''}${st ? ` · nearest station ${st.name} (${st.lines.slice(0, 3).join(', ')})` : ''}</div>
            ${u.whoParts ? html`<div>Split up: ${parts.map((p, j) => `${u.whoParts[j].join(', ')} → ${p.n}`).join('; ')}</div>` : u.who ? html`<div>Who: ${u.who.join(', ')}</div>` : null}
            ${r.status !== 'o' ? html`<div class="bk-warn">${r.status === 'u' ? 'Year-end hours unconfirmed: check before going.' : 'Likely open: confirm the day before.'}</div>` : null}
            ${r.conf.map((c, j) => html`<div key=${j} class="bk-warn">${c}</div>`)}
            ${p0.b ? html`<div>Booking / queue: ${p0.b}</div>` : null}
            ${p0.note ? html`<div>Note: ${p0.note}</div>` : null}
            ${alts.length ? html`<div>Alternatives: ${alts.join(' · ')}</div>` : null}
            ${p0.fb ? html`<div>Plan B if shut or queue too long: ${p0.fb}</div>` : null}
            ${trades.length ? html`<div>Not feeling it? Can trade places with: ${trades.join(' · ')}</div>` : null}
            <div><a href=${mapsQ({ ...p0, q: toQ })}>Open in Google Maps</a></div>
          </div></div>`; })}
      ${d === 30 ? html`<div class="bk-fixed">Back to the hotel: ${how(prev, H) || 'walk'}. Leave by 16:00 for Narita (Narita Express about 80 min, at NRT by 17:40). Tax-free customs kiosk before check-in.</div>`
        : html`<div class="bk-fixed">Back to ${AREAS.hotel[0]}: ${how(prev, H) || 'walk'}. About ${m2t(sim.end + sim.back)}.</div>`}
    </section>`; })}
    ${uns.length ? html`<section class="bk-day"><h2>Didn’t fit</h2>${uns.map(x => html`<div key=${x.key}>• ${(ACT[x.key] || unitByKey[x.key]?.parts?.[0] || { n: x.key }).n}: ${x.reason}</div>`)}</section>` : null}
    ${booking.length ? html`<section class="bk-day"><h2>Book ahead</h2>${booking.map(a => html`<div key=${a.id}>• <b>${a.n}</b>: ${a.b}</div>`)}</section>` : null}
    <p class="bk-foot">Directions are suggestions from the main lines at each station, not timetables: tap Directions for live times. Made with the family trip planner.</p>
  </div>`;
}

function BookView({ S, ACT }) {
  const picked = Object.keys(S.picks).map(k => ACT[k]).filter(Boolean);
  const urgent = picked.filter(a => a.ls || /book|ticket|reserv|wristband|cancellation/i.test(a.b || ''));
  const check = picked.filter(a => !urgent.includes(a) && /[ul]/.test(a.y || ''));
  return html`
  <div class="sectionhead"><h2>Book now, check later</h2></div>
  ${!urgent.length && !check.length && html`<div class="empty">Nothing to book yet. Your picks are all walk-in.</div>`}
  ${urgent.length ? html`<h3 style=${{ fontSize: '22px', margin: '6px 0 10px' }}>Book today (you land in two days!)</h3>
    <div class="book">${urgent.map(a => html`<div key=${a.id} class="bk"><${Icon} c=${a.c} /><div><b>${a.n}</b>${a.ls ? html` <span class="pill red">Long shot</span>` : ''}<div style=${{ fontSize: '15px' }}>${a.b}</div><div style=${{ marginTop: '6px' }}><${MapBtn} a=${a} /></div></div></div>`)}</div>` : null}
  ${check.length ? html`<h3 style=${{ fontSize: '22px', margin: '22px 0 10px' }}>Double-check opening hours on the 27th</h3>
    <div class="book">${check.map(a => html`<div key=${a.id} class="bk"><${Icon} c=${a.c} /><div style=${{ display: 'grid', gap: '6px' }}><b>${a.n}</b><${YE} a=${a} /><div class="fb">${a.note || 'Check Google Maps or Instagram, or call. Japanese year-end hours are rarely posted online.'}</div><div><${MapBtn} a=${a} label="Check hours on Google Maps" /></div></div></div>`)}</div>` : null}
  <div class="facts">
    <div class="fact"><h3>Tax-free is now a refund</h3><p>Since 1 Nov 2026 you pay full price including tax and get it back after the customs kiosk at Narita, before check-in. You need ¥5,000+ per store per day and your passport, and every item from that purchase has to be with you. Keep watches in hand luggage.</p></div>
    <div class="fact"><h3>Closed during the trip</h3><p>Imperial Palace East Gardens (28 Dec–3 Jan), Shinjuku Gyoen from the 29th, the Ueno national museums, Seiko Museum Ginza. Shibuya’s blue-cave lights ended on the 27th.</p></div>
    <div class="fact"><h3>Comiket crowds 29–31</h3><p>Comiket fills Tokyo Big Sight, so trains to Odaiba and teamLab Planets will be packed on the 29th and 30th. The planner puts that side of the bay on the 28th where it can.</p></div>
    <div class="fact"><h3>Six is a big group</h3><p>Tiny counters, Golden Gai and yokocho stalls seat 5–8 in total. Split 3+3, or book places that take groups like Yakiniku Champion, Imahan or Kyubey.</p></div>
    <div class="fact"><h3>Sunset is about 16:30</h3><p>Shibuya Sky sunset slots (about 15:40–16:40) sell out first. Book one, then pin the time here.</p></div>
    <div class="fact"><h3>Bring cash for vintage</h3><p>Koenji and Shimokitazawa shops are often cash-only and open around 12–13:00.</p></div>
  </div>`;
}

function start(data) {
  let boot = data && data.picks ? data : load();
  const m = location.hash.match(/^#(\w+)&s=([\w-]+)/);
  if (m) { const got = unpackState(m[2]); if (got && got.picks) { boot = { ...(boot || {}), ...got }; window.__imported = true; } try { history.replaceState(null, '', '#' + m[1]); } catch (e) {} }
  if (!boot || !boot.picks) boot = fresh();
  boot.custom = (boot.custom || []).map(fixCraving);
  const f = fresh();
  boot = { ...f, ...boot, hotel: boot.hotel && boot.hotel.name && boot.hotel.lat !== 35.6617 ? boot.hotel : { ...HOTEL0 }, weather: boot.weather && boot.weather[28] ? boot.weather : WEATHER0, people: { ...f.people, ...(boot.people || {}) }, trav: boot.trav || TRAV0, starts: { ...START0, ...(boot.starts || {}) }, custom: boot.custom || [] };
  ReactDOM.createRoot(document.getElementById('root')).render(html`<${App} boot=${boot} />`);
}
const hot = window.claude?.hot;
if (hot?.ready) hot.ready(d => start(d)); else start(hot?.data ?? null);
}
