// Simple "how to get there" helper: walk if close, else nearest stations and a line (direct or one change).
// Estimates only: it knows which lines stop where, not timetables or exits.
(function (root) {
  const S = () => root.STATIONS || {};
  const R = Math.PI / 180;
  const km = (a, b, c, d) => { const x = Math.sin((c - a) * R / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin((d - b) * R / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  const walkMin = k => Math.max(1, Math.round(k * 1.3 * 12.5));          // 1.3 × straight line at ~4.8 km/h
  const rideMin = k => Math.round(2 + k * 1.9);
  function nearest(lat, lng, n = 3, maxKm = 1.6) {
    return Object.entries(S()).map(([name, [la, lo, lines]]) => ({ name, lat: la, lng: lo, lines, km: km(lat, lng, la, lo) }))
      .sort((a, b) => a.km - b.km).filter((x, i) => i === 0 || x.km <= maxKm).slice(0, n);
  }
  function route(a, b) {
    if (!a || !b) return null;
    const direct = km(a.lat, a.lng, b.lat, b.lng);
    const walk = { walk: true, min: walkMin(direct) };
    if (direct < 1.1) return walk;
    const As = nearest(a.lat, a.lng), Bs = nearest(b.lat, b.lng); let best = null;
    const consider = o => { if (!best || o.min < best.min) best = o; };
    for (const x of As) for (const y of Bs) {
      if (x.name === y.name) continue;
      const wa = walkMin(x.km), wb = walkMin(y.km), legKm = km(x.lat, x.lng, y.lat, y.lng);
      const shared = x.lines.filter(l => y.lines.includes(l));
      if (shared.length) consider({ from: x, to: y, line: shared[0], alt: shared.slice(1, 3), wa, wb, min: wa + wb + rideMin(legKm) + 4 });
      else for (const [tn, [tla, tlo, tl]] of Object.entries(S())) {
        const l1 = x.lines.find(l => tl.includes(l)), l2 = y.lines.find(l => tl.includes(l)); if (!l1 || !l2 || tn === x.name || tn === y.name) continue;
        const k1 = km(x.lat, x.lng, tla, tlo), k2 = km(tla, tlo, y.lat, y.lng);
        if (k1 + k2 > legKm * 1.8 + 2) continue;
        consider({ from: x, to: y, line: l1, change: { at: tn, line: l2 }, wa, wb, min: wa + wb + rideMin(k1) + rideMin(k2) + 10 });
      }
    }
    if (!best) return walk;
    return walk.min <= best.min + 3 && walk.min <= 25 ? walk : best;
  }
  function describe(r) {
    if (!r) return '';
    if (r.walk) return `Walk about ${r.min} min`;
    const s = `Walk ${r.wa} min to ${r.from.name} Sta. → ${r.line}${r.change ? ` → change at ${r.change.at} to ${r.change.line}` : ''} → ${r.to.name} Sta., then walk ${r.wb} min`;
    return s + ` (about ${r.min} min door to door)`;
  }
  const api = { nearest, route, describe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Transit = api;
})(typeof window !== 'undefined' ? window : globalThis);
