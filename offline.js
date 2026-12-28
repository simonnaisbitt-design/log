/**
 * MIGRAINE LOG - offline log, storage
 * File:     offline.js
 * Version:  2.7
 * Released: 29 December 2026
 *
 * Keeps entries in this browser and makes the file for the main app to bring in.
 *
 * VERSION HISTORY (newest first)
 * 2.7  29 Dec 2026
 *      - Dismissed reminders are kept here and brought into the main app later.
 * 2.6  29 Dec 2026
 *      - Works out the last two days' check-ins, so one can be finished late.
 * 2.4  27 Dec 2026
 *      - Kinds of sleep and the MIDAS answers are kept here and brought into the sheet later.
 * 2.3  27 Dec 2026
 *      - Sleep timer, sleep ratings and notes are kept here and brought into the sheet later.
 * 2.2  26 Dec 2026
 *      - Headaches logged here can be changed.
 *      - New medicines and list items are kept and brought into the sheet later.
 * 2.1  24 Dec 2026
 *      - Keeps the whole of today's check-in, so it can be changed.
 *      - Remembers the main app's address for the Send button.
 * 2.0  23 Dec 2026
 *      - Saves entries in the browser's local storage.
 *      - Reads medicine lists and recent counts from the main app's setup link.
 *      - Puts a dated backup file in Downloads after every save, undo or delete.
 * 1.x  Before Dec 2026
 *      - Google Form and spreadsheet only. No code files.
 *
 * Numbering: 2.1, 2.2 for fixes and small additions; 3.0 for a major change.
 * All files in the main app and the offline log share one version number.
 */
window.OFFLINE = (() => {
  const KEY = 'migraine-offline', H = 36e5, p2 = n => String(n).padStart(2, '0');
  const ymd = ms => { const d = new Date(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  const today = () => ymd(Date.now() - 4 * H); // before 4 am belongs to the day before
  const blank = () => ({next: 1, log: [], setup: {at: null, medicines: [{name: 'Paracetamol', strength: '500 mg', number: 2, type: 'Paracetamol'}, {name: 'Ibuprofen', strength: '200 mg', number: 2, type: 'Anti-inflammatory'}], evening: [], medicineDates: [], triptanDates: [], triptans: [], checks: []}});
  const load = () => { const t = localStorage.getItem(KEY); return t ? JSON.parse(t) : blank(); };
  const store = o => localStorage.setItem(KEY, JSON.stringify(o)); // throws if full, so the page can say so
  const fail = () => { throw new Error('Nothing saved'); };
  const nice = d => new Date(d + 'T12:00').toLocaleDateString('en-NZ', {weekday: 'short', day: 'numeric', month: 'short'});
  const span = a => { const m = Math.round((a.end - a.start) / 6e4); return `${Math.floor(m / 60)} h ${m % 60} min`; };
  const NAMES = {dismiss: a => a.kind === 'check' ? 'Dismissed a two-hour check' : `Dismissed the check-in for ${nice(a.key)}`, saveSleep: a => `${a.type || 'Sleep'}, ${span(a)}${a.quality ? ', ' + a.quality : ''}`, saveImpact: a => `Effect of headache, ${nice(a.date)}`, saveHeadache: a => `Headache ${a.pain}/10`, saveDoses: a => a.items.map(m => `${m.name} ${m.number} x ${m.strength}`).join(', '), saveCheck: a => `Did it work? ${a.relief}`, saveCheckin: a => `Daily check-in for ${nice(a.date)}`, saveEvening: a => `Evening medicines for ${nice(a.date)}`, saveHealth: a => a.what || 'Note', addEvening: a => `Added to evening list: ${a.name}`, removeEvening: a => `Removed from evening list: ${a.name}`, addMedicine: a => `Added medicine: ${a.name} ${a.strength}`, removeMedicine: a => `Removed medicine: ${a.name} ${a.strength}`, addItem: a => `Added to ${a.list}: ${a.name}`, removeItem: a => `Removed from ${a.list}: ${a.name}`};

  /* The running sleep timer: started here, or in the main app before you went offline */
  const asleep = o => o.asleep || (o.setup.asleep && o.setup.asleep.id !== o.dropped && !o.log.some(e => e.fn === 'saveSleep' && e.arg.id === o.setup.asleep.id) ? o.setup.asleep : null);

  /* Headache days in the last 90 days, with any answers to the three MIDAS questions */
  function impact(o) {
    const m = {}, from = ymd(Date.now() - 89 * 24 * H), day = d => m[d] = m[d] || {date: d, pain: 0, work: '', home: '', family: ''};
    (o.setup.impact || []).forEach(d => m[d.date] = {...d});
    o.log.forEach(({fn, arg: a}) => {
      if (fn === 'saveHeadache' && a.pain > 0) { const d = day(ymd(a.time)); d.pain = Math.max(d.pain, a.pain); }
      if (fn === 'saveImpact' || (fn === 'saveCheckin' && 'work' in a && (a.work || a.home || a.family || m[a.date]))) Object.assign(day(a.date), {work: a.work, home: a.home, family: a.family});
    });
    return Object.values(m).filter(d => d.date >= from && (d.pain > 0 || d.work || d.home || d.family));
  }

  function state() {
    const o = load(), s = o.setup, of = fn => o.log.filter(e => e.fn === fn).map(e => e.arg), now = Date.now();
    const off = (kind, key) => (s.dismissed || []).includes(kind + ':' + key) || o.log.some(e => e.fn === 'dismiss' && e.arg.kind === kind && e.arg.key === key);
    const doses = of('saveDoses'), checked = of('saveCheck').map(c => c.group), tri = d => d.items.filter(m => m.type === 'Triptan').reduce((n, m) => n + m.number, 0);
    const triptans = s.triptans.concat(doses.filter(tri).map(d => [d.time, tri(d)])).filter(t => t[0] <= now);
    const month = today().slice(0, 7), count = (old, list) => new Set(old.concat(list.map(d => ymd(d.time))).filter(d => d.slice(0, 7) === month)).size;
    const eve = (s.eveningLast ? [s.eveningLast] : []).concat(of('saveEvening').map(e => ({date: e.date, at: e.time, taken: e.taken, skipped: e.skipped}))).sort((a, b) => a.date < b.date ? -1 : 1);
    const slept = of('saveSleep').sort((a, b) => b.end - a.end)[0];
    const ins = (s.checkinLast ? [s.checkinLast] : []).concat(of('saveCheckin')), heads = of('saveHeadache').sort((a, b) => b.time - a.time);
    /* The two days before today, for finishing a check-in late. It stays open until 36 hours after 8 pm. */
    const past = [1, 2].map(n => {
      const d = ymd(Date.now() - 4 * H - n * 24 * H), was = (s.past || []).find(p => p.day === d) || {}, from = new Date(d + 'T20:00').getTime();
      const p = {day: d, eveningTaken: eve.filter(e => e.date === d).pop() || was.eveningTaken || null, eveningBefore: eve.filter(e => e.date < d).pop() || was.eveningBefore || null, checkin: ins.filter(c => c.date === d).pop() || was.checkin || null,
        headacheToday: heads.some(h => h.pain > 0 && ymd(h.time - 4 * H) === d) || !!was.headacheToday, headacheRecent: heads.some(h => h.pain > 0 && from + 8 * H > h.time && from + 8 * H - h.time < 60 * H) || !!was.headacheRecent};
      return {...p, open: !!s.at && now < from + 36 * H && !(p.eveningTaken && p.checkin) && !off('evening', d)};
    });
    const doneTonight = eve.some(e => e.date === today()) && ins.some(c => c.date === today());
    return JSON.stringify({
      past, tonight: !!s.at && now >= new Date(today() + 'T20:00').getTime() && !doneTonight && !off('evening', today()), medicines: s.medicines, evening: s.evening, triptanNote: s.triptanNote || '', setupAt: s.at,
      medicineDays: count(s.medicineDates, doses.filter(d => d.items.some(m => m.type !== 'Not pain relief'))), triptanDays: count(s.triptanDates, doses.filter(tri)),
      lastTriptan: triptans.length ? Math.max(...triptans.map(t => t[0])) : null, triptans24: triptans.filter(t => now - t[0] < 24 * H).reduce((n, t) => n + t[1], 0),
      eveningTaken: eve.filter(e => e.date === today()).pop() || null, eveningBefore: eve.filter(e => e.date < today()).pop() || null,
      checkin: ins.filter(c => c.date === today()).pop() || null, day: today(),
      appUrl: /^https:\/\/script\.google\.com\/[\w./-]+\/exec$/.test(s.app || '') ? s.app : '', headacheToday: heads.some(h => h.pain > 0 && ymd(h.time - 4 * H) === today()),
      last: heads[0] || s.last || null, items: s.items || [], recent: heads.slice(0, 15), sleep: slept && now - slept.end < 48 * H ? slept : null, asleep: asleep(o), impact: impact(o),
      headacheRecent: heads.some(h => h.pain > 0 && now - h.time < 60 * H) || now - (s.last && s.last.time || 0) < 60 * H,
      checks: (s.checks || []).concat(doses.filter(d => d.reason === 'Headache').map(d => ({group: d.group, time: d.time, names: d.items.map(m => m.name)}))).filter(c => !checked.includes(c.group) && !off('check', c.group) && now - c.time < 36 * H && now >= c.time).sort((a, b) => b.time - a.time),
      waiting: o.log.length, auto: o.auto !== false, entries: o.log.slice().sort((a, b) => b.at - a.at).map(e => ({n: e.n, text: NAMES[e.fn](e.arg), when: new Date(e.arg.time || e.arg.end || e.at).toLocaleString('en-NZ', {weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'})}))
    });
  }

  /* Every save, undo or delete also puts a dated copy of the whole log in Downloads. */
  function call(fn, a, b, c) {
    const out = run(fn, a, b, c);
    if ((NAMES[fn] || /^(undo|remove|editHeadache)$/.test(fn)) && load().auto !== false) { try { save(); } catch (e) {} } // the entry is already stored
    return out;
  }
  function run(fn, a, b, c) {
    if (fn === 'getState') return state();
    const o = load();
    if (fn === 'remove') { const gone = o.log.find(e => e.n === a); o.log = o.log.filter(e => e.n !== a && !(gone && gone.fn === 'saveDoses' && e.fn === 'saveCheck' && e.arg.group === gone.arg.group)); store(o); return 'ok'; }
    if (fn === 'auto') { o.auto = o.auto === false; store(o); return 'ok'; }
    if (fn === 'clear') { o.log = []; store(o); return 'ok'; }
    if (fn === 'startSleep') { if (asleep(o)) return 'running'; o.asleep = a; store(o); return 'ok'; }
    if (fn === 'undo' && a === 'sleepOn') { if (o.asleep && o.asleep.id === b) o.asleep = null; else o.dropped = b; store(o); return 'ok'; }
    if (fn === 'undo' && a === 'sleepOff') { const e = o.log.find(x => x.arg.id === b); if (e && !asleep(o)) o.asleep = {id: b, start: e.arg.start}; o.log = o.log.filter(x => x !== e); store(o); return 'ok'; }
    if (fn === 'saveSleep') { if (o.log.some(e => e.fn === fn && e.arg.id !== a.id && a.start < e.arg.end && a.end > e.arg.start)) return 'overlap'; if (o.asleep && o.asleep.id === a.id) o.asleep = null; }
    if (fn === 'undo' && a === 'dismiss') { o.log = o.log.filter(e => !(e.fn === 'dismiss' && e.arg.kind + ':' + e.arg.key === b)); store(o); return 'ok'; }
    if (fn === 'undo') { o.log = o.log.filter(e => e.arg.id !== b && e.arg.group !== b); store(o); return 'ok'; }
    if (fn === 'addWeather') { const e = o.log.find(x => x.fn === 'saveHeadache' && x.arg.id === a); if (e && typeof b === 'number') { e.loc = [b, c]; store(o); } return 'ok'; }
    if (fn === 'editHeadache') { const e = o.log.find(x => x.fn === 'saveHeadache' && x.arg.id === a.id); if (!e) return 'none'; Object.assign(e.arg, a); e.edited = Date.now(); store(o); return 'ok'; }
    if (!NAMES[fn]) fail();
    const s = o.setup; s.items = s.items || [];
    if (fn === 'addMedicine') s.medicines.push(a);
    if (fn === 'removeMedicine') s.medicines = s.medicines.filter(m => m.name !== a.name || m.strength !== a.strength);
    if (fn === 'addItem') s.items.push(a);
    if (fn === 'removeItem') s.items = s.items.filter(i => i.list !== a.list || i.name !== a.name);
    if (fn === 'addEvening') o.setup.evening.push(a);
    if (fn === 'removeEvening') { a = {name: a}; o.setup.evening = o.setup.evening.filter(m => m.name !== a.name); }
    const key = e => e.fn === fn && ((fn === 'dismiss' && e.arg.kind === a.kind && e.arg.key === a.key) || (a.id && e.arg.id === a.id) || (a.group && e.arg.group === a.group) || (/saveCheckin|saveEvening|saveImpact/.test(fn) && e.arg.date === a.date));
    o.log = o.log.filter(e => !key(e));
    o.log.push({n: o.next++, fn, arg: a, at: Date.now()}); store(o); return 'ok';
  }

  /* The main app opens this page with #setup=… The part after # stays on the phone. */
  function readSetup() {
    const m = /^#setup=([\w-]+)$/.exec(location.hash); if (!m) return false;
    history.replaceState(null, '', location.pathname);
    try {
      const s = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0))));
      if (!Array.isArray(s.medicines) || !Array.isArray(s.evening)) return false;
      const o = load(); o.setup = s; store(o); return true;
    } catch (e) { return false; }
  }

  const text = () => JSON.stringify({app: 'migraine-offline', version: 1, made: new Date().toISOString(), entries: load().log});
  const stamp = () => { const d = new Date(); return `${ymd(d)}_${[d.getHours(), d.getMinutes(), d.getSeconds()].map(p2).join('-')}`; };
  function save() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text()], {type: 'application/json'}));
    a.download = `migraine-offline-${stamp()}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  }
  const keep = () => { try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {} };
  const me = {call, save, text, keep, readSetup, onReady() {}, async check() {
    try {
      if (!('serviceWorker' in navigator)) return me.onReady('This browser can\'t keep the page for offline use. Try another browser.');
      await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
      me.onReady(await caches.match('./index.html') ? 'Ready to use offline.' : 'Not ready for offline use yet. Reload this page while you\'re online.');
    } catch (e) { me.onReady(navigator.onLine ? 'Not ready for offline use. Don\'t use a private tab, and reload this page.' : 'Working offline.'); }
  }};
  readSetup();
  return me;
})();
