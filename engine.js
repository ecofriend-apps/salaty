/* Pure prayer logic: no DOM, testable in Node. */
(function (root) {
  const A = typeof module !== 'undefined' ? require('./adhan.js') : root.adhan;
  const IDS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const METHODS = ['Egyptian', 'MuslimWorldLeague', 'UmmAlQura', 'Karachi', 'Dubai', 'Kuwait', 'Qatar', 'MoonsightingCommittee', 'NorthAmerica', 'Singapore', 'Turkey', 'Tehran'];
  const BY_COUNTRY = { EG: 'Egyptian', SA: 'UmmAlQura', KW: 'Kuwait', QA: 'Qatar', AE: 'Dubai', US: 'NorthAmerica', CA: 'NorthAmerica', TR: 'Turkey', IR: 'Tehran', PK: 'Karachi', IN: 'Karachi', BD: 'Karachi', AF: 'Karachi', SG: 'Singapore', MY: 'Singapore', ID: 'Singapore', SD: 'Egyptian', LY: 'Egyptian', SY: 'Egyptian', LB: 'Egyptian' };
  const pad = n => String(n).padStart(2, '0');
  function dayKey(date, tz) {
    const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(date).forEach(x => p[x.type] = x.value);
    return p.year + '-' + pad(p.month) + '-' + pad(p.day);
  }
  function addDays(key, n) { const d = new Date(key + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function weekday(key) { return new Date(key + 'T12:00:00Z').getUTCDay(); }
  function hijri(key, offset) {
    const p = {}; new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date(addDays(key, offset || 0) + 'T12:00:00Z')).forEach(x => p[x.type] = x.value);
    return { d: +p.day, m: +p.month, y: parseInt(p.year || p.relatedYear, 10) };
  }
  /* cfg: {lat,lng,method,madhab,adjust:{},hijriOffset} -> times of the civil day `key` */
  function times(cfg, key) {
    const [y, m, d] = key.split('-').map(Number), c = new A.Coordinates(cfg.lat, cfg.lng);
    const p = A.CalculationMethod[cfg.method || 'Egyptian']();
    p.madhab = cfg.madhab === 'hanafi' ? A.Madhab.Hanafi : A.Madhab.Shafi;
    p.highLatitudeRule = A.HighLatitudeRule.recommended(c);
    p.polarCircleResolution = A.PolarCircleResolution.AqrabBalad;
    Object.assign(p.adjustments, cfg.adjust || {});
    const t = new A.PrayerTimes(c, new Date(y, m - 1, d), p);
    const out = { fajr: t.fajr, sunrise: t.sunrise, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
    if (cfg.method === 'UmmAlQura' && hijri(key, cfg.hijriOffset).m === 9) out.isha = new Date(+out.isha + 30 * 60000);
    return out;
  }
  /* end of each prayer's own time */
  function ends(cfg, key) {
    const t = times(cfg, key);
    return { fajr: t.sunrise, dhuhr: t.asr, asr: t.maghrib, maghrib: t.isha, isha: times(cfg, addDays(key, 1)).fajr };
  }
  /* Prayers that started, are not marked, and were due after `since` (yesterday and today). */
  function pending(cfg, log, now, since) {
    const today = dayKey(now, cfg.tz), out = [];
    [addDays(today, -1), today].forEach(k => {
      const t = times(cfg, k), e = ends(cfg, k);
      IDS.forEach(id => { if (t[id] <= now && +e[id] > since && !((log[k] || {})[id])) out.push({ key: k, id, at: t[id], end: e[id], late: now >= e[id] }); });
    });
    return out;
  }
  /* Repeat reminder number due now (0 = none yet). The first alert is at prayer time itself. */
  function repeatNo(item, now, every, max) {
    const n = Math.floor((now - item.at) / (every * 60000));
    return max > 0 ? Math.min(n, max) : n;
  }
  function next(cfg, now) {
    const today = dayKey(now, cfg.tz);
    for (const k of [addDays(today, -1), today, addDays(today, 1), addDays(today, 2)]) { const t = times(cfg, k); for (const id of IDS) if (t[id] > now) return { key: k, id, at: t[id] }; }
    return null;
  }
  /* log[key][id] = {s:'ok'|'late'|'missed', qd:true when made up} */
  function stats(log, today, excused) {
    excused = excused || {};
    let ok = 0, done = 0, qada = 0, madeUp = 0;
    Object.values(log).forEach(day => IDS.forEach(id => { const r = day[id]; if (!r) return; if (r.s === 'missed') { if (r.qd) madeUp++; else qada++; } else { done++; if (r.s === 'ok') ok++; } }));
    const full = k => IDS.every(id => log[k] && log[k][id] && log[k][id].s !== 'missed');
    let streak = 0, k = full(today) ? today : addDays(today, -1);
    while (full(k) || excused[k]) { if (full(k)) streak++; k = addDays(k, -1); }
    return { ok, done, qada, madeUp, streak, points: ok * 10 + (done - ok) * 6 + madeUp * 5 };
  }
  const qibla = (lat, lng) => A.Qibla(new A.Coordinates(lat, lng));
  const E = { IDS, METHODS, BY_COUNTRY, dayKey, addDays, weekday, hijri, times, ends, pending, repeatNo, next, stats, qibla };
  if (typeof module !== 'undefined') module.exports = E; else root.Engine = E;
})(this);
