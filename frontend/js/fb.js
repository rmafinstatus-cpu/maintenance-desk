/*
 * Maintenance Desk — Firebase data layer
 * RMA FINANCE PRIVATE LIMITED
 *
 * Data: Cloud Firestore (fast + live).  Login: Firebase Auth.
 * Photos: Google Drive through the Apps Script web app (PHOTO_API_URL).
 * Google Sheet stays in sync through Apps Script (time trigger).
 *
 * Exposes window.MDAPI.call(action, data) -> Promise<{ok:true,...}>
 * with the same actions/shapes the UI uses.
 */
(function () {
  'use strict';

  var CFG = window.MD_CONFIG || {};
  var DOMAIN = CFG.EMAIL_DOMAIN || 'maintenance-desk.app';
  var TZ = 'Asia/Kolkata';
  var FREQS = ['daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'halfyearly', 'yearly'];

  var fbApp = firebase.initializeApp(CFG.FIREBASE);
  var auth = firebase.auth();
  var db = firebase.firestore();
  if (CFG.AUTH_EMULATOR) auth.useEmulator(CFG.AUTH_EMULATOR, { disableWarnings: true });
  if (CFG.FIRESTORE_FAKE) { /* test mode */ }
  else {
    try { db.enablePersistence({ synchronizeTabs: true }).catch(function () {}); } catch (e) {}
  }
  var FV = firebase.firestore.FieldValue;
  var DOCID = firebase.firestore.FieldPath.documentId();

  /* ------------------------------ helpers ----------------------------- */
  function pad(n) { n = String(n); return n.length < 2 ? '0' + n : n; }
  function str(v) { return v === null || v === undefined ? '' : String(v).trim(); }
  function fbPw(p) { return 'md-' + String(p) + '-desk'; }           // Firebase needs 6+ chars; same rule in Code.gs
  function emailOf(id) { return String(id).toLowerCase() + '@' + DOMAIN; }
  function idOfEmail(e) { return String(e || '').split('@')[0]; }
  function E(msg) { return new Error(msg); }

  // server-time aware clock (phone clocks can be wrong)
  var offset = 0;
  function syncClock() {
    return fetch('/manifest.json?t=' + Date.now(), { method: 'HEAD', cache: 'no-store' }).then(function (r) {
      var d = r.headers.get('date');
      if (d) { var s = new Date(d).getTime(); if (!isNaN(s) && Math.abs(s - Date.now()) > 90000) offset = s - Date.now(); }
    }).catch(function () {});
  }
  function now() { return new Date(Date.now() + offset); }
  function nowIso() { return now().toISOString(); }
  var fmtParts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  function ist(d) {
    var p = {}; fmtParts.formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    var H = p.hour === '24' ? '00' : p.hour;
    return { date: p.year + '-' + p.month + '-' + p.day, hm: H + ':' + p.minute };
  }
  function today() { return ist(now()).date; }
  function nowHM() { return ist(now()).hm; }

  function dParse(s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function dFmt(ms) { var d = new Date(ms); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function dAdd(s, n) { return dFmt(dParse(s) + n * 86400000); }
  function dDiff(a, b) { return Math.round((dParse(a) - dParse(b)) / 86400000); }
  function dDow(s) { return new Date(dParse(s)).getUTCDay(); }
  function validDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || ''); }
  function addMonths(s, k, day) {
    var p = s.split('-'); var y = +p[0], m = +p[1] - 1 + k;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return y + '-' + pad(m + 1) + '-' + pad(Math.min(day, last));
  }
  function occurrence(t, D) {
    if (!validDate(t.first) || !validDate(D) || D < t.first) return null;
    var f = t.freq;
    if (f === 'daily') { if (t.skipSunday && dDow(D) === 0) return null; return D; }
    if (f === 'weekly' || f === 'fortnightly') {
      var step = f === 'weekly' ? 7 : 14;
      return dAdd(t.first, Math.floor(dDiff(D, t.first) / step) * step);
    }
    var mm = { monthly: 1, quarterly: 3, halfyearly: 6, yearly: 12 }[f];
    if (!mm) return null;
    var fp = t.first.split('-'), dp = D.split('-');
    var months = (+dp[0] - +fp[0]) * 12 + (+dp[1] - +fp[1]);
    var k = Math.floor(months / mm) * mm, day = +fp[2];
    var c = addMonths(t.first, k, day);
    if (c > D) c = addMonths(t.first, k - mm, day);
    return c < t.first ? null : c;
  }
  function isDue(t, D) { return occurrence(t, D) === D; }
  function isLate(task, due, iso) {
    if (!iso) return false;
    var p = ist(new Date(iso));
    return (p.date + ' ' + p.hm) > (due + ' ' + (task.finishBy || '23:59'));
  }
  function chunk(a, n) { var o = []; for (var i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; }
  function clean(o) { var r = {}; for (var k in o) if (k !== 'updatedAt') r[k] = o[k]; return r; }

  function normTask(d) {
    return {
      id: str(d.id), en: str(d.en), hi: str(d.hi), place: str(d.place), doer: str(d.doer), freq: str(d.freq).toLowerCase(),
      first: str(d.first), finishBy: str(d.finishBy), steps: Array.isArray(d.steps) ? d.steps : [],
      skipSunday: d.skipSunday === true, active: d.active !== false, photoReq: d.photoReq !== false
    };
  }
  function normLog(d) {
    if (!d) return null;
    return {
      entryId: str(d.entryId), due: str(d.due), taskId: str(d.taskId), task: str(d.task), doer: str(d.doer), code: str(d.code),
      doneBy: str(d.doneBy), submittedAt: str(d.submittedAt), photo: str(d.photo), remark: str(d.remark), checkedBy: str(d.checkedBy),
      checkedAt: str(d.checkedAt), periodic: !!d.periodic, steps: d.steps || {}, doerRemark: str(d.doerRemark), late: !!d.late, tech: str(d.tech)
    };
  }
  function newLog(task, due) {
    return { entryId: task.id + '@' + due, due: due, taskId: task.id, task: task.en, doer: task.doer, code: '', doneBy: '', submittedAt: '',
      photo: '', remark: '', checkedBy: '', checkedAt: '', periodic: task.freq !== 'daily', steps: {}, doerRemark: '', late: false, tech: '' };
  }

  /* ------------------------------ state ------------------------------- */
  var ME = null;          // staff doc of logged-in user
  var STAFF = [];         // all staff
  var TASKS = [];         // tasks visible to me
  var listeners = [];
  var subs = [];
  function isBoss() { return ME && (ME.role === 'md' || ME.role === 'supervisor'); }

  function emit(kind, payload) { subs.forEach(function (f) { try { f(kind, payload); } catch (e) { console.error(e); } }); }

  function staffMap() { var m = {}; STAFF.forEach(function (s) { m[s.id] = s; }); return m; }
  function pubStaff(s) { return { id: s.id, name: str(s.name), job: str(s.job), role: str(s.role) || 'doer', place: str(s.place), active: s.active !== false, phone: str(s.phone) }; }

  function loadMe() {
    var u = auth.currentUser;
    if (!u) return Promise.reject(E('AUTH: Dobara login karein'));
    var id = idOfEmail(u.email);
    return db.collection('staff').doc(id).get().then(function (s) {
      if (!s.exists) { auth.signOut(); throw E('AUTH: Staff record nahi mila'); }
      var d = pubStaff(Object.assign({ id: id }, s.data()));
      if (!d.active) { auth.signOut(); throw E('AUTH: Ye account band (inactive) hai'); }
      ME = d; return d;
    });
  }
  function loadStaff() {
    return db.collection('staff').get().then(function (q) { STAFF = q.docs.map(function (d) { return pubStaff(Object.assign({ id: d.id }, d.data())); }); });
  }
  function loadTasks() {
    var q = db.collection('tasks');
    if (!isBoss()) q = q.where('doer', '==', ME.id);
    return q.get().then(function (r) { TASKS = r.docs.map(function (d) { return normTask(Object.assign({ id: d.id }, d.data())); }); });
  }
  function taskById(id) {
    var t = TASKS.filter(function (x) { return x.id === id; })[0];
    if (!t) throw E('Task nahi mila: ' + id);
    return t;
  }

  /* -------------------------- logs fetching --------------------------- */
  function fetchLogsByIds(ids) {
    ids = ids.filter(function (v, i, a) { return a.indexOf(v) === i; });
    if (!ids.length) return Promise.resolve({});
    if (!isBoss()) {
      // doer: direct document reads (allowed by rules for own / not-yet-created entries)
      return Promise.all(ids.map(function (id) {
        return db.collection('logs').doc(id).get().then(function (s) { return s.exists ? normLog(s.data()) : null; }, function () { return null; });
      })).then(function (arr) { var m = {}; arr.forEach(function (l) { if (l) m[l.entryId] = l; }); return m; });
    }
    return Promise.all(chunk(ids, 30).map(function (c) {
      return db.collection('logs').where(DOCID, 'in', c).get();
    })).then(function (rs) {
      var m = {};
      rs.forEach(function (r) { r.docs.forEach(function (d) { m[d.id] = normLog(d.data()); }); });
      return m;
    });
  }

  function agenda(D, staffId) {
    D = D || today();
    if (!validDate(D)) return Promise.reject(E('Date galat hai'));
    var tasks = TASKS.filter(function (t) { return t.active; });
    if (!isBoss()) tasks = tasks.filter(function (t) { return t.doer === ME.id; });
    else if (staffId) tasks = tasks.filter(function (t) { return t.doer === staffId; });
    var occ = {}, ids = [];
    tasks.forEach(function (t) { var o = occurrence(t, D); if (o) { occ[t.id] = o; ids.push(t.id + '@' + o); } });
    var T = today();
    return fetchLogsByIds(ids).then(function (lm) {
      var items = [];
      tasks.forEach(function (t) {
        var o = occ[t.id]; if (!o) return;
        var l = lm[t.id + '@' + o] || null;
        var code = l ? l.code : '';
        if (t.freq === 'daily' && o !== D) return;
        var open = code === '' || code === 'part' || code === 'redo';
        if (o !== D && !open) return;
        var overdue = open && (o < T || (o === T && D === T && nowHM() > (t.finishBy || '23:59')));
        items.push({ task: t, due: o, log: l, code: code, overdue: overdue, carried: o !== D });
      });
      items.sort(function (a, b) {
        var ka = (a.carried ? '0' : '1') + (a.task.finishBy || '99:99'), kb = (b.carried ? '0' : '1') + (b.task.finishBy || '99:99');
        return ka < kb ? -1 : ka > kb ? 1 : 0;
      });
      return items;
    });
  }

  /* ----------------------------- photos ------------------------------- */
  function gas(action, data) {
    var url = CFG.PHOTO_API_URL;
    if (!url) return Promise.reject(E('PHOTO_API_URL (Apps Script) config.js me set nahi hai'));
    return auth.currentUser.getIdToken().then(function (tok) {
      return fetch(url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action: action, idToken: tok }, data || {})) });
    }).then(function (r) { if (!r.ok) throw E('Photo server error ' + r.status); return r.text(); })
      .then(function (t) {
        var j; try { j = JSON.parse(t); } catch (e) { throw E('Photo server ne galat jawab diya (Apps Script deployment "Anyone" check karein)'); }
        if (!j.ok) throw E(j.error || 'Photo server error');
        return j;
      });
  }
  // Photo dekhna: 1) phone/browser ka apna cache (turant)  2) Worker (Cloudflare cache) ya Apps Script
  // Worker image bhejta hai, Apps Script JSON — dono chalte hain, isliye PHOTO_API_URL kuch bhi ho app nahi tootega.
  var PHOTO_CACHE = 'md-photos-v1';
  function blobToDataUrl(b) {
    return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = rej; fr.readAsDataURL(b); });
  }
  function photoWorker() { var u = str(CFG.PHOTO_API_URL); return !!u && !/script\.google(usercontent)?\.com/.test(u); }
  function getPhoto(id, opts) {
    opts = opts || {};
    id = str(id);
    if (!/^[A-Za-z0-9_-]{10,}$/.test(id)) return Promise.reject(E('Photo ID galat hai'));
    var key = location.origin + '/__md_photo/' + id, store = null;
    var open = (window.caches && caches.open) ? caches.open(PHOTO_CACHE).catch(function () { return null; }) : Promise.resolve(null);
    return open.then(function (c) {
      store = c;
      return c ? c.match(key).catch(function () { return null; }) : null;
    }).then(function (hit) {
      if (hit) return hit.blob();
      if (opts.cacheOnly && !photoWorker()) return null;   // Apps Script par "sirf cache" check nahi hota
      var url = CFG.PHOTO_API_URL;
      if (!url) throw E('PHOTO_API_URL (Apps Script) config.js me set nahi hai');
      return auth.currentUser.getIdToken().then(function (tok) {
        return fetch(url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'photo', id: id, idToken: tok, cacheOnly: !!opts.cacheOnly }) });
      }).then(function (r) {
        var ct = r.headers.get('content-type') || '';
        if (ct.indexOf('image/') === 0) { if (!r.ok) throw E('Photo server error ' + r.status); return r.blob(); }
        return r.text().then(function (t) {
          var j; try { j = JSON.parse(t); } catch (e) { throw E('Photo server ne galat jawab diya'); }
          if (j.miss) return null;                             // Worker cache me nahi (cacheOnly)
          if (!j.ok || !j.dataUrl) throw E(j.error || 'Photo nahi mili');
          return fetch(j.dataUrl).then(function (x) { return x.blob(); });
        });
      }).then(function (b) {
        if (!b) return null;
        if (store) store.put(key, new Response(b, { headers: { 'Content-Type': b.type || 'image/jpeg' } })).catch(function () {});
        return b;
      });
    }).then(function (b) { return b ? blobToDataUrl(b) : null; }).then(function (u) { return { ok: true, dataUrl: u }; });
  }

  function uploadPhoto(dataUrl, name) { return gas('upload', { photo: dataUrl, name: name }).then(function (j) { return j.id; }); }

  /* --------------------------- work actions --------------------------- */
  function canWork(task) { return task.doer === ME.id || isBoss(); }
  function checkDue(task, due) {
    if (!validDate(due)) throw E('Due date galat hai');
    if (due > today()) throw E('Ye kaam abhi due nahi hua');
    if (occurrence(task, due) !== due) throw E('Is date par ye kaam due nahi tha');
  }
  function logRef(id) { return db.collection('logs').doc(id); }

  function saveStep(b) {
    var task, due, idx;
    try {
      task = taskById(str(b.taskId));
      if (!canWork(task)) throw E('Ye kaam aapko assign nahi hai');
      due = str(b.due); checkDue(task, due);
      idx = +b.step;
      if (!(idx >= 0 && idx < task.steps.length)) throw E('Step galat hai');
      if (b.na && !str(b.remark)) throw E('N/A ke liye kaaran likhein');
      if (!b.na && !b.photo) throw E('Photo zaroori hai');
    } catch (e) { return Promise.reject(e); }
    var ref = logRef(task.id + '@' + due);
    // pre-check so a photo isn't uploaded for a closed task
    return ref.get().then(function (s) {
      var l = s.exists ? normLog(s.data()) : null;
      if (l && (l.code === 'ok')) throw E('Ye kaam approve ho chuka hai');
      if (l && (l.code === 'done' || l.code === 'nd')) throw E('Ye kaam submit ho chuka hai, supervisor check karenge');
      return b.na ? null : uploadPhoto(b.photo, task.id + '_' + due + '_s' + (idx + 1) + '_' + ME.id);
    }).then(function (ph) {
      return db.runTransaction(function (tx) {
        return tx.get(ref).then(function (s) {
          var l = s.exists ? normLog(s.data()) : newLog(task, due);
          if (l.code === 'ok') throw E('Ye kaam approve ho chuka hai');
          if (l.code === 'done' || l.code === 'nd') throw E('Ye kaam submit ho chuka hai, supervisor check karenge');
          var st = { at: nowIso(), by: ME.id };
          if (b.na) { st.na = 1; st.rem = str(b.remark); } else { st.ph = ph; if (str(b.remark)) st.rem = str(b.remark); }
          l.steps[String(idx)] = st;
          if (l.code === '') l.code = 'part';
          if (!l.doneBy) l.doneBy = ME.id;
          l.doer = task.doer;
          var w = Object.assign({}, l, { updatedAt: FV.serverTimestamp() });
          tx.set(ref, w);
          return l;
        });
      });
    }).then(function (l) { return { ok: true, log: l }; });
  }

  function submitTask(b) {
    var task, due;
    try {
      task = taskById(str(b.taskId));
      if (!canWork(task)) throw E('Ye kaam aapko assign nahi hai');
      due = str(b.due); checkDue(task, due);
      if (b.notDone && !str(b.remark)) throw E('Kaam kyon nahi hua, kaaran likhein');
    } catch (e) { return Promise.reject(e); }
    var ref = logRef(task.id + '@' + due);
    var p = (!b.notDone && b.photo) ? uploadPhoto(b.photo, task.id + '_' + due + '_final_' + ME.id) : Promise.resolve(null);
    return p.then(function (ph) {
      return db.runTransaction(function (tx) {
        return tx.get(ref).then(function (s) {
          var l = s.exists ? normLog(s.data()) : newLog(task, due);
          if (l.code === 'ok') throw E('Ye kaam approve ho chuka hai');
          if (l.code === 'done' || l.code === 'nd') throw E('Ye kaam pehle hi submit ho chuka hai');
          if (b.notDone) l.code = 'nd';
          else {
            for (var i = 0; i < task.steps.length; i++) if (!l.steps[String(i)]) throw E('Step ' + (i + 1) + ' abhi baaki hai');
            if (ph) l.photo = ph;
            if (!l.photo && task.steps.length) {
              for (var j = task.steps.length - 1; j >= 0; j--) { var st = l.steps[String(j)]; if (st && st.ph) { l.photo = st.ph; break; } }
            }
            if (task.photoReq && !task.steps.length && !l.photo) throw E('Kaam ki photo zaroori hai');
            l.code = 'done';
          }
          l.doneBy = ME.id; l.submittedAt = nowIso(); l.doerRemark = str(b.remark); l.task = task.en; l.doer = task.doer;
          if (str(b.tech)) l.tech = str(b.tech).slice(0, 80);   // kaun technician aaya (electrician / plumber visit)
          l.late = isLate(task, due, l.submittedAt);
          tx.set(ref, Object.assign({}, l, { updatedAt: FV.serverTimestamp() }));
          return l;
        });
      });
    }).then(function (l) { return { ok: true, log: l }; });
  }

  function review(b) {
    if (!isBoss()) return Promise.reject(E('Permission denied'));
    var d = str(b.decision);
    if (d !== 'ok' && d !== 'redo') return Promise.reject(E('Decision galat hai'));
    if (d === 'redo' && !str(b.remark)) return Promise.reject(E('Redo ke liye remark likhein'));
    var ref = logRef(str(b.entryId));
    return db.runTransaction(function (tx) {
      return tx.get(ref).then(function (s) {
        if (!s.exists) throw E('Entry nahi mili');
        var l = normLog(s.data());
        if (l.code !== 'done' && l.code !== 'nd') throw E('Ye entry review ke liye nahi hai');
        if (l.doneBy === ME.id && ME.role !== 'md') throw E('Apna khud ka kaam aap approve nahi kar sakte — MD karenge');
        l.code = d; l.remark = str(b.remark); l.checkedBy = ME.id; l.checkedAt = nowIso();
        tx.update(ref, { code: l.code, remark: l.remark, checkedBy: l.checkedBy, checkedAt: l.checkedAt, updatedAt: FV.serverTimestamp() });
        return l;
      });
    }).then(function (l) { return { ok: true, log: l }; });
  }

  function reviewQueueFromDocs(docs) {
    var tm = {}; TASKS.forEach(function (t) { tm[t.id] = t; });
    var out = docs.map(function (l) { return { log: l, task: tm[l.taskId] || null, canReview: l.doneBy !== ME.id || ME.role === 'md' }; });
    out.sort(function (a, b) { return a.log.submittedAt < b.log.submittedAt ? -1 : 1; });
    return out;
  }
  function reviewQueue() {
    if (!isBoss()) return Promise.resolve([]);
    return db.collection('logs').where('code', 'in', ['done', 'nd']).get().then(function (r) {
      return reviewQueueFromDocs(r.docs.map(function (d) { return normLog(d.data()); }));
    });
  }

  function history(b) {
    var q = db.collection('logs').where('taskId', '==', str(b.taskId));
    if (!isBoss()) q = q.where('doer', '==', ME.id);
    return q.get().then(function (r) {
      var a = r.docs.map(function (d) { return normLog(d.data()); });
      a.sort(function (x, y) { return x.due < y.due ? 1 : -1; });
      return { ok: true, items: a.slice(0, Math.min(+b.limit || 20, 100)) };
    });
  }

  /* ---------------------------- attendance ---------------------------- */
  function normAtt(d) {
    return { entryId: str(d.entryId), date: str(d.date), staffId: str(d.staffId), inAt: str(d.inAt), outAt: str(d.outAt), inPhoto: str(d.inPhoto),
      name: str(d.name), outPhoto: str(d.outPhoto), inLoc: str(d.inLoc), outLoc: str(d.outLoc), hours: str(d.hours), late: !!d.late };
  }
  function attendance(b) {
    var type = str(b.type), D = today(), id = ME.id + '@' + D;
    var ref = db.collection('attendance').doc(id);
    var loc = (b.lat && b.lng) ? (Number(b.lat).toFixed(6) + ',' + Number(b.lng).toFixed(6)) : '';
    return ref.get().then(function (s) {
      var a = s.exists ? normAtt(s.data()) : null;
      if (type === 'in') {
        if (a && a.inAt) throw E('Aaj ki check-in ho chuki hai');
        if (!b.photo) throw E('Selfie zaroori hai');
        return uploadPhoto(b.photo, 'selfie_in_' + ME.id + '_' + D).then(function (ph) {
          a = { entryId: id, date: D, staffId: ME.id, inAt: nowIso(), outAt: '', inPhoto: ph, name: ME.name, outPhoto: '', inLoc: loc, outLoc: '', hours: '', late: false };
          return ref.set(Object.assign({}, a, { updatedAt: FV.serverTimestamp() })).then(function () { return a; });
        });
      }
      if (type === 'out') {
        if (!a || !a.inAt) throw E('Pehle check-in karein');
        if (a.outAt) throw E('Aaj ki check-out ho chuki hai');
        var p = b.photo ? uploadPhoto(b.photo, 'selfie_out_' + ME.id + '_' + D) : Promise.resolve('');
        return p.then(function (ph) {
          a.outAt = nowIso(); a.outPhoto = ph; a.outLoc = loc;
          a.hours = ((new Date(a.outAt) - new Date(a.inAt)) / 3600000).toFixed(2);
          return ref.update({ outAt: a.outAt, outPhoto: a.outPhoto, outLoc: a.outLoc, hours: a.hours, updatedAt: FV.serverTimestamp() }).then(function () { return a; });
        });
      }
      throw E('Type galat hai');
    }).then(function (a) { return { ok: true, att: a }; });
  }
  function attendanceList(from, to) {
    if (!isBoss()) {
      var ids = []; for (var d = from; d <= to && ids.length < 62; d = dAdd(d, 1)) ids.push(ME.id + '@' + d);
      return Promise.all(ids.map(function (id) { return db.collection('attendance').doc(id).get(); }))
        .then(function (r) { return r.filter(function (s) { return s.exists; }).map(function (s) { return normAtt(s.data()); }); });
    }
    return db.collection('attendance').where('date', '>=', from).where('date', '<=', to).get()
      .then(function (r) { return r.docs.map(function (s) { return normAtt(s.data()); }); });
  }

  /* ----------------------------- requests ----------------------------- */
  function normReq(d) {
    return { id: str(d.id), task: str(d.task), place: str(d.place), raisedBy: str(d.raisedBy), raisedAt: str(d.raisedAt), code: str(d.code) || 'open',
      allotTo: str(d.allotTo), due: str(d.due), photo: str(d.photo), donePhoto: str(d.donePhoto), doneAt: str(d.doneAt), remark: str(d.remark),
      checkedBy: str(d.checkedBy), checkedAt: str(d.checkedAt), priority: str(d.priority) || 'Normal', details: str(d.details), doneRemark: str(d.doneRemark) };
  }
  function sortReqs(a) { a.sort(function (x, y) { return x.raisedAt < y.raisedAt ? 1 : -1; }); return a; }
  function requestsQueryList() {
    if (isBoss()) return [db.collection('requests').orderBy('raisedAt', 'desc').limit(300)];
    return [db.collection('requests').where('raisedBy', '==', ME.id), db.collection('requests').where('allotTo', '==', ME.id)];
  }
  function mergeReqSnaps(snaps) {
    var m = {};
    snaps.forEach(function (r) { if (r) r.docs.forEach(function (d) { m[d.id] = normReq(d.data()); }); });
    var cutoff = dAdd(today(), -60);
    return sortReqs(Object.keys(m).map(function (k) { return m[k]; }).filter(function (q) {
      return ['ok', 'cancel'].indexOf(q.code) < 0 || q.raisedAt.slice(0, 10) >= cutoff;
    }));
  }
  function requests() { return Promise.all(requestsQueryList().map(function (q) { return q.get(); })).then(mergeReqSnaps); }

  function requestCreate(b) {
    var task = str(b.task);
    if (!task) return Promise.reject(E('Kya kaam/shikayat hai, likhein'));
    var sm = staffMap();
    var allotTo = isBoss() ? str(b.allotTo) : '';
    if (allotTo && !sm[allotTo]) return Promise.reject(E('Staff nahi mila'));
    var D = today().replace(/-/g, '');
    var p = b.photo ? uploadPhoto(b.photo, 'req_' + D + '_' + ME.id) : Promise.resolve('');
    return p.then(function (ph) {
      var ctr = db.collection('meta').doc('req-' + D);
      return db.runTransaction(function (tx) {
        return tx.get(ctr).then(function (c) {
          var n = (c.exists ? +c.data().n : 0) + 1;
          var q = { id: 'R' + D + '-' + pad(n), task: task, place: str(b.place), raisedBy: ME.id, raisedAt: nowIso(), code: 'open', allotTo: '', due: '',
            photo: ph, donePhoto: '', doneAt: '', remark: '', checkedBy: '', checkedAt: '',
            priority: ['High', 'Normal', 'Low'].indexOf(str(b.priority)) >= 0 ? str(b.priority) : 'Normal', details: str(b.details), doneRemark: '' };
          if (allotTo) { q.allotTo = allotTo; q.due = validDate(str(b.due)) ? str(b.due) : today(); q.code = 'allotted'; }
          tx.set(ctr, { n: n });
          tx.set(db.collection('requests').doc(q.id), Object.assign({}, q, { updatedAt: FV.serverTimestamp() }));
          return q;
        });
      });
    }).then(function (q) { return { ok: true, request: q }; });
  }

  function requestAction(b) {
    var ref = db.collection('requests').doc(str(b.id));
    var act = str(b.act), boss = isBoss(), sm = staffMap();
    var pre = Promise.resolve('');
    if (act === 'done') {
      if (!b.photo) return Promise.reject(E('Kaam hone ki photo zaroori hai'));
      pre = ref.get().then(function (s) {
        if (!s.exists) throw E('Request nahi mili');
        var q = normReq(s.data());
        if (q.allotTo !== ME.id && !boss) throw E('Ye kaam aapko allot nahi hai');
        if (q.code !== 'allotted' && q.code !== 'redo') throw E('Is request par abhi "done" nahi kar sakte');
        return uploadPhoto(b.photo, 'req_done_' + q.id);
      });
    }
    return pre.then(function (ph) {
      return db.runTransaction(function (tx) {
        return tx.get(ref).then(function (s) {
          if (!s.exists) throw E('Request nahi mili');
          var q = normReq(s.data());
          if (act === 'allot') {
            if (!boss) throw E('Permission denied');
            if (['ok', 'cancel'].indexOf(q.code) >= 0) throw E('Request band ho chuki hai');
            var to = str(b.allotTo); if (!sm[to]) throw E('Staff chunein');
            var due = str(b.due) || today(); if (!validDate(due)) throw E('Due date galat hai');
            q.allotTo = to; q.due = due; q.code = 'allotted'; if (str(b.remark)) q.remark = str(b.remark);
          } else if (act === 'done') {
            if (q.allotTo !== ME.id && !boss) throw E('Ye kaam aapko allot nahi hai');
            if (q.code !== 'allotted' && q.code !== 'redo') throw E('Is request par abhi "done" nahi kar sakte');
            q.donePhoto = ph; q.doneAt = nowIso(); q.doneRemark = str(b.remark); q.code = 'done';
          } else if (act === 'check') {
            if (!boss) throw E('Permission denied');
            if (q.code !== 'done') throw E('Pehle kaam "done" hona chahiye');
            var d = str(b.decision);
            if (d !== 'ok' && d !== 'redo') throw E('Decision galat hai');
            if (d === 'redo' && !str(b.remark)) throw E('Redo ke liye remark likhein');
            q.code = d; q.remark = str(b.remark); q.checkedBy = ME.id; q.checkedAt = nowIso();
          } else if (act === 'cancel') {
            if (!boss && q.raisedBy !== ME.id) throw E('Permission denied');
            if (q.code === 'ok' || q.code === 'cancel') throw E('Request band ho chuki hai');
            q.code = 'cancel'; q.remark = str(b.remark) || q.remark; q.checkedBy = ME.id; q.checkedAt = nowIso();
          } else throw E('Action galat hai');
          tx.set(ref, Object.assign({}, q, { updatedAt: FV.serverTimestamp() }));
          return q;
        });
      });
    }).then(function (q) { return { ok: true, request: q }; });
  }

  /* ----------------------------- masters ------------------------------ */
  function saveTask(t) {
    if (!isBoss()) return Promise.reject(E('Permission denied'));
    if (!t) return Promise.reject(E('Task data missing'));
    var en = str(t.en); if (!en) return Promise.reject(E('Task ka naam (English) zaroori hai'));
    var freq = str(t.freq).toLowerCase(); if (FREQS.indexOf(freq) < 0) return Promise.reject(E('Frequency galat hai'));
    var first = str(t.first); if (!validDate(first)) return Promise.reject(E('First due date galat hai'));
    var doer = str(t.doer); if (!staffMap()[doer]) return Promise.reject(E('Doer staff ID nahi mila: ' + doer));
    var fin = str(t.finishBy || '18:00').slice(0, 5); if (!/^\d{2}:\d{2}$/.test(fin)) return Promise.reject(E('Finish by time galat hai (HH:MM)'));
    var steps = (t.steps || []).map(function (x) { return { en: str(x.en), hi: str(x.hi) }; }).filter(function (x) { return x.en || x.hi; });
    var id = str(t.id);
    var sm0 = staffMap()[doer], oldT = id ? TASKS.filter(function (x) { return x.id === id; })[0] : null;
    if (sm0 && sm0.active === false && (!oldT || oldT.doer !== doer)) return Promise.reject(E('Ye staff inactive hai, isko naya task assign nahi kar sakte: ' + doer));
    var doc = { id: id, en: en, hi: str(t.hi), place: str(t.place), doer: doer, freq: freq, first: first, finishBy: fin, steps: steps,
      skipSunday: !!t.skipSunday, active: t.active !== false, photoReq: t.photoReq !== false };
    var write;
    if (id) {
      write = db.collection('tasks').doc(id).set(Object.assign({}, doc, { updatedAt: FV.serverTimestamp() }));
    } else {
      // Naya task: ID transaction ke andar server par check hoti hai — do device ek saath save karein to bhi overwrite nahi hoga
      var prefix = (str(t.place).charAt(0) || 't').toLowerCase().replace(/[^a-z]/, 't');
      var ids = {}; TASKS.forEach(function (x) { ids[x.id] = 1; });
      var n0 = 1; while (ids[prefix + n0]) n0++;
      var tombRef = db.collection('meta').doc('taskTomb'), tomb = {};
      write = db.runTransaction(function (tx) {
        function tryN(n, guard) {
          if (guard > 200) throw E('Nayi Task ID nahi ban payi, dobara try karein');
          var ref = db.collection('tasks').doc(prefix + n);
          return tx.get(ref).then(function (snap) {
            if (snap.exists || ids[prefix + n] || tomb[prefix + n]) return tryN(n + 1, guard + 1);   // delete hue task ki ID dobara nahi
            doc.id = prefix + n;
            tx.set(ref, Object.assign({}, doc, { updatedAt: FV.serverTimestamp() }));
          });
        }
        return tx.get(tombRef).then(function (t) {
          tomb = {}; ((t.exists && t.data().ids) || []).forEach(function (x) { tomb[x] = 1; });
          return tryN(n0, 0);
        });
      }).then(function () { id = doc.id; });
    }
    return write.then(function () {
      var i = TASKS.findIndex(function (x) { return x.id === id; });
      if (i >= 0) TASKS[i] = normTask(doc); else TASKS.push(normTask(doc));
      if (!oldT || oldT.doer === doer) return { ok: true, id: id };
      return moveOpenLogs(id, doer).then(function (n) { return { ok: true, id: id, movedLogs: n }; },
        function (e) { console.warn('[MD] open entries not moved:', e && (e.code || e.message) || e); return { ok: true, id: id, movedLogs: 0, moveError: true }; });
    });
  }

  /* ----------------------------- delete task ---------------------------- */
  // Sirf MD. Review ke liye pending (submitted / not-done) entry ho to delete nahi hoga.
  // Purani history (logs) safe rehti hai. ID "meta/taskTomb" me jati hai taaki naye task ko ye ID dobara na mile.
  function deleteTask(b) {
    if (!ME || ME.role !== 'md') return Promise.reject(E('Permission denied — task sirf MD delete kar sakte hain'));
    var id = str(b.id);
    if (!id) return Promise.reject(E('Task ID missing'));
    return db.collection('tasks').doc(id).get({ source: 'server' }).then(function (snap) {
      if (!snap.exists) throw E('Task nahi mila: ' + id);
      return db.collection('logs').where('taskId', '==', id).get();
    }).then(function (r) {
      var pend = r.docs.map(function (d) { return normLog(d.data()); }).filter(function (l) { return l.code === 'done' || l.code === 'nd'; });
      if (pend.length) throw E('Is task ki ' + pend.length + ' entry Review me pending hai (' + pend.slice(0, 3).map(function (l) { return l.due; }).join(', ') + (pend.length > 3 ? '…' : '') + '). Pehle Review me Approve / Redo karein, phir delete karein.');
      var batch = db.batch();
      batch.delete(db.collection('tasks').doc(id));
      batch.set(db.collection('meta').doc('taskTomb'), { ids: FV.arrayUnion(id), updatedAt: FV.serverTimestamp() }, { merge: true });
      return batch.commit();
    }).then(function () {
      TASKS = TASKS.filter(function (x) { return x.id !== id; });
      return { ok: true, id: id };
    });
  }

  // Task reassign: adhuri entries (pending / in progress / redo) naye doer ko; submitted / approved / not-done purane doer ke naam rehti hain
  function moveOpenLogs(taskId, newDoer) {
    return db.collection('logs').where('taskId', '==', taskId).get().then(function (r) {
      var open = r.docs.filter(function (d) { var c = str(d.data().code); return (c === '' || c === 'part' || c === 'redo') && str(d.data().doer) !== newDoer; });
      return Promise.all(chunk(open, 400).map(function (c) {
        var b = db.batch();
        c.forEach(function (d) { b.update(d.ref, { doer: newDoer, updatedAt: FV.serverTimestamp() }); });
        return b.commit();
      })).then(function () { return open.length; });
    });
  }

  // secondary app so creating a user doesn't log out the MD
  var sec = null;
  function createAuthUser(id, pw) {
    if (!sec) { sec = firebase.initializeApp(CFG.FIREBASE, 'md-secondary'); if (CFG.AUTH_EMULATOR) sec.auth().useEmulator(CFG.AUTH_EMULATOR, { disableWarnings: true }); }
    return sec.auth().createUserWithEmailAndPassword(emailOf(id), fbPw(pw)).then(function () { return sec.auth().signOut(); });
  }
  function saveStaff(s) {
    if (!ME || ME.role !== 'md') return Promise.reject(E('Permission denied'));
    if (!s) return Promise.reject(E('Staff data missing'));
    var id = str(s.id).toLowerCase().replace(/\s+/g, '');
    if (!/^[a-z0-9_.-]{2,20}$/.test(id)) return Promise.reject(E('Staff ID 2-20 akshar (a-z, 0-9) ka ho'));
    var role = str(s.role).toLowerCase();
    if (['md', 'supervisor', 'doer'].indexOf(role) < 0) return Promise.reject(E('Role galat hai'));
    var name = str(s.name); if (!name) return Promise.reject(E('Naam zaroori hai'));
    var existing = staffMap()[id];
    if (s.isNew && existing) return Promise.reject(E('Ye Staff ID pehle se hai'));
    if (existing && id === ME.id && (role !== 'md' || s.active === false)) return Promise.reject(E('Apna khud ka MD access band nahi kar sakte'));
    var pw = str(s.password);
    if (!existing && pw.length < 4) return Promise.reject(E('Password kam se kam 4 akshar ka ho'));
    if (pw && pw.length < 4) return Promise.reject(E('Password kam se kam 4 akshar ka ho'));
    var doc = { id: id, name: name, job: str(s.job), role: role, place: str(s.place), phone: str(s.phone), active: s.active !== false };
    var p = Promise.resolve();
    if (!existing) {
      // server se fresh check: dusre device/tab se same ID pehle ban chuki ho to purane staff ka password overwrite na ho
      p = db.collection('staff').doc(id).get({ source: 'server' }).then(function (snap) {
        if (snap.exists) throw E('Ye Staff ID (' + id + ') pehle se hai — page refresh karke dekhein');
      });
      p = p.then(function () { return createAuthUser(id, pw).catch(function (e) {
        if (e && e.code === 'auth/email-already-in-use') return gas('setPassword', { staffId: id, password: pw });   // pehle delete hua staff dobara add
        throw e;
      }); });
    } else if (pw) {
      p = gas('setPassword', { staffId: id, password: pw });
    }
    return p.then(function () { return db.collection('staff').doc(id).set(Object.assign({}, doc, { updatedAt: FV.serverTimestamp() })); })
      .then(function () {
        var i = STAFF.findIndex(function (x) { return x.id === id; });
        if (i >= 0) STAFF[i] = pubStaff(doc); else STAFF.push(pubStaff(doc));
        publishLoginList();
        return { ok: true, id: id };
      });
  }

  /* ------------------- login dropdown (public list) ------------------- */
  // Only Staff ID + Name of ACTIVE staff are published (no phone/role) so the
  // login screen can show a dropdown before sign-in. MD keeps it in sync.
  var LOGIN_DOC = function () { return db.collection('public').doc('staffList'); };
  function loginListFromStaff() {
    return STAFF.filter(function (s) { return s.active; })
      .map(function (s) { return { id: s.id, name: s.name || s.id }; })
      .sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : (a.id < b.id ? -1 : 1); });
  }
  function publishLoginList() {
    if (!ME || ME.role !== 'md') return Promise.resolve(false);
    var list = loginListFromStaff();
    return LOGIN_DOC().get().then(function (s) {
      var cur = s.exists && Array.isArray(s.data().list) ? s.data().list : null;
      if (cur && JSON.stringify(cur) === JSON.stringify(list)) return false;
      return LOGIN_DOC().set({ list: list, updatedAt: FV.serverTimestamp() }).then(function () { return true; });
    }).catch(function (e) { console.warn('[MD] login list not published (check Firestore rule for /public):', e && e.code || e); return false; });
  }
  function loginList() {
    function norm(s) {
      var l = s && s.exists && Array.isArray(s.data().list) ? s.data().list : [];
      return l.filter(function (x) { return x && x.id; }).map(function (x) { return { id: str(x.id).toLowerCase(), name: str(x.name) || str(x.id) }; });
    }
    function withTimeout(p, ms) { return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(E('timeout')); }, ms); })]); }
    // 1) Firestore public doc (fast)  2) Apps Script web app (backup, no Firestore rule needed)  3) offline cache
    function fromGas() {
      var url = CFG.PHOTO_API_URL;
      if (!url) return Promise.reject(E('PHOTO_API_URL missing'));
      return withTimeout(fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 'action=staffList&t=' + Date.now(), { redirect: 'follow' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j || !j.ok || !Array.isArray(j.list)) throw E((j && j.error) || 'Apps Script staffList not available (redeploy web app)');
          return j.list.filter(function (x) { return x && x.id; }).map(function (x) { return { id: str(x.id).toLowerCase(), name: str(x.name) || str(x.id) }; });
        }), 12000);
    }
    return withTimeout(LOGIN_DOC().get({ source: 'server' }).then(norm), 7000)
      .then(function (l) { if (!l.length) throw E('public/staffList empty'); return l; })
      .catch(function (e) {
        console.warn('[MD] login list (Firestore):', e && (e.code || e.message) || e);
        return fromGas().catch(function (e2) {
          console.warn('[MD] login list (Apps Script):', e2 && e2.message || e2);
          return LOGIN_DOC().get({ source: 'cache' }).then(norm, function () { return []; });
        });
      });
  }

  /* ---------------------------- delete staff --------------------------- */
  function deleteStaff(b) {
    if (!ME || ME.role !== 'md') return Promise.reject(E('Permission denied'));
    var id = str(b.id).toLowerCase();
    var s = staffMap()[id];
    if (!s) return Promise.reject(E('Staff nahi mila: ' + id));
    if (id === ME.id) return Promise.reject(E('Aap khud ka account delete nahi kar sakte'));
    if (s.role === 'md' && !STAFF.some(function (x) { return x.id !== id && x.role === 'md' && x.active; }))
      return Promise.reject(E('Kam se kam ek active MD hona zaroori hai'));
    // fresh check from server: active tasks / open requests assigned to this staff
    return Promise.all([
      db.collection('tasks').where('doer', '==', id).get(),
      db.collection('requests').where('allotTo', '==', id).get()
    ]).then(function (r) {
      var activeTasks = r[0].docs.map(function (d) { return normTask(Object.assign({ id: d.id }, d.data())); }).filter(function (t) { return t.active; });
      var openReq = r[1].docs.map(function (d) { return normReq(d.data()); }).filter(function (q) { return ['allotted', 'redo', 'done'].indexOf(q.code) >= 0; });
      if (activeTasks.length) throw E(s.name + ' ke paas ' + activeTasks.length + ' active task hain (' + activeTasks.slice(0, 5).map(function (t) { return t.id; }).join(', ') + (activeTasks.length > 5 ? '…' : '') + '). Pehle Task Master me ye task dusre staff ko assign karein ya inactive karein.');
      if (openReq.length) throw E(s.name + ' ko ' + openReq.length + ' open request allot hain (' + openReq.slice(0, 5).map(function (q) { return q.id; }).join(', ') + '). Pehle inhe dusre staff ko allot karein ya close/cancel karein.');
      return db.collection('staff').doc(id).delete();
    }).then(function () {
      STAFF = STAFF.filter(function (x) { return x.id !== id; });
      publishLoginList();
      return { ok: true, id: id };
    });
  }
  function changePassword(b) {
    var u = auth.currentUser;
    var np = str(b.newPassword);
    if (np.length < 4) return Promise.reject(E('Naya password kam se kam 4 akshar ka ho'));
    var cred = firebase.auth.EmailAuthProvider.credential(u.email, fbPw(str(b.oldPassword)));
    return u.reauthenticateWithCredential(cred).catch(function () { throw E('Purana password galat hai'); })
      .then(function () { return u.updatePassword(fbPw(np)); }).then(function () { return { ok: true }; });
  }

  /* ----------------------------- reports ------------------------------ */
  function logsInRange(from, to) {
    return db.collection('logs').where('due', '>=', from).where('due', '<=', to).get().then(function (r) {
      var m = {}; r.docs.forEach(function (d) { var l = normLog(d.data()); m[l.entryId] = l; }); return m;
    });
  }
  function checkRange(from, to) {
    if (!validDate(from) || !validDate(to) || from > to) throw E('Date range galat hai');
    if (dDiff(to, from) > 92) throw E('Report max 3 mahine ki ho sakti hai');
  }
  function report(from, to) {
    if (!isBoss()) return Promise.reject(E('Permission denied'));
    try { checkRange(from, to); } catch (e) { return Promise.reject(e); }
    var T = today();
    var tasks = TASKS.filter(function (t) { return t.active; });
    var sm = staffMap();
    return Promise.all([logsInRange(from, to), attendanceList(from, to)]).then(function (r) {
      var lm = r[0], atts = r[1];
      var per = {}, byDate = {}, byPlace = {};
      function bucket(m, k) { return m[k] || (m[k] = { due: 0, approved: 0, submitted: 0, notDone: 0, pending: 0, missed: 0, late: 0, redo: 0 }); }
      for (var D = from; D <= to && D <= T; D = dAdd(D, 1)) {
        tasks.forEach(function (t) {
          if (!isDue(t, D)) return;
          var l = lm[t.id + '@' + D], c = l ? l.code : '';
          [bucket(per, t.doer), bucket(byDate, D), bucket(byPlace, t.place || '-')].forEach(function (b) {
            b.due++;
            if (c === 'ok') b.approved++;
            else if (c === 'done') b.submitted++;
            else if (c === 'nd') b.notDone++;
            else {
              if (c === 'redo') b.redo++;
              if (t.freq === 'daily') { if (D < T) b.missed++; else b.pending++; }
              else if (D < T && occurrence(t, T) !== D) b.missed++;
              else b.pending++;
            }
            if (l && l.late && (c === 'ok' || c === 'done')) b.late++;
          });
        });
      }
      var att = {};
      atts.forEach(function (a) { if (a.inAt) att[a.staffId] = (att[a.staffId] || 0) + 1; });
      var staff = Object.keys(per).map(function (id) {
        var b = per[id], s = sm[id] || {}, dn = b.approved + b.submitted;
        return { id: id, name: s.name || id, role: s.role || '', place: s.place || '', due: b.due, approved: b.approved, submitted: b.submitted,
          notDone: b.notDone, pending: b.pending, missed: b.missed, late: b.late, redo: b.redo, pct: b.due ? Math.round(dn * 100 / b.due) : 0, presentDays: att[id] || 0 };
      }).sort(function (a, b) { return b.pct - a.pct; });
      return { ok: true, from: from, to: to, staff: staff, byDate: byDate, byPlace: byPlace };
    });
  }
  function missed(from, to) {
    if (!isBoss()) return Promise.reject(E('Permission denied'));
    try { checkRange(from, to); } catch (e) { return Promise.reject(e); }
    var T = today(), sm = staffMap();
    var tasks = TASKS.filter(function (t) { return t.active; });
    return logsInRange(from, to).then(function (lm) {
      var out = [];
      for (var D = from; D <= to && D < T; D = dAdd(D, 1)) {
        tasks.forEach(function (t) {
          if (!isDue(t, D)) return;
          var l = lm[t.id + '@' + D], c = l ? l.code : '';
          if (c === 'ok' || c === 'done' || c === 'nd') return;
          if (t.freq !== 'daily' && occurrence(t, T) === D) return;
          out.push({ date: D, taskId: t.id, task: t.en, hi: t.hi, place: t.place, doer: t.doer, doerName: (sm[t.doer] || {}).name || t.doer, freq: t.freq, code: c });
        });
      }
      return { ok: true, items: out };
    });
  }

  /* ---------------------------- live updates -------------------------- */
  function stopLive() { listeners.forEach(function (u) { try { u(); } catch (e) {} }); listeners = []; }
  function startLive() {
    stopLive();
    var T = today();
    var lq = db.collection('logs').where('due', '==', T);
    if (!isBoss()) lq = db.collection('logs').where('doer', '==', ME.id).where('due', '==', T);
    var first1 = true;
    listeners.push(lq.onSnapshot(function () { if (first1) { first1 = false; return; } emit('logs'); }, function () {}));
    if (isBoss()) {
      var first2 = true;
      listeners.push(db.collection('logs').where('code', 'in', ['done', 'nd']).onSnapshot(function (r) {
        var q = reviewQueueFromDocs(r.docs.map(function (d) { return normLog(d.data()); }));
        if (first2) { first2 = false; return; }
        emit('review', q);
      }, function () {}));
    }
    // Live attendance (MD / Supervisor): check-in / check-out hote hi screen update + toast
    if (isBoss()) {
      var prevAtt = null;
      listeners.push(db.collection('attendance').where('date', '==', T).onSnapshot(function (r) {
        if (!prevAtt && r.metadata.fromCache) return;          // pehla server snapshot hi base banega
        var items = r.docs.map(function (d) { return normAtt(d.data()); }), news = [];
        if (prevAtt) items.forEach(function (a) {
          var p = prevAtt[a.entryId];
          if (a.inAt && !(p && p.inAt)) news.push({ type: 'in', att: a });
          else if (a.outAt && !(p && p.outAt)) news.push({ type: 'out', att: a });
        });
        var first = !prevAtt;
        prevAtt = {}; items.forEach(function (a) { prevAtt[a.entryId] = a; });
        if (!first) emit('attendance', { date: T, items: items, news: news });
      }, function () {}));
    }
    var qs = requestsQueryList(), latest = qs.map(function () { return null; }), seen = qs.map(function () { return false; });
    qs.forEach(function (q, i) {
      listeners.push(q.onSnapshot(function (r) {
        var wasReady = seen.every(Boolean);
        latest[i] = r; seen[i] = true;
        if (wasReady) emit('requests', mergeReqSnaps(latest));
      }, function () {}));
    });
  }

  /* ------------------------------ router ------------------------------ */
  function login(b) {
    var id = str(b.id).toLowerCase(), pw = str(b.password);
    if (!id || !pw) return Promise.reject(E('Staff ID aur password daalein'));
    return auth.signInWithEmailAndPassword(emailOf(id), fbPw(pw)).catch(function (e) {
      var c = e && e.code || '';
      if (c === 'auth/too-many-requests') throw E('Bahut galat koshish. Thodi der baad try karein.');
      if (c === 'auth/user-disabled') throw E('Ye account band (inactive) hai');
      if (c === 'auth/network-request-failed') throw E('Internet / server se connect nahi ho paya');
      throw E('Galat Staff ID ya password');
    }).then(loadMe).then(function (me) { return { ok: true, token: 'firebase', user: me }; });
  }

  function boot() {
    return syncClock().then(function () { return loadMe(); }).then(function () { return Promise.all([loadStaff(), loadTasks()]); }).then(function () {
      var T = today();
      return Promise.all([agenda(T), attendanceList(T, T), requests(), reviewQueue()]).then(function (r) {
        var places = {};
        TASKS.forEach(function (t) { if (t.place) places[t.place] = 1; });
        STAFF.forEach(function (s) { if (s.place && s.place !== 'Both') places[s.place] = 1; });
        startLive();
        publishLoginList();
        return { ok: true, today: T, now: nowIso(), me: ME, staff: isBoss() ? STAFF : STAFF.filter(function (s) { return s.active; }),
          places: Object.keys(places).sort(), tasks: TASKS.slice(), agenda: r[0], attendance: r[1], requests: r[2], reviewQueue: r[3] };
      });
    });
  }

  var ROUTES = {
    login: login,
    boot: boot,
    agenda: function (b) { return agenda(b.date || today(), b.staffId).then(function (items) { return { ok: true, date: b.date, items: items }; }); },
    saveStep: saveStep,
    submitTask: submitTask,
    review: review,
    reviewQueue: function () { return reviewQueue().then(function (items) { return { ok: true, items: items }; }); },
    attendance: attendance,
    attendanceList: function (b) { var f = b.from || today(); return attendanceList(f, b.to || f).then(function (items) { return { ok: true, items: items }; }); },
    requestCreate: requestCreate,
    requestAction: requestAction,
    requests: function () { return requests().then(function (items) { return { ok: true, items: items }; }); },
    saveTask: function (b) { return saveTask(b.task); },
    tasks: function () { return loadTasks().then(function () { return { ok: true, items: TASKS.slice() }; }); },
    saveStaff: function (b) { return saveStaff(b.staff); },
    deleteStaff: deleteStaff,
    deleteTask: deleteTask,
    changePassword: changePassword,
    report: function (b) { return report(b.from, b.to); },
    missed: function (b) { return missed(b.from, b.to); },
    photo: function (b) { return getPhoto(b.id, { cacheOnly: !!b.cacheOnly }); },
    history: history
  };

  function friendly(e) {
    var c = e && e.code || '';
    if (c === 'permission-denied') return E('Permission nahi hai (Firestore rules). Supervisor/MD se sampark karein.');
    if (c === 'unavailable') return E('Internet / server se connect nahi ho paya');
    if (c === 'auth/requires-recent-login') return E('Dobara login karke try karein');
    return e instanceof Error ? e : E(String(e && e.message || e));
  }

  window.MDAPI = {
    call: function (action, data) {
      var f = ROUTES[action];
      if (!f) return Promise.reject(E('Unknown action: ' + action));
      if (action !== 'login' && !auth.currentUser) return Promise.reject(E('AUTH: Dobara login karein'));
      try { return Promise.resolve(f(data || {})).catch(function (e) { throw friendly(e); }); }
      catch (e) { return Promise.reject(friendly(e)); }
    },
    ready: function () {
      return new Promise(function (res) { var u = auth.onAuthStateChanged(function (user) { u(); res(!!user); }); });
    },
    logout: function () { stopLive(); ME = null; return auth.signOut(); },
    loginList: function () { return loginList(); },
    onChange: function (f) { subs.push(f); },
    photoWorker: photoWorker,
    _logic: { occurrence: occurrence, isLate: isLate, today: today, dAdd: dAdd }
  };
})();
