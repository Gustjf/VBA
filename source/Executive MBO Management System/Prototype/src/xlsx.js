/* Executive MBO Management System - HQ Excel export.
   Writes a real .xlsx workbook with no library: plain values only, no formulas, no links between tabs (E2).
   One tab per form in template column order, the three colour codes, plus the cascade map tab (E1).
   The private Review score set is never written (G6).
   Made to be read and printed as it is: whole numbers and decimals each in their own format, the headings and the first three
   columns stay in sight while scrolling, a tab prints two pages wide with its headings repeated, and every page says what it is. */
(function (root) {
  'use strict';
  var M = root.MBO || (typeof require !== 'undefined' ? require('./core.js') : null);

  /* ---------- zip (stored, no compression) ---------- */

  var CRC = (function () {
    var t = [], c, n, k;
    for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function utf8(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    return new Uint8Array(Buffer.from(str, 'utf8'));
  }
  function zip(files) {
    var parts = [], central = [], offset = 0;
    function u16(n) { return [n & 255, (n >>> 8) & 255]; }
    function u32(n) { return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }
    files.forEach(function (f) {
      var name = utf8(f.name), data = f.bytes || utf8(f.text), crc = crc32(data);      /* text, or bytes for a picture or a file inside a file */
      var head = [].concat([0x50, 0x4B, 0x03, 0x04], u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      parts.push(new Uint8Array(head), name, data);
      central.push({ name: name, crc: crc, size: data.length, offset: offset });
      offset += head.length + name.length + data.length;
    });
    var cdStart = offset, cdSize = 0;
    central.forEach(function (c) {
      var rec = [].concat([0x50, 0x4B, 0x01, 0x02], u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(c.crc), u32(c.size), u32(c.size),
        u16(c.name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(c.offset));
      parts.push(new Uint8Array(rec), c.name);
      cdSize += rec.length + c.name.length;
    });
    parts.push(new Uint8Array([].concat([0x50, 0x4B, 0x05, 0x06], u16(0), u16(0), u16(central.length), u16(central.length), u32(cdSize), u32(cdStart), u16(0))));
    var total = 0;
    parts.forEach(function (p) { total += p.length; });
    var out = new Uint8Array(total), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }

  /* ---------- sheet building ---------- */

  function esc(s) {
    s = String(s);
    if (s.length > 32000) s = s.slice(0, 32000);          /* Excel holds 32,767 characters in a cell */
    return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, '').replace(/(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function colName(i) {
    var s = '';
    i++;
    while (i > 0) { var r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); }
    return s;
  }

  /* Style numbers (cellXfs), kept in one place. */
  var ST = { plain: 0, title: 1, label: 2, head: 3, sub: 4, note: 5,
    text: { individual: 6, cascaded: 7, shared: 8 }, num: { individual: 9, cascaded: 10, shared: 11 },
    pct: { individual: 12, cascaded: 13, shared: 14 }, total: 15, totalPct: 16,
    pctDec: { individual: 17, cascaded: 18, shared: 19 },      /* a percentage with decimals (12.5%) */
    numDec: { individual: 20, cascaded: 21, shared: 22 }, totalDec: 23, totalPctDec: 24 };
  /* A number is shown as it is: 1,080 stays whole, 105.75 keeps its decimals, 12.5% is not rounded to 13%. */
  function whole(v) { return v === null || v === undefined || Math.abs(v - Math.round(v)) < 1e-9; }
  function pctStyle(level, w) { return (whole(w) ? ST.pct : ST.pctDec)[level]; }
  function numStyle(level, v) { return (whole(v) ? ST.num : ST.numDec)[level]; }

  var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="5">' +
    '<font><sz val="10"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="14"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="10"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
    '<font><i/><sz val="9"/><color rgb="FF6B6E75"/><name val="Calibri"/></font>' +
    '</fonts>' +
    '<fills count="6">' +
    '<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF005EB8"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE2EFDA"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left style="thin"><color rgb="FF8E9097"/></left><right style="thin"><color rgb="FF8E9097"/></right>' +
    '<top style="thin"><color rgb="FF8E9097"/></top><bottom style="thin"><color rgb="FF8E9097"/></bottom><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="25">' +
    xf(0, 0, 0, 0, 'left', false) +            /* 0 plain */
    xf(0, 1, 0, 0, 'left', false) +            /* 1 title */
    xf(0, 2, 0, 0, 'left', false) +            /* 2 label */
    xf(0, 3, 2, 1, 'center', true) +           /* 3 header */
    xf(0, 2, 3, 1, 'center', true) +           /* 4 sub header */
    xf(0, 4, 0, 0, 'left', false) +            /* 5 note */
    xf(0, 0, 0, 1, 'left', true) + xf(0, 0, 4, 1, 'left', true) + xf(0, 0, 5, 1, 'left', true) +          /* 6-8 text */
    xf(3, 0, 0, 1, 'right', false) + xf(3, 0, 4, 1, 'right', false) + xf(3, 0, 5, 1, 'right', false) +       /* 9-11 whole number: #,##0 */
    xf(9, 0, 0, 1, 'center', false) + xf(9, 0, 4, 1, 'center', false) + xf(9, 0, 5, 1, 'center', false) +    /* 12-14 percent */
    xf(3, 2, 3, 1, 'right', false) +           /* 15 total */
    xf(9, 2, 3, 1, 'center', false) +          /* 16 total percent */
    xf(10, 0, 0, 1, 'center', false) + xf(10, 0, 4, 1, 'center', false) + xf(10, 0, 5, 1, 'center', false) + /* 17-19 percent with decimals: 0.00% */
    xf(4, 0, 0, 1, 'right', false) + xf(4, 0, 4, 1, 'right', false) + xf(4, 0, 5, 1, 'right', false) +       /* 20-22 number with decimals: #,##0.00 */
    xf(4, 2, 3, 1, 'right', false) +           /* 23 total with decimals */
    xf(10, 2, 3, 1, 'center', false) +         /* 24 total percent with decimals */
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  function xf(numFmt, font, fill, border, align, wrap) {
    return '<xf numFmtId="' + numFmt + '" fontId="' + font + '" fillId="' + fill + '" borderId="' + border + '" xfId="0"' +
      (numFmt ? ' applyNumberFormat="1"' : '') + ' applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">' +
      '<alignment horizontal="' + align + '" vertical="' + (font === 3 || (font === 2 && fill === 3 && wrap) ? 'center' : 'top') + '"' + (wrap ? ' wrapText="1"' : '') + '/></xf>';
  }

  /* freeze = { rows, cols }: what stays in sight while scrolling, and is repeated on every printed page.
     pagesWide: how many sheets of paper one tab may take side by side. footer: the words at the foot of each printed page. */
  function Sheet() { this.rows = []; this.merges = []; this.widths = []; this.heights = {}; this.freeze = null; this.breakCol = 0; this.scale = 0; this.footer = ''; }
  /* The height a row needs for its longest wrapped text, in points. Set by hand: a reader of the file is not asked to work it out. */
  Sheet.prototype.fit = function (r, min) {
    var row = this.rows[r] || [], widths = this.widths, lines = 1;
    row.forEach(function (cell, c) {
      if (!cell || typeof cell.v !== 'string' || !cell.v) return;
      var per = Math.max(4, (widths[c] || 10) / 1.12), n = 0;      /* characters that fit on one line of this column */
      cell.v.split('\n').forEach(function (part) {
        var k = Math.max(1, Math.ceil(part.length / per));
        n += k > 1 && per < 14 ? k + 1 : k;      /* in a narrow column whole words move to the next line: one line more */
      });
      if (n > lines) lines = n;
    });
    this.heights[r] = Math.max(min || 15, Math.min(400, lines * 12.6 + 4));
  };
  Sheet.prototype.set = function (r, c, value, style) {
    if (!this.rows[r]) this.rows[r] = [];
    this.rows[r][c] = { v: value, s: style || 0 };
  };
  Sheet.prototype.merge = function (r1, c1, r2, c2) { this.merges.push(colName(c1) + (r1 + 1) + ':' + colName(c2) + (r2 + 1)); };
  Sheet.prototype.xml = function () {
    var x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
    if (!this.scale) x += '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>';
    var fz = this.freeze;
    x += '<sheetViews><sheetView workbookViewId="0" showGridLines="0">' + (fz ? '<pane' + (fz.cols ? ' xSplit="' + fz.cols + '"' : '') + ' ySplit="' + fz.rows + '" topLeftCell="' +
      colName(fz.cols || 0) + (fz.rows + 1) + '" activePane="' + (fz.cols ? 'bottomRight' : 'bottomLeft') + '" state="frozen"/>' : '') + '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="14"/>';
    if (this.widths.length) {
      x += '<cols>';
      this.widths.forEach(function (w, i) { x += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; });
      x += '</cols>';
    }
    x += '<sheetData>';
    for (var r = 0; r < this.rows.length; r++) {
      var row = this.rows[r];
      if (!row) continue;
      x += '<row r="' + (r + 1) + '"' + (this.heights[r] ? ' ht="' + this.heights[r] + '" customHeight="1"' : '') + '>';
      for (var c = 0; c < row.length; c++) {
        var cell = row[c];
        if (!cell) continue;
        var ref = colName(c) + (r + 1);
        if (cell.v === null || cell.v === undefined || cell.v === '') x += '<c r="' + ref + '" s="' + cell.s + '"/>';
        else if (typeof cell.v === 'number') x += '<c r="' + ref + '" s="' + cell.s + '">' + (isFinite(cell.v) ? '<v>' + cell.v + '</v>' : '') + '</c>';
        else x += '<c r="' + ref + '" s="' + cell.s + '" t="inlineStr"><is><t xml:space="preserve">' + esc(cell.v) + '</t></is></c>';
      }
      x += '</row>';
    }
    x += '</sheetData>';
    if (this.merges.length) {
      x += '<mergeCells count="' + this.merges.length + '">';
      this.merges.forEach(function (m) { x += '<mergeCell ref="' + m + '"/>'; });
      x += '</mergeCells>';
    }
    x += '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>';
    x += this.scale ? '<pageSetup orientation="landscape" paperSize="9" scale="' + this.scale + '"/>' : '<pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/>';
    if (this.footer) x += '<headerFooter><oddFooter>&amp;L' + esc(this.footer.replace(/&/g, '&&')) + '&amp;RPage &amp;P of &amp;N</oddFooter></headerFooter>';
    if (this.breakCol) x += '<colBreaks count="1" manualBreakCount="1"><brk id="' + this.breakCol + '" max="1048575" man="1"/></colBreaks>';
    return x + '</worksheet>';
  };

  /* Template column order (from "2026 MBO Template.xlsx"). group = a merged heading over several columns. */
  function columns(year) {
    return [
      { h: 'No.', w: 5, get: function (g, i) { return i + 1; }, kind: 'num' },
      { h: 'Strategic Initiative', w: 24, get: function (g) { return g.initiative; } },
      { h: 'Objective', w: 26, get: function (g) { return g.title; }, foot: function () { return 'Total'; } },
      { group: 'Definition of Success', h: String(year), w: 30, get: function (g) { return g.successNow; } },
      { group: 'Definition of Success', h: 'Mid to long term', w: 26, get: function (g) { return g.successLong; } },
      { h: 'Weight', w: 8, get: function (g, i, w) { return w / 100; }, kind: 'pct', foot: function (state, form) { return M.formTotal(state, form.id) / 100; } },
      { h: 'KPI', w: 16, get: function (g) { return g.kpi; } },
      { h: (year - 1) + ' Actual', w: 10, get: function (g) { return g.prior; }, kind: 'num' },
      { h: 'Rationale for Target', w: 28, get: function (g) { return g.rationale; } },
      { group: 'Target', h: 'Threshold (90)', w: 10, get: function (g) { return g.threshold; }, kind: 'num' },
      { group: 'Target', h: 'Target (100)', w: 10, get: function (g) { return g.target; }, kind: 'num' },
      { group: 'Target', h: 'Cap (120)', w: 10, get: function (g) { return g.cap; }, kind: 'num' },
      { group: 'Forecast', h: 'FC10', w: 9, get: function (g) { return g.fc10; }, kind: 'num' },
      { group: 'Forecast', h: 'FC11', w: 9, get: function (g) { return g.fc11; }, kind: 'num' },
      { h: 'MyHR MBO Forecast Score', w: 11, get: function (g) { return g.myhr; }, kind: 'num' },
      { group: 'Submission', h: 'Impact', w: 8, get: function (g, n, w, it, state) { return (M.scoreOf(state, it, 'self') || {}).impact; }, kind: 'num' },
      { group: 'Submission', h: 'Mgmt', w: 8, get: function (g, n, w, it, state) { return (M.scoreOf(state, it, 'self') || {}).mgmt; }, kind: 'num' },
      { group: 'Submission', h: 'Total', w: 8, get: function (g, n, w, it, state) { return M.scoreTotal(state, it, 'self'); }, kind: 'num',
        foot: function (state, form) { return M.formScore(state, form.id, 'self').score; } },      /* a total only when every MBO is scored */
      { group: 'Review', h: 'Impact', w: 8, get: function (g, n, w, it, state) { return (M.scoreOf(state, it, 'final') || {}).impact; }, kind: 'num' },
      { group: 'Review', h: 'Mgmt', w: 8, get: function (g, n, w, it, state) { return (M.scoreOf(state, it, 'final') || {}).mgmt; }, kind: 'num' },
      { group: 'Review', h: 'Total', w: 8, get: function (g, n, w, it, state) { return M.scoreTotal(state, it, 'final'); }, kind: 'num',
        foot: function (state, form) { return M.formScore(state, form.id, 'final').score; } },
      { h: 'Rationale for Initiative Score', w: 26, get: function (g) { return g.scoreRationale; } },
      { group: 'Milestones', h: String(year), w: 30, get: function (g) { return g.milestonesNow; } },
      { group: 'Milestones', h: 'Mid to long term', w: 26, get: function (g) { return g.milestonesLong; } }
    ];
  }

  function formSheet(state, form, withScores) {
    var sh = new Sheet(), cols = columns(state.meta.year), r;
    sh.widths = cols.map(function (c) { return c.w; });
    sh.set(0, 0, state.meta.year + ' MBO', ST.title); sh.heights[0] = 22;
    sh.set(4, 0, stamp(state), ST.note);      /* under the name block, at the left: it is whole on screen and on the first printed page */
    sh.set(1, 0, 'Name', ST.label); sh.set(1, 2, form.name);
    sh.set(2, 0, 'Region', ST.label); sh.set(2, 2, M.regionOf(form.region).region);
    sh.set(3, 0, 'Position', ST.label); sh.set(3, 2, form.position);
    /* colour key */
    sh.set(1, 6, '', ST.text.cascaded); sh.set(1, 7, 'CEO or Region head Cascaded');
    sh.set(2, 6, '', ST.text.individual); sh.set(2, 7, 'Individual');
    sh.set(3, 6, '', ST.text.shared); sh.set(3, 7, 'The same as other VP');

    var h1 = 5, h2 = 6;
    cols.forEach(function (c, i) {
      if (c.group) { sh.set(h1, i, c.group, ST.head); sh.set(h2, i, c.h, ST.sub); }
      else { sh.set(h1, i, c.h, ST.head); sh.set(h2, i, '', ST.head); sh.merge(h1, i, h2, i); }
    });
    for (var i = 0; i < cols.length; i++) {
      if (!cols[i].group) continue;
      var j = i;
      while (j + 1 < cols.length && cols[j + 1].group === cols[i].group) j++;
      if (j > i) sh.merge(h1, i, h1, j);
      i = j;
    }
    sh.heights[h1] = 18; sh.heights[h2] = 28;

    r = h2 + 1;
    form.items.forEach(function (it, n) {
      var g = state.goals[it.goalId], w = M.weightOf(state, form, it);
      cols.forEach(function (c, ci) {
        var v = c.get(g, n, w, it, state);
        if (v === undefined) v = null;
        var scoreCol = c.group === 'Submission' || c.group === 'Review' || c.h === 'Rationale for Initiative Score';
        if (scoreCol && !withScores) v = null;
        if (c.group === 'Forecast' || c.h === 'MyHR MBO Forecast Score') { if (!M.showsForecast(state)) v = null; }      /* forecasts are entered from the Locked phase on */
        sh.set(r, ci, v, c.kind === 'pct' ? pctStyle(g.level, v === null ? null : v * 100) : c.kind === 'num' && typeof v !== 'string' ? numStyle(g.level, v) : ST.text[g.level]);      /* a result in words is written as text */
      });
      sh.fit(r, 30);
      r++;
    });
    /* the total row: each column that has a total says what it is */
    cols.forEach(function (c, ci) {
      var v = c.foot ? c.foot(state, form) : '';
      if ((c.group === 'Submission' || c.group === 'Review') && !withScores) v = '';
      if (v === null || v === undefined) v = '';
      sh.set(r, ci, v, typeof v !== 'number' ? ST.total : c.kind === 'pct' ? (whole(v * 100) ? ST.totalPct : ST.totalPctDec) : (whole(v) ? ST.total : ST.totalDec));
    });
    sh.freeze = { rows: h2 + 1, cols: 3 };      /* the two heading rows, and No. / Strategic Initiative / Objective */
    /* Printed, a tab is two pages wide at a fixed size. The second page starts at the forecast, so no heading is cut in two,
       and the size is small enough for both halves to fit A4 and Letter with room to spare. */
    cols.some(function (c, i) { if (c.group === 'Forecast') { sh.breakCol = i; return true; } return false; });
    sh.scale = 60;
    sh.footer = state.meta.year + ' MBO - ' + form.label + ' - ' + M.phaseOf(state).name + ' phase';
    return sh;
  }

  function cascadeSheet(state) {
    var sh = new Sheet(), regions = M.REGIONS, r = 0;
    sh.widths = [26, 30, 30].concat(regions.map(function () { return 16; })).concat([14]);
    sh.set(r, 0, state.meta.year + ' MBO Cascade Map', ST.title); sh.heights[0] = 22;
    sh.set(1, 0, stamp(state), ST.note);
    r = 2;
    ['CEO Strategic Objective', 'Key Strategic Initiative', 'Objective'].forEach(function (t, i) { sh.set(r, i, t, ST.head); });
    regions.forEach(function (reg, i) { sh.set(r, 3 + i, 'Standard weight, ' + reg.name, ST.head); });
    sh.set(r, 3 + regions.length, 'Used by (executives)', ST.head);
    sh.heights[r] = 30;
    sh.freeze = { rows: r + 1, cols: 0, first: r + 1 };      /* one heading row */
    sh.footer = state.meta.year + ' MBO - Cascade Map - ' + M.phaseOf(state).name + ' phase';
    r++;
    var sums = {};
    ['cascaded', 'shared'].forEach(function (level) {
      state.goalOrder.forEach(function (gid) {
        var g = state.goals[gid];
        if (g.level !== level) return;
        sh.set(r, 0, g.theme || (level === 'shared' ? 'Shared between VPs' : ''), ST.text[level]);
        sh.set(r, 1, g.initiative, ST.text[level]);
        sh.set(r, 2, g.title, ST.text[level]);
        regions.forEach(function (reg, i) {
          var w = g.regionWeights[reg.id];
          sh.set(r, 3 + i, (w === undefined || w === null) ? null : w / 100, pctStyle(level, w));
          if (w && level === 'cascaded') sums[reg.id] = (sums[reg.id] || 0) + w;      /* the sum for an executive with every cascaded MBO; shared MBOs go to a few, so they have no sum */
        });
        sh.set(r, 3 + regions.length, M.carriers(state, gid).length, numStyle(level, 0));
        sh.fit(r);
        r++;
      });
      if (level === 'cascaded') {      /* the total stands under the cascaded MBOs, before the shared ones, so it is clear what it adds up */
        sh.set(r, 0, '', ST.total); sh.set(r, 1, '', ST.total); sh.set(r, 2, 'Total cascaded weight', ST.total);
        regions.forEach(function (reg, i) { var t = M.round2(sums[reg.id] || 0); sh.set(r, 3 + i, t / 100, whole(t) ? ST.totalPct : ST.totalPctDec); });
        sh.set(r, 3 + regions.length, '', ST.total);
        r++;
      }
    });
    return sh;
  }

  function sheetName(label, used) {
    /* Excel: at most 31 characters, none of \ / ? * [ ] :, no apostrophe at either end, never empty */
    var n = String(label).replace(/[\\\/\?\*\[\]:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31).replace(/^'+|'+$/g, '').trim() || 'Sheet', base = n, k = 2;
    while (used[n.toLowerCase()]) { n = base.slice(0, 28).trim() + ' ' + k++; }
    used[n.toLowerCase()] = true;
    return n;
  }

  /* Where the file came from: written on every tab, so HQ can always be told. */
  function stamp(state) {
    var t = M.now();
    var off = M.readiness(state).off.length;      /* a file that is not final says so itself, on every tab */
    return 'Exported ' + M.fmtDateTime(t) + ' by ' + state.user + '. Phase: ' + M.phaseOf(state).name + '.' +
      (off ? ' Not final: the weights of ' + off + (off === 1 ? ' executive do' : ' executives do') + ' not add up to 100%.' : '');
  }

  /* Build the workbook. only = one MBO id for a single-MBO file. Returns { bytes, tabs, fileName }. */
  function build(state, only) {
    var withScores = state.meta.phase === 'scoring' || state.meta.phase === 'closed';
    var used = {}, sheets = [];
    state.formOrder.forEach(function (fid) {
      var form = state.forms[fid];
      if (only && fid !== only) return;
      sheets.push({ name: sheetName(form.label, used), sheet: formSheet(state, form, withScores) });
    });
    if (!only) sheets.push({ name: sheetName('Cascade Map', used), sheet: cascadeSheet(state) });

    var files = [];
    var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';
    var wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>';
    var names = '';      /* the frozen rows and columns of each tab are also repeated on every printed page */
    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
    sheets.forEach(function (s, i) {
      var n = i + 1;
      ct += '<Override PartName="/xl/worksheets/sheet' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
      wb += '<sheet name="' + esc(s.name) + '" sheetId="' + n + '" r:id="rId' + n + '"/>';
      var fz = s.sheet.freeze, q = "'" + s.name.replace(/'/g, "''") + "'!";
      if (fz) names += '<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">' + esc((fz.cols ? q + '$A:$' + colName(fz.cols - 1) + ',' : '') + q + '$' + (fz.first || fz.rows - 1) + ':$' + fz.rows) + '</definedName>';
      rels += '<Relationship Id="rId' + n + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + n + '.xml"/>';
    });
    ct += '</Types>';
    wb += '</sheets>' + (names ? '<definedNames>' + names + '</definedNames>' : '') + '</workbook>';
    rels += '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';

    files.push({ name: '[Content_Types].xml', text: ct });
    files.push({ name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' });
    files.push({ name: 'xl/workbook.xml', text: wb });
    files.push({ name: 'xl/_rels/workbook.xml.rels', text: rels });
    files.push({ name: 'xl/styles.xml', text: STYLES });
    sheets.forEach(function (s, i) { files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', text: s.sheet.xml() }); });

    return { bytes: zip(files), tabs: sheets.map(function (s) { return s.name; }), withScores: withScores,
      fileName: state.meta.year + ' MBO - ' + (only && state.forms[only] ? state.forms[only].label.replace(/[\\\/:*?"<>|]/g, ' ') : 'HQ format') + ' (SAMPLE DATA).xlsx' };
  }

  var api = { build: build, crc32: crc32, zip: zip };
  root.MBOXlsx = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
