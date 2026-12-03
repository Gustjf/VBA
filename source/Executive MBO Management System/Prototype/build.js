/* Packs Prototype/src into one self-contained HTML file. No packages:  node build.js
   Runs the tests first and stops unless they pass. */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process');
var VERSION = 'Tweaked UI';
var src = path.join(__dirname, 'src');
function read(f) { return fs.readFileSync(path.join(src, f), 'utf8'); }
function dataUri(f) { return 'data:image/png;base64,' + fs.readFileSync(path.join(src, f)).toString('base64'); }

var t = cp.spawnSync(process.execPath, [path.join(__dirname, 'tests', 'run-tests.js')], { encoding: 'utf8' });
process.stdout.write(t.stdout || '');
if (t.status !== 0) { console.log('STOPPED: the tests did not pass.'); process.exit(1); }

var app = read('app.js');
if (app.indexOf("var VERSION = '" + VERSION + "'") < 0) { console.log('STOPPED: the version in app.js does not match build.js.'); process.exit(1); }

var parts = {
  VERSION: VERSION, BUILT: new Date().toISOString().slice(0, 10),
  CSS: read('app.css'), CORE: read('core.js'), XLSX: read('xlsx.js'), FAILSAFE: read('failsafe.js'), FORMS: read('forms.js'), APP: app,
  LOGO_DOOSAN: dataUri('brand/doosan-logo.png'), LOGO_BOBCAT: dataUri('brand/bobcat-logo.png')
};
var html = read('index.html').replace(/\{\{([A-Z_]+)\}\}/g, function (m, k) { return parts[k].replace(/<\/script/gi, '<\\/script'); });
var out = path.join(__dirname, 'Executive MBO Management System - ' + VERSION + '.html');
fs.writeFileSync(out, html);
console.log('DONE: ' + path.basename(out) + ' (' + Math.round(html.length / 1024) + ' KB)');
