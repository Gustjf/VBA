/* Executive MBO Management System - the read-only copy (the "failsafe").
   Builds one self-contained page from the data: every MBO, the master list and the saved versions.
   The page contains no program at all, so nothing in it can be changed. The private review is never written. */
(function (root) {
  'use strict';
  var M = root.MBO || (typeof require !== 'undefined' ? require('./core.js') : null);

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function num(n) { return (n === null || n === undefined) ? '' : esc(M.fmt(n)); }
  /* a result: a number stands at the right, a description in words reads from the left and may wrap */
  function res(v, bold) { return td(num(v), (typeof v === 'string' ? '' : 'r') + (bold ? ' b' : '')); }
  function td(v, cls) { return '<td' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</td>'; }
  /* a heading is shown in capitals: the s of a plural short form (MBOs, VPs) stays small */
  function th(v, cls) { return '<th' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(v).replace(/\b([A-Z]{2,})s\b/g, '$1<span style="text-transform:none">s</span>') + '</th>'; }
  function lines(s) { return esc(s).replace(/\n/g, '<br>'); }

  var CSS = 'body{font:14px/1.45 "Segoe UI",system-ui,-apple-system,Arial,sans-serif;color:#10233B;background:#F2F5F9;margin:0}' +
    'header{background:#fff;border-bottom:1px solid #D2DAE5;padding:14px 32px;display:flex;align-items:center;gap:18px;flex-wrap:wrap}' +
    'header img{display:block}header .t{font-weight:600;font-size:16px}header .s{color:#52647A;font-size:12.5px}' +
    '.tag{border:1px solid #D2DAE5;border-radius:3px;padding:1px 6px;font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#52647A;background:#fff}' +
    '.ro{margin-left:auto;background:#E6F0FA;color:#004A94;font-weight:600;font-size:12.5px;padding:5px 12px;border-radius:14px}' +
    'main{padding:22px 32px 60px;max-width:1500px}' +
    'nav{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:13px;margin:0 0 6px}nav a{color:#005EB8;text-decoration:none;font-weight:600}nav a:hover{text-decoration:underline}nav b{color:#52647A;font-size:11px;letter-spacing:.08em;text-transform:uppercase;width:100%;margin-top:8px}' +
    '.note{color:#52647A;font-size:13px;margin:0 0 18px}' +
    'h2{font-size:22px;margin:34px 0 4px;letter-spacing:-.01em}.meta{color:#52647A;font-size:13px;margin:0 0 10px}.meta b{color:#10233B}' +
    'table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #D2DAE5;font-size:13px}' +
    'th{text-align:left;font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:#52647A;background:#F6F8FB;padding:8px 9px;border-bottom:1px solid #D2DAE5;vertical-align:bottom}' +
    'td{padding:7px 9px;border-bottom:1px solid #E6EBF2;vertical-align:top}th.r,td.r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}' +
    'td.b{font-weight:600}td.k{min-width:70px}td.s{color:#52647A;font-size:12.5px}tr.tot td{background:#F6F8FB;font-weight:600;border-top:1px solid #D2DAE5}' +
    'table.who td.has{background:#ECEFF3}h3{font-size:15px;margin:22px 0 4px}'+
    'tr.cascaded td{background:#ECEFF3}tr.shared td{background:#E7F5EB}tr.cascaded td:first-child{box-shadow:inset 4px 0 0 #77828F}tr.shared td:first-child{box-shadow:inset 4px 0 0 #1E7B34}tr.individual td:first-child{box-shadow:inset 4px 0 0 #BFC9D6}' +
    '.key{display:flex;gap:18px;flex-wrap:wrap;font-size:12.5px;color:#52647A;margin:10px 0 0}.key i{display:inline-block;width:20px;height:12px;border:1px solid #C4CCD8;border-left-width:5px;vertical-align:-2px;margin-right:6px}' +
    '.key .c{background:#ECEFF3;border-left-color:#77828F}.key .g{background:#E7F5EB;border-left-color:#1E7B34}.key .w{background:#fff;border-left-color:#BFC9D6}' +
    '.bad{color:#A61B1B;font-weight:600}.ok{color:#1E7B34;font-weight:600}.top{font-size:12px;margin:6px 0 0}.top a{color:#005EB8;text-decoration:none}' +
    /* the three text columns keep their room, so a long heading of a number column never squeezes the objective into a sliver */
    'th.wi{width:12%}th.wo{width:26%}th.wm{width:22%}' +
    /* on paper: landscape, one executive on one page. Smaller text, headings that may wrap, and the total never alone on a page */
    '@page{size:landscape;margin:10mm}' +
    '@media print{body{background:#fff}header{padding:0 0 6px}main{padding:6px 0 0;max-width:none}nav,.top{display:none}section.mbo,section#cascade,section#master,section#versions{break-before:page}' +
    'h2{margin:0 0 2px;font-size:18px}.meta{margin-bottom:6px;font-size:11px}.note{font-size:11px;margin-bottom:8px}' +
    'table{font-size:9.5px;line-height:1.3}th{font-size:8px;letter-spacing:.02em;padding:4px 5px}th.r{white-space:normal}td{padding:3px 5px}td.s,td .s{font-size:9px}' +
    'tr{break-inside:avoid}tr.tot{break-before:avoid}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}';

  function build(state, logos) {
    logos = logos || {};
    var year = state.meta.year, phase = M.phaseOf(state), when = M.now();
    var forecast = M.showsForecast(state), scoring = state.meta.phase === 'scoring' || state.meta.phase === 'closed';
    var forms = state.formOrder.map(function (id) { return state.forms[id]; });
    var h = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>' + esc(year + ' MBO - read-only copy') + '</title><style>' + CSS + '</style></head><body>';
    h += '<header>' + (logos.doosan ? '<img src="' + esc(logos.doosan) + '" alt="Doosan" height="15">' : '') + (logos.bobcat ? '<img src="' + esc(logos.bobcat) + '" alt="Bobcat" height="27">' : '') +
      '<div><div class="t">Executive MBO Management System</div><div class="s">North America &middot; ' + esc(year) + ' &middot; ' + esc(phase.name) + ' phase</div></div>' +
      '<span class="tag">Sample data</span><span class="ro">Read-only copy</span></header><main>';
    h += '<p class="note">Downloaded ' + esc(M.fmtDateTime(when)) + ' by ' + esc(state.user) + '. This page holds the MBOs of every executive as they were at that moment. It is for reading only. Nothing in it can be changed. It opens in any browser and prints on landscape paper, one executive on a page.</p>';
    h += '<nav><a href="#overview">Overview</a><a href="#cascade">Cascade map</a><a href="#master">Master list</a><a href="#versions">Saved versions</a><b>Executives</b>' +
      forms.map(function (f) { return '<a href="#mbo-' + esc(f.id) + '">' + esc(f.label) + '</a>'; }).join('') + '</nav>';
    h += '<div class="key"><span><i class="c"></i>Gray: ' + esc(M.LEVELS.cascaded.long) + '</span><span><i class="g"></i>Green: ' + esc(M.LEVELS.shared.long) + '</span><span><i class="w"></i>White: ' + esc(M.LEVELS.individual.long) + '</span></div>';

    /* overview */
    h += '<section id="overview"><h2>Overview</h2><p class="meta">' + forms.length + ' executives</p><table><thead><tr>' + th('Executive') + th('Position') + th('MBOs', 'r') + th('Weight total', 'r') + th('Agreed with the executive') +
      (scoring ? th('Self-evaluation', 'r') + th('President final', 'r') : '') + '</tr></thead><tbody>';
    forms.forEach(function (f) {
      var t = M.formTotal(state, f.id);
      h += '<tr>' + td('<a href="#mbo-' + esc(f.id) + '" style="color:inherit;text-decoration:none">' + esc(f.label) + '</a>', 'b') + td(esc(f.position)) + td(f.items.length, 'r') +
        td('<span class="' + (t === 100 ? 'ok' : 'bad') + '">' + esc(M.pct(t)) + '</span>', 'r') + td(f.agreed ? esc(M.fmtDate(f.agreed.t) + ', ' + f.agreed.who) : '');
      if (scoring) ['self', 'final'].forEach(function (s) { var fs = M.formScore(state, f.id, s); h += td(fs.complete ? num(fs.score) : fs.done + ' of ' + fs.of + ' scored', 'r'); });
      h += '</tr>';
    });
    h += '</tbody></table></section>';

    /* one section per MBO */
    forms.forEach(function (f) {
      var t = M.formTotal(state, f.id);
      h += '<section class="mbo" id="mbo-' + esc(f.id) + '"><h2>' + esc(f.label) + '</h2><p class="meta">Region <b>' + esc(M.regionOf(f.region).region) + '</b> &nbsp; Position <b>' + esc(f.position) + '</b>' +
        (f.agreed ? ' &nbsp; Agreed with the executive <b>' + esc(M.fmtDate(f.agreed.t)) + '</b>' : '') + '</p>';
      h += '<table><thead><tr>' + th('No.') + th('Strategic initiative', 'wi') + th('Objective and definition of success', 'wo') + th('Weight', 'r') + th('KPI') + th((year - 1) + ' actual', 'r') +
        th('Threshold (90)', 'r') + th('Target (100)', 'r') + th('Cap (120)', 'r') + (forecast ? th('FC10', 'r') + th('FC11', 'r') + th('MyHR score', 'r') : '') +
        (scoring ? th('Self-evaluation', 'r') + th('President final', 'r') : '') + th('Milestones', 'wm') + '</tr></thead><tbody>';
      f.items.forEach(function (it, n) {
        var g = state.goals[it.goalId];
        h += '<tr class="' + esc(g.level) + '">' + td(n + 1) + td(esc(g.initiative)) + td('<div style="font-weight:600">' + esc(g.title) + '</div><div class="s">' + lines(g.successNow) + '</div>' +
            /* the executive's own words from the self-review, where there are any: part of the record of the year */
            (scoring && (M.selfText(it, 'result') || M.selfText(it, 'comment')) ? '<div class="s" style="margin-top:4px"><b>Self-evaluation, in the words of ' + esc(f.name) + ':</b> ' +
              [M.selfText(it, 'result'), M.selfText(it, 'comment')].filter(Boolean).map(lines).join('. ') + '</div>' : '')) +
          td(esc(M.pct(M.weightOf(state, f, it))), 'r b') + td(esc(g.kpi), 'k') + res(g.prior) + res(g.threshold) + res(g.target, true) + res(g.cap) +
          (forecast ? res(g.fc10) + res(g.fc11) + td(num(g.myhr), 'r') : '') +
          (scoring ? td(num(M.scoreTotal(state, it, 'self')), 'r') + td(num(M.scoreTotal(state, it, 'final')), 'r b') : '') + td(lines(g.milestonesNow), 's') + '</tr>';
      });
      h += '<tr class="tot">' + td('') + td('') + td('Total') + td('<span class="' + (t === 100 ? 'ok' : 'bad') + '">' + esc(M.pct(t)) + '</span>', 'r') + td('') + td('') + td('') + td('') + td('') +
        (forecast ? td('') + td('') + td('') : '');
      if (scoring) ['self', 'final'].forEach(function (s) { var fs = M.formScore(state, f.id, s); h += td(fs.complete ? num(fs.score) : fs.done + ' of ' + fs.of, 'r'); });
      h += td('') + '</tr></tbody></table><p class="top"><a href="#overview">Back to the overview</a></p></section>';
    });

    /* cascade map: the CEO Strategic Objectives, their initiatives where there are any, and the standard weight of each for the President and for the NA executives */
    var regs = M.REGIONS, sums = {}, lastTheme = null;
    h += '<section id="cascade"><h2>Cascade map</h2><p class="meta">How the CEO Strategic Objectives cascade to the President and to the executives in North America. Each row is one MBO with its standard weights.</p><table><thead><tr>' +
      th('CEO Strategic Objective') + th('MBO') + th('Objective') + th('Key strategic initiative') + regs.map(function (r) { return th('Standard weight, ' + r.name, 'r'); }).join('') + th('Used by', 'r') + '</tr></thead><tbody>';
    /* a cascaded MBO does not go to every executive: where one is without it, the copy says how many have it and who has not */
    function usedBy(g, n) {
      var all = state.formOrder.length;
      if (g.level !== 'cascaded' || n === 0 || n >= all) return n + (n === 1 ? ' executive' : ' executives');
      var out = state.formOrder.map(function (fid) { return state.forms[fid]; }).filter(function (f) { return !M.findItem(f, g.id); }).map(function (f) { return f.label; });
      return n + ' of ' + all + ' executives<br><span class="meta">Without it: ' + esc(out.length <= 4 ? out.join(', ') : out.slice(0, 3).join(', ') + ' and ' + (out.length - 3) + ' more') + '</span>';
    }
    ['cascaded', 'shared'].forEach(function (level) {
      state.goalOrder.forEach(function (id) {
        var g = state.goals[id], n = M.carriers(state, id).length;
        if (g.level !== level) return;
        var theme = level === 'shared' ? 'Shared between VPs' : (g.theme || 'No CEO Strategic Objective');
        h += '<tr class="' + esc(level) + '">' + td(theme === lastTheme ? '' : esc(theme), 'b') + td(esc(M.goalCode(g)), 'b') + td(esc(g.title)) + td(esc(g.initiative) || '–') +
          regs.map(function (r) {
            var w = g.regionWeights[r.id], has = w !== undefined && w !== null;
            if (has && level === 'cascaded') sums[r.id] = (sums[r.id] || 0) + w;
            return td(has ? esc(M.pct(w)) : '–', 'r b');
          }).join('') + td(usedBy(g, n), 'r') + '</tr>';
        lastTheme = theme;
      });
      if (level === 'cascaded') h += '<tr class="tot">' + td('') + td('') + td('') + td('Cascaded MBOs in total') + regs.map(function (r) { return td(esc(M.pct(M.round2(sums[r.id] || 0))), 'r'); }).join('') + td('of the weight', 'r') + '</tr>';
    });
    h += '</tbody></table>';
    /* who has each cascaded MBO: executives down, MBOs across, the weight where the executive has the MBO. The same view as the tab
       "Who has each MBO" in the app, for reading. */
    var casc = M.sortedGoals(state).map(function (id) { return state.goals[id]; }).filter(function (g) { return g.level === 'cascaded'; });
    if (casc.length) {
      h += '<h3>Who has each cascaded MBO</h3><p class="meta">A cascaded MBO does not go to every executive. A number is the weight of an executive who has the MBO. A dash: the executive does not have it.</p><table class="who"><thead><tr>' +
        th('Executive') + casc.map(function (g) { return th(esc(M.goalCode(g)), 'r'); }).join('') + th('Cascaded in total', 'r') + th('All MBOs in total', 'r') + '</tr></thead><tbody>';
      state.formOrder.forEach(function (fid) {
        var f = state.forms[fid], sum = 0;
        h += '<tr>' + td(esc(f.label), 'b') + casc.map(function (g) {
          var it = M.findItem(f, g.id), w = it ? M.weightOf(state, f, it) : null;
          if (it) sum += w || 0;
          return td(it ? esc(M.pct(w)) : '–', 'r' + (it ? ' has' : ' s'));
        }).join('') + td(esc(M.pct(M.round2(sum))), 'r b') + td(esc(M.pct(M.formTotal(state, fid))), 'r b') + '</tr>';
      });
      h += '<tr class="tot">' + td('Used by') + casc.map(function (g) { return td(M.carriers(state, g.id).length + ' of ' + state.formOrder.length, 'r'); }).join('') + td('') + td('') + '</tr></tbody></table>';
    }
    h += '<p class="top"><a href="#overview">Back to the overview</a></p></section>';

    /* master list */
    h += '<section id="master"><h2>Master list</h2><p class="meta">' + state.goalOrder.length + ' MBOs. Each MBO is listed one time and can be used by many executives.</p><table><thead><tr>' + th('MBO') + th('Level') + th('Strategic initiative') + th('Objective') + th('KPI') +
      th('Threshold (90)', 'r') + th('Target (100)', 'r') + th('Cap (120)', 'r') + th('Used by', 'r') + '</tr></thead><tbody>';
    M.sortedGoals(state).forEach(function (id) {
      var g = state.goals[id], n = M.carriers(state, id).length;
      h += '<tr class="' + esc(g.level) + '">' + td(esc(M.goalCode(g)), 'b') + td(esc(M.LEVELS[g.level].name)) + td(esc(g.initiative)) + td(esc(g.title), 'b') + td(esc(g.kpi)) +
        res(g.threshold) + res(g.target, true) + res(g.cap) + td(n + (n === 1 ? ' executive' : ' executives'), 'r') + '</tr>';
    });
    h += '</tbody></table></section>';

    /* saved versions */
    h += '<section id="versions"><h2>Saved versions</h2><p class="meta">The versions saved in the app, by name. The data of each version is not on this page.</p><table><thead><tr>' + th('Version') + th('Saved by') + th('When') + th('Phase') + th('Kind') + th('Note') + '</tr></thead><tbody>';
    state.versions.slice().reverse().forEach(function (v) {
      h += '<tr>' + td(esc(v.name), 'b') + td(esc(v.who)) + td(esc(M.fmtDateTime(v.t))) + td(esc(M.PHASES[M.phaseIndex(v.phase)].name)) + td(v.auto ? 'Automatic' : 'Saved by an admin') + td(esc(v.note || '')) + '</tr>';
    });
    if (!state.versions.length) h += '<tr>' + td('No version saved yet.') + td('') + td('') + td('') + td('') + td('') + '</tr>';
    h += '</tbody></table></section></main></body></html>';
    return { html: h, fileName: year + ' MBO - read-only copy (SAMPLE DATA).html', forms: forms.length };
  }

  var api = { build: build };
  root.MBOFailsafe = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
