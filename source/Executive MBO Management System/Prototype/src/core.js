/* Executive MBO Management System - core engine.
   Pure data rules: no page access. Runs in the browser and in Node (tests).
   Every change goes through a function here, and every one of them writes the change log (G7). */
(function (root) {
  'use strict';

  var YEAR = 2027;
  var SCHEMA = 14;               /* raise when the shape of the saved data changes; older saved data is then not loaded */

  var PHASES = [
    { id: 'draft', name: 'Draft', note: 'MBOs, targets and weights are being set.' },
    { id: 'locked', name: 'Locked', note: 'Targets and weights are locked. Forecasts can be entered.' },
    { id: 'scoring', name: 'Scoring', note: 'Forecasts and scores can be entered.' },
    { id: 'closed', name: 'Closed', note: 'The year is a closed record, for reading only.' }
  ];

  /* Scope: North America only. It starts with the President of North America, then the NA executives.
     name = the weight column, group = the heading over the MBOs, region = what the MBO's Region field says. */
  var REGIONS = [
    { id: 'PRES', name: 'President NA', short: 'President', group: 'President, North America', region: 'North America' },
    { id: 'NA', name: 'NA executives', short: 'NA', group: 'North America executives', region: 'North America' }
  ];

  var LEVELS = {
    cascaded: { id: 'cascaded', name: 'Cascaded', long: 'Cascaded from CEO or region head', colour: 'Gray' },
    shared: { id: 'shared', name: 'Shared', long: 'The same as other VPs', colour: 'Green' },
    individual: { id: 'individual', name: 'Individual', long: 'Individual', colour: 'White' }
  };
  var LEVEL_ORDER = ['cascaded', 'shared', 'individual'];

  /* The three admins. The executives, goals and numbers stay numbered placeholders. */
  var ADMINS = ['Aaron', 'Lexi', 'Gust'];

  /* Goal fields: plain-word label, and whether the value is a number. */
  var FIELDS = {
    title: { label: 'Objective' },
    initiative: { label: 'Strategic initiative' },
    level: { label: 'Level' },
    theme: { label: 'CEO Strategic Objective' },
    successNow: { label: 'Definition of success (' + YEAR + ')' },
    successLong: { label: 'Definition of success (mid to long term)' },
    kpi: { label: 'KPI' },
    /* free: a result. Most are numbers; some are a short description ("3 sites doing X"). Both are kept as typed. */
    prior: { label: (YEAR - 1) + ' actual', num: true, free: true },
    rationale: { label: 'Rationale for target' },
    threshold: { label: 'Threshold (90)', num: true, free: true },
    target: { label: 'Target (100)', num: true, free: true },
    cap: { label: 'Cap (120)', num: true, free: true },
    fc10: { label: 'Forecast FC10', num: true, free: true },
    fc11: { label: 'Forecast FC11', num: true, free: true },
    myhr: { label: 'MyHR forecast score', num: true },
    scoreRationale: { label: 'Rationale for score' },
    milestonesNow: { label: 'Milestones (' + YEAR + ')' },
    milestonesLong: { label: 'Milestones (mid to long term)' }
  };
  /* What each phase lets an admin change. */
  var PLAN_FIELDS = ['title', 'initiative', 'level', 'theme', 'successNow', 'successLong', 'kpi', 'prior',
    'rationale', 'threshold', 'target', 'cap', 'milestonesNow', 'milestonesLong'];
  var FORECAST_FIELDS = ['fc10', 'fc11', 'myhr'];
  var TARGET_FIELDS = ['threshold', 'target', 'cap'];

  var SCORE_SETS = [
    /* own: each executive has their own score, also on an MBO that several executives have. All three are: on a shared MBO an
       executive is reviewed and scored for their own part in it (decision 107). A set without "own" would be kept on the MBO itself. */
    { id: 'self', name: 'Self-evaluation', short: 'Self', note: 'Entered for the executive', own: true },
    { id: 'review', name: 'Private review', short: 'Private', note: 'Never shown to an executive', priv: true, own: true },
    { id: 'final', name: 'President final', short: 'Final', note: 'The official score', own: true }
  ];

  var MAX_NUMBER = 1e12;

  /* ---------- small helpers ---------- */

  var clock = function () { return new Date().toISOString(); };
  function setClock(fn) { clock = fn; }
  function now() { return clock(); }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function round2(n) { return Math.round(n * 100) / 100; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* '20', '20%', '1,200', ' 3.5 ' -> number. '' -> null. Anything else -> undefined (not a number).
     A comma is read only as a thousands separator ('1,200'); '1,5' is refused, never read as 15. */
  function parseNum(s) {
    if (s === null || s === undefined) return null;
    if (typeof s === 'number') return (isFinite(s) && Math.abs(s) <= MAX_NUMBER) ? round2(s) : undefined;
    var t = String(s).replace(/\s/g, '').replace(/%$/, '');
    if (t === '') return null;
    if (t.indexOf(',') >= 0) {
      if (!/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return undefined;
      t = t.replace(/,/g, '');
    }
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t) || /\.$/.test(t)) return undefined;
    var n = parseFloat(t);
    if (!isFinite(n) || Math.abs(n) > MAX_NUMBER) return undefined;
    return round2(n);
  }

  /* A result that is typed: a number, or a short description of a condition.
     '1,200' -> 1200. '3 sites doing X' -> that text. '' -> null.
     undefined when it is written like a number but is not one ('12,5', '1..2'): a typing slip is never kept as text. */
  var MAX_TEXT = 200;
  function parseValue(s) {
    if (s === null || s === undefined) return null;
    if (typeof s === 'number') return parseNum(s);
    var t = String(s).replace(/\s+/g, ' ').trim();
    if (t === '') return null;
    var n = parseNum(t);
    if (n !== undefined) return n;
    if (/^[\d\s.,+\-%]+$/.test(t)) return undefined;
    return t;
  }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  function fmt(n) {
    if (n === null || n === undefined || n === '') return '';
    if (typeof n !== 'number') return String(n);
    if (!isFinite(n)) return '';
    var s = String(round2(n));
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }
  function pct(n) { return (n === null || n === undefined) ? '' : fmt(n) + '%'; }

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(iso) {
    var d = new Date(iso);
    return MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();          /* Nov 25, 2026 */
  }
  function fmtShort(iso) {
    var d = new Date(iso);
    return MONTHS[d.getMonth()] + ' ' + d.getDate();
  }
  function fmtTime(iso) {
    var d = new Date(iso);
    var hh = d.getHours();
    return (hh % 12 || 12) + ':' + pad(d.getMinutes()) + (hh < 12 ? ' AM' : ' PM');          /* 3:49 PM */
  }
  function fmtDateTime(iso) { return fmtDate(iso) + ', ' + fmtTime(iso); }

  function phaseOf(state) {
    for (var i = 0; i < PHASES.length; i++) if (PHASES[i].id === state.meta.phase) return PHASES[i];
    return PHASES[0];
  }
  function phaseIndex(id) {
    for (var i = 0; i < PHASES.length; i++) if (PHASES[i].id === id) return i;
    return 0;
  }
  function regionOf(id) {
    for (var i = 0; i < REGIONS.length; i++) if (REGIONS[i].id === id) return REGIONS[i];
    return { id: id, name: id, short: id, group: id, region: id };
  }

  /* On screen an MBO is one objective (called "goal" in this code), and an executive's set of MBOs is an "MBO sheet" ("form" here). */
  function goalCode(goal) { return 'MBO ' + pad(goal.no); }
  function goalLabel(goal) { return goalCode(goal) + ': ' + goal.title; }

  /* ---------- reading ---------- */

  function findItem(form, goalId) {
    for (var i = 0; i < form.items.length; i++) if (form.items[i].goalId === goalId) return form.items[i];
    return null;
  }

  /* The standard weight for a goal on this MBO (set per group in the cascade map), or null when the goal has none. */
  function regionDefault(state, form, goal) {
    var w = goal.regionWeights ? goal.regionWeights[form.region] : undefined;
    return (w === undefined || w === null) ? null : w;
  }

  /* The weight that counts: the MBO's own weight when set, else the standard weight. */
  function weightOf(state, form, item) {
    if (item.weight !== null && item.weight !== undefined) return item.weight;
    var d = regionDefault(state, form, state.goals[item.goalId]);
    return d === null ? 0 : d;
  }

  function isFlagged(state, form, item) {
    var d = regionDefault(state, form, state.goals[item.goalId]);
    return d !== null && item.weight !== null && item.weight !== undefined && item.weight !== d;
  }

  function formTotal(state, formId) {
    var form = state.forms[formId], t = 0;
    form.items.forEach(function (it) { t += weightOf(state, form, it); });
    return round2(t);
  }

  function formFlags(state, formId) {
    var form = state.forms[formId];
    return form.items.filter(function (it) { return isFlagged(state, form, it); });
  }

  /* Weight per level on one MBO: { cascaded, shared, individual }. */
  function formMix(state, formId) {
    var form = state.forms[formId], mix = { cascaded: 0, shared: 0, individual: 0 };
    form.items.forEach(function (it) {
      mix[state.goals[it.goalId].level] = round2(mix[state.goals[it.goalId].level] + weightOf(state, form, it));
    });
    return mix;
  }

  /* The master list in reading order: cascaded first, then shared, then individual; by number inside each group. */
  function sortedGoals(state) {
    return state.goalOrder.slice().sort(function (a, b) {
      var ga = state.goals[a], gb = state.goals[b];
      return (LEVEL_ORDER.indexOf(ga.level) - LEVEL_ORDER.indexOf(gb.level)) || (ga.no - gb.no);
    });
  }

  /* Every MBO that carries a goal, in order: [{ form, item, weight }]. */
  function carriers(state, goalId) {
    var out = [];
    state.formOrder.forEach(function (fid) {
      var form = state.forms[fid], it = findItem(form, goalId);
      if (it) out.push({ form: form, item: it, weight: weightOf(state, form, it) });
    });
    return out;
  }

  function readiness(state) {
    var off = [], flags = 0, flagged = [], agreed = 0, people = {};
    state.formOrder.forEach(function (fid) {
      var form = state.forms[fid], t = formTotal(state, fid), fl = formFlags(state, fid);
      if (t !== 100) off.push({ form: form, total: t });
      flags += fl.length;
      fl.forEach(function (it) { flagged.push({ form: form, item: it }); });
      if (form.agreed) agreed++;
      people[form.name] = true;
    });
    return { forms: state.formOrder.length, ok: state.formOrder.length - off.length, off: off, flags: flags, flagged: flagged,
      agreed: agreed, people: Object.keys(people).length };
  }

  function scoreTotal(state, item, setId) {
    var s = scoreOf(state, item, setId);
    if (!s || (s.impact === null && s.mgmt === null)) return null;
    return round2((s.impact || 0) + (s.mgmt || 0));
  }

  /* MBO score for one score set = sum of weight x (Impact + Mgmt).
     score is only given when every goal is scored (complete); partial is the sum so far. */
  function formScore(state, formId, setId) {
    var form = state.forms[formId], sum = 0, done = 0;
    form.items.forEach(function (it) {
      var t = scoreTotal(state, it, setId);
      if (t !== null) { sum += weightOf(state, form, it) / 100 * t; done++; }
    });
    var complete = done === form.items.length && done > 0;
    return { score: complete ? round2(sum) : null, partial: done ? round2(sum) : null, done: done, of: form.items.length, complete: complete };
  }

  function lastChange(state, formId) {
    var form = state.forms[formId], ids = {};
    form.items.forEach(function (it) { ids[it.goalId] = true; });
    for (var i = state.log.length - 1; i >= 0; i--) {
      var e = state.log[i];
      if (e.formId === formId || (e.goalId && ids[e.goalId] && !e.formId)) return e;
    }
    return null;
  }

  /* ---------- what may be edited ---------- */

  function canEditField(state, field) {
    if (state.viewOnly) return false;          /* in use by another admin: everything can be read, nothing changed */
    var p = state.meta.phase;
    if (p === 'draft') return PLAN_FIELDS.indexOf(field) >= 0;
    if (p === 'locked') return FORECAST_FIELDS.indexOf(field) >= 0;
    if (p === 'scoring') return FORECAST_FIELDS.indexOf(field) >= 0 || field === 'scoreRationale';
    return false;
  }
  function canEditPlan(state) { return !state.viewOnly && state.meta.phase === 'draft'; }
  function canEditScores(state) { return !state.viewOnly && state.meta.phase === 'scoring'; }
  function showsForecast(state) { return state.meta.phase !== 'draft'; }

  /* ---------- writing (each one logs) ---------- */

  function log(state, e) {
    e.id = ++state.seq;
    e.t = clock();
    e.who = state.user;
    if (state.note) e.note = state.note;
    state.log.push(e);
    return e;
  }

  function show(field, v) {
    if (v === null || v === undefined || v === '') return '(empty)';
    if (field === 'level') return LEVELS[v] ? LEVELS[v].name : String(v);
    return typeof v === 'number' ? fmt(v) : String(v);
  }

  /* An MBO that was agreed with its executive is no longer "agreed" once it changes. One log line for all of them. */
  function withdraw(state, forms, why) {
    var hit = forms.filter(function (f) { return !!f.agreed; });
    if (!hit.length) return 0;
    hit.forEach(function (f) { if (f.agreed.sig) f.agreedWas = f.agreed; f.agreed = null; });
    log(state, { kind: 'agree', formId: hit.length === 1 ? hit[0].id : undefined, formIds: hit.map(function (f) { return f.id; }),
      where: hit.length === 1 ? hit[0].label : hit.length + ' executives', field: 'No longer marked as agreed', old: 'Agreed', now: why });
    return hit.length;
  }

  /* What an executive agreed to: which MBOs, the weight of each, and the threshold, target and cap of each. */
  function agreeSig(state, form) {
    return form.items.map(function (it) {
      var g = state.goals[it.goalId];
      return it.goalId + ':' + weightOf(state, form, it) + ':' + JSON.stringify([g.threshold, g.target, g.cap]);
    }).sort().join('|');
  }
  /* A change took the mark "agreed" away. When later changes bring the MBOs back to exactly what was agreed, the mark returns
     with its first date: the executive agreed to these MBOs. Called after every change (act in app.js). Returns the executives. */
  function reagree(state) {
    if (!canEditPlan(state)) return [];
    var back = [];
    state.formOrder.forEach(function (id) {
      var f = state.forms[id], was = f.agreedWas;
      if (!was || f.agreed || was.sig !== agreeSig(state, f) || formTotal(state, id) !== 100) return;
      f.agreed = was; delete f.agreedWas;
      back.push(f);
      log(state, { kind: 'agree', formId: id, where: f.label, field: 'Marked as agreed again', old: '', now: 'The MBOs are as agreed on ' + fmtDate(was.t) });
    });
    return back;
  }
  /* The executives whose mark "agreed" a change to this MBO's threshold, target or cap takes away. */
  function agreedWith(state, goalId) {
    return carriers(state, goalId).map(function (c) { return c.form; }).filter(function (f) { return !!f.agreed; });
  }

  /* Change one field of a master-list goal. The change reaches every MBO that carries the goal.
     Returns { entries, forms, withdrawn } or null when nothing changed. */
  function setGoalField(state, goalId, field, value) {
    var goal = state.goals[goalId];
    if (!goal || !FIELDS[field] || !canEditField(state, field)) return null;
    if (typeof value === 'string') value = value.replace(/\s+$/, '');
    if (FIELDS[field].free && typeof value === 'string') {
      value = parseValue(value);
      if (value === undefined) return { error: 'That is not a number. Use digits, for example 1,200 or 12.5, or describe the result in words.' };
      if (typeof value === 'string' && value.length > MAX_TEXT) return { error: 'A description can be up to ' + MAX_TEXT + ' characters.' };
    }
    if (value === '' && FIELDS[field].num) value = null;
    if (value === undefined) return null;
    var old = goal[field];
    if ((old === undefined ? null : old) === (value === undefined ? null : value)) return null;
    var car = carriers(state, goalId), n = car.length;
    var entries = [];
    goal[field] = value;
    entries.push(log(state, { kind: 'goal', goalId: goalId, where: goalLabel(goal), field: FIELDS[field].label,
      old: show(field, old), now: show(field, value), forms: n }));
    if (field === 'level' && value === 'individual') {   /* an individual goal keeps the weights as set on each MBO */
      car.forEach(function (c) { if (c.item.weight === null) c.item.weight = c.weight; });
      goal.regionWeights = {};
    }
    var withdrawn = TARGET_FIELDS.indexOf(field) >= 0
      ? withdraw(state, car.map(function (c) { return c.form; }), goalCode(goal) + ' ' + FIELDS[field].label.toLowerCase() + ' changed') : 0;
    return { entries: entries, forms: n, withdrawn: withdrawn };
  }

  /* Threshold, target and cap are three numbers an admin types, each on its own: there is no rule that makes one from another.
     They run in one direction: up (more is better) or down (less is better, a scrap rate). Anything else is most likely a typing slip.
     False when one of them is empty. */
  function outOfOrder(goal) {
    var a = goal.threshold, t = goal.target, c = goal.cap;
    if (!isNum(a) || !isNum(t) || !isNum(c)) return false;      /* a number is missing, or one of them is a description in words */
    return !((a <= t && t <= c) || (a >= t && t >= c));
  }

  function badWeight(v) { return typeof v !== 'number' || !isFinite(v) || v < 0 || v > 100; }

  /* Set a goal's weight on one MBO. A weight equal to the standard weight is simply "the standard weight". */
  function setWeight(state, formId, goalId, value) {
    if (!canEditPlan(state)) return null;
    var form = state.forms[formId], it = form && findItem(form, goalId);
    if (!it || value === undefined || value === null) return null;      /* an emptied cell changes nothing: 0% is typed as 0 */
    if (badWeight(value)) return { error: 'A weight is a number from 0 to 100.' };
    var goal = state.goals[goalId];
    var old = weightOf(state, form, it);
    if (old === value) return null;
    var d = regionDefault(state, form, goal);
    it.weight = (d !== null && d === value) ? null : value;
    var e = log(state, { kind: 'weight', formId: formId, goalId: goalId, where: form.label + ' / ' + goalLabel(goal),
      field: 'Weight', old: pct(old), now: pct(value) });
    var withdrawn = withdraw(state, [form], 'Weight of ' + goalCode(goal) + ' changed');
    return { entries: [e], total: formTotal(state, formId), flagged: isFlagged(state, form, it), regionWeight: d, withdrawn: withdrawn };
  }

  /* Set a group's standard weight for a goal. MBOs that have not set their own weight follow it. */
  function setRegionWeight(state, goalId, regionId, value) {
    if (!canEditPlan(state) || value === undefined) return null;
    if (value !== null && badWeight(value)) return { error: 'A weight is a number from 0 to 100.' };
    var goal = state.goals[goalId];
    var old = goal.regionWeights[regionId];
    old = (old === undefined) ? null : old;
    if (old === value) return null;
    var followers = [];
    carriers(state, goalId).forEach(function (c) {
      if (c.form.region !== regionId) return;
      if (c.item.weight === null) { if (value === null) c.item.weight = old; else followers.push(c.form); }
      /* A weight set for one executive stays that executive's weight, also while the standard weight happens to be the same number.
         (It used to be turned into "the standard weight" here; a second change of the standard weight then took it along.) */
    });
    if (value === null) delete goal.regionWeights[regionId]; else goal.regionWeights[regionId] = value;
    var e = log(state, { kind: 'cascade', goalId: goalId, where: goalLabel(goal),
      field: 'Standard weight, ' + regionOf(regionId).name, old: old === null ? '(none)' : pct(old),
      now: value === null ? '(none)' : pct(value), forms: followers.length });
    var withdrawn = withdraw(state, followers, 'Standard weight of ' + goalCode(goal) + ' changed');
    return { entries: [e], forms: followers.length, withdrawn: withdrawn };
  }

  function addGoalToForm(state, formId, goalId) {
    if (!canEditPlan(state)) return null;
    var form = state.forms[formId], goal = state.goals[goalId];
    if (!form || !goal || findItem(form, goalId)) return null;
    var d = regionDefault(state, form, goal);
    var it = newItem(goalId, d === null ? 0 : null);
    /* keep the template order: cascaded, then shared, then individual */
    var rank = LEVEL_ORDER.indexOf(goal.level), at = form.items.length;
    for (var i = 0; i < form.items.length; i++) {
      if (LEVEL_ORDER.indexOf(state.goals[form.items[i].goalId].level) > rank) { at = i; break; }
    }
    form.items.splice(at, 0, it);
    var e = log(state, { kind: 'form', formId: formId, goalId: goalId, where: form.label, field: 'MBO added',
      old: '', now: goalLabel(goal) + ' at ' + pct(weightOf(state, form, it)) });
    withdraw(state, [form], goalCode(goal) + ' added');
    return { entries: [e], total: formTotal(state, formId) };
  }

  /* Say which executives have an MBO: formIds is the whole list. Executives not on it lose the MBO, executives new on it get it at the
     standard weight. One call for the dialog "Executives with this MBO". */
  function setCarriers(state, goalId, formIds) {
    if (!canEditPlan(state)) return null;
    var goal = state.goals[goalId], want = {}, n = 0;
    if (!goal) return null;
    (formIds || []).forEach(function (id) { if (state.forms[id] && !want[id]) { want[id] = true; n++; } });
    if (goal.level === 'individual' && n > 1) return { error: 'An individual MBO is for one executive.' };
    var entries = [], added = [], removed = [];
    state.formOrder.forEach(function (fid) {
      var has = !!findItem(state.forms[fid], goalId), r;
      if (want[fid] && !has) { r = addGoalToForm(state, fid, goalId); if (r) { entries = entries.concat(r.entries); added.push(state.forms[fid]); } }
      if (!want[fid] && has) { r = removeGoalFromForm(state, fid, goalId); if (r) { entries = entries.concat(r.entries); removed.push(state.forms[fid]); } }
    });
    return entries.length ? { entries: entries, added: added, removed: removed } : null;
  }

  function removeGoalFromForm(state, formId, goalId) {
    if (!canEditPlan(state)) return null;
    var form = state.forms[formId], it = form && findItem(form, goalId);
    if (!it) return null;
    var goal = state.goals[goalId], w = weightOf(state, form, it);
    form.items.splice(form.items.indexOf(it), 1);
    var e = log(state, { kind: 'form', formId: formId, goalId: goalId, where: form.label, field: 'MBO removed',
      old: goalLabel(goal) + ' at ' + pct(w), now: '' });
    withdraw(state, [form], goalCode(goal) + ' removed');
    return { entries: [e], total: formTotal(state, formId) };
  }

  function nextGoalNo(state) {
    var n = 0;
    state.goalOrder.forEach(function (id) { if (state.goals[id].no > n) n = state.goals[id].no; });
    return n + 1;
  }

  /* A set without "own" would be kept on the MBO, the same for everyone who has it. Today every set is "own": kept on the MBO line of
     the executive (decision 107). Which set is which is said once, in SCORE_SETS. */
  function blankScores() {
    var o = {};
    SCORE_SETS.forEach(function (s) { if (!s.own) o[s.id] = { impact: null, mgmt: null }; });
    return o;
  }
  function newItem(goalId, weight) {
    var it = { goalId: goalId, weight: weight };
    SCORE_SETS.forEach(function (s) { if (s.own) it[s.id] = { impact: null, mgmt: null }; });
    return it;
  }
  function setOf(id) { return SCORE_SETS.filter(function (s) { return s.id === id; })[0]; }
  /* The two numbers of one score set for one MBO line: { impact, mgmt }. */
  function scoreOf(state, item, setId) {
    var set = setOf(setId), goal = state.goals[item.goalId];
    if (!set) return null;
    return set.own ? (item[setId] || null) : ((goal && goal.scores && goal.scores[setId]) || null);
  }

  /* Add a new goal to the master list. */
  function addGoal(state, fields) {
    if (!canEditPlan(state)) return null;
    var no = nextGoalNo(state), id = 'G' + pad(no);
    while (state.goals[id]) { no++; id = 'G' + pad(no); }
    var val = function (v) { return isNum(v) ? round2(v) : (typeof v === 'string' && v ? v.slice(0, MAX_TEXT) : null); };
    var t = val(fields.target);
    var goal = {
      id: id, no: no, level: fields.level || 'individual', theme: fields.theme || '',
      initiative: fields.initiative || '', title: fields.title || 'New MBO',
      successNow: '', successLong: '', kpi: fields.kpi || '', prior: null, rationale: '',
      threshold: val(fields.threshold), target: t, cap: val(fields.cap), fc10: null, fc11: null, myhr: null,      /* threshold and cap are typed or pasted: no rule fills them in */
      milestonesNow: '', milestonesLong: '', scoreRationale: '', regionWeights: {}, scores: blankScores()
    };
    state.goals[id] = goal;
    state.goalOrder.push(id);
    var e = log(state, { kind: 'goal', goalId: id, where: goalLabel(goal), field: 'MBO created', old: '', now: LEVELS[goal.level].name + (t === null ? '' : ', target ' + fmt(t)) });
    return { entries: [e], goal: goal };
  }

  /* Rows pasted from Excel (tab between cells, one MBO per line). What each column is, is in `cols`: a list of
     'title' | 'initiative' | 'kpi' | 'threshold' | 'target' | 'cap' | '' (not used), one for each pasted column.
     Without `cols` it is read from a heading row when there is one, and guessed from the number of columns when there is none:
     up to four columns are Objective, Strategic initiative, KPI, Target, as before.
     Returns { rows: [{ title, initiative, kpi, threshold, target, cap, cells, problem }], cols, width, good, more, same, extra, heading }. Nothing is changed here. */
  var PASTE_COLS = [['title', 'Objective'], ['initiative', 'Strategic initiative'], ['kpi', 'KPI'], ['threshold', 'Threshold'], ['target', 'Target'], ['cap', 'Cap']];
  function pasteHeading(cells) {
    var out = cells.map(function (c) {
      var t = c.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
      if (/^objectives?( and definition of success)?$/.test(t) || t === 'mbo' || t === 'mbos') return 'title';
      if (/^(key )?strategic initiatives?$/.test(t) || t === 'initiative') return 'initiative';
      if (t === 'kpi' || t === 'kpis') return 'kpi';
      if (t === 'threshold') return 'threshold';
      if (t === 'target') return 'target';
      if (t === 'cap') return 'cap';
      return '';
    });
    return out[0] === 'title' || out.filter(Boolean).length >= 2 && out.indexOf('title') >= 0 ? out : null;
  }
  function parseGoalRows(text, state, cols) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n'), rows = [], more = 0, good = 0, same = 0, extra = 0, seen = {}, width = 0, heading = false;
    /* the objectives that are in the master list already: a pasted row with the same words is still created, but it is pointed out */
    if (state) state.goalOrder.forEach(function (id) { var g = state.goals[id]; seen[String(g.title).toLowerCase()] = goalCode(g); });
    var table = [];
    lines.forEach(function (line) {
      var c = line.split('\t').map(function (x) { return x.replace(/\s+/g, ' ').trim(); });
      while (c.length && !c[c.length - 1]) c.pop();
      if (c.length) table.push(c);
    });
    var head = table.length ? pasteHeading(table[0]) : null;
    if (head) { table.shift(); heading = true; }
    table.forEach(function (c) { width = Math.max(width, c.length); });
    if (!cols) {
      if (head) cols = head;
      else {
        var numeric = function (i) { var n = 0, all = 0; table.forEach(function (c) { if (c[i]) { all++; if (isNum(parseValue(c[i]))) n++; } }); return all > 0 && n === all; };
        /* three columns of numbers at the end are threshold, target and cap. Anything else is read as before: the first four columns */
        if (width === 5 && numeric(2) && numeric(3) && numeric(4)) cols = ['title', 'kpi', 'threshold', 'target', 'cap'];
        else if (width === 6 && numeric(3) && numeric(4) && numeric(5)) cols = ['title', 'initiative', 'kpi', 'threshold', 'target', 'cap'];
        else cols = ['title', 'initiative', 'kpi', 'target'];
      }
    }
    cols = cols.slice(0, Math.max(width, 0));
    while (cols.length < width) cols.push('');
    var at = {};
    cols.forEach(function (f, i) { if (f && at[f] === undefined) at[f] = i; else if (f) cols[i] = ''; });      /* one column for each thing */
    table.forEach(function (c) {
      if (rows.length >= 200) { more++; return; }
      var get = function (f) { return at[f] === undefined || c[at[f]] === undefined ? '' : c[at[f]]; };
      var row = { title: get('title'), initiative: get('initiative'), kpi: get('kpi'), cells: c, problem: '' }, bad = '';
      TARGET_FIELDS.forEach(function (f) {
        var v = parseValue(get(f));      /* a number, or a result described in words */
        row[f] = v === undefined ? null : v;
        if (v === undefined && !bad) bad = { threshold: 'Threshold', target: 'Target', cap: 'Cap' }[f] + ' is not a number';
        if (typeof v === 'string' && v.length > MAX_TEXT) bad = 'Text over 200 characters';
      });
      if (!row.title) row.problem = 'No objective';
      else if (row.title.length > 200 || row.initiative.length > 200 || row.kpi.length > 200) row.problem = 'Text over 200 characters';
      else if (bad) row.problem = bad;
      if (c.some(function (x, i) { return x && !cols[i]; })) extra++;      /* cells in a column that is not used */
      if (!row.problem) {
        good++;
        var k = row.title.toLowerCase();
        if (seen[k]) { row.same = seen[k]; same++; } else seen[k] = 'a row above';
      }
      rows.push(row);
    });
    return { rows: rows, cols: cols, width: width, good: good, more: more, same: same, extra: extra, heading: heading };
  }

  /* Add the good rows of a paste to the master list. */
  function addGoals(state, rows, level) {
    if (!canEditPlan(state)) return null;
    var entries = [], goals = [];
    (rows || []).forEach(function (r) {
      if (!r || r.problem || !r.title) return;
      var res = addGoal(state, { title: r.title, initiative: r.initiative, kpi: r.kpi, threshold: r.threshold, target: r.target, cap: r.cap, level: LEVELS[level] ? level : 'individual' });
      if (res) { entries = entries.concat(res.entries); goals.push(res.goal); }
    });
    return goals.length ? { entries: entries, goals: goals } : null;
  }

  /* Delete a goal from the master list. Only a goal that no MBO carries can go. */
  function deleteGoal(state, goalId) {
    if (!canEditPlan(state)) return null;
    var goal = state.goals[goalId];
    if (!goal || carriers(state, goalId).length) return null;
    delete state.goals[goalId];
    state.goalOrder.splice(state.goalOrder.indexOf(goalId), 1);
    var e = log(state, { kind: 'goal', where: goalLabel(goal), field: 'MBO deleted', old: LEVELS[goal.level].name, now: '' });
    return { entries: [e] };
  }

  /* Type one score. Every score set is one for each executive (decision 107), so a score needs the executive: formId. */
  function setScore(state, goalId, setId, part, value, formId) {
    if (!canEditScores(state) || value === undefined) return null;
    if (value !== null && (typeof value !== 'number' || !isFinite(value) || value < 0 || value > 1000)) return { error: 'A score is a number from 0 to 1,000.' };
    var goal = state.goals[goalId], set = setOf(setId);
    if (!goal || !set || (part !== 'impact' && part !== 'mgmt')) return null;
    var form = set.own ? state.forms[formId] : null, item = form ? findItem(form, goalId) : null;
    if (set.own && !item) return null;
    if (!set.own && !goal.scores) goal.scores = blankScores();
    if (set.own && !item[setId]) item[setId] = { impact: null, mgmt: null };
    var box = set.own ? item[setId] : goal.scores[setId];
    var old = box[part];
    if (old === value) return null;
    box[part] = value;
    var n = set.own ? 1 : carriers(state, goalId).length;
    var e = log(state, { kind: 'score', goalId: goalId, formId: set.own ? formId : undefined, where: set.own ? form.label + ' / ' + goalLabel(goal) : goalLabel(goal),
      field: set.name + ', ' + (part === 'impact' ? 'Impact' : 'Mgmt'), old: show('', old), now: show('', value), forms: n,
      priv: !!set.priv });
    return { entries: [e], forms: n, own: !!set.own, form: form };
  }

  /* ---------- the self-review an executive sends back ----------
     An executive gets one file with their own MBOs, types a result and a comment for each, and sends them back in an email.
     Those words are part of the self-evaluation of that executive for that MBO: item.self.result and item.self.comment, beside the
     two self-evaluation scores. An admin can also type or correct them. Like scores, they change in the Scoring phase. */
  var SELF_TEXT = { result: { label: 'result', max: 200 }, comment: { label: 'comment', max: 1000 } };
  function selfText(item, field) { return item && item.self && typeof item.self[field] === 'string' ? item.self[field] : ''; }
  function tidyText(v, max) {
    return String(v === null || v === undefined ? '' : v).replace(/\r/g, '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
  }
  /* received: the words came from the executive's own reply, and the change log says so */
  function setSelfText(state, formId, goalId, field, value, received) {
    if (!canEditScores(state) || !SELF_TEXT[field]) return null;
    var form = state.forms[formId], item = form ? findItem(form, goalId) : null, goal = state.goals[goalId];
    if (!item || !goal) return null;
    var now = tidyText(value, SELF_TEXT[field].max), old = selfText(item, field);
    if (old === now) return null;
    if (!item.self) item.self = { impact: null, mgmt: null };
    item.self[field] = now;
    var e = log(state, { kind: 'score', goalId: goalId, formId: formId, where: form.label + ' / ' + goalLabel(goal),
      field: 'Self-evaluation, ' + SELF_TEXT[field].label + (received ? ' (received from the executive)' : ''), old: old, now: now });
    return { entries: [e], form: form, own: true };
  }
  /* The email with the link was copied: noted on the executive (when, by whom) and in the change log, so the overview can show who was
     sent the link and who has replied. Copying changes no MBO, so it works in every phase and is not an undo step. */
  function markSelfSent(state, formId) {
    var form = state.forms[formId];
    if (!form || state.viewOnly) return null;
    form.selfSent = { t: clock(), who: state.user };
    var e = log(state, { kind: 'export', formId: formId, where: form.label, field: 'Self-review email copied', old: '', now: form.items.length + (form.items.length === 1 ? ' MBO' : ' MBOs') });
    return { entries: [e], form: form };
  }
  /* How many MBOs of an executive have words of the executive in the self-evaluation: { done, of }. */
  function selfAnswered(form) {
    var n = 0;
    form.items.forEach(function (it) { if (selfText(it, 'result') || selfText(it, 'comment')) n++; });
    return { done: n, of: form.items.length };
  }
  /* The reference that ties a reply to one executive and one year: "MBO-2027-F12". */
  function selfRef(state, formId) { return 'MBO-' + state.meta.year + '-' + formId; }
  /* ---------- Microsoft Forms: a form of their own for each executive (decision 121) ----------
     Microsoft Forms cannot be made from outside, so the app writes a Word file for each executive that Forms turns into a form
     ("Quick import"): for each MBO a "Result" and a "Comment" question that names the MBO and its targets. The admin pastes the
     link of the finished form into the app. The answers come back as the results workbook of that form. */
  var FORMS_HOSTS = /^https:\/\/(forms\.office\.com|forms\.microsoft\.com|forms\.cloud\.microsoft|forms\.osi\.office\.net)\/\S+$/i;
  /* The questions of one executive's form, in order. A question starts with "Result for MBO 03" or "Comment on MBO 03": the same
     words are the headings of the results workbook, and that is how an answer finds its MBO. */
  function formsQuestions(state, formId) {
    var form = state.forms[formId], out = [];
    if (!form) return out;
    function v(x) { return x === null || x === undefined || x === '' ? '–' : fmt(x); }
    form.items.forEach(function (it) {
      var g = state.goals[it.goalId], name = goalCode(g) + ': ' + String(g.title).replace(/\s+/g, ' ').trim();
      var facts = (g.kpi ? 'KPI: ' + String(g.kpi).replace(/\s+/g, ' ').trim() + '. ' : '') + 'Threshold ' + v(g.threshold) + ', target ' + v(g.target) + ', cap ' + v(g.cap) + '. Weight ' + pct(weightOf(state, form, it)) + '.';
      out.push({ no: g.no, kind: 'result', title: ('Result for ' + name + ' (' + facts.replace(/\s*\n\s*/g, ' ') + ')').slice(0, 900) });
      out.push({ no: g.no, kind: 'comment', title: 'Comment on ' + name });
    });
    return out;
  }
  function formsTitle(state, formId) { return 'MBO self-review ' + state.meta.year + ' - ' + state.forms[formId].label; }
  /* What the form of an executive asks, as one short mark. Kept with the link, so the app can tell when the MBOs changed after
     the form was made (the year was opened again): the form then still asks the old questions. */
  function formsMarkOf(state, formId) {
    var t = formsQuestions(state, formId).map(function (q) { return q.title; }).join('\n'), n = 5381;
    for (var i = 0; i < t.length; i++) n = ((n * 33) ^ t.charCodeAt(i)) >>> 0;
    return n.toString(36);
  }
  /* true: a form is connected, and the MBOs, targets or weights of the executive are not what they were then */
  function formStale(state, formId) {
    var l = state.msForms && state.msForms.links && state.msForms.links[formId];
    return !!(l && state.forms[formId] && typeof l.q === 'string' && l.q !== formsMarkOf(state, formId));
  }
  /* The link of an executive's form, as the admin copied it from "Collect responses". '' takes it away.
     Pasted text may hold more than the link (a sentence, a line break): the first link in it is taken. */
  function setFormLink(state, formId, url) {
    var form = state.forms[formId];
    if (state.viewOnly || !form) return null;
    url = String(url === null || url === undefined ? '' : url).trim();
    var links = (state.msForms && state.msForms.links) || {}, had = links[formId];
    if (!url) {
      if (!had) return null;
      delete links[formId];
      return { off: true, entries: [log(state, { kind: 'export', formId: formId, where: form.label, field: 'Self-review form disconnected', old: '', now: '' })] };
    }
    var found = /https:\/\/[^\s<>"']+/i.exec(url);
    if (found) url = found[0].replace(/[.,;:!?)\]]+$/, '');
    if (!FORMS_HOSTS.test(url)) return { error: 'That is not a link to a form in Microsoft Forms. In the form, select "Collect responses", copy the link and paste it here.' };
    if (/\/(DesignPage|AnalysisPage|ShareFormPage|FormsPro)/i.test(url) || /[?&](sharetoken|analysis)=/i.test(url))
      return { error: 'This link opens the form for editing, not for answering. In the form, select "Collect responses", copy the link there and paste it here.' };
    var mark = formsMarkOf(state, formId);
    if (had && had.url === url && had.q === mark) return null;
    for (var id in links) if (id !== formId && links[id].url === url) return { error: 'This link is already the form of ' + state.forms[id].label + '. Each executive has a form of their own.' };
    if (!state.msForms) state.msForms = { links: {} };
    state.msForms.links[formId] = { url: url, t: clock(), who: state.user, q: mark };
    return { entries: [log(state, { kind: 'export', formId: formId, where: form.label, field: had ? 'Self-review form connected again' : 'Self-review form connected', old: '', now: '' })], form: form };
  }
  function formLink(state, formId) { var l = state.msForms && state.msForms.links && state.msForms.links[formId]; return l && state.forms[formId] ? l.url : ''; }
  /* A link belongs to one executive. When an undo or an earlier version takes the executive away, the link goes too, so that a
     new executive never gets the form of another. */
  function pruneFormLinks(state) {
    var links = state.msForms && state.msForms.links;
    if (links) Object.keys(links).forEach(function (id) { if (!state.forms[id]) delete links[id]; });
  }
  /* Read the results workbook of ONE executive's form: a table, first row the headings. Whose form it is: the one executive whose
     MBOs are exactly the MBOs in the headings. formId: the admin opened it for that executive; a workbook that is plainly the form
     of someone else is then refused, because executives share MBOs and the answers would fit. fileName: Forms names the workbook
     after the form ("MBO self-review 2027 - Jim Flynn(1-1).xlsx"), which tells executives with the same MBOs apart.
     -> { formId, label, by, when, answers: [{ no, result, comment, cut }], older, rows } or { error } or { none: true } (no reply in it yet) */
  function formsReplies(state, table, formId, fileName) {
    var notIt = { error: 'This is not the results workbook of a self-review form: it has no "Result for MBO" columns. In Microsoft Forms, open the form, go to Responses and use "Open results in Excel".' };
    if (!Array.isArray(table) || table.length < 1 || !Array.isArray(table[0])) return notIt;
    if (formId && !state.forms[formId]) return notIt;
    var col = {}, nos = [], whenCol, byCol, mailCol, m;
    table[0].forEach(function (h, i) {
      h = String(h === null || h === undefined ? '' : h).replace(/\s+/g, ' ').trim();
      if ((m = /^(?:\d+\s*[.)]\s*)?(result|comment)\b[^:]*?\bMBO\s*0*(\d+)\b/i.exec(h))) {
        var no = +m[2], kind = m[1].toLowerCase();
        if (!col[no]) { col[no] = {}; nos.push(no); }
        if (col[no][kind] === undefined) col[no][kind] = i;
      }
      else if (/^completion time$/i.test(h)) whenCol = i;
      else if (/^email$/i.test(h)) mailCol = i;
      else if (/^name$/i.test(h)) byCol = i;
    });
    if (!nos.length) return notIt;
    function squash(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ''); }
    var exact = state.formOrder.filter(function (id) {
      var mine = state.forms[id].items.map(function (it) { return state.goals[it.goalId].no; });
      return mine.length === nos.length && nos.every(function (n) { return mine.indexOf(n) >= 0; });
    });
    /* the executives named in the file name; "Jim Flynn (MBO 2)" wins over "Jim Flynn" */
    var file = squash(fileName), named = [], longest = 0;
    if (file) state.formOrder.forEach(function (id) {
      var k = squash(state.forms[id].label);
      if (!k || file.indexOf(k) < 0) return;
      if (k.length > longest) { longest = k.length; named = [id]; } else if (k.length === longest) named.push(id);
    });
    var byName = exact.filter(function (id) { return named.indexOf(id) >= 0; });
    if (!formId) {
      if (exact.length === 1) formId = exact[0];
      else if (byName.length === 1) formId = byName[0];
      else if (exact.length > 1) return { error: exact.length + ' executives have exactly the MBOs in this workbook. Open it from the page of the executive: "Self-review", then "Add the reply".' };
      else return { error: 'The MBOs in this workbook are not exactly the MBOs of one executive. Open it from the page of the executive: "Self-review", then "Add the reply".' };
    } else {
      var mine = state.forms[formId].items.map(function (it) { return state.goals[it.goalId].no; }), label = state.forms[formId].label;
      if (exact.length && exact.indexOf(formId) < 0)
        return { error: 'This workbook has the MBOs of ' + (exact.length === 1 ? state.forms[exact[0]].label : 'other executives') + ', not of ' + label + '.' };
      if (exact.length > 1 && byName.length === 1 && byName[0] !== formId)
        return { error: 'By its name, this workbook is of the form of ' + state.forms[byName[0]].label + ', not of ' + label + '.' };
      if (!nos.some(function (n) { return mine.indexOf(n) >= 0; })) return { error: 'No MBO in this workbook is an MBO of ' + label + '.' };
    }
    var form = state.forms[formId];
    function cell(r, i) { var v = i === undefined ? '' : r[i]; return v === null || v === undefined ? '' : String(v); }
    function time(v) {      /* Excel keeps a date as a number of days, with no time zone: it is the time on the clock of the one who answered */
      if (typeof v === 'number' && isFinite(v)) {
        var u = new Date(Math.round((v - 25569) * 86400000));
        if (isNaN(u.getTime())) return '';
        return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds()).toISOString();
      }
      var d = new Date(String(v || '')); return isNaN(d.getTime()) ? '' : d.toISOString();
    }
    function take(raw, field, oneLine) {
      var all = tidyText(oneLine ? raw.replace(/\s*\n\s*/g, ' ') : raw, 100000), max = SELF_TEXT[field].max;
      return { text: all.slice(0, max).trim(), cut: all.length > max };
    }
    var best = null, rows = 0;
    table.slice(1).forEach(function (r) {
      if (!Array.isArray(r)) return;
      /* a reply is a row with at least one answer: a row with only an ID or a time is not one */
      if (!nos.some(function (no) { return cell(r, col[no].result).trim() !== '' || cell(r, col[no].comment).trim() !== ''; })) return;
      rows++;
      var rep = { formId: formId, label: form.label, by: cell(r, byCol).trim() || cell(r, mailCol).trim(), when: time(whenCol === undefined ? '' : r[whenCol]), older: 0,
        answers: nos.map(function (no) {
          var a = take(cell(r, col[no].result), 'result', true), c = take(cell(r, col[no].comment), 'comment', false);
          return { no: no, result: a.text, comment: c.text, cut: a.cut || c.cut };
        }) };
      if (best && !(rep.when >= best.when)) { best.older++; return; }      /* an earlier reply */
      if (best) rep.older = best.older + 1;
      best = rep;
    });
    if (!best) return { none: true, formId: formId, label: form.label };
    best.rows = rows;
    return best;
  }

  /* What accepting a reply does, without doing it: one line for each answer, with the MBO it belongs to. */
  function matchSelfReply(state, formId, answers) {
    var form = state.forms[formId];
    return (answers || []).map(function (a) {
      var item = null;
      if (form) form.items.forEach(function (it) { if (state.goals[it.goalId].no === a.no) item = it; });
      var empty = !a.result && !a.comment, goal = item ? state.goals[item.goalId] : null;
      var same = !!item && !empty && (!a.result || selfText(item, 'result') === a.result) && (!a.comment || selfText(item, 'comment') === a.comment);
      /* replaces: words that are already in the self-evaluation and are different, so the admin sees what an answer takes the place of */
      var was = [];
      if (item && !empty && !same) ['result', 'comment'].forEach(function (f) { if (a[f] && selfText(item, f) && selfText(item, f) !== a[f]) was.push(selfText(item, f)); });
      return { no: a.no, goal: goal, item: item, result: a.result, comment: a.comment, cut: !!a.cut, empty: empty, same: same, replaces: was.join('\n'),
        titleOk: !!goal };
    });
  }
  /* Accept a reply: the result and the comment of each answer go into the self-evaluation of that executive for that MBO.
     An answer left empty changes nothing, so an empty field never wipes what is already there. */
  function applySelfReply(state, formId, answers) {
    if (!canEditScores(state) || !state.forms[formId]) return null;
    var entries = [], goals = 0;
    matchSelfReply(state, formId, answers).forEach(function (a) {
      if (!a.item || a.empty) return;
      var n = entries.length;
      ['result', 'comment'].forEach(function (f) {
        if (!a[f]) return;
        var r = setSelfText(state, formId, a.item.goalId, f, a[f], true);
        if (r) entries.push(r.entries[0]);
      });
      if (entries.length > n) goals++;
    });
    if (!entries.length) return null;
    state.forms[formId].selfReply = { t: clock(), who: state.user };
    return { entries: entries, goals: goals, form: state.forms[formId] };
  }

  /* Add an executive. The executive starts with the cascaded MBOs named in fields.goals, at the standard weight (none when none is named).
     A second MBO for someone who already has one is labelled "(MBO 2)". */
  function addForm(state, fields) {
    if (!canEditPlan(state)) return null;
    var name = String((fields && fields.name) || '').replace(/\s+/g, ' ').trim();
    var position = String((fields && fields.position) || '').replace(/\s+/g, ' ').trim();
    if (!name) return { error: 'An executive needs a name.' };
    if (name.length > 60 || position.length > 60) return { error: 'Name and position can each be up to 60 characters.' };
    var same = 0, labels = {}, n = 0;
    state.formOrder.forEach(function (fid) {
      var f = state.forms[fid];
      if (f.name.toLowerCase() === name.toLowerCase()) { same++; name = f.name; if (!position) position = f.position; }   /* same person: same spelling, same position unless one is given */
      labels[f.label.toLowerCase()] = true;
      var m = /^F(\d+)$/.exec(fid);
      if (m && +m[1] > n) n = +m[1];
    });
    var k = same + 1, label = same ? name + ' (set ' + k + ')' : name;
    while (labels[label.toLowerCase()]) label = name + ' (set ' + (++k) + ')';
    var id = 'F' + pad(n + 1);
    while (state.forms[id]) id = 'F' + pad(++n + 1);
    var form = { id: id, label: label, name: name, region: 'NA', position: position, kind: 'executive', second: same > 0, agreed: null, items: [] };
    /* Not every cascaded MBO goes to every executive: the executive starts with the ones named in fields.goals, and with none when
       nothing is named. */
    var chosen = {};
    ((fields && fields.goals) || []).forEach(function (gid) { chosen[gid] = true; });
    state.goalOrder.forEach(function (gid) {
      var g = state.goals[gid];
      if (chosen[gid] && g.level === 'cascaded') form.items.push(newItem(gid, (g.regionWeights.NA === undefined || g.regionWeights.NA === null) ? 0 : null));
    });
    state.forms[id] = form;
    state.formOrder.push(id);
    var total = formTotal(state, id);
    var e = log(state, { kind: 'form', formId: id, where: label, field: 'Executive added', old: '',
      now: form.items.length ? form.items.length + (form.items.length === 1 ? ' cascaded MBO at ' : ' cascaded MBOs at ') + pct(total) : 'No MBOs yet' });
    return { entries: [e], form: form, total: total };
  }

  /* Change the executive's name (on every MBO of that executive) and the position (on this MBO). */
  function setFormDetails(state, formId, fields) {
    if (!canEditPlan(state)) return null;
    var form = state.forms[formId];
    if (!form) return null;
    var name = String((fields && fields.name) || '').replace(/\s+/g, ' ').trim();
    var position = String((fields && fields.position) || '').replace(/\s+/g, ' ').trim();
    if (!name) return { error: 'An executive needs a name.' };
    if (name.length > 60 || position.length > 60) return { error: 'Name and position can each be up to 60 characters.' };
    var entries = [];
    if (name !== form.name) {
      var old = form.name, group = [], taken = {}, clash = false;
      state.formOrder.forEach(function (fid) {
        var f = state.forms[fid];
        if (f.name === old) group.push(f);
        else { taken[f.label.toLowerCase()] = true; if (f.name.toLowerCase() === name.toLowerCase()) clash = true; }
      });
      var labels = group.map(function (f) { return f.label.indexOf(old) === 0 ? name + f.label.slice(old.length) : name; });
      labels.forEach(function (l, i) { if (taken[l.toLowerCase()] || labels.indexOf(l) !== i) clash = true; });
      if (clash) return { error: 'Another executive already has this name.' };
      group.forEach(function (f, i) { f.name = name; f.label = labels[i]; });
      entries.push(log(state, { kind: 'form', formId: formId, where: form.label, field: 'Executive name', old: old, now: name, forms: group.length }));
    }
    if (position !== form.position) {
      var was = form.position;
      form.position = position;
      entries.push(log(state, { kind: 'form', formId: formId, where: form.label, field: 'Position', old: show('', was), now: show('', position) }));
    }
    return entries.length ? { entries: entries, form: form } : null;
  }

  /* Delete an executive's MBO. Its goals stay in the master list. The President's MBO stays: the cascade starts there. */
  function deleteForm(state, formId) {
    if (!canEditPlan(state)) return null;
    var form = state.forms[formId];
    if (!form) return null;
    if (form.region !== 'NA') return { error: 'The President, North America stays in the list. The cascade starts with the MBOs of the President.' };
    var lines = form.items.length, total = formTotal(state, formId);
    delete state.forms[formId];
    if (state.msForms && state.msForms.links) delete state.msForms.links[formId];      /* the link of the form goes with the executive */
    state.formOrder.splice(state.formOrder.indexOf(formId), 1);
    var e = log(state, { kind: 'form', where: form.label, field: 'Executive deleted', old: lines + (lines === 1 ? ' MBO, ' : ' MBOs, ') + pct(total), now: '' });
    return { entries: [e], form: form, lines: lines };
  }

  /* Mark an MBO as agreed with its executive (or take the mark away). */
  function setAgreed(state, formId, on) {
    if (!canEditPlan(state)) return null;
    var form = state.forms[formId];
    if (!form || !!form.agreed === !!on) return null;
    if (on && formTotal(state, formId) !== 100) return { error: 'MBOs are marked as agreed when they add up to 100%.' };
    form.agreed = on ? { who: state.user, t: clock(), sig: agreeSig(state, form) } : null;
    delete form.agreedWas;
    var e = log(state, { kind: 'agree', formId: formId, where: form.label, field: on ? 'Marked as agreed with the executive' : 'No longer marked as agreed',
      old: on ? '' : 'Agreed', now: on ? 'Agreed' : 'Mark removed by an admin' });
    return { entries: [e] };
  }

  /* ---------- versions ---------- */

  function snapshot(state) {
    return clone({ meta: state.meta, goals: state.goals, goalOrder: state.goalOrder, forms: state.forms, formOrder: state.formOrder });
  }
  function putData(state, d) {
    d = clone(d);
    state.meta = d.meta; state.goals = d.goals; state.goalOrder = d.goalOrder; state.forms = d.forms; state.formOrder = d.formOrder;
    pruneFormLinks(state);
  }

  function saveVersion(state, name, auto, note) {
    var v = { id: 'V' + (++state.vseq), name: String(name || '').trim() || 'Untitled version', who: state.user, t: clock(),
      auto: !!auto, phase: state.meta.phase, note: String(note || '').trim(), data: snapshot(state) };
    state.versions.push(v);
    log(state, { kind: 'version', where: 'Versions', field: auto ? 'Version saved automatically' : 'Version saved', old: '', now: v.name }).t = v.t;      /* one event, one time */
    return v;
  }

  function getVersion(state, id) {
    for (var i = 0; i < state.versions.length; i++) if (state.versions[i].id === id) return state.versions[i];
    return null;
  }
  function lastVersion(state) { return state.versions.length ? state.versions[state.versions.length - 1] : null; }

  /* Is the present state already held by a saved version? Returns that version, or null. */
  function savedAs(state) {
    var now = JSON.stringify(snapshot(state));
    for (var i = state.versions.length - 1; i >= 0; i--) if (JSON.stringify(state.versions[i].data) === now) return state.versions[i];
    return null;
  }

  /* Bring back a saved version. The present state is saved first, so nothing is ever lost (H3),
     but only when no saved version already holds it: no duplicate versions. */
  function restoreVersion(state, id) {
    var v = getVersion(state, id);
    if (!v) return null;
    var held = savedAs(state);
    if (held && held.id === v.id) return { version: v, kept: null, same: true };
    var kept = held ? null : saveVersion(state, 'Before restoring "' + v.name + '"', true);
    putData(state, v.data);
    log(state, { kind: 'version', where: 'Versions', field: 'Version restored', old: '', now: v.name });
    return { version: v, kept: kept, held: held };
  }

  /* Undo: put the data back exactly as it was before one change. The change log keeps both the change and the undo. */
  function undoTo(state, data, label, ids) {
    putData(state, data);
    var e = { kind: 'undo', where: 'Undo', field: 'Change undone', old: '', now: label || 'Last change' };
    if (ids && ids.length) e.undid = ids.slice();      /* the lines of the change log that this undo takes back */
    return log(state, e);
  }

  /* Which lines of the change log were taken back by an undo: { id of the line: the undo line }. */
  function undone(state) {
    var out = {};
    state.log.forEach(function (e) { if (e.kind === 'undo' && e.undid) e.undid.forEach(function (id) { out[id] = e; }); });
    return out;
  }
  /* The change log as a table for Excel (CSV). `entries` is the list on screen, newest first. */
  function logCsv(state, entries) {
    var gone = undone(state);
    function q(v) { v = v === null || v === undefined ? '' : String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
    var rows = [['Date', 'Time', 'Who', 'Where', 'What', 'Old', 'New', 'Executives', 'Private', 'Undone', 'Note']];
    entries.forEach(function (e) {
      rows.push([fmtDate(e.t), fmtTime(e.t), e.who, e.where, e.field, e.old, e.now, e.forms > 1 ? e.forms : '', e.priv ? 'Private' : '', gone[e.id] ? 'Undone' : '', e.note || '']);
    });
    return '\ufeff' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n') + '\r\n';
  }

  /* Differences between two snapshots, in plain words: [{ where, field, old, now, priv }]. */
  function diff(a, b) {
    var out = [];
    function add(where, field, old, now, priv) { out.push({ where: where, field: field, old: old, now: now, priv: !!priv }); }
    if (a.meta.phase !== b.meta.phase) add('Year', 'Phase', PHASES[phaseIndex(a.meta.phase)].name, PHASES[phaseIndex(b.meta.phase)].name);
    var gids = {};
    a.goalOrder.concat(b.goalOrder).forEach(function (id) { gids[id] = true; });
    Object.keys(gids).sort().forEach(function (id) {
      var ga = a.goals[id], gb = b.goals[id];
      if (!ga) { add(goalLabel(gb), 'MBO created', '', LEVELS[gb.level].name); return; }
      if (!gb) { add(goalLabel(ga), 'MBO deleted', LEVELS[ga.level].name, ''); return; }
      Object.keys(FIELDS).forEach(function (f) {
        var x = ga[f] === undefined ? null : ga[f], y = gb[f] === undefined ? null : gb[f];
        if (x === '') x = null; if (y === '') y = null;
        if (x !== y) add(goalLabel(gb), FIELDS[f].label, show(f, x), show(f, y));
      });
      REGIONS.forEach(function (r) {
        var x = (ga.regionWeights || {})[r.id], y = (gb.regionWeights || {})[r.id];
        x = x === undefined ? null : x; y = y === undefined ? null : y;
        if (x !== y) add(goalLabel(gb), 'Standard weight, ' + r.name, x === null ? '(none)' : pct(x), y === null ? '(none)' : pct(y));
      });
      SCORE_SETS.forEach(function (s) {
        if (s.own) return;      /* compared for each executive, below */
        ['impact', 'mgmt'].forEach(function (p) {
          var x = ga.scores && ga.scores[s.id] ? ga.scores[s.id][p] : null, y = gb.scores && gb.scores[s.id] ? gb.scores[s.id][p] : null;
          if (x !== y) add(goalLabel(gb), s.name + ', ' + (p === 'impact' ? 'Impact' : 'Mgmt'), show('', x), show('', y), s.priv);
        });
      });
    });
    var fids = {};
    a.formOrder.concat(b.formOrder).forEach(function (id) { fids[id] = true; });
    Object.keys(fids).sort().forEach(function (fid) {
      var fa = a.forms[fid], fb = b.forms[fid];
      if (!fa || !fb) { add((fa || fb).label, fa ? 'Executive deleted' : 'Executive added', '', ''); return; }
      var sa = { goals: a.goals }, sb = { goals: b.goals }, seen = {};
      fa.items.forEach(function (it) {
        seen[it.goalId] = true;
        var other = findItem(fb, it.goalId);
        var g = b.goals[it.goalId] || a.goals[it.goalId];
        var wa = weightOf(sa, fa, it);
        if (!other) { add(fb.label, 'MBO removed', goalLabel(g) + ' at ' + pct(wa), ''); return; }
        var wb = weightOf(sb, fb, other);
        if (wa !== wb) add(fb.label + ' / ' + goalLabel(g), 'Weight', pct(wa), pct(wb));
        SCORE_SETS.forEach(function (s) {
          if (!s.own) return;
          ['impact', 'mgmt'].forEach(function (p) {
            var x = it[s.id] ? it[s.id][p] : null, y = other[s.id] ? other[s.id][p] : null;
            if (x !== y) add(fb.label + ' / ' + goalLabel(g), s.name + ', ' + (p === 'impact' ? 'Impact' : 'Mgmt'), show('', x), show('', y), s.priv);
          });
        });
        ['result', 'comment'].forEach(function (f) {      /* the executive's own words in the self-evaluation */
          var x = selfText(it, f), y = selfText(other, f);
          if (x !== y) add(fb.label + ' / ' + goalLabel(g), 'Self-evaluation, ' + f, x, y);
        });
      });
      fb.items.forEach(function (it) {
        if (seen[it.goalId]) return;
        add(fb.label, 'MBO added', '', goalLabel(b.goals[it.goalId]) + ' at ' + pct(weightOf(sb, fb, it)));
      });
      if (!!fa.agreed !== !!fb.agreed) add(fb.label, 'Agreed with the executive', fa.agreed ? 'Agreed' : 'Not yet', fb.agreed ? 'Agreed' : 'Not yet');
    });
    return out;
  }

  /* ---------- phases ---------- */

  function canMoveTo(state, phaseId) {
    if (phaseId === 'locked' && state.meta.phase === 'draft') {
      var r = readiness(state);
      if (r.off.length) return { ok: false, reason: 'The MBOs of ' + r.off.length + (r.off.length === 1 ? ' executive' : ' executives') + ' do not add up to 100%.', off: r.off };
    }
    return { ok: true };
  }

  function setPhase(state, phaseId) {
    var from = phaseOf(state), to = PHASES[phaseIndex(phaseId)];
    if (from.id === to.id || to.id !== phaseId) return null;
    if (Math.abs(phaseIndex(to.id) - phaseIndex(from.id)) !== 1) return { ok: false, reason: 'The year moves to the next phase or to the previous phase.' };
    var check = canMoveTo(state, phaseId);
    if (!check.ok) return { ok: false, reason: check.reason };
    var back = phaseIndex(to.id) < phaseIndex(from.id);
    state.meta.phase = to.id;
    state.meta.phaseBy = state.user;
    state.meta.phaseAt = clock();
    log(state, { kind: 'phase', where: 'Year ' + YEAR, field: back ? 'Phase moved back' : 'Phase', old: from.name, now: to.name });
    var v = saveVersion(state, YEAR + ' ' + to.name + ' - ' + fmtDate(clock()), true);
    return { ok: true, version: v, back: back };
  }

  /* ---------- is saved data usable? ---------- */

  function valid(state) {
    try {
      if (!state || state.schema !== SCHEMA) return false;
      if (state.msForms !== undefined && !(state.msForms && state.msForms.links && typeof state.msForms.links === 'object' && Object.keys(state.msForms.links).every(function (id) { var l = state.msForms.links[id]; return !!state.forms[id] && l && typeof l.url === 'string' && FORMS_HOSTS.test(l.url) && typeof l.t === 'string' && typeof l.who === 'string' && (l.q === undefined || typeof l.q === 'string'); }))) return false;
      if (!state.meta || phaseOf(state).id !== state.meta.phase) return false;
      if (!Array.isArray(state.goalOrder) || !Array.isArray(state.formOrder) || !Array.isArray(state.log) || !Array.isArray(state.versions)) return false;
      if (typeof state.seq !== 'number' || typeof state.vseq !== 'number') return false;
      var numOrNull = function (v) { return v === null || (typeof v === 'number' && isFinite(v)); };
      var text = function (v) { return typeof v === 'string'; };
      var ok = Object.keys(state.goals).length === state.goalOrder.length && Object.keys(state.forms).length === state.formOrder.length;
      ok = ok && state.goalOrder.every(function (id) {
        var g = state.goals[id];
        return /^G\d{2,6}$/.test(id) && g && g.id === id && g.scores && g.regionWeights && LEVELS[g.level] && typeof g.no === 'number' && isFinite(g.no) &&
          text(g.title) && text(g.initiative) && text(g.kpi) && text(g.theme) &&
          ['prior', 'threshold', 'target', 'cap', 'fc10', 'fc11', 'myhr'].every(function (f) { return numOrNull(g[f]) || (FIELDS[f].free && typeof g[f] === 'string' && g[f].length <= MAX_TEXT && parseValue(g[f]) === g[f]); }) &&      /* words, never a number kept as text */
          SCORE_SETS.every(function (s) { if (s.own) return true; var x = g.scores[s.id]; return x && numOrNull(x.impact) && numOrNull(x.mgmt); }) &&
          Object.keys(g.regionWeights).every(function (r) { return numOrNull(g.regionWeights[r]); });
      });
      ok = ok && state.formOrder.every(function (id) {
        var f = state.forms[id];
        return /^F\d{2,6}$/.test(id) && f && f.id === id && text(f.label) && text(f.name) && text(f.position) && Array.isArray(f.items) &&
          REGIONS.some(function (r) { return r.id === f.region; }) &&
          ['selfSent', 'selfReply'].every(function (k) { return f[k] === undefined || f[k] === null || (typeof f[k] === 'object' && typeof f[k].t === 'string' && typeof f[k].who === 'string'); }) &&
          f.items.every(function (it) {
            return it && !!state.goals[it.goalId] && numOrNull(it.weight) &&
              SCORE_SETS.every(function (s) { if (!s.own) return true; var x = it[s.id]; return x && numOrNull(x.impact) && numOrNull(x.mgmt); }) &&
              ['result', 'comment'].every(function (k) { return it.self[k] === undefined || typeof it.self[k] === 'string'; });
          });
      });
      ok = ok && state.log.every(function (e) { return e && typeof e.id === 'number' && text(e.who) && text(e.t) && text(e.field) && text(e.where); });
      ok = ok && state.versions.every(function (v) { return v && text(v.id) && text(v.name) && text(v.who) && text(v.t) && v.data && v.data.goals && v.data.forms && v.data.meta && Array.isArray(v.data.goalOrder) && Array.isArray(v.data.formOrder); });
      return ok;
    } catch (e) { return false; }
  }

  /* ---------- sample data: the real North America executives, with placeholder MBOs and numbers ---------- */

  var PEOPLE = [
    ['Edward Song', 'President, Doosan Bobcat North America'],
    ['Laura Ness Owens', 'Chief Marketing Officer & Senior Vice President'],
    ['Stacey Breuer', 'Vice President, North America Human Resources'],
    ['Brady Seavert', 'Vice President, Construction Sales'],
    ['Tracy Schmitz', 'Vice President, North American Operations'],
    ['Trampas Goodmanson', 'Vice President, North America Procurement'],
    ['Jason Mayberry', 'Deputy General Counsel'],
    ['Troy Kraft', 'Senior Vice President, Global Engineering'],
    ['Joel Honeyman', 'Vice President, Global Innovation'],
    ['Rob Otterson', 'Vice President, Digital Strategy & Product Management'],
    ['Jeremy Holck', 'Vice President, Sales'],
    ['Jim Flynn', 'Vice President, Operations'],
    ['Steve Ross', 'Vice President, Direct Sales & Aftermarket'],
    ['Steve Thompson', 'Vice President, Finance'],
    ['Thomas Sagaser', 'Vice President, Product Functions Engineering'],
    ['Amy Wilson', 'Vice President']
  ];

  var LOREM = ('lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et ' +
    'dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo ' +
    'consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur').split(' ');

  function words(seed, n) {
    var out = [], at = (seed * 7) % LOREM.length;
    for (var i = 0; i < n; i++) out.push(LOREM[(at + i) % LOREM.length]);
    var s = out.join(' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function sampleGoal(no, level, theme, regionWeights) {
    var target = 100 * (((no - 1) % 9) + 1);
    return {
      id: 'G' + pad(no), no: no, level: level, theme: theme || '',
      initiative: 'Initiative ' + pad(no) + ': ' + words(no + 11, 2),
      title: words(no, 3),
      successNow: words(no + 3, 9) + '.',
      successLong: words(no + 5, 8) + '.',
      kpi: 'KPI ' + pad(no),
      prior: round2(target * 0.95),
      rationale: words(no + 2, 10) + '.',
      threshold: round2(target * 0.9), target: target, cap: round2(target * 1.2),      /* sample numbers only */
      fc10: null, fc11: null, myhr: null,
      milestonesNow: 'Milestone 1: ' + words(no + 1, 4) + '\nMilestone 2: ' + words(no + 4, 4),
      milestonesLong: 'Milestone 3: ' + words(no + 6, 5),
      scoreRationale: '',
      regionWeights: regionWeights || {},
      scores: blankScores()
    };
  }

  function create() {
    var realClock = clock;
    var at = new Date(2026, 10, 23, 9, 0, 0).getTime();
    clock = function () { at += 4 * 60 * 1000; return new Date(at).toISOString(); };
    function jump(day, hour, min) { at = new Date(2026, 10, day, hour, min, 0).getTime(); }

    var state = { schema: SCHEMA, meta: { year: YEAR, phase: 'draft', phaseBy: '', phaseAt: '' }, goals: {}, goalOrder: [], forms: {}, formOrder: [],
      log: [], versions: [], seq: 0, vseq: 0, user: ADMINS[0], note: '' };

    function put(goal) { state.goals[goal.id] = goal; state.goalOrder.push(goal.id); return goal; }

    /* 6 cascaded goals under 3 CEO Strategic Objectives, with a weight for the President NA and a standard weight for the NA executives.
       Objectives A and B are broken down into key strategic initiatives. Objective C is not: its MBOs come straight from the objective. */
    var W = [
      { PRES: 25, NA: 15 }, { PRES: 20, NA: 10 }, { PRES: 15, NA: 10 },
      { PRES: 15, NA: 10 }, { PRES: 15, NA: 5 }, { PRES: 10, NA: 5 }
    ];
    var no = 0;
    W.forEach(function (w, i) {
      var g = sampleGoal(++no, 'cascaded', 'CEO Strategic Objective ' + 'ABC'.charAt(Math.floor(i / 2)), w);
      if (i >= 4) g.initiative = '';
      put(g);
    });
    /* 8 goals shared between VPs, in 4 pairs; each pair is carried by 3 or 4 executives */
    var PAIRS = [];
    for (var k = 0; k < 4; k++) {
      var a = put(sampleGoal(++no, 'shared', '', { NA: 10 })), b2 = put(sampleGoal(++no, 'shared', '', { NA: 10 }));
      PAIRS.push([a.id, b2.id]);
    }

    var formNo = 0;
    /* Not every cascaded MBO goes to every executive (decision 107). Two executives in the sample show it: each is without one
       cascaded MBO, and has a heavier individual MBO in its place. */
    var WITHOUT = { 'Jason Mayberry': 'G06', 'Amy Wilson': 'G05' };
    function addForm(label, name, region, position, kind, pair) {
      var id = 'F' + pad(++formNo);
      var form = { id: id, label: label, name: name, region: region, position: position, kind: kind, second: false, agreed: null, items: [] };
      state.goalOrder.forEach(function (gid) {
        var g = state.goals[gid];
        if (g.level === 'cascaded' && g.regionWeights[region] !== undefined && WITHOUT[name] !== gid) form.items.push(newItem(gid, null));
        if (g.level === 'shared' && pair && pair.indexOf(gid) >= 0) form.items.push(newItem(gid, null));
      });
      state.forms[id] = form; state.formOrder.push(id);
      return form;
    }
    function fill(form, weights) {
      weights.forEach(function (w) {
        var g = put(sampleGoal(++no, 'individual', '', {}));
        form.items.push(newItem(g.id, w));
      });
    }

    addForm(PEOPLE[0][0], PEOPLE[0][0], 'PRES', PEOPLE[0][1], 'president');
    for (var i = 1; i < PEOPLE.length; i++) {
      fill(addForm(PEOPLE[i][0], PEOPLE[i][0], 'NA', PEOPLE[i][1], 'executive', PAIRS[Math.floor((i - 1) / 4)]), WITHOUT[PEOPLE[i][0]] ? [15, 15] : [15, 10]);
    }

    /* filler forecasts and scores for the cascaded and shared goals; they show from the Locked and Scoring phases on */
    state.goalOrder.forEach(function (gid) {
      var g = state.goals[gid];
      if (g.level === 'individual') return;
      g.fc10 = round2(g.target * 0.98); g.fc11 = round2(g.target * 1.02); g.myhr = 100;
    });
    /* each executive's own self-evaluation of those MBOs: not the same number for everyone */
    state.formOrder.forEach(function (fid, fi) {
      state.forms[fid].items.forEach(function (it) {
        var g = state.goals[it.goalId];
        if (g.level === 'individual') return;
        var base = 100 + (g.no % 3) * 10;
        it.self = { impact: base + ((fi + g.no) % 4 === 0 ? 5 : 0), mgmt: 5 };
        it.review = { impact: base - (g.no % 2 ? 10 : 0) - ((fi + g.no) % 5 === 0 ? 5 : 0), mgmt: 0 };
        if (g.no <= 6) it.final = { impact: base - (g.no % 2 ? 5 : 0) + ((fi + g.no) % 6 === 0 ? 5 : 0), mgmt: 0 };
      });
    });

    function byLabel(n) { return state.forms['F' + pad(n)]; }       /* the n-th sheet */
    function firstIndividual(form) {
      for (var i = 0; i < form.items.length; i++) if (state.goals[form.items[i].goalId].level === 'individual') return form.items[i];
      return null;
    }

    /* a short history: who did what, when */
    log(state, { kind: 'phase', where: 'Year ' + YEAR, field: 'Year created', old: '', now: 'Draft' });
    jump(23, 16, 10);
    saveVersion(state, 'First draft', false);

    state.user = ADMINS[1];
    jump(24, 10, 30);
    setGoalField(state, 'G02', 'target', 220); setGoalField(state, 'G02', 'threshold', 198); setGoalField(state, 'G02', 'cap', 264);
    var f = byLabel(3);
    setWeight(state, f.id, 'G01', 20); setWeight(state, f.id, firstIndividual(f).goalId, 10);
    /* one MBO whose results are conditions in words, not numbers */
    var wordy = state.goals[firstIndividual(f).goalId];
    wordy.prior = '1 site: lorem'; wordy.threshold = '1 site: lorem ipsum'; wordy.target = '3 sites: lorem ipsum'; wordy.cap = '3 sites: lorem ipsum and dolor';
    f = byLabel(10);
    setWeight(state, f.id, 'G03', 5); setWeight(state, f.id, firstIndividual(f).goalId, 20);
    jump(24, 15, 45);
    saveVersion(state, 'After first review round', false, 'Before the meetings with the executives.');

    state.user = ADMINS[2];
    jump(25, 11, 5);
    setGoalField(state, 'G09', 'kpi', 'KPI 09 (revised)');
    f = byLabel(15);
    setWeight(state, f.id, 'G05', 10); setWeight(state, f.id, firstIndividual(f).goalId, 10);
    f = byLabel(14);
    setWeight(state, f.id, 'G02', 15); setWeight(state, f.id, firstIndividual(f).goalId, 10);
    f = byLabel(12);
    setWeight(state, f.id, firstIndividual(f).goalId, 10);   /* leaves this MBO at 95%, to show the check */

    /* eight MBOs already agreed with their executive */
    state.user = ADMINS[0];
    jump(25, 14, 0);
    [2, 3, 4, 6, 7, 8, 9, 11].forEach(function (n) {
      state.note = 'Meeting with ' + byLabel(n).label;
      setAgreed(state, byLabel(n).id, true);
    });
    state.note = '';

    clock = realClock;
    return state;
  }

  var api = {
    YEAR: YEAR, SCHEMA: SCHEMA, PHASES: PHASES, REGIONS: REGIONS, LEVELS: LEVELS, LEVEL_ORDER: LEVEL_ORDER, ADMINS: ADMINS, FIELDS: FIELDS,
    SCORE_SETS: SCORE_SETS, TARGET_FIELDS: TARGET_FIELDS, FORECAST_FIELDS: FORECAST_FIELDS,
    setClock: setClock, now: now, pad: pad, round2: round2, clone: clone, parseNum: parseNum, parseValue: parseValue, fmt: fmt, pct: pct,
    fmtDate: fmtDate, fmtShort: fmtShort, fmtTime: fmtTime, fmtDateTime: fmtDateTime,
    phaseOf: phaseOf, phaseIndex: phaseIndex, regionOf: regionOf, goalCode: goalCode, goalLabel: goalLabel,
    findItem: findItem, regionDefault: regionDefault, weightOf: weightOf, isFlagged: isFlagged, formTotal: formTotal,
    formFlags: formFlags, formMix: formMix, sortedGoals: sortedGoals, carriers: carriers, readiness: readiness, scoreTotal: scoreTotal, scoreOf: scoreOf,
    outOfOrder: outOfOrder, newItem: newItem,
    formScore: formScore, lastChange: lastChange,
    canEditField: canEditField, canEditPlan: canEditPlan, canEditScores: canEditScores, showsForecast: showsForecast,
    setGoalField: setGoalField, setWeight: setWeight, setRegionWeight: setRegionWeight, addGoalToForm: addGoalToForm,
    removeGoalFromForm: removeGoalFromForm, addForm: addForm, deleteForm: deleteForm, setFormDetails: setFormDetails,
    parseGoalRows: parseGoalRows, PASTE_COLS: PASTE_COLS, reagree: reagree, agreedWith: agreedWith, agreeSig: agreeSig, undone: undone, logCsv: logCsv, addGoals: addGoals, addGoal: addGoal, deleteGoal: deleteGoal, setScore: setScore, setCarriers: setCarriers, selfText: selfText, setSelfText: setSelfText, selfRef: selfRef, markSelfSent: markSelfSent, formsQuestions: formsQuestions, formsTitle: formsTitle, formStale: formStale, setFormLink: setFormLink, formLink: formLink, formsReplies: formsReplies, selfAnswered: selfAnswered, matchSelfReply: matchSelfReply, applySelfReply: applySelfReply, SELF_TEXT: SELF_TEXT, setAgreed: setAgreed,
    snapshot: snapshot, savedAs: savedAs, saveVersion: saveVersion, getVersion: getVersion, lastVersion: lastVersion, restoreVersion: restoreVersion,
    undoTo: undoTo, diff: diff, canMoveTo: canMoveTo, setPhase: setPhase, valid: valid, create: create, log: log
  };

  root.MBO = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
