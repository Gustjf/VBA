/* Executive MBO Management System - screens ("Tweaked UI").
   Draws the screens and calls core.js for every rule and every change. No data rules live here. */
(function () {
  'use strict';

  var M = window.MBO, X = window.MBOXlsx, FS = window.MBOFailsafe, FM = window.MBOForms;
  var VERSION = 'Tweaked UI';
  var KEY = 'executive-mbo-management-system-tweaked-ui-10';
  var SEEN = KEY + '-guide-seen';
  var FOLD = 'executive-mbo-management-system-fold';            /* which parts of the MBO panel are folded: a habit of the reader, kept like the size */
  var VIEW = 'executive-mbo-management-system-view';            /* size and mode: kept apart from the data, so a reset leaves them alone */
  /* Before decision 128 the name had no "Executive" in front, and so had these keys. What a browser saved under the old keys is carried over once,
     so nobody finds the sample data where their own data was. */
  (function carryOver() {
    try {
      [KEY, SEEN, FOLD, VIEW].forEach(function (k) {
        var old = k.replace(/^executive-/, ''), v = localStorage.getItem(old);
        if (v === null) return;
        if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
        localStorage.removeItem(old);
      });
    } catch (e) { /* no storage: nothing to carry over */ }
  })();
  var ZOOMS = [90, 100, 110, 125, 140, 160];
  var LOGOS = window.MBO_LOGOS || { doosan: '', bobcat: '' };

  var S = null;                 /* the data (core state) */
  var ui = {
    route: { name: 'overview' }, panel: null, edit: null, flash: null, meeting: null, viewOnly: null, debug: false, renderMs: 0,
    formFind: '', masterLevel: 'all', masterFind: '', logFind: '', logWho: '', ovFilter: 'all',
    cmpA: null, cmpB: 'current', carryAll: false, fold: {}, exportOnly: false, logSheet: null,
    view: { zoom: 100, mode: 'show' },
    savedAt: null, saveFailed: false, savedPulse: false, animPage: false, animPanel: false, animSoft: false, undone: false, holdTrack: false, printing: false
  };
  var editors = {};             /* editable cells drawn in the last render, by key */
  var undoStack = [];           /* { id, data, label }: the data as it was before each change */
  var undoSeq = 0;
  var renderQueued = false, pointerDown = false, waits = 0;
  var epoch = 0, memo = {};      /* results that are costly to work out are kept until the data changes */
  var params = new URLSearchParams(location.search);

  /* ---------- tiny DOM helpers ---------- */

  function h(tag, attrs) {
    var el = document.createElement(tag), k, i;
    if (attrs) {
      for (k in attrs) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'data') { for (var d in v) el.dataset[d] = v[d]; }
        else if (k === 'value') el.value = v;
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c === null || c === undefined || c === false || c === '') return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  function $(sel) { return document.querySelector(sel); }
  function b(text) { return h('b', null, text); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* ---------- motion ----------
     render() rebuilds the page, so a CSS transition has nothing to start from. This part remembers what the last drawing showed and
     lets the new one start there: numbers count, bars and rings glide, a thumb slides to the new choice, and things that close leave
     as a picture of themselves. It never delays a change: the data and the page are already final when the movement starts.
     Off with ?still=1 and when Windows has animations turned off. */

  var STILL = params.has('still');
  var motion = { vals: null, on: null, panelGoal: null, phase: null };
  var EASE = 'cubic-bezier(.2, .7, .2, 1)', EASE_MOVE = 'cubic-bezier(.4, 0, .2, 1)';
  function calm() { return STILL || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  /* Mark an element for motionAfter. kind: 'pct' / 'int' a number that counts, 'w' a width in percent, 'ring' the length of an arc,
     'mark' gets the class "new" when it was not on the last drawing and "chg" when its value is different. */
  function mv(el, kind, key, val, sweep) {
    if (el) { el.dataset.mv = key; el.dataset.mk = kind; el.dataset.mval = String(val); if (sweep) el.dataset.msweep = '1'; }
    return el;
  }
  function all(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  /* how many pixels getBoundingClientRect reports for one CSS pixel: browsers do not agree on this when the page has a size (zoom) set */
  function rectScale() {
    var z = ui.view.zoom;
    if (rectScale.at === z) return rectScale.k;
    var probe = h('div', { style: 'position:absolute;left:0;top:0;width:100px;height:0;visibility:hidden;pointer-events:none' });
    document.body.appendChild(probe);
    var k = probe.getBoundingClientRect().width / 100;
    document.body.removeChild(probe);
    rectScale.at = z; rectScale.k = k > 0 ? k : 1;
    return rectScale.k;
  }
  /* where the thumb of each two- or three-way switch is, before the page is rebuilt */
  function flipBefore() {
    var out = {};
    if (calm()) return out;
    var boxes = all(document, '[data-flip]');
    if (!boxes.length) return out;
    var k = rectScale();
    boxes.forEach(function (box) {
      var on = box.querySelector('.on');
      if (!on) return;
      var a = box.getBoundingClientRect(), r = on.getBoundingClientRect();
      out[box.dataset.flip] = { l: (r.left - a.left) / k, r: (a.right - r.right) / k };
    });
    return out;
  }
  function flipAfter(app, was) {
    var boxes = all(app, '[data-flip]').filter(function (box) { return was[box.dataset.flip]; });
    if (!boxes.length) return;
    var k = rectScale();
    boxes.forEach(function (box) {
      var on = box.querySelector('.on'), w = was[box.dataset.flip], pseudo = box.dataset.flipPart || '::before';
      if (!on || !on.animate) return;
      var a = box.getBoundingClientRect(), r = on.getBoundingClientRect();
      var dl = w.l - (r.left - a.left) / k, dr = w.r - (a.right - r.right) / k;
      if (Math.abs(dl) < 1 && Math.abs(dr) < 1) return;
      try {
        var an = on.animate([{ left: dl + 'px', right: dr + 'px' }, { left: '0px', right: '0px' }], { duration: 220, easing: EASE_MOVE, pseudoElement: pseudo });
        if (!an.effect || an.effect.pseudoElement !== pseudo) an.cancel();      /* a browser that cannot move the thumb alone: no movement */
      } catch (e) { /* no movement */ }
    });
  }
  function glide(el, prop, from, to, entering) {
    if (!el.animate) return;
    var a = {}, z = {};
    a[prop] = from; z[prop] = to;
    try { el.animate([a, z], { duration: entering ? 280 : 360, delay: entering ? 100 : 0, easing: EASE, fill: 'backwards' }); } catch (e) { /* no movement */ }
  }
  function decimals(n) { var t = String(n), i = t.indexOf('.'); return i < 0 ? 0 : Math.min(2, t.length - i - 1); }
  function countTo(el, from, to, suffix) {
    var done = el.textContent, dec = Math.max(decimals(from), decimals(to)), t0 = null;
    if (!window.requestAnimationFrame || !isFinite(from) || !isFinite(to)) return;
    function frame(t) {
      if (!el.isConnected) return;
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / 360), e = 1 - Math.pow(1 - p, 3);
      if (p >= 1) { el.textContent = done; return; }
      el.textContent = (from + (to - from) * e).toFixed(dec) + suffix;
      requestAnimationFrame(frame);
    }
    el.textContent = from.toFixed(dec) + suffix;
    requestAnimationFrame(frame);
    setTimeout(function () { if (el.isConnected) el.textContent = done; }, 1200);      /* a window in the background draws no frames: never leave the old number */
  }
  /* After a drawing: start every marked element from what the last drawing showed. entering = another page than the last drawing;
     staged = it arrives block by block, and then the few pictures marked for it (the rings, a sheet's level bar) draw themselves once. */
  function motionAfter(app, entering, staged) {
    var prev = motion.vals, next = {}, off = calm(), sweep = staged && ui.view.mode !== 'data';
    all(app, '[data-mv]').forEach(function (el) {
      var key = el.dataset.mv, kind = el.dataset.mk, val = el.dataset.mval, had = !!prev && Object.prototype.hasOwnProperty.call(prev, key), old = had ? prev[key] : null;
      next[key] = val;
      if (off) return;
      if (kind === 'mark') {
        if (!had) { if (prev && !entering) el.classList.add('new'); } else if (old !== val) el.classList.add('chg');
      } else if (kind === 'w') {
        if (had ? old !== val : sweep && el.dataset.msweep) glide(el, 'width', (had ? old : 0) + '%', val + '%', !had);
      } else if (kind === 'ring') {
        if (had ? old !== val : sweep && el.dataset.msweep) glide(el, 'strokeDasharray', (had ? old : 0) + ' ' + el.dataset.mc, val + ' ' + el.dataset.mc, !had);
      } else if (had && old !== val) {
        countTo(el, +old, +val, kind === 'pct' ? '%' : '');
      }
    });
    motion.vals = next;
  }
  /* A label shown in capitals (a heading, a tag) would turn "MBOs" into "MBOS" and "VPs" into "VPS". The s of such a plural stays small. */
  function smallS(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), hits = [], n;
    while ((n = w.nextNode())) if (/\b[A-Z]{2,}s\b/.test(n.nodeValue) && n.parentNode && !n.parentNode.classList.contains('lc')) hits.push(n);
    hits.forEach(function (node) {
      if (window.getComputedStyle(node.parentNode).textTransform !== 'uppercase') return;
      var parts = node.nodeValue.split(/\b([A-Z]{2,})s\b/), frag = document.createDocumentFragment();
      parts.forEach(function (part, i) {
        if (i % 2) { frag.appendChild(document.createTextNode(part)); frag.appendChild(h('span', { class: 'lc' }, 's')); }
        else if (part) frag.appendChild(document.createTextNode(part));
      });
      node.parentNode.replaceChild(frag, node);
    });
  }

  /* A picture of something that was just closed. It leaves by itself and takes no clicks. */
  function ghostOf(el, cls, inside) {
    var g = inside ? h('div') : el.cloneNode(true);
    if (inside) all(el, ':scope > *').forEach(function (n) { g.appendChild(n.cloneNode(true)); });      /* a dialog: only what is in it */
    g.removeAttribute('id');
    g.className = cls;
    all(g, '[id], [for], [data-fk], [data-ek], [data-mv], [data-flip]').forEach(function (n) {
      ['id', 'for', 'data-fk', 'data-ek', 'data-mv', 'data-flip'].forEach(function (a) { n.removeAttribute(a); });
    });
    g.setAttribute('aria-hidden', 'true');
    g.inert = true;
    return g;
  }
  function leave(g, ms) { setTimeout(function () { if (g.parentNode) g.parentNode.removeChild(g); }, ms); }

  var ICONS = {
    overview: '<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/>',
    master: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    tree: '<rect x="3" y="9.5" width="6" height="5" rx="1"/><rect x="15" y="3.5" width="6" height="5" rx="1"/><rect x="15" y="15.5" width="6" height="5" rx="1"/><path d="M9 12h3M12 6v12M12 6h3M12 18h3"/>',
    history: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    download: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14"/>',
    save: '<path d="M6.5 4h11v16.5L12 16.5l-5.5 4z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    flag: '<path d="M6 21V4M6 5h11l-2.5 4 2.5 4H6"/>',
    adjust: '<path d="M4 8h8M18 8h2M4 16h2M12 16h8"/><circle cx="15" cy="8" r="2.6"/><circle cx="9" cy="16" r="2.6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v5M12 17.6v.2"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.2"/>',
    eyeoff: '<path d="M4 4l16 16M10 6.3A9.6 9.6 0 0 1 12 6c5 0 8.5 6 8.5 6a15 15 0 0 1-2.7 3.4M6.3 7.8A15 15 0 0 0 3.5 12S7 18 12 18c1.2 0 2.3-.3 3.3-.7"/>',
    share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.9l7.6-3.8M8.2 13.1l7.6 3.8"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 16.6v.2"/>',
    reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v4h4"/>',
    undo: '<path d="M8 5L4 9l4 4"/><path d="M4 9h10a5.5 5.5 0 0 1 0 11H9"/>',
    print: '<path d="M7 8V4h10v4"/><rect x="4" y="8" width="16" height="8" rx="1.5"/><path d="M7 14h10v6H7z"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7.5l8 6 8-6"/>',
    meet: '<circle cx="8.5" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.3"/><path d="M3 19c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5M14.5 14.2c.6-.2 1.3-.3 2-.3 2.2 0 3.9 1.4 4.5 4"/>',
    pc: '<rect x="3.5" y="5" width="17" height="11" rx="1.5"/><path d="M9 20h6M12 16v4"/>',
    trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10 11v6M14 11v6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    tools: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    file: '<path d="M7 3.5h7l4 4V20.5H7z"/><path d="M14 3.5v4h4"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="14" rx="1.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    eye: '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/>',
    upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>',
    paste: '<rect x="6" y="5" width="12" height="15.5" rx="1.5"/><path d="M9.5 5V3.5h5V5M9 10.5h6M9 14h6"/>'
  };
  function icon(name) {
    var s = h('span', { class: 'ico', 'aria-hidden': 'true' });
    s.innerHTML = '<svg viewBox="0 0 24 24">' + (ICONS[name] || '') + '</svg>';
    return s;
  }
  function btn(label, onclick, cls, ic, attrs) {
    var a = { class: 'btn' + (cls ? ' ' + cls : ''), type: 'button', onclick: onclick };
    if (attrs) for (var k in attrs) a[k] = attrs[k];
    return h('button', a, ic ? icon(ic) : null, h('span', { class: 'lb' }, label));
  }
  function fk(el, key) { el.dataset.fk = key; return el; }      /* keeps the keyboard on this element when the page is drawn again */
  /* "Stacey Breuer", "A and B", "A, B and C", then the count: a message names the executives while that stays short */
  function nameList(forms, is, are) {
    var n = forms.length, l = forms.map(function (x) { return x.label; });
    if (n > 3 || !n) return ex(n, is, are);
    return (n === 1 ? l[0] : l.slice(0, n - 1).join(', ') + ' and ' + l[n - 1]) + (is ? ' ' + (n === 1 ? is : are) : '');
  }
  /* "15 of 16": the hover help names who is without the MBO while that is three people or fewer */
  function without(goalId) { return S.formOrder.map(function (id) { return S.forms[id]; }).filter(function (x) { return !M.findItem(x, goalId); }); }
  function showOverview(filter) { return function () { ui.ovFilter = filter; go({ name: 'overview' }); }; }
  function linkbtn(label, onclick) { return h('button', { class: 'linkbtn', type: 'button', onclick: onclick }, label); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  /* People are counted, not paper: "16 executives", "Used by 4 executives". An executive normally has one set of MBOs. Only while
     one executive has a second set is a number given in sets, so that it is never wrong. ex(3, 'is', 'are') -> "3 executives are". */
  function ex(n, is, are) {
    var sets = once('twosets', function () { return M.readiness(S).people !== S.formOrder.length; });
    return n + ' ' + (sets ? (n === 1 ? 'set of MBOs' : 'sets of MBOs') : (n === 1 ? 'executive' : 'executives')) + (is ? ' ' + (n === 1 ? is : are) : '');
  }
  /* "The MBOs of 2 executives do not add up to 100%", or "2 sets of MBOs do not add up to 100%" while one executive has two sets */
  function notAt100(n) {
    var sets = once('twosets', function () { return M.readiness(S).people !== S.formOrder.length; });
    return sets ? ex(n, 'does', 'do') + ' not add up to 100%' : 'The MBOs of ' + ex(n) + ' do not add up to 100%';
  }
  function initial(name) { return String(name || '?').charAt(0).toUpperCase(); }

  /* Work something out once per state of the data. The change log number moves with every change. */
  function once(key, fn) {
    var stamp = epoch + ':' + S.seq + ':' + S.vseq + ':' + S.meta.phase;
    if (memo.stamp !== stamp) memo = { stamp: stamp };
    if (!(key in memo)) memo[key] = fn();
    return memo[key];
  }

  /* ---------- storage ---------- */

  function load() {
    if (!params.has('fresh')) {
      try {
        var raw = localStorage.getItem(KEY);
        if (raw) { var d = JSON.parse(raw); if (M.valid(d)) return d; }
      } catch (e) { /* storage not available or not readable: start from the sample data */ }
    }
    return M.create();
  }
  /* ?forms=demo connects a made-up form at the start, so the self-review can be shown and tested without Microsoft Forms.
     Every executive gets a link that leads to no real form. */
  function demoForms(state) {
    if (params.get('forms') !== 'demo' || state.msForms) return state;
    var who = state.user;
    state.formOrder.forEach(function (id) { M.setFormLink(state, id, 'https://forms.office.com/r/DEMO' + id); if (state.msForms && state.msForms.links[id]) delete state.msForms.links[id].q; });      /* no mark: a made-up form is never out of date */
    state.user = who;
    return state;
  }
  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(S));
      ui.saveFailed = false;
    } catch (e) { ui.saveFailed = true; }
    ui.savedAt = new Date().toISOString();
    ui.savedPulse = true;
  }
  function wipeSaved() { try { localStorage.removeItem(KEY); } catch (e) { /* nothing to remove */ } }

  /* ---------- view: size and mode ---------- */

  function loadView() {
    try { var v = JSON.parse(localStorage.getItem(VIEW) || 'null'); if (v && ZOOMS.indexOf(v.zoom) >= 0) ui.view = { zoom: v.zoom, mode: v.mode === 'data' ? 'data' : 'show', reading: v.reading === true && !params.has('fresh') }; } catch (e) { /* defaults */ }
    try { var f = JSON.parse(localStorage.getItem(FOLD) || 'null'); if (f && typeof f === 'object' && !params.has('fresh')) ['used', 'fc', 'scores', 'mbo', 'miles', 'log'].forEach(function (k) { if (typeof f[k] === 'boolean') ui.fold[k] = f[k]; }); } catch (e) { /* defaults */ }
    if (params.has('zoom') && ZOOMS.indexOf(+params.get('zoom')) >= 0) ui.view.zoom = +params.get('zoom');
    if (params.has('mode')) ui.view.mode = params.get('mode') === 'data' ? 'data' : 'show';
    if (params.has('reading')) ui.view.reading = params.get('reading') === '1';
  }
  function winW() { return window.innerWidth / (ui.view.zoom / 100); }
  function applyView() {
    var root = document.documentElement, z = ui.view.zoom / 100;
    root.style.zoom = z === 1 ? '' : String(z);
    root.style.setProperty('--z', String(z));
    root.classList.toggle('mode-data', ui.view.mode === 'data');
    root.classList.toggle('meeting', !!ui.meeting);
    root.classList.toggle('reading', reading());
    var w = winW();
    [1640, 1500, 1420, 1340, 1200, 1060].forEach(function (n) { root.classList.toggle('w' + n, w <= n); });
    root.classList.toggle('short', window.innerHeight / z < 780);      /* a low window (every laptop): the side rail and the page head give their room to the lists */
  }
  /* On a small window the side rail steps aside while the MBO panel is open, so the table keeps its room. */
  function noRail() { return !!ui.panel && !ui.meeting && winW() <= 1300; }      /* 1300: a 1080p laptop at 150% is 1280 wide */
  /* room left for the page, in CSS pixels */
  function mainW() {
    if (ui.printing) return 1000;      /* landscape paper: about 1000 px between the margins, whatever the window is */
    var w = winW();
    return w - (ui.meeting || noRail() ? 0 : (w <= 1060 ? 212 : 244)) - (ui.panel ? (w <= 1200 ? 400 : 440) : 0) - barW();
  }
  /* The width of the work area's scrollbar. Google Chrome and Microsoft Edge on Windows draw it beside the page (about 10 px), where a
     touch screen or a Mac lays it over the page (0 px). app.css always keeps its place free (scrollbar-gutter), so a table is fitted
     to the room that is left and never gets a sideways scrollbar from those few pixels. Measured, not guessed, for each size setting. */
  var barSeen = {};
  function barW() {
    var k = String(ui.view.zoom);
    if (barSeen[k] === undefined) {
      var probe = h('div', { style: 'position:absolute;top:-999px;left:0;width:100px;height:60px;overflow-y:scroll;scrollbar-width:thin;visibility:hidden' });
      document.body.appendChild(probe);
      barSeen[k] = Math.max(0, Math.min(24, probe.offsetWidth - probe.clientWidth));
      probe.remove();
    }
    return barSeen[k];
  }
  function setView(change) {
    if (change.mode && change.mode !== ui.view.mode) ui.animSoft = true;
    for (var k in change) ui.view[k] = change[k];
    try { localStorage.setItem(VIEW, JSON.stringify(ui.view)); } catch (e) { /* this session only */ }
    applyView();
    render();
  }
  function stepZoom(dir) {
    var at = ZOOMS.indexOf(ui.view.zoom) + dir;
    if (at >= 0 && at < ZOOMS.length) setView({ zoom: ZOOMS[at] });
  }

  /* ---------- navigation ---------- */

  function hashOf(r) {
    if (r.name === 'form') return '#mbo/' + r.formId;
    if (r.name === 'master') return '#master';
    if (r.name === 'cascade') return r.tab === 'who' ? '#cascade/who' : '#cascade';
    if (r.name === 'tools') return '#tools';
    if (r.name === 'history') return r.tab === 'log' ? '#history/log' : '#history';
    return '#overview';
  }
  function parseHash() {
    var p = location.hash.replace(/^#/, '').split('/');
    if ((p[0] === 'mbo' || p[0] === 'form') && S.forms[p[1]]) return { name: 'form', formId: p[1] };
    if (p[0] === 'master') return p[1] === 'map' ? { name: 'cascade' } : { name: 'master' };
    if (p[0] === 'cascade') return { name: 'cascade', tab: p[1] === 'who' ? 'who' : 'map' };
    if (p[0] === 'tools') return { name: 'tools' };
    if (p[0] === 'history') return { name: 'history', tab: p[1] === 'log' ? 'log' : 'versions' };
    return { name: 'overview' };
  }
  function go(route, keepPanel) {
    if (ui.meeting && !(route.name === 'form' && route.formId === ui.meeting)) endMeeting(true);
    ui.animPage = hashOf(route) === hashOf(ui.route) ? false : (route.name === 'history' && ui.route.name === 'history') || (route.name === 'cascade' && ui.route.name === 'cascade') ? 'part' : route.name === 'form' && ui.route.name === 'form' ? 'soft' : true;
    var coach = document.querySelector('.toast[data-coach]');
    if (coach && coach.dataset.coach !== route.name) coach.parentNode.removeChild(coach);
    ui.route = route;
    if (!keepPanel) ui.panel = null;
    ui.edit = null;
    ui.carryAll = false;
    try { history.replaceState(null, '', hashOf(route)); } catch (e) { /* file pages in some browsers */ }
    render();
    var m = $('#main');
    if (m) { m.scrollTop = 0; m.scrollLeft = 0; }
    var on = $('.rail-form.on');            /* keep the open MBO in sight in the side rail */
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }
  function openPanel(goalId, formId) {
    if (!ui.panel) ui.animPanel = true;
    ui.panel = { goalId: goalId, formId: formId || null };
    ui.carryAll = false;
    render();
  }
  function closePanel() { ui.panel = null; render(); }

  /* ---------- meeting view: one MBO, with the executive in the room ---------- */

  function startMeeting(formId) {
    ui.meeting = formId;
    ui.panel = null; ui.edit = null;
    S.note = 'Meeting with ' + S.forms[formId].label;
    ui.route = { name: 'form', formId: formId };
    ui.animPage = true;
    applyView();
    render();
    toast([b('Meeting view.'), ' Only ' + S.forms[formId].label + ' is on screen.' + (S.viewOnly ? '' : ' The change log marks each change as made in this meeting.')], { ms: 6000 });
  }
  function endMeeting(quiet) {
    if (!ui.meeting) return;
    ui.meeting = null;
    S.note = '';
    ui.panel = null;
    applyView();
    if (!quiet) { ui.animPage = true; render(); }
  }

  /* ---------- toasts ---------- */

  var toastNote = null;
  function toast(content, opts) {
    opts = opts || {};
    var box = $('#toasts');
    while (box.firstChild) box.removeChild(box.firstChild);
    var note = toastNote; toastNote = null;
    var t = h('div', { class: 'toast' + (opts.warn ? ' warn' : ''), role: 'status' }, icon(opts.warn ? 'alert' : 'check'), h('span', null, content, note ? ' ' + note : null));
    if (opts.coach) t.dataset.coach = ui.route.name;      /* a hint about one page leaves with that page */
    (opts.actions || []).forEach(function (a) {
      t.appendChild(h('button', { type: 'button', onmousedown: function (e) { e.preventDefault(); }, onclick: function () { remove(); a.fn(); } }, a.label));
    });
    function remove() { if (t.parentNode) t.parentNode.removeChild(t); }
    box.appendChild(t);
    function expire() { if (!t.parentNode || calm()) { remove(); return; } t.classList.add('out'); setTimeout(remove, 160); }
    var timer = setTimeout(expire, opts.ms || 7000);
    /* A message stays while the mouse rests on it. Without this it could leave in the moment of a click, and the click landed on the table row under it. */
    t.onmouseenter = function () { clearTimeout(timer); };
    t.onmouseleave = function () { clearTimeout(timer); timer = setTimeout(expire, 2500); };
  }

  /* ---------- undo: every change can be taken back, exactly ---------- */

  /* Run one change. Refusals are explained; real changes are saved and can be undone. */
  function act(label, fn) {
    if (S.viewOnly) return null;
    var before = M.snapshot(S), seq0 = S.seq;
    var res = fn();
    if (!res) return null;
    if (res.error) { toast(res.error + ' Nothing was changed.', { warn: true, ms: 5000 }); scheduleRender(); return null; }
    /* MBOs that are back to exactly what the executive agreed to are marked as agreed again (M.reagree) */
    var again = M.reagree(S);
    if (again.length) {
      toastNote = (again.length <= 2 ? again.map(function (f) { return f.label; }).join(' and ') + (again.length === 1 ? ' is' : ' are') : ex(again.length, 'is', 'are')) + ' marked as agreed again: the MBOs are as agreed before.';
      setTimeout(function () { toastNote = null; }, 0);
    }
    undoStack.push({ id: ++undoSeq, data: before, label: label, from: seq0, to: S.seq });
    if (undoStack.length > 40) undoStack.shift();
    persist();
    return res;
  }
  function undoAction() {
    var id = undoSeq;
    return { label: 'Undo', fn: function () { if (undoStack.length && undoStack[undoStack.length - 1].id === id) undo(); } };
  }
  function undo() {
    if (S.viewOnly) return;
    var open = document.querySelector('input[data-editing]');
    if (open) open._cancel = true;
    ui.edit = null;
    var u = undoStack.pop();
    if (!u) return;
    /* A self-review email that went out stays out: undoing an earlier change does not forget that it was sent. */
    var sent = {};
    S.formOrder.forEach(function (id) { if (S.forms[id].selfSent) sent[id] = S.forms[id].selfSent; });
    var ids = [];
    for (var i = (u.from || 0) + 1; u.from !== undefined && i <= u.to; i++) ids.push(i);
    M.undoTo(S, u.data, u.label, ids);
    Object.keys(sent).forEach(function (id) { if (S.forms[id] && !S.forms[id].selfSent) S.forms[id].selfSent = sent[id]; });
    persist();
    ui.undone = true;
    render();
    toast([b('Undone: '), u.label + '.'], { ms: 4000 });
  }
  function clearUndo() { undoStack = []; }

  /* ---------- dialogs ---------- */

  function openDialog(d) {
    var dlg = $('#dlg'), old = $('.dlg-ghost');
    if (old) old.parentNode.removeChild(old);
    dlg.innerHTML = '';
    dlg.className = (d.wide ? 'wide' : '') + (dlg.open ? '' : ' fresh');
    append(dlg, [
      h('div', { class: 'd-strip' + (d.blue ? ' blue' : '') }),
      h('div', { class: 'd-head' }, d.eyebrow ? h('div', { class: 'eyebrow' }, d.eyebrow) : null, h('h2', { id: 'dlg-title' }, d.title), d.lead ? h('p', null, d.lead) : null),
      h('div', { class: 'd-body' }, d.body),
      h('div', { class: 'd-foot' }, d.foot)
    ]);
    dlg.setAttribute('aria-labelledby', 'dlg-title');
    if (!dlg.open) dlg.showModal();
    smallS(dlg);
    dialogFit();
    var first = dlg.querySelector('[data-first]') || dlg.querySelector('.d-foot .btn');
    if (first) first.focus();
  }
  /* When a dialog holds more than fits, a line above its buttons shows that the part above them scrolls. */
  function dialogFit() {
    var dlg = $('#dlg'), body = dlg.querySelector('.d-body');
    if (body) dlg.classList.toggle('scrolls', body.scrollHeight > body.clientHeight + 1);
  }
  /* The dialog closes at once, so whatever comes next (a page, a field that takes the cursor) is never held back. A picture of it leaves. */
  function closeDialog() {
    var dlg = $('#dlg');
    if (!dlg.open) return;
    if (!calm()) {
      var body = dlg.querySelector('.d-body'), top = body ? body.scrollTop : 0, at = dlg.getBoundingClientRect(), k = rectScale();
      var box = ghostOf(dlg, 'dlg-box' + (dlg.classList.contains('wide') ? ' wide' : '') + (dlg.classList.contains('scrolls') ? ' scrolls' : ''), true), g = h('div', { class: 'dlg-ghost', 'aria-hidden': 'true' }, box);
      document.body.appendChild(g);
      box.style.maxHeight = (at.height / k) + 'px';
      var now = box.getBoundingClientRect();          /* put the picture exactly where the dialog is: the browser centers a dialog a little differently */
      box.style.left = ((at.left - now.left) / k) + 'px';
      box.style.top = ((at.top - now.top) / k) + 'px';
      var gb = g.querySelector('.d-body');
      if (gb) gb.scrollTop = top;
      leave(g, 200);
    }
    dlg.close();
  }

  /* ---------- editing a cell in a table ---------- */

  function cell(key, value, o) {
    var text = (value === null || value === undefined || value === '') ? '' : (o.num ? M.fmt(value) + (o.pct ? '%' : '') : String(value));
    var words = typeof value === 'string' && !!o.free;      /* a result described in words: shown from the left, cut to fit, whole on hover */
    if (!o.can) return h('span', { class: 'ro' + (words ? ' txt' : ''), title: o.roTitle || (reading() ? (words ? text + '. ' : '') + 'Reading only is on. To change this, turn editing on.' : words ? text : null) }, text || h('span', { class: 'dim' }, '–'));
    editors[key] = o;
    if (ui.edit === key) {
      return h('input', { class: 'cein' + (words ? ' txt' : ''), type: 'text', inputmode: o.num && !o.free ? 'decimal' : null, autocomplete: 'off',
        value: (value === null || value === undefined) ? '' : String(value), data: { ek: key, editing: '1', start: (value === null || value === undefined) ? '' : String(value) }, 'aria-label': o.label || 'Value',
        onclick: function (e) { e.stopPropagation(); }, onblur: cellBlur, onkeydown: cellKey });
    }
    return h('button', { class: 'ce' + (text ? '' : ' blank') + (words ? ' txt' : ''), type: 'button', data: { ek: key }, title: words ? text + '. ' + (o.title || 'Click to change.') : o.title || 'Click to change',
      onclick: function (e) { e.stopPropagation(); ui.tabRun = null; ui.edit = key; scheduleRender(); } }, text || '–');
  }
  function cellBlur(e) {
    var inp = e.target, key = inp.dataset.ek, ed = editors[key];
    if (inp._done) return;
    inp._done = true;
    if (ui.edit === key) ui.edit = null;
    if (!inp._cancel && ed) {
      var v = inp.value;
      if (ed.num) { v = ed.free ? M.parseValue(v) : M.parseNum(v); if (v === undefined) { notNumber(); scheduleRender(); return; } }
      ed.commit(v);
    }
    scheduleRender();
  }
  function cellKey(e) {
    var inp = e.target, next = null;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ui.tabRun = null; inp._cancel = true; inp.blur(); return; }
    if (e.key === 'Enter') {                       /* like a spreadsheet: Enter goes down, Shift+Enter goes up */
      e.preventDefault();
      var td = inp.closest('td'), tr = td && td.parentNode, at = td ? td.cellIndex : -1;
      if (!e.shiftKey && typeof ui.tabRun === 'number' && tr && tr.children[ui.tabRun]) at = ui.tabRun;      /* as in Excel: back to the column where the run of Tab started */
      ui.tabRun = null;
      var row = tr && (e.shiftKey ? tr.previousElementSibling : tr.nextElementSibling);
      while (row && !next) {
        var c = row.children[at];
        next = c && row.children.length === tr.children.length ? c.querySelector('[data-ek]') : null;
        row = e.shiftKey ? row.previousElementSibling : row.nextElementSibling;
      }
    } else if (e.key === 'Tab') {
      var all = Array.prototype.slice.call(document.querySelectorAll('[data-ek]'));
      next = all[all.indexOf(inp) + (e.shiftKey ? -1 : 1)];
      if (!next) return;
      e.preventDefault();
      var td0 = inp.closest('td');
      if (!e.shiftKey && typeof ui.tabRun !== 'number' && td0 && next.closest('tr') === td0.parentNode) ui.tabRun = td0.cellIndex;
    } else return;
    var edNow = editors[inp.dataset.ek];
    if (edNow && edNow.num && (edNow.free ? M.parseValue(inp.value) : M.parseNum(inp.value)) === undefined) { e.preventDefault(); notNumber(); inp.select(); return; }
    var nk = next ? next.dataset.ek : null;
    inp.blur();
    if (nk) ui.edit = nk;
    scheduleRender();
  }
  function notNumber() { toast('That is not a number. Nothing was changed. Use digits, for example 1,200 or 12.5.', { warn: true, ms: 5000 }); }      /* a result in words is taken as words: only a mistyped number comes here */

  /* ---------- changes (each calls core, saves, tells the user) ---------- */

  function flash(goalId) {
    ui.flash = goalId;
    clearTimeout(flash.timer);
    flash.timer = setTimeout(function () { ui.flash = null; }, 1600);
  }

  function changeGoal(goalId, field, value) {
    var g = S.goals[goalId];
    if (!g) return;
    if (M.FIELDS[field].num && typeof value === 'string') {
      value = M.FIELDS[field].free ? M.parseValue(value) : M.parseNum(value);
      if (value === undefined) { notNumber(); scheduleRender(); return; }
    }
    if (field === 'title' && !String(value).trim()) { toast('An MBO needs a name. Nothing was changed. Type a name.', { warn: true, ms: 4000 }); scheduleRender(); return; }
    var wasAgreed = M.TARGET_FIELDS.indexOf(field) >= 0 ? M.agreedWith(S, goalId) : [];
    var res = act(M.goalCode(g) + ' ' + M.FIELDS[field].label.toLowerCase(), function () { return M.setGoalField(S, goalId, field, value); });
    if (!res) { scheduleRender(); return; }
    flash(goalId);
    var e = res.entries[0], short = String(e.old).length <= 18 && String(e.now).length <= 18;
    var msg = [b(M.goalCode(g)), ' ', e.field === 'KPI' ? e.field : e.field.toLowerCase(), short ? [' changed from ', b(e.old), ' to ', b(e.now), '.'] : ' changed.'];
    if (res.forms > 1) msg.push(' Changed once. Updated for ', b(ex(res.forms)), '.');
    if (res.withdrawn) msg.push(' ' + nameList(wasAgreed, 'is', 'are') + ' no longer marked as agreed.');
    var mixed = M.TARGET_FIELDS.indexOf(field) >= 0 && M.outOfOrder(g);
    if (mixed) msg.push(' Check the order of threshold, target and cap.');
    else if (field === 'target' && (g.threshold !== null || g.cap !== null)) msg.push(' Threshold and cap stay as typed.');      /* no rule makes one from another (decision 105): say so, the headings read 90 / 100 / 120 */
    var actions = [];
    if (res.forms > 1 && !ui.meeting && !(ui.panel && ui.panel.goalId === goalId) && !(res.withdrawn > 1 && S.meta.phase === 'draft')) actions.push({ label: 'Show the executives', fn: function () { ui.carryAll = true; ui.fold.used = true; openPanel(goalId, ui.route.name === 'form' ? ui.route.formId : null); flash(goalId); } });
    if (res.withdrawn > 1 && !ui.meeting && S.meta.phase === 'draft') actions.push({ label: 'Show who is not agreed', fn: showOverview('open') });
    actions.push(undoAction());
    toast(msg, { actions: actions, warn: mixed, ms: 10000 });
    scheduleRender();
  }

  function changeWeight(formId, goalId, value) {
    if (typeof value === 'string') { value = M.parseNum(value); if (value === undefined) { notNumber(); scheduleRender(); return; } }
    var form = S.forms[formId], g = S.goals[goalId], was = M.formTotal(S, formId);
    var res = act(form.label + ' weight of ' + M.goalCode(g), function () { return M.setWeight(S, formId, goalId, value); });
    if (!res) { scheduleRender(); return; }
    var msg = [b(form.label), ' now adds up to ', b(M.pct(res.total)), '.'], actions = [];
    if (res.flagged && !ui.meeting) msg.push(' The standard weight is ' + M.pct(res.regionWeight) + '.');
    if (res.withdrawn) msg.push(' The MBOs are no longer marked as agreed.');
    if (res.total === 100 && was !== 100 && !ui.meeting && S.meta.phase === 'draft') {
      var off = M.readiness(S).off;
      if (off.length) { actions.push({ label: 'Open ' + off[0].form.label + ' (' + M.pct(off[0].total) + ')', fn: function () { go({ name: 'form', formId: off[0].form.id }); } }); }
      else { msg.push(' The MBOs of every executive add up to 100% now.'); actions.push({ label: 'Lock the year…', fn: dlgLock }); }
    }
    actions.push(undoAction());
    toast(msg, { warn: res.total !== 100, ms: actions.length > 1 ? 10000 : 6000, actions: actions });
    scheduleRender();
  }

  function changeRegionWeight(goalId, regionId, value) {
    var g = S.goals[goalId];
    var res = act(M.goalCode(g) + ' standard weight', function () { return M.setRegionWeight(S, goalId, regionId, value); });
    if (!res) { scheduleRender(); return; }
    flash(goalId);
    toast([b(M.goalCode(g)), ' standard weight for ', M.regionOf(regionId).name, ' is now ', b(value === null ? 'none' : M.pct(value)), '. ',
      res.forms ? ['Updated for ', b(ex(res.forms)), '.'] : '',
      res.withdrawn ? ' ' + ex(res.withdrawn, 'is', 'are') + ' no longer marked as agreed.' : ''], { actions: (res.withdrawn > 1 && S.meta.phase === 'draft' ? [{ label: 'Show who is not agreed', fn: showOverview('open') }] : []).concat([undoAction()]), ms: 10000 });
    scheduleRender();
  }

  function changeScore(goalId, setId, part, value, formId) {
    var g = S.goals[goalId];
    var res = act(M.goalCode(g) + ' score', function () { return M.setScore(S, goalId, setId, part, value, formId); });
    if (!res) { scheduleRender(); return; }
    flash(goalId);
    /* every score is for one executive, also on an MBO that several executives have (decision 107) */
    var what = { self: 'self-evaluation', review: 'private review', final: 'President final score' }[setId];
    toast([b(M.goalCode(g)), ' ' + what + ' of ', b(res.form.label), ' changed.'], { ms: 5000, actions: [undoAction()] });
    scheduleRender();
  }

  function changeSelfText(formId, goalId, field, value) {
    var g = S.goals[goalId];
    var res = act(M.goalCode(g) + ' self-evaluation ' + field, function () { return M.setSelfText(S, formId, goalId, field, value); });
    if (!res) { scheduleRender(); return; }
    toast([b(M.goalCode(g)), ' self-evaluation ' + field + ' of ', b(res.form.label), ' changed.'], { ms: 5000, actions: [undoAction()] });
    scheduleRender();
  }

  function removeFromForm(formId, goalId) {
    var g = S.goals[goalId], form = S.forms[formId];
    var res = act(M.goalCode(g) + ' removed from ' + form.label, function () { return M.removeGoalFromForm(S, formId, goalId); });
    if (!res) return;
    if (ui.panel && ui.panel.goalId === goalId) ui.panel = null;
    toast([b(M.goalCode(g)), ' removed from ', b(form.label), '. The total is now ', b(M.pct(res.total)), '. The MBO stays in the master list.'], { warn: res.total !== 100, actions: [undoAction()] });
    render();
  }

  function toggleAgreed(formId) {
    var form = S.forms[formId], on = !form.agreed;
    var res = act(form.label + (on ? ' marked as agreed' : ' no longer marked as agreed'), function () { return M.setAgreed(S, formId, on); });
    if (!res) return;
    toast(on ? ['The MBOs of ', b(form.label), ' are marked as agreed.'] : ['The MBOs of ', b(form.label), ' are no longer marked as agreed.'], { ms: 5000, actions: [undoAction()] });
    render();
  }

  function deleteGoal(goalId) {
    var g = S.goals[goalId];
    var res = act(M.goalCode(g) + ' deleted', function () { return M.deleteGoal(S, goalId); });
    if (!res) return;
    ui.panel = null;
    toast([b(M.goalCode(g)), ' deleted from the master list.'], { actions: [undoAction()] });
    render();
  }

  /* ---------- create and delete an MBO ---------- */

  function dlgNewForm() {
    if (!M.canEditPlan(S)) return;
    /* Not every cascaded MBO goes to every executive (decision 107): the admin ticks the ones this executive gets. None is ticked. */
    var casc = M.sortedGoals(S).map(function (id) { return S.goals[id]; }).filter(function (g) { return g.level === 'cascaded'; });
    var note = h('div', { class: 'help', 'aria-live': 'polite' }), count = h('span', { class: 'pick-count', 'aria-live': 'polite' });
    function onKey(e) { if (e.key === 'Enter') { e.preventDefault(); create(); } }
    function hint() {
      var v = name.value.replace(/\s+/g, ' ').trim().toLowerCase();
      var has = !!v && S.formOrder.some(function (fid) { return S.forms[fid].name.toLowerCase() === v; });
      note.className = 'help';
      note.textContent = has ? 'This executive already has MBOs. This adds a second set of MBOs for the same executive. Leave the position empty to keep the same position.' : '';
    }
    var name = h('input', { id: 'nf-name', type: 'text', maxlength: 60, autocomplete: 'off', placeholder: 'First name and last name', 'data-first': true, oninput: hint, onkeydown: onKey });
    var pos = h('input', { id: 'nf-pos', type: 'text', maxlength: 60, autocomplete: 'off', placeholder: 'For example: Vice President, Sales', onkeydown: onKey });
    var boxes = casc.map(function (g) { return h('input', { type: 'checkbox', value: g.id, onchange: tally }); });
    function chosen() { return boxes.filter(function (c) { return c.checked; }).map(function (c) { return c.value; }); }
    function tally() {
      var ids = chosen(), sum = 0;
      ids.forEach(function (id) { sum += S.goals[id].regionWeights.NA || 0; });
      count.textContent = ids.length + ' of ' + casc.length + ' selected, ' + M.pct(M.round2(sum)) + ' in total';
      all.textContent = ids.length === casc.length ? 'Clear all' : 'Select all';
    }
    var all = linkbtn('Select all', function () { var on = chosen().length !== casc.length; boxes.forEach(function (c) { c.checked = on; }); tally(); });
    var list = casc.length ? h('div', { class: 'pick short' }, casc.map(function (g, i) {
      var w = g.regionWeights.NA;
      return h('label', { class: 'pick-row ck' }, boxes[i], h('span', { class: 'nm clip' }, b(M.goalCode(g)), '  ' + g.title),
        h('span', { class: 'w' }, w === undefined || w === null ? 'No standard weight' : ['Standard weight ', b(M.pct(w))]));
    })) : h('div', { class: 'dim', style: 'font-size:13px' }, 'The master list has no cascaded MBO yet.');
    function create() {
      if (!name.value.trim()) { note.className = 'help warn'; note.textContent = 'Type the name of the executive first.'; name.focus(); return; }
      var ids = chosen();
      var res = act('Executive added: ' + name.value.replace(/\s+/g, ' ').trim(), function () { return M.addForm(S, { name: name.value, position: pos.value, goals: ids }); });
      if (!res) return;
      var undoIt = undoAction();
      closeDialog();
      ui.ovFilter = 'all'; ui.formFind = '';
      go({ name: 'form', formId: res.form.id });
      toast(res.form.items.length ? [b(res.form.label), ' added with ', plural(res.form.items.length, 'cascaded MBO'), ', ', b(M.pct(res.total)), ' in total. Add MBOs and set weights until the total is 100%.']
        : [b(res.form.label), ' added with no MBOs yet. Use "Add an MBO".'], { warn: res.total !== 100, ms: 9000, actions: [undoIt] });
    }
    tally();
    openDialog({
      blue: true, eyebrow: 'North America executives', title: 'Add an executive',
      lead: 'Select the cascaded MBOs of this executive. Add shared and individual MBOs later.',
      body: [h('div', { class: 'field' }, h('label', { for: 'nf-name' }, 'Executive'), name),
        h('div', { class: 'field' }, h('label', { for: 'nf-pos' }, 'Position'), pos, note),
        h('div', { class: 'field' }, h('div', { class: 'pick-head' }, h('label', null, 'Cascaded MBOs'), count, casc.length ? all : null), list)],
      foot: [btn('Cancel', closeDialog, 'big'), h('span', { class: 'grow' }), btn('Add the executive', create, 'primary big', 'plus', { data: { go: '1' } })]
    });
  }

  /* Which executives have this MBO: one list with a tick for each executive (decision 107). */
  function dlgCarriers(goalId) {
    var g = S.goals[goalId];
    if (!g || !M.canEditPlan(S)) return;
    var one = g.level === 'individual';      /* an individual MBO is for one executive: a tick takes the place of the tick before it */
    var forms = S.formOrder.map(function (id) { return S.forms[id]; }), before = {}, count = h('span', { class: 'pick-count', 'aria-live': 'polite' });
    var boxes = forms.map(function (f) { before[f.id] = !!M.findItem(f, g.id); return h('input', { type: 'checkbox', value: f.id, checked: before[f.id] ? true : null, onchange: function (e) { if (one && e.target.checked) boxes.forEach(function (c) { if (c !== e.target) c.checked = false; }); tally(); } }); });
    boxes.forEach(function (c) { c.checked = before[c.value]; });
    function chosen() { return boxes.filter(function (c) { return c.checked; }).map(function (c) { return c.value; }); }
    var apply = btn('Apply the change', save, 'primary big', 'check', { data: { go: '1' } });
    function tally() {
      var ids = chosen(), add = 0, rem = 0;
      boxes.forEach(function (c) { if (c.checked && !before[c.value]) add++; if (!c.checked && before[c.value]) rem++; });
      count.textContent = ids.length + ' of ' + forms.length + ' selected' + (add || rem ? ' · ' + [add ? add + ' added' : '', rem ? rem + ' removed' : ''].filter(Boolean).join(', ') : '');
      all.textContent = ids.length === forms.length ? 'Clear all' : 'Select all';
      apply.disabled = !(add || rem);
    }
    var all = linkbtn('Select all', function () { var on = chosen().length !== forms.length; boxes.forEach(function (c) { c.checked = on; }); tally(); });
    function save() {
      var wasAgreed = {};
      forms.forEach(function (x) { wasAgreed[x.id] = !!x.agreed; });
      var res = act(M.goalCode(g) + ' executives changed', function () { return M.setCarriers(S, g.id, chosen()); });
      closeDialog();
      if (!res) { render(); return; }
      var lost = res.added.concat(res.removed).filter(function (x) { return wasAgreed[x.id] && !x.agreed; });
      var now = M.carriers(S, g.id).length, off = res.added.concat(res.removed).filter(function (f) { return M.formTotal(S, f.id) !== 100; });
      var actions = [];
      var to = one && res.added.length ? res.added[0] : off.length === 1 ? off[0] : null;      /* the next step is on the page of that executive: the weight */
      if (to) actions.push({ label: 'Open ' + to.label, fn: function () { var has = !!M.findItem(S.forms[to.id], g.id); if (has) ui.panel = { goalId: g.id, formId: to.id }; go({ name: 'form', formId: to.id }, has); } });
      else if (off.length) actions.push({ label: 'Show them', fn: showOverview('off') });
      actions.push(undoAction());
      flash(g.id);
      toast([b(M.goalCode(g)), res.added.length ? [' added for ', b(ex(res.added.length))] : '', res.added.length && res.removed.length ? ',' : '',
        res.removed.length ? [' removed from ', b(ex(res.removed.length))] : '', '. Used by ', b(ex(now)), ' now.',
        off.length ? ' ' + nameList(off, 'does', 'do') + ' not add up to 100% now.' : '',
        lost.length ? ' ' + nameList(lost, 'is', 'are') + ' no longer marked as agreed.' : ''], { warn: !!off.length, ms: 12000, actions: actions });
      render();
    }
    tally();
    openDialog({
      wide: true, blue: true, eyebrow: [levelChip(g.level), ' ' + M.goalCode(g)], title: (one ? 'Executive with ' : 'Executives with ') + M.goalCode(g),
      lead: g.title + (one ? '. Select the executive that has this MBO. An individual MBO is for one executive. It starts at 0%: type its weight on the page of the executive.'
        : '. Select each executive that has this MBO. A new executive gets it at the standard weight. The target is the same for everyone.'),
      body: [h('div', { class: 'pick-head' }, h('label', null, one ? 'Executive' : 'Executives'), count, one ? null : all),
        h('div', { class: 'pick' }, forms.map(function (f, i) {
          var it = M.findItem(f, g.id), d = M.regionDefault(S, f, g);
          return h('label', { class: 'pick-row ck' }, boxes[i], h('span', { class: 'reg' }, M.regionOf(f.region).short), h('span', { class: 'nm clip' }, b(f.label), f.position ? '  ' + f.position : ''),
            h('span', { class: 'w' }, it ? ['Weight ', b(M.pct(M.weightOf(S, f, it)))] : ['Starts at ', b(M.pct(d || 0))]));
        }))],
      foot: [btn('Cancel', closeDialog, 'big', null, { 'data-first': true }), h('span', { class: 'grow' }), apply]
    });
  }

  /* ---------- the self-review, through Microsoft Forms (decision 121) ----------
     Each executive has a form of their own in Microsoft Forms. The app writes the Word file that Forms turns into that form, gives
     the logo and the color, and keeps the link of the finished form (dlgSelfReview: the guide, then the email). The replies come
     back as the results workbook of each form (pickReplies). */

  var FM_SVG = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><linearGradient ', ' x1="5.822" y1="11.568" x2="20.178" y2="36.432" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#058f92"/><stop offset="0.5" stop-color="#038489"/><stop offset="1" stop-color="#026d71"/></linearGradient></defs><path d="M45,24V42.169A1.831,1.831,0,0,1,43.169,44H13.831A1.831,1.831,0,0,1,12,42.169V24l17-2Z" fill="#036c70"/><path d="M13.831,4H43.169A1.831,1.831,0,0,1,45,5.831V24a0,0,0,0,1,0,0H12a0,0,0,0,1,0,0V5.831A1.831,1.831,0,0,1,13.831,4Z" fill="#37c6d0"/><rect x="30" y="29" width="10" height="10" fill="#1a9ba1"/><circle cx="35" cy="14" r="6" fill="#1a9ba1"/><circle cx="35" cy="14" r="3" fill="#036c70"/><path d="M24.167,12H12V37H24.167A1.839,1.839,0,0,0,26,35.167V13.833A1.839,1.839,0,0,0,24.167,12Z" opacity="0.1"/><path d="M23.167,13H12V38H23.167A1.839,1.839,0,0,0,25,36.167V14.833A1.839,1.839,0,0,0,23.167,13Z" opacity="0.2"/><path d="M23.167,13H12V36H23.167A1.839,1.839,0,0,0,25,34.167V14.833A1.839,1.839,0,0,0,23.167,13Z" opacity="0.2"/><path d="M22.167,13H12V36H22.167A1.839,1.839,0,0,0,24,34.167V14.833A1.839,1.839,0,0,0,22.167,13Z" opacity="0.2"/><rect x="2" y="13" width="22" height="22" rx="1.833" fill="', '"/><path d="M16.713,19.98h-5.16v3.249h4.811v1.928H11.553v4.8H9.218V18.043h7.5Z" fill="#fff"/></svg>'], fmN = 0;      /* the icon of Microsoft Forms, as Microsoft publishes it (forms_48x1.svg); each copy gets its own gradient id */
  function formsMark() { var s = h('span', { class: 'fmark', 'aria-hidden': 'true' }), id = 'fmg' + (++fmN); s.innerHTML = FM_SVG[0] + 'id="' + id + '"' + FM_SVG[1] + 'url(#' + id + ')' + FM_SVG[2]; return s; }
  function formsEyebrow(text) { return [formsMark(), 'Microsoft Forms', text ? h('span', { class: 'sep' }, '·') : null, text || null]; }
  function logoBytes(then) {      /* the two logos side by side on white, as one picture for the head of a form */
    var a = new Image(), b2 = new Image(), n = 0;
    function draw() {
      if (++n < 2) return;
      var H = 96, wa = Math.round(a.naturalWidth * (44 / a.naturalHeight)), wb = Math.round(b2.naturalWidth * (52 / b2.naturalHeight)), W = 40 + wa + 36 + wb + 40;
      var c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
      var x = c.getContext('2d'); x.scale(2, 2); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
      x.drawImage(a, 40, (H - 44) / 2, wa, 44); x.fillStyle = '#D2DAE5'; x.fillRect(40 + wa + 18, 26, 1, H - 52); x.drawImage(b2, 40 + wa + 36, (H - 52) / 2, wb, 52);
      c.toBlob(function (blob) { if (!blob) { then(null); return; } blob.arrayBuffer().then(function (buf) { then(new Uint8Array(buf)); }); }, 'image/png');
    }
    a.onload = draw; b2.onload = draw; a.onerror = b2.onerror = function () { then(null); };
    a.src = LOGOS.doosan; b2.src = LOGOS.bobcat;
  }
  var LOGO_FILE = 'Doosan Bobcat logo.png';
  function downloadLogo() {
    logoBytes(function (bytes) {
      if (!bytes) { toast('The logo could not be made in this browser. Nothing was changed. Try again in Google Chrome or Microsoft Edge.', { warn: true }); return; }
      if (saveFile(LOGO_FILE, bytes, 'image/png')) toast([b('Logo downloaded.'), ' ' + LOGO_FILE + ' is in the Downloads folder.'], { ms: 6000 });
    });
  }
  function copyText(text) {
    var box = h('textarea', { readonly: true, style: 'position:fixed;top:0;left:0;width:2px;height:2px;opacity:0' }), host = $('#dlg') && $('#dlg').open ? $('#dlg') : document.body, done = false;
    box.value = text; host.appendChild(box);
    try { box.focus(); box.select(); done = document.execCommand('copy'); } catch (e) { done = false; }
    host.removeChild(box);
    return done;
  }
  /* The email that carries the link: copied with the link as a real link, so the address stays out of sight. Where a paste takes
     plain text only (a plain-text email, a chat), the words in `plain` are pasted, with the address written out. */
  function copyRich(node, plain) {
    var box = h('div', { style: 'position:fixed;top:0;left:0;opacity:0;pointer-events:none;background:#fff;color:#000;font:11pt Calibri,Arial,sans-serif' }, node), done = false;
    var host = $('#dlg') && $('#dlg').open ? $('#dlg') : document.body;      /* while a dialog is open, the rest of the page is switched off: a copy from there copies nothing */
    host.appendChild(box);
    function both(e) {
      if (!e.clipboardData || !plain) return;
      e.clipboardData.setData('text/html', '<div style="font:11pt Calibri,Arial,sans-serif;color:#000">' + box.innerHTML + '</div>');
      e.clipboardData.setData('text/plain', plain);
      e.preventDefault();
    }
    document.addEventListener('copy', both, true);
    try { var r = document.createRange(); r.selectNodeContents(box); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); done = document.execCommand('copy'); sel.removeAllRanges(); } catch (e) { done = false; }
    document.removeEventListener('copy', both, true);
    host.removeChild(box);
    return done;
  }

  /* A connected link is shown, not offered for typing: a slip of the hand while scrolling or clicking cannot change it, and a
     changed link cannot be undone. The pencil opens it for a change. The link itself opens the form, to check that it is the right one. */
  function lockedLink(id, url, onEdit) {
    var f = S.forms[id];
    return h('div', { class: 'fmlock', data: { fmlock: id } }, icon('lock'),
      h('a', { href: url, target: '_blank', rel: 'noopener', title: 'Connected: ' + url + '. Opens the form.' }, url.replace(/^https:\/\//i, '')),
      h('button', { class: 'iconbtn', type: 'button', title: 'Change the link', 'aria-label': 'Change the link of the form of ' + f.label, data: { fmedit: id }, onclick: onEdit }, icon('edit')));
  }

  /* The self-review of one executive. Without a form yet: the guide, four short steps, each with its item, a picture of it and its
     button. With the form connected: the email with the link, and in the Scoring phase the reply. */
  function dlgSelfReview(form, again, edit) {
    form = S.forms[form.id];
    if (!form || S.viewOnly) return;
    var url = M.formLink(S, form.id), guide = !url || again, doc = FM.questionsDoc(S, form.id), first = form.name.split(' ')[0], done = M.selfAnswered(form), scoring = M.canEditScores(S);
    function item(n, pic, name, how, action) {
      return h('div', { class: 'fmitem' }, h('div', { class: 'fmn', 'aria-hidden': 'true' }, n), h('div', { class: 'fmpic' }, pic),
        h('div', { class: 'fmtx' }, h('div', { class: 'fmname' }, name), h('div', { class: 'fmhow' }, how)), h('div', { class: 'fmact' }, action));
    }
    var note = h('div', { class: 'help', 'aria-live': 'polite', style: 'margin:6px 0 0' });
    var link = h('input', { id: 'fm-link', type: 'text', autocomplete: 'off', spellcheck: 'false', value: url, placeholder: 'https://forms.office.com/…', 'aria-label': 'The link of the form of ' + form.name,
      onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); save(); } } });
    function save() {
      var res = M.setFormLink(S, form.id, link.value);
      if (res && res.error) { note.className = 'help warn'; note.textContent = res.error + ' Nothing was changed.'; link.focus(); return; }
      if (!link.value.trim() && !res) { note.className = 'help warn'; note.textContent = 'Paste the link of the form first.'; link.focus(); return; }
      persist(); render(); dlgSelfReview(form);
      if (res && res.off) toast([b('The form of ' + form.label + ' is disconnected.'), ' The form itself is still in Microsoft Forms.'], { ms: 7000 });
      else if (res) toast([b('The form of ' + form.label + ' is connected.'), ' The email with the link is ready to copy.'], { ms: 7000 });
    }
    /* small pictures of what is downloaded, so each item is known at a glance */
    var docPic = h('div', { class: 'docpic', title: doc.title }, h('div', { class: 'dt' }, doc.title), h('div', { class: 'ds' }),
      doc.questions.slice(0, 2).map(function (q, i) { return [h('div', { class: 'dq' }, (i + 1) + '. ' + q.title), h('div', { class: 'dl' })]; }));
    var logoPic = h('div', { class: 'logopic' }, h('img', { src: LOGOS.doosan, alt: 'Doosan', style: 'height:11px' }), h('i'), h('img', { src: LOGOS.bobcat, alt: 'Bobcat', style: 'height:14px' }));
    function mailBody(asLink) {
      return [h('p', null, 'Hello ' + first + ','),
        h('p', null, 'The ' + S.meta.year + ' MBO self-review is ready. Please open the form, type a result and a comment for each MBO, and select Submit. It takes a few minutes.'),
        h('p', null, asLink ? h('a', { href: url }, 'Open the MBO self-review ' + S.meta.year) : h('a', { href: url, target: '_blank', rel: 'noopener', title: 'Opens the form.' }, 'Open the MBO self-review ' + S.meta.year)),
        h('p', null, 'Many thanks,', h('br'), S.user)];
    }
    var mailPlain = ['Hello ' + first + ',', '', 'The ' + S.meta.year + ' MBO self-review is ready. Please open the form, type a result and a comment for each MBO, and select Submit. It takes a few minutes.', '',
      'Open the MBO self-review ' + S.meta.year + ':', url, '', 'Many thanks,', S.user].join('\r\n');
    var stale = M.formStale(S, form.id);
    var body, foot;
    if (guide) {
      body = [
        item('1', docPic, doc.fileName, ['In Microsoft Forms, select ', b('Quick import'), ', then this file, then ', b('Form'), '. It makes ' + doc.questions.length + ' questions.'],
          btn('Download', function () { if (saveFile(doc.fileName, doc.bytes, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')) toast([b('Word file downloaded.'), ' ', doc.fileName, ' is in the Downloads folder.'], { ms: 7000 }); }, url ? '' : 'primary', 'download', { data: { fmdoc: '1' }, 'data-first': true })),
        item('2', h('div', { class: 'swatch', style: 'background:#' + FM.COLOR }), [b(FM.COLOR), '  Doosan blue'], ['In the form, select ', b('Style'), ', then the plus sign, and type this color.'],
          btn('Copy', function () { toast(copyText(FM.COLOR) ? [b(FM.COLOR), ' is copied.'] : 'The color could not be copied in this browser. Nothing was changed. Type 005EB8.', { ms: 4000 }); }, '', 'paste', { data: { fmcolor: '1' } })),
        item('3', logoPic, LOGO_FILE, ['Click the title of the form, then the picture button beside it, and select this logo.'],
          btn('Download', downloadLogo, '', 'download', { data: { fmlogo: '1' } })),
        url && !edit
          ? item('4', h('div', { class: 'linkpic' }, icon('share')), 'The link of the form', [stale ? 'A form made anew has a new link: change it with the pencil. A form corrected in Microsoft Forms keeps its link.' : 'Connected. ' + form.name + ' opens the form with this link.',
              h('div', { class: 'srsend', style: 'margin-top:8px' }, lockedLink(form.id, url, function () { dlgSelfReview(form, true, true); }),
                stale ? btn('The form is corrected', function () { link.value = url; save(); }, 'primary', 'check', { title: 'The form asks the new questions now, under the same link.', data: { go: '1' } }) : null), note], null)
          : item('4', h('div', { class: 'linkpic' }, icon('share')), 'The link of the form', ['Select ', b('Collect responses'), ', then ', b('Only people in my organization'), '. Copy the link and paste it here.',
              h('div', { class: 'srsend', style: 'margin-top:8px' }, link, btn(url ? 'Save' : 'Connect', save, 'primary', 'check', { data: { go: '1' } }),
                url ? linkbtn('Keep the old link', function () { dlgSelfReview(form, true); }) : null), note], null)];
      foot = [btn(url ? 'Back' : 'Close', url ? function () { dlgSelfReview(form); } : closeDialog, 'big'), h('span', { class: 'grow' }),
        h('a', { class: 'btn big', href: 'https://forms.office.com/', target: '_blank', rel: 'noopener', data: { fmopen: '1' } }, formsMark(), h('span', { class: 'lb' }, 'Open Microsoft Forms'))];
    } else {
      body = [stale ? h('div', { class: 'notice warn', style: 'margin-bottom:12px', data: { fmstale: '1' } }, icon('alert'), h('div', { class: 'grow' }, b('The MBOs changed after this form was made. '), 'The form still asks the old questions. Click "Change the form" and make it again from the new Word file.')) : null,
        form.selfReply ? h('div', { class: 'notice good', style: 'margin-bottom:12px' }, icon('check'), h('div', { class: 'grow' }, b('A reply is in. '), 'Accepted by ' + form.selfReply.who + ', ' + M.fmtDateTime(form.selfReply.t) + '. ' + done.done + ' of ' + done.of + ' MBOs have a result or a comment.'))
          : form.selfSent ? h('div', { class: 'help', style: 'margin:0 0 10px' }, 'The email was last copied ' + M.fmtDateTime(form.selfSent.t) + ' by ' + form.selfSent.who + '. No reply yet.') : null,
        h('div', { class: 'srtext', id: 'sr-text' }, mailBody(false)),
        h('div', { class: 'help' }, '"Copy the email" copies this text with the link in it, ready to paste into a new email to ' + form.name + '.'),
        form.selfReply ? null : h('div', { class: 'help', data: { srback: '1' } }, 'The reply comes back as the results workbook of the form. In the form, select Responses, then "Open results in Excel". ' + (scoring ? 'Then click "Add the reply" here.' : 'Replies are added here in the Scoring phase.')),
        h('div', { class: 'fmfoot' }, formsMark(), h('span', { class: 'grow clip', title: url }, 'Form connected.'),
          linkbtn('Change the form', function () { dlgSelfReview(form, true); }),
          scoring ? h('a', { class: 'linkbtn', href: url, target: '_blank', rel: 'noopener', title: 'Open the form as ' + form.name + ' sees it. Close it without sending.', data: { srlink: '1' } }, 'See the form') : null,
          scoring ? h('input', { id: 'replyfile', type: 'file', accept: '.xlsx', style: 'display:none', onchange: function (e) { pickReplies(e, form.id); } }) : null)];
      foot = [btn('Close', closeDialog, 'big'), h('span', { class: 'grow' }),
        scoring ? btn('Add the reply', function () { var f = $('#replyfile'); if (f) f.click(); }, 'big', 'upload', { title: 'Open the results workbook of this form. In the form: Responses, then "Open results in Excel".', data: { addone: '1' } }) : null,
        scoring ? null : h('a', { class: 'btn big', href: url, target: '_blank', rel: 'noopener', title: 'Open the form as ' + form.name + ' sees it. Close it without sending.', data: { srlink: '1' } }, icon('eye'), h('span', { class: 'lb' }, 'See the form')),
        btn('Copy the email', function () {
          function sent() {
            M.markSelfSent(S, form.id); persist(); closeDialog(); render();
            toast([b('The email is copied.'), ' Paste it into a new email to ', b(form.name), '.'], { ms: 8000 });
          }
          /* last resort: the text is selected on screen, so Ctrl+C copies it, link included */
          function byHand() {
            var box = $('#sr-text');
            try { var r = document.createRange(); r.selectNodeContents(box); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); } catch (e) { /* nothing to select */ }
            toast([b('The text of the email is selected.'), ' Press Ctrl+C to copy it, then paste it into a new email to ' + form.name + '.'], { warn: true, ms: 12000 });
          }
          var node = h('div', null, mailBody(true));
          if (copyRich(node, mailPlain)) { sent(); return; }
          try {
            var html = '<div style="font:11pt Calibri,Arial,sans-serif;color:#000">' + node.innerHTML + '</div>';
            navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([mailPlain], { type: 'text/plain' }) })]).then(sent, byHand);
          } catch (e) { byHand(); }
        }, 'primary big', 'mail', { data: { go: '1', srcopy: '1' }, 'data-first': true })];
    }
    openDialog({
      wide: guide, blue: true, eyebrow: formsEyebrow(guide ? 'about one minute' : null), title: guide ? 'Make the form of ' + form.label : 'Self-review of ' + form.label,
      lead: guide ? form.name + ' gets a form of their own in Microsoft Forms, with the ' + plural(form.items.length, 'MBO') + ' as questions. Four steps.'
        : form.name + ' gets a link to their own form in Microsoft Forms and types a result and a comment for each MBO.',
      body: h('div', { class: guide ? 'fmitems' : null }, body), foot: foot
    });
    if (guide && url && edit) { link.focus(); link.select(); }
  }
  /* Every executive in one list: the Word file, the link of the form, and how far the self-review is. For the day the forms are
     made one after another: paste a link, press Tab, paste the next. A link is saved when its box is left. */
  function dlgForms() {
    if (S.viewOnly || !(S.meta.phase === 'locked' || S.meta.phase === 'scoring')) return;
    var ids = S.formOrder.filter(function (id) { return S.forms[id].items.length; }), count = h('span', null), cells = {};
    function state(f) {
      return f.selfReply ? h('span', { class: 'chip green' }, icon('check'), 'Received ' + M.fmtShort(f.selfReply.t))
        : M.formStale(S, f.id) ? h('span', { class: 'chip amber', title: 'The MBOs changed after the form was made. Make the form again from the new Word file and paste its link.' }, 'Out of date')
        : !M.formLink(S, f.id) ? h('span', { class: 'dim' }, 'No form yet')
        : f.selfSent ? h('span', { class: 'chip line' }, icon('mail'), 'Sent ' + M.fmtShort(f.selfSent.t)) : h('span', { class: 'chip line' }, icon('check'), 'Connected');
    }
    function tally() { count.textContent = ids.filter(function (id) { return M.formLink(S, id); }).length + ' of ' + ids.length + ' connected'; }
    function paint(id) { var c = cells[id]; c.st.innerHTML = ''; c.st.appendChild(state(S.forms[id])); tally(); }
    /* The link of one row. Connected: shown locked, with a pencil. Not connected, or opened with the pencil: a box.
       In the box: Enter or leaving it saves a changed link; Esc, or leaving it unchanged or empty, keeps the old link. */
    function drawLink(id, edit) {
      var c = cells[id], f = S.forms[id], url = M.formLink(S, id), gone = false;
      c.cell.innerHTML = '';
      if (url && !edit) {
        c.cell.appendChild(lockedLink(id, url, function () { drawLink(id, true); }));
        if (M.formStale(S, id)) c.cell.appendChild(h('div', { class: 'fmedit-row' }, h('span', { class: 'dim' }, 'The MBOs changed after this form was made.'),
          h('button', { class: 'linkbtn', type: 'button', title: 'The form asks the new questions now, under the same link.', data: { fmfixed: id }, onclick: function () {
            if (M.setFormLink(S, id, url)) { persist(); render(); toast([b('The form of ' + f.label + ' is noted as corrected.')], { ms: 4000 }); }
            paint(id); drawLink(id, false);
          } }, 'The form is corrected')));
        return;
      }
      var note = h('div', { class: 'help warn', 'aria-live': 'polite' });
      function back() { if (gone) return; gone = true; drawLink(id, false); }
      function commit(byKey) {
        if (gone) return;
        var v = inp.value.trim();
        if (url && (v === url || (!v && !byKey))) { back(); return; }      /* unchanged, or emptied and left: the old link stays */
        if (url && !v) { note.textContent = 'To take the link away, click "Disconnect".'; return; }
        if (!v) { note.textContent = ''; inp.classList.remove('bad'); return; }
        var res = M.setFormLink(S, id, v);
        if (res && res.error) { note.textContent = res.error + ' Nothing was changed.'; inp.classList.add('bad'); return; }
        gone = true;
        if (res) { persist(); render(); toast([b('The form of ' + f.label + ' is connected.')], { ms: 3500 }); }
        paint(id); drawLink(id, false);
        if (byKey) { var e = c.cell.querySelector('[data-fmedit]'); if (e) e.focus(); }
      }
      var inp = h('input', { type: 'text', class: 'fmlinkin', autocomplete: 'off', spellcheck: 'false', value: url, placeholder: 'https://forms.office.com/…', 'aria-label': 'The link of the form of ' + f.label, data: { fmrow: id },
        onblur: function () { commit(false); },
        onkeydown: function (e) {
          if (e.key === 'Enter') { e.preventDefault(); commit(true); }
          else if (e.key === 'Escape' && url) { e.preventDefault(); e.stopPropagation(); back(); var p = c.cell.querySelector('[data-fmedit]'); if (p) p.focus(); }
        } });
      c.cell.appendChild(inp);
      if (url) c.cell.appendChild(h('div', { class: 'fmedit-row' }, h('span', { class: 'dim' }, 'Esc keeps the old link.'),
        h('button', { class: 'linkbtn', type: 'button', data: { fmoff: id }, onmousedown: function (e) { e.preventDefault(); },      /* the box keeps the keyboard, so leaving it does not act first */
          onclick: function () {
            gone = true;
            var res = M.setFormLink(S, id, '');
            if (res) { persist(); render(); toast([b('The form of ' + f.label + ' is disconnected.'), ' The form itself is still in Microsoft Forms.'], { ms: 5000 }); }
            paint(id); drawLink(id, false);
          } }, 'Disconnect')));
      c.cell.appendChild(note);
      if (edit) { inp.focus(); inp.select(); }
    }
    var rows = ids.map(function (id) {
      var f = S.forms[id], cell = h('td', null), st = h('td', null);
      cells[id] = { cell: cell, st: st };
      st.appendChild(state(f));
      drawLink(id, false);
      return h('tr', null, h('td', { class: 't1 clip', title: f.label + (f.position ? ', ' + f.position : '') }, f.label),
        h('td', null, btn('Word file', function () { var d = FM.questionsDoc(S, id); if (saveFile(d.fileName, d.bytes, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')) toast([b('Word file downloaded.'), ' ', d.fileName, ' is in the Downloads folder.'], { ms: 5000 }); }, 'small', 'download', { title: 'The Word file that Microsoft Forms turns into the form of ' + f.label + ' ("Quick import").', data: { fmrowdoc: id } })),
        cell, st);
    });
    tally();
    openDialog({
      wide: true, blue: true, eyebrow: [formsEyebrow(null), h('span', { class: 'sep' }, '·'), count], title: 'Self-review forms',
      lead: 'One form for each executive. Make the form from the Word file, then paste its link here. A link is saved when its box is left. A connected link is locked: the pencil opens it.',
      body: h('div', { class: 'fmrows' }, h('table', { class: 'tbl flat' },
        h('colgroup', null, h('col', { style: 'width:27%' }), h('col', { style: 'width:118px' }), h('col'), h('col', { style: 'width:148px' })),
        h('thead', null, h('tr', null, h('th', null, 'Executive'), h('th', null, 'Step 1'), h('th', null, 'Step 2: the link of the form'), h('th', null, 'Self-review'))),
        h('tbody', null, rows))),
      foot: [btn('Close', function () { closeDialog(); render(); }, 'big', null, { 'data-first': true }), h('span', { class: 'grow' }),
        btn('Download all files', downloadBundle, 'big', 'download', { title: 'One zip file: the Word file of every executive, the logo and the guide.' }),
        h('a', { class: 'btn big', href: 'https://forms.office.com/', target: '_blank', rel: 'noopener' }, formsMark(), h('span', { class: 'lb' }, 'Open Microsoft Forms'))]
    });
  }
  function downloadLinks() {
    var f = FM.linksCsv(S);
    if (!f.rows) { toast('No form is connected yet. Open an executive and click "Self-review".', { warn: true }); return; }
    if (!saveFile(f.fileName, f.text, 'text/csv')) return;
    record('Self-review forms', 'List of links downloaded', ex(f.rows));
    render();
    toast([b('List downloaded.'), ' ', f.fileName, ' has the link of the form of ' + ex(f.rows) + '. It opens in Excel.'], { ms: 9000 });
  }
  function downloadBundle() {
    logoBytes(function (bytes) {
      var z = FM.bundle(S, bytes);
      if (!saveFile(z.fileName, z.bytes, 'application/zip')) return;
      record('Self-review forms', 'Files for Microsoft Forms downloaded', plural(z.forms, 'Word file'));
      render();
      toast([b('Files downloaded.'), ' ', z.fileName, ' holds ' + plural(z.forms, 'Word file') + ', the logo and the guide.'], { ms: 9000 });
    });
  }

  /* The replies: the results workbook of each form, read here and shown for each executive before anything changes.
     Several workbooks can be opened at once. formId: opened for one executive, so the workbook is theirs. */
  function pickReplies(e, formId) {
    var files = Array.prototype.slice.call(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    var out = [], left = files.length;
    function fin() { if (--left === 0) dlgReplies(out, formId); }
    files.forEach(function (f, i) {
      if (f.size > 30 * 1024 * 1024) { out[i] = { file: f.name, res: { error: 'This file is too large to be a results workbook.' } }; fin(); return; }
      f.arrayBuffer().then(function (buf) { return FM.readWorkbook(new Uint8Array(buf)); }).then(function (table) { out[i] = { file: f.name, res: M.formsReplies(S, table, formId || null, f.name) }; fin(); })
        .catch(function (err) { out[i] = { file: f.name, res: { error: err && err.message ? err.message : 'The file could not be read.' } }; fin(); });
    });
  }
  function dlgReplies(list, formId) {
    var open = {}, box = h('div', { class: 'replies' }), total = 0, people = 0, left = [], byForm = {};
    list.forEach(function (x) {
      if (x.res.error) left.push(x.file + ': ' + x.res.error);
      else if (x.res.none) left.push(x.file + ': ' + x.res.label + ' has not replied yet.');
      else if (byForm[x.res.formId] && !(x.res.when >= byForm[x.res.formId].when)) left.push(x.file + ': an earlier reply of ' + x.res.label + '.');
      else byForm[x.res.formId] = x.res;
    });
    var rows = S.formOrder.filter(function (id) { return byForm[id]; }).map(function (id) {
      var r = byForm[id], m = M.matchSelfReply(S, id, r.answers), good = m.filter(function (a) { return a.item && !a.empty && !a.same; });
      if (good.length) { total += good.length; people++; }
      return { r: r, m: m, good: good.length, swaps: good.filter(function (a) { return a.replaces; }).length, same: m.filter(function (a) { return a.same; }).length };
    });
    if (!rows.length) { toast((left[0] || 'No reply was found.') + ' Nothing was changed.', { warn: true, ms: 10000 }); return; }
    if (rows.length === 1) open[rows[0].r.formId] = true;
    /* the one who answered, when Forms recorded a name that is not the executive's (an assistant, a test by an admin) */
    function other(r) { var f = S.forms[r.formId], k = function (t) { return String(t).toLowerCase().replace(/[^a-z]+/g, ''); }; return !!r.by && !/^anonymous$/i.test(r.by) && k(r.by) !== k(f.name) && k(r.by.split('@')[0]) !== k(f.name); }
    function draw() {
      box.innerHTML = '';
      rows.forEach(function (x) {
        var r = x.r, isOpen = !!open[r.formId];
        box.appendChild(h('button', { type: 'button', class: 'reply-row' + (isOpen ? ' open' : ''), 'aria-expanded': String(isOpen), data: { reply: r.formId }, onclick: function () { open[r.formId] = !isOpen; draw(); } },
          icon('right'), h('span', { class: 'nm' }, r.label),
          h('span', { class: 'when' }, (other(r) ? 'from ' + r.by + ' · ' : '') + (r.when ? M.fmtDateTime(r.when) : '') + (r.older ? ' · the latest of ' + (r.older + 1) : '')),
          x.good ? h('span', { class: 'chip green' }, icon('check'), plural(x.good, 'answer') + (x.swaps ? ', ' + x.swaps + ' replace' + (x.swaps === 1 ? 's' : '') : ''))
            : h('span', { class: 'chip line' }, x.same ? 'Already in' : 'No answers')));
        if (isOpen) box.appendChild(h('div', { class: 'reply-detail' }, h('table', { class: 'tbl flat' },
          h('colgroup', null, h('col', { style: 'width:26%' }), h('col', { style: 'width:22%' }), h('col'), h('col', { style: 'width:118px' })),
          h('tbody', null, x.m.filter(function (a) { return !a.empty; }).map(function (a) {
            return h('tr', null, h('td', { class: 't1 clip', title: a.goal ? M.goalLabel(a.goal) : null }, a.goal ? M.goalCode(a.goal) + '  ' + a.goal.title : 'MBO ' + a.no), h('td', { class: 'wrap' }, a.result), h('td', { class: 'wrap' }, a.comment),
              h('td', null, !a.item ? h('span', { class: 'chip amber', title: 'This MBO is not one of the MBOs of ' + r.label + ' now. The answer is left out.' }, 'Not an MBO here')
                : a.same ? h('span', { class: 'chip line' }, 'Already in') : a.replaces ? h('span', { class: 'chip green', title: 'Takes the place of the words now in the self-evaluation: ' + a.replaces }, icon('check'), 'Replaces') : h('span', { class: 'chip green' }, icon('check'), 'Ready'),
                a.item && !a.same && a.cut ? h('span', { class: 'chip amber', style: 'margin-top:4px', title: 'This answer is longer than the app keeps: 200 characters for a result, 1,000 for a comment. The start is kept. The full answer stays in the workbook.' }, 'Shortened') : null));
          })))));
      });
    }
    draw();
    function accept() {
      var out = act('Self-review replies accepted', function () {
        var entries = [];
        rows.forEach(function (x) { if (!x.good) return; var a = M.applySelfReply(S, x.r.formId, x.r.answers); if (a) entries = entries.concat(a.entries); });
        return entries.length ? { entries: entries } : null;
      });
      closeDialog();
      if (!out) { render(); return; }
      if (!formId) { ui.ovFilter = 'all'; go({ name: 'overview' }); } else render();
      toast([b(people === 1 ? 'Reply of ' + rows.filter(function (x) { return x.good; })[0].r.label + ' accepted' : 'Replies of ' + ex(people) + ' accepted'), ': ', b(plural(total, 'answer')), '. The words are in the self-evaluation of each MBO.'], { ms: 10000, actions: [undoAction()] });
    }
    openDialog({
      wide: true, blue: true, eyebrow: formsEyebrow('replies'), title: rows.length === 1 ? 'Reply of ' + rows[0].r.label : 'Replies of ' + ex(rows.length),
      lead: 'Click a name to read the answers. Nothing changes before "Accept".',
      body: [box, left.length ? h('div', { class: 'help', style: 'margin-top:10px' }, b(plural(left.length, 'file is', 'files are') + ' left out. '), left.slice(0, 4).join(' ') + (left.length > 4 ? ' And ' + (left.length - 4) + ' more.' : '')) : null],
      foot: [btn('Cancel', closeDialog, 'big'), h('span', { class: 'grow' }), btn(total ? 'Accept ' + plural(total, 'answer') + (people > 1 ? ' of ' + ex(people) : '') : 'Nothing new to accept', accept, 'primary big', 'check', { disabled: !total, data: { go: '1' } })]
    });
  }

  function dlgDeleteForm(form) {
    if (!M.canEditPlan(S) || !S.forms[form.id]) return;
    openDialog({
      eyebrow: 'Delete an executive', title: 'Delete ' + form.label + '?',
      lead: form.label + ' is deleted from the list of executives, with ' + plural(form.items.length, 'MBO line') + '. The MBOs stay in the master list. Undo restores ' + form.label + '.',
      body: null,
      foot: [btn('Cancel', closeDialog, 'big', null, { 'data-first': true }), h('span', { class: 'grow' }),
        btn('Delete', function () {
          var res = act(form.label + ' deleted', function () { return M.deleteForm(S, form.id); });
          closeDialog();
          if (!res) return;
          var undoIt = undoAction();
          endMeeting(true);
          go({ name: 'overview' });
          var left = form.items.filter(function (it) { return S.goals[it.goalId] && !M.carriers(S, it.goalId).length; }).length;
          toast([b(form.label), ' deleted. The MBOs stay in the master list.', left ? ' ' + plural(left, 'MBO is', 'MBOs are') + ' used by no executive now.' : ''],
            { ms: 10000, actions: (left ? [{ label: 'Show the master list', fn: function () { ui.masterLevel = 'all'; ui.masterFind = ''; go({ name: 'master' }); } }] : []).concat([undoIt]) });
        }, 'danger big', 'trash', { data: { go: '1' } })]
    });
  }

  /* ---------- Tools: the read-only copy, the data file, shared use, next year ---------- */

  function saveFile(fileName, content, type) {
    try {
      var url = URL.createObjectURL(new Blob([content], { type: type }));
      var a = h('a', { href: url, download: fileName, style: 'display:none' });
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 4000);
      return true;
    } catch (e) { toast('The file could not be downloaded in this browser. Nothing was changed. Try again in Google Chrome or Microsoft Edge.', { warn: true }); return false; }
  }
  function record(where, field, now) {          /* downloads are written to the change log, unless only looking */
    if (S.viewOnly) return;
    M.log(S, { kind: 'export', where: where, field: field, old: '', now: now });
    persist();
  }

  function downloadReadOnly() {
    var page = FS.build(S, LOGOS);
    if (!saveFile(page.fileName, page.html, 'text/html')) return;
    record('Read-only copy', 'Read-only copy downloaded', ex(page.forms));
    render();
    toast([b('Read-only copy downloaded.'), ' ', page.fileName, ' is in the Downloads folder. Open it in any browser.'], { ms: 9000 });
  }

  function dataText() {
    var c = M.clone(S);
    c.note = ''; c.viewOnly = false;
    return JSON.stringify(c, null, 1);
  }
  function downloadData() {
    var name = S.meta.year + ' MBO data (SAMPLE DATA).json';
    if (!saveFile(name, dataText(), 'application/json')) return;
    record('Data file', 'Data file downloaded', ex(S.formOrder.length) + ', ' + plural(S.versions.length, 'version'));
    render();
    toast([b('Data file downloaded.'), ' ', name, ' is in the Downloads folder.'], { ms: 9000 });
  }
  function openData(text) {
    if (S.viewOnly) return;
    var d = null;
    try { d = JSON.parse(text); } catch (e) { d = null; }
    if (d && typeof d.schema === 'number' && d.schema !== M.SCHEMA && d.goals && d.forms) {
      toast('This data file is from ' + (d.schema < M.SCHEMA ? 'an earlier' : 'a later') + ' build of the prototype. This build does not read it. Nothing was changed.', { warn: true, ms: 8000 }); return;
    }
    if (!d || !M.valid(d)) { toast('That is not a data file of this prototype. Nothing was changed. Select a file from "Download the data file".', { warn: true, ms: 7000 }); return; }
    openDialog({
      eyebrow: 'Open a data file', title: 'Open this data file?',
      lead: 'It holds ' + plural(d.formOrder.length, 'executive') + ', ' + plural(d.goalOrder.length, 'MBO') + ' and ' + plural(d.versions.length, 'saved version') + ', in the ' + M.phaseOf(d).name + ' phase.' + (d.log.length ? ' Last change: ' + M.fmtDateTime(d.log[d.log.length - 1].t) + ' by ' + d.log[d.log.length - 1].who + '.' : '') + ' It replaces the data on screen now. To keep that data, download the data file first.',
      body: null,
      foot: [btn('Cancel', closeDialog, 'big', null, { 'data-first': true }), h('span', { class: 'grow' }),
        btn('Open', function () {
          d.user = S.user; d.note = ''; d.viewOnly = false;
          S = d; epoch++; clearUndo(); ui.meeting = null; applyView();
          ui.panel = null; ui.edit = null; ui.cmpA = null; ui.cmpB = 'current'; ui.ovFilter = 'all'; ui.formFind = '';
          persist(); closeDialog(); go({ name: 'overview' });
          toast([b('Data file opened.'), ' ' + ex(S.formOrder.length) + ', ' + M.phaseOf(S).name + ' phase.'], { ms: 6000 });
        }, 'primary big', null, { data: { go: '1' } })]
    });
  }
  function pickData(e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 30 * 1024 * 1024) { toast('That file is too large to be a data file. Nothing was changed. Select a file from "Download the data file".', { warn: true }); return; }
    var r = new FileReader();
    r.onload = function () { openData(String(r.result || '')); };
    r.onerror = function () { toast('The file could not be read. Nothing was changed. Select the file again.', { warn: true }); };
    r.readAsText(f);
  }

  /* ---------- reading only (decision 132) ----------
     A switch for a reader who only looks (a vice president, an executive across the table): everything can be read, nothing can be
     changed. It uses the rule the data already has (state.viewOnly: every change function answers null), so nothing new can go wrong
     in the data. The choice is kept with the view settings, so a page that is opened again is still for reading only. */
  function reading() { return !!ui.view.reading && !ui.viewOnly; }
  function setReading(on) {
    var open = document.querySelector('input[data-editing]');
    if (open) open._cancel = true;
    ui.edit = null;
    S.viewOnly = !!on;
    closeDialog();
    setView({ reading: !!on });
    toast(on ? [b('Reading only is on.'), ' Everything can be read. Nothing can be changed.'] : [b('Editing is on.'), ' Changes are made as ' + S.user + ' and recorded in the change log.'], { ms: 6000 });
  }
  function dlgReading(on) {
    if (ui.viewOnly || reading() === !!on) return;
    /* short on purpose: a title, one sentence, two buttons (decision 133). Both are built like "Save a version": the blue strip, the section name above the title, the button that keeps on the left, the blue button with its icon on the right */
    openDialog(on ? {
      blue: true, eyebrow: 'View', title: 'Switch to reading only',
      lead: 'Everything can be read. Nothing can be changed.',
      body: null,
      foot: [btn('Keep editing', closeDialog, 'big', null, { 'data-first': true }), h('span', { class: 'grow' }), btn('Switch to reading only', function () { setReading(true); }, 'primary big', 'eye', { data: { go: '1' } })]
    } : {
      blue: true, eyebrow: 'View', title: 'Turn editing on',
      lead: 'Changes can be made again, as ' + S.user + '.',
      body: null,
      foot: [btn('Stay in reading only', closeDialog, 'big', null, { 'data-first': true }), h('span', { class: 'grow' }), btn('Turn editing on', function () { setReading(false); }, 'primary big', 'edit', { data: { go: '1' } })]
    });
  }
  /* An answer for a reader who tries to change something: what happened, the state of the data, what to do. */
  function readingSays() {
    toast([b('Reading only is on.'), ' Nothing was changed. To change data, turn editing on.'], { warn: true, ms: 7000, actions: [{ label: 'Turn editing on…', fn: function () { dlgReading(false); } }] });
  }

  /* What a second admin sees while the data is in use: everything can be read, nothing changed. */
  function startViewOnly() {
    if (reading()) { readingSays(); return; }
    var by = S.user, as = M.ADMINS[(M.ADMINS.indexOf(by) + 1) % M.ADMINS.length];
    endMeeting(true);
    clearUndo();
    S.viewOnly = true;
    ui.viewOnly = { by: by, as: as };
    go({ name: 'overview' });
    toast([b('This is what ' + as + ' sees'), ' while ' + by + ' has the app open. Everything can be read. Nothing can be changed.'], { ms: 9000 });
  }
  function endViewOnly() {
    ui.viewOnly = null;
    S.viewOnly = reading();
    endMeeting(true);
    go({ name: 'tools' });
    toast(['The demonstration has ended. ', b(S.user), ' is editing again.'], { ms: 5000 });
  }

  function dlgNextYear() {
    var next = S.meta.year + 1, lines = 0, people = M.readiness(S).people;
    S.formOrder.forEach(function (fid) { lines += S.forms[fid].items.length; });
    openDialog({
      blue: true, eyebrow: ['Year ' + next, h('span', { class: 'preview-tag' }, 'Preview')], title: 'Start ' + next,
      lead: 'The full app starts the new year with the same executives and an empty master list. MBOs are written new each year.',
      body: h('div', { class: 'checks' },
        check('', 'check', 'The ' + people + ' executives are copied', 'With their names and positions. Each executive starts ' + next + ' with no MBOs.'),
        check('info', 'reset', 'MBOs are not copied', 'The ' + plural(S.goalOrder.length, 'MBO') + ' of ' + S.meta.year + ', with ' + lines + ' MBO lines, weights, targets and scores, stay in ' + S.meta.year + '. No ' + S.meta.year + ' number goes into ' + next + ' by mistake.'),
        check('', 'lock', S.meta.year + ' is kept as a closed record', 'It can still be opened, compared and exported.')),
      foot: [h('span', { class: 'dim', style: 'font-size:12.5px' }, 'Part of the full app. Shown here as a preview only.'), h('span', { class: 'grow' }), btn('Close', closeDialog, 'big', null, { 'data-first': true })]
    });
  }

  /* When the data file was last downloaded, read from the change log: the answer to "what is left when this PC is lost". */
  function backupLine() {
    var last = null;
    for (var i = S.log.length - 1; i >= 0 && !last; i--) if (S.log[i].field === 'Data file downloaded') last = S.log[i];
    if (!last) return 'The data file was not downloaded yet: the data is on this PC only.';
    var n = S.log.length - 1 - S.log.indexOf(last);
    return 'Last downloaded ' + M.fmtDateTime(last.t) + ' by ' + last.who + '. ' + (n ? plural(n, 'change') + ' since then.' : 'No changes since then.');
  }
  function viewTools() {
    var only = !!S.viewOnly;
    function card(ic, tag, title, text, actions) {
      return h('div', { class: 'card tool' }, h('span', { class: 'glyph' }, icon(ic)),
        h('div', { class: 'tx' }, h('div', { class: 'th' }, h('h3', null, title), !tag ? null : typeof tag === 'string' ? h('span', { class: 'preview-tag' }, tag) : tag), h('p', null, text), h('div', { class: 'acts' }, actions)));
    }
    return h('div', { class: 'page' },
      h('div', { class: 'head' }, h('div', { class: 'grow' }, h('h1', null, 'Tools'),
        h('p', { class: 'lede' }, 'Ways to keep, move and share the MBOs of the executives. Nothing on this page sends data over the network.'))),
      h('div', { class: 'tools' },
        card('eye', null, 'Read-only copy', 'One page that opens in any browser, with the MBOs of every executive, the cascade map, the master list and the saved versions. It is for reading only. Nothing in it can be changed.',
          btn('Download the read-only copy', downloadReadOnly, '', 'download', { data: { ro: '1' } })),
        card('file', null, 'Data file', ['All the data is in one file. Download it as a backup or to move the data to another PC. The file opens in this app only, with "Open a data file". This prototype keeps the data in this browser. The full app keeps it in one shared folder. ', b(backupLine())],
          [btn('Download the data file', downloadData, '', 'download', { data: { dl: '1' } }),
            btn('Open a data file…', function () { var f = $('#datafile'); if (f) f.click(); }, '', 'upload', { disabled: only, title: reading() ? 'Available when editing is on.' : null }),
            h('input', { id: 'datafile', type: 'file', accept: '.json,application/json', style: 'display:none', onchange: pickData })]),
        card('meet', 'Demonstration', 'Shared use', 'Three admins use the same data. While one admin edits, the other two read. See what a second admin sees while another admin has the app open.',
          ui.viewOnly ? btn('End the demonstration', endViewOnly, 'primary', null, { data: { endview: '1' } }) : btn('Start the demonstration', startViewOnly, '', 'arrow', { disabled: reading(), title: reading() ? 'Available when editing is on.' : null, data: { viewonly: '1' } })),
        (function () {
          var n = S.msForms ? Object.keys(S.msForms.links).length : 0, of = S.formOrder.filter(function (id) { return S.forms[id].items.length; }).length;
          return card('mail', h('span', { class: 'fmtag' }, formsMark(), 'Microsoft Forms'), 'Self-review forms',
            'Each executive types a result and a comment for each MBO in a form of their own in Microsoft Forms, with the Doosan Bobcat logo and color. ' +
            (n ? n + ' of ' + of + ' forms are connected. ' : '') + (S.meta.phase === 'draft' ? 'A form is made in about one minute, after the year is locked: open an executive and click "Self-review".' : S.meta.phase === 'closed' ? 'Forms are made and replies are added before the year is closed.' : 'A form is made in about one minute: open an executive and click "Self-review".'),
            [btn('Connect the forms', dlgForms, '', 'share', { disabled: only || !(S.meta.phase === 'locked' || S.meta.phase === 'scoring'), title: reading() ? 'Available when editing is on.' : S.meta.phase === 'draft' ? 'Available when the year is locked.' : S.meta.phase === 'closed' ? 'The year is closed.' : 'Every executive in one list: the Word file, the link of the form, and how far the self-review is.', data: { fmall: '1' } }),
              btn('Download all files', downloadBundle, '', 'download', { title: 'One zip file: the Word file of every executive, the logo and the guide.', data: { fmzip: '1' } }),
              n ? btn('Download the list of links', downloadLinks, '', 'download', { disabled: only, title: reading() ? 'Available when editing is on.' : null, data: { fmlinks: '1' } }) : null]);
        })(),
        card('calendar', 'Preview', 'Next year', 'From ' + (S.meta.year + 1) + ': start the new year with the same executives. MBOs are not copied: they are written new each year.',
          btn('See what is copied', dlgNextYear, '', 'arrow', { data: { nextyear: '1' } }))));
  }

  /* ---------- goals pasted from Excel ---------- */

  function dlgPaste() {
    if (!M.canEditPlan(S)) return;
    var parsed = M.parseGoalRows('', S);
    var preview = h('div', { class: 'pastepre' });
    var level = h('select', { id: 'paste-level', class: 'sel' }, M.LEVEL_ORDER.slice().reverse().map(function (l) { return h('option', { value: l }, M.LEVELS[l].long); }));
    var ta = h('textarea', { id: 'paste', class: 'paste', rows: 6, spellcheck: 'false', 'data-first': true, placeholder: 'Copy rows in Excel and paste them here', 'aria-label': 'Rows pasted from Excel', oninput: update });
    var go1 = btn('Create 0 MBOs', add, 'primary big', 'plus', { disabled: true, data: { go: '1' } });
    var cols = null;      /* what each pasted column is. null: read from a heading row, or guessed from the columns. An admin changes it above the preview */
    function update(e) {
      if (e && e.type === 'input') cols = null;      /* a new paste is read afresh */
      parsed = M.parseGoalRows(ta.value, S, cols);
      preview.innerHTML = '';
      go1.querySelector('.lb').textContent = 'Create ' + plural(parsed.good, 'MBO');
      go1.disabled = !parsed.good;
      ta.classList.toggle('low', parsed.rows.length > 0);      /* after a paste the preview is what is read: on a low window it gets the room */
      if (!parsed.rows.length) { preview.appendChild(h('div', { class: 'empty' }, 'Nothing pasted yet.')); return; }
      var shown = parsed.rows.slice(0, 50), width = Math.min(parsed.width, 8);
      var name = {}; M.PASTE_COLS.forEach(function (c) { name[c[0]] = c[1]; });
      /* a column of numbers that is read as text is most likely in the wrong place: Aaron's rows had the threshold under "KPI" */
      var odd = [];
      parsed.cols.forEach(function (fld, i) {
        if (fld !== 'kpi' && fld !== 'initiative' && fld !== 'title') return;
        var n = 0, all = 0; parsed.rows.forEach(function (r) { if (r.cells[i]) { all++; if (typeof M.parseValue(r.cells[i]) === 'number') n++; } });
        if (all && n === all) odd.push(name[fld]);
      });
      function pick(i) {
        return h('select', { class: 'sel pastecol', 'aria-label': 'Column ' + (i + 1) + ' is', data: { pastecol: String(i) }, onchange: function (ev) {
          cols = parsed.cols.slice();
          var v = ev.target.value;
          if (v) cols = cols.map(function (x) { return x === v ? '' : x; });      /* one column for each thing */
          cols[i] = v;
          update();
          var again = preview.querySelector('[data-pastecol="' + i + '"]'); if (again) again.focus();
        } }, h('option', { value: '', selected: !parsed.cols[i] }, 'Not used'), M.PASTE_COLS.map(function (c) { return h('option', { value: c[0], selected: parsed.cols[i] === c[0] }, c[1]); }));
      }
      var idx = []; for (var i = 0; i < width; i++) idx.push(i);
      preview.appendChild(h('table', { class: 'tbl flat pastetbl' },
        h('colgroup', null, idx.map(function (i) { return h('col', { style: parsed.cols[i] === 'title' ? null : 'width:' + (M.TARGET_FIELDS.indexOf(parsed.cols[i]) >= 0 ? 14 : width > 5 ? 13 : 17) + '%' }); }), h('col', { style: 'width:116px' })),
        h('thead', null, h('tr', null, idx.map(function (i) { return h('th', null, pick(i)); }), h('th', null, ''))),
        h('tbody', null, shown.map(function (r) {
          return h('tr', null, idx.map(function (i) {
            var fld = parsed.cols[i], v = r.cells[i] || '', num = M.TARGET_FIELDS.indexOf(fld) >= 0 && typeof r[fld] === 'number';
            return h('td', { class: (fld === 'title' ? 't1 ' : '') + (fld ? '' : 'dim ') + (num ? 'r num' : 'clip'), title: v }, num ? M.fmt(r[fld]) : v);
          }),
            h('td', null, r.problem ? h('span', { class: 'chip amber' }, r.problem)
              : r.same ? h('span', { class: 'chip line', title: 'The master list already has an MBO with this objective. This row is created as one more MBO.' }, 'Same as ' + r.same)
                : h('span', { class: 'chip green' }, icon('check'), 'Ready')));
        }))));
      var left = parsed.rows.length - shown.length + parsed.more, skipped = parsed.rows.length - parsed.good;
      if (odd.length) preview.appendChild(h('div', { class: 'help warn', style: 'padding:8px 12px;margin:0' }, 'The column "' + odd[0] + '" holds only numbers. Check the heading above each column.'));
      if (left > 0 || skipped > 0 || parsed.more > 0 || parsed.same || parsed.extra || parsed.width > 8) preview.appendChild(h('div', { class: 'help', style: 'padding:8px 12px;margin:0' },
        (parsed.rows.length - shown.length > 0 ? 'Showing the first 50 rows. ' : '') + (skipped ? plural(skipped, 'row is', 'rows are') + ' not created. Fix ' + (skipped === 1 ? 'it' : 'them') + ' in Excel and paste again. ' : '') +
        (parsed.same ? plural(parsed.same, 'row has', 'rows have') + ' an objective that is in the master list already. ' + (parsed.same === 1 ? 'It is created as a new MBO. ' : 'They are created as new MBOs. ') : '') +
        (parsed.extra ? 'A column marked "Not used" is left out. ' : '') +
        (parsed.width > 8 ? 'Only the first 8 columns are shown. ' : '') +
        (parsed.more ? 'Only the first 200 rows are used. ' + parsed.more + ' more were pasted.' : '')));
    }
    function add() {
      var n = parsed.good, skippedRows = parsed.rows.length - parsed.good, moreRows = parsed.more;
      if (!n) return;
      var res = act(plural(n, 'MBO') + ' pasted from Excel', function () { return M.addGoals(S, parsed.rows, level.value); });
      if (!res) return;
      var undoIt = undoAction();
      closeDialog();
      ui.masterLevel = 'all'; ui.masterFind = '';
      flash(res.goals[0].id);
      go({ name: 'master' });
      var row = $('tr.flash');                 /* the list is grouped by level, so go to where the new MBOs landed */
      if (row && row.scrollIntoView) row.scrollIntoView({ block: 'center' });
      toast([b(plural(res.goals.length, 'MBO')), ' created in the master list, ', M.goalCode(res.goals[0]), res.goals.length > 1 ? ' to ' + M.goalCode(res.goals[res.goals.length - 1]) : '', '.',
        skippedRows + moreRows ? ' ' + plural(skippedRows + moreRows, 'pasted row was', 'pasted rows were') + ' not created.' : ''], { ms: 10000, warn: skippedRows + moreRows > 0, actions: [undoIt] });
    }
    update();
    openDialog({
      wide: true, blue: true, eyebrow: 'Master list', title: 'Paste MBOs from Excel',
      lead: 'Copy rows in Excel and paste them here. Above each column, select what it is: Objective, Strategic initiative, KPI, Threshold, Target or Cap. Only the objective is needed.',
      body: [h('div', { class: 'field' }, ta),
        h('div', { class: 'field', style: 'display:flex;align-items:center;gap:10px' }, h('label', { for: 'paste-level', style: 'margin:0' }, 'Level'), level),
        preview],
      foot: [btn('Cancel', closeDialog, 'big'), h('span', { class: 'grow' }), go1]
    });
  }

  /* ---------- name and position of an MBO ---------- */

  function dlgEditForm(form) {
    if (!M.canEditPlan(S) || !S.forms[form.id]) return;
    var others = S.formOrder.filter(function (fid) { return S.forms[fid].name === form.name; }).length;
    function onKey(e) { if (e.key === 'Enter') { e.preventDefault(); save(); } }
    var name = h('input', { id: 'ef-name', type: 'text', maxlength: 60, autocomplete: 'off', value: form.name, 'data-first': true, onkeydown: onKey });
    var pos = h('input', { id: 'ef-pos', type: 'text', maxlength: 60, autocomplete: 'off', value: form.position, onkeydown: onKey });
    function tidy(v) { return v.replace(/\s+/g, ' ').trim(); }
    function save() {
      if (tidy(name.value) === form.name && tidy(pos.value) === form.position) { closeDialog(); return; }
      var res = act(form.label + ' details', function () { return M.setFormDetails(S, form.id, { name: name.value, position: pos.value }); });
      if (!res) return;
      var undoIt = undoAction();
      closeDialog();
      render();
      toast([b(res.form.label), ' details saved.'], { ms: 5000, actions: [undoIt] });
    }
    openDialog({
      blue: true, eyebrow: form.label, title: 'Change the name or the position',
      lead: others > 1 ? 'The name is changed on all ' + others + ' sets of MBOs of this executive. The position is changed on this set only.' : null,
      body: [h('div', { class: 'field' }, h('label', { for: 'ef-name' }, 'Executive'), name),
        h('div', { class: 'field' }, h('label', { for: 'ef-pos' }, 'Position'), pos)],
      foot: [btn('Cancel', closeDialog, 'big'), h('span', { class: 'grow' }), btn('Save', save, 'primary big', 'check', { data: { go: '1' } })]
    });
    name.select();
  }

  /* ---------- debug mode: hidden, Ctrl+9 (or ?debug=1). Reads only; never changes the data ---------- */

  var debugErrors = [];          /* the last errors seen, kept whether or not debug mode is on */
  function noteError(msg) {
    try { debugErrors.push({ t: new Date().toISOString(), msg: String(msg || 'unknown').slice(0, 500), route: hashOf(ui.route) }); if (debugErrors.length > 20) debugErrors.shift(); } catch (e) { /* never let this fail */ }
  }
  function toggleDebug() {
    ui.debug = !ui.debug;
    render();
    toast(ui.debug ? [b('Debug mode on.'), ' Ctrl+9 turns it off. Nothing in it changes the data.'] : 'Debug mode off.', { ms: 4000 });
  }
  /* Is the data consistent? Returns a list of problems, empty when all is well. */
  function debugCheck() {
    var out = [];
    try {
      if (!M.valid(S)) out.push('The saved-data check fails');
      var seen = {};
      S.goalOrder.forEach(function (id) { if (seen[id]) out.push('MBO listed twice: ' + id); seen[id] = true; if (!S.goals[id]) out.push('MBO missing: ' + id); });
      if (Object.keys(S.goals).length !== S.goalOrder.length) out.push('MBO list and MBO data differ in size');
      var fseen = {}, labels = {};
      S.formOrder.forEach(function (fid) {
        var f = S.forms[fid];
        if (fseen[fid]) out.push('Sheet listed twice: ' + fid);
        fseen[fid] = true;
        if (!f) { out.push('Sheet missing: ' + fid); return; }
        if (labels[f.label]) out.push('Two sheets share the label ' + f.label);
        labels[f.label] = true;
        var on = {};
        f.items.forEach(function (it) {
          if (on[it.goalId]) out.push(f.label + ' carries ' + it.goalId + ' twice');
          on[it.goalId] = true;
          if (!S.goals[it.goalId]) out.push(f.label + ' points to a missing MBO: ' + it.goalId);
        });
        var t = M.formTotal(S, fid);
        if (typeof t !== 'number' || !isFinite(t) || t < 0) out.push(f.label + ' has a total that is not a number');
      });
      if (Object.keys(S.forms).length !== S.formOrder.length) out.push('Sheet list and sheet data differ in size');
      var last = 0;
      S.log.forEach(function (e) { if (typeof e.id !== 'number' || e.id <= last) out.push('Change log out of order at ' + e.id); last = e.id; if (!e.who || !e.t) out.push('Change log entry without who or when: ' + e.id); });
      var vs = {};
      S.versions.forEach(function (v) { if (vs[v.id]) out.push('Two versions share the id ' + v.id); vs[v.id] = true; });
      if (S.meta.phase !== 'draft' && M.readiness(S).off.length && S.meta.phase !== 'closed') out.push('The year is past Draft while a sheet is off 100%');
    } catch (e) { out.push('The check itself failed: ' + (e && e.message)); }
    return out;
  }
  function stamp() { var d = new Date(); return d.getFullYear() + '-' + M.pad(d.getMonth() + 1) + '-' + M.pad(d.getDate()) + ' ' + M.pad(d.getHours()) + M.pad(d.getMinutes()); }
  function debugReport() {
    var r = M.readiness(S), bytes = 0;
    try { bytes = JSON.stringify(S).length; } catch (e) { bytes = -1; }
    return {
      report: 'Executive MBO Management System debug report', version: VERSION, built: window.MBO_BUILD || '', at: new Date().toISOString(),
      browser: navigator.userAgent, language: navigator.language, window: { width: window.innerWidth, height: window.innerHeight, pixelRatio: window.devicePixelRatio },
      view: ui.view, route: hashOf(ui.route), panel: ui.panel, meeting: ui.meeting, lookingOnly: ui.viewOnly, editing: ui.edit,
      user: S.user, phase: S.meta.phase, phaseBy: S.meta.phaseBy, phaseAt: S.meta.phaseAt, schema: S.schema,
      counts: { sheets: S.formOrder.length, mbos: S.goalOrder.length, changes: S.log.length, versions: S.versions.length },
      readiness: { at100: r.ok, off: r.off.map(function (o) { return o.form.label + ' ' + o.total + '%'; }), flags: r.flags, agreed: r.agreed },
      storage: { saved: !ui.saveFailed, savedAt: ui.savedAt, characters: bytes },
      undo: undoStack.map(function (u) { return u.label; }), lastRenderMs: ui.renderMs,
      checks: debugCheck(), errors: debugErrors.slice(),
      recentChanges: S.log.slice(-60),
      data: JSON.parse(dataText())
    };
  }
  function downloadDebugReport() {
    var name = 'MBO debug report ' + stamp() + '.json', text;
    try { text = JSON.stringify(debugReport(), null, 1); } catch (e) { toast('The debug report could not be built: ' + (e && e.message), { warn: true }); return; }
    if (saveFile(name, text, 'application/json')) toast([b('Debug report downloaded.'), ' ', name, ' holds the settings, the checks, the last errors and the data.'], { ms: 8000 });
  }
  /* The changes on screen, as a table for Excel. An auditor or an admin asks "what was changed for this executive": this is the answer as a file. */
  function whoOf(ids) { return ids.map(function (id) { return S.forms[id] ? S.forms[id].label : null; }).filter(Boolean).join(', '); }
  function downloadLogList(entries, sheet) {
    var name = S.meta.year + ' MBO change log' + (sheet ? ' - ' + sheet.label : '') + ' ' + stamp() + '.csv';
    if (!saveFile(name, M.logCsv(S, entries), 'text/csv')) return;
    toast([b('List downloaded.'), ' ', name, ', ' + plural(entries.length, 'change') + '. It opens in Excel.'], { ms: 8000 });
  }
  function downloadChangeLog() {
    var name = S.meta.year + ' MBO change log ' + stamp() + '.json', text;
    try { text = JSON.stringify({ report: 'Executive MBO Management System change log', version: VERSION, built: window.MBO_BUILD || '', at: new Date().toISOString(), phase: S.meta.phase, entries: S.log }, null, 1); }
    catch (e) { toast('The change log could not be exported: ' + (e && e.message), { warn: true }); return; }
    if (saveFile(name, text, 'application/json')) toast([b('Change log exported.'), ' ', name, ', ' + plural(S.log.length, 'entry', 'entries') + '.'], { ms: 8000 });
  }
  function debugBar() {
    if (!ui.debug) return null;
    try {
      var problems = debugCheck(), chars = 0;
      try { chars = JSON.stringify(S).length; } catch (e) { chars = 0; }
      function bit(k, v, bad) { return h('span', { class: 'dbit' + (bad ? ' bad' : '') }, h('i', null, k), v); }
      return h('footer', { class: 'debugbar', 'aria-label': 'Debug' },
        h('b', null, 'DEBUG'),
        bit('build', VERSION + (window.MBO_BUILD ? ' ' + window.MBO_BUILD : '')),
        bit('route', hashOf(ui.route)), bit('phase', S.meta.phase),
        bit('window', window.innerWidth + '×' + window.innerHeight + ' @' + ui.view.zoom + '% ' + ui.view.mode),
        bit('data', Math.round(chars / 1024) + ' KB' + (ui.saveFailed ? ', NOT SAVED' : ''), ui.saveFailed),
        bit('check', problems.length ? plural(problems.length, 'problem') : 'ok', problems.length > 0),
        bit('errors', String(debugErrors.length), debugErrors.length > 0),
        bit('undo', String(undoStack.length)), bit('draw', (ui.renderMs || 0) + ' ms'),
        h('span', { class: 'grow' }),
        h('button', { type: 'button', data: { dbgreport: '1' }, title: problems.concat(debugErrors.map(function (e) { return e.msg; })).join('\n') || 'Settings, checks, last errors and the data, in one file', onclick: downloadDebugReport }, 'Debug report'),
        h('button', { type: 'button', data: { dbglog: '1' }, onclick: downloadChangeLog }, 'Export change log'),
        h('button', { type: 'button', data: { dbgoff: '1' }, onclick: toggleDebug }, 'Off'));
    } catch (e) { return null; }
  }

  function setUser(name) { if (reading()) { closeDialog(); readingSays(); return; } S.user = name; persist(); closeDialog(); render(); toast(['Now editing as ', b(name), '. The change log shows this name for new changes.'], { ms: 4000 }); }

  /* ---------- top bar ---------- */

  function savedMark() {
    var bad = ui.saveFailed;
    if (S.viewOnly) return h('span', { class: 'saved' }, icon('eye'), h('span', { class: 'txt' }, 'Reading only'));
    var el = h('span', { class: 'saved tip-r' + (bad ? ' bad' : '') + (ui.savedPulse ? ' pulse' : ''), 'data-tip': bad
      ? 'This browser did not save the data. The changes stay until the page is closed. To keep them, download the data file on the Tools page.'
      : 'Every change is saved immediately, on this PC only. Nothing is sent anywhere.' },
      icon(bad ? 'alert' : 'check'),
      h('span', { class: 'txt' }, bad ? 'Not saved' : 'Saved'),
      !bad ? h('span', { class: 'txt2' }, 'on this PC' + (ui.savedAt ? ', ' + M.fmtTime(ui.savedAt) : '')) : null);
    ui.savedPulse = false;
    return el;
  }

  function viewTop() {
    var plate = h('div', { class: 'plate' },
      h('img', { class: 'lg-doosan', src: LOGOS.doosan, alt: 'Doosan' }),
      h('span', { class: 'plate-rule' }),
      h('img', { class: 'lg-bobcat', src: LOGOS.bobcat, alt: 'Bobcat' }));

    if (ui.meeting && S.forms[ui.meeting]) {
      var form = S.forms[ui.meeting], plan = M.canEditPlan(S), ok = M.formTotal(S, form.id) === 100;
      return h('header', { id: 'top' }, plate,
        h('div', { class: 'meet-title' }, h('div', { class: 'a' }, 'Meeting view'), h('div', { class: 'b' }, form.label + ' · MBOs ' + S.meta.year)),
        h('div', { class: 'top-actions' },
          savedMark(),
          h('div', { class: 'vzoom', role: 'group', 'aria-label': 'Size' },      /* the side rail with the size control is not in the meeting view */
            h('button', { type: 'button', title: 'Smaller', 'aria-label': 'Smaller', disabled: ui.view.zoom === ZOOMS[0], data: { fk: 'zoomOut' }, onclick: function () { stepZoom(-1); } }, '−'),
            h('button', { type: 'button', class: 'pc', title: 'Back to 100%', data: { fk: 'zoomPc' }, onclick: function () { setView({ zoom: 100 }); } }, ui.view.zoom + '%'),
            h('button', { type: 'button', title: 'Larger', 'aria-label': 'Larger', disabled: ui.view.zoom === ZOOMS[ZOOMS.length - 1], data: { fk: 'zoomIn' }, onclick: function () { stepZoom(1); } }, '+')),
          btn('Print', function () { window.print(); }, 'shrink', 'print'),
          plan ? (form.agreed
            ? mv(btn('Agreed ' + M.fmtShort(form.agreed.t), function () { toggleAgreed(form.id); }, '', 'check', { title: 'Agreed with the executive. Click to remove the mark.', data: { agree: '1' } }), 'mark', 'agreeTop|' + form.id, 1)
            : mv(btn('Mark as agreed', function () { toggleAgreed(form.id); }, 'primary', 'check', { class: ok ? 'btn primary' : 'btn off tip-r', 'aria-disabled': ok ? null : 'true', 'data-tip': ok ? null : 'Available when these MBOs add up to 100%.', data: { agree: '1' } }), 'mark', 'agreeTop|' + form.id, 0)) : null,
          btn('Leave meeting view', function () { endMeeting(); }, '', 'x', { data: { leave: '1' } })));
    }

    var cur = M.phaseIndex(S.meta.phase), action = null;
    var moved = motion.phase !== null && motion.phase !== cur && !ui.holdTrack ? ' moved' + (cur > motion.phase ? ' fwd' : '') : '';
    var undone = ui.undone;
    if (S.viewOnly) action = null;
    else if (S.meta.phase === 'draft') action = btn('Lock the year', dlgLock, 'primary tip-r', 'lock', { 'data-tip': 'The next phase: targets and weights no longer change. A list of checks opens first.' });
    else if (S.meta.phase === 'locked') action = btn('Start scoring', dlgScoring, 'primary tip-r', 'arrow', { 'data-tip': 'The next phase: scores can be entered. A summary opens first.' });
    else if (S.meta.phase === 'scoring') action = btn('Close the year', dlgClose, 'primary tip-r', 'lock', { 'data-tip': 'The last phase: the year becomes a record for reading only. A summary opens first.' });
    return h('header', { id: 'top' }, plate,
      h('div', { class: 'top-title' },
        h('div', { class: 'tt-name' }, 'Executive MBO Management System'),
        h('div', { class: 'tt-sub' }, 'North America · ' + S.meta.year)),
      h('button', { class: 'track' + moved, type: 'button', title: 'The year is in the ' + M.phaseOf(S).name + ' phase. Click to see the four phases.', onclick: dlgPhase },
        M.PHASES.map(function (p, i) {
          return [i ? h('span', { class: 'link' }) : null,
            h('span', { class: 'step ' + (i < cur ? 'done' : i === cur ? 'now' : '') + (i === cur - 1 ? ' prev' : ''), title: p.name + (i < cur ? ' (done)' : i === cur ? ' (now)' : '') + ': ' + p.note + ' Click to see the four phases.' },
              h('span', { class: 'dot' }, i < cur ? icon('check') : null), h('span', { class: 'name' }, p.name))];
        })),
      h('div', { class: 'top-actions' },
        savedMark(),
        S.viewOnly ? null : h('button', { class: 'btn shrink first tip-r' + (undone ? ' undone' : ''), type: 'button', disabled: !undoStack.length, 'aria-label': 'Undo', data: { undo: '1' },
          'data-tip': undoStack.length ? 'Undo: ' + undoStack[undoStack.length - 1].label + ' (Ctrl+Z)' : 'Nothing to undo since this page was opened. Earlier changes are in History.', onclick: undo }, icon('undo'), h('span', { class: 'lb' }, 'Undo')),
        /* hover help that opens immediately: in a narrow bar these buttons are a picture only */
        S.viewOnly ? null : btn('Save version', dlgSaveVersion, 'shrink first tip-r', 'save', { 'data-tip': 'Save version: a named copy of everything as it is now.', 'aria-label': 'Save version', data: { act: 'save' } }),
        btn('Export HQ Excel', dlgExport, 'shrink tip-r', 'download', { 'data-tip': 'Export HQ Excel: the workbook in the Korean HQ layout.', 'aria-label': 'Export HQ Excel', data: { act: 'export' } }),
        action));
  }

  /* ---------- side rail ---------- */

  function formsByRegion(find, keep) {
    var q = (find || '').trim().toLowerCase();
    return M.REGIONS.map(function (r) {
      return { region: r, forms: S.formOrder.map(function (id) { return S.forms[id]; }).filter(function (f) {
        if (f.region !== r.id) return false;
        if (keep && !keep(f)) return false;
        return !q || (f.label + ' ' + f.position + ' ' + r.group).toLowerCase().indexOf(q) >= 0;
      }) };
    }).filter(function (g) { return g.forms.length; });
  }
  function findInput(key, placeholder, value, set) {
    return h('input', { type: 'text', placeholder: placeholder, value: value, 'aria-label': placeholder, data: { fk: key },
      oninput: function (e) { set(e.target.value); if (!e.isComposing) render(); },
      oncompositionend: function (e) { set(e.target.value); render(); } });
  }

  function viewRail() {
    if (ui.meeting) return null;
    var r = ui.route, was = motion.on;
    function lit(route, name) { return !!route && (route.name === name || (name === 'overview' && route.name === 'form')); }
    function item(name, label, ic, count) {
      return h('button', { class: 'rail-item' + (lit(r, name) ? ' on' + (was && !lit(was, name) ? ' arrive' : '') : ''), type: 'button', data: { nav: name },
        onclick: function () { if (name === 'history') ui.logSheet = null; go(name === 'history' ? { name: 'history', tab: 'versions' } : { name: name }); } },
        icon(ic), label, count !== undefined ? h('span', { class: 'count num' }, count) : null);
    }
    var groups = formsByRegion(ui.formFind);
    return h('nav', { id: 'rail', 'aria-label': 'Main' },
      h('div', { class: 'rail-nav' },
        item('overview', 'Overview', 'overview', S.formOrder.length),
        item('master', 'Master list', 'master', S.goalOrder.length),
        item('cascade', 'Cascade map', 'tree'),
        item('history', 'History', 'history'),
        item('tools', 'Tools', 'tools'),
        null),
      h('div', { class: 'rail-forms' },
        h('div', { class: 'rail-head' }, 'Executives', h('span', { class: 'sample-tag', title: VERSION }, 'Sample data')),
        h('div', { class: 'rail-find' }, icon('search'), findInput('formFind', 'Find an executive', ui.formFind, function (v) { ui.formFind = v; })),
        h('div', { class: 'rail-list', id: 'rail-list' },
          groups.length ? groups.map(function (g) {
            return [h('div', { class: 'rail-group' }, g.region.group),
              g.forms.map(function (f) {
                var t = M.formTotal(S, f.id), ok = t === 100;
                return h('button', { class: 'rail-form' + (r.name === 'form' && r.formId === f.id ? ' on' + (was && !(was.name === 'form' && was.formId === f.id) ? ' arrive' : '') : ''), type: 'button',
                  title: f.label + ', ' + M.pct(t) + (!ok ? ' (does not add up to 100%)' : f.agreed ? ' (agreed with the executive)' : ''), onclick: function () { go({ name: 'form', formId: f.id }); } },
                  mv(!ok ? h('span', { class: 'st off' }) : f.agreed ? h('span', { class: 'st ok' }, icon('check')) : h('span', { class: 'st' }), 'mark', 'st|' + f.id, !ok ? 'off' : f.agreed ? 'ok' : 'open'),
                  h('span', { class: 'lbl' }, f.label),
                  ok ? null : h('span', { class: 'pc num off' }, M.pct(t)));
              })];
          }) : h('div', { class: 'rail-group' }, 'No executive matches.'))),
      h('div', { class: 'rail-foot' },
        h('div', { class: 'rail-view' },
          h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'View'),
            h('div', { class: 'vzoom', role: 'group', 'aria-label': 'Size' },
              h('button', { type: 'button', title: 'Smaller', 'aria-label': 'Smaller', disabled: ui.view.zoom === ZOOMS[0], data: { fk: 'zoomOut' }, onclick: function () { stepZoom(-1); } }, '−'),
              h('button', { type: 'button', class: 'pc', title: 'Back to 100%', data: { fk: 'zoomPc' }, onclick: function () { setView({ zoom: 100 }); } }, ui.view.zoom + '%'),
              h('button', { type: 'button', title: 'Larger', 'aria-label': 'Larger', disabled: ui.view.zoom === ZOOMS[ZOOMS.length - 1], data: { fk: 'zoomIn' }, onclick: function () { stepZoom(1); } }, '+'))),
          h('div', { class: 'vseg', role: 'group', 'aria-label': 'Clean view or Grid view', data: { flip: 'mode' } },
            h('button', { type: 'button', class: ui.view.mode === 'show' ? 'on' : '', 'aria-pressed': String(ui.view.mode === 'show'), data: { fk: 'modeShow' }, title: 'Clean view: the calm look, with more space around each line.', onclick: function () { setView({ mode: 'show' }); } }, 'Clean view'),
            h('button', { type: 'button', class: ui.view.mode === 'data' ? 'on' : '', 'aria-pressed': String(ui.view.mode === 'data'), data: { fk: 'modeData' }, title: 'Grid view: a line around every cell, as in Excel, with bigger numbers and full text.', onclick: function () { setView({ mode: 'data' }); } }, 'Grid view')),
          /* Reading only: for a reader who looks, or a screen that is shown to others. Each way asks first (decision 132). */
          h('div', { class: 'vseg vread', role: 'group', 'aria-label': 'Editing or reading only', data: { flip: 'reading' } },
            h('button', { type: 'button', class: reading() ? '' : 'on', 'aria-pressed': String(!reading()), disabled: !!ui.viewOnly, data: { fk: 'readOff', readoff: '1' }, title: reading() ? 'Turn editing on. A dialog asks first.' : 'Editing is on: a click on a number changes it.', onclick: function () { if (reading()) dlgReading(false); } }, 'Editing'),
            h('button', { type: 'button', class: reading() ? 'on' : '', 'aria-pressed': String(reading()), disabled: !!ui.viewOnly, data: { fk: 'readOn', readon: '1' }, title: reading() ? 'Reading only is on: nothing can be changed.' : 'Reading only: everything can be read, nothing can be changed. A dialog asks first.', onclick: function () { if (!reading()) dlgReading(true); } }, 'Reading only'))),
        h('div', { class: 'rail-userrow' }, ui.viewOnly
          ? h('button', { class: 'rail-user', type: 'button', title: 'A demonstration: ' + ui.viewOnly.as + ' reads while ' + ui.viewOnly.by + ' edits.',
            onclick: function () { toast('This is the demonstration of a second admin. To end it, click "End the demonstration" at the top.', { ms: 5000 }); } },
            h('span', { class: 'avatar', style: 'background:var(--soft)' }, initial(ui.viewOnly.as)),
            h('span', null, h('div', { class: 'who' }, ui.viewOnly.as), h('div', { class: 'sub' }, 'Reading only')))
          : h('button', { class: 'rail-user', type: 'button', title: 'See who is editing and where the data is kept.', onclick: dlgUser },
            h('span', { class: 'avatar' }, initial(S.user)),
            h('span', null, h('div', { class: 'who' }, S.user), h('div', { class: 'sub' }, reading() ? 'Reading only' : 'Editing now'))),
          h('button', { class: 'iconbtn', type: 'button', title: 'Guide: three things to try', 'aria-label': 'Guide', data: { guide: '1' }, onclick: dlgGuide }, icon('help'))),
        null));
  }

  /* ---------- shared pieces ---------- */

  var TIPS = {
    weight: 'How much this MBO counts for the executive. The weights of one executive add up to 100%.',
    threshold: 'The result that scores 90 points.',
    target: 'The result that scores 100 points.',
    cap: 'The result that scores 120 points, the highest score.',
    prior: 'Last year\'s actual result, for comparison.',
    fc10: 'Year-end forecast made in month 10.',
    fc11: 'Year-end forecast made in month 11.',
    myhr: 'The forecast score that is entered in MyHR.',
    impact: 'Impact: the score for the result compared with the target.',
    mgmt: 'Mgmt: the management part of the score, based on judgment.',
    mix: 'How the weight is divided by level: cascaded / shared / individual.',
    flags: 'Weights set for one executive that are different from the standard weight. Some MBOs are weighted differently on purpose.',
    status: 'Shows whether the MBOs are agreed with the executive.',
    carried: 'How many executives have this MBO.',
    std: 'The weight an executive has for this MBO, unless a different weight is set for that executive.'
  };

  function levelChip(level) { return h('span', { class: 'chip lv ' + level, title: M.LEVELS[level].long }, M.LEVELS[level].name); }
  function isScoring() { return S.meta.phase === 'scoring' || S.meta.phase === 'closed'; }

  /* The colour code legend. Pinned under the work area on every screen that uses the colours, so it never scrolls away. */
  function legendBar() {
    var r = ui.route.name;
    if (r === 'history' || r === 'tools') return null;
    var scoring = r === 'form' && isScoring(), tight = mainW() < (scoring ? 1500 : 1000);
    return h('footer', { class: 'legend', 'aria-label': 'Color code' },
      h('span', { class: 'lbl' }, 'Color code'),
      M.LEVEL_ORDER.map(function (l) {
        return h('span', { class: 'it', title: M.LEVELS[l].long }, h('i', { class: 'sw ' + l }), h('b', null, M.LEVELS[l].colour), tight ? M.LEVELS[l].name : (l === 'shared' ? 'Shared: the same as other VPs' : M.LEVELS[l].long));
      }),
      scoring && !ui.meeting ? h('span', { class: 'it', title: 'The private review is different from the self-evaluation.' }, h('i', { class: 'sw diff' }), h('b', null, 'Amber'), tight ? 'Different from self' : 'Private review is different from the self-evaluation') : null,
      scoring && !ui.meeting ? h('span', { class: 'it', title: 'Private review, never shown to an executive' }, h('i', { class: 'sw priv' }), h('b', null, 'Striped'), tight ? 'Private' : 'Private review, never shown to an executive') : null,
      /* shown only where it is used: an executive whose own words are in the self-evaluation */
      scoring && S.forms[ui.route.formId] && S.forms[ui.route.formId].items.some(function (it) { return M.selfText(it, 'result') || M.selfText(it, 'comment'); })
        ? h('span', { class: 'it', title: 'The self-evaluation of this MBO also holds a result or a comment in the words of the executive. Click the MBO to read them.' }, h('i', { class: 'sw said' }), h('b', null, 'Corner'), tight ? 'Words of the executive' : 'The self-evaluation has the words of the executive') : null);
  }
  function mixBar(mix, total, key, sweep) {
    var base = Math.max(100, total || 0);
    return h('div', { class: 'mix', title: 'Cascaded ' + M.pct(mix.cascaded) + ', shared ' + M.pct(mix.shared) + ', individual ' + M.pct(mix.individual) },
      M.LEVEL_ORDER.map(function (l) { var w = M.round2(mix[l] / base * 100); return mv(h('i', { class: l, style: 'width:' + w + '%' }), 'w', key + '|' + l, w, sweep); }));
  }
  /* An old and a new value. Long text (a comment from a self-review) is held to three lines, whole on hover: one change stays one row. */
  function changeText(e) {
    var long = String(e.old || '').length > 90 || String(e.now || '').length > 90;
    return h('span', { class: 'change' + (long ? ' long' : ''), title: long ? (e.old ? e.old + '  →  ' : '') + (e.now || '(removed)') : null },
      e.old ? [h('span', { class: 'old' }, e.old), h('span', { class: 'arr' }, '→')] : null, h('span', { class: 'new' }, e.now || (e.old ? '(removed)' : '')));      /* a line with no old and no new value (a form connected, a file downloaded) says nothing here */
  }
  function band() {
    var p = S.meta.phase;
    if (ui.viewOnly) return h('div', { class: 'band viewonly' }, icon('eye'),
      h('span', { class: 'txt' }, b('In use by ' + ui.viewOnly.by + '.'), ' ' + ui.viewOnly.as + ' reads the data. ' + ui.viewOnly.as + ' can edit when ' + ui.viewOnly.by + ' closes the app.'),
      btn('End the demonstration', endViewOnly, 'small', null, { data: { endview: '1' } }));
    /* Reading only: one ribbon on every page, also in the meeting view, so nobody wonders why a number does not open. It names the way out. */
    if (reading()) return mv(h('div', { class: 'band reading' }, h('span', { class: 'rtag' }, icon('eye'), 'Reading only'),
      h('span', { class: 'txt', title: 'Everything can be read. Nothing can be changed until editing is turned on.' }, mainW() < 760 ? 'Nothing can be changed.' : 'Everything can be read. Nothing can be changed until editing is turned on.'),
      btn('Turn editing on…', function () { dlgReading(false); }, 'small', 'edit', { data: { readoff: '1' } })), 'mark', 'band', 'reading');
    if (p === 'draft' || ui.meeting) return null;
    var text = p === 'locked' ? [b(S.meta.year + ' is locked.'), ' Targets and weights are locked. Forecasts can be entered.']
      : p === 'scoring' ? [b(S.meta.year + ' is being scored.'), ' Targets and weights stay locked. Forecasts and scores can be entered.']
        : [b(S.meta.year + ' is closed.'), ' The year is a closed record, for reading only.'];
    return mv(h('div', { class: 'band' }, icon('lock'), h('span', { class: 'say', title: p === 'locked' ? 'Targets and weights are locked. Forecasts can be entered.' : p === 'scoring' ? 'Targets and weights stay locked. Forecasts and scores can be entered.' : 'The year is a closed record, for reading only.' }, text),
      h('span', { class: 'muted', title: S.meta.phaseBy ? 'Phase set by ' + S.meta.phaseBy + ', ' + M.fmtDateTime(S.meta.phaseAt) + '. A version was saved automatically.' : null },
        !S.meta.phaseBy || mainW() < 900 ? '' : mainW() < 1480 ? 'Phase set by ' + S.meta.phaseBy + ', ' + M.fmtShort(S.meta.phaseAt) + '.' : 'Phase set by ' + S.meta.phaseBy + ', ' + M.fmtDateTime(S.meta.phaseAt) + '. A version was saved automatically.'),
      isScoring() ? h('span', { class: 'preview-tag', title: 'Scoring is planned for Release 2. Its rules are not final.' }, 'Release 2 preview') : null), 'mark', 'band', p);
  }

  /* One table builder for every screen. cols: { w, h, cls, tip, grp, grpNote, priv, g0, cell(row, n), foot() }.
     A run of columns with the same grp gets one heading across them. */
  function grid(cols, rows, o) {
    o = o || {};
    var scale = ui.view.mode === 'data' ? 1.16 : 1;
    function width(w) { return typeof w === 'number' ? Math.round(w * scale) + 'px' : (w || null); }
    function th(c, i, rowspan, first) {
      var edge = i >= cols.length - 3 ? ' tip-r' : (i < 2 ? ' tip-l' : '');
      var cls = (c.cls || '') + (c.g0 || first ? ' g0' : '') + (c.priv ? ' priv' : '') + (c.tip ? edge : '');
      return h('th', { rowspan: rowspan, class: cls || null, 'data-tip': c.tip || null }, c.tip ? h('span', { class: 'q' }, c.h) : c.h);
    }
    var grouped = cols.some(function (c) { return c.grp; }), r1 = [], r2 = [];
    for (var i = 0; i < cols.length; i++) {
      var c = cols[i];
      if (!c.grp) { r1.push(th(c, i, grouped ? 2 : null)); continue; }
      var j = i;
      while (cols[j + 1] && cols[j + 1].grp === c.grp) j++;
      r1.push(h('th', { colspan: j - i + 1, class: 'grp' + (c.priv ? ' priv' : '') }, c.grp, c.grpNote ? h('span', { class: 'tagline' }, c.grpNote) : null));
      for (var k = i; k <= j; k++) r2.push(th(cols[k], k, null, k === i));
      i = j;
    }
    var body = [];
    rows.forEach(function (row) {
      if (row.group) { body.push(h('tr', { class: 'group' }, h('td', { colspan: cols.length }, row.group, row.count ? h('span', { class: 'n' }, row.count) : null))); return; }
      body.push(h('tr', { class: row.cls || null, onclick: row.onclick || null, tabindex: row.onclick ? '0' : null, data: row.onclick && row.k ? { fk: 'row|' + row.k } : null,
        onkeydown: row.onclick ? function (e) { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); row.onclick(e); } } : null },
        cols.map(function (c) { return c.cell(row.d, row.n); })));
    });
    if (!body.length) body.push(h('tr', null, h('td', { colspan: cols.length, class: 'empty' }, o.empty || 'Nothing to show.')));
    return h('div', { class: 'tblwrap', style: o.min ? 'min-width:' + Math.round(o.min * scale) + 'px' : null },
      h('table', { class: 'tbl' },
        h('colgroup', null, cols.map(function (c) { return h('col', { style: width(c.w) ? 'width:' + width(c.w) : null }); })),
        h('thead', null, h('tr', null, r1), r2.length ? h('tr', null, r2) : null),
        h('tbody', null, body),
        o.foot ? h('tfoot', null, h('tr', null, cols.map(function (c) { return c.foot ? c.foot() : h('td'); }))) : null));
  }

  /* ---------- Overview ---------- */

  function viewOverview() {
    var r = M.readiness(S), scoring = isScoring(), draft = S.meta.phase === 'draft';
    var flagN = S.formOrder.filter(function (fid) { return M.formFlags(S, fid).length; }).length;
    var finals = 0;
    S.formOrder.forEach(function (fid) { if (M.formScore(S, fid, 'final').complete) finals++; });

    /* four tiles: a number, one line of meaning, and a small picture of it */
    function ring(key, done, of, colour, rest) {
      var c = 2 * Math.PI * 20, f = of ? done / of : 0, el = h('span', { class: 'ring', 'aria-hidden': 'true' });
      el.innerHTML = '<svg viewBox="0 0 52 52"><circle class="trk" cx="26" cy="26" r="20" style="stroke:' + (rest || '#E4E9F0') + '"/>' +
        '<circle class="arc" cx="26" cy="26" r="20" style="stroke:' + colour + ';stroke-dasharray:' + (c * f).toFixed(1) + ' ' + c.toFixed(1) + '"/></svg>';
      mv(el.querySelector('.arc'), 'ring', 'ring|' + key, (c * f).toFixed(1), true).dataset.mc = c.toFixed(1);
      return el;
    }
    function tile(k, v, of, d, pic, cls) {
      return h('div', { class: 'stat' }, h('div', { class: 'tx' }, h('div', { class: 'k' }, k),
        h('div', { class: 'v' }, mv(h('span', null, v), 'int', 'tile|' + k, v), of !== null ? h('small', null, 'of ' + of) : null), h('div', { class: 'd' + (cls ? ' ' + cls : '') }, d)), pic);
    }
    function glyph(name, cls) { return h('span', { class: 'glyph' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' }, icon(name)); }
    var openLeft = r.forms - r.agreed;
    var stats = h('div', { class: 'card stats' },
      tile('Executives', r.people, null, r.people !== r.forms ? (r.forms - r.people === 1 ? 'One has a second set of MBOs' : (r.forms - r.people) + ' second sets of MBOs') : plural(S.goalOrder.length, 'MBO') + ' in the master list', glyph('overview')),
      tile('At 100%', r.ok, r.forms, r.off.length ? ex(r.off.length) + ' not at 100% yet' : 'Every executive is at 100%', ring('ok', r.ok, r.forms, 'var(--green)', r.off.length ? '#F0B4B4' : null), r.off.length ? 'bad' : 'good'),
      scoring
        ? tile('Final scores complete', finals, r.forms, finals === r.forms ? 'Every executive has a final score' : ex(r.forms - finals) + ' still to score', ring('final', finals, r.forms, 'var(--accent)'))
        : tile('Agreed', r.agreed, r.forms, openLeft ? ex(openLeft) + ' not yet agreed' : 'Agreed with every executive', ring('agreed', r.agreed, r.forms, 'var(--accent)')),
      tile('Adjusted weights', r.flags, null, r.flags ? 'Not standard, for ' + ex(flagN) : 'Every weight is standard', glyph('adjust', 'calm')));

    var note = null;
    if (draft) {
      note = r.off.length
        ? h('div', { class: 'notice bad' }, icon('alert'), h('div', { class: 'grow' }, b(notAt100(r.off.length) + ': '),
          r.off.map(function (o, i) { return [i ? ', ' : '', linkbtn(o.form.label + ' (' + M.pct(o.total) + ')', function () { go({ name: 'form', formId: o.form.id }); })]; }),
          '. The year can be locked when the MBOs of every executive add up to 100%.'))
        : h('div', { class: 'notice good' }, icon('check'), h('div', { class: 'grow' }, b('The MBOs of every executive add up to 100%.'), ' The year is ready to be locked.'),
          S.viewOnly ? null : btn('Lock the year', dlgLock, 'primary small'));
      mv(note, 'mark', 'ovnote', r.off.length ? 'bad' : 'good');
    }

    var counts = { all: r.forms, off: r.off.length, flag: 0, open: r.forms - r.agreed, wait: 0 };
    S.formOrder.forEach(function (fid) { if (S.forms[fid].selfSent && !S.forms[fid].selfReply) counts.wait++; });
    var anySent = !draft && S.formOrder.some(function (fid) { return !!S.forms[fid].selfSent; });
    if (ui.ovFilter === 'wait' && !anySent) ui.ovFilter = 'all';
    S.formOrder.forEach(function (fid) { if (M.formFlags(S, fid).length) counts.flag++; });
    if (!draft && ui.ovFilter === 'open') ui.ovFilter = 'all';
    if (ui.ovFilter !== 'all' && !counts[ui.ovFilter]) ui.ovFilter = 'all';      /* a filter that was set earlier and has nobody in it now would show an empty page */
    var keep = { all: null,
      off: function (f) { return M.formTotal(S, f.id) !== 100; },
      flag: function (f) { return M.formFlags(S, f.id).length > 0; },
      wait: function (f) { return !!f.selfSent && !f.selfReply; },
      open: function (f) { return !f.agreed; } }[ui.ovFilter];
    var filters = [['all', 'All'], ['off', 'Not at 100%'], ['flag', 'Adjusted']].concat(draft ? [['open', 'Not yet agreed']] : []).concat(anySent ? [['wait', 'No reply yet']] : []);
    var last = M.lastVersion(S), since = last ? once('since', function () { return M.diff(last.data, M.snapshot(S)).length; }) : 0;
    var canNew = draft && M.canEditPlan(S), formsBtn = !S.viewOnly && (S.meta.phase === 'locked' || S.meta.phase === 'scoring'), tightBar = (canNew && mainW() < 900) || (formsBtn && mainW() < 1180);
    var linked = S.msForms && Object.keys(S.msForms.links).length;
    var toolbar = h('div', { class: 'toolbar' },
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Show', data: { flip: 'ovfilter' } }, filters.map(function (f) {
        return h('button', { type: 'button', class: ui.ovFilter === f[0] ? 'on' : '', 'aria-pressed': String(ui.ovFilter === f[0]), data: { fk: 'ov' + f[0] }, onclick: function () { ui.ovFilter = f[0]; render(); } }, f[1], h('span', { class: 'n' }, counts[f[0]]));
      })),
      h('span', { class: 'grow' }),
      last ? h('span', { class: 'since', title: tightBar ? (since ? plural(since, 'change') : 'No changes') + ' since the version "' + last.name + '"' : null }, icon('history'), since ? [tightBar ? plural(since, 'change') + '.' : plural(since, 'change') + ' since the version "' + last.name + '".',
        linkbtn('See the changes', function () { ui.cmpA = last.id; ui.cmpB = 'current'; go({ name: 'history', tab: 'versions' }); })] : tightBar ? 'No changes.' : 'No changes since the version "' + last.name + '".') : null,
      formsBtn ? btn('Self-review forms', dlgForms, '', 'mail', { title: 'Every executive in one list: the Word file, the link of the form, and how far the self-review is.', data: { fmlist: '1' } }) : null,
      M.canEditScores(S) && linked ? [btn('Add the replies', function () { var f = $('#repliesfile'); if (f) f.click(); }, '', 'upload', { title: 'Open the results workbooks of the forms, one or several at once. In each form: Responses, then "Open results in Excel".', data: { addreply: '1' } }),
        h('input', { id: 'repliesfile', type: 'file', multiple: true, accept: '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', style: 'display:none', onchange: pickReplies })] : null,
      canNew ? btn('Add an executive', dlgNewForm, '', 'plus', { title: 'Add an executive and select the cascaded MBOs of that executive.', data: { newmbo: '1' } }) : null);

    var cols = [
      { h: 'Executive', cell: function (f) {       /* the name, with the position under it: long titles get the whole width */
        var p = f.second ? 'Second set of MBOs' + (f.position ? ', ' + f.position : '') : f.position;
        return h('td', null, h('div', { class: 't1 clip' }, f.label), p ? h('div', { class: 't2 clip', style: 'display:block', title: p }, p) : null);
      } },
      { w: 64, h: 'MBOs', cls: 'r', cell: function (f) { return h('td', { class: 'r num' }, f.items.length); } },
      { w: 112, h: 'Weight total', cls: 'r', tip: TIPS.weight, cell: function (f) {
        var t = M.formTotal(S, f.id), ok = t === 100;
        return h('td', { class: 'r' }, h('span', { class: 'wt num ' + (ok ? 'ok' : 'off') }, M.pct(t), icon(ok ? 'check' : 'alert')));
      } },
      { w: 84, h: 'Adjusted', cls: 'r', tip: TIPS.flags, cell: function (f) {
        var n = M.formFlags(S, f.id).length;
        return h('td', { class: 'r num' }, n ? h('span', { class: 'chip line', title: M.formFlags(S, f.id).slice(0, 4).map(function (it) { var g = S.goals[it.goalId]; return M.goalCode(g) + ': ' + M.pct(M.weightOf(S, f, it)) + ', standard ' + M.pct(M.regionDefault(S, f, g)); }).join('. ') + (n > 4 ? '. And ' + (n - 4) + ' more.' : '.') }, icon('adjust'), n) : h('span', { class: 'dim' }, '–'));
      } },
      { w: 184, h: 'Level mix', tip: TIPS.mix, opt: 2, cell: function (f) {
        var m = M.formMix(S, f.id);
        return h('td', null, h('div', { class: 'mixcell' }, mixBar(m, M.formTotal(S, f.id), 'omix|' + f.id), h('span', { class: 'nums' }, M.fmt(m.cascaded) + ' / ' + M.fmt(m.shared) + ' / ' + M.fmt(m.individual))));
      } }
    ];
    if (S.meta.phase === 'locked' || S.meta.phase === 'scoring') {      /* the self-review: who was sent the file, whose reply is in */
      cols.push({ w: 148, h: 'Self-review', opt: 3,      /* gives way last: after Last change, then Level mix */ tip: 'The form an executive fills in for the self-evaluation: link sent, or reply received.', cell: function (f) {
        return h('td', null, f.selfReply ? h('span', { class: 'chip green', title: 'Reply accepted by ' + f.selfReply.who + ', ' + M.fmtDateTime(f.selfReply.t) + '. ' + M.selfAnswered(f).done + ' of ' + f.items.length + ' MBOs have a result or a comment of the executive.' }, icon('check'), 'Received ' + M.fmtShort(f.selfReply.t) + (M.selfAnswered(f).done < f.items.length ? ' · ' + M.selfAnswered(f).done + '/' + f.items.length : ''))
          : M.formStale(S, f.id) ? h('span', { class: 'chip amber', title: 'The MBOs of ' + f.label + ' changed after the form was made. Open ' + f.label + ' and click "Self-review".' }, 'Form out of date')
            : f.selfSent ? h('span', { class: 'chip line', title: 'Link copied by ' + f.selfSent.who + ', ' + M.fmtDateTime(f.selfSent.t) + '. No reply yet.' }, icon('mail'), 'Sent ' + M.fmtShort(f.selfSent.t))
            : M.formLink(S, f.id) ? h('span', { class: 'chip line', title: 'The form of ' + f.label + ' is connected. The email with the link was not copied yet.' }, 'Form ready')
            : h('span', { class: 'dim', title: f.items.length ? 'No form yet. Open ' + f.label + ' and click "Self-review".' : null }, '–'));
      } });
    }
    if (scoring) {
      [['self', 'Self-evaluation'], ['final', 'President final']].forEach(function (s) {
        cols.push({ w: 124, h: s[1], cls: 'r', score: true, cell: function (f) {
          var fs = M.formScore(S, f.id, s[0]);
          return h('td', { class: 'r num' }, fs.complete ? h('span', { class: 't1' }, M.fmt(fs.score)) : h('span', { class: 'dim', title: fs.done + ' of ' + fs.of + ' MBOs scored. A score shows when every MBO is scored.' }, fs.done + ' of ' + fs.of + (tightScore ? '' : ' scored')));
        } });
      });
    } else {
      cols.push({ w: 150, h: 'Status', tip: TIPS.status, cell: function (f) {
        var ok = M.formTotal(S, f.id) === 100;
        return h('td', null, f.agreed ? h('span', { class: 'chip green', title: 'Marked by ' + f.agreed.who + ', ' + M.fmtDateTime(f.agreed.t) }, icon('check'), 'Agreed ' + M.fmtShort(f.agreed.t))
          : !ok ? h('span', { class: 'chip red' }, 'Not at 100%')
            : draft && f.agreedWas ? h('span', { class: 'chip line', title: 'Agreed on ' + M.fmtDate(f.agreedWas.t) + '. A change after that took the mark away. The change log of ' + f.label + ' shows the change.' }, 'No longer agreed')
            : h('span', { class: 'chip' }, draft ? 'In progress' : 'Not yet agreed'));
      } });
      cols.push({ w: 128, h: 'Last change', opt: 1, cell: function (f) { var l = M.lastChange(S, f.id); return h('td', { class: 'dim clip' }, l ? l.who + ', ' + M.fmtShort(l.t) : ''); } });
    }
    cols.push({ w: 34, h: '', cell: function () { return h('td', { class: 'c rowgo' }, icon('right')); } });
    /* the table fits its room: Last change goes first, then Level mix, then Self-review */
    function need() { var w = 250; cols.forEach(function (c) { if (typeof c.w === 'number') w += c.w; }); return w * (ui.view.mode === 'data' ? 1.16 : 1); }
    var room = mainW() - (winW() <= 1420 ? 40 : 64) - 2;
    [1, 2, 3].forEach(function (o) { if (need() > room) cols = cols.filter(function (c) { return c.opt !== o; }); });
    var tightScore = false;
    if (need() > room) { tightScore = true; cols.forEach(function (c) { if (c.score) c.w = 96; }); }      /* the smallest window: "8 of 10" for "8 of 10 scored" */
    var minW = Math.round(need() / (ui.view.mode === 'data' ? 1.16 : 1));
    var rows = [];
    formsByRegion('', keep).forEach(function (g) {
      rows.push({ group: g.region.group, count: g.forms.length > 1 ? String(g.forms.length) : '' });
      g.forms.forEach(function (f) { rows.push({ d: f, k: f.id, cls: 'click', onclick: function () { go({ name: 'form', formId: f.id }); } }); });
    });

    return h('div', { class: 'page' },
      h('div', { class: 'head' }, h('div', { class: 'grow' }, h('h1', null, 'Overview'),
        h('p', { class: 'lede' }, 'Every executive and the status of the MBOs. Click a name to open the MBOs of that executive.'))),
      stats, note || h('div', { style: 'height:14px' }), toolbar,
      grid(cols, rows, { min: minW, empty: 'No executive matches this filter.' }));
  }

  /* ---------- one MBO ---------- */

  function viewForm(form) {
    var total = M.formTotal(S, form.id), ok = total === 100, mix = M.formMix(S, form.id), plan = M.canEditPlan(S);
    var scoring = isScoring(), canScore = M.canEditScores(S), forecast = M.showsForecast(S), meet = !!ui.meeting;
    var region = M.regionOf(form.region), at = S.formOrder.indexOf(form.id), flags = M.formFlags(S, form.id).length;
    var sets = M.SCORE_SETS.filter(function (s) { return !(meet && s.priv); });
    var compact = !!ui.panel && mainW() < 1080;

    var words = form.name.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/ +/);
    var num = (form.name.match(/\d+/) || [(words.length > 1 ? words[0].charAt(0) + words[words.length - 1].charAt(0) : words[0].slice(0, 2)).toUpperCase()])[0];
    var head = h('div', { class: 'head' },
      h('span', { class: 'idbadge num', 'aria-hidden': 'true' }, num),
      h('div', { class: 'grow' },
        meet ? h('div', { class: 'eyebrow' }, 'Year ' + S.meta.year, h('span', { class: 'sep' }, '/'), region.region)
          : h('div', { class: 'eyebrow' }, linkbtn('Overview', function () { go({ name: 'overview' }); }), h('span', { class: 'sep' }, '/'), region.group),
        h('div', { class: 'h1row' },
          meet ? null : h('span', { class: 'head-actions pager' },      /* before the name: in one place for every executive, so "next" is clicked again without aiming again */
            h('button', { class: 'iconbtn', type: 'button', title: 'Previous executive', 'aria-label': 'Previous executive', disabled: at === 0, data: { fk: 'prevex' }, onclick: function () { go({ name: 'form', formId: S.formOrder[at - 1] }); } }, icon('left')),
            h('button', { class: 'iconbtn', type: 'button', title: 'Next executive', 'aria-label': 'Next executive', disabled: at === S.formOrder.length - 1, data: { fk: 'nextex' }, onclick: function () { go({ name: 'form', formId: S.formOrder[at + 1] }); } }, icon('right'))),
          h('h1', null, form.label),
          meet ? null : h('span', { class: 'head-actions' },
            h('button', { class: 'iconbtn', type: 'button', title: 'See every change to these MBOs', 'aria-label': 'See every change to these MBOs', data: { sheetlog: '1' }, onclick: function () { showChanges('', form.id); } }, icon('history')),
            plan ? h('button', { class: 'iconbtn', type: 'button', title: 'Change the name or the position', 'aria-label': 'Change the name or the position', data: { editmbo: '1' }, onclick: function () { dlgEditForm(form); } }, icon('edit')) : null,
            plan && form.region === 'NA' ? h('button', { class: 'iconbtn', type: 'button', title: 'Delete this executive', 'aria-label': 'Delete this executive', data: { delmbo: '1' },
              onclick: function () { dlgDeleteForm(form); } }, icon('trash')) : null)),
        h('div', { class: 'head-meta' },
          h('span', null, form.position ? [b(form.position), form.position.indexOf(region.region) < 0 ? '  ·  ' + region.region : ''] : region.region)),
        h('div', { class: 'head-chips' },
          form.second ? h('span', { class: 'chip line', title: form.name + ' has more than one set of MBOs.' }, 'Second set of MBOs') : null,
          form.agreed ? mv(h('span', { class: 'chip green', title: 'Marked by ' + form.agreed.who + ', ' + M.fmtDateTime(form.agreed.t) }, icon('check'), 'Agreed with the executive, ' + M.fmtShort(form.agreed.t)), 'mark', 'agreedchip|' + form.id, 1) : null,
          flags && !meet ? h('span', { class: 'chip line', title: TIPS.flags }, icon('adjust'), plural(flags, 'adjusted weight')) : null,
          meet || S.meta.phase === 'draft' ? null : form.selfReply ? h('span', { class: 'chip green', title: 'The self-review of ' + form.label + ' was accepted by ' + form.selfReply.who + ', ' + M.fmtDateTime(form.selfReply.t) + '.' }, icon('check'), 'Self-review received ' + M.fmtShort(form.selfReply.t) + (M.selfAnswered(form).done < form.items.length ? ' · ' + M.selfAnswered(form).done + ' of ' + form.items.length + ' MBOs' : ''))
            : M.formStale(S, form.id) ? h('span', { class: 'chip amber', title: 'The MBOs of ' + form.label + ' changed after the form was made. Click "Self-review".' }, 'Form out of date')
            : form.selfSent ? h('span', { class: 'chip line', title: 'The link was copied by ' + form.selfSent.who + ', ' + M.fmtDateTime(form.selfSent.t) + '. No reply yet.' }, icon('mail'), 'Self-review sent ' + M.fmtShort(form.selfSent.t)) : null,
          !form.agreed && plan && ok ? h('span', { class: 'chip' }, 'Not yet agreed') : null)),
      h('div', { class: 'total ' + (ok ? 'ok' : 'off') },
        h('div', { class: 'k' }, 'Weight total'),
        h('div', { class: 'vs' }, mv(h('div', { class: 's' }, icon(ok ? 'check' : 'alert'), ok ? 'Adds up to 100%' : !form.items.length ? 'No MBOs yet' : (total < 100 ? M.pct(M.round2(100 - total)) + ' under 100%' : M.pct(M.round2(total - 100)) + ' over 100%')), 'mark', 'totalok|' + form.id, ok ? 1 : 0),
          mv(h('div', { class: 'v' }, M.pct(total)), 'pct', 'total|' + form.id, M.round2(total))),
        mixBar(mix, total, 'mix|' + form.id, true),
        h('div', { class: 'mixkey num' }, 'Cascaded ' + M.pct(mix.cascaded) + '  ·  Shared ' + M.pct(mix.shared) + '  ·  Individual ' + M.pct(mix.individual))));

    var toolbar = meet ? null : h('div', { class: 'toolbar' },
      compact ? null : h('span', { class: 'dim hint', style: 'font-size:12.5px' }, !form.items.length ? (plan ? 'Use "Add an MBO" to select MBOs from the master list, or to create an individual MBO.' : 'This executive has no MBOs.') : plan ? (mainW() >= 1180 ? 'Click a number to change it. A target is the same for every executive who has the MBO. Click a row to see the full MBO.' : 'Click a number to change it. A target is the same for every executive who has the MBO.') : 'Click a row to see the full MBO.'),
      h('span', { class: 'grow' }),
      (S.meta.phase === 'locked' || S.meta.phase === 'scoring') && !S.viewOnly && form.items.length ? btn('Self-review', function () { dlgSelfReview(form); }, '', 'mail',
        { title: M.formLink(S, form.id) ? 'Copy the email with the link to the form of ' + form.label + '.' : 'Make the form of ' + form.label + ' in Microsoft Forms: four short steps.', data: { selfreview: '1' } }) : null,
      btn('Meeting view', function () { startMeeting(form.id); }, '', 'meet', { title: 'Show only the MBOs of this executive, large, for the meeting. Nothing private is on screen.', data: { meet: '1' } }),
      plan ? (form.agreed ? mv(btn('Agreed', function () { toggleAgreed(form.id); }, 'on', 'check', { title: 'Agreed with the executive. Click to remove the mark.', data: { agree: '1' } }), 'mark', 'agree|' + form.id, 1)
        : mv(btn('Mark as agreed', function () { toggleAgreed(form.id); }, '', 'check', { class: ok ? 'btn' : 'btn off', 'aria-disabled': ok ? null : 'true', title: ok ? 'Mark these MBOs as agreed with the executive.' : null, 'data-tip': ok ? null : 'Available when these MBOs add up to 100%.', data: { agree: '1' } }), 'mark', 'agree|' + form.id, 0)) : null,
      plan ? btn('Add an MBO', function () { dlgAddGoal(form); }, '', 'plus', { data: { add: '1' } }) : null,
      null);

    function numTd(g, field, cls) {
      var n = M.carriers(S, g.id).length, plain = M.TARGET_FIELDS.indexOf(field) >= 0, locked = meet && plain && n > 1;
      return h('td', { class: 'r ed ' + (cls || '') }, cell('g|' + g.id + '|' + field, g[field],
        { can: M.canEditField(S, field) && !locked, num: true, free: !!M.FIELDS[field].free, label: M.FIELDS[field].label,
          title: plain && n > 1 ? 'Used by ' + n + ' executives. A change here applies to all of them.' : 'Click to change.',
          roTitle: locked ? 'Used by ' + n + ' executives. Change this number in the master list, after the meeting.' : null,
          commit: function (v) { changeGoal(g.id, field, v); } }));
    }
    var maxW = 5;
    form.items.forEach(function (it) { maxW = Math.max(maxW, M.weightOf(S, form, it)); });
    function weightTd(it) {
      var g = S.goals[it.goalId], w = M.weightOf(S, form, it), flagged = M.isFlagged(S, form, it), d = M.regionDefault(S, form, g);
      return h('td', { class: 'r ed t1' },
        cell('w|' + g.id, w, { can: plan, num: true, pct: true, label: 'Weight', title: 'Click to change. This weight is for ' + form.label + ' only.', commit: function (v) { changeWeight(form.id, g.id, v); } }),
        scoring ? null : h('div', { class: 'wbar', 'aria-hidden': 'true' }, mv(h('i', { style: 'width:' + M.round2(Math.min(100, w / maxW * 100)) + '%' }), 'w', 'wbar|' + form.id + '|' + g.id, M.round2(Math.min(100, w / maxW * 100)))),
        flagged && !meet ? h('div', { class: 'flagline', title: 'This weight is adjusted for this executive. The standard weight for this MBO is ' + M.pct(d) + '.' }, icon('adjust'), 'Standard ' + M.pct(d)) : null);
    }

    /* The table always fits the room there is. When room is short it gives up its least needed columns, one step at a time. */
    function build(step) {
    var fold = scoring || step >= 1;       /* the strategic initiative moves above the objective */
    var noKpi = scoring ? step >= 1 : step >= 2, noPrior = step >= 2, noFc = scoring ? step >= 2 : step >= 3, totalsOnly = scoring && step >= 3;
    var targetOnly = step >= 4;      /* the last step, with the MBO panel open: the panel shows threshold and cap, the table keeps the target */
    /* what this step leaves out, by name: said under the table, so a smaller window is never a silent loss */
    left = [];
    if (step >= 1 && !scoring) left.push('Definition of success');
    if (noKpi) left.push('KPI');
    if (noPrior && !scoring) left.push((S.meta.year - 1) + ' actual');
    if (targetOnly && !scoring) left.push('Threshold', 'Cap');
    if (targetOnly && scoring) left.push('Threshold, target and cap');
    if (forecast && noFc) left.push('Forecast');
    if (totalsOnly) left.push('Impact and Mgmt');
    var cols = [{ w: 38, h: 'No.', cls: 'c', cell: function (it, n) { return h('td', { class: 'c dim num' }, n + 1); } }];

    if (!fold) cols.push({ w: ui.printing ? '12%' : '14%', h: 'Strategic initiative', cell: function (it) { return h('td', null, h('div', { class: 'two' }, S.goals[it.goalId].initiative)); } });
    cols.push({ h: fold ? 'Objective' : 'Objective and definition of success', cell: function (it) {
      var g = S.goals[it.goalId];
      return h('td', null, fold ? h('div', { class: 't0' }, g.initiative) : null, h('div', { class: 't1' + (fold ? ' clip' : '') }, g.title), fold ? null : h('div', { class: 't2' }, g.successNow));
    }, foot: function () { return h('td', { class: 'r' }, 'Total'); } });
    cols.push({ w: scoring ? 74 : ui.printing ? 60 : 104, h: 'Weight', cls: 'r', tip: TIPS.weight, cell: weightTd, foot: function () { return h('td', { class: 'r num', style: 'padding-right:17px;color:' + (ok ? 'var(--green)' : 'var(--red)') }, M.pct(total)); } });
    if (!noKpi) cols.push({ w: scoring ? 92 : ui.printing ? '7%' : '9%', h: 'KPI', cell: function (it) { return h('td', { class: 'clip', title: S.goals[it.goalId].kpi }, S.goals[it.goalId].kpi); },
      foot: function () { return h('td', { class: 'dim', style: 'font-weight:400;white-space:nowrap;overflow:visible' }, plural(form.items.length, 'MBO')); } });
    if (!scoring) {
      if (!noPrior) cols.push({ w: ui.printing ? 62 : 78, h: (S.meta.year - 1) + ' actual', cls: 'r', tip: TIPS.prior, cell: function (it) { return numTd(S.goals[it.goalId], 'prior'); } });
      if (!targetOnly) cols.push({ w: ui.printing ? 74 : 92, grp: 'Target', h: 'Threshold (90)', cls: 'r', tip: TIPS.threshold, cell: function (it) { return numTd(S.goals[it.goalId], 'threshold', 'g0'); } });
      cols.push({ w: ui.printing ? 62 : 78, grp: targetOnly ? null : 'Target', h: 'Target (100)', cls: 'r', tip: TIPS.target, g0: targetOnly, cell: function (it) { return numTd(S.goals[it.goalId], 'target', targetOnly ? 'g0 t1' : 't1'); } });
      if (!targetOnly) cols.push({ w: ui.printing ? 62 : 78, grp: 'Target', h: 'Cap (120)', cls: 'r', tip: TIPS.cap, cell: function (it) { return numTd(S.goals[it.goalId], 'cap'); } });
    } else {
      /* While scoring, the three results share one column. Wide enough for the longest of them at the size on screen (the meeting view is
         larger); a result in words gets a line of its own for each of the three, so none is cut to nothing. */
      if (!targetOnly) {
      var longest = 0;
      form.items.forEach(function (it) { var g = S.goals[it.goalId]; if ([g.threshold, g.target, g.cap].every(function (v) { return typeof v !== 'string'; })) longest = Math.max(longest, (M.fmt(g.threshold) + M.fmt(g.target) + M.fmt(g.cap)).length); });
      cols.push({ w: Math.max(140, Math.round((longest * 8.2 + 52) * (meet ? 1.12 : 1))), h: 'Threshold · Target · Cap', cls: 'r', cell: function (it) {
        var g = S.goals[it.goalId], said = 'Threshold: ' + (M.fmt(g.threshold) || '–') + '. Target: ' + (M.fmt(g.target) || '–') + '. Cap: ' + (M.fmt(g.cap) || '–') + '.';
        if ([g.threshold, g.target, g.cap].some(function (v) { return typeof v === 'string'; })) {
          return h('td', { class: 'r ttc3', title: said }, h('div', { class: 'dim clip' }, M.fmt(g.threshold) || '–'), h('div', { class: 't1 clip' }, M.fmt(g.target) || '–'), h('div', { class: 'dim clip' }, M.fmt(g.cap) || '–'));
        }
        return h('td', { class: 'r num', style: 'white-space:nowrap', title: said }, h('span', { class: 'dim' }, M.fmt(g.threshold) + ' · '), b(M.fmt(g.target)), h('span', { class: 'dim' }, ' · ' + M.fmt(g.cap)));
      } });
      }
    }
    if (forecast && !noFc) {
      cols.push({ w: scoring ? 56 : 62, grp: 'Forecast', h: 'FC10', cls: 'r', tip: TIPS.fc10, cell: function (it) { return numTd(S.goals[it.goalId], 'fc10', 'g0'); } });
      cols.push({ w: scoring ? 56 : 62, grp: 'Forecast', h: 'FC11', cls: 'r', tip: TIPS.fc11, cell: function (it) { return numTd(S.goals[it.goalId], 'fc11'); } });
      cols.push({ w: scoring ? 60 : 72, h: 'MyHR score', cls: 'r', g0: true, tip: TIPS.myhr, cell: function (it) { return numTd(S.goals[it.goalId], 'myhr', 'g0'); } });
    }
    if (scoring) {
      sets.forEach(function (s) {
        function totalTd(it) {
          var t = M.scoreTotal(S, it, s.id), self = M.scoreTotal(S, it, 'self');
          var differs = s.priv && t !== null && self !== null && t !== self;
          /* the self-evaluation holds the executive's own words too: a small mark in the corner says so, as a spreadsheet marks a place that has a note, and the hover text reads the result */
          var said = s.id === 'self' ? M.selfText(it, 'result') || M.selfText(it, 'comment') : '';
          return h('td', { class: 'r num t1' + (totalsOnly ? ' g0' : '') + (s.priv ? ' priv' : '') + (differs ? ' diff' : '') + (said ? ' said' : ''),
            title: differs ? 'Different from the self-evaluation (' + M.fmt(self) + ')' : said ? 'In the words of ' + form.name + ': ' + (M.selfText(it, 'result') || M.selfText(it, 'comment')) : null },
            t === null ? h('span', { class: 'dim' }, '–') : M.fmt(t),
            differs ? h('span', { class: 'delta' }, (t - self > 0 ? '+' : '−') + M.fmt(Math.abs(M.round2(t - self)))) : null);
        }
        function footTd() {
          var fs = M.formScore(S, form.id, s.id);
          return h('td', { class: 'r num over' + (s.priv ? ' priv' : ''), title: fs.complete ? 'Score of the executive = sum of weight × total' : 'The score of the executive shows when every MBO is scored.' },
            fs.complete ? M.fmt(fs.score) : h('span', { class: 'sofar' }, fs.done + ' of ' + fs.of));
        }
        if (totalsOnly) { cols.push({ w: 84, h: s.short, cls: 'r', priv: s.priv, g0: true, cell: totalTd, foot: footTd }); return; }
        ['impact', 'mgmt'].forEach(function (part, pi) {
          cols.push({ w: pi ? 46 : 54, grp: s.name, grpNote: s.note, priv: s.priv, h: pi ? 'Mgmt' : 'Impact', cls: 'r tight', tip: TIPS[part], cell: function (it) {
            var g = S.goals[it.goalId];
            return h('td', { class: 'r ed' + (pi === 0 ? ' g0' : '') + (s.priv ? ' priv' : '') },
              cell('s|' + g.id + '|' + s.id + '|' + part, (M.scoreOf(S, it, s.id) || {})[part], { can: canScore, num: true, label: s.name + ' ' + part,
                title: 'Click to change. This score is for ' + form.label + ' only.',
                commit: function (v) { changeScore(g.id, s.id, part, v, form.id); } }));
          } });
        });
        cols.push({ w: 64, grp: s.name, grpNote: s.note, priv: s.priv, h: 'Total', cls: 'r tight', cell: totalTd, foot: footTd });
      });
    }
    if (plan && !meet) cols.push({ w: 34, h: '', cell: function (it) {
      var g = S.goals[it.goalId];
      return h('td', { class: 'c', style: 'padding-left:0;padding-right:4px' }, h('button', { class: 'iconbtn rowx', type: 'button', title: 'Remove ' + M.goalCode(g) + ' from this executive. The MBO stays in the master list. Undo restores it.', style: 'margin:-4px 0',
        onclick: function (e) { e.stopPropagation(); removeFromForm(form.id, g.id); } }, icon('x')));
    } });

    return cols;
    }
    function need(cs) { var w = 0; cs.forEach(function (c) { w += typeof c.w === 'number' ? c.w : (c.w ? 110 : 230); }); return w * (ui.view.mode === 'data' ? 1.16 : 1); }
    var left = [];
    var room = mainW() - (winW() <= 1420 ? 40 : 64) - 2, cols = build(0);
    var last = ui.panel && !meet ? 4 : 3;      /* no sideways scrolling: where only the totals fit, the scores are typed in the MBO panel (decision 111) */
    for (var step = 1; step <= last && need(cols) > room; step++) cols = build(step);
    if (toolbar && left.length) {      /* said where it is seen at once, next to the table's buttons; the full sentence is under the table */
      var hint = toolbar.querySelector('.hint');
      if (hint) hint.remove();
      toolbar.insertBefore(h('span', { class: 'chip quiet', title: 'Not shown at this window size: ' + left.join(', ') + '. ' + (ui.panel ? 'The MBO panel shows them. Close the panel for more columns.' : 'Click a row to see them in the MBO panel.') },
        icon('eyeoff'), plural(left.length, 'column') + ' not shown'), toolbar.firstChild);
    }
    var rows = form.items.map(function (it, n) {
      var g = S.goals[it.goalId];
      return { d: it, n: n, k: g.id, cls: 'click lv-' + g.level + (ui.panel && ui.panel.goalId === g.id ? ' sel' : '') + (ui.flash === g.id ? ' flash' : ''),
        onclick: function () { openPanel(g.id, form.id); } };
    });
    var min = 0;
    cols.forEach(function (c) { min += typeof c.w === 'number' ? c.w : (c.w ? 110 : 230); });

    return h('div', { class: 'page' }, head, toolbar,
      grid(cols, rows, { min: min, foot: true, empty: 'No MBOs yet. Use "Add an MBO".' }),
      meet || ui.printing || !form.items.length ? null : leftOut(left, !!ui.panel));
  }

  /* ---------- side panel: one goal ---------- */

  function viewPanel() {
    if (!ui.panel || !S.goals[ui.panel.goalId]) return null;
    var g = S.goals[ui.panel.goalId], form = ui.panel.formId ? S.forms[ui.panel.formId] : null;
    var it = form ? M.findItem(form, g.id) : null;
    var car = M.carriers(S, g.id), plan = M.canEditPlan(S), meet = !!ui.meeting, scoring = isScoring();
    var many = car.length > 1, lockShared = meet && many;

    function field(f, kind, o) {
      o = o || {};
      var can = M.canEditField(S, f) && !o.off, val = g[f];
      var a = { id: 'pf-' + f, data: { fk: 'p|' + f }, disabled: !can, value: (val === null || val === undefined) ? '' : (kind === 'num' ? M.fmt(val) : String(val)),
        onchange: function (e) { changeGoal(g.id, f, e.target.value); } };
      if (kind === 'num') { a.type = 'text'; if (!M.FIELDS[f].free) a.inputmode = 'decimal'; a.class = typeof val === 'string' ? 'w' : 'n'; if (typeof val === 'string') a.title = val; a.onkeydown = function (e) { if (e.key === 'Enter') e.target.blur(); }; }
      if (kind === 'text') { a.type = 'text'; a.onkeydown = function (e) { if (e.key === 'Enter') e.target.blur(); }; }
      if (kind === 'area') a.rows = 3;
      return h('div', { class: 'field' }, h('label', { for: 'pf-' + f }, o.label || M.FIELDS[f].label), h(kind === 'area' ? 'textarea' : 'input', a));
    }

    /* A section of the panel that folds. The panel is long and a laptop is low: what is not needed now folds to its one-line heading,
       which still says the main fact (how many executives, how many changes). The choice is kept, also after the page is closed. */
    function sect(key, title, note, open0, kids) {
      var open = ui.fold[key] === undefined ? open0 : ui.fold[key];
      return h('div', { class: 'sect fold' + (open ? ' open' : '') },
        h('h3', null, h('button', { type: 'button', class: 'foldb', 'aria-expanded': String(open), title: open ? 'Hide this part.' : 'Show this part.', data: { fk: 'fold|' + key, fold: key },
          onclick: function () { ui.fold[key] = !open; try { localStorage.setItem(FOLD, JSON.stringify(ui.fold)); } catch (e) { /* this session only */ } render(); } }, icon('right'), h('span', null, title), note ? h('span', { class: 'n' }, note) : null)),
        open ? h('div', { class: 'foldin' }, kids) : null);
    }

    var onForm = null;
    if (form && it) {
      var w = M.weightOf(S, form, it), d = M.regionDefault(S, form, g), flagged = M.isFlagged(S, form, it);
      onForm = h('div', { class: 'box' }, h('h3', null, form.label + ' only'),
        h('div', { class: 'onform' },
          h('div', { class: 'field' }, h('label', { for: 'pf-weight' }, 'Weight'),
            h('input', { id: 'pf-weight', type: 'text', inputmode: 'decimal', disabled: !plan, value: M.pct(w), data: { fk: 'p|weight' },
              onkeydown: function (e) { if (e.key === 'Enter') e.target.blur(); },
              onchange: function (e) { changeWeight(form.id, g.id, e.target.value); } })),
          h('div', { class: 'txt' },
            d === null ? (plan ? 'An individual MBO. Type its weight here.' : 'An individual MBO.')
              : flagged && !meet ? ['Adjusted for this executive. The standard weight is ', b(M.pct(d)), '. ',
                plan ? fk(linkbtn('Use ' + M.pct(d), function () { changeWeight(form.id, g.id, d); }), 'p|use') : null]
                : flagged ? ['The weight set for this executive.'] : ['The standard weight, ', b(M.pct(d)), '.'])),
        plan ? h('div', { style: 'margin-top:10px;font-size:12.5px' }, (function () { var rm = fk(linkbtn('Remove this MBO from ' + form.label, function () { removeFromForm(form.id, g.id); }), 'p|remove'); rm.tabIndex = -1; return rm; })()) : null);      /* Tab goes from the weight to the target, not onto a link that removes (in Data mode the row has a button for it) */
    }

    var agreedF = M.agreedWith(S, g.id), agreedN = agreedF.length;
    var t = g.target, lo = g.threshold, hi = g.cap, scale = null, order = null;
    if (typeof t === 'number' && typeof lo === 'number' && typeof hi === 'number') {      /* the little scale is for three numbers only */
      if (hi !== lo && !M.outOfOrder(g)) {
        var pos = function (v) { return 8 + (v - lo) / (hi - lo) * 84; };
        scale = h('div', { class: 'scale', 'aria-hidden': 'true' },
          h('i', { style: 'left:' + pos(lo) + '%' }), h('span', { style: 'left:' + pos(lo) + '%' }, M.fmt(lo)),
          h('i', { class: 't', style: 'left:' + pos(t) + '%' }), h('span', { class: 't', style: 'left:' + pos(t) + '%' }, M.fmt(t)),
          h('i', { style: 'left:' + pos(hi) + '%' }), h('span', { style: 'left:' + pos(hi) + '%' }, M.fmt(hi)));
      } else if (M.outOfOrder(g)) order = h('div', { class: 'help warn' }, 'Check the order. Threshold, target and cap go up when more is better, and go down when less is better.');
    }
    var targetBox = h('div', { class: 'box' + (many ? ' shared' : '') },
      h('h3', null, many ? [icon('share'), 'Every executive with this MBO: ' + car.length] : 'Target'),
      /* three numbers sit side by side. When one of them is a description in words, each gets a full line */
      h('div', { class: [g.threshold, g.target, g.cap].some(function (v) { return typeof v === 'string'; }) ? 'cols1' : 'cols3' }, field('threshold', 'num', { off: lockShared }), field('target', 'num', { off: lockShared }), field('cap', 'num', { off: lockShared })),
      scale, order,
      h('div', { class: 'help' }, lockShared ? 'Used by ' + car.length + ' executives. Change the target in the master list, after the meeting.'
        : !plan && !S.viewOnly ? (S.meta.phase === 'closed' ? S.meta.year + ' is closed. The year is for reading only.' : 'Targets and weights are locked. They can be changed again after the year is moved back to Draft.')
        : many && plan ? 'A change here applies to all ' + car.length + ' executives. Each is a number, or a few words for the result ("3 sites").' : 'Each is a number, or a few words for the result ("3 sites").'),
      plan && !meet && agreedN ? h('div', { class: 'help agreednote' }, icon('alert'), h('span', null, 'A change to the threshold, target or cap removes the mark "agreed" of ' + (agreedN === 1 ? agreedF[0].label : agreedN + ' executives') + '.')) : null);

    var showAll = ui.carryAll || car.length <= 8, list = showAll ? car : car.slice(0, 6);
    /* from an executive's page the question is this executive, so the list of the others starts folded; from the lists it starts open */
    var carry = meet ? null : sect('used', 'Used by', ex(car.length), !form || car.length <= 1, [
      car.length ? h('div', { class: 'carry' },
        list.map(function (c, i) {
          return h('button', { class: 'carry-row' + (form && c.form.id === form.id ? ' here' : '') + (ui.flash === g.id ? ' flash' : ''), type: 'button',
            style: ui.flash === g.id ? 'animation-delay:' + Math.min(i * 30, 600) + 'ms' : null,
            title: 'Open ' + c.form.label, onclick: function () { ui.panel = { goalId: g.id, formId: c.form.id }; go({ name: 'form', formId: c.form.id }, true); } },
            h('span', { class: 'reg' }, M.regionOf(c.form.region).short), h('span', { class: 'nm clip' }, c.form.label),
            scoring ? (function () { var f = M.scoreTotal(S, c.item, 'final'); return h('span', { class: 'tg', title: f === null ? 'No President final score yet.' : 'President final score: ' + M.fmt(f) + '.' }, 'Final ', f === null ? '–' : b(M.fmt(f))); })() : null,
            h('span', { class: 'w', title: M.isFlagged(S, c.form, c.item) ? 'Adjusted for this executive.' : null }, M.isFlagged(S, c.form, c.item) ? icon('adjust') : null, M.pct(c.weight)));
        }),
        showAll ? null : h('div', { class: 'carry-more' }, linkbtn('Show all ' + car.length + ' executives', function () { ui.carryAll = true; render(); })))
        : h('div', { class: 'dim', style: 'font-size:13px' }, 'No executive has this MBO yet.',
          plan ? h('div', { style: 'margin-top:8px' }, h('button', { class: 'linkbtn', type: 'button', style: 'color:var(--red)', data: { del: '1' }, onclick: function () { deleteGoal(g.id); } }, 'Delete this MBO from the master list')) : null),
      plan && !meet && (g.level !== 'individual' || !car.length) ? h('div', { style: 'margin-top:10px' }, btn(g.level === 'individual' ? 'Select the executive' : 'Select the executives', function () { dlgCarriers(g.id); }, '', 'share', { title: g.level === 'individual' ? 'Select the executive that has this MBO.' : 'Select which executives have this MBO.', data: { carriers: '1' } })) : null,
      car.length && plan && !meet ? h('div', { class: 'help', style: 'margin-top:8px' }, 'An MBO can be deleted from the master list when no executive has it.') : null]);

    var recent = S.log.filter(function (e) { return e.goalId === g.id && !(meet && (e.priv || (e.formId && e.formId !== ui.meeting))); }).slice(-4).reverse();

    var forecastSect = M.showsForecast(S) ? sect('fc', 'Forecast', null, true,
      h('div', { class: 'cols3' }, field('fc10', 'num', { label: 'FC10' }), field('fc11', 'num', { label: 'FC11' }), field('myhr', 'num', { label: 'MyHR score' }))) : null;

    var scoreSect = null;
    if (scoring) {
      var line = form ? M.findItem(form, g.id) : null, canScore = M.canEditScores(S);
      /* The scores of this executive for this MBO, typed here as well as in the table: with the panel open the table has room for the
         totals only. Opened from a list, no executive is chosen: "Used by" then shows the President final score of each. */
      scoreSect = sect('scores', 'Scores', line ? 'of ' + form.label : 'one for each executive', true, [
        line ? h('div', { class: 'pscores' },
          h('div', { class: 'ph' }, h('span', null, ''), h('span', null, 'Impact'), h('span', null, 'Mgmt'), h('span', null, 'Total')),
          M.SCORE_SETS.filter(function (s) { return !(meet && s.priv); }).map(function (s) {
            var two = M.scoreOf(S, line, s.id) || {}, tot = M.scoreTotal(S, line, s.id);
            function inp(part) {
              return h('input', { type: 'text', inputmode: 'decimal', id: 'ps-' + s.id + '-' + part, disabled: !canScore, value: two[part] === null || two[part] === undefined ? '' : M.fmt(two[part]),
                'aria-label': s.name + ', ' + (part === 'impact' ? 'Impact' : 'Mgmt') + ', for ' + form.label, data: { fk: 'ps|' + s.id + '|' + part },
                onkeydown: function (e) { if (e.key === 'Enter') e.target.blur(); },
                onchange: function (e) {
                  var v = M.parseNum(e.target.value);      /* as in the table: text becomes a number first; an empty field takes the score away */
                  if (v === undefined) { notNumber(); scheduleRender(); return; }
                  changeScore(g.id, s.id, part, v, form.id);
                } });
            }
            return h('div', { class: 'pr' + (s.priv ? ' priv' : '') },
              h('span', { class: 'nm' }, h('span', { class: 'clip' }, s.name), s.priv ? h('span', { class: 'chip mark', title: 'Never shown to an executive.', 'aria-label': 'Never shown to an executive' }, icon('eyeoff')) : null),
              inp('impact'), inp('mgmt'), h('span', { class: 'tot num' }, tot === null ? '–' : M.fmt(tot)));
          }))
          : null,
        line ? h('div', { class: 'selfwords' },
          h('div', { class: 'field' }, h('label', { for: 'ps-self-result' }, 'Result, in the words of ' + form.name),
            h('input', { id: 'ps-self-result', type: 'text', maxlength: M.SELF_TEXT.result.max, disabled: !canScore, value: M.selfText(line, 'result'), data: { fk: 'ps|self|result' },
              placeholder: canScore ? 'From the self-review, or typed here' : '', onkeydown: function (e) { if (e.key === 'Enter') e.target.blur(); },
              onchange: function (e) { changeSelfText(form.id, g.id, 'result', e.target.value); } })),
          h('div', { class: 'field' }, h('label', { for: 'ps-self-comment' }, 'Comment, in the words of ' + form.name),
            h('textarea', { id: 'ps-self-comment', rows: Math.min(8, Math.max(3, Math.ceil(M.selfText(line, 'comment').length / 48) + (M.selfText(line, 'comment').match(/\n/g) || []).length)),      /* a long comment is read without scrolling inside its box */ maxlength: M.SELF_TEXT.comment.max, disabled: !canScore, value: M.selfText(line, 'comment'), data: { fk: 'ps|self|comment' },
              onchange: function (e) { changeSelfText(form.id, g.id, 'comment', e.target.value); } })))
          : h('div', { class: 'help', style: 'margin-top:0' }, 'Each executive is scored for their own part in this MBO. "Used by" shows the President final score of each executive. Open an executive to type scores.'),
        h('div', { style: 'height:12px' }), field('scoreRationale', 'area')]);
    }
    var miles = [g.milestonesNow, g.milestonesLong].filter(function (v) { return v && String(v).trim(); }).length;

    return h('aside', { id: 'panel', class: ui.animPanel ? 'in' : (motion.panelGoal && motion.panelGoal !== g.id ? 'swap' : null), 'aria-label': 'MBO details' },
      h('div', { class: 'p-head' },
        h('div', { class: 'p-top' }, h('span', { class: 'p-code' }, M.goalCode(g)), levelChip(g.level), h('span', { class: 'grow' }),
          h('button', { class: 'iconbtn', type: 'button', title: 'Close (Esc)', data: { closepanel: '1' }, onclick: closePanel }, icon('x'))),
        h('input', { class: 'p-title', type: 'text', value: g.title, disabled: !M.canEditField(S, 'title') || lockShared, 'aria-label': 'Objective', data: { fk: 'p|title' },
          onkeydown: function (e) { if (e.key === 'Enter') e.target.blur(); }, onchange: function (e) { changeGoal(g.id, 'title', e.target.value); } })),
      h('div', { class: 'p-body', id: 'p-body' },
        onForm, targetBox, carry, forecastSect, scoreSect,
        sect('mbo', 'MBO', many ? 'the same for every executive who has it' : null, true, [
          h('div', { class: 'cols2' }, field('kpi', 'text', { off: lockShared }), field('prior', 'num', { off: lockShared })),
          field('rationale', 'area', { off: lockShared }),
          field('initiative', 'text', { off: lockShared }),
          meet ? null : h('div', { class: 'field' }, h('label', { for: 'pf-level' }, 'Level'),
            h('select', { id: 'pf-level', disabled: !M.canEditField(S, 'level'), data: { fk: 'p|level' }, onchange: function (e) { changeGoal(g.id, 'level', e.target.value); } },
              M.LEVEL_ORDER.map(function (l) { return h('option', { value: l, selected: g.level === l }, M.LEVELS[l].long); }))),
          g.level === 'cascaded' && !meet ? field('theme', 'text') : null,
          field('successNow', 'area', { off: lockShared }), field('successLong', 'area', { off: lockShared })]),
        sect('miles', 'Milestones', miles ? 'not part of the score' : 'none yet · not part of the score', miles > 0, [
          field('milestonesNow', 'area', { off: lockShared }), field('milestonesLong', 'area', { off: lockShared })]),
        sect('log', 'Latest changes', null, true, [
          recent.length ? h('div', { class: 'mini-log' }, recent.map(function (e) {
            return h('div', { class: 'row' }, h('div', null, e.field + ': ', changeText(e)), h('div', { class: 'meta' }, e.who + ', ' + M.fmtDateTime(e.t)));
          })) : h('div', { class: 'dim', style: 'font-size:13px' }, 'No changes since the MBO was created.'),
          recent.length && !meet ? h('div', { style: 'margin-top:8px;font-size:12.5px' }, h('button', { class: 'linkbtn', type: 'button', data: { mbolog: '1' }, onclick: function () { showChanges(M.goalCode(g)); } }, 'See every change to ' + M.goalCode(g))) : null])));
  }

  /* The line under a table that has given up columns for lack of room: it names them and says where they are. */
  function leftOut(names, panelOpen) {
    if (!names.length) return null;
    return h('div', { class: 'leftout' }, icon('eyeoff'), h('span', null, 'Not shown at this window size: ', b(names.join(', ')), '. ',
      panelOpen ? 'The MBO panel shows them. Close the panel for more columns.' : 'Click a row to see them in the MBO panel.'));
  }

  /* ---------- Master list ---------- */

  function viewMaster() {
    var plan = M.canEditPlan(S), compact = mainW() < (ui.panel ? 1080 : 1000);
    var counts = { all: S.goalOrder.length, cascaded: 0, shared: 0, individual: 0 };
    S.goalOrder.forEach(function (id) { counts[S.goals[id].level]++; });
    var q = ui.masterFind.trim().toLowerCase();
    var ids = M.sortedGoals(S).filter(function (id) {
      var g = S.goals[id];
      if (ui.masterLevel !== 'all' && g.level !== ui.masterLevel) return false;
      return !q || (M.goalLabel(g) + ' ' + g.initiative + ' ' + g.kpi).toLowerCase().indexOf(q) >= 0;
    });
    var toolbar = h('div', { class: 'toolbar' },
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Level', data: { flip: 'masterlevel' } }, ['all'].concat(M.LEVEL_ORDER).map(function (l) {
        return h('button', { type: 'button', class: ui.masterLevel === l ? 'on' : '', 'aria-pressed': String(ui.masterLevel === l), data: { fk: 'ml' + l }, onclick: function () { ui.masterLevel = l; render(); } },
          l === 'all' ? 'All' : M.LEVELS[l].name, h('span', { class: 'n' }, counts[l]));
      })),
      h('div', { class: 'find' }, icon('search'), findInput('masterFind', 'Find an MBO', ui.masterFind, function (v) { ui.masterFind = v; })),
      h('span', { class: 'grow' }),
      plan ? btn('Paste from Excel', dlgPaste, compact ? 'iconly' : '', 'paste', { title: 'Create several MBOs from rows copied in Excel.', data: { paste: '1' } }) : null,
      plan ? btn('Create an MBO', function () { newGoal(null); }, '', 'plus', { data: { add: '1' } }) : null);

    function numTd(g, field, cls) {
      var n = M.carriers(S, g.id).length;
      return h('td', { class: 'r ed ' + (cls || '') }, cell('g|' + g.id + '|' + field, g[field],
        { can: M.canEditField(S, field), num: true, free: !!M.FIELDS[field].free, label: M.FIELDS[field].label, title: n > 1 ? 'Used by ' + n + ' executives. A change here applies to all of them.' : 'Click to change.',
          commit: function (v) { changeGoal(g.id, field, v); } }));
    }
    var cols = [
      { w: 84, h: 'MBO', cell: function (g) { return h('td', { class: 'num t1', style: 'padding-left:14px;white-space:nowrap' }, M.goalCode(g)); } }
    ];
    if (!compact) cols.push({ w: 104, h: 'Level', cell: function (g) { return h('td', null, levelChip(g.level)); } });
    if (!compact) cols.push({ w: '20%', h: 'Strategic initiative', cell: function (g) { return h('td', { class: 'clip', title: g.initiative }, g.initiative); } });
    cols.push({ h: 'Objective', cell: function (g) { return h('td', null, h('div', { class: 't1 clip', title: g.title }, g.title)); } });
    if (!compact) cols.push({ w: '12%', h: 'KPI', cell: function (g) { return h('td', { class: 'clip', title: g.kpi }, g.kpi); } });
    var targetOnly = !!ui.panel && mainW() < 740;      /* the smallest window with the MBO panel open: the panel shows threshold and cap, the table keeps the target */
    if (!targetOnly) cols.push({ w: 92, grp: 'Target', h: 'Threshold (90)', cls: 'r', tip: TIPS.threshold, cell: function (g) { return numTd(g, 'threshold', 'g0'); } });
    cols.push({ w: 84, grp: targetOnly ? null : 'Target', h: 'Target (100)', cls: 'r', tip: TIPS.target, g0: targetOnly, cell: function (g) { return numTd(g, 'target', targetOnly ? 'g0 t1' : 't1'); } });
    if (!targetOnly) cols.push({ w: 84, grp: 'Target', h: 'Cap (120)', cls: 'r', tip: TIPS.cap, cell: function (g) { return numTd(g, 'cap'); } });
    cols.push({ w: 116, h: 'Used by', cls: 'r', g0: true, tip: TIPS.carried, cell: function (g) {
      var n = M.carriers(S, g.id).length, of = S.formOrder.length, some = g.level === 'cascaded' && n > 0 && n < of;      /* a cascaded MBO that is not with everyone says so */
      return h('td', { class: 'r num g0', title: some ? nameList(without(g.id), 'does', 'do') + ' not have this MBO.' : null }, n ? [b(String(n)), h('span', { class: 'dim' }, some ? ' of ' + of : n === 1 ? ' executive' : ' executives')] : h('span', { class: 'dim' }, 'None'));
    } });
    var rows = [], lastLevel = null;
    ids.forEach(function (id) {
      var g = S.goals[id];
      if (ui.masterLevel === 'all' && g.level !== lastLevel) {          /* one heading per group: cascaded, shared, individual */
        lastLevel = g.level;
        rows.push({ group: M.LEVELS[g.level].long, count: plural(ids.filter(function (x) { return S.goals[x].level === g.level; }).length, 'MBO') });
      }
      rows.push({ d: g, k: id, cls: 'click lv-' + g.level + (ui.panel && ui.panel.goalId === id ? ' sel' : '') + (ui.flash === id ? ' flash' : ''), onclick: function () { openPanel(id, null); } });
    });
    return h('div', { class: 'page' },
      h('div', { class: 'head' }, h('div', { class: 'grow' }, h('h1', null, 'Master list'),
        h('p', { class: 'lede' }, 'The master list holds each MBO one time. An executive has MBOs from this list, each with a weight. An MBO therefore has the same target for every executive.'))),
      toolbar, grid(cols, rows, { min: targetOnly ? 500 : compact ? 640 : 940, empty: 'No MBO matches.' }),
      ids.length ? leftOut((compact ? ['Level', 'Strategic initiative', 'KPI'] : []).concat(targetOnly ? ['Threshold', 'Cap'] : []), !!ui.panel) : null);
  }

  function newGoal(form, name) {
    name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 200);      /* the words typed in "Find an MBO" that found nothing: the name of the new MBO */
    var res = act('MBO created', function () {
      var r = M.addGoal(S, { title: name || 'New MBO', level: 'individual' });
      if (r && form) M.addGoalToForm(S, form.id, r.goal.id);
      return r;
    });
    if (!res) return;
    closeDialog();
    ui.masterLevel = 'all'; ui.masterFind = '';
    openPanel(res.goal.id, form ? form.id : null);
    var t = $('.p-title');
    if (t) { t.focus(); t.select(); }
    toast([b(M.goalCode(res.goal)), ' created', form ? [' and added to ', b(form.label), ' at 0%'] : '', name ? '.' : '. Give it a name.'], { ms: 6000, actions: [undoAction()] });
  }

  /* ---------- Cascade map ---------- */

  function cascadeData() {
    var themes = [], byTheme = {};
    S.goalOrder.forEach(function (id) {
      var g = S.goals[id];
      if (g.level !== 'cascaded') return;
      var t = g.theme || 'No CEO Strategic Objective';
      if (!byTheme[t]) { byTheme[t] = []; themes.push(t); }
      byTheme[t].push(g);
    });
    return { themes: themes, byTheme: byTheme };
  }

  /* The map: CEO -> CEO Strategic Objectives -> the cascaded MBOs (each with its key strategic initiative, where the objective is broken
     down into initiatives), then one column of standard weights for the President and one for the
     NA executives. Each MBO is one row from left to right, so a weight sits under the name of the sheet it is for. Drawn from the data. */
  function treeSvg(cd) {
    var all = [];
    cd.themes.forEach(function (t) { cd.byTheme[t].forEach(function (g) { all.push(g); }); });
    var rowH = 38, gap = 8, top = 46, n = Math.max(all.length, 1);
    var bodyH = n * (rowH + gap) - gap, mid = top + bodyH / 2, yTot = top + bodyH + 14, H = yTot + 40;
    /* With little room the map gives up its first column (the CEO), then narrows the others, so the two weight columns always fit. */
    var room = mainW() - (winW() <= 1420 ? 62 : 86), small = room < 900, tiny = room < 720;
    var xCeo = 8, wCeo = 92, xTh = small ? 8 : 142, wTh = 150, xIn = tiny ? 8 : xTh + wTh + 44, wIn = tiny ? 236 : small ? 250 : 300;
    var wW = tiny ? 124 : 150, wBar = wW - 80, xPr = xIn + wIn + 48, xEx = xPr + wW + 48, W = xEx + Math.max(wW, 158) + 8;
    function clip(s, max) { s = String(s); return s.length > max ? s.slice(0, max - 1) + '…' : s; }
    function twoLines(s, max) {      /* a name on at most two lines, broken between words */
      var words = String(s).split(' '), a = '', b = '';
      words.forEach(function (w) { if (!b && (a + ' ' + w).trim().length <= max) a = (a + ' ' + w).trim(); else b = (b + ' ' + w).trim(); });
      return [a || clip(s, max), a ? clip(b, max) : ''];
    }
    function curve(x1, y1, x2, y2) { var m = (x1 + x2) / 2; return '<path class="ln" d="M' + x1 + ' ' + y1 + ' C' + m + ' ' + y1 + ' ' + m + ' ' + y2 + ' ' + x2 + ' ' + y2 + '"/>'; }
    function known(w) { return w !== undefined && w !== null; }
    var pres = S.formOrder.map(function (id) { return S.forms[id]; }).filter(function (f) { return f.region === 'PRES'; })[0];
    var execForms = S.formOrder.filter(function (id) { return S.forms[id].region === 'NA'; }).length, people = {};
    S.formOrder.forEach(function (id) { if (S.forms[id].region === 'NA') people[S.forms[id].name] = true; });
    var sumP = 0, sumN = 0, maxW = 5;
    all.forEach(function (g) { sumP += g.regionWeights.PRES || 0; sumN += g.regionWeights.NA || 0; maxW = Math.max(maxW, g.regionWeights.PRES || 0, g.regionWeights.NA || 0); });
    /* one weight: the number, and a bar on the same scale in both columns */
    /* have / of: how many of them have this MBO. Said under the bar when it is not all of them, since a cascaded MBO does not go to
       every executive. A place nobody fills is drawn pale. */
    function weight(x, y, w, who, have, of, lack) {
      var yc = y + rowH / 2, part = of > 0 && have < of, none = of > 0 && have === 0;
      if (part && !none) yc -= 5;
      var note = none ? '<text class="sub" x="' + (x + 66) + '" y="' + (y + rowH / 2 + 4) + '">' + (of === 1 ? 'Not used' : 'Used by none') + '</text>'
        : part ? '<text class="sub part" x="' + (x + 66) + '" y="' + (yc + 15) + '">' + have + ' of ' + of + '</text>' : '';
      if (none) return '<g class="wc off"><title>' + (of === 1 ? 'The President does not have this MBO.' : 'No NA executive has this MBO.') + ' The standard weight is ' + (known(w) ? M.pct(w) : 'none') + '.</title>' +
        '<rect class="bg" x="' + x + '" y="' + y + '" width="' + wW + '" height="' + rowH + '" rx="5"/>' +
        '<text class="wt" x="' + (x + 52) + '" y="' + (y + rowH / 2 + 4.5) + '" text-anchor="end">' + (known(w) ? M.pct(w) : '–') + '</text>' + note + '</g>';
      return '<g class="wc"><title>Standard weight for ' + who + ': ' + (known(w) ? M.pct(w) : 'none') + (part ? '. ' + have + ' of ' + of + ' have this MBO' + (lack ? '. ' + lack : '') : '') + '</title>' +
        '<rect class="bg" x="' + x + '" y="' + y + '" width="' + wW + '" height="' + rowH + '" rx="5"/>' +
        '<text class="wt" x="' + (x + 52) + '" y="' + (yc + 4.5) + '" text-anchor="end">' + (known(w) ? M.pct(w) : '–') + '</text>' +
        '<rect class="trk" x="' + (x + 66) + '" y="' + (yc - 3) + '" width="' + wBar + '" height="6" rx="3"/>' +
        (known(w) && w > 0 ? '<rect class="bar" x="' + (x + 66) + '" y="' + (yc - 3) + '" width="' + Math.max(3, M.round2(w / maxW * wBar)) + '" height="6" rx="3"/>' : '') + note + '</g>';
    }
    var naForms = S.formOrder.map(function (id) { return S.forms[id]; }).filter(function (f) { return f.region === 'NA'; });

    if (!all.length) return '<p class="empty">No cascaded MBO yet. Create an MBO in the master list and set its level to Cascaded.</p>';
    var s = '<svg style="min-width:' + (tiny ? 500 : small ? 640 : 800) + 'px" viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="Cascade from the CEO Strategic Objectives to the President and the NA executives, with the standard weight of each MBO">';
    s += (small ? '' : '<text class="cap" x="' + xCeo + '" y="14">DOOSAN BOBCAT</text>') + (tiny ? '' : '<text class="cap" x="' + xTh + '" y="14">CEO STRATEGIC OBJECTIVES</text>') +
      '<text class="cap" x="' + xIn + '" y="14">CASCADED MBOs</text>' +
      '<text class="cap" x="' + xPr + '" y="14">WEIGHT: PRESIDENT</text><text class="nm" x="' + xPr + '" y="32">' + esc(clip(pres ? pres.label : 'President, North America', 24)) + '</text>' +
      '<text class="cap" x="' + xEx + '" y="14">WEIGHT: NA EXECUTIVES</text><text class="nm" x="' + xEx + '" y="32">' + plural(Object.keys(people).length, 'executive') + (execForms !== Object.keys(people).length ? ', ' + execForms + ' sets of MBOs' : '') + '</text>';
    var lines = '', nodes = '', rows = '', i = 0;
    cd.themes.forEach(function (t) {
      var gs = cd.byTheme[t], y0 = top + i * (rowH + gap), y1 = top + (i + gs.length) * (rowH + gap) - gap, ym = (y0 + y1) / 2;
      var loose = t === 'No CEO Strategic Objective', nm = twoLines(t, 19);      /* MBOs with no CEO Strategic Objective: shown, but no line comes from the CEO */
      if (!small && !loose) lines += curve(xCeo + wCeo, mid, xTh, ym);
      if (!tiny) nodes += '<g class="node th' + (loose ? ' loose' : '') + '"><rect x="' + xTh + '" y="' + (ym - 22) + '" width="' + wTh + '" height="44" rx="6"/>' +
        '<title>' + esc(t) + ': ' + plural(gs.length, 'MBO') + '</title>' +
        (nm[1] ? '<text class="nm" x="' + (xTh + 12) + '" y="' + (ym - 3) + '">' + esc(nm[0]) + '</text><text class="nm" x="' + (xTh + 12) + '" y="' + (ym + 13) + '">' + esc(nm[1]) + '</text>'
          : '<text class="nm" x="' + (xTh + 12) + '" y="' + (ym + 4.5) + '">' + esc(nm[0]) + '</text>') + '</g>';
      gs.forEach(function (g) {
        var y = top + i * (rowH + gap), yc = y + rowH / 2, wp = g.regionWeights.PRES, wn = g.regionWeights.NA;
        var under = tiny ? t : g.initiative, room = Math.round((wIn - 78) / 6.6);      /* the second line: the initiative, where there is one */
        var said = M.goalLabel(g) + (g.initiative ? ', ' + g.initiative : '') + '. Standard weight: President ' + (known(wp) ? M.pct(wp) : 'none') + ', executives ' + (known(wn) ? M.pct(wn) : 'none') + '. Used by ' + ex(M.carriers(S, g.id).length) + '.';
        rows += '<g class="row' + (ui.panel && ui.panel.goalId === g.id ? ' sel' : '') + (ui.flash === g.id ? ' flash' : '') + '" data-goal="' + g.id + '" tabindex="0" role="button" aria-label="' + esc(said) + ' Open the MBO.">' +
          (tiny ? '' : curve(xTh + wTh, ym, xIn, yc)) +
          '<path class="ln" d="M' + (xIn + wIn) + ' ' + yc + ' H' + xPr + '"/><path class="ln" d="M' + (xPr + wW) + ' ' + yc + ' H' + xEx + '"/>' +
          '<g class="node ini"><title>Open ' + esc(M.goalLabel(g)) + '</title><rect x="' + xIn + '" y="' + y + '" width="' + wIn + '" height="' + rowH + '" rx="5"/>' +
          '<text class="nm" x="' + (xIn + 12) + '" y="' + (under ? yc - 2 : yc + 4.5) + '">' + M.goalCode(g) + '<tspan class="ttl" dx="9">' + esc(clip(g.title, room)) + '</tspan></text>' +
          (under ? '<text class="sub" x="' + (xIn + 12) + '" y="' + (yc + 12) + '">' + esc(clip(under, Math.round(wIn / 6.4))) + '</text>' : '') + '</g>' +
          weight(xPr, y, wp, 'the President', pres && M.findItem(pres, g.id) ? 1 : 0, pres ? 1 : 0) +
          weight(xEx, y, wn, 'the NA executives', naForms.filter(function (f) { return !!M.findItem(f, g.id); }).length, naForms.length,
            (function () { var out = naForms.filter(function (f) { return !M.findItem(f, g.id); }); return out.length && out.length <= 3 ? esc(nameList(out, 'does', 'do')) + ' not have it' : ''; })()) + '</g>';
        i++;
      });
    });
    if (!small) nodes += '<g class="node ceo"><rect x="' + xCeo + '" y="' + (mid - 26) + '" width="' + wCeo + '" height="52" rx="6"/><text class="big" x="' + (xCeo + 12) + '" y="' + (mid - 2) + '">CEO</text><text class="sub" x="' + (xCeo + 12) + '" y="' + (mid + 14) + '">' + plural(cd.themes.filter(function (t) { return t !== 'No CEO Strategic Objective'; }).length, 'objective') + '</text></g>';
    /* the totals: how much of a sheet the cascaded MBOs fill */
    var tot = '<g><title>The standard weights of all ' + all.length + ' cascaded MBOs, added up. An executive with an adjusted weight, or without one of these MBOs, has a different total.</title>' +
      '<path class="rule" d="M' + xIn + ' ' + yTot + ' H' + (xEx + wW) + '"/>' +
      '<text class="sub" x="' + (xIn + wIn) + '" y="' + (yTot + 22) + '" text-anchor="end">' + (all.length > 1 ? 'All ' + all.length + ' cascaded MBOs, at the standard weight' : 'The cascaded MBO, at the standard weight') + '</text>' +
      '<text class="tot" x="' + (xPr + 52) + '" y="' + (yTot + 23) + '" text-anchor="end">' + M.pct(M.round2(sumP)) + '</text><text class="sub" x="' + (xPr + 66) + '" y="' + (yTot + 22) + '">of the total weight</text>' +
      '<text class="tot" x="' + (xEx + 52) + '" y="' + (yTot + 23) + '" text-anchor="end">' + M.pct(M.round2(sumN)) + '</text><text class="sub" x="' + (xEx + 66) + '" y="' + (yTot + 22) + '">of the total weight</text></g>';
    return s + lines + rows + nodes + tot + '</svg>';
  }

  function viewCascade() {
    var plan = M.canEditPlan(S), cd = cascadeData();
    var shared = S.goalOrder.map(function (id) { return S.goals[id]; }).filter(function (g) { return g.level === 'shared'; });
    function openNode(e) { var n = e.target.closest ? e.target.closest('[data-goal]') : null; if (n) openPanel(n.getAttribute('data-goal'), null); return !!n; }
    var tree = h('div', { class: 'card tree', onclick: openNode,
      onkeydown: function (e) { if ((e.key === 'Enter' || e.key === ' ') && openNode(e)) e.preventDefault(); } });
    tree.innerHTML = treeSvg(cd);

    var sums = {}, cascN = 0;
    cd.themes.forEach(function (t) { cascN += cd.byTheme[t].length; });
    var cols = [
      { w: 84, h: 'MBO', cell: function (g) { return h('td', { class: 'num t1', style: 'padding-left:14px;white-space:nowrap' }, M.goalCode(g)); } },
      { h: 'Objective and key strategic initiative', cell: function (g) { return h('td', null, h('div', { class: 't1 clip' }, g.title), g.initiative ? h('div', { class: 't2 clip', style: 'display:block' }, g.initiative) : null); },
        foot: function () { return h('td', { class: 'r' }, 'All ' + cascN + ' cascaded MBOs, at the standard weight'); } }
    ];
    M.REGIONS.forEach(function (r, i) {
      cols.push({ w: 132, grp: 'Standard weight', h: r.name, cls: 'r', tip: TIPS.std, cell: function (g) {
        var w = g.regionWeights[r.id];
        w = w === undefined ? null : w;
        return h('td', { class: 'r ed' + (i === 0 ? ' g0' : '') }, cell('rw|' + g.id + '|' + r.id, w,
          { can: plan, num: true, pct: true, label: 'Standard weight, ' + r.name, title: 'Click to change. Every executive who has the standard weight changes with it.', commit: function (v) { changeRegionWeight(g.id, r.id, v); } }));
      }, foot: function () { return h('td', { class: 'r num' + (i === 0 ? ' g0' : ''), style: 'padding-right:17px' }, M.pct(sums[r.id] || 0)); } });
    });
    cols.push({ w: 116, h: 'Used by', cls: 'r', g0: true, tip: TIPS.carried, cell: function (g) {
      var cs = M.carriers(S, g.id), n = cs.length, fl = cs.filter(function (c) { return M.isFlagged(S, c.form, c.item); }).length;
      var of = S.formOrder.length, some = g.level === 'cascaded' && n < of;      /* a cascaded MBO that is not with everyone says so */
      return h('td', { class: 'r num g0 dim', style: 'white-space:nowrap', title: some ? nameList(without(g.id), 'does', 'do') + ' not have this MBO. See "Who has each MBO".' : null }, b(n), some ? ' of ' + of : n === 1 ? ' executive' : ' executives',
        fl ? h('div', { class: 'flagline', style: 'padding-right:0', title: ex(fl, 'has', 'have') + ' an adjusted weight for this MBO.' }, icon('adjust'), fl + ' adjusted') : null);
    },
      foot: function () { return h('td', { class: 'g0 dim', style: 'font-weight:400;white-space:nowrap;overflow:visible;text-align:right' }, 'of the weight'); } });
    var rows = [];
    function push(g) {
      if (g.level === 'cascaded') M.REGIONS.forEach(function (r) { sums[r.id] = (sums[r.id] || 0) + (g.regionWeights[r.id] || 0); });      /* the sum an executive with every cascaded MBO has at the standard weights. Shared MBOs go to a few: their sum would be the weight of no executive */
      rows.push({ d: g, k: g.id, cls: 'click lv-' + g.level + (ui.panel && ui.panel.goalId === g.id ? ' sel' : '') + (ui.flash === g.id ? ' flash' : ''), onclick: function () { openPanel(g.id, null); } });
    }
    cd.themes.forEach(function (t) { rows.push({ group: t, count: plural(cd.byTheme[t].length, 'MBO') }); cd.byTheme[t].forEach(push); });
    if (shared.length) { rows.push({ group: 'Shared between VPs', count: plural(shared.length, 'MBO') + ', each for some executives only' }); shared.forEach(push); }

    var table = grid(cols, rows, { min: 760, foot: true });
    function mark(e, on) {
      var tr = e.target.closest ? e.target.closest('tr[data-fk]') : null, id = tr ? tr.dataset.fk.slice(4) : null;
      var row = id ? tree.querySelector('.row[data-goal="' + id + '"]') : null;
      if (row) row.classList.toggle('hot', on);
    }
    table.addEventListener('mouseover', function (e) { mark(e, true); });
    table.addEventListener('mouseout', function (e) { mark(e, false); });
    table.addEventListener('focusin', function (e) { mark(e, true); });
    table.addEventListener('focusout', function (e) { mark(e, false); });
    var who = ui.route.tab === 'who';
    var tabs = h('div', { class: 'tabs', data: { flip: 'cascadetab', flipPart: '::after' } },
      h('button', { type: 'button', class: who ? '' : 'on', data: { tab: 'map' }, onclick: function () { go({ name: 'cascade', tab: 'map' }); } }, 'Map and standard weights'),
      h('button', { type: 'button', class: who ? 'on' : '', data: { tab: 'who' }, onclick: function () { go({ name: 'cascade', tab: 'who' }); } }, 'Who has each MBO'));
    var head = h('div', { class: 'head' }, h('div', { class: 'grow' }, h('h1', null, 'Cascade map'),
      h('p', { class: 'lede' }, who ? 'A cascaded MBO does not go to every executive. Each row is one executive, each column is one MBO. A number is the weight of an executive who has the MBO.'
        : 'How the CEO Strategic Objectives cascade to the President and to the executives in North America. Each row is one MBO with its two standard weights.')));
    if (who) return h('div', { class: 'page' }, head, tabs, viewWho());
    return h('div', { class: 'page' }, head, tabs,
      tree,
      h('div', { class: 'toolbar' }, h('span', { class: 'dim', style: 'font-size:12.5px' }, plan ? 'Click a weight to change it. Every executive who has the standard weight changes with it.' : S.viewOnly ? 'Click an MBO to see which executives have it.' : 'Standard weights are locked.')),
      table);
  }

  /* Who has each MBO: one row for each executive, one column for each cascaded (or shared) MBO. A place holds the weight of an executive
     who has the MBO and is empty for one who has not. In Draft a click on a place adds or removes the MBO for that executive, with undo.
     It answers in one look what the map cannot: who is missing a cascaded MBO, and what the cascaded MBOs add up to for each. */
  function toggleCarrier(form, g) {
    if (M.findItem(form, g.id)) { removeFromForm(form.id, g.id); return; }
    var res = act(M.goalCode(g) + ' added to ' + form.label, function () { return M.addGoalToForm(S, form.id, g.id); });
    if (!res) { render(); return; }
    var it = M.findItem(S.forms[form.id], g.id);
    toast([b(M.goalCode(g)), ' added to ', b(form.label), ' at ', b(M.pct(M.weightOf(S, S.forms[form.id], it))), '. The total is now ', b(M.pct(res.total)), '.'], { warn: res.total !== 100, actions: [undoAction()] });
    render();
  }
  function viewWho() {
    var plan = M.canEditPlan(S), lvl = ui.whoLevel === 'shared' ? 'shared' : 'cascaded', name = M.LEVELS[lvl].name;
    var counts = { cascaded: 0, shared: 0 };
    S.goalOrder.forEach(function (id) { if (counts[S.goals[id].level] !== undefined) counts[S.goals[id].level]++; });
    var goals = M.sortedGoals(S).map(function (id) { return S.goals[id]; }).filter(function (g) { return g.level === lvl; });
    var forms = S.formOrder.map(function (id) { return S.forms[id]; });
    var room = mainW() - (winW() <= 1420 ? 40 : 64) - 2, slim = room < 900;
    var wName = slim ? 150 : 232, wSum = slim ? 70 : 84, wMin = slim ? 58 : 62, wGoal = Math.max(wMin, Math.min(124, Math.floor((room - wName - wSum * 2) / Math.max(goals.length, 1))));
    var toolbar = h('div', { class: 'toolbar' },
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Level', data: { flip: 'wholevel' } }, ['cascaded', 'shared'].map(function (l) {
        return h('button', { type: 'button', class: lvl === l ? 'on' : '', 'aria-pressed': String(lvl === l), data: { fk: 'wl' + l }, onclick: function () { ui.whoLevel = l; render(); } },
          M.LEVELS[l].name, h('span', { class: 'n' }, counts[l]));
      })),
      h('span', { class: 'dim hint', style: 'font-size:12.5px' }, plan ? (slim ? 'Click a place to add or remove the MBO for that executive.' : 'Click a place to add or remove the MBO for that executive. An added MBO starts at the standard weight.')
        : S.viewOnly ? 'An empty place: the executive does not have the MBO.' : 'Who has an MBO is locked. An empty place: the executive does not have the MBO.'));
    if (!goals.length) return [toolbar, h('div', { class: 'card', style: 'padding:22px' }, h('div', { class: 'dim' }, 'No ' + name.toLowerCase() + ' MBO yet. Create an MBO in the master list and set its level to ' + name + '.'))];
    var head = h('tr', null, h('th', { style: 'width:' + wName + 'px' }, 'Executive'),
      goals.map(function (g, i) {
        return h('th', { class: 'whoh lv-' + g.level + (i === 0 ? ' g0' : '') + (ui.panel && ui.panel.goalId === g.id ? ' sel' : ''), style: ui.printing ? null : 'width:' + wGoal + 'px' },      /* on paper the MBOs share the room that is left */
          /* on paper a heading is plain text: Chrome leaves a button empty when it repeats the headings on a second page */
          ui.printing ? h('div', { class: 'whohb' }, h('span', { class: 'cd' }, M.goalCode(g)), h('span', { class: 'tt' }, g.title))
            : h('button', { type: 'button', class: 'whohb', title: M.goalLabel(g) + '. Open the MBO.', data: { fk: 'whoh' + g.id }, onclick: function () { openPanel(g.id, null); } },
              h('span', { class: 'cd' }, M.goalCode(g)), h('span', { class: 'tt' }, g.title)));
      }),
      h('th', { class: 'r g0', style: 'width:' + wSum + 'px', title: 'The weights of the ' + name.toLowerCase() + ' MBOs of this executive, added up.' }, name, h('br'), slim ? 'total' : 'in total'),
      h('th', { class: 'r', style: 'width:' + wSum + 'px', title: 'All the MBOs of this executive, added up. The total is 100% when the year is locked.' }, slim ? 'All' : 'All MBOs', h('br'), slim ? 'total' : 'in total'));
    var lastReg = null, body = [];
    forms.forEach(function (f) {
      if (f.region !== lastReg) { lastReg = f.region; body.push(h('tr', { class: 'group' }, h('td', { colspan: goals.length + 3 }, M.regionOf(f.region).name))); }
      var sum = 0, total = M.formTotal(S, f.id);
      var cells = goals.map(function (g, i) {
        var it = M.findItem(f, g.id), w = it ? M.weightOf(S, f, it) : null, adj = it && M.isFlagged(S, f, it), d = M.regionDefault(S, f, g);
        if (it) sum += w || 0;
        var said = f.label + ', ' + M.goalCode(g) + ': ' + (it ? 'weight ' + M.pct(w) + (adj ? ', adjusted for this executive' : '') : 'does not have this MBO') + '.';
        var inner = it ? [adj ? icon('adjust') : null, h('span', { class: 'num' }, M.pct(w))] : (plan ? h('span', { class: 'add', 'aria-hidden': 'true' }, icon('plus')) : h('span', { class: 'none', 'aria-hidden': 'true' }, '–'));
        return h('td', { class: 'whoc' + (it ? ' on lv-' + g.level : '') + (i === 0 ? ' g0' : '') },
          plan ? mv(h('button', { type: 'button', class: 'whob', 'aria-pressed': String(!!it), 'aria-label': said, data: { fk: 'who|' + f.id + '|' + g.id, who: f.id + '|' + g.id },
            title: it ? said + ' Click to remove ' + M.goalCode(g) + ' from ' + f.label + '.' : 'Click to add ' + M.goalCode(g) + ' for ' + f.label + (d === null ? '.' : ' at the standard weight, ' + M.pct(d) + '.'),
            onclick: function () { toggleCarrier(f, g); } }, inner), 'mark', 'who|' + f.id + '|' + g.id, it ? 1 : 0)
            : h('div', { class: 'whob ro', title: said }, inner));
      });
      body.push(h('tr', { 'data-fk': 'whor' + f.id },
        h('td', { class: 'whon' }, h('button', { type: 'button', class: 'linkrow', title: 'Open ' + f.label, data: { fk: 'whon' + f.id }, onclick: function () { go({ name: 'form', formId: f.id }); } },
          h('span', { class: 't1 clip' }, f.label), slim || !f.position ? null : h('span', { class: 't2 clip' }, f.position))),
        cells,
        h('td', { class: 'r num g0' }, mv(h('span', null, M.pct(M.round2(sum))), 'pct', 'whosum|' + lvl + '|' + f.id, M.round2(sum))),
        h('td', { class: 'r num' + (total === 100 ? '' : ' off'), title: total === 100 ? 'Adds up to 100%.' : 'Does not add up to 100% yet.' }, mv(h('span', null, M.pct(total)), 'pct', 'whotot|' + f.id, total))));
    });
    var foot = h('tr', null, h('td', { class: 'r' }, 'Used by'),
      goals.map(function (g, i) {
        var n = forms.filter(function (f) { return !!M.findItem(f, g.id); }).length;
        return h('td', { class: 'c num' + (i === 0 ? ' g0' : ''), title: n === forms.length ? 'Every executive has ' + M.goalCode(g) + '.' : nameList(without(g.id), 'does', 'do') + ' not have ' + M.goalCode(g) + '.' }, b(n), h('span', { class: 'dim', style: 'font-weight:400' }, ' of ' + forms.length));
      }), h('td', { class: 'g0' }), h('td'));
    var table = h('table', { class: 'tbl who' }, h('thead', null, head), h('tbody', null, body), h('tfoot', null, foot));
    /* the arrow keys move from place to place, as in a spreadsheet: 96 places are too many for the Tab key alone */
    table.addEventListener('keydown', function (e) {
      var at = e.target && e.target.dataset && e.target.dataset.who ? e.target.dataset.who.split('|') : null;
      var d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
      if (!at || !d || e.ctrlKey || e.metaKey || e.altKey) return;
      var fi = S.formOrder.indexOf(at[0]) + d[0], gi = goals.map(function (g) { return g.id; }).indexOf(at[1]) + d[1];
      if (fi < 0 || fi >= forms.length || gi < 0 || gi >= goals.length) return;
      var next = table.querySelector('[data-who="' + forms[fi].id + '|' + goals[gi].id + '"]');
      if (next) { e.preventDefault(); next.focus(); }
    });
    return [toolbar, h('div', { class: 'tblwrap', style: 'min-width:' + (wName + wSum * 2 + goals.length * wMin) + 'px' }, table)];
  }

  /* Open the change log, already narrowed to one sheet or one MBO. */
  function showChanges(text, formId) {
    ui.logFind = text; ui.logWho = ''; ui.logSheet = formId || null;
    go({ name: 'history', tab: 'log' });
  }

  /* ---------- History ---------- */

  function viewHistory() {
    var tab = ui.route.tab || 'versions';
    var head = h('div', { class: 'head' }, h('div', { class: 'grow' }, h('h1', null, 'History'),
      h('p', { class: 'lede' }, 'Every change is recorded: what, who and when. Any saved version can be compared or restored. Restoring never deletes anything.')));
    var tabs = h('div', { class: 'tabs', data: { flip: 'historytab', flipPart: '::after' } },
      h('button', { type: 'button', class: tab === 'versions' ? 'on' : '', data: { tab: 'versions' }, onclick: function () { go({ name: 'history', tab: 'versions' }); } }, 'Versions', h('span', { class: 'n' }, S.versions.length)),
      h('button', { type: 'button', class: tab === 'log' ? 'on' : '', data: { tab: 'log' }, onclick: function () { go({ name: 'history', tab: 'log' }); } }, 'Change log', h('span', { class: 'n' }, S.log.length)));
    return h('div', { class: 'page' }, head, tabs, tab === 'log' ? historyLog() : historyVersions());
  }

  function historyVersions() {
    var vs = S.versions.slice().reverse();
    if (!ui.cmpA || !M.getVersion(S, ui.cmpA)) ui.cmpA = vs.length ? vs[0].id : null;
    if (ui.cmpB !== 'current' && !M.getVersion(S, ui.cmpB)) ui.cmpB = 'current';
    function dataOf(id) { return id === 'current' ? M.snapshot(S) : M.getVersion(S, id).data; }
    function options(sel) {
      return [h('option', { value: 'current', selected: sel === 'current' }, 'Now')].concat(vs.map(function (v) {
        return h('option', { value: v.id, selected: sel === v.id }, v.name + ' (' + M.fmtDate(v.t) + ')');
      }));
    }
    var list = h('div', { class: 'card vers' },
      h('div', { class: 'ver now' }, h('span', { class: 'pin' }), h('div', { class: 'grow' }, h('div', { class: 'nm' }, 'Now'), h('div', { class: 'meta' }, 'The data as it is now, ' + M.phaseOf(S).name + ' phase')),
        h('span', { class: 'chip blue' }, 'Current')),
      vs.map(function (v) {
        return mv(h('div', { class: 'ver' }, h('span', { class: 'pin' }),
          h('div', { class: 'grow' }, h('div', { class: 'nm' }, v.name),
            h('div', { class: 'meta' }, v.who + ', ' + M.fmtDateTime(v.t) + '  ·  ' + M.PHASES[M.phaseIndex(v.phase)].name + ' phase'),
            v.note ? h('div', { class: 'vnote' }, v.note) : null),
          h('span', { class: 'chip' + (v.auto ? '' : ' line') }, v.auto ? 'Automatic' : 'Saved by an admin'),
          btn('Compare with now', function () { ui.cmpA = v.id; ui.cmpB = 'current'; render(); var c = $('#compare'); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 'small'),
          S.viewOnly ? null : btn('Restore…', function () { dlgRestore(v); }, 'small', null, { title: 'Restore this version. A dialog asks for confirmation first. Nothing is lost.', data: { restore: '1' } })), 'mark', 'ver|' + v.id, 1);
      }));

    var cmp = null;
    if (ui.cmpA) {
      var d = once('cmp|' + ui.cmpA + '|' + ui.cmpB, function () { return M.diff(dataOf(ui.cmpA), dataOf(ui.cmpB)); }), shown = d.slice(0, 250);
      cmp = h('div', { class: 'tblwrap', id: 'compare', style: 'margin-top:16px' },
        h('div', { class: 'cmp' }, b('Compare'),
          h('select', { class: 'sel', 'aria-label': 'From version', data: { fk: 'cmpA' }, onchange: function (e) { ui.cmpA = e.target.value; render(); } }, options(ui.cmpA).slice(1)),
          h('span', { class: 'dim' }, 'with'),
          h('select', { class: 'sel', 'aria-label': 'To version', data: { fk: 'cmpB' }, onchange: function (e) { ui.cmpB = e.target.value; render(); } }, options(ui.cmpB)),
          h('span', { class: 'grow' }), h('span', { class: 'chip ' + (d.length ? 'blue' : 'green') }, d.length ? plural(d.length, 'difference') : 'No differences')),
        d.length ? h('table', { class: 'tbl flat' },
          h('colgroup', null, h('col', { style: 'width:34%' }), h('col', { style: 'width:26%' }), h('col')),
          h('thead', null, h('tr', null, h('th', { style: 'padding-left:18px' }, 'Where'), h('th', null, 'What'), h('th', null, 'Old → new'))),
          h('tbody', null, shown.map(function (x) {
            return h('tr', null, h('td', { class: 't1 clip', style: 'padding-left:18px', title: x.where }, x.where),
              h('td', { class: 'dim' }, x.field, x.priv ? h('span', { class: 'chip', style: 'margin-left:6px' }, 'Private') : null), h('td', null, changeText(x)));
          }))) : h('div', { class: 'empty' }, 'These two are the same.'));
    }
    return [list, cmp];
  }

  function clearLog() { ui.logFind = ''; ui.logWho = ''; ui.logSheet = null; render(); }

  function historyLog() {
    var q = ui.logFind.trim().toLowerCase();
    var sheet = ui.logSheet && S.forms[ui.logSheet] ? S.forms[ui.logSheet] : null, onSheet = {};
    if (!sheet) ui.logSheet = null;
    else sheet.items.forEach(function (it) { onSheet[it.goalId] = true; });
    var gone = M.undone(S), byId = {};
    S.log.forEach(function (e) { byId[e.id] = e; });
    function affects(e) { return e.formId === sheet.id || (e.formIds && e.formIds.indexOf(sheet.id) >= 0) || (!!e.goalId && !e.formId && !!onSheet[e.goalId]); }
    var all = S.log.slice().reverse().filter(function (e) {
      if (ui.logWho && e.who !== ui.logWho) return false;
      /* one executive: their own changes, changes to an MBO they have (a shared target, for example), and an undo of one of these */
      if (sheet && !(affects(e) || (e.undid && e.undid.some(function (id) { return byId[id] && affects(byId[id]); })))) return false;
      return !q || (e.where + ' ' + e.field + ' ' + e.old + ' ' + e.now + ' ' + e.who + ' ' + (e.note || '')).toLowerCase().indexOf(q) >= 0;
    });
    var shown = all.slice(0, 300);
    var toolbar = h('div', { class: 'toolbar' },
      h('div', { class: 'find' }, icon('search'), findInput('logFind', 'Find a change', ui.logFind, function (v) { ui.logFind = v; })),
      h('select', { class: 'sel', 'aria-label': 'Who', data: { fk: 'logWho' }, onchange: function (e) { ui.logWho = e.target.value; render(); } },
        h('option', { value: '' }, 'Everyone'), M.ADMINS.map(function (a) { return h('option', { value: a, selected: ui.logWho === a }, a); })),
      sheet ? h('span', { class: 'chip blue', style: 'height:26px;padding:0 4px 0 10px' }, 'Changes that affect ' + sheet.label,
        h('button', { class: 'iconbtn', type: 'button', title: 'Show all changes', 'aria-label': 'Show all changes', style: 'width:20px;height:20px;color:inherit', data: { logall: '1' }, onclick: clearLog }, icon('x'))) : null,
      h('span', { class: 'grow' }),
      ui.debug ? btn('Export change log', downloadChangeLog, 'small', 'download', { data: { logexport: '1' }, title: 'Debug mode: download every entry as a file' }) : null,
      btn('Download this list', function () { downloadLogList(all, sheet); }, 'small', 'download', { disabled: !all.length, data: { loglist: '1' }, title: 'Download the changes in this list as a file that opens in Excel (.csv).' }),
      h('span', { class: 'chip line' }, icon('lock'), 'Written automatically, kept permanently'));
    return [toolbar, h('div', { class: 'tblwrap', style: 'min-width:700px' }, h('table', { class: 'tbl' },
      h('colgroup', null, h('col', { style: 'width:104px' }), h('col', { style: 'width:76px' }), h('col', { style: 'width:25%' }), h('col', { style: 'width:30%' }), h('col')),
      h('thead', null, h('tr', null, h('th', { style: 'padding-left:18px' }, 'When'), h('th', null, 'Who'), h('th', null, 'Where'), h('th', null, 'What'), h('th', null, 'Old → new'))),
      h('tbody', null, shown.length ? shown.map(function (e, i) {
        var day = M.fmtDate(e.t), first = i === 0 || M.fmtDate(shown[i - 1].t) !== day;
        return [first ? h('tr', { class: 'group' }, h('td', { colspan: 5, style: 'padding-left:18px' }, day)) : null,
          h('tr', { class: gone[e.id] ? 'undone' : null }, h('td', { class: 'dim num', style: 'padding-left:18px;white-space:nowrap;overflow:visible' }, M.fmtTime(e.t)), h('td', { class: 't1' }, e.who),
          h('td', { class: 'clip', title: e.formIds && e.formIds.length > 1 ? whoOf(e.formIds) : e.where }, e.formIds && e.formIds.length > 1 && e.formIds.length <= 3 ? whoOf(e.formIds) : e.where),
          h('td', { class: 'dim' }, e.field, e.priv ? h('span', { class: 'chip', style: 'margin-left:6px' }, 'Private') : null,
            gone[e.id] ? h('span', { class: 'chip line', style: 'margin-left:6px', title: 'This change was taken back with Undo by ' + gone[e.id].who + ', ' + M.fmtDateTime(gone[e.id].t) + '.' }, icon('undo'), 'Undone') : null,
            e.forms > 1 ? h('span', { class: 'chip blue', style: 'margin-left:6px' }, ex(e.forms)) : null,
            e.note ? h('div', { style: 'font-size:11.5px;margin-top:2px' }, e.note) : null),
          h('td', null, changeText(e)))];
      }) : h('tr', null, h('td', { colspan: 5, class: 'empty' }, 'No change matches.'))))),
    all.length > shown.length ? h('p', { class: 'dim', style: 'font-size:12.5px' }, 'Showing the latest 300 of ' + all.length + ' changes.') : null,
    q || ui.logWho || sheet ? h('p', { class: 'dim', style: 'font-size:12.5px' }, plural(all.length, 'change') + ' of ' + S.log.length + ' shown. ', h('button', { class: 'linkbtn', type: 'button', onclick: clearLog }, 'Show all changes')) : null];
  }

  /* ---------- dialogs: phases ---------- */

  function check(kind, ic, t, s) { return h('div', { class: 'check' + (kind ? ' ' + kind : '') }, h('span', { class: 'mark' }, icon(ic)), h('div', null, h('div', { class: 't' }, t), s ? h('div', { class: 's' }, s) : null)); }
  function formLinks(list, text) {
    return list.map(function (o, i) { return [i ? ', ' : '', linkbtn(text(o), function () { closeDialog(); go({ name: 'form', formId: o.form.id }); })]; });
  }

  function dlgLock() {
    if (S.viewOnly || S.meta.phase !== 'draft') { dlgPhase(); return; }
    var r = M.readiness(S), ready = r.off.length === 0, lines = 0;
    S.formOrder.forEach(function (fid) { lines += S.forms[fid].items.length; });
    var name = S.meta.year + ' Locked - ' + M.fmtDate(M.now());
    var noTarget = S.goalOrder.map(function (id) { return S.goals[id]; }).filter(function (g) { return (g.threshold === null || g.target === null || g.cap === null) && M.carriers(S, g.id).length; });
    var flaggedForms = [], seen = {};
    r.flagged.forEach(function (x) { if (!seen[x.form.id]) { seen[x.form.id] = true; flaggedForms.push(x); } });
    openDialog({
      wide: true, blue: ready, eyebrow: 'Draft → Locked', title: 'Lock ' + S.meta.year,
      lead: 'After locking, targets and weights do not change. Forecasts are entered in the Locked phase, scores in the Scoring phase. An admin can move the year back to Draft.',
      body: [
        h('div', { class: 'checks' },
          check(ready ? '' : 'bad', ready ? 'check' : 'x', 'The MBOs of ' + r.ok + ' of ' + ex(r.forms) + ' add up to 100%',
            ready ? 'Every executive is at 100%.' : ['Still to complete: ', formLinks(r.off, function (o) { return o.form.label + ' (' + M.pct(o.total) + ')'; })]),
          r.agreed === r.forms ? check('', 'check', 'Agreed with every executive', null)
            : check('note', 'alert', 'Not yet agreed with ' + (r.forms - r.agreed) + ' of ' + ex(r.forms), ['Their MBOs are locked in their current state. Agreed with ' + r.agreed + '. ', linkbtn('Show who is not yet agreed', function () { closeDialog(); showOverview('open')(); })]),
          noTarget.length ? check('note', 'alert', plural(noTarget.length, 'MBO has', 'MBOs have') + ' no threshold, target or cap', noTarget.slice(0, 12).map(function (g) { return M.goalCode(g); }).join(', ') + (noTarget.length > 12 ? ' and ' + (noTarget.length - 12) + ' more' : '') + '. Type these numbers before locking. After the lock they stay empty until the year is moved back to Draft.') : null,
          check(r.flags ? 'info' : '', r.flags ? 'adjust' : 'check', r.flags ? plural(r.flags, 'weight is adjusted', 'weights are adjusted') : 'Every weight is the standard weight',
            r.flags ? ['Set for: ', formLinks(flaggedForms, function (o) { return o.form.label; }), '. These weights are locked as they are set.'] : 'No weight is adjusted.'),
          check('', 'check', 'A version is saved automatically', '"' + name + '", saved by ' + S.user + '.')),
        h('div', { class: 'frozen' },
          h('div', null, h('div', { class: 'v' }, S.goalOrder.length), h('div', { class: 'k' }, 'MBOs'), h('div', { class: 'd' }, 'Each with its threshold, target and cap')),
          h('div', null, h('div', { class: 'v' }, r.forms), h('div', { class: 'k' }, 'Executives'), h('div', { class: 'd' }, ready ? 'Each adds up to exactly 100%' : r.ok + ' of ' + r.forms + ' add up to 100% so far')),
          h('div', null, h('div', { class: 'v' }, lines), h('div', { class: 'k' }, 'MBO lines'), h('div', { class: 'd' }, 'Every MBO of every executive, with its weight')))
      ],
      foot: [btn('Not yet', closeDialog, 'big', null, { 'data-first': true }), h('span', { class: 'grow' }),
        ready ? null : h('span', { class: 'dim', style: 'font-size:12.5px' }, 'The year can be locked when the MBOs of every executive add up to 100%.'),
        ready ? btn('Lock ' + S.meta.year, function () { movePhase('locked', { goals: S.goalOrder.length, forms: r.forms, lines: lines }); }, 'primary big', 'lock', { data: { go: '1' } })
          : btn('Open ' + r.off[0].form.label, function () { closeDialog(); go({ name: 'form', formId: r.off[0].form.id }); }, 'primary big', 'arrow', { data: { go: '1' } })]
    });
  }

  function movePhase(id, seal) {
    if (S.viewOnly) { closeDialog(); return; }
    var res = M.setPhase(S, id);
    closeDialog();
    if (!res) return;
    if (!res.ok) { toast(res.reason, { warn: true }); return; }
    clearUndo();
    persist();
    ui.edit = null;
    if (id === 'scoring') ui.panel = null;      /* scores are typed in the table: with the MBO panel open the table has room for the totals only */
    var sealed = !!seal && id === 'locked' && !res.back;
    ui.holdTrack = sealed && !calm();          /* the lock screen covers the page: the top bar shows its change when that screen leaves */
    render();
    ui.holdTrack = false;
    var p = M.phaseOf(S);
    if (sealed) { showSeal(seal, res.version.name); return; }
    toast([b(S.meta.year + (res.back ? ' moved back to ' : ' is now ') + p.name + '.'), ' ', p.note, ' Version "' + res.version.name + '" was saved.'], {
      actions: [{ label: 'See versions', fn: function () { go({ name: 'history', tab: 'versions' }); } }]
    });
  }

  /* The moment the year is locked: one calm full-screen confirmation, then back to work. */
  function showSeal(n, versionName) {
    var el = h('div', { id: 'seal', role: 'status', onclick: done },
      h('div', { class: 'seal-card' }, h('div', { class: 'art' }),
        h('h2', null, S.meta.year + ' is locked'),
        h('p', null, 'Targets and weights are locked. Version "' + versionName + '" was saved.'),
        h('div', { class: 'nums' },
          h('div', null, b(String(n.forms)), h('span', null, 'Executives')), h('div', null, b(String(n.goals)), h('span', null, 'MBOs')), h('div', null, b(String(n.lines)), h('span', null, 'MBO lines')))));
    el.querySelector('.art').innerHTML = '<svg viewBox="0 0 120 120"><circle class="ring" cx="60" cy="66" r="52"/><path class="shk" d="M40 56 V40 a20 20 0 0 1 40 0 V56"/><rect class="bdy" x="28" y="56" width="64" height="48" rx="8"/><circle class="key" cx="60" cy="80" r="6"/></svg>';
    var gone = false, timer = setTimeout(done, STILL ? 600000 : 2600);
    function done() {
      if (gone) return;
      gone = true; clearTimeout(timer);
      document.removeEventListener('keydown', done, true);
      el.classList.add('out');
      if (!calm()) {                            /* now the page comes back into view: the phase track and the blue band show what changed */
        var track = $('.track'), bandEl = $('.band');
        if (track && !track.classList.contains('moved')) track.classList.add('moved', 'fwd');
        if (bandEl) { bandEl.classList.remove('new'); void bandEl.offsetWidth; bandEl.classList.add('new'); }
      }
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 360);
    }
    document.addEventListener('keydown', done, true);
    var box = $('#toasts');
    while (box.firstChild) box.removeChild(box.firstChild);
    document.body.appendChild(el);
    smallS(el);
  }

  function dlgScoring() {
    if (S.viewOnly || S.meta.phase !== 'locked') { dlgPhase(); return; }
    openDialog({
      blue: true, eyebrow: ['Locked → Scoring', h('span', { class: 'preview-tag' }, 'Release 2 preview')], title: 'Start scoring ' + S.meta.year,
      lead: 'Targets and weights stay locked. Three sets of scores can then be entered for each executive.',
      body: h('div', { class: 'checks' },
        M.SCORE_SETS.map(function (s) { return check(s.priv ? 'note' : '', s.priv ? 'eyeoff' : 'check', s.name, s.note + '.'); }),
        check('info', 'mail', 'Self-review in Microsoft Forms', 'The words of each executive for the self-evaluation: a result and a comment for each MBO. They are not scores. Use "Self-review forms" on the Overview.')),
      foot: [btn('Not yet', closeDialog, 'big', null, { 'data-first': true }), h('span', { class: 'grow' }), btn('Start scoring', function () { movePhase('scoring'); }, 'primary big', 'arrow', { data: { go: '1' } })]
    });
  }

  function dlgClose() {
    if (S.viewOnly || S.meta.phase !== 'scoring') { dlgPhase(); return; }
    var openForms = S.formOrder.filter(function (fid) { return !M.formScore(S, fid, 'final').complete; }).map(function (fid) { return { form: S.forms[fid] }; }), open = openForms.length;
    openDialog({
      blue: true, eyebrow: 'Scoring → Closed', title: 'Close ' + S.meta.year,
      lead: 'After closing, the year is for reading only.',
      body: h('div', { class: 'checks' },
        check(open ? 'note' : '', open ? 'flag' : 'check', open ? ex(open, 'has', 'have') + ' no complete President final score yet' : 'Every executive has a President final score',
          open ? ['Closed without a complete score: ', formLinks(openForms.slice(0, 16), function (o) { return o.form.label; }), open > 16 ? ' and ' + (open - 16) + ' more' : '', '.'] : null),
        check('', 'check', 'A version is saved automatically', 'The closed year stays in History and can still be exported.')),
      foot: [btn('Not yet', closeDialog, 'big', null, { 'data-first': true }), h('span', { class: 'grow' }), btn('Close ' + S.meta.year, function () { movePhase('closed'); }, 'primary big', 'lock', { data: { go: '1' } })]
    });
  }

  function dlgPhase() {
    var cur = M.phaseIndex(S.meta.phase);
    var back = cur > 0 ? M.PHASES[cur - 1] : null;
    function confirmBack() {
      openDialog({
        eyebrow: M.phaseOf(S).name + ' → ' + back.name, title: 'Move ' + S.meta.year + ' back to ' + back.name + '?',
        lead: back.id === 'draft' ? 'Targets and weights can be changed again. Lock the year again when they are final.' : 'The year returns to the ' + back.name + ' phase. ' + back.note,
        body: h('div', { class: 'checks' },
          check('', 'check', 'Nothing is lost', 'Everything entered so far is kept. A version is saved when the year moves.'),
          check('', 'check', 'The move is recorded', 'The change log shows that ' + S.user + ' moved the year.')),
        foot: [btn('Stay in ' + M.phaseOf(S).name, closeDialog, 'big', null, { 'data-first': true }), h('span', { class: 'grow' }), btn('Move back to ' + back.name, function () { movePhase(back.id); }, 'big', null, { data: { go: '1' } })]
      });
    }
    openDialog({
      eyebrow: 'Year ' + S.meta.year, title: 'The year moves through four phases',
      lead: 'An admin moves the year from one phase to the next. A version is saved automatically each time.',
      body: [h('div', { class: 'checks' }, M.PHASES.map(function (p, i) {
        return h('div', { class: 'check' }, h('span', { class: 'mark', style: i === cur ? 'background:var(--accent);color:#fff' : i > cur ? 'background:var(--grey-bg);color:var(--soft)' : null }, i < cur ? icon('check') : h('span', { style: 'font-size:11px;font-weight:700' }, i + 1)),
          h('div', null, h('div', { class: 't' }, p.name, i === cur ? h('span', { class: 'chip blue', style: 'margin-left:8px' }, 'Now') : null), h('div', { class: 's' }, p.note)));
      })), h('p', { class: 'dim', style: 'font-size:12.5px;margin:12px 2px 0' }, 'Scoring and Closed are a preview of Release 2.')],
      foot: [btn(cur === 2 ? 'Not yet' : 'Close', closeDialog, '', null, { 'data-first': true }), h('span', { class: 'grow' }),
        back && !S.viewOnly ? btn('Move back to ' + back.name + '…', confirmBack, '', null, { data: { back: '1' } }) : null,
        S.viewOnly ? null : cur === 0 ? btn('Lock the year', dlgLock, 'primary', 'lock') : cur === 1 ? btn('Start scoring', dlgScoring, 'primary') : cur === 2 ? btn('Close the year', dlgClose, 'primary') : null]
    });
  }

  /* ---------- dialogs: versions, export, others ---------- */

  function dlgSaveVersion() {
    if (S.viewOnly) return;
    var input = h('input', { id: 'vname', type: 'text', value: M.phaseOf(S).name + ' - ' + M.fmtDate(M.now()), 'data-first': true,
      onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); save(); } } });
    var note = h('input', { id: 'vnote', type: 'text', placeholder: 'For example: before the review meeting', onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); save(); } } });
    function save() {
      var v = M.saveVersion(S, input.value, false, note.value);
      ui.cmpA = v.id; ui.cmpB = 'current';
      persist(); closeDialog(); render();
      toast(['Version ', b('"' + v.name + '"'), ' saved. It can be compared or restored at any time.'], { actions: [{ label: 'See versions', fn: function () { go({ name: 'history', tab: 'versions' }); } }] });
    }
    openDialog({
      blue: true, eyebrow: 'History', title: 'Save a version',
      lead: 'A version is a named copy of everything as it is now: MBOs, targets, weights and scores. Saving one changes nothing.',
      body: [h('div', { class: 'field' }, h('label', { for: 'vname' }, 'Name of the version'), input),
        h('div', { class: 'field' }, h('label', { for: 'vnote' }, 'Note (optional)'), note, h('div', { class: 'help' }, 'Saved by ' + S.user + ', with the date and time.'))],
      foot: [btn('Cancel', closeDialog, 'big'), h('span', { class: 'grow' }), btn('Save version', save, 'primary big', 'save', { data: { go: '1' } })]
    });
    input.select();
  }

  function dlgRestore(v) {
    if (S.viewOnly) return;
    var held = M.savedAs(S);
    if (held && held.id === v.id) { toast(['Nothing to restore. The data is already the same as ', b('"' + v.name + '"'), '.'], { ms: 5000 }); return; }
    openDialog({
      eyebrow: 'History', title: 'Restore this version?',
      lead: ['The data returns to ', b('"' + v.name + '"'), ' from ' + M.fmtDateTime(v.t) + '. ',
        held ? 'The data as it is now is already saved as "' + held.name + '".' : 'The data as it is now is saved first, so it can be restored later.'],
      body: null,
      foot: [btn('Cancel', closeDialog, 'big', null, { 'data-first': true }), h('span', { class: 'grow' }),
        btn('Restore', function () {
          var res = M.restoreVersion(S, v.id);
          closeDialog();
          if (!res || res.same) return;
          clearUndo(); endMeeting(true);
          persist(); ui.panel = null; ui.edit = null; render();
          toast(['Restored ', b('"' + v.name + '"'), '. ', res.kept ? 'The data from before was saved as "' + res.kept.name + '".' : 'The data from before is still saved as "' + res.held.name + '".']);
        }, 'primary big', null, { data: { go: '1' } })]
    });
  }

  function dlgExport() {
    var onForm = ui.route.name === 'form' && S.forms[ui.route.formId] ? S.forms[ui.route.formId] : null;
    if (!onForm) ui.exportOnly = false;
    var only = ui.exportOnly && onForm ? onForm.id : null;
    var book = X.build(S, only), r = M.readiness(S);
    function pick(on, t, s) { return h('button', { type: 'button', class: (!!ui.exportOnly === on) ? 'on' : '', onclick: function () { ui.exportOnly = on; dlgExport(); } }, h('span', { class: 't' }, t), h('span', { class: 's' }, s)); }
    openDialog({
      wide: true, blue: true, eyebrow: 'Korean HQ format', title: 'Export to HQ Excel',
      lead: 'A workbook in the layout of the HQ MBO template. HQ receives the file in the layout it already uses.',
      body: [
        r.off.length && !ui.exportOnly ? h('div', { class: 'notice info', style: 'margin-top:0' }, icon('info'), h('div', { class: 'grow' }, b(notAt100(r.off.length) + ' yet.'), ' The file is a draft until they do.')) : null,
        onForm ? h('div', { class: 'choice' }, pick(false, 'All executives', 'The HQ workbook: one tab for each executive, and the cascade map.'), pick(true, onForm.label + ' only', 'One tab, for this executive.')) : null,
        h('div', { class: 'checks' },
          check('', 'check', only ? '1 tab' : book.tabs.length + ' tabs: one for each of ' + ex(book.tabs.length - 1) + ', and the cascade map', h('div', { class: 'tablist' }, book.tabs.map(function (t) { return h('span', null, t); }))),
          check('', 'check', 'Template columns, in the template order', 'With the three color codes: gray cascaded, white individual, green shared.'),
          check('', 'check', 'Plain values only', 'No formulas and no links between tabs. Each tab shows who exported it and when, and prints two pages wide with its headings on every page.'),
          check('', 'eyeoff', 'The private review is never included', book.withScores ? 'The HQ column "Submission" holds the self-evaluation. The HQ column "Review" holds the President final score.' : 'Score columns stay empty until the Scoring phase.')),
null
      ],
      foot: [btn('Cancel', closeDialog, 'big'), h('span', { class: 'dim clip', style: 'font-size:12.5px;margin-left:8px', title: 'The file goes to the Downloads folder: ' + book.fileName }, book.fileName), h('span', { class: 'grow' }),
        btn('Export the workbook', function () { doExport(book); }, 'primary big', 'download', { 'data-first': true, data: { go: '1' } })]
    });
  }

  function doExport(book) {
    try {
      var blob = new Blob([book.bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      var url = URL.createObjectURL(blob);
      var a = h('a', { href: url, download: book.fileName, style: 'display:none' });
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 4000);
    } catch (e) { closeDialog(); toast('The workbook could not be exported in this browser. Nothing was changed. Try again in Google Chrome or Microsoft Edge.', { warn: true }); return; }
    record('HQ Excel', 'Workbook exported', plural(book.tabs.length, 'tab'));
    closeDialog(); render();
    toast([b('Workbook exported.'), ' ', book.fileName, ' is in the Downloads folder.', S.viewOnly ? '' : ' The export is recorded in the change log.'], { ms: 9000 });
  }

  /* added = how many MBOs were added since the dialog was opened: it stays open, so several can be added one after the other */
  function dlgAddGoal(form, added, keep) {
    added = added || 0;
    keep = keep || { ids: {}, q: '', top: 0 };      /* an MBO that was just added stays in its place, marked "Added": the list does not move under the mouse */
    var list = h('div', { class: 'pick' }), total = M.formTotal(S, form.id);
    var input = h('input', { type: 'text', placeholder: 'Find an MBO in the master list', 'aria-label': 'Find an MBO', 'data-first': true, oninput: fill,
      onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); var first = list.querySelector('button.pick-row'); if (first) { byKey = true; first.click(); } } } });
    var byKey = false;      /* added with Enter from the search field: the field is emptied for the next search. Added with a click: the list stays as it is */
    function fill() {
      var q = input.value.trim().toLowerCase(), n = 0;
      list.innerHTML = '';
      M.sortedGoals(S).forEach(function (id) {
        var g = S.goals[id];
        var here = M.findItem(form, id);
        if (here && !keep.ids[id]) return;
        if (!here && g.level === 'individual' && M.carriers(S, id).length) return;      /* an individual goal belongs to one MBO */
        if (q && (M.goalLabel(g) + ' ' + g.initiative).toLowerCase().indexOf(q) < 0) return;
        if (++n > 60) return;
        if (here) {
          list.appendChild(h('div', { class: 'pick-row done' }, levelChip(g.level), h('span', { class: 'nm clip' }, b(M.goalCode(g)), '  ' + g.title),
            h('span', { class: 'w' }, icon('check'), 'Added at ', b(M.pct(M.weightOf(S, form, here))))));
          return;
        }
        var d = M.regionDefault(S, form, g), after = M.round2(total + (d || 0));
        list.appendChild(h('button', { class: 'pick-row', type: 'button', onclick: function () {
          var res = act(M.goalCode(g) + ' added to ' + form.label, function () { return M.addGoalToForm(S, form.id, id); });
          if (!res) { closeDialog(); render(); return; }
          render();
          toast([b(M.goalCode(g)), ' added to ', b(form.label), ' at ', b(M.pct(d || 0)), '. The total is now ', b(M.pct(res.total)), '.'], { warn: res.total !== 100, actions: [undoAction()] });
          keep.ids[id] = true; keep.q = byKey ? '' : input.value; keep.top = byKey ? 0 : list.scrollTop;
          dlgAddGoal(S.forms[form.id], added + 1, keep);      /* the same dialog, with the new total: ready for the next MBO */
        } }, levelChip(g.level), h('span', { class: 'nm clip' }, b(M.goalCode(g)), '  ' + g.title),
          h('span', { class: 'w' }, 'Starts at ', b(M.pct(d || 0)), '. Total becomes ', b(M.pct(after)), '.')));
      });
      if (!n) list.appendChild(h('div', { class: 'empty' }, 'No MBO to add. Use "Create a new individual MBO".'));
    }
    input.value = keep.q;
    fill();
    setTimeout(function () { list.scrollTop = keep.top; }, 0);
    openDialog({
      wide: true, blue: true, eyebrow: form.label + ', now at ' + M.pct(total) + (added ? ' · ' + added + ' added' : ''), title: 'Add an MBO',
      lead: 'Select an MBO from the master list. Its target is the same for every executive. It starts at the standard weight. Then change the weights so the total is 100%.',
      body: [h('div', { class: 'find wide' }, icon('search'), input), list],
      foot: [btn(added ? 'Done' : 'Cancel', closeDialog, 'big'), h('span', { class: 'grow' }), btn('Create a new individual MBO', function () { newGoal(form, list.querySelector('button.pick-row') ? '' : input.value); }, 'big', 'plus', { data: { go: '1' } })]
    });
  }

  function dlgUser() {
    function fact(ic, t) { return h('li', null, icon(ic), h('span', null, t)); }
    openDialog({
      eyebrow: 'Who is editing', title: 'Admins',
      lead: 'Three admins maintain the MBOs of the executives. Every change is recorded with the name of the admin who made it.',
      body: [h('div', { class: 'userlist' }, M.ADMINS.map(function (a) {
        return h('button', { type: 'button', class: a === S.user ? 'on' : '', onclick: function () { setUser(a); } },
          h('span', { class: 'avatar' }, initial(a)), a, a === S.user ? h('span', { class: 'chip' + (reading() ? '' : ' blue'), style: 'margin-left:auto' }, reading() ? 'Reading only' : 'Editing now') : null);
      })),
      h('ul', { class: 'facts' },
        fact('pc', 'The full app uses the Windows sign-in name of each admin. There is no extra password. In this prototype, click a name to switch the admin.'),
        fact('lock', 'The full app keeps the data in one shared folder with limited access. The app opens for people with access to that folder.'),
        fact('eyeoff', 'Nothing is sent over the internet. This prototype keeps its data on this PC only.'))],
      foot: [reading() ? null : btn('Reset the sample data…', dlgReset, 'quiet', 'reset', { data: { reset: '1' } }), h('span', { class: 'grow' }), btn('Close', closeDialog, '', null, { 'data-first': true })]
    });
  }

  /* Small drawings for the start screen. Each one moves a little on hover (see .try in app.css). */
  var ART = {
    flow: '<svg viewBox="0 0 220 112" class="art-flow">' +
      '<path class="ln l1" d="M82 56 C120 56 118 22 154 22"/><path class="ln l2" d="M82 56 H154"/><path class="ln l3" d="M82 56 C120 56 118 90 154 90"/>' +
      '<g class="src"><rect x="18" y="38" width="64" height="36" rx="6"/><text class="cap" x="28" y="52">MBO</text>' +
      '<text class="num old" x="28" y="67">220</text><text class="num new" x="28" y="67">250</text></g>' +
      [0, 1, 2].map(function (k) {
        var y = 8 + k * 34;
        return '<g class="mbo m' + (k + 1) + '"><rect x="154" y="' + y + '" width="50" height="28" rx="4"/>' +
          '<path class="bar" d="M161 ' + (y + 10) + 'h14M161 ' + (y + 18) + 'h9"/>' +
          '<text class="num old" x="197" y="' + (y + 18) + '" text-anchor="end">220</text><text class="num new" x="197" y="' + (y + 18) + '" text-anchor="end">250</text></g>';
      }).join('') + '</svg>',
    lock: '<svg viewBox="0 0 220 112" class="art-lock">' +
      [[30, 62], [30, 44], [30, 78]].map(function (v, k) {
        return '<g class="row r' + (k + 1) + '"><rect class="trk" x="' + v[0] + '" y="' + (30 + k * 22) + '" width="86" height="8" rx="4"/>' +
          '<rect class="fil" x="' + v[0] + '" y="' + (30 + k * 22) + '" width="' + v[1] + '" height="8" rx="4"/></g>';
      }).join('') +
      '<text class="pc" x="30" y="20">100%</text>' +
      '<g class="pad"><path class="shk" d="M152 54 V42 a14 14 0 0 1 28 0 V54"/><rect class="bdy" x="142" y="54" width="48" height="36" rx="6"/><circle class="key" cx="166" cy="72" r="4"/></g></svg>',
    excel: '<svg viewBox="0 0 220 112" class="art-xl">' +
      '<g class="sh back"><rect x="62" y="16" width="96" height="76" rx="5"/></g>' +
      '<g class="sh front"><rect class="pg" x="62" y="16" width="96" height="76" rx="5"/><rect class="hd" x="62" y="16" width="96" height="14" rx="5"/><rect class="hd" x="62" y="24" width="96" height="6"/>' +
      '<rect class="c1" x="62" y="30" width="96" height="14"/><rect class="c1" x="62" y="44" width="96" height="14"/><rect class="c2" x="62" y="58" width="96" height="14"/>' +
      '<path class="grid" d="M62 44h96M62 58h96M62 72h96M90 30v56M124 30v56"/><rect class="pgl" x="62" y="16" width="96" height="76" rx="5"/></g>' +
      '<g class="dl"><circle cx="158" cy="88" r="13"/><path d="M158 81v12M153 89l5 5 5-5"/></g></svg>'
  };

  function dlgGuide() {
    try { localStorage.setItem(SEEN, '1'); } catch (e) { /* ignore */ }
    endMeeting(true);
    function tryCard(n, art, t, s, fn) {
      var a = h('span', { class: 'art', 'aria-hidden': 'true' });
      a.innerHTML = ART[art];
      return h('button', { class: 'try', type: 'button', style: 'animation-delay:' + (n * 70) + 'ms', onclick: fn }, a,
        h('span', { class: 'tx' }, h('span', { class: 't' }, t), h('span', { class: 's' }, s), h('span', { class: 'go' }, 'Show', icon('arrow'))));
    }
    openDialog({
      wide: true, eyebrow: ['Prototype', h('span', { class: 'sample-tag', style: 'color:var(--soft);border-color:var(--line)' }, 'Sample data')],
      title: 'Executive MBO Management System',
      lead: 'Three things to try.',
      body: h('div', { class: 'tries' },
        tryCard(1, 'flow', 'Change once', 'One change, every executive.', function () {
          closeDialog();
          if (reading()) { go({ name: 'master' }); readingSays(); return; }
          if (S.viewOnly) { go({ name: 'master' }); toast('This demonstration is for reading only. To change a target, click "End the demonstration" at the top of the page.', { warn: true }); return; }
          if (S.meta.phase !== 'draft') { go({ name: 'master' }); toast('Targets are locked in this phase. Click the phase bar at the top to move the year back to Draft.', { warn: true }); return; }
          ui.masterLevel = 'all'; ui.masterFind = ''; ui.carryAll = true; ui.route = { name: 'master' }; ui.panel = { goalId: 'G02', formId: null }; ui.edit = null; ui.animPage = true; ui.animPanel = true;
          if (!S.goals.G02) ui.panel = null;
          try { history.replaceState(null, '', '#master'); } catch (e) { /* ignore */ }
          render();
          var tf = $('#pf-target');
          if (tf) { tf.focus(); tf.select(); }
          toast(['Type a new ', b('target for MBO 02'), ' and press Enter. Watch the list "Used by" below. Undo is at the top right.'], { ms: 10000, coach: true });
        }),
        tryCard(2, 'lock', 'Lock the year', 'Lock targets and weights.', function () { dlgLock(); }),
        tryCard(3, 'excel', 'HQ Excel', 'The file in the HQ layout.', function () { ui.exportOnly = false; dlgExport(); })),
      foot: [h('span', { class: 'dim', style: 'font-size:12.5px' }, 'Sample data. Saved on this PC only. Every change can be undone.'), h('span', { class: 'grow' }), btn('Start', closeDialog, 'primary big', null, { 'data-first': true })]
    });
  }

  function dlgReset() {
    if (S.viewOnly) return;
    openDialog({
      eyebrow: 'Prototype', title: 'Reset the sample data?',
      lead: 'All changes made in this prototype are deleted, including saved versions. The sample data starts again in Draft.',
      body: null,
      foot: [btn('Keep the changes', closeDialog, 'big', null, { 'data-first': true }), h('span', { class: 'grow' }), btn('Reset', resetAll, 'danger big', null, { data: { go: '1' } })]
    });
  }
  function resetAll() {
    S = M.create(); epoch++; clearUndo(); ui.meeting = null; ui.viewOnly = null; applyView();
    persist(); ui.panel = null; ui.edit = null; ui.cmpA = null; ui.cmpB = 'current'; ui.ovFilter = 'all'; closeDialog(); go({ name: 'overview' });
    toast('The sample data was reset.', { ms: 4000 });
  }

  /* ---------- render ---------- */

  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    setTimeout(tick, 0);
  }
  /* Never redraw between mouse-down and mouse-up: the click would land on a page that is no longer there. */
  function tick() {
    if (pointerDown && waits < 40) { waits++; setTimeout(tick, 30); return; }     /* never wait longer than about a second */
    waits = 0; pointerDown = false;
    renderQueued = false;
    render();
  }

  function render() {
    var t0 = Date.now();
    try { draw(); } catch (e) { crash(e && e.message); }
    ui.renderMs = Date.now() - t0;
  }
  var railTop = 0;
  function draw() {
    var app = $('#app'), keep = {}, ae = document.activeElement, oldPanel = $('#panel'), thumbs = flipBefore(), entering = !!ui.animPage, staged = ui.animPage === true;
    ['main', 'rail-list', 'p-body'].forEach(function (id) { var el = document.getElementById(id); if (el) keep[id] = [el.scrollTop, el.scrollLeft]; });
    /* In a small window the side rail gives way to the MBO panel. A list that is not on screen reports 0: its place is remembered from when it was last seen. */
    var rl0 = document.getElementById('rail-list'), railSeen = !!(rl0 && rl0.clientHeight);
    if (railSeen) railTop = rl0.scrollTop;
    var fk = ae && ae.dataset ? ae.dataset.fk : null, selStart = null, selEnd = null;
    if (fk) { try { selStart = ae.selectionStart; selEnd = ae.selectionEnd; } catch (e) { /* selects */ } }

    editors = {};
    if (ui.meeting && !S.forms[ui.meeting]) { ui.meeting = null; S.note = ''; applyView(); }
    if (ui.route.name === 'form' && !S.forms[ui.route.formId]) ui.route = { name: 'overview' };
    if (ui.panel && (!S.goals[ui.panel.goalId] || (ui.panel.formId && !S.forms[ui.panel.formId]))) ui.panel = null;
    if (ui.panel && ui.panel.formId && !M.findItem(S.forms[ui.panel.formId], ui.panel.goalId)) ui.panel.formId = null;
    if (ui.panel && (ui.route.name === 'history' || ui.route.name === 'tools')) ui.panel = null;
    var root = document.documentElement;
    root.classList.toggle('norail', noRail());
    root.classList.toggle('slim', mainW() < 760);
    var page = ui.route.name === 'form' ? viewForm(S.forms[ui.route.formId])
      : ui.route.name === 'master' ? viewMaster() : ui.route.name === 'cascade' ? viewCascade() : ui.route.name === 'history' ? viewHistory() : ui.route.name === 'tools' ? viewTools() : viewOverview();
    if (ui.animPage || ui.animSoft) page.classList.add(ui.animPage === true ? 'in' : ui.animPage === 'part' ? 'part' : 'soft');
    var bandEl = band();
    var kids = [viewTop(), h('div', { id: 'body' }, viewRail(), h('div', { id: 'mainwrap' }, h('main', { id: 'main', class: bandEl ? 'has-band' : null }, bandEl, page), legendBar(), debugBar()), viewPanel())];
    ui.animPage = false; ui.animPanel = false; ui.animSoft = false; ui.undone = false;
    motion.on = ui.meeting ? null : ui.route;
    motion.panelGoal = ui.panel ? ui.panel.goalId : null;
    motion.phase = M.phaseIndex(S.meta.phase);
    app.innerHTML = '';
    append(app, kids);
    smallS(app);
    motionAfter(app, entering, staged);
    if (!calm()) {
      flipAfter(app, thumbs);
      if (oldPanel && !ui.panel) {
        var ghost = ghostOf(oldPanel, 'panel-ghost'), gb = ghost.querySelector('.p-body');
        document.getElementById('body').appendChild(ghost);
        if (gb && keep['p-body']) gb.scrollTop = keep['p-body'][0];
        leave(ghost, 240);
      }
    }

    Object.keys(keep).forEach(function (id) { var el = document.getElementById(id); if (el) { el.scrollTop = keep[id][0]; el.scrollLeft = keep[id][1]; } });
    /* A table heading that has stuck to the top of the work area loses its round corners: with them, the rows that slide under it show
       through the two corners. Seen only when looking closely, and exactly the kind of thing that makes a page look unfinished. */
    /* The top bar is measured too: its last button is longer in some phases ("Close the year"), and the widths in app.css are set for
       the shortest. When the buttons do not fit, the three that have an icon show the icon only. */
    var rootEl = document.documentElement, topEl = document.getElementById('top'), acts = topEl && topEl.querySelector('.top-actions');
    /* the bar gives up its labels in two steps: first "Undo" and "Save version", and "Export HQ Excel" only when that is not enough */
    rootEl.classList.remove('toptight', 'toptight1');
    var over = function () { return acts && !ui.printing && Math.max(acts.getBoundingClientRect().right, topEl.scrollWidth + topEl.getBoundingClientRect().left) > window.innerWidth + 0.5; };
    if (over()) { rootEl.classList.add('toptight1'); if (over()) { rootEl.classList.remove('toptight1'); rootEl.classList.add('toptight'); } }
    var rl1 = document.getElementById('rail-list');
    if (rl1 && rl1.clientHeight && !railSeen) rl1.scrollTop = railTop;
    var mainEl = document.getElementById('main');
    if (mainEl) {
      /* Where a heading sticks is measured, not assumed: under the band of the phase, however tall that band is at this window size.
         The same measure keeps the keyboard out from under the heading: what gets the focus scrolls to just below it. */
      var bandNow = mainEl.querySelector('.band'), stickAt = bandNow ? bandNow.offsetHeight : 0;
      mainEl.style.setProperty('--stick', stickAt + 'px');
      var headNow = mainEl.querySelector('table.tbl thead');
      mainEl.style.scrollPaddingTop = (stickAt + (headNow ? headNow.offsetHeight : 0) + 8) + 'px';
      var stick = function () {
        var top = mainEl.getBoundingClientRect().top + (bandNow ? bandNow.getBoundingClientRect().height : 0);
        mainEl.querySelectorAll('table.tbl').forEach(function (tb) { tb.classList.toggle('stuck', tb.getBoundingClientRect().top < top - 0.5); });
      };
      mainEl.addEventListener('scroll', stick, { passive: true });
      stick();
    }
    if (ui.edit) {
      var inp = app.querySelector('input[data-editing]');
      if (inp) { inp.focus(); inp.select(); } else ui.edit = null;
    } else if (fk) {
      var el = app.querySelector('[data-fk="' + fk + '"]');
      if (!el && fk.slice(0, 2) === 'p|') el = app.querySelector('[data-fk="p|remove"]') || app.querySelector('#pf-threshold');      /* the link that had the keyboard is gone: stay in the panel */
      if (el && !el.disabled) { el.focus(); if (selStart !== null) { try { el.setSelectionRange(selStart, selEnd); } catch (e) { /* selects and buttons */ } } }
    }
    document.title = (ui.route.name === 'form' && S.forms[ui.route.formId] ? S.forms[ui.route.formId].label + ' - ' : '') + 'Executive MBO Management System - Doosan Bobcat';
  }

  /* ---------- start ---------- */

  function crash(msg) {
    noteError(msg);
    if ($('#crash')) return;
    document.body.appendChild(h('div', { id: 'crash' }, h('span', { class: 'grow' }, 'This screen could not be drawn. The saved data is kept. Click Reload. ' + (msg || '')),
      h('button', { type: 'button', onclick: function () { location.hash = '#overview'; location.reload(); } }, 'Reload'),
      h('button', { type: 'button', onclick: function () { wipeSaved(); location.hash = '#overview'; location.reload(); } }, 'Reset the sample data')));
  }
  window.addEventListener('error', function (e) { crash(e.message + (e.lineno ? ' (line ' + e.lineno + ')' : '')); });

  /* Steps for automated click-through checks:  ?t=click:<css>;type:<css>=<text>;key:<css>=<key>;hover:<css> */
  function runSteps(spec) {
    spec.split(';').forEach(function (step) {
      var i = step.indexOf(':'), verb = step.slice(0, i), rest = step.slice(i + 1), eq = rest.lastIndexOf('='), sel = eq > 0 && verb !== 'click' && verb !== 'hover' ? rest.slice(0, eq) : rest, val = eq > 0 ? rest.slice(eq + 1) : '';
      var el = document.querySelector(sel);
      if (!el) { crash('Step target not found: ' + sel); return; }
      if (verb === 'hover') {          /* checks only: show the hover look of an element in a still screenshot */
        Array.prototype.forEach.call(document.styleSheets, function (sheet) {
          Array.prototype.slice.call(sheet.cssRules).forEach(function (r) {
            if (r.selectorText && r.selectorText.indexOf(':hover') >= 0) sheet.insertRule(r.cssText.replace(/:hover/g, '.hov'), sheet.cssRules.length);
          });
        });
        el.classList.add('hov');
        return;
      }
      if (verb === 'reopen') { openData(dataText()); renderQueued = false; return; }      /* checks only: open the current data as a data file */
      if (verb === 'click') el.click();
      else if (verb === 'type') { el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new Event('blur')); }
      else if (verb === 'key') el.dispatchEvent(new KeyboardEvent('keydown', { key: val, bubbles: true, ctrlKey: val === 'z' || val === '9' }));
      renderQueued = false;
      render();
    });
  }

  function start() {
    S = demoForms(load());
    S.note = ''; S.viewOnly = false;
    if (M.ADMINS.indexOf(S.user) < 0) S.user = M.ADMINS[0];
    loadView();
    S.viewOnly = reading();
    /* a reader who tries to type gets an answer: a click on a field of the MBO panel, a double click on a number in a table */
    document.addEventListener('click', function (e) { if (reading() && e.target.closest && e.target.closest('#panel .field, #panel .pscores .pr, #panel .p-head') && !e.target.closest('button')) readingSays(); });
    /* the second press of a double click: the first click opens the MBO panel and draws the page again, so no "dblclick" arrives on the number */
    document.addEventListener('mousedown', function (e) { if (reading() && e.detail === 2 && e.target.closest && e.target.closest('.tbl tbody td') && !e.target.closest('button, a')) readingSays(); });
    applyView();
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      applyView();
      if ($('#dlg').open) dialogFit();
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        var tag = document.activeElement && document.activeElement.tagName;
        if (!ui.edit && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') scheduleRender();      /* typed text that is not saved yet is never drawn over */
      }, 150);
    });
    window.addEventListener('beforeprint', function () { ui.printing = true; render(); });
    window.addEventListener('afterprint', function () { ui.printing = false; render(); });
    document.addEventListener('mousedown', function () { pointerDown = true; }, true);
    document.addEventListener('mouseup', function () { pointerDown = false; }, true);
    window.addEventListener('blur', function () { pointerDown = false; });
    ui.route = parseHash();
    ui.debug = params.get('debug') === '1';
    ui.animPage = true;
    $('#dlg').addEventListener('cancel', function (e) { e.preventDefault(); closeDialog(); });
    $('#dlg').addEventListener('input', dialogFit);
    $('#dlg').addEventListener('click', function () { setTimeout(function () { if ($('#dlg').open) dialogFit(); }, 0); });
    render();
    var onNow = $('.rail-form.on');
    if (onNow && onNow.scrollIntoView) onNow.scrollIntoView({ block: 'nearest' });
    window.addEventListener('hashchange', function () { var r = parseHash(); if (hashOf(r) !== hashOf(ui.route)) { endMeeting(true); ui.route = r; ui.panel = null; ui.edit = null; ui.animPage = true; render(); } });
    document.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName, typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key === '9') { e.preventDefault(); toggleDebug(); return; }      /* hidden: debug mode */
      if ($('#dlg').open) return;
      if (e.key === 'Escape' && !ui.edit) { if (ui.panel) closePanel(); else if (ui.meeting) endMeeting(); }
      /* Enter moves to the next number and opens it. Ctrl+Z there, with nothing typed yet, means "take back the change just made",
         not "undo typing": the open number has no typing to undo. Once something is typed, Ctrl+Z is the field's own undo. */
      var untouched = typing && e.target.dataset && e.target.dataset.editing && e.target.value === e.target.dataset.start;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z') && (!typing || untouched)) { e.preventDefault(); undo(); }
    });
    var seen = false;
    try { seen = !!localStorage.getItem(SEEN); } catch (e) { /* ignore */ }
    if (STILL) document.head.appendChild(h('style', null, '*,*::before,*::after,::backdrop{animation:none!important;transition:none!important}'));
    if (params.has('t')) runSteps(params.get('t'));
    else if (!seen && !params.has('noguide')) dlgGuide();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
