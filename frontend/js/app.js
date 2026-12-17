/* Maintenance Desk — frontend (no build step). RMA FINANCE PRIVATE LIMITED
 * Full UI/UX upgrade. All logic, API contracts and data shapes unchanged.
 */
(function () {
  'use strict';

  var CFG = window.MD_CONFIG || {};
  var LS = {
    get: function (k) { try { return localStorage.getItem('md_' + k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem('md_' + k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem('md_' + k); } catch (e) {} }
  };

  /* ------------------------------ i18n ------------------------------ */
  var I = {
    today: ['Today', 'आज'], myTasks: ['My Tasks', 'मेरे काम'], attendance: ['Attendance', 'हाज़िरी'], requests: ['Requests', 'शिकायत / काम'],
    profile: ['Profile', 'प्रोफ़ाइल'], dashboard: ['Dashboard', 'डैशबोर्ड'], review: ['Review', 'जाँच'], board: ['Task Board', 'टास्क बोर्ड'],
    reports: ['Reports', 'रिपोर्ट'], tasks: ['Task Master', 'टास्क मास्टर'], staff: ['Staff', 'स्टाफ'], logout: ['Logout', 'लॉग आउट'],
    pending: ['Pending', 'बाकी'], part: ['In progress', 'चालू'], done: ['Submitted', 'जमा किया'], ok: ['Approved', 'मंज़ूर'], redo: ['Redo', 'दोबारा करें'],
    nd: ['Not done', 'नहीं हुआ'], overdue: ['Overdue', 'देर हो गई'], carried: ['Carried forward', 'पिछला बाकी'],
    finishBy: ['Finish by', 'समय सीमा'], takePhoto: ['Take photo', 'फोटो लें'], retake: ['Retake', 'फिर से फोटो'], na: ['N/A', 'लागू नहीं'],
    submit: ['Submit', 'जमा करें'], notDone: ["Couldn't do", 'नहीं हो पाया'], remark: ['Remark', 'टिप्पणी'], close: ['Close', 'बंद करें'],
    steps: ['Checklist', 'चेकलिस्ट'], finalPhoto: ['Work photo', 'काम की फोटो'], allDone: ['All done for today!', 'आज के सारे काम पूरे!'],
    noTasks: ['No tasks for this day', 'इस दिन कोई काम नहीं'], checkIn: ['Check in', 'हाज़िरी लगाएं'], checkOut: ['Check out', 'छुट्टी करें'],
    selfie: ['Take selfie', 'सेल्फ़ी लें'], inAt: ['In', 'आए'], outAt: ['Out', 'गए'], raise: ['New request', 'नई शिकायत'],
    what: ['What needs to be done?', 'क्या काम / समस्या है?'], place: ['Place', 'जगह'], priority: ['Priority', 'ज़रूरी'], details: ['Details', 'विवरण'],
    photoOpt: ['Photo (optional)', 'फोटो (वैकल्पिक)'], save: ['Save', 'सेव करें'], markDone: ['Mark done', 'काम पूरा'], cancel: ['Cancel', 'रद्द करें'],
    approve: ['Approve', 'मंज़ूर'], sendBack: ['Send back (Redo)', 'दोबारा भेजें'], allot: ['Allot', 'सौंपें'], refresh: ['Refresh', 'रीफ़्रेश'],
    progress: ["Today's progress", 'आज की प्रगति'], password: ['Change password', 'पासवर्ड बदलें'], lang: ['हिं', 'EN'],
    supRemark: ['Supervisor remark', 'सुपरवाइज़र की टिप्पणी'], stepPending: ['Pending', 'बाकी'], naReason: ['Reason for N/A', 'लागू नहीं का कारण'],
    reasonNotDone: ['Why could it not be done?', 'काम क्यों नहीं हुआ?'], submitted: ['Submitted — waiting for check', 'जमा हो गया — जाँच बाकी'],
    approved: ['Approved', 'मंज़ूर हो गया']
  };
  function t(k) { var e = I[k]; if (!e) return k; return S.lang === 'hi' ? e[1] : e[0]; }

  /* ------------------------------ state ----------------------------- */
  var S = {
    token: null, me: null, lang: LS.get('lang') || 'en', view: '', today: '', staff: [], places: [], tasks: [],
    agenda: [], attendance: [], requests: [], reviewQueue: [], boardDate: '', boardStaff: '', boardItems: null,
    dashDate: '', dashItems: null, trend: null, reqFilter: 'active', attDate: '', attItems: null, report: null, missed: null,
    taskFilter: { q: '', place: '', doer: '', freq: '', active: 'true' }
  };

  /* ------------------------------ utils ----------------------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function staffName(id) { var s = S.staff.filter(function (x) { return x.id === id; })[0]; return s ? s.name : (id || ''); }
  function initialsOf(name) { var p = String(name || '?').trim().split(/\s+/); return ((p[0] || '?').charAt(0) + (p[1] || '').charAt(0)).toUpperCase(); }
  function avatarColor(id) { var cols = ['#0fb5a6','#1f63c9','#7c3aed','#d99a1f','#128a4b','#d12d3f','#0f766e','#9333ea']; var h = 0; for (var i = 0; i < (id || '').length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return cols[h % cols.length]; }
  function avatar(name, id, size) { size = size || 34; return '<span class="av" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.4) + 'px;background:linear-gradient(135deg,' + avatarColor(id || name) + ',rgba(15,33,71,.55))">' + esc(initialsOf(name)) + '</span>'; }
  function isBoss() { return S.me && (S.me.role === 'md' || S.me.role === 'supervisor'); }
  function isMd() { return S.me && S.me.role === 'md'; }
  function taskTitle(task) { if (!task) return ''; return S.lang === 'hi' && task.hi ? task.hi : task.en; }
  function stepTitle(st) { return S.lang === 'hi' && st.hi ? st.hi : (st.en || st.hi); }
  function fmtDate(d) {
    if (!d) return '';
    var p = d.split('-'); if (p.length !== 3) return d;
    var m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+p[1] - 1];
    return +p[2] + ' ' + m + ' ' + p[0];
  }
  function dayName(d) { var x = new Date(d + 'T00:00:00'); return x.toLocaleDateString(S.lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short' }); }
  function fmtTime(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return iso;
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  }
  function fmtDT(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return iso;
    return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  }
  function addDays(d, n) { var x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function freqLabel(f) { return { daily: 'Daily', weekly: 'Weekly', fortnightly: 'Fortnightly', monthly: 'Monthly', quarterly: 'Quarterly', halfyearly: 'Half-yearly', yearly: 'Yearly' }[f] || f; }
  function pill(code, extra) {
    var map = { '': 'pending', part: 'part', done: 'done', ok: 'ok', redo: 'redo', nd: 'nd' };
    var k = map[code] != null ? map[code] : 'pending';
    return '<span class="pill p-' + k + '">' + t(k) + (extra || '') + '</span>';
  }
  var REQ = { open: ['Open', 'p-normal'], allotted: ['Allotted', 'p-part'], done: ['Done – to check', 'p-done'], ok: ['Closed', 'p-ok'], redo: ['Redo', 'p-redo'], cancel: ['Cancelled', 'p-pending'] };
  function reqPill(c) { var r = REQ[c] || [c, 'p-pending']; return '<span class="pill ' + r[1] + '">' + r[0] + '</span>'; }
  function prioPill(p) { return '<span class="pill p-' + String(p || 'Normal').toLowerCase() + '">' + esc(p || 'Normal') + '</span>'; }

  function toast(msg, kind) {
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = msg;
    var root = $('#toast-root');
    while (root.children.length >= 2) root.removeChild(root.firstChild);
    root.appendChild(el);
    setTimeout(function () { el.remove(); }, kind === 'err' ? 5000 : 2800);
  }
  var busyN = 0;
  function busy(on, txt) {
    busyN += on ? 1 : -1; if (busyN < 0) busyN = 0;
    $('#busy-text').textContent = txt || (S.lang === 'hi' ? 'कृपया रुकें…' : 'Please wait…');
    $('#busy').classList.toggle('hidden', busyN === 0);
  }

  /* ------------------------------- API ------------------------------ */
  function api(action, data, opts) {
    opts = opts || {};
    if (!opts.silent) busy(true, opts.busyText);
    return window.MDAPI.call(action, data || {})
      .then(function (j) { return j; }, function (e) {
        var msg = (e && e.message) || 'Error';
        if (/^AUTH:/.test(msg)) { logout(true); throw new Error(msg.replace(/^AUTH:\s*/, '')); }
        if (e && e.name === 'TypeError' && /fetch/i.test(msg)) throw new Error(S.lang === 'hi' ? 'इंटरनेट / सर्वर से कनेक्ट नहीं हो पाया' : 'Could not reach server. Check internet.');
        throw e instanceof Error ? e : new Error(msg);
      })
      .finally(function () { if (!opts.silent) busy(false); });
  }
  function fail(e) { toast(e && e.message ? e.message : String(e), 'err'); }

  /* --------------------------- image helpers ------------------------ */
  function pickImage(facing) {
    return new Promise(function (resolve) {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*';
      if (facing) inp.setAttribute('capture', facing);
      inp.style.display = 'none';
      inp.onchange = function () {
        var f = inp.files && inp.files[0];
        inp.remove();
        if (!f) return resolve(null);
        compress(f).then(resolve, function () { toast('Photo read nahi hui', 'err'); resolve(null); });
      };
      document.body.appendChild(inp);
      inp.click();
    });
  }
  function compress(file, maxSide, q) {
    maxSide = maxSide || 1280; q = q || 0.72;
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, r = Math.min(1, maxSide / Math.max(w, h));
        var c = document.createElement('canvas');
        c.width = Math.round(w * r); c.height = Math.round(h * r);
        var ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, c.width, c.height);
        // timestamp watermark (proof of time)
        var stamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
        var fs = Math.max(14, Math.round(c.width / 38));
        ctx.font = '600 ' + fs + 'px sans-serif';
        var tw = ctx.measureText(stamp).width;
        ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(c.width - tw - fs, c.height - fs * 1.9, tw + fs, fs * 1.9);
        ctx.fillStyle = '#fff'; ctx.fillText(stamp, c.width - tw - fs / 2, c.height - fs * 0.6);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', q));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('bad image')); };
      img.src = url;
    });
  }
  var photoCache = {};
  function photoImg(id, cls) {
    if (!id) return '';
    return '<img class="thumb ' + (cls || '') + '" loading="lazy" data-photo="' + esc(id) + '" src="https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w800" alt="photo">';
  }
  // Worker laga ho to: photo pehle phone cache / Cloudflare cache se (naya selfie upload ke time se wahan hota hai).
  // Cache me na mile to Drive thumbnail chalta rehta hai — purana flow same.
  (function () {
    if (!window.MDAPI || !window.MDAPI.photoWorker || !window.MDAPI.photoWorker()) return;
    function probe(el) {
      var id = el.dataset.photo; if (!id || el.dataset.fb) return;
      var p = photoCache[id] || window.MDAPI.call('photo', { id: id, cacheOnly: true }).then(function (j) { return j && j.dataUrl || null; }, function () { return null; });
      p.then(function (u) { if (u && !el.dataset.fb) { photoCache[id] = photoCache[id] || Promise.resolve(u); el.dataset.fb = '1'; el.src = u; } });
    }
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); probe(e.target); } });
    }, { rootMargin: '200px' }) : null;
    new MutationObserver(function () {
      document.querySelectorAll('img[data-photo]:not([data-pr])').forEach(function (el) { el.dataset.pr = '1'; if (io) io.observe(el); else probe(el); });
    }).observe(document.body, { childList: true, subtree: true });
  })();
  // fallback: if Drive thumbnail is blocked, fetch via API
  document.addEventListener('error', function (e) {
    var el = e.target;
    if (!el || el.tagName !== 'IMG' || !el.dataset.photo || el.dataset.fb) return;
    el.dataset.fb = '1';
    var id = el.dataset.photo;
    var p = photoCache[id] || (photoCache[id] = api('photo', { id: id }, { silent: true }).then(function (j) { return j.dataUrl; }));
    p.then(function (u) { el.src = u; }, function () { el.alt = 'photo unavailable'; delete photoCache[id]; });
  }, true);

  /* ------------------------------ modal ----------------------------- */
  function modal(title, body, foot, opts) {
    opts = opts || {};
    closeModal();
    var root = $('#modal-root');
    root.innerHTML = '<div class="modal-bg"><div class="modal ' + (opts.wide ? 'wide' : '') + '">' +
      '<div class="modal-h"><h3>' + title + '</h3><button class="iconbtn" data-close>✕</button></div>' +
      '<div class="modal-b">' + body + '</div>' + (foot ? '<div class="modal-f">' + foot + '</div>' : '') + '</div></div>';
    var bg = root.firstChild;
    bg.addEventListener('click', function (e) { if (e.target === bg || e.target.closest('[data-close]')) closeModal(); });
    return bg.firstChild;
  }
  function closeModal() { $('#modal-root').innerHTML = ''; }
  document.addEventListener('click', function (e) {
    var im = e.target.closest('img[data-photo]');
    if (im && !e.target.closest('.img-view-wrap')) {
      e.stopPropagation();
      var src = im.src;
      var prev = $('#modal-root').innerHTML;
      var wrap = document.createElement('div');
      wrap.className = 'modal-bg img-view-wrap';
      wrap.style.zIndex = 150;
      wrap.innerHTML = '<div style="padding:12px;max-width:96vw"><img class="img-view" src="' + esc(src) + '"><div style="text-align:center;margin-top:10px"><a class="btn sm" target="_blank" rel="noopener" href="https://drive.google.com/file/d/' + encodeURIComponent(im.dataset.photo) + '/view">Open in Drive</a> <button class="btn sm">' + t('close') + '</button></div></div>';
      wrap.addEventListener('click', function (ev) { if (ev.target.tagName !== 'A') wrap.remove(); });
      document.body.appendChild(wrap);
      void prev;
    }
  }, true);

  /* ------------------------------ auth ------------------------------ */
  function logout(silent) {
    S.token = null; S.me = null; S.view = ''; S.dashItems = S.boardItems = S.attItems = S.report = S.missed = S.trend = null;
    try { window.MDAPI.logout(); } catch (e) {}
    if (!silent) toast(S.lang === 'hi' ? 'लॉग आउट हो गया' : 'Logged out');
    renderLogin();
  }

  /* login dropdown helpers */
  function loginCache() {
    try { var l = JSON.parse(LS.get('staffList') || '[]'); return Array.isArray(l) ? l.filter(function (x) { return x && x.id; }) : []; } catch (e) { return []; }
  }
  function saveLoginCache(staff) {
    var l = (staff || []).filter(function (s) { return s.active !== false; }).map(function (s) { return { id: s.id, name: s.name || s.id }; })
      .sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0; });
    if (l.length) LS.set('staffList', JSON.stringify(l));
  }
  function fillLoginSelect(list, loading) {
    var sel = $('#l-sel'); if (!sel) return;
    var prev = sel.value && sel.value !== '__loading' ? sel.value : (LS.get('lastId') || '');
    var hi = S.lang === 'hi';
    var names = {}; list.forEach(function (x) { names[x.name] = (names[x.name] || 0) + 1; });
    var h = loading ? '<option value="__loading">' + (hi ? 'लोड हो रहा है…' : 'Loading staff…') + '</option>'
      : '<option value="">' + (hi ? '— अपना नाम चुनें —' : '— Select your name —') + '</option>';
    h += list.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name) + (names[x.name] > 1 ? ' (' + esc(x.id) + ')' : '') + '</option>'; }).join('');
    h += '<option value="__other">' + (hi ? '✎ Staff ID टाइप करें' : '✎ Type Staff ID') + '</option>';
    sel.innerHTML = h;
    var ids = list.map(function (x) { return x.id; });
    if (!loading && !list.length) sel.value = '__other';
    else if (prev === '__other') sel.value = '__other';
    else if (ids.indexOf(prev) >= 0) sel.value = prev;
    syncLoginMode(false);
  }
  function syncLoginMode(focus) {
    var sel = $('#l-sel'), inp = $('#l-id'); if (!sel || !inp) return;
    var other = sel.value === '__other';
    inp.classList.toggle('hidden', !other);
    inp.required = other;
    if (focus) { if (other) inp.focus(); else if (sel.value) $('#l-pw').focus(); }
  }

  function renderLogin() {
    document.body.classList.toggle('hi', S.lang === 'hi');
    $('#app').innerHTML =
      '<div class="login-wrap"><form class="login-card" id="login-form" autocomplete="on">' +
      '<div class="brand"><div class="brand-logo">MD</div><div><h1>' + esc(CFG.APP_NAME || 'Maintenance Desk') + '</h1><small>' + esc(CFG.ORG_NAME || '') + '</small></div></div>' +
      '<p class="sub">' + (S.lang === 'hi' ? 'अपना नाम चुनें और पासवर्ड डालें' : 'Select your name and enter password') + '</p>' +
      '<label class="f" for="l-sel">' + (S.lang === 'hi' ? 'स्टाफ का नाम' : 'Staff name') + '</label>' +
      '<select class="inp" id="l-sel"></select>' +
      '<input class="inp hidden" id="l-id" autocapitalize="none" autocomplete="username" placeholder="Staff ID" style="margin-top:8px" value="' + esc(LS.get('lastId') || '') + '">' +
      '<label class="f">Password</label><input class="inp" id="l-pw" type="password" autocomplete="current-password" required>' +
      '<button class="btn primary block lg" style="margin-top:18px" type="submit">' + (S.lang === 'hi' ? 'लॉग इन' : 'Sign in') + '</button>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px" class="small muted"><span>' + esc(CFG.ORG_NAME || '') + '</span>' +
      '<button type="button" class="btn sm ghost" id="l-lang">' + (S.lang === 'hi' ? 'English' : 'हिंदी') + '</button></div>' +
      '</form></div>';
    $('#l-lang').onclick = function () { S.lang = S.lang === 'hi' ? 'en' : 'hi'; LS.set('lang', S.lang); renderLogin(); };
    var cached = loginCache();
    fillLoginSelect(cached, !cached.length);
    if (window.MDAPI.loginList) {
      window.MDAPI.loginList().then(function (list) {
        if (!$('#l-sel')) return;
        if (list && list.length) { LS.set('staffList', JSON.stringify(list)); fillLoginSelect(list, false); }
        else if (!cached.length) fillLoginSelect([], false);
      }, function () { if ($('#l-sel') && !cached.length) fillLoginSelect([], false); });
    } else if (!cached.length) fillLoginSelect([], false);
    $('#l-sel').onchange = function () { syncLoginMode(true); };
    $('#login-form').onsubmit = function (e) {
      e.preventDefault();
      var sel = $('#l-sel').value;
      var id = (sel && sel !== '__other' && sel !== '__loading' ? sel : $('#l-id').value).trim().toLowerCase(), pw = $('#l-pw').value;
      if (!id) { toast(S.lang === 'hi' ? 'अपना नाम चुनें' : 'Please select your name', 'err'); return; }
      if (!pw) { toast(S.lang === 'hi' ? 'पासवर्ड डालें' : 'Please enter password', 'err'); return; }
      api('login', { id: id, password: pw }, { busyText: 'Signing in…' }).then(function (j) {
        S.token = j.token; LS.set('lastId', id);
        if (!LS.get('lang') && j.user.role === 'doer') { S.lang = 'hi'; }
        boot();
      }).catch(fail);
    };
  }

  function boot() {
    return api('boot', {}, { busyText: S.lang === 'hi' ? 'लोड हो रहा है…' : 'Loading…' }).then(function (j) {
      S.me = j.me; S.today = j.today; S.staff = j.staff; S.places = j.places; S.tasks = j.tasks; S.agenda = (j.me.role === 'doer') ? j.agenda : j.agenda.filter(function (a) { return a.task.doer === j.me.id; });
      S.attendance = j.attendance; S.requests = j.requests; S.reviewQueue = j.reviewQueue;
      saveLoginCache(j.staff);
      if (!S.boardDate) S.boardDate = S.today;
      if (!S.dashDate) S.dashDate = S.today;
      if (!S.attDate) S.attDate = S.today;
      S.dashItems = null; S.boardItems = null; S.attItems = null;
      if (!S.view) S.view = isBoss() ? 'dashboard' : 'today';
      render();
    }).catch(function (e) {
      if (!S.token) return;
      fail(e);
      if (!S.me) $('#app').innerHTML = '<div class="login-wrap"><div class="login-card"><h3>Connection problem</h3><p class="muted">' + esc(e.message) + '</p><button class="btn primary block" id="retry">Retry</button><button class="btn ghost block" style="margin-top:8px" id="lo">Logout</button></div></div>';
      var r = $('#retry'); if (r) r.onclick = boot;
      var l = $('#lo'); if (l) l.onclick = function () { logout(); };
    });
  }

  /* ------------------------------ shell ----------------------------- */
  function navItems() {
    var rq = S.requests.filter(function (q) { return isBoss() ? (q.code === 'open' || q.code === 'done') : (q.allotTo === S.me.id && (q.code === 'allotted' || q.code === 'redo')); }).length;
    var myOpen = S.agenda.filter(function (a) { return a.code === '' || a.code === 'part' || a.code === 'redo'; }).length;
    if (!isBoss()) return [
      ['today', '✅', t('today'), myOpen], ['attendance', '🕘', t('attendance')], ['requests', '🛠️', t('requests'), rq], ['profile', '👤', t('profile')]
    ];
    var items = [
      ['dashboard', '📊', t('dashboard')], ['review', '🔍', t('review'), S.reviewQueue.filter(function (r) { return r.canReview; }).length],
      ['board', '📋', t('board')], ['today', '✅', t('myTasks'), myOpen], ['requests', '🛠️', t('requests'), rq], ['attendance', '🕘', t('attendance')],
      ['reports', '📈', t('reports')], ['tasks', '🗂️', t('tasks')]
    ];
    if (isMd()) items.push(['staff', '👥', t('staff')]);
    items.push(['profile', '👤', t('profile')]);
    return items;
  }
  function badge(n) { return n ? '<span class="badge">' + n + '</span>' : ''; }

  function render() {
    document.body.classList.toggle('hi', S.lang === 'hi');
    var items = navItems();
    var cur = items.filter(function (i) { return i[0] === S.view; })[0] || items[0];
    S.view = cur[0];
    var mobileKeys = isBoss() ? ['dashboard', 'review', 'board', 'requests', 'more'] : ['today', 'attendance', 'requests', 'profile'];
    var nav = items.map(function (i) { return '<button data-nav="' + i[0] + '" class="' + (i[0] === S.view ? 'on' : '') + '"><span class="ico">' + i[1] + '</span>' + esc(i[2]) + badge(i[3]) + '</button>'; }).join('');
    var bnav = mobileKeys.map(function (k) {
      if (k === 'more') return '<button data-more class="' + (mobileKeys.indexOf(S.view) < 0 ? 'on' : '') + '"><span class="ico">☰</span>More</button>';
      var i = items.filter(function (x) { return x[0] === k; })[0];
      return '<button data-nav="' + i[0] + '" class="' + (i[0] === S.view ? 'on' : '') + '"><span class="ico">' + i[1] + '</span>' + esc(i[2].split(' ')[0]) + badge(i[3]) + '</button>';
    }).join('');
    $('#app').innerHTML =
      '<div class="shell"><aside class="side"><div class="brand"><div class="brand-logo">MD</div><div><b>' + esc(CFG.APP_NAME || 'Maintenance Desk') + '</b><small>' + esc(CFG.ORG_NAME || '') + '</small></div></div>' +
      '<nav class="nav">' + nav + '</nav><div class="side-foot">' + avatar(S.me.name, S.me.id, 34) + '<div class="info"><b>' + esc(S.me.name) + '</b><span>' + esc(S.me.job || S.me.role) + '</span></div></div></aside>' +
      '<div class="main"><header class="top"><h2>' + cur[1] + ' ' + esc(cur[2]) + '</h2>' +
      '<div class="who"><b>' + esc(S.me.name) + '</b>' + esc(S.me.role.toUpperCase()) + '</div>' +
      '<button class="iconbtn lang" data-lang title="Language">' + t('lang') + '</button>' +
      '<button class="iconbtn" data-refresh title="' + t('refresh') + '">⟳</button>' +
      '<button class="iconbtn" data-logout title="' + t('logout') + '">⎋</button></header>' +
      '<section class="content" id="view"></section></div></div><nav class="bottom-nav">' + bnav + '</nav>';
    var V = { today: vToday, attendance: vAttendance, requests: vRequests, profile: vProfile, dashboard: vDashboard, review: vReview, board: vBoard, reports: vReports, tasks: vTasks, staff: vStaff };
    (V[S.view] || vToday)($('#view'));
  }

  document.addEventListener('click', function (e) {
    var n = e.target.closest('[data-nav]');
    if (n) { S.view = n.dataset.nav; closeModal(); render(); window.scrollTo(0, 0); return; }
    if (e.target.closest('[data-more]')) {
      var items = navItems();
      var m = modal('Menu', '<div class="nav" style="padding:0">' + items.map(function (i) {
        return '<button data-nav="' + i[0] + '" style="color:var(--text);padding:13px 10px"><span class="ico">' + i[1] + '</span>' + esc(i[2]) + badge(i[3]) + '</button>';
      }).join('') + '</div>');
      void m; return;
    }
    if (e.target.closest('[data-refresh]')) { boot().then(function () { toast(S.lang === 'hi' ? 'अपडेट हो गया' : 'Updated', 'ok'); }); return; }
    if (e.target.closest('[data-logout]')) { if (confirm(S.lang === 'hi' ? 'लॉग आउट करें?' : 'Logout?')) logout(); return; }
    if (e.target.closest('[data-lang]')) { S.lang = S.lang === 'hi' ? 'en' : 'hi'; LS.set('lang', S.lang); render(); return; }
  });

  /* --------------------------- TODAY (doer) ------------------------- */
  function agendaCounts(list) {
    var c = { total: list.length, ok: 0, done: 0, part: 0, pending: 0, redo: 0, nd: 0, overdue: 0 };
    list.forEach(function (a) {
      if (a.code === 'ok') c.ok++; else if (a.code === 'done') c.done++; else if (a.code === 'part') c.part++;
      else if (a.code === 'redo') c.redo++; else if (a.code === 'nd') c.nd++; else c.pending++;
      if (a.overdue) c.overdue++;
    });
    c.completed = c.ok + c.done + c.nd;
    c.pct = c.total ? Math.round(c.completed * 100 / c.total) : 0;
    return c;
  }

  function taskItem(a, showDoer) {
    var code = a.code || '';
    var cls = 's-' + (code || 'pending') + (a.overdue ? ' overdue' : '');
    var nSteps = a.task.steps.length, nDone = 0;
    if (a.log && a.log.steps) for (var k in a.log.steps) if (+k < nSteps) nDone++;
    return '<div class="titem ' + cls + '" data-open="' + esc(a.task.id) + '|' + esc(a.due) + '">' +
      '<div class="tm">' + esc(a.task.finishBy || '') + '<small>' + (a.carried ? fmtDate(a.due).replace(/ \d{4}$/, '') : freqLabel(a.task.freq)) + '</small></div>' +
      '<div class="bd"><div class="tt">' + esc(taskTitle(a.task)) + '</div><div class="meta">' + pill(code) +
      (a.overdue ? '<span class="pill p-overdue">' + t('overdue') + '</span>' : '') +
      (a.carried ? '<span class="tag">' + t('carried') + '</span>' : '') +
      (nSteps ? '<span class="tag">☑ ' + nDone + '/' + nSteps + '</span>' : '') +
      '<span class="tag">' + esc(a.task.place) + '</span>' +
      (showDoer ? '<span class="tag">👤 ' + esc(staffName(a.task.doer)) + '</span>' : '') +
      (a.log && a.log.late ? '<span class="tag" style="color:var(--warn)">Late</span>' : '') +
      '</div></div></div>';
  }

  function agendaList(list, showDoer) {
    if (!list.length) return '<div class="empty"><div class="big">🗓️</div>' + t('noTasks') + '</div>';
    var open = list.filter(function (a) { return a.code === '' || a.code === 'part' || a.code === 'redo'; });
    var closed = list.filter(function (a) { return !(a.code === '' || a.code === 'part' || a.code === 'redo'); });
    var h = '';
    if (open.length) h += '<div class="section-h">⏳ ' + t('pending') + ' (' + open.length + ')</div><div class="tlist">' + open.map(function (a) { return taskItem(a, showDoer); }).join('') + '</div>';
    else h += '<div class="card note ok" style="text-align:center;font-weight:600">🎉 ' + t('allDone') + '</div>';
    if (closed.length) h += '<div class="section-h">✔ ' + (S.lang === 'hi' ? 'पूरे' : 'Completed') + ' (' + closed.length + ')</div><div class="tlist">' + closed.map(function (a) { return taskItem(a, showDoer); }).join('') + '</div>';
    return h;
  }

  function vToday(el) {
    var c = agendaCounts(S.agenda);
    var att = S.attendance.filter(function (a) { return a.staffId === S.me.id; })[0];
    el.innerHTML =
      '<div class="card"><div class="hero-prog"><div class="ring" style="--p:' + c.pct + '"><span>' + c.pct + '%</span></div>' +
      '<div style="flex:1"><div style="font-weight:700;font-size:17px">' + t('progress') + '</div><div class="muted small">' + dayName(S.today) + ', ' + fmtDate(S.today) + '</div>' +
      '<div class="meta" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><span class="pill p-ok">' + c.ok + ' ' + t('ok') + '</span><span class="pill p-done">' + c.done + ' ' + t('done') + '</span><span class="pill p-pending">' + (c.pending + c.part + c.redo) + ' ' + t('pending') + '</span>' + (c.overdue ? '<span class="pill p-overdue">' + c.overdue + ' ' + t('overdue') + '</span>' : '') + '</div></div></div>' +
      (!att || !att.inAt ? '<button class="btn navy block" style="margin-top:14px" data-nav="attendance">🕘 ' + t('checkIn') + '</button>' : '') +
      '</div>' + agendaList(S.agenda, false);
    el.onclick = onOpenTask;
  }

  function findAgendaItem(taskId, due) {
    var pools = [S.agenda, S.boardItems || [], S.dashItems || []];
    for (var i = 0; i < pools.length; i++) {
      var f = pools[i].filter(function (a) { return a.task.id === taskId && a.due === due; })[0];
      if (f) return f;
    }
    return null;
  }
  function onOpenTask(e) {
    var o = e.target.closest('[data-open]');
    if (!o) return;
    var p = o.dataset.open.split('|');
    var a = findAgendaItem(p[0], p[1]);
    if (a) openTask(a);
  }

  function updateAgendaLog(taskId, due, log) {
    [S.agenda, S.boardItems || [], S.dashItems || []].forEach(function (list) {
      list.forEach(function (a) { if (a.task.id === taskId && a.due === due) { a.log = log; a.code = log.code; if (log.code === 'done' || log.code === 'ok' || log.code === 'nd') a.overdue = false; } });
    });
  }

  /* ------------------------- TASK DETAIL modal ---------------------- */
  function openTask(a) {
    var task = a.task, log = a.log || { steps: {}, code: '' };
    var code = log.code || '';
    var editable = (code === '' || code === 'part' || code === 'redo') && a.due <= S.today &&
      (task.doer === S.me.id || isBoss());
    var steps = task.steps;
    var allStepsDone = steps.every(function (s, i) { return log.steps && log.steps[String(i)]; });
    var finalPhoto = null;
    var techTask = isTechTask(task), techSel = log.tech && staffById(log.tech) ? log.tech : (log.tech ? '__other' : ''), techOther = log.tech && !staffById(log.tech) ? log.tech : '';
    if (!techSel && techTask) { var meS = staffById(S.me.id); if (meS && isTechStaff(meS)) techSel = S.me.id; }

    function techHtml() {
      var opts = S.staff.filter(function (x) { return x.active && isTechStaff(x); });
      return '<label class="f">🔧 Kaun technician aaya *</label><select class="inp" id="t-tech"><option value="">— chunein —</option>' +
        opts.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === techSel ? ' selected' : '') + '>' + esc(x.name) + (x.job ? ' · ' + esc(x.job) : '') + '</option>'; }).join('') +
        '<option value="__other"' + (techSel === '__other' ? ' selected' : '') + '>Bahar ka / doosra technician (naam likhein)</option></select>' +
        '<input class="inp" id="t-tech-other" placeholder="Naam aur mobile number" value="' + esc(techOther) + '" style="margin-top:6px;' + (techSel === '__other' ? '' : 'display:none') + '">';
    }
    function techValue() { return techSel === '__other' ? techOther.trim() : techSel; }

    function stepHtml(st, i) {
      var d = log.steps && log.steps[String(i)];
      var cls = d ? (d.na ? 'na' : 'done') : '';
      var other = S.lang === 'hi' ? st.en : st.hi;
      return '<div class="step ' + cls + '"><div class="n">' + (d ? (d.na ? '–' : '✓') : (i + 1)) + '</div><div class="bd">' +
        '<div style="font-weight:600">' + esc(stepTitle(st)) + '</div>' + (other ? '<div class="small muted">' + esc(other) + '</div>' : '') +
        (d && d.na ? '<div class="small" style="margin-top:4px">N/A: ' + esc(d.rem || '') + '</div>' : '') +
        (d && d.ph ? '<div style="margin-top:8px" class="thumbs">' + photoImg(d.ph) + '<span class="small muted">' + fmtTime(d.at) + (d.by && d.by !== task.doer ? ' · ' + esc(staffName(d.by)) : '') + '</span></div>' : '') +
        (editable ? '<div class="acts"><button class="btn sm primary" data-step-photo="' + i + '">📷 ' + (d && d.ph ? t('retake') : t('takePhoto')) + '</button>' +
          '<button class="btn sm ghost" data-step-na="' + i + '">' + t('na') + '</button></div>' : '') +
        '</div></div>';
    }

    function body() {
      var other = S.lang === 'hi' ? task.en : task.hi;
      var h = (other ? '<div class="muted small" style="margin-top:-4px;margin-bottom:10px">' + esc(other) + '</div>' : '') +
        '<div class="kv"><span>' + t('place') + '</span><span>' + esc(task.place) + '</span>' +
        '<span>Due</span><span>' + fmtDate(a.due) + ' · ' + t('finishBy') + ' ' + esc(task.finishBy) + '</span>' +
        '<span>Frequency</span><span>' + freqLabel(task.freq) + '</span>' +
        '<span>Doer</span><span>' + esc(staffName(task.doer)) + '</span>' +
        '<span>Status</span><span>' + pill(code) + (a.overdue ? ' <span class="pill p-overdue">' + t('overdue') + '</span>' : '') + '</span></div>';
      if (log.remark && (code === 'redo' || code === 'ok')) h += '<div class="note ' + (code === 'redo' ? 'bad' : 'ok') + '"><b>' + t('supRemark') + ':</b> ' + esc(log.remark) + '</div>';
      if (code === 'done') h += '<div class="note info">' + t('submitted') + ' · ' + fmtDT(log.submittedAt) + '</div>';
      if (code === 'nd') h += '<div class="note bad">' + t('nd') + ': ' + esc(log.doerRemark) + '</div>';
      if (code === 'ok') h += '<div class="note ok">✔ ' + t('approved') + ' · ' + esc(staffName(log.checkedBy)) + ' · ' + fmtDT(log.checkedAt) + '</div>';
      if (isBoss() && steps.length) h += '<div style="margin:10px 0 2px"><button class="btn sm" data-vendor>👷 Technician ko checklist dikhayein</button></div>';
      if (steps.length) h += '<div class="section-h">☑ ' + t('steps') + '</div><div class="steps">' + steps.map(stepHtml).join('') + '</div>';
      if (!steps.length || log.photo || editable) {
        h += '<div class="section-h">📷 ' + t('finalPhoto') + (steps.length ? ' <span class="small muted" style="text-transform:none">(optional)</span>' : '') + '</div>';
        var ph = finalPhoto ? '<img class="thumb" src="' + finalPhoto + '">' : (log.photo ? photoImg(log.photo) : '');
        h += '<div class="thumbs" style="align-items:center">' + ph + (editable ? '<button class="btn primary" data-final-photo>📷 ' + (ph ? t('retake') : t('takePhoto')) + '</button>' : (ph ? '' : '<span class="muted small">—</span>')) + '</div>';
      }
      if (log.doerRemark && code !== 'nd') h += '<div class="note info"><b>' + t('remark') + ':</b> ' + esc(log.doerRemark) + '</div>';
      if (log.tech && !editable) h += '<div class="note info"><b>🔧 Technician:</b> ' + esc(techLabel(log.tech)) + '</div>';
      if (editable && techTask) h += techHtml();
      if (editable) h += '<label class="f">' + t('remark') + '</label><textarea class="inp" id="t-remark" placeholder="…"></textarea>';
      if (isBoss() && code !== '') h += '<div style="margin-top:12px"><button class="btn sm ghost" data-history>🕑 History</button></div><div id="t-hist"></div>';
      return h;
    }
    function foot() {
      if (!editable) {
        if (isBoss() && (code === 'done' || code === 'nd')) return '<button class="btn bad" data-rv="redo">↺ ' + t('sendBack') + '</button><button class="btn ok" data-rv="ok">✔ ' + t('approve') + '</button>';
        return '<button class="btn" data-close>' + t('close') + '</button>';
      }
      var ready = allStepsDone && (steps.length || finalPhoto || log.photo || !task.photoReq);
      return '<button class="btn ghost" data-notdone>' + t('notDone') + '</button><button class="btn primary lg" data-submit ' + (ready ? '' : 'disabled') + '>✔ ' + t('submit') + '</button>';
    }
    var m = modal(esc(taskTitle(task)), body(), foot());
    function redraw() {
      allStepsDone = steps.every(function (s, i) { return log.steps && log.steps[String(i)]; });
      var rem = $('#t-remark') ? $('#t-remark').value : '';
      $('.modal-b', m).innerHTML = body();
      var f = $('.modal-f', m); if (f) f.innerHTML = foot();
      if ($('#t-remark')) $('#t-remark').value = rem;
    }
    function applyLog(newLog) {
      log = newLog; code = log.code; a.log = log; a.code = code;
      updateAgendaLog(task.id, a.due, log);
      editable = (code === '' || code === 'part' || code === 'redo') && (task.doer === S.me.id || isBoss());
      redraw();
    }
    m.addEventListener('change', function (e) {
      if (e.target.id === 't-tech') { techSel = e.target.value; var o = $('#t-tech-other', m); if (o) o.style.display = techSel === '__other' ? '' : 'none'; if (techSel === '__other' && o) o.focus(); }
    });
    m.addEventListener('input', function (e) { if (e.target.id === 't-tech-other') techOther = e.target.value; });
    m.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-step-photo]'))) {
        var i = +b.dataset.stepPhoto;
        pickImage('environment').then(function (img) {
          if (!img) return;
          api('saveStep', { taskId: task.id, due: a.due, step: i, photo: img }, { busyText: 'Uploading photo…' })
            .then(function (j) { applyLog(j.log); toast('✓ Step ' + (i + 1), 'ok'); }).catch(fail);
        });
      } else if ((b = e.target.closest('[data-step-na]'))) {
        var k = +b.dataset.stepNa;
        var reason = prompt(t('naReason'));
        if (reason === null) return;
        if (!reason.trim()) { toast(t('naReason'), 'err'); return; }
        api('saveStep', { taskId: task.id, due: a.due, step: k, na: 1, remark: reason.trim() })
          .then(function (j) { applyLog(j.log); }).catch(fail);
      } else if (e.target.closest('[data-final-photo]')) {
        pickImage('environment').then(function (img) { if (img) { finalPhoto = img; redraw(); } });
      } else if (e.target.closest('[data-submit]')) {
        var rem = $('#t-remark') ? $('#t-remark').value.trim() : '';
        if (techTask && !techValue()) { toast('Kaun technician aaya — chunein / naam likhein', 'err'); var ts = $('#t-tech', m); if (ts) ts.focus(); return; }
        api('submitTask', { taskId: task.id, due: a.due, photo: finalPhoto || undefined, remark: rem, tech: techTask ? techValue() : '' }, { busyText: 'Submitting…' })
          .then(function (j) { applyLog(j.log); toast('✔ ' + t('done'), 'ok'); closeModal(); render(); refreshQueueSilently(); }).catch(fail);
      } else if (e.target.closest('[data-notdone]')) {
        var r = ($('#t-remark') && $('#t-remark').value.trim()) || prompt(t('reasonNotDone'));
        if (!r) { toast(t('reasonNotDone'), 'err'); return; }
        api('submitTask', { taskId: task.id, due: a.due, notDone: true, remark: r })
          .then(function (j) { applyLog(j.log); closeModal(); render(); refreshQueueSilently(); }).catch(fail);
      } else if ((b = e.target.closest('[data-rv]'))) {
        doReview(log.entryId, b.dataset.rv).then(function (j) { if (j) { applyLog(j.log); closeModal(); render(); } });
      } else if (e.target.closest('[data-vendor]')) {
        showVendorSheet(task, a.due);
      } else if (e.target.closest('[data-history]')) {
        api('history', { taskId: task.id, limit: 15 }).then(function (j) {
          $('#t-hist').innerHTML = '<div class="tbl-wrap" style="margin-top:8px"><table class="tbl"><tr><th>Due</th><th>Status</th><th>By</th><th>Submitted</th></tr>' +
            j.items.map(function (l) { return '<tr><td>' + fmtDate(l.due) + '</td><td>' + pill(l.code) + '</td><td>' + esc(staffName(l.doneBy)) + '</td><td>' + fmtDT(l.submittedAt) + (l.late ? ' <span class="tag">Late</span>' : '') + '</td></tr>'; }).join('') + '</table></div>';
        }).catch(fail);
      }
    });
  }

  /* ---------- Technician (electrician / plumber) visit: kaun aaya ---------- */
  var TECH_RE = /electric|plumb|technician|इलेक्ट्रीशियन|प्लंबर/i;
  function staffById(id) { return S.staff.filter(function (x) { return x.id === id; })[0] || null; }
  function isTechStaff(x) { return !!x && TECH_RE.test((x.name || '') + ' ' + (x.job || '')); }
  function isTechTask(task) { return !!task && (TECH_RE.test((task.en || '') + ' ' + (task.hi || '')) || isTechStaff(staffById(task.doer))); }
  function techLabel(v) { var x = staffById(v); return x ? x.name : v; }

  /* ---------- Technician (electrician / plumber) ko checklist dikhana — sirf dekhne / share ke liye, kuch save nahi hota ---------- */
  function showVendorSheet(task, due) {
    var old = document.getElementById('md-vendor'); if (old) old.remove();
    var lang = S.lang === 'en' ? 'en' : 'hi';
    var ov = document.createElement('div');
    ov.id = 'md-vendor';
    ov.setAttribute('style', 'position:fixed;inset:0;z-index:9999;background:#fff;color:#111;overflow:auto;-webkit-overflow-scrolling:touch');
    function title(o) { return (lang === 'hi' ? (o.hi || o.en) : (o.en || o.hi)) || ''; }
    function other(o) { return (lang === 'hi' ? o.en : o.hi) || ''; }
    function text() {
      var L = ['🔧 ' + (task.hi || task.en)];
      if (task.en && task.hi) L.push(task.en);
      L.push('RMA FINANCE PRIVATE LIMITED · Maintenance Desk', '📍 ' + (task.place || '') + '   📅 ' + fmtDate(due), '');
      task.steps.forEach(function (st, i) { L.push((i + 1) + '. ' + (st.hi || st.en) + (st.hi && st.en ? ' (' + st.en + ')' : '')); });
      L.push('', 'Har kaam ke baad Supervisor ko photo ke liye batayein.');
      return L.join('\n');
    }
    function draw() {
      ov.innerHTML =
        '<style>#md-vendor .vb{max-width:760px;margin:0 auto;padding:16px 16px 40px;font-family:inherit}' +
        '#md-vendor .vbar{position:sticky;top:0;background:#fff;display:flex;gap:8px;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid #e3e8ef;z-index:1}' +
        '#md-vendor .vbtn{border:1px solid #cfd8e3;background:#f6f8fb;border-radius:10px;padding:9px 14px;font-size:15px;cursor:pointer}' +
        '#md-vendor .vbtn.pri{background:#1f3a5f;color:#fff;border-color:#1f3a5f}' +
        '#md-vendor h2{font-size:24px;line-height:1.3;margin:16px 0 4px}#md-vendor .sub{color:#555;font-size:15px;margin-bottom:6px}' +
        '#md-vendor .meta{color:#333;font-size:15px;margin:8px 0 14px}' +
        '#md-vendor .vs{display:flex;gap:12px;align-items:flex-start;padding:14px 4px;border-bottom:1px solid #eef1f5;cursor:pointer}' +
        '#md-vendor .vs .bx{flex:0 0 30px;height:30px;border:2px solid #1f3a5f;border-radius:7px;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:700;color:#1b8a3c}' +
        '#md-vendor .vs .no{color:#1f3a5f;font-weight:700;margin-right:4px}#md-vendor .vs .t1{font-size:19px;line-height:1.35}#md-vendor .vs .t2{font-size:14px;color:#666;margin-top:2px}' +
        '#md-vendor .vs.ok .t1{color:#1b8a3c}#md-vendor .note{background:#fff7e6;border:1px solid #f3d9a4;border-radius:10px;padding:10px 12px;font-size:14px;margin-top:16px}' +
        '@media print{body>*:not(#md-vendor){display:none!important}#md-vendor{position:static!important;overflow:visible!important}#md-vendor .vbar,#md-vendor .note{display:none!important}#md-vendor .vs{break-inside:avoid}}</style>' +
        '<div class="vb"><div class="vbar">' +
        '<button class="vbtn" data-v="close">✕ Band karein</button>' +
        '<button class="vbtn" data-v="lang">' + (lang === 'hi' ? 'English' : 'हिंदी') + '</button>' +
        '<button class="vbtn pri" data-v="share">📤 WhatsApp / Share</button>' +
        '<button class="vbtn" data-v="print">🖨 Print / PDF</button></div>' +
        '<div class="small" style="color:#777;margin-top:12px">RMA FINANCE PRIVATE LIMITED · Maintenance Desk</div>' +
        '<h2>' + esc(title(task)) + '</h2>' + (other(task) ? '<div class="sub">' + esc(other(task)) + '</div>' : '') +
        '<div class="meta">📍 ' + esc(task.place || '') + ' &nbsp; 📅 ' + fmtDate(due) + ' &nbsp; ⏰ ' + esc(task.finishBy || '') + '</div>' +
        task.steps.map(function (st, i) {
          return '<div class="vs" data-vs="' + i + '"><div class="bx"></div><div><div class="t1"><span class="no">' + (i + 1) + '.</span>' + esc(title(st)) + '</div>' +
            (other(st) ? '<div class="t2">' + esc(other(st)) + '</div>' : '') + '</div></div>';
        }).join('') +
        '<div class="note">ℹ Ye list sirf technician ko dikhane ke liye hai — yahan tick karne se kuch save nahi hota. ' +
        'Photo aur submit app ke task me hi karein.</div></div>';
    }
    draw();
    document.body.appendChild(ov);
    ov.addEventListener('click', function (e) {
      var b = e.target.closest('[data-v]'), st = e.target.closest('[data-vs]');
      if (st) { st.classList.toggle('ok'); st.querySelector('.bx').textContent = st.classList.contains('ok') ? '✓' : ''; return; }
      if (!b) return;
      var v = b.dataset.v;
      if (v === 'close') ov.remove();
      else if (v === 'lang') { lang = lang === 'hi' ? 'en' : 'hi'; draw(); }
      else if (v === 'print') window.print();
      else if (v === 'share') {
        var tx = text();
        if (navigator.share) navigator.share({ title: task.en || task.hi, text: tx }).catch(function () {});
        else window.open('https://wa.me/?text=' + encodeURIComponent(tx), '_blank');
      }
    });
  }

  function refreshQueueSilently() {
    if (!isBoss()) return;
    api('reviewQueue', {}, { silent: true }).then(function (j) { S.reviewQueue = j.items; }).catch(function () {});
  }

  function doReview(entryId, decision) {
    var remark = '';
    if (decision === 'redo') {
      remark = prompt(S.lang === 'hi' ? 'क्या दोबारा करना है? (टिप्पणी ज़रूरी)' : 'What needs to be redone? (remark required)');
      if (remark === null) return Promise.resolve(null);
      if (!remark.trim()) { toast('Remark required', 'err'); return Promise.resolve(null); }
    }
    return api('review', { entryId: entryId, decision: decision, remark: remark.trim() }).then(function (j) {
      S.reviewQueue = S.reviewQueue.filter(function (r) { return r.log.entryId !== entryId; });
      var p = entryId.split('@'); updateAgendaLog(p[0], p[1], j.log);
      toast(decision === 'ok' ? '✔ Approved' : '↺ Sent back', 'ok');
      return j;
    }).catch(function (e) { fail(e); return null; });
  }

  /* ----------------------------- REVIEW ----------------------------- */
  function vReview(el) {
    var q = S.reviewQueue;
    var places = {}; q.forEach(function (r) { if (r.task) places[r.task.place] = 1; });
    var fPlace = S.rvPlace || '';
    var list = q.filter(function (r) { return !fPlace || (r.task && r.task.place === fPlace); });
    el.innerHTML = '<div class="toolbar"><select class="inp" id="rv-place"><option value="">All places</option>' + Object.keys(places).sort().map(function (p) { return '<option ' + (p === fPlace ? 'selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select>' +
      '<span class="grow"></span><span class="muted small">' + list.length + ' waiting</span>' +
      (list.filter(function (r) { return r.canReview && r.log.code === 'done'; }).length > 1 ? '<button class="btn sm ok" id="rv-all">✔ Approve all shown</button>' : '') + '</div>' +
      (list.length ? '<div class="grid g2">' + list.map(rvCard).join('') + '</div>' : '<div class="card empty"><div class="big">🎉</div>Nothing to review</div>');
    $('#rv-place').onchange = function () { S.rvPlace = this.value; vReview(el); };
    var all = $('#rv-all');
    if (all) all.onclick = function () {
      var ids = list.filter(function (r) { return r.canReview && r.log.code === 'done'; }).map(function (r) { return r.log.entryId; });
      if (!confirm('Approve ' + ids.length + ' entries?')) return;
      var chain = Promise.resolve();
      ids.forEach(function (id) { chain = chain.then(function () { return doReview(id, 'ok'); }); });
      chain.then(function () { render(); });
    };
    el.onclick = function (e) {
      var b = e.target.closest('[data-rv]');
      if (b) { doReview(b.dataset.id, b.dataset.rv).then(function (j) { if (j) render(); }); return; }
      var o = e.target.closest('[data-rvopen]');
      if (o && !e.target.closest('img')) {
        var r = S.reviewQueue.filter(function (x) { return x.log.entryId === o.dataset.rvopen; })[0];
        if (r && r.task) openTask({ task: r.task, due: r.log.due, log: r.log, code: r.log.code, overdue: false });
      }
    };
  }
  function rvCard(r) {
    var l = r.log, task = r.task || { en: l.task, steps: [], place: '' };
    var photos = [];
    if (l.steps) Object.keys(l.steps).sort(function (a, b) { return a - b; }).forEach(function (k) { if (l.steps[k].ph) photos.push(l.steps[k].ph); });
    if (l.photo && photos.indexOf(l.photo) < 0) photos.push(l.photo);
    var na = l.steps ? Object.keys(l.steps).filter(function (k) { return l.steps[k].na; }).length : 0;
    return '<div class="card" data-rvopen="' + esc(l.entryId) + '" style="cursor:pointer"><div style="display:flex;gap:9px;align-items:flex-start"><div style="flex:1"><div style="font-weight:600">' + esc(taskTitle(task)) + '</div>' +
      '<div class="small muted" style="margin-top:3px">👤 ' + esc(staffName(l.doneBy)) + ' · ' + esc(task.place) + ' · Due ' + fmtDate(l.due) + '</div>' +
      '<div class="small muted">Submitted ' + fmtDT(l.submittedAt) + (l.late ? ' · <b style="color:var(--warn)">Late</b>' : '') + '</div>' +
      (l.tech ? '<div class="small" style="margin-top:2px">🔧 ' + esc(techLabel(l.tech)) + '</div>' : '') + '</div>' + pill(l.code) + '</div>' +
      (photos.length ? '<div class="thumbs" style="margin-top:10px">' + photos.map(function (p) { return photoImg(p); }).join('') + '</div>' : '') +
      (na ? '<div class="small muted" style="margin-top:6px">' + na + ' step(s) marked N/A</div>' : '') +
      (l.doerRemark ? '<div class="note info" style="margin-bottom:0">' + esc(l.doerRemark) + '</div>' : '') +
      (r.canReview ? '<div style="display:flex;gap:8px;margin-top:12px"><button class="btn sm bad" data-rv="redo" data-id="' + esc(l.entryId) + '">↺ Redo</button><button class="btn sm ok" style="flex:1" data-rv="ok" data-id="' + esc(l.entryId) + '">✔ Approve</button></div>'
        : '<div class="small muted" style="margin-top:10px">Own task — MD will approve</div>') + '</div>';
  }

  /* ---------------------------- DASHBOARD --------------------------- */
  function vDashboard(el) {
    var D = S.dashDate;
    el.innerHTML = '<div class="toolbar"><button class="btn sm ghost" id="d-prev">‹</button><input type="date" class="inp" id="d-date" value="' + D + '" max="' + S.today + '"><button class="btn sm ghost" id="d-next" ' + (D >= S.today ? 'disabled' : '') + '>›</button>' +
      (D !== S.today ? '<button class="btn sm" id="d-today">Today</button>' : '') + '<span class="grow"></span><span class="muted small">' + dayName(D) + ', ' + fmtDate(D) + '</span></div><div id="d-body"><div class="empty"><div class="spinner" style="margin:auto"></div></div></div>';
    $('#d-date').onchange = function () { if (this.value) { S.dashDate = this.value; S.dashItems = null; vDashboard(el); } };
    $('#d-prev').onclick = function () { S.dashDate = addDays(D, -1); S.dashItems = null; vDashboard(el); };
    $('#d-next').onclick = function () { S.dashDate = addDays(D, 1); S.dashItems = null; vDashboard(el); };
    var td = $('#d-today'); if (td) td.onclick = function () { S.dashDate = S.today; S.dashItems = null; vDashboard(el); };
    var p1 = S.dashItems ? Promise.resolve() : api('agenda', { date: D }, { silent: true }).then(function (j) { S.dashItems = j.items; });
    var p2 = S.dashAtt && S.dashAttDate === D ? Promise.resolve() : api('attendanceList', { from: D, to: D }, { silent: true }).then(function (j) { S.dashAtt = j.items; S.dashAttDate = D; });
    var p3 = S.trend && S.trendDay === S.today ? Promise.resolve() : api('report', { from: addDays(S.today, -6), to: S.today }, { silent: true }).then(function (j) { S.trend = j; S.trendDay = S.today; });
    Promise.all([p1, p2, p3]).then(function () { if (S.view === 'dashboard' && S.dashDate === D) dashBody($('#d-body')); }).catch(function (e) { $('#d-body').innerHTML = '<div class="card note bad">' + esc(e.message) + '</div>'; });
    el.onclick = onOpenTask;
  }
  function dashBody(el) {
    var items = S.dashItems, c = agendaCounts(items);
    var doers = S.staff.filter(function (s) { return s.active; });
    var present = (S.dashAtt || []).filter(function (a) { return a.inAt; }).length;
    var openReq = S.requests.filter(function (q) { return q.code === 'open' || q.code === 'allotted' || q.code === 'redo' || q.code === 'done'; }).length;
    var h = '<div class="kpis">' +
      kpi('Total tasks', c.total, '') + kpi('Approved', c.ok, 'ok') + kpi('Submitted (to check)', c.done, 'warn') +
      kpi('Pending', c.pending + c.part + c.redo, 'info') + kpi('Overdue', c.overdue, 'bad') + kpi('Present', present + '/' + doers.length, '') + '</div>';
    // per staff
    var per = {};
    items.forEach(function (a) {
      var k = a.task.doer; var p = per[k] || (per[k] = { total: 0, ok: 0, done: 0, open: 0, overdue: 0 });
      p.total++; if (a.code === 'ok') p.ok++; else if (a.code === 'done' || a.code === 'nd') p.done++; else p.open++; if (a.overdue) p.overdue++;
    });
    var rows = Object.keys(per).map(function (k) { return [k, per[k]]; }).sort(function (a, b) { return (b[1].open - a[1].open) || (b[1].overdue - a[1].overdue); });
    var attMap = {}; (S.dashAtt || []).forEach(function (a) { attMap[a.staffId] = a; });
    h += '<div class="grid g2"><div class="card"><h3>👥 Staff progress <span class="sp"></span><span class="small muted">' + c.pct + '% complete</span></h3><div class="tbl-wrap"><table class="tbl"><tr><th>Staff</th><th>Attendance</th><th style="width:38%">Progress</th><th class="num">Open</th></tr>' +
      rows.map(function (r) {
        var p = r[1], a = attMap[r[0]];
        return '<tr class="click" data-bstaff="' + esc(r[0]) + '"><td><b>' + esc(staffName(r[0])) + '</b></td><td class="small">' + (a && a.inAt ? '<span class="pill p-ok">' + fmtTime(a.inAt) + '</span>' : '<span class="pill p-pending">Absent</span>') + '</td>' +
          '<td><div class="prog"><i class="a" style="width:' + (p.ok * 100 / p.total) + '%"></i><i class="s" style="width:' + (p.done * 100 / p.total) + '%"></i></div><div class="small muted" style="margin-top:3px">' + (p.ok + p.done) + '/' + p.total + '</div></td>' +
          '<td class="num">' + p.open + (p.overdue ? ' <span class="pill p-overdue">' + p.overdue + '</span>' : '') + '</td></tr>';
      }).join('') + '</table></div></div>';
    // places + trend
    var pl = {};
    items.forEach(function (a) { var k = a.task.place || '-'; var p = pl[k] || (pl[k] = { total: 0, comp: 0 }); p.total++; if (a.code === 'ok' || a.code === 'done' || a.code === 'nd') p.comp++; });
    h += '<div><div class="card"><h3>📍 By place</h3>' + Object.keys(pl).sort().map(function (k) {
      var p = pl[k], pc = Math.round(p.comp * 100 / p.total);
      return '<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:13.5px"><b>' + esc(k) + '</b><span class="muted">' + p.comp + '/' + p.total + ' · ' + pc + '%</span></div><div class="prog" style="margin-top:4px"><i class="a" style="width:' + pc + '%"></i></div></div>';
    }).join('') + '</div>';
    if (S.trend) {
      var bd = S.trend.byDate, days = [];
      for (var d = S.trend.from; d <= S.trend.to; d = addDays(d, 1)) days.push(d);
      h += '<div class="card"><h3>📈 Last 7 days completion</h3><div class="bars">' + days.map(function (d) {
        var b = bd[d] || { due: 0, approved: 0, submitted: 0 }; var pc = b.due ? Math.round((b.approved + b.submitted) * 100 / b.due) : 0;
        return '<div class="bar"><span class="v">' + pc + '%</span><div class="col ' + (pc < 50 ? 'vlow' : pc < 80 ? 'low' : '') + '" style="height:' + Math.max(pc, 2) + '%"></div><span class="d">' + dayName(d) + '</span></div>';
      }).join('') + '</div></div>';
    }
    h += '</div></div>';
    // overdue + requests
    var od = items.filter(function (a) { return a.overdue; });
    h += '<div class="grid g2" style="margin-top:14px"><div class="card"><h3>⚠️ Overdue <span class="sp"></span><span class="badge">' + od.length + '</span></h3>' + (od.length ? '<div class="tlist">' + od.slice(0, 12).map(function (a) { return taskItem(a, true); }).join('') + '</div>' + (od.length > 12 ? '<button class="btn sm ghost block" style="margin-top:8px" data-nav="board">View all</button>' : '') : '<div class="empty">No overdue tasks 👍</div>') + '</div>' +
      '<div class="card"><h3>🛠️ Requests <span class="sp"></span><button class="btn sm ghost" data-nav="requests">Open</button></h3>' +
      '<div class="kpis" style="grid-template-columns:repeat(3,1fr);margin:0">' + kpi('Open', S.requests.filter(function (q) { return q.code === 'open'; }).length, 'info') + kpi('In work', S.requests.filter(function (q) { return q.code === 'allotted' || q.code === 'redo'; }).length, 'warn') + kpi('To check', S.requests.filter(function (q) { return q.code === 'done'; }).length, 'bad') + '</div>' +
      '<div class="small muted" style="margin-top:10px">' + openReq + ' active request(s) · ' + S.reviewQueue.length + ' task(s) waiting for review</div>' +
      (S.reviewQueue.length ? '<button class="btn primary block" style="margin-top:10px" data-nav="review">🔍 Review ' + S.reviewQueue.length + ' submissions</button>' : '') + '</div></div>';
    el.innerHTML = h;
    el.addEventListener('click', function (e) {
      var r = e.target.closest('[data-bstaff]');
      if (r) { S.boardStaff = r.dataset.bstaff; S.boardDate = S.dashDate; S.boardItems = null; S.view = 'board'; render(); }
    });
  }
  function kpi(l, v, cls) { return '<div class="kpi ' + cls + '"><div class="l">' + esc(l) + '</div><div class="v">' + v + '</div></div>'; }

  /* ------------------------------ BOARD ----------------------------- */
  function vBoard(el) {
    var D = S.boardDate || S.today;
    el.innerHTML = '<div class="toolbar"><input type="date" class="inp" id="b-date" value="' + D + '">' +
      '<select class="inp" id="b-staff"><option value="">All staff</option>' + S.staff.filter(function (s) { return s.active; }).map(function (s) { return '<option value="' + esc(s.id) + '" ' + (s.id === S.boardStaff ? 'selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>' +
      '<select class="inp" id="b-place"><option value="">All places</option>' + S.places.map(function (p) { return '<option ' + (p === S.boardPlace ? 'selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select>' +
      '<select class="inp" id="b-status"><option value="">All status</option><option value="open">Open</option><option value="overdue">Overdue</option><option value="done">Submitted</option><option value="ok">Approved</option></select>' +
      '<span class="grow"></span><span class="muted small" id="b-count"></span></div><div id="b-body"><div class="empty"><div class="spinner" style="margin:auto"></div></div></div>';
    $('#b-status').value = S.boardStatus || '';
    function draw() {
      var list = S.boardItems.filter(function (a) {
        if (S.boardPlace && a.task.place !== S.boardPlace) return false;
        var st = S.boardStatus;
        if (st === 'open') return a.code === '' || a.code === 'part' || a.code === 'redo';
        if (st === 'overdue') return a.overdue;
        if (st === 'done') return a.code === 'done' || a.code === 'nd';
        if (st === 'ok') return a.code === 'ok';
        return true;
      });
      $('#b-count').textContent = list.length + ' tasks';
      $('#b-body').innerHTML = agendaList(list, !S.boardStaff);
    }
    function load() {
      api('agenda', { date: S.boardDate, staffId: S.boardStaff }, { silent: true }).then(function (j) { S.boardItems = j.items; if (S.view === 'board') draw(); }).catch(fail);
    }
    $('#b-date').onchange = function () { S.boardDate = this.value || S.today; S.boardItems = null; vBoard(el); };
    $('#b-staff').onchange = function () { S.boardStaff = this.value; S.boardItems = null; vBoard(el); };
    $('#b-place').onchange = function () { S.boardPlace = this.value; draw(); };
    $('#b-status').onchange = function () { S.boardStatus = this.value; draw(); };
    if (S.boardItems) draw(); else load();
    el.onclick = onOpenTask;
  }

  /* --------------------------- ATTENDANCE --------------------------- */
  function vAttendance(el) {
    var me = S.attendance.filter(function (a) { return a.staffId === S.me.id && a.date === S.today; })[0];
    var h = '<div class="card att-hero"><div class="clock" id="clock"></div><div class="date">' + dayName(S.today) + ', ' + fmtDate(S.today) + '</div>';
    if (!me || !me.inAt) h += '<button class="btn primary lg" id="a-in">🤳 ' + t('checkIn') + ' (' + t('selfie') + ')</button>';
    else if (!me.outAt) h += '<button class="btn navy lg" id="a-out">🏁 ' + t('checkOut') + '</button>';
    h += '<div class="att-row"><div class="att-box">' + t('inAt') + '<b>' + (me && me.inAt ? fmtTime(me.inAt) : '—') + '</b></div><div class="att-box">' + t('outAt') + '<b>' + (me && me.outAt ? fmtTime(me.outAt) : '—') + '</b></div>' +
      (me && me.hours ? '<div class="att-box">Hours<b>' + me.hours + '</b></div>' : '') + '</div>' +
      (me && me.inPhoto ? '<div class="thumbs" style="justify-content:center;margin-top:12px">' + photoImg(me.inPhoto) + (me.outPhoto ? photoImg(me.outPhoto) : '') + '</div>' : '') + '</div>';
    if (isBoss()) h += '<div class="card"><h3>🗓️ Staff attendance<span class="sp"></span><input type="date" class="inp" style="width:auto;padding:6px 8px" id="a-date" value="' + S.attDate + '" max="' + S.today + '"></h3><div id="a-list"><div class="empty"><div class="spinner" style="margin:auto"></div></div></div></div>';
    el.innerHTML = h;
    var tick = function () { var c = $('#clock'); if (!c) return clearInterval(iv); c.textContent = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }); };
    var iv = setInterval(tick, 1000); tick();
    function geo() {
      return new Promise(function (res) {
        if (!navigator.geolocation) return res({});
        navigator.geolocation.getCurrentPosition(function (p) { res({ lat: p.coords.latitude, lng: p.coords.longitude }); }, function () { res({}); }, { timeout: 8000, maximumAge: 60000 });
      });
    }
    function mark(type, needSelfie) {
      pickImage('user').then(function (img) {
        if (!img && needSelfie) return;
        return geo().then(function (g) {
          return api('attendance', { type: type, photo: img || undefined, lat: g.lat, lng: g.lng }, { busyText: 'Saving…' }).then(function (j) {
            S.attendance = S.attendance.filter(function (a) { return a.entryId !== j.att.entryId; }).concat([j.att]);
            S.dashAtt = null; S.attItems = null;
            toast('✔ ' + (type === 'in' ? t('checkIn') : t('checkOut')), 'ok'); render();
          });
        });
      }).catch(fail);
    }
    var bi = $('#a-in'); if (bi) bi.onclick = function () { mark('in', true); };
    var bo = $('#a-out'); if (bo) bo.onclick = function () { if (confirm(t('checkOut') + '?')) mark('out', false); };
    if (isBoss()) {
      $('#a-date').onchange = function () { S.attDate = this.value || S.today; S.attItems = null; vAttendance(el); };
      var p = S.attItems && S.attItemsDate === S.attDate ? Promise.resolve() : api('attendanceList', { from: S.attDate, to: S.attDate }, { silent: true }).then(function (j) { S.attItems = j.items; S.attItemsDate = S.attDate; });
      p.then(function () {
        var m = {}; S.attItems.forEach(function (a) { m[a.staffId] = a; });
        var rows = S.staff.filter(function (s) { return s.active; }).map(function (s) {
          var a = m[s.id];
          return '<tr><td><b>' + esc(s.name) + '</b><div class="small muted">' + esc(s.job) + '</div></td><td>' + (a && a.inAt ? '<span class="pill p-ok">' + fmtTime(a.inAt) + '</span>' : '<span class="pill p-redo">Absent</span>') + '</td><td>' + (a && a.outAt ? fmtTime(a.outAt) : '—') + '</td><td class="num">' + (a && a.hours ? a.hours : '') + '</td>' +
            '<td>' + (a && a.inPhoto ? photoImg(a.inPhoto) : '') + '</td><td class="small">' + (a && a.inLoc ? '<a target="_blank" rel="noopener" href="https://maps.google.com/?q=' + encodeURIComponent(a.inLoc) + '">📍 Map</a>' : '') + '</td></tr>';
        }).join('');
        var present = S.attItems.filter(function (a) { return a.inAt; }).length;
        $('#a-list').innerHTML = '<div class="small muted" style="margin-bottom:8px">Present ' + present + ' / ' + S.staff.filter(function (s) { return s.active; }).length + '</div><div class="tbl-wrap"><table class="tbl"><tr><th>Staff</th><th>In</th><th>Out</th><th class="num">Hours</th><th>Selfie</th><th>Location</th></tr>' + rows + '</table></div>';
      }).catch(fail);
    }
  }

  /* ---------------------------- REQUESTS ---------------------------- */
  function vRequests(el) {
    var f = S.reqFilter;
    var list = S.requests.filter(function (q) {
      if (f === 'active') return ['open', 'allotted', 'redo', 'done'].indexOf(q.code) >= 0;
      if (f === 'mine') return q.allotTo === S.me.id || q.raisedBy === S.me.id;
      if (f === 'closed') return q.code === 'ok' || q.code === 'cancel';
      return true;
    });
    el.innerHTML = '<div class="toolbar"><div class="seg">' + [['active', 'Active'], ['mine', 'Mine'], ['closed', 'Closed'], ['all', 'All']].map(function (x) { return '<button data-rf="' + x[0] + '" class="' + (f === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<span class="grow"></span><button class="btn primary" id="r-new">＋ ' + t('raise') + '</button></div>' +
      (list.length ? '<div class="tlist">' + list.map(reqItem).join('') + '</div>' : '<div class="card empty"><div class="big">🛠️</div>No requests</div>');
    $('#r-new').onclick = newRequest;
    el.onclick = function (e) {
      var b = e.target.closest('[data-rf]');
      if (b) { S.reqFilter = b.dataset.rf; vRequests(el); return; }
      var o = e.target.closest('[data-req]');
      if (o) openRequest(S.requests.filter(function (q) { return q.id === o.dataset.req; })[0]);
    };
  }
  function reqItem(q) {
    var mineToDo = q.allotTo === S.me.id && (q.code === 'allotted' || q.code === 'redo');
    return '<div class="titem s-' + ({ open: 'part', allotted: 'part', done: 'done', ok: 'ok', redo: 'redo', cancel: 'pending' }[q.code] || 'pending') + '" data-req="' + esc(q.id) + '">' +
      '<div class="tm" style="min-width:64px;font-size:12px">' + esc(q.id.replace(/^R\d{4}/, 'R')) + '<small>' + fmtDT(q.raisedAt).split(',')[0] + '</small></div>' +
      '<div class="bd"><div class="tt">' + esc(q.task) + '</div><div class="meta">' + reqPill(q.code) + prioPill(q.priority) + (q.place ? '<span class="tag">' + esc(q.place) + '</span>' : '') +
      '<span class="tag">by ' + esc(staffName(q.raisedBy)) + '</span>' + (q.allotTo ? '<span class="tag">→ ' + esc(staffName(q.allotTo)) + (q.due ? ' · ' + fmtDate(q.due) : '') + '</span>' : '') +
      (mineToDo ? '<span class="pill p-overdue">Your action</span>' : '') + '</div></div></div>';
  }
  function placeOptions(sel) { return '<option value="">—</option>' + S.places.map(function (p) { return '<option ' + (p === sel ? 'selected' : '') + '>' + esc(p) + '</option>'; }).join(''); }
  function staffOptions(sel, onlyActive) { return '<option value="">— select —</option>' + S.staff.filter(function (s) { return !onlyActive || s.active || (sel && s.id === sel); }).map(function (s) { return '<option value="' + esc(s.id) + '" ' + (s.id === sel ? 'selected' : '') + '>' + esc(s.name) + ' (' + esc(s.id) + ')</option>'; }).join(''); }

  function newRequest() {
    var photo = null;
    var m = modal('＋ ' + t('raise'),
      '<label class="f">' + t('what') + ' *</label><input class="inp" id="nr-task" maxlength="200">' +
      '<div class="row2"><div><label class="f">' + t('place') + '</label><select class="inp" id="nr-place">' + placeOptions(S.me.place !== 'Both' ? S.me.place : '') + '</select></div>' +
      '<div><label class="f">' + t('priority') + '</label><select class="inp" id="nr-prio"><option>Normal</option><option>High</option><option>Low</option></select></div></div>' +
      '<label class="f">' + t('details') + '</label><textarea class="inp" id="nr-det"></textarea>' +
      (isBoss() ? '<div class="row2"><div><label class="f">Allot to (optional)</label><select class="inp" id="nr-to">' + staffOptions('', true) + '</select></div><div><label class="f">Due</label><input type="date" class="inp" id="nr-due" value="' + S.today + '"></div></div>' : '') +
      '<label class="f">' + t('photoOpt') + '</label><div class="thumbs" id="nr-ph"></div><button class="btn sm" id="nr-pick" style="margin-top:6px">📷 ' + t('takePhoto') + '</button>',
      '<button class="btn" data-close>' + t('cancel') + '</button><button class="btn primary" id="nr-save">' + t('save') + '</button>');
    $('#nr-pick', m).onclick = function () { pickImage('environment').then(function (i) { if (i) { photo = i; $('#nr-ph').innerHTML = '<img class="thumb" src="' + i + '">'; } }); };
    $('#nr-save', m).onclick = function () {
      var d = { task: $('#nr-task').value.trim(), place: $('#nr-place').value, priority: $('#nr-prio').value, details: $('#nr-det').value.trim(), photo: photo || undefined };
      if (!d.task) { toast(t('what'), 'err'); return; }
      if (isBoss()) { d.allotTo = $('#nr-to').value; d.due = $('#nr-due').value; }
      api('requestCreate', d, { busyText: 'Saving…' }).then(function (j) { S.requests.unshift(j.request); closeModal(); toast('✔ ' + j.request.id, 'ok'); render(); }).catch(fail);
    };
  }
  function openRequest(q) {
    if (!q) return;
    var boss = isBoss();
    var mine = q.allotTo === S.me.id;
    var donePhoto = null;
    var body = '<div class="kv"><span>ID</span><span>' + esc(q.id) + '</span><span>Status</span><span>' + reqPill(q.code) + ' ' + prioPill(q.priority) + '</span>' +
      '<span>' + t('place') + '</span><span>' + esc(q.place || '—') + '</span><span>Raised</span><span>' + esc(staffName(q.raisedBy)) + ' · ' + fmtDT(q.raisedAt) + '</span>' +
      (q.allotTo ? '<span>Allotted</span><span>' + esc(staffName(q.allotTo)) + ' · due ' + fmtDate(q.due) + '</span>' : '') +
      (q.doneAt ? '<span>Done</span><span>' + fmtDT(q.doneAt) + '</span>' : '') +
      (q.checkedBy ? '<span>Checked</span><span>' + esc(staffName(q.checkedBy)) + ' · ' + fmtDT(q.checkedAt) + '</span>' : '') + '</div>' +
      (q.details ? '<div class="note info">' + esc(q.details) + '</div>' : '') +
      (q.remark ? '<div class="note ' + (q.code === 'redo' ? 'bad' : 'ok') + '"><b>' + t('supRemark') + ':</b> ' + esc(q.remark) + '</div>' : '') +
      (q.doneRemark ? '<div class="note info"><b>Done remark:</b> ' + esc(q.doneRemark) + '</div>' : '') +
      '<div class="thumbs" style="margin-top:10px">' + (q.photo ? '<div><div class="small muted">Request</div>' + photoImg(q.photo) + '</div>' : '') + (q.donePhoto ? '<div><div class="small muted">Done</div>' + photoImg(q.donePhoto) + '</div>' : '') + '</div>';
    var canAllot = boss && ['open', 'allotted', 'redo'].indexOf(q.code) >= 0;
    var canDone = (mine || boss) && (q.code === 'allotted' || q.code === 'redo');
    if (canAllot) body += '<div class="section-h">' + t('allot') + '</div><div class="row2"><div><select class="inp" id="rq-to">' + staffOptions(q.allotTo, true) + '</select></div><div><input type="date" class="inp" id="rq-due" value="' + (q.due || S.today) + '"></div></div>';
    if (canDone) body += '<div class="section-h">' + t('markDone') + '</div><div class="thumbs" id="rq-ph"></div><button class="btn sm" id="rq-pick">📷 ' + t('takePhoto') + ' *</button><label class="f">' + t('remark') + '</label><textarea class="inp" id="rq-rem"></textarea>';
    var foot = '';
    if (boss && q.code === 'done') foot += '<button class="btn bad" data-ra="redo">↺ Redo</button><button class="btn ok" data-ra="ok">✔ Close</button>';
    if (canAllot) foot += '<button class="btn navy" data-ra="allot">' + t('allot') + '</button>';
    if (canDone) foot += '<button class="btn primary" data-ra="done">✔ ' + t('markDone') + '</button>';
    if ((boss || q.raisedBy === S.me.id) && ['ok', 'cancel'].indexOf(q.code) < 0) foot = '<button class="btn ghost" data-ra="cancel">' + t('cancel') + ' request</button>' + foot;
    if (!foot) foot = '<button class="btn" data-close>' + t('close') + '</button>';
    var m = modal(esc(q.task), body, foot);
    var pk = $('#rq-pick', m); if (pk) pk.onclick = function () { pickImage('environment').then(function (i) { if (i) { donePhoto = i; $('#rq-ph').innerHTML = '<img class="thumb" src="' + i + '">'; } }); };
    m.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ra]'); if (!b) return;
      var act = b.dataset.ra, d = { id: q.id };
      if (act === 'allot') { d.act = 'allot'; d.allotTo = $('#rq-to').value; d.due = $('#rq-due').value; if (!d.allotTo) { toast('Select staff', 'err'); return; } }
      else if (act === 'done') { d.act = 'done'; d.photo = donePhoto; d.remark = $('#rq-rem').value.trim(); if (!donePhoto) { toast(t('takePhoto') + ' *', 'err'); return; } }
      else if (act === 'ok' || act === 'redo') { d.act = 'check'; d.decision = act; if (act === 'redo') { var r = prompt('What to redo?'); if (!r) return; d.remark = r; } }
      else if (act === 'cancel') { var c = prompt('Reason for cancel?'); if (c === null) return; d.act = 'cancel'; d.remark = c; }
      api('requestAction', d, { busyText: 'Saving…' }).then(function (j) {
        S.requests = S.requests.map(function (x) { return x.id === q.id ? j.request : x; });
        closeModal(); toast('✔ Saved', 'ok'); render();
      }).catch(fail);
    });
  }

  /* ----------------------------- REPORTS ---------------------------- */
  function vReports(el) {
    var from = S.repFrom || addDays(S.today, -29), to = S.repTo || S.today;
    el.innerHTML = '<div class="toolbar"><label class="small muted">From</label><input type="date" class="inp" id="r-from" value="' + from + '" max="' + S.today + '"><label class="small muted">To</label><input type="date" class="inp" id="r-to" value="' + to + '" max="' + S.today + '">' +
      '<div class="seg"><button data-rng="0">Today</button><button data-rng="6">7 days</button><button data-rng="29">30 days</button><button data-rng="m">This month</button></div>' +
      '<button class="btn primary" id="r-run">Run</button><span class="grow"></span><button class="btn sm ghost" id="r-csv" ' + (S.report ? '' : 'disabled') + '>⬇ CSV</button><button class="btn sm ghost" id="r-mcsv" ' + (S.missed ? '' : 'disabled') + '>⬇ Missed CSV</button></div><div id="r-body"></div>';
    function run() {
      var f = $('#r-from').value, tt = $('#r-to').value;
      S.repFrom = f; S.repTo = tt;
      Promise.all([api('report', { from: f, to: tt }), api('missed', { from: f, to: tt }, { silent: true })]).then(function (r) { S.report = r[0]; S.missed = r[1].items; vReports(el); }).catch(fail);
    }
    $('#r-run').onclick = run;
    el.querySelectorAll('[data-rng]').forEach(function (b) {
      b.onclick = function () {
        var v = b.dataset.rng;
        $('#r-to').value = S.today;
        $('#r-from').value = v === 'm' ? S.today.slice(0, 8) + '01' : addDays(S.today, -(+v));
        run();
      };
    });
    $('#r-csv').onclick = function () {
      var r = S.report; if (!r) return;
      csv('staff-report_' + r.from + '_to_' + r.to + '.csv', [['Staff ID', 'Name', 'Role', 'Place', 'Due', 'Approved', 'Submitted', 'Not done', 'Pending', 'Missed', 'Late', 'Completion %', 'Present days']]
        .concat(r.staff.map(function (s) { return [s.id, s.name, s.role, s.place, s.due, s.approved, s.submitted, s.notDone, s.pending, s.missed, s.late, s.pct, s.presentDays]; })));
    };
    $('#r-mcsv').onclick = function () {
      if (!S.missed) return;
      csv('missed-tasks_' + S.repFrom + '_to_' + S.repTo + '.csv', [['Date', 'Task ID', 'Task', 'Place', 'Doer', 'Frequency']].concat(S.missed.map(function (m) { return [m.date, m.taskId, m.task, m.place, m.doerName, m.freq]; })));
    };
    if (!S.report) { run(); return; }
    var r = S.report, tot = { due: 0, approved: 0, submitted: 0, missed: 0, late: 0, notDone: 0, pending: 0 };
    r.staff.forEach(function (s) { for (var k in tot) tot[k] += s[k]; });
    var h = '<div class="kpis">' + kpi('Tasks due', tot.due, '') + kpi('Approved', tot.approved, 'ok') + kpi('Submitted', tot.submitted, 'warn') + kpi('Missed', tot.missed, 'bad') + kpi('Late', tot.late, 'warn') +
      kpi('Completion', tot.due ? Math.round((tot.approved + tot.submitted) * 100 / tot.due) + '%' : '—', 'info') + '</div>';
    h += '<div class="card"><h3>👥 Staff performance · ' + fmtDate(r.from) + ' – ' + fmtDate(r.to) + '</h3><div class="tbl-wrap"><table class="tbl"><tr><th>Staff</th><th class="num">Due</th><th class="num">Approved</th><th class="num">Submitted</th><th class="num">Not done</th><th class="num">Missed</th><th class="num">Late</th><th class="num">Present</th><th style="min-width:150px">Completion</th></tr>' +
      r.staff.map(function (s) {
        return '<tr><td><b>' + esc(s.name) + '</b><div class="small muted">' + esc(s.role) + ' · ' + esc(s.place) + '</div></td><td class="num">' + s.due + '</td><td class="num">' + s.approved + '</td><td class="num">' + s.submitted + '</td><td class="num">' + s.notDone + '</td><td class="num" style="color:' + (s.missed ? 'var(--bad)' : '') + '">' + s.missed + '</td><td class="num">' + s.late + '</td><td class="num">' + s.presentDays + '</td>' +
          '<td><div style="display:flex;align-items:center;gap:8px"><div class="prog" style="flex:1"><i class="a" style="width:' + s.pct + '%"></i></div><b class="small">' + s.pct + '%</b></div></td></tr>';
      }).join('') + '</table></div></div>';
    var pl = r.byPlace;
    h += '<div class="grid g2" style="margin-top:14px"><div class="card"><h3>📍 By place</h3><div class="tbl-wrap"><table class="tbl"><tr><th>Place</th><th class="num">Due</th><th class="num">Done</th><th class="num">Missed</th><th class="num">%</th></tr>' +
      Object.keys(pl).sort().map(function (k) { var b = pl[k], d = b.approved + b.submitted; return '<tr><td>' + esc(k) + '</td><td class="num">' + b.due + '</td><td class="num">' + d + '</td><td class="num">' + b.missed + '</td><td class="num">' + (b.due ? Math.round(d * 100 / b.due) : 0) + '%</td></tr>'; }).join('') + '</table></div></div>';
    var ms = S.missed || [];
    h += '<div class="card"><h3>❌ Missed tasks <span class="sp"></span><span class="badge">' + ms.length + '</span></h3>' + (ms.length ? '<div class="tbl-wrap" style="max-height:420px"><table class="tbl"><tr><th>Date</th><th>Task</th><th>Doer</th></tr>' +
      ms.slice().reverse().slice(0, 300).map(function (m) { return '<tr><td class="small">' + fmtDate(m.date) + '</td><td>' + esc(S.lang === 'hi' && m.hi ? m.hi : m.task) + '<div class="small muted">' + esc(m.place) + ' · ' + freqLabel(m.freq) + '</div></td><td>' + esc(m.doerName) + '</td></tr>'; }).join('') + '</table></div>' : '<div class="empty">No missed tasks 🎉</div>') + '</div></div>';
    $('#r-body').innerHTML = h;
  }
  function csv(name, rows) {
    var txt = '﻿' + rows.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }

  /* --------------------------- TASK MASTER -------------------------- */
  function vTasks(el) {
    var F = S.taskFilter;
    var list = S.tasks.filter(function (x) {
      if (F.place && x.place !== F.place) return false;
      if (F.doer && x.doer !== F.doer) return false;
      if (F.freq && x.freq !== F.freq) return false;
      if (F.active === 'true' && !x.active) return false;
      if (F.active === 'false' && x.active) return false;
      if (F.q) { var s = (x.id + ' ' + x.en + ' ' + x.hi).toLowerCase(); if (s.indexOf(F.q.toLowerCase()) < 0) return false; }
      return true;
    });
    el.innerHTML = '<div class="toolbar"><input class="inp grow" id="tk-q" placeholder="🔍 Search task / ID" value="' + esc(F.q) + '">' +
      '<select class="inp" id="tk-place"><option value="">All places</option>' + S.places.map(function (p) { return '<option ' + (p === F.place ? 'selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select>' +
      '<select class="inp" id="tk-doer"><option value="">All doers</option>' + S.staff.map(function (s) { return '<option value="' + esc(s.id) + '" ' + (s.id === F.doer ? 'selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>' +
      '<select class="inp" id="tk-freq"><option value="">All frequency</option>' + ['daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'halfyearly', 'yearly'].map(function (f) { return '<option value="' + f + '" ' + (f === F.freq ? 'selected' : '') + '>' + freqLabel(f) + '</option>'; }).join('') + '</select>' +
      '<select class="inp" id="tk-act"><option value="true">Active</option><option value="false">Inactive</option><option value="">All</option></select>' +
      '<button class="btn primary" id="tk-new">＋ New task</button></div>' +
      '<div class="small muted" style="margin-bottom:8px">' + list.length + ' of ' + S.tasks.length + ' tasks</div>' +
      '<div class="tbl-wrap"><table class="tbl"><tr><th>ID</th><th>Task</th><th>Place</th><th>Doer</th><th>Frequency</th><th>First due</th><th>By</th><th class="num">Steps</th><th>Active</th></tr>' +
      list.map(function (x) {
        return '<tr class="click" data-tk="' + esc(x.id) + '"><td class="small"><b>' + esc(x.id) + '</b></td><td>' + esc(x.en) + '<div class="small muted">' + esc(x.hi) + '</div></td><td>' + esc(x.place) + '</td><td>' + esc(staffName(x.doer)) + '</td><td>' + freqLabel(x.freq) + (x.skipSunday ? ' <span class="tag">No Sun</span>' : '') + '</td><td class="small">' + fmtDate(x.first) + '</td><td>' + esc(x.finishBy) + '</td><td class="num">' + x.steps.length + '</td><td>' + (x.active ? '<span class="pill p-ok">Yes</span>' : '<span class="pill p-pending">No</span>') + '</td></tr>';
      }).join('') + '</table></div>';
    $('#tk-act').value = F.active;
    var q = $('#tk-q');
    q.oninput = function () { F.q = q.value; clearTimeout(S._tq); S._tq = setTimeout(function () { var pos = q.selectionStart; vTasks(el); var n = $('#tk-q'); n.focus(); n.setSelectionRange(pos, pos); }, 250); };
    ['place', 'doer', 'freq'].forEach(function (k) { $('#tk-' + k).onchange = function () { F[k] = this.value; vTasks(el); }; });
    $('#tk-act').onchange = function () { F.active = this.value; vTasks(el); };
    $('#tk-new').onclick = function () { editTask(null); };
    el.onclick = function (e) { var r = e.target.closest('[data-tk]'); if (r) editTask(S.tasks.filter(function (x) { return x.id === r.dataset.tk; })[0]); };
  }
  function editTask(tk) {
    var isNew = !tk;
    tk = tk ? JSON.parse(JSON.stringify(tk)) : { id: '', en: '', hi: '', place: S.places[0] || '', doer: '', freq: 'daily', first: S.today, finishBy: '10:00', steps: [], skipSunday: false, active: true, photoReq: true };
    function stepsHtml() {
      return tk.steps.map(function (s, i) {
        return '<div class="step-edit"><input class="inp" data-se="en" data-i="' + i + '" placeholder="Step ' + (i + 1) + ' (English)" value="' + esc(s.en) + '"><input class="inp hi" data-se="hi" data-i="' + i + '" placeholder="हिंदी" value="' + esc(s.hi) + '">' +
          '<div style="display:flex;gap:4px"><button class="btn sm ghost" data-su="' + i + '" title="Up">↑</button><button class="btn sm ghost" data-sd="' + i + '" title="Remove">✕</button></div></div>';
      }).join('') || '<div class="small muted">No checklist — doer uploads one photo of the work.</div>';
    }
    var body = '<label class="f">Task (English) *</label><input class="inp" id="te-en" value="' + esc(tk.en) + '">' +
      '<label class="f">Task (Hindi)</label><input class="inp" id="te-hi" value="' + esc(tk.hi) + '">' +
      '<div class="row2"><div><label class="f">Place *</label><input class="inp" id="te-place" list="te-places" value="' + esc(tk.place) + '"><datalist id="te-places">' + S.places.map(function (p) { return '<option value="' + esc(p) + '">'; }).join('') + '</datalist></div>' +
      '<div><label class="f">Doer *</label><select class="inp" id="te-doer">' + staffOptions(tk.doer, true) + '</select></div></div>' +
      '<div class="row3"><div><label class="f">Frequency *</label><select class="inp" id="te-freq">' + ['daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'halfyearly', 'yearly'].map(function (f) { return '<option value="' + f + '" ' + (f === tk.freq ? 'selected' : '') + '>' + freqLabel(f) + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="f">First due date *</label><input type="date" class="inp" id="te-first" value="' + esc(tk.first) + '"></div>' +
      '<div><label class="f">Finish by *</label><input type="time" class="inp" id="te-fin" value="' + esc(tk.finishBy) + '"></div></div>' +
      '<label class="check"><input type="checkbox" id="te-sun" ' + (tk.skipSunday ? 'checked' : '') + '> Skip Sunday (daily tasks)</label>' +
      '<label class="check"><input type="checkbox" id="te-ph" ' + (tk.photoReq !== false ? 'checked' : '') + '> Photo required</label>' +
      '<label class="check"><input type="checkbox" id="te-act" ' + (tk.active ? 'checked' : '') + '> Active</label>' +
      '<div class="section-h">☑ Checklist steps <span class="sp" style="flex:1"></span><button class="btn sm" id="te-add">＋ Step</button></div><div id="te-steps">' + stepsHtml() + '</div>' +
      '<div class="note info small">Weekly/fortnightly repeat on the same weekday as first due date; monthly/quarterly/half-yearly/yearly on the same date. Pending periodic tasks carry forward as overdue until done.</div>';
    var m = modal(isNew ? '＋ New task' : 'Edit task · ' + esc(tk.id), body, (!isNew && isMd() ? '<button class="btn bad" id="te-del" style="margin-right:auto">🗑 Delete</button>' : '') + '<button class="btn" data-close>Cancel</button><button class="btn primary" id="te-save">Save</button>', { wide: true });
    var tdel = $('#te-del', m); if (tdel) tdel.onclick = function () { confirmDeleteTask(tk); };
    function syncSteps() { m.querySelectorAll('[data-se]').forEach(function (inp) { tk.steps[+inp.dataset.i][inp.dataset.se] = inp.value; }); }
    function redrawSteps() { $('#te-steps', m).innerHTML = stepsHtml(); }
    m.addEventListener('click', function (e) {
      var b;
      if (e.target.closest('#te-add')) { syncSteps(); tk.steps.push({ en: '', hi: '' }); redrawSteps(); }
      else if ((b = e.target.closest('[data-sd]'))) { syncSteps(); tk.steps.splice(+b.dataset.sd, 1); redrawSteps(); }
      else if ((b = e.target.closest('[data-su]'))) { syncSteps(); var i = +b.dataset.su; if (i > 0) { var x = tk.steps[i]; tk.steps[i] = tk.steps[i - 1]; tk.steps[i - 1] = x; } redrawSteps(); }
      else if (e.target.closest('#te-save')) {
        syncSteps();
        var d = { id: tk.id, en: $('#te-en').value.trim(), hi: $('#te-hi').value.trim(), place: $('#te-place').value.trim(), doer: $('#te-doer').value, freq: $('#te-freq').value,
          first: $('#te-first').value, finishBy: $('#te-fin').value, skipSunday: $('#te-sun').checked, active: $('#te-act').checked, photoReq: $('#te-ph').checked,
          steps: tk.steps.filter(function (s) { return (s.en || '').trim() || (s.hi || '').trim(); }) };
        if (!d.en || !d.place || !d.doer || !d.first || !d.finishBy) { toast('Fill all * fields', 'err'); return; }
        if (isNew) {
          var dup = S.tasks.filter(function (x) { return x.active && x.doer === d.doer && x.en.trim().toLowerCase() === d.en.toLowerCase() && (x.place || '').trim().toLowerCase() === d.place.toLowerCase(); });
          if (dup.length && !confirm('Ye task (' + d.en + ') isi doer aur place ke liye pehle se hai: ' + dup.map(function (x) { return x.id; }).join(', ') + '\nPhir bhi naya task banayein?')) return;
        }
        api('saveTask', { task: d }, { busyText: 'Saving…' }).then(function (r) { closeModal(); toast(r && r.moveError ? '✔ Task saved — lekin adhuri entries naye doer ko shift nahi hui (Firestore rules check karein)' : '✔ Task saved' + (r && r.movedLogs ? ' · ' + r.movedLogs + ' adhuri entry naye doer ko shift' : ''), r && r.moveError ? 'err' : 'ok'); return api('tasks', {}, { silent: true }); })
          .then(function (j) { S.tasks = j.items; if (S.places.indexOf(d.place) < 0) S.places.push(d.place); S.boardItems = null; S.dashItems = null; render(); }).catch(fail);
      }
    });
  }

  function confirmDeleteTask(tk) {
    if (!tk || !tk.id || !isMd()) return;
    var m = modal('🗑 Delete task',
      '<p>Kya aap task <b>' + esc(tk.id) + '</b> — ' + esc(tk.en) + ' (' + esc(staffName(tk.doer)) + ') ko permanently delete karna chahte hain?</p>' +
      '<div class="note info">• Task list, Task Board aur doer ki list se hat jayega.<br>• Purani history (logs / photos) safe rahegi.<br>• Ye Task ID kisi naye task ko dobara nahi milegi.<br>• Sirf kuch time ke liye band karna ho to <b>Edit → Active</b> untick karein.</div>' +
      '<label class="f">Confirm karne ke liye Task ID <b>' + esc(tk.id) + '</b> type karein</label><input class="inp" id="td-confirm" autocomplete="off" autocapitalize="none">',
      '<button class="btn" data-close>Cancel</button><button class="btn bad" id="td-go" disabled>🗑 Delete</button>');
    var inp = $('#td-confirm', m), go = $('#td-go', m);
    inp.oninput = function () { go.disabled = inp.value.trim() !== tk.id; };
    inp.focus();
    go.onclick = function () {
      if (go.disabled) return;
      api('deleteTask', { id: tk.id }, { busyText: 'Deleting…' }).then(function () {
        closeModal(); toast('✔ Task ' + tk.id + ' deleted', 'ok');
        return api('tasks', {}, { silent: true });
      }).then(function (j) {
        if (!j) return;
        S.tasks = j.items; S.boardItems = null; S.dashItems = null;
        S.agenda = (S.agenda || []).filter(function (a) { return a.task.id !== tk.id; });
        render();
      }).catch(fail);
    };
  }

  /* ----------------------------- STAFF ------------------------------ */
  function vStaff(el) {
    el.innerHTML = '<div class="toolbar"><span class="grow muted small">' + S.staff.length + ' staff</span><button class="btn primary" id="st-new">＋ Add staff</button></div>' +
      '<div class="tbl-wrap"><table class="tbl"><tr><th>Staff ID</th><th>Name</th><th>Job</th><th>Role</th><th>Place</th><th>Phone</th><th class="num">Tasks</th><th>Active</th><th></th></tr>' +
      S.staff.map(function (s) {
        var n = S.tasks.filter(function (x) { return x.doer === s.id && x.active; }).length;
        return '<tr class="click" data-st="' + esc(s.id) + '"><td><b>' + esc(s.id) + '</b></td><td>' + esc(s.name) + '</td><td class="small">' + esc(s.job) + '</td><td><span class="tag">' + esc(s.role) + '</span></td><td>' + esc(s.place) + '</td><td class="small">' + esc(s.phone) + '</td><td class="num">' + n + '</td><td>' + (s.active ? '<span class="pill p-ok">Yes</span>' : '<span class="pill p-pending">No</span>') + '</td>' +
          '<td class="num">' + (s.id === S.me.id ? '' : '<button class="btn sm bad" data-st-del="' + esc(s.id) + '" title="Delete staff">🗑 Delete</button>') + '</td></tr>';
      }).join('') + '</table></div>';
    $('#st-new').onclick = function () { editStaff(null); };
    el.onclick = function (e) {
      var d = e.target.closest('[data-st-del]');
      if (d) { e.stopPropagation(); confirmDeleteStaff(S.staff.filter(function (x) { return x.id === d.dataset.stDel; })[0]); return; }
      var r = e.target.closest('[data-st]'); if (r) editStaff(S.staff.filter(function (x) { return x.id === r.dataset.st; })[0]);
    };
  }
  function confirmDeleteStaff(s) {
    if (!s || !isMd()) return;
    if (s.id === S.me.id) { toast('Aap khud ka account delete nahi kar sakte', 'err'); return; }
    var n = S.tasks.filter(function (x) { return x.doer === s.id && x.active; }).length;
    var m = modal('🗑 Delete staff',
      '<p>Kya aap <b>' + esc(s.name) + '</b> (<b>' + esc(s.id) + '</b>) ko permanently delete karna chahte hain?</p>' +
      '<div class="note info">• Ye staff login nahi kar payega aur login list se hat jayega.<br>• Purani history (logs, attendance, requests) safe rahegi.<br>• Sirf kuch time ke liye band karna ho to <b>Edit → Active</b> untick karein.</div>' +
      (n ? '<div class="note bad">⚠ Iske paas ' + n + ' active task hain — delete se pehle Task Master me inhe dusre staff ko assign karein ya inactive karein.</div>' : '') +
      '<label class="f">Confirm karne ke liye Staff ID <b>' + esc(s.id) + '</b> type karein</label><input class="inp" id="sd-confirm" autocomplete="off" autocapitalize="none">',
      '<button class="btn" data-close>Cancel</button><button class="btn bad" id="sd-go" disabled>🗑 Delete</button>');
    var inp = $('#sd-confirm', m), go = $('#sd-go', m);
    inp.oninput = function () { go.disabled = inp.value.trim().toLowerCase() !== s.id; };
    inp.focus();
    go.onclick = function () {
      if (go.disabled) return;
      api('deleteStaff', { id: s.id }, { busyText: 'Deleting…' }).then(function () {
        closeModal(); toast('✔ ' + s.name + ' deleted', 'ok'); boot();
      }).catch(fail);
    };
  }
  function editStaff(s) {
    var isNew = !s;
    s = s || { id: '', name: '', job: '', role: 'doer', place: '', phone: '', active: true };
    var m = modal(isNew ? '＋ Add staff' : 'Edit · ' + esc(s.name),
      '<div class="row2"><div><label class="f">Staff ID (login) *</label><input class="inp" id="se-id" value="' + esc(s.id) + '" ' + (isNew ? '' : 'disabled') + '></div><div><label class="f">Name *</label><input class="inp" id="se-name" value="' + esc(s.name) + '"></div></div>' +
      '<label class="f">Job / duty</label><input class="inp" id="se-job" value="' + esc(s.job) + '">' +
      '<div class="row3"><div><label class="f">Role *</label><select class="inp" id="se-role"><option value="doer">Doer</option><option value="supervisor">Supervisor</option><option value="md">MD (Boss)</option></select></div>' +
      '<div><label class="f">Place</label><input class="inp" id="se-place" list="se-places" value="' + esc(s.place) + '"><datalist id="se-places"><option value="Both">' + S.places.map(function (p) { return '<option value="' + esc(p) + '">'; }).join('') + '</datalist></div>' +
      '<div><label class="f">Phone</label><input class="inp" id="se-phone" value="' + esc(s.phone) + '"></div></div>' +
      '<label class="f">' + (isNew ? 'Password *' : 'New password (leave blank to keep)') + '</label><input class="inp" id="se-pw" type="text" autocomplete="off">' +
      '<label class="check"><input type="checkbox" id="se-act" ' + (s.active ? 'checked' : '') + '> Active (can login)</label>',
      (!isNew && s.id !== S.me.id ? '<button class="btn bad" id="se-del" style="margin-right:auto">🗑 Delete</button>' : '') +
      '<button class="btn" data-close>Cancel</button><button class="btn primary" id="se-save">Save</button>');
    $('#se-role', m).value = s.role;
    var del = $('#se-del', m); if (del) del.onclick = function () { confirmDeleteStaff(s); };
    $('#se-save', m).onclick = function () {
      var d = { isNew: isNew, id: $('#se-id').value.trim().toLowerCase(), name: $('#se-name').value.trim(), job: $('#se-job').value.trim(), role: $('#se-role').value, place: $('#se-place').value.trim(), phone: $('#se-phone').value.trim(), password: $('#se-pw').value.trim(), active: $('#se-act').checked };
      if (!d.id || !d.name || (isNew && !d.password)) { toast('Fill all * fields', 'err'); return; }
      if (isNew) {
        if (S.staff.some(function (x) { return x.id === d.id; })) { toast('Ye Staff ID pehle se hai: ' + d.id, 'err'); return; }
        var sameName = S.staff.filter(function (x) { return (x.name || '').trim().toLowerCase() === d.name.toLowerCase(); });
        if (sameName.length && !confirm('Is naam (' + d.name + ') ka staff pehle se hai: ' + sameName.map(function (x) { return x.id; }).join(', ') + '\nPhir bhi naya staff banayein?')) return;
      }
      api('saveStaff', { staff: d }, { busyText: 'Saving…' }).then(function () { closeModal(); toast('✔ Staff saved', 'ok'); boot(); }).catch(fail);
    };
  }

  /* ---------------------------- PROFILE ----------------------------- */
  function vProfile(el) {
    el.innerHTML = '<div class="card"><div class="brand"><div class="brand-logo" style="background:linear-gradient(135deg,' + avatarColor(S.me.id) + ',rgba(15,33,71,.6))">' + esc(S.me.name.charAt(0)) + '</div><div><h1 style="font-size:19px">' + esc(S.me.name) + '</h1><small>' + esc(S.me.job) + ' · ' + esc(S.me.role) + ' · ' + esc(S.me.place) + '</small></div></div>' +
      '<div class="kv" style="margin-top:12px"><span>Staff ID</span><span>' + esc(S.me.id) + '</span><span>Language</span><span><button class="btn sm ghost" data-lang>' + (S.lang === 'hi' ? 'English' : 'हिंदी') + '</button></span></div></div>' +
      '<div class="card"><h3>🔑 ' + t('password') + '</h3><label class="f">Old password</label><input class="inp" type="password" id="pw-old"><label class="f">New password</label><input class="inp" type="password" id="pw-new"><button class="btn primary" style="margin-top:12px" id="pw-save">' + t('save') + '</button></div>' +
      '<div class="card"><button class="btn bad block" data-logout>⎋ ' + t('logout') + '</button>' +
      '</div>' +
      '<p class="small muted" style="text-align:center;margin-top:16px">' + esc(CFG.APP_NAME || 'Maintenance Desk') + ' · ' + esc(CFG.ORG_NAME || '') + '</p>';
    $('#pw-save').onclick = function () {
      api('changePassword', { oldPassword: $('#pw-old').value, newPassword: $('#pw-new').value }).then(function () { toast('✔ Password changed', 'ok'); $('#pw-old').value = $('#pw-new').value = ''; }).catch(fail);
    };
  }

  /* ------------------------------ start ----------------------------- */
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }
  // auto refresh when app comes back to foreground (after 5 min)
  var lastBoot = Date.now();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && S.me && Date.now() - lastBoot > 300000 && !$('#modal-root').innerHTML) { lastBoot = Date.now(); boot(); }
  });
  // live updates from Firestore
  var liveT = null;
  function canRedraw() { return S.me && !$('#modal-root').innerHTML && !document.querySelector('.img-view-wrap') && busyN === 0; }
  window.MDAPI.onChange(function (kind, payload) {
    if (kind === 'attendance') {   // live attendance (alag rakha — doosre live updates ka timer na kate)
      S.dashAtt = payload.items; S.dashAttDate = payload.date;
      if (S.attItemsDate === payload.date || S.attDate === payload.date || !S.attDate) { S.attItems = payload.items; S.attItemsDate = payload.date; }
      (payload.news || []).forEach(function (n) {
        if (!S.me || n.att.staffId === S.me.id) return;
        toast('✔ ' + staffName(n.att.staffId) + (n.type === 'in' ? ' ne check-in kiya · ' + fmtTime(n.att.inAt) : ' ne check-out kiya · ' + fmtTime(n.att.outAt)), 'ok');
      });
      if (canRedraw() && ['dashboard', 'attendance'].indexOf(S.view) >= 0) render();
      return;
    }
    if (kind === 'review') { S.reviewQueue = payload; }
    if (kind === 'requests') { S.requests = payload; }
    clearTimeout(liveT);
    liveT = setTimeout(function () {
      if (!S.me) return;
      var jobs = [];
      if (kind === 'logs') {
        jobs.push(api('agenda', { date: S.today }, { silent: true }).then(function (j) { S.agenda = isBoss() ? j.items.filter(function (a) { return a.task.doer === S.me.id; }) : j.items; }));
        if (S.dashDate === S.today) S.dashItems = null;
        if (S.boardDate === S.today) S.boardItems = null;
        S.trend = null;
      }
      Promise.all(jobs).catch(function () {}).then(function () {
        if (canRedraw() && ['today', 'dashboard', 'review', 'board', 'requests'].indexOf(S.view) >= 0) render();
        else if (canRedraw()) refreshBadges();
      });
    }, 700);
  });
  function refreshBadges() {
    var items = navItems();
    items.forEach(function (i) {
      document.querySelectorAll('[data-nav="' + i[0] + '"]').forEach(function (b) {
        var old = b.querySelector('.badge'); if (old) old.remove();
        if (i[3]) b.insertAdjacentHTML('beforeend', badge(i[3]));
      });
    });
  }

  window.MDAPI.ready().then(function (signedIn) {
    if (signedIn) { S.token = 'firebase'; boot(); } else renderLogin();
  });
})();
