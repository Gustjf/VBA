/* Executive MBO Management System - Microsoft Forms: the files that go to and come from the self-review forms, one form for each executive (decision 121).
   questionsDoc(state, formId) -> { bytes, fileName, title, subtitle, questions }   the Word file that Forms turns into the form of one executive ("Quick import")
   bundle(state, logoBytes)    -> { bytes, fileName, forms }   every Word file, the logo and the guide in one zip file
   readWorkbook(bytes)   -> a promise of the first table of an .xlsx file, as rows of cell values (the results workbook of the form)
   linksCsv(state)       -> { text, fileName, rows }                the personal link of every executive, for a mail merge
   Microsoft Forms cannot be made or read from outside, so these files are the bridge: an admin imports one and opens the other. */
(function (root) {
  'use strict';
  var M = root.MBO || (typeof require !== 'undefined' ? require('./core.js') : null);
  var X = root.MBOXlsx || (typeof require !== 'undefined' ? require('./xlsx.js') : null);

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* The Word file of one executive. Quick import reads a title, a subtitle and numbered questions; a line to write on under a
     question tells it that the answer is text. Nothing else is in the file, so nothing is left to guess. */
  function questionsDoc(state, formId) {
    var form = state.forms[formId], questions = M.formsQuestions(state, formId), title = M.formsTitle(state, formId);
    function p(text, o) {
      o = o || {};
      return '<w:p><w:pPr>' + (o.style ? '<w:pStyle w:val="' + o.style + '"/>' : '') + '<w:spacing w:after="' + (o.after === undefined ? 120 : o.after) + '"/></w:pPr>' +
        (text ? '<w:r><w:rPr>' + (o.bold ? '<w:b/>' : '') + '<w:sz w:val="' + (o.size || 22) + '"/></w:rPr><w:t xml:space="preserve">' + esc(text) + '</w:t></w:r>' : '') + '</w:p>';
    }
    var subtitle = 'For each MBO, type the result and a comment. Then select Submit. An answer can be left empty.';
    var body = p(title, { style: 'Title', bold: true, size: 40, after: 80 }) + p(subtitle, { style: 'Subtitle', size: 24, after: 320 });
    questions.forEach(function (q, i) { body += p((i + 1) + '. ' + q.title, { bold: true, after: 60 }) + p('______________________________________________', { after: 280 }); });
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body +
      '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/></w:style></w:styles>';
    var bytes = X.zip([
      { name: '[Content_Types].xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>' },
      { name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
      { name: 'word/_rels/document.xml.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'word/document.xml', text: doc },
      { name: 'word/styles.xml', text: styles }
    ]);
    return { bytes: bytes, fileName: title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + '.docx', title: title, subtitle: subtitle, questions: questions, name: form.name };
  }
  var COLOR = '005EB8';      /* Doosan Endeavour Blue: the theme color of every form */
  /* The guide, as plain text: the same steps as in the app, for the folder with all the files. */
  function guide(state) {
    return ['MBO self-review ' + state.meta.year + ' - how to make the forms in Microsoft Forms', '',
      'One form for each executive. About one minute for each.', '',
      '1. Open forms.office.com. Select "Quick import" and the Word file of the executive, then "Form".',
      '2. In the form, select "Style", then the plus sign. Type the color ' + COLOR + '.',
      '3. Click the title of the form, then the picture button beside it. Select "Doosan Bobcat logo.png".',
      '4. Select "Collect responses". Select "Only people in my organization". Copy the link.',
      '5. In the Executive MBO Management System, paste the link: Tools, "Connect the forms" has every executive in one list.', '',
      'The replies: in the form, open "Responses" and select "Open results in Excel". Open that workbook in the Executive MBO Management System with "Add the replies".', ''].join('\r\n');
  }
  /* Every Word file, the logo and the guide in one zip file, so that a year is set up from one download. */
  function bundle(state, logoBytes) {
    var files = [{ name: 'How to make the forms.txt', text: guide(state) }], n = 0;
    if (logoBytes) files.push({ name: 'Doosan Bobcat logo.png', bytes: logoBytes });
    state.formOrder.forEach(function (id) { if (!state.forms[id].items.length) return; var d = questionsDoc(state, id); files.push({ name: 'Word files/' + d.fileName, bytes: d.bytes }); n++; });
    return { bytes: X.zip(files), fileName: state.meta.year + ' MBO self-review - files for Microsoft Forms.zip', forms: n };
  }

  /* ---------- reading the results workbook ---------- */

  function u16(b, i) { return b[i] | (b[i + 1] << 8); }
  function u32(b, i) { return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0; }
  function text(bytes) { return new TextDecoder('utf-8').decode(bytes); }
  function inflate(bytes) {
    var ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter();
    w.write(bytes).catch(function () { /* told by the reader below */ }); w.close().catch(function () { /* told by the reader below */ });
    return new Response(ds.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  /* the files inside a zip, by name -> a promise of their bytes. Read from the list at the end of the file, as every zip reader does. */
  function unzip(bytes) {
    var end = -1, i;
    for (i = bytes.length - 22; i >= 0 && i > bytes.length - 70000; i--) if (bytes[i] === 0x50 && bytes[i + 1] === 0x4B && bytes[i + 2] === 5 && bytes[i + 3] === 6) { end = i; break; }
    if (end < 0) throw new Error('not a zip file');
    var n = u16(bytes, end + 10), at = u32(bytes, end + 16), files = {};
    for (i = 0; i < n; i++) {
      if (u32(bytes, at) !== 0x02014B50) throw new Error('damaged zip file');
      var method = u16(bytes, at + 10), csize = u32(bytes, at + 20), nameLen = u16(bytes, at + 28), extra = u16(bytes, at + 30), comment = u16(bytes, at + 32), local = u32(bytes, at + 42);
      var name = text(bytes.subarray(at + 46, at + 46 + nameLen));
      var start = local + 30 + u16(bytes, local + 26) + u16(bytes, local + 28);
      files[name] = { method: method, data: bytes.subarray(start, start + csize) };
      at += 46 + nameLen + extra + comment;
    }
    return {
      names: Object.keys(files),
      get: function (name) {
        var f = files[name];
        if (!f) return Promise.resolve(null);
        if (f.method === 0) return Promise.resolve(f.data);
        if (f.method === 8) return inflate(f.data);
        return Promise.reject(new Error('a way of packing that is not known'));
      }
    };
  }
  function unesc(s) {
    return s.replace(/&#x([0-9a-fA-F]+);/g, function (m, h) { return String.fromCodePoint(parseInt(h, 16)); }).replace(/&#(\d+);/g, function (m, d) { return String.fromCodePoint(+d); })
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
      .replace(/_x([0-9A-Fa-f]{4})_/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); });      /* Excel writes a line break in a cell as _x000D_ */
  }
  function plain(xml) {      /* the text of a string item: every <t>, without the phonetic guides */
    var out = '';
    xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').replace(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g, function (m, t) { out += unesc(t); return ''; });
    return out.replace(/\r\n?/g, '\n');
  }
  function colIndex(ref) { var n = 0, m = /^[A-Z]+/.exec(ref); if (!m) return -1; for (var i = 0; i < m[0].length; i++) n = n * 26 + (m[0].charCodeAt(i) - 64); return n - 1; }
  /* The first sheet of a workbook as rows of values: text as text, numbers as numbers (a date is a number of days), empty as ''. */
  function readWorkbook(bytes) {
    if (typeof DecompressionStream === 'undefined' || typeof TextDecoder === 'undefined') return Promise.reject(new Error('This browser cannot open a workbook. Use Google Chrome or Microsoft Edge.'));
    var z;
    try { z = unzip(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)); } catch (e) { return Promise.reject(new Error('This file is not an Excel workbook (.xlsx).')); }
    var sheet = z.names.filter(function (n) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(n); }).sort(function (a, b) { return (+a.match(/\d+/)[0]) - (+b.match(/\d+/)[0]); })[0];
    if (!sheet) return Promise.reject(new Error('This file is not an Excel workbook (.xlsx).'));
    return Promise.all([z.get('xl/sharedStrings.xml'), z.get(sheet)]).then(function (got) {
      var shared = [], rows = [];
      if (got[0]) text(got[0]).replace(/<si>([\s\S]*?)<\/si>|<si\/>/g, function (m, inner) { shared.push(inner ? plain(inner) : ''); return ''; });
      text(got[1]).replace(/<row\b[^>]*>([\s\S]*?)<\/row>/g, function (m, inner) {
        var row = [], next = 0;
        inner.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, function (c, attrs, body) {
          var r = /\br="([A-Z]+)\d+"/.exec(attrs), t = /\bt="([^"]+)"/.exec(attrs), at = r ? colIndex(r[1]) : next, v = /<v>([\s\S]*?)<\/v>/.exec(body || ''), val = '';
          if (t && t[1] === 's') val = v ? (shared[+v[1]] === undefined ? '' : shared[+v[1]]) : '';
          else if (t && t[1] === 'inlineStr') val = plain(body || '');
          else if (t && (t[1] === 'str' || t[1] === 'e')) val = v ? unesc(v[1]) : '';
          else if (t && t[1] === 'b') val = v && v[1] === '1' ? 'TRUE' : 'FALSE';
          else if (v) val = isFinite(+v[1]) && v[1].trim() !== '' ? +v[1] : unesc(v[1]);
          while (row.length < at) row.push('');
          row[at] = val; next = at + 1;
          return '';
        });
        rows.push(row);
        return '';
      });
      return rows;
    });
  }

  /* Every executive with the link of their form, as a list for a mail merge. Opens in Excel. */
  function linksCsv(state) {
    function q(v) { return '"' + String(v).replace(/"/g, '""') + '"'; }
    var lines = [['Executive', 'First name', 'Position', 'Link'].map(q).join(',')], n = 0;
    state.formOrder.forEach(function (id) {
      var f = state.forms[id], url = M.formLink(state, id);
      if (url) { lines.push([f.label, String(f.name).split(' ')[0], f.position || '', url].map(q).join(',')); n++; }      /* the first name is for the greeting of a mail merge */
    });
    return { text: '﻿' + lines.join('\r\n') + '\r\n', fileName: state.meta.year + ' MBO self-review - links.csv', rows: n };
  }

  var api = { questionsDoc: questionsDoc, bundle: bundle, guide: guide, COLOR: COLOR, readWorkbook: readWorkbook, linksCsv: linksCsv };
  root.MBOForms = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
