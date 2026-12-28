(function () {
  'use strict';
  const E = window.Engine, KEY = 'prayer.v1';
  const DEF = { loc: null, method: 'Egyptian', madhab: 'shafi', adjust: {}, hijriOffset: 0, lang: 'auto', theme: 'auto', name: '', before: 10, every: 15, max: 0, suhoorMin: 60, volume: 'loud', tones: { fajr: 'beep', dhuhr: 'beep', asr: 'beep', maghrib: 'beep', isha: 'beep' }, remind: 'beep', log: {}, sunnah: { r: false, w: false, d: false }, sdone: {}, adh: {}, travel: false, excuse: false, excused: {}, big: false, endWarn: 20, pin: '', wird: {}, wirdGoal: 2, onboarded: false, fired: {}, snooze: 0, since: Date.now(), extraQada: 0 };
  let S = Object.assign({}, DEF);
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const MODES = ['abdelbasit', 'toubar', 'makkah1', 'makkah2', 'madinah1', 'madinah2', 'beep', 'vibrate', 'silent'];
  Object.keys(S.tones).forEach(k => { if (!MODES.includes(S.tones[k])) S.tones[k] = 'beep'; });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const ui = { tab: 'today', q: '', toast: '', config: null, heading: null, confirm: false, count: {} };
/* sound: adhan files, beep, vibration (file storage reused from hodooa) */
  const ADHANS = ['abdelbasit', 'toubar', 'makkah1', 'makkah2', 'madinah1', 'madinah2'];
  let ac = null, curAud = null;
  function audio() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (ac && ac.state === 'suspended') ac.resume(); return ac; }
  const level = () => ({ normal: 0.4, loud: 0.7, max: 1 })[S.volume || 'loud'];
  function beep() { const a = audio(); if (!a) return; [0, 0.3].forEach(d => { const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + 0.02 + d; o.frequency.value = 880; g.gain.setValueAtTime(level(), t); g.gain.setValueAtTime(0.0001, t + 0.18); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.2); }); }
  const vibrate = () => { try { if (navigator.vibrate) navigator.vibrate([400, 200, 400]); } catch (e) {} };
  const audMem = {}, audUrl = {};
  function idb() { return new Promise((res, rej) => { try { const r = indexedDB.open('prayer-audio', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }); }
  function audPut(id, blob) { audMem[id] = blob; return idb().then(d => new Promise((res, rej) => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').put(blob, id); t.oncomplete = res; t.onerror = () => rej(t.error); })).catch(() => {}); }
  function audGet(id) { return audMem[id] ? Promise.resolve(audMem[id]) : idb().then(d => new Promise(res => { const q = d.transaction('f').objectStore('f').get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); })).catch(() => null); }
  function audDel(id) { delete audMem[id]; if (audUrl[id]) { URL.revokeObjectURL(audUrl[id]); delete audUrl[id]; } return idb().then(d => { d.transaction('f', 'readwrite').objectStore('f').delete(id); }).catch(() => {}); }
  function audLoad(id) { if (audUrl[id]) return Promise.resolve(audUrl[id]); return audGet(id).then(b => { if (b) audUrl[id] = URL.createObjectURL(b); return audUrl[id] || null; }); }
  function stopSound() { if (curAud) { curAud.pause(); curAud = null; return true; } return false; }
  /* order: file chosen on this phone, else adhan/<id>.mp3 published with the app */
  function playAdhan(id) {
    stopSound(); const me = curAud = new Audio(); me.volume = level();
    const fail = () => { if (curAud !== me) return; curAud = null; beep(); toast(t('noFile')); };
    me.onended = () => { if (curAud === me) { curAud = null; render(); } };
    const start = u => { me.src = u; me.play().then(render).catch(fail); };
    if (audUrl[id]) start(audUrl[id]); else audLoad(id).then(u => { if (curAud === me) start(u || 'adhan/' + id + '.mp3'); });
  }
  /* mode: an adhan id, 'beep', 'vibrate' or 'silent' */
  function playTone(mode) {
    if (mode === 'silent') return;
    vibrate();
    if (mode === 'beep') beep(); else if (ADHANS.includes(mode)) playAdhan(mode);
  }
  const LANGS = [['ar', 'العربية'], ['en', 'English'], ['fr', 'Français'], ['es', 'Español'], ['tr', 'Türkçe'], ['id', 'Bahasa Indonesia'], ['ur', 'اردو']];
  const lang = () => { if (S.lang !== 'auto') return S.lang; const n = (navigator.language || 'en').slice(0, 2).toLowerCase(); return LANGS.some(l => l[0] === n) ? n : n === 'in' ? 'id' : 'en'; };
  const t = k => { const l = lang(); return l === 'ar' ? (I18N[k] || [k, k])[0] : (I18N_X[l] && I18N_X[l][k]) || (I18N[k] || [k, k])[1]; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cfg = () => ({ lat: S.loc.lat, lng: S.loc.lng, tz: S.loc.tz, method: S.method, madhab: S.madhab, adjust: S.adjust, hijriOffset: S.hijriOffset });
  const fmt = d => isNaN(+d) ? '—' : new Intl.DateTimeFormat(({ ar: 'ar-EG', en: 'en-US', fr: 'fr-FR', es: 'es-ES', tr: 'tr-TR', id: 'id-ID', ur: 'ur-PK' })[lang()] + '-u-nu-latn', { timeZone: S.loc.tz, hour: 'numeric', minute: '2-digit' }).format(d);
  const dur = ms => { const m = Math.max(0, Math.ceil(ms / 60000)); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
  const pname = (id, key) => t(id === 'dhuhr' && E.weekday(key) === 5 ? 'jumuah' : id);
  const appName = () => t('app');
  const isRamadan = key => E.hijri(key, S.hijriOffset).m === 9;
  const btn = (a, label, v, cls) => '<button data-a="' + a + '" data-v="' + esc(v || '') + '" class="' + (cls || '') + '">' + label + '</button>';
  const opts = (list, sel) => list.map(o => '<option value="' + o[0] + '"' + (String(o[0]) === String(sel) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('');
  const field = (label, k, type) => '<label class="f">' + label + '<input type="' + (type || 'number') + '" id="f-' + k + '" data-f="' + k + '" value="' + esc(get(k) == null ? '' : get(k)) + '"></label>';
  const select = (label, k, list) => '<label class="f">' + label + '<select id="f-' + k + '" data-f="' + k + '">' + opts(list, get(k)) + '</select></label>';
  const get = k => k.split('.').reduce((o, p) => o && o[p], S);
  const set = (k, v) => { const a = k.split('.'), last = a.pop(); a.reduce((o, p) => o[p] = o[p] || {}, S)[last] = v; };
  function toast(m) { ui.toast = m; render(); clearTimeout(toast.h); toast.h = setTimeout(() => { ui.toast = ''; render(); }, 4000); }

  /* ---------- location ---------- */
  const cityLabel = c => (lang() === 'ar' && c[6] ? c[6] : c[0]) + ' · ' + c[1];
  function results() {
    const q = ui.q.trim().toLowerCase();
    const list = q ? CITIES.map((c, i) => [c, i]).filter(x => x[0][0].toLowerCase().includes(q) || x[0][6].includes(ui.q.trim()) || x[0][1].toLowerCase().startsWith(q)).slice(0, 12)
      : ['Cairo', 'Alexandria', 'Mecca', 'Riyadh', 'Kuwait City', 'Dubai', 'London'].map(n => CITIES.findIndex(c => c[0] === n)).filter(i => i >= 0).map(i => [CITIES[i], i]);
    return list.map(x => btn('city', esc(cityLabel(x[0])), x[1])).join('');
  }
  function zones() { try { return Intl.supportedValuesOf('timeZone'); } catch (e) { return [Intl.DateTimeFormat().resolvedOptions().timeZone]; } }
  function setLoc(loc, iso) { S.loc = loc; if (iso !== undefined) S.method = E.BY_COUNTRY[iso] || 'MuslimWorldLeague'; S.since = Date.now(); S.fired = {}; ui.config = null; save(); render(); }
  const locationView = () => '<div class="card"><h2>' + t('where') + '</h2><input id="q" type="text" placeholder="' + t('search') + '" value="' + esc(ui.q) + '"><div id="res" class="row">' + results() + '</div>' + btn('gps', t('gps'), '', 'primary') +
    '<details><summary>' + t('manual') + '</summary><div class="card"><label class="f">' + t('lat') + '<input id="mlat" type="number" step="any"></label><label class="f">' + t('lng') + '<input id="mlng" type="number" step="any"></label><label class="f">' + t('zone') + '<select id="mtz">' + opts(zones().map(z => [z, z]), Intl.DateTimeFormat().resolvedOptions().timeZone) + '</select></label>' + btn('manual', t('save')) + '</div></details></div>';

  /* ---------- first run ---------- */
  function welcomeView() {
    if (ui.step !== 'intro') return '<div class="card hero"><img src="icon-192.png" alt="" width="84" height="84"><h2>اختار اللغة<br><span dir="ltr">Choose your language</span></h2>' + LANGS.map(l => btn('setlang', l[1], l[0], 'primary')).join('') + btn('setlang', 'لغة الموبايل · Phone language', 'auto') + '</div>';
    return '<div class="card hero"><h2>' + t('introQ') + '</h2><p>' + t('introP') + '</p></div>' + ['i1', 'i2', 'i3'].map(k => '<div class="card">' + t(k) + '</div>').join('') + btn('start', t('start'), '', 'primary') + btn('backlang', t('back'));
  }
  function askCard(now) {
    if (S.excuse) return '<div class="card">' + t('excuseNote') + '</div>';
    const p = E.pending(cfg(), S.log, now, S.since).pop(); if (!p) return '';
    const v = p.key + '|' + p.id;
    return '<div class="card ask"><h2>' + t('did').replace('{p}', pname(p.id, p.key)) + '</h2>' + (p.late ? '<span class="small">' + t('st_over') + '</span>' : '<span class="small">' + t('left') + ' <b class="num">' + dur(p.end - now) + '</b></span>') +
      '<div class="row">' + btn('prayed', t('prayed'), v, 'primary') + btn('missed', t('missed'), v) + btn('snooze', t('snooze'), '10') + btn('snooze', t('snooze30'), '30') + '</div></div>';
  }

  /* ---------- today ---------- */
  function status(key, id, now, tm, end) {
    const r = (S.log[key] || {})[id];
    if (r) return r.s === 'missed' && r.qd ? 'late' : r.s;
    return now < tm ? 'wait' : now < end ? 'now' : 'over';
  }
  const tag = st => '<span class="tag ' + (st === 'ok' || st === 'late' ? 'ok' : st === 'now' || st === 'over' || st === 'missed' ? 'warn' : '') + '">' + t('st_' + st) + '</span>';
  function wheel(times, ends, key, now) {
    const parts = E.IDS.map((id, i) => {
      const a = (-90 + i * 72) * Math.PI / 180, x = 130 + 92 * Math.cos(a), y = 130 + 92 * Math.sin(a), st = status(key, id, now, times[id], ends[id]);
      const col = st === 'ok' || st === 'late' ? 'var(--good)' : st === 'missed' || st === 'over' || st === 'now' ? 'var(--warn)' : 'var(--line)';
      return '<circle cx="' + x + '" cy="' + y + '" r="33" fill="var(--surface2)" stroke="' + col + '" stroke-width="4"/><text x="' + x + '" y="' + (y - 3) + '">' + pname(id, key) + '</text><text x="' + x + '" y="' + (y + 13) + '">' + fmt(times[id]) + '</text>';
    }).join('');
    const n = E.next(cfg(), now);
    return '<svg class="wheel" viewBox="0 0 260 260"><circle cx="130" cy="130" r="92" fill="none" stroke="var(--line)"/>' + parts + (n ? '<text x="130" y="122">' + pname(n.id, n.key) + ' ' + t('in') + '</text><text x="130" y="146" style="font-size:22px">' + dur(n.at - now) + '</text>' : '') + '</svg>';
  }
  function nextCard(now) {
    const n = E.next(cfg(), now); if (!n) return '';
    return '<div class="card nextp"><span class="small">' + pname(n.id, n.key) + ' ' + t('in') + '</span><b class="num">' + dur(n.at - now) + '</b><span class="num">' + fmt(n.at) + '</span></div>';
  }
  function todayView() {
    const now = new Date(), key = E.dayKey(now, S.loc.tz), tm = E.times(cfg(), key), en = E.ends(cfg(), key);
    let h = '<div class="row between"><span>' + esc(S.loc.name) + '</span>' + btn('relocate', t('change')) + '</div>' + nextCard(now) + askCard(now);
    if (E.weekday(key) === 5) h += '<div class="card">' + t('friday') + '</div>';
    if (isRamadan(key)) h += '<div class="card"><h2>' + t('ramadan') + '</h2><div class="row between"><span>' + t('suhoor') + '</span><b class="num">' + fmt(new Date(+tm.fajr - S.suhoorMin * 60000)) + '</b></div></div>';
    const y = E.addDays(key, -1), old = E.pending(cfg(), S.log, now, S.since).filter(p => p.key === y);
    const rows = old.map(p => [p.key, p.id, p.at, p.end]).concat(E.IDS.map(id => [key, id, tm[id], en[id]]));
    h += '<div class="card plist"><div class="row between small muted"><span>' + t('sunrise') + '</span><span class="num">' + fmt(tm.sunrise) + '</span></div>' + rows.map(r => {
      const [k, id, at, end] = r, st = status(k, id, now, at, end), rec = (S.log[k] || {})[id];
      return '<div class="pr"><div class="row between"><b>' + pname(id, k) + (k !== key ? ' <span class="small muted">(' + t('yesterday') + ')</span>' : '') + '</b><span class="row"><span>' + fmt(at) + '</span>' + tag(st) + '</span></div>' +
        (rec ? '<div class="row">' + (rec.s !== 'missed' ? '<label class="row small"><input type="checkbox" id="j-' + k + id + '" data-j="' + k + '|' + id + '"' + (rec.j ? ' checked' : '') + '>' + t('jamaah') + '</label>' : '') + btn('undo', t('undo'), k + '|' + id, 'small') + '</div>' : st !== 'wait' ? '<div class="row">' + btn('prayed', '✓ ' + t('prayed'), k + '|' + id, 'primary tick') + btn('missed', t('missed'), k + '|' + id) + btn('snooze', t('snooze')) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
    const sn = ['r', 'w', 'd'].filter(k => S.sunnah[k]).concat(isRamadan(key) && S.sunnah.t ? ['t'] : []);
    if (sn.length) h += '<div class="card"><h2>' + t('sunnah') + '</h2>' + sn.map(k => '<label class="row"><input type="checkbox" data-s="' + key + '|' + k + '"' + ((S.sdone[key] || {})[k] ? ' checked' : '') + '>' + t(k === 't' ? 'taraweeh' : 'sn_' + k) + '</label>').join('') + '</div>';
    h += '<div class="card"><h2>' + t('wird') + '</h2><div class="row between"><span class="num">' + (S.wird[key] || 0) + ' / ' + S.wirdGoal + '</span><span class="row">' + btn('wird', '−', '-1') + btn('wird', '+', '1', 'primary') + '</span></div></div>';
    if (S.travel) h += '<div class="card"><b>' + t('travel') + '</b><p class="small muted">' + t('travelNote') + '</p></div>';
    return h + '<p class="small muted">' + t('openNote') + '</p>';
  }

  /* ---------- progress ---------- */
  const wa = m => '<a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(m) + '">';
  function logView() {
    const today = E.dayKey(new Date(), S.loc.tz), s = E.stats(S.log, today, S.excused), left = s.qada + S.extraQada;
    const stat = (v, k) => '<div class="card"><span class="big num">' + v + '</span><span class="muted">' + t(k) + '</span></div>';
    const week = [6, 5, 4, 3, 2, 1, 0].map(i => { const k = E.addDays(today, -i), d = S.log[k] || {}; return '<div class="row between"><span class="num small">' + k.slice(5) + '</span><span class="row">' + E.IDS.map(id => { const r = d[id]; return '<span class="tag ' + (!r ? '' : r.s === 'missed' && !r.qd ? 'warn' : 'ok') + '">' + (!r ? '·' : r.s === 'missed' && !r.qd ? '✕' : '✓') + '</span>'; }).join('') + '</span></div>'; }).join('');
    const w = [0, 1, 2, 3, 4, 5, 6].flatMap(i => E.IDS.map(id => (S.log[E.addDays(today, -i)] || {})[id])).filter(r => r && (r.s !== 'missed' || r.qd));
    const weekMsg = t('weekText').replace('{d}', w.length).replace('{o}', w.filter(r => r.s === 'ok').length).replace('{j}', w.filter(r => r.j).length);
    const badges = [['b1', s.done > 0], ['b2', s.streak >= 3], ['b3', s.streak >= 7], ['b4', s.streak >= 30], ['b5', s.ok >= 100]];
    return '<p class="muted">' + t('cheer') + '</p><div class="stats">' + stat(s.streak, 'streak') + stat(s.points, 'points') + stat(s.ok, 'onTime') + stat(Object.values(S.log).reduce((n, d) => n + E.IDS.filter(i => d[i] && d[i].j).length, 0), 'inJamaah') + stat(left, 'qadaLeft') + '</div>' + (left ? btn('makeup', t('madeUp'), '', 'primary') : '') +
      '<div class="card"><h2>' + t('weekly') + '</h2><p>' + weekMsg + '</p>' + wa(weekMsg) + t('share') + '</a></div><div class="card"><h2>' + t('week') + '</h2>' + week + '</div><div class="card"><h2>' + t('badges') + '</h2><div class="row">' + badges.map(b => '<span class="tag ' + (b[1] ? 'ok' : '') + '">' + (b[1] ? '★ ' : '☆ ') + t(b[0]) + '</span>').join('') + '</div></div>' +
      wa(t('shareMsg').replace('{s}', s.streak).replace('{p}', s.points)) + t('share') + '</a>' + wa(t('inviteMsg')) + t('invite') + '</a>';
  }
  const today0 = () => E.dayKey(new Date(), S.loc ? S.loc.tz : Intl.DateTimeFormat().resolvedOptions().timeZone);
  const quran = q => '<div class="mushaf" dir="rtl" lang="ar"><div class="surah">' + q[0] + '</div>' + (q[1] ? '<div class="basmala">' + q[1] + '</div>' : '') + '<p>' + q[2] + '</p></div>';
  const dtext = (d, cls) => Array.isArray(d) ? quran(d) : '<p class="dhikr ' + (cls || '') + '" dir="rtl">' + esc(d) + '</p>';
  function adhkarView() {
    const cats = ['morning', 'evening', 'after'];
    return '<div class="card"><h2>' + t('chooseAdhkar') + '</h2>' + cats.map(c => '<label class="row"><input type="checkbox" id="ad-' + c + '" data-f="adh.' + c + '"' + (S.adh[c] ? ' checked' : '') + '>' + t(c) + '</label>').join('') + '</div>' +
      cats.filter(c => S.adh[c]).map(c => '<div class="card"><h2>' + t(c) + '</h2>' + btn('focus', t('focus'), c, 'primary') + ADHKAR[c].map((d, i) => { const id = c + i, n = ui.count[id] || 0; return '<div class="pr">' + dtext(d[0]) + '<div class="row">' + btn('count', '<span class="num">' + n + ' / ' + d[1] + '</span>', id + '|' + d[1], n >= d[1] ? 'primary count' : 'count') + '</div></div>'; }).join('') + '</div>').join('') + '';
  }
  function focusView() {
    const list = ADHKAR[ui.focus.cat], d = list[ui.focus.i];
    return '<div class="focus" data-a="tap" data-v="" role="button" tabindex="0">' + btn('closefocus', t('close')) + (d ? '<span class="muted num">' + (ui.focus.i + 1) + ' / ' + list.length + '</span>' + dtext(d[0], 'big-dhikr') + '<span class="counter num">' + ui.focus.n + ' / ' + d[1] + '</span><span class="muted small">' + t('tapHint') + '</span>' : '<h2>' + t('doneAll') + '</h2>') + '</div>';
  }
  function moreView() {
    if (ui.sub === 'settings') return btn('tab', t('back'), 'more') + settingsView();
    return btn('sub', '⚙️ ' + t('settings'), 'settings', 'primary wide') + '<p class="small muted">الإصدار 13</p><div class="card"><h2>' + t('others') + '</h2><div class="row between"><b>هدوء</b><a class="btn" target="_blank" rel="noopener" href="https://ecofriend-apps.github.io/hodooa/">' + t('open') + '</a></div><div class="row between"><b>صدى الذكر</b><a class="btn" target="_blank" rel="noopener" href="https://ecofriend-apps.github.io/sada-dhikr/">' + t('open') + '</a></div></div>';
  }
  function qiblaView() {
    const q = Math.round(E.qibla(S.loc.lat, S.loc.lng)), h = ui.heading;
    return '<div class="card"><div class="compass" id="dial" style="transform:rotate(' + (h == null ? 0 : -h) + 'deg)"><span class="n">N</span><div class="arrow" style="transform:rotate(' + q + 'deg)"></div></div><p>' + t('qiblaFrom').replace('{d}', q) + '</p>' + btn('compass', t('compass'), '', 'primary') + '<p class="small muted">' + t('compassNote') + '</p></div>';
  }
  function settingsView() {
    const nt = !('Notification' in window) ? '<p class="muted">' + t('notifNo') + '</p>' : Notification.permission === 'granted' ? '<p class="muted">' + t('notifOn') + '</p>' : btn('notif', t('notif'));
    const tones = MODES.map(x => [x, t('tn_' + x)]);
    return '<div class="card">' + select(t('lang'), 'lang', [['auto', t('auto')]].concat(LANGS)) + select(t('theme'), 'theme', [['auto', t('auto')], ['light', t('light')], ['dark', t('dark')]]) + '<div>' + t('color') + '<div class="row">' + ['green', 'teal', 'blue', 'purple', 'brown', 'rose'].map(c => '<button class="sw" data-a="color" data-v="' + c + '" data-c="' + c + '" aria-label="' + c + '" aria-pressed="' + (!S.custom && (S.color || 'blue') === c) + '"></button>').join('') + '</div></div><label class="row">' + (lang() === 'ar' ? 'لون من اختيارك' : 'Custom colour') + '<input type="color" id="custom" value="' + (S.custom || '#1e7b34') + '"></label>' + '<label class="row"><input type="checkbox" id="big" data-f="big"' + (S.big ? ' checked' : '') + '>' + t('big') + '</label></div>' +
      '<div class="card">' + select(t('method'), 'method', E.METHODS.map(m => [m, t('m_' + m)])) + select(t('madhab'), 'madhab', [['shafi', t('shafi')], ['hanafi', t('hanafi')]]) + field(t('hij'), 'hijriOffset') + '<details><summary>' + t('adjust') + '</summary><div class="card">' + E.IDS.map(id => field(t(id), 'adjust.' + id)).join('') + '</div></details></div>' +
      '<div class="card"><h2>' + t('alerts') + '</h2><p class="small muted">' + t('openNote') + '</p>' + nt + field(t('before'), 'before') + field(t('every'), 'every') + field(t('max'), 'max') + field(t('endWarn'), 'endWarn') + field(t('suhoorMin'), 'suhoorMin') + select(t('volume'), 'volume', [['normal', t('normal')], ['loud', t('loud')], ['max', t('maxv')]]) + '</div>' +
      '<div class="card"><h2>' + t('tones') + '</h2>' + E.IDS.map(id => '<div class="row"><div class="grow">' + select(t(id), 'tones.' + id, tones) + '</div>' + btn('play', t('test'), id) + '</div>').join('') + select(t('remind'), 'remind', ['beep', 'vibrate', 'silent'].map(x => [x, t('tn_' + x)])) + btn('stop', t('stop')) + '</div>' +
      '<div class="card"><h2>' + t('files') + '</h2><p class="small muted">' + t('filesNote') + '</p>' + ADHANS.map(x => '<label class="f">' + t('tn_' + x) + (audUrl[x] ? ' ✓' : '') + '<input type="file" data-ad="' + x + '" id="af-' + x + '" accept="audio/*"></label>').join('') + '</div>' +
      '<div class="card"><h2>' + t('sunnah') + '</h2>' + [['r', 'sn_r'], ['w', 'sn_w'], ['d', 'sn_d'], ['t', 'taraweeh']].map(x => '<label class="row"><input type="checkbox" id="sn-' + x[0] + '" data-f="sunnah.' + x[0] + '"' + (S.sunnah[x[0]] ? ' checked' : '') + '>' + t(x[1]) + '</label>').join('') + '</div>' +
      '<div class="card"><label class="row"><input type="checkbox" id="trv" data-f="travel"' + (S.travel ? ' checked' : '') + '>' + t('travel') + '</label>' + (S.travel ? '<p class="small muted">' + t('travelNote') + '</p>' : '') + '<label class="row"><input type="checkbox" id="exc" data-f="excuse"' + (S.excuse ? ' checked' : '') + '>' + t('excuse') + '</label>' + (S.excuse ? '<p class="small muted">' + t('excuseNote') + '</p>' : '') + '</div>' +
      '<div class="card"><h2>' + t('lock') + '</h2><input id="newpin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="' + t('pinRule') + '">' + btn('setpin', t('save')) + '</div>' +
      '<div class="card"><h2>' + t('backupT') + '</h2><textarea id="bk" rows="3" placeholder="' + t('paste') + '"></textarea><div class="row">' + btn('backup', t('copy')) + btn('restore', t('restoreB')) + '</div></div>' + field(t('wirdGoal'), 'wirdGoal') +
      (ui.donate ? '<a class="btn" target="_blank" rel="noopener" href="' + esc(ui.donate) + '">' + t('donate') + '</a>' : '') + '<p class="small muted">' + t('disclaimer') + '</p>' + btn('reset', ui.confirm ? t('sure') : t('reset'));
  }
  function tint(c, th) {
    const s = document.documentElement.style; ['--accent', '--accent-ink', '--accent-soft'].forEach(p => s.removeProperty(p));
    if (!/^#[0-9a-f]{6}$/i.test(c || '')) return;
    const dark = th === 'dark' || (th !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    const lum = [1, 3, 5].reduce((n, i, k) => n + parseInt(c.substr(i, 2), 16) / 255 * [0.3, 0.59, 0.11][k], 0);
    s.setProperty('--accent', dark ? 'color-mix(in srgb, ' + c + ' 60%, white)' : lum > 0.45 ? 'color-mix(in srgb, ' + c + ' 55%, black)' : c);
    s.setProperty('--accent-ink', dark ? '#0b1210' : '#ffffff');
    s.setProperty('--accent-soft', 'color-mix(in srgb, ' + c + ' 20%, var(--surface))');
  }
  const NAVI = {
    today: '<path d="M6 21v-8c0-3 3-4 6-7 3 3 6 4 6 7v8M3 21h18M10 21v-4a2 2 0 0 1 4 0v4M12 6V3"/>',
    log: '<path d="M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8.5 15l2.5 2.5 4.5-4.5"/>',
    adhkar: '<path d="M12 6c-2-2-5-2-9-1v14c4-1 7-1 9 1 2-2 5-2 9-1V5c-4-1-7-1-9 1zM12 6v14"/>',
    qibla: '<circle cx="12" cy="12" r="9"/><path d="M16 8l-2.5 5.5L8 16l2.5-5.5z"/>',
    more: '<path d="M4 7h16M4 12h16M4 17h16"/>'
  };
  function render() {
    const d = document.documentElement; d.lang = lang(); d.dir = lang() === 'ar' || lang() === 'ur' ? 'rtl' : 'ltr'; d.dataset.color = S.color || 'blue'; tint(S.custom, S.theme);
    if (S.theme === 'auto') d.removeAttribute('data-theme'); else d.setAttribute('data-theme', S.theme);
    document.title = appName(); d.style.fontSize = S.big ? '20px' : '';
    const views = { today: todayView, log: logView, adhkar: adhkarView, qibla: qiblaView, more: moreView };
    const open = [...document.querySelectorAll('details')].map(x => x.open), f = document.activeElement && document.activeElement.id;
    let h = '<header class="sky"><h1>' + esc(appName()) + '</h1></header>';
    if (ui.ad) h += '<a class="card" target="_blank" rel="noopener" href="' + esc(ui.ad.url) + '"><span class="tag">' + t('ad') + '</span>' + esc(ui.ad.text) + '</a>';
    const locked = S.pin && !ui.unlocked;
    h += locked ? '<div class="card"><h2>' + t('lock') + '</h2><input id="pinin" type="password" inputmode="numeric" maxlength="4">' + btn('unlock', t('open'), '', 'primary') + '</div>' : !S.onboarded ? welcomeView() : !S.loc || ui.config === 'loc' ? locationView() + '<p class="small muted">' + t('disclaimer') + '</p>' : views[ui.tab]();
    if (S.loc && S.onboarded && !locked) h += '<nav>' + ['today', 'log', 'adhkar', 'qibla', 'more'].map(k => '<button data-a="tab" data-v="' + k + '" aria-current="' + (ui.tab === k) + '"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + NAVI[k] + '</svg><span>' + t(k) + '</span></button>').join('') + '</nav>';
    if (curAud) h += '<button class="primary stopbar" data-a="stop" data-v="">' + t('stop') + '</button>';
    if (ui.toast) h += '<div class="toast" role="status">' + esc(ui.toast) + '</div>';
    if (ui.focus) h += focusView();
    document.getElementById('app').innerHTML = h;
    document.querySelectorAll('details').forEach((x, i) => x.open = !!open[i]);
    if (f && document.getElementById(f)) document.getElementById(f).focus({ preventScroll: true });
  }

  /* ---------- alerts ---------- */
  function alertUser(msg, tone) {
    playTone(tone);
    try { if ('Notification' in window && Notification.permission === 'granted') { if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification(appName(), { body: msg, icon: 'icon-192.png', tag: 'prayer', renotify: true })); else new Notification(appName(), { body: msg }); } } catch (e) {}
    toast(msg);
  }
  function once(k) { if (S.fired[k]) return false; S.fired[k] = Date.now(); Object.keys(S.fired).forEach(x => { if (Date.now() - S.fired[x] > 3 * 864e5) delete S.fired[x]; }); save(); return true; }
  function tick() {
    if (!S.loc || !S.onboarded) return;
    const now = new Date(), c = cfg(), n = E.next(c, now), today = E.dayKey(now, S.loc.tz), tm = E.times(c, today);
    if (n && !S.excuse && S.before > 0 && n.at - now <= S.before * 60000 && once('b' + n.key + n.id)) alertUser(t('soon') + ' ' + pname(n.id, n.key), S.remind);
    if (!S.excuse && isRamadan(today)) { const s = +tm.fajr - S.suhoorMin * 60000; if (now >= s && now < tm.fajr && once('s' + today)) alertUser(t('suhoor'), S.remind); }
    if (S.excuse) { if (!S.excused[today]) { S.excused[today] = true; save(); } return; }
    const pend = E.pending(c, S.log, now, S.since), snoozed = now < S.snooze;
    let due = null;
    pend.forEach(p => {
      const first = now - p.at < 5 * 60000;
      if (first) { if (once('a' + p.key + p.id)) due = { p, first: true, msg: (isRamadan(p.key) && p.id === 'maghrib' ? t('iftar') + ' · ' : '') + t('timeFor') + ' ' + pname(p.id, p.key) }; return; }
      const r = E.repeatNo(p, now, Math.max(1, S.every), S.max);
      if (r > 0 && !snoozed && !S.travel && once('r' + p.key + p.id + r)) due = { p, msg: pname(p.id, p.key) + ' ' + t('stillWaiting') };
    });
    if (S.snooze && now >= S.snooze) { S.snooze = 0; save(); if (pend.length) { const p = pend[pend.length - 1]; due = { p, msg: pname(p.id, p.key) + ' ' + t('stillWaiting') }; } }
    pend.forEach(p => { if (S.endWarn > 0 && !p.late && p.end - now <= S.endWarn * 60000 && once('e' + p.key + p.id)) due = { p, msg: t('ending').replace('{p}', pname(p.id, p.key)).replace('{m}', Math.ceil((p.end - now) / 60000)) }; });
    if (due) alertUser(due.msg, due.first ? S.tones[due.p.id] : S.remind);
  }

  /* ---------- events ---------- */
  document.addEventListener('click', ev => {
    audio();
    const b = ev.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, v = b.dataset.v, [k, id] = v.split('|');
    if (a === 'setlang') { S.lang = v; ui.step = 'intro'; }
    if (a === 'backlang') ui.step = '';
    if (a === 'start') { S.onboarded = true; S.since = Date.now(); scrollTo(0, 0); }
    if (a === 'sub') ui.sub = v;
    if (a === 'color') { S.color = v; S.custom = ''; }
    if (a === 'wird') { const d = E.dayKey(new Date(), S.loc.tz); S.wird[d] = Math.max(0, (S.wird[d] || 0) + +v); }
    if (a === 'unlock') { if (document.getElementById('pinin').value === S.pin) { ui.unlocked = true; render(); } else toast(t('wrongPin')); return; }
    if (a === 'setpin') { const p = document.getElementById('newpin').value; if (p && !/^\d{4}$/.test(p)) return toast(t('pinRule')); S.pin = p; ui.unlocked = true; save(); return toast('✓'); }
    if (a === 'backup') { const x = JSON.stringify(Object.assign({}, S, { pin: '' })); const box = document.getElementById('bk'); box.value = x; box.select(); try { navigator.clipboard.writeText(x).then(() => toast('✓'), () => {}); } catch (e) {} return; }
    if (a === 'restore') { try { const o = JSON.parse(document.getElementById('bk').value); if (!o || typeof o.log !== 'object') throw 0; S = Object.assign({}, DEF, o, { pin: S.pin }); save(); render(); toast('✓'); } catch (e) { toast(t('badBackup')); } return; }
    if (a === 'focus') ui.focus = { cat: v, i: 0, n: 0 };
    if (a === 'closefocus') ui.focus = null;
    if (a === 'tap') { const d = ADHKAR[ui.focus.cat][ui.focus.i]; if (d && ++ui.focus.n >= d[1]) { ui.focus.i++; ui.focus.n = 0; try { if (navigator.vibrate) navigator.vibrate(80); } catch (e) {} } }
    if (a === 'tab') { ui.sub = ''; ui.tab = v; ui.confirm = false; scrollTo(0, 0); }
    if (a === 'relocate') { ui.config = 'loc'; ui.q = ''; }
    if (a === 'city') { const c = CITIES[+v]; return setLoc({ name: lang() === 'ar' && c[6] ? c[6] : c[0], lat: c[3], lng: c[4], tz: c[5] }, c[2]); }
    if (a === 'gps') { if (!navigator.geolocation) return toast(t('gpsFail')); navigator.geolocation.getCurrentPosition(p => setLoc({ name: t('myLoc'), lat: p.coords.latitude, lng: p.coords.longitude, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }), () => toast(t('gpsFail')), { timeout: 10000 }); return; }
    if (a === 'manual') { const la = parseFloat(document.getElementById('mlat').value), ln = parseFloat(document.getElementById('mlng').value); if (Math.abs(la) <= 90 && Math.abs(ln) <= 180) return setLoc({ name: la.toFixed(2) + ', ' + ln.toFixed(2), lat: la, lng: ln, tz: document.getElementById('mtz').value }); return; }
    if (a === 'prayed' || a === 'missed') { const end = E.ends(cfg(), k)[id]; (S.log[k] = S.log[k] || {})[id] = { s: a === 'missed' ? 'missed' : new Date() < end ? 'ok' : 'late' }; S.snooze = 0; }
    if (a === 'undo') delete S.log[k][id];
    if (a === 'snooze') { S.snooze = Date.now() + (+v || 10) * 60000; save(); return toast('✓ ' + t(+v === 30 ? 'snooze30' : 'snooze')); }
    if (a === 'makeup') { const day = Object.keys(S.log).sort().find(x => E.IDS.some(i => S.log[x][i] && S.log[x][i].s === 'missed' && !S.log[x][i].qd)); if (day) S.log[day][E.IDS.find(i => S.log[day][i] && S.log[day][i].s === 'missed' && !S.log[day][i].qd)].qd = true; }
    if (a === 'count') ui.count[k] = (ui.count[k] || 0) >= +id ? 0 : (ui.count[k] || 0) + 1;
    if (a === 'play') return playTone(S.tones[v]);
    if (a === 'stop') { stopSound(); render(); return; }
    if (a === 'notif') { Notification.requestPermission().then(render); return; }
    if (a === 'compass') {
      const on = e => { const h = e.webkitCompassHeading != null ? e.webkitCompassHeading : e.absolute && e.alpha != null ? 360 - e.alpha : null; if (h == null) return; ui.heading = h; const el = document.getElementById('dial'); if (el) el.style.transform = 'rotate(' + -h + 'deg)'; };
      const go = () => { addEventListener('deviceorientationabsolute', on); addEventListener('deviceorientation', on); setTimeout(() => { if (ui.heading == null) toast(t('noCompass')); }, 1500); };
      if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) DeviceOrientationEvent.requestPermission().then(go).catch(() => toast(t('noCompass'))); else go(); return;
    }
    if (a === 'reset') { if (!ui.confirm) ui.confirm = true; else { try { localStorage.removeItem(KEY); } catch (e) {} S = JSON.parse(JSON.stringify(DEF)); S.since = Date.now(); ui.confirm = false; ui.tab = 'today'; render(); return; } }
    save(); render();
  });
  document.addEventListener('input', ev => { if (ev.target.id === 'q') { ui.q = ev.target.value; document.getElementById('res').innerHTML = results(); } });
  document.addEventListener('change', ev => {
    if (ev.target.id === 'custom') { S.custom = ev.target.value; save(); render(); return; }
    const e = ev.target;
    if (e.dataset.ad && e.files[0]) { const id = e.dataset.ad; delete audUrl[id]; audPut(id, e.files[0]).then(() => audLoad(id)).then(() => toast('✓ ' + t('tn_' + id))); return; }
    if (e.dataset.j) { const [k, i] = e.dataset.j.split('|'); S.log[k][i].j = e.checked; }
    else if (e.dataset.s) { const [k, s] = e.dataset.s.split('|'); (S.sdone[k] = S.sdone[k] || {})[s] = e.checked; }
    else if (e.dataset.f) set(e.dataset.f, e.type === 'checkbox' ? e.checked : e.type === 'number' ? (Number(e.value) || 0) : e.value);
    else return;
    if (e.dataset.f === 'excuse' && S.loc) { if (S.excuse) S.excused[E.dayKey(new Date(), S.loc.tz)] = true; else S.since = Date.now(); }
    save(); render();
  });
  fetch('ads.json').then(r => r.json()).then(j => { if (j.ad && j.ad.enabled && /^https:/.test(j.ad.url)) ui.ad = j.ad; if (/^https:/.test(j.donate || '')) ui.donate = j.donate; render(); }).catch(() => {});
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) { try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {} }
  ADHANS.forEach(id => audLoad(id).catch(() => {}));
  render(); tick();
  setInterval(tick, 15000);
  setInterval(() => { if (S.loc && !ui.config && ui.tab === 'today' && !ui.focus && !/INPUT|SELECT/.test((document.activeElement || {}).tagName)) render(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); render(); } });
})();
