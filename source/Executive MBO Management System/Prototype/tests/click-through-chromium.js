/* The same flows as click-through.sh, in headless Chromium (the engine of Microsoft Edge), for a machine without Firefox.
     node tests/click-through-chromium.js [width] [height] [extra query] [output folder]
     examples:  node tests/click-through-chromium.js
                node tests/click-through-chromium.js 1366 768 "zoom=125&"
                node tests/click-through-chromium.js 1366 768 "mode=data&" /tmp/shots
   Needs: Node with Playwright and its Chromium. The flows are read from click-through.sh, so there is one list to keep.
   A flow is bad when the red error bar is on screen or the browser reports an error. The pictures stay in the output folder. Exit code 0 = none bad. */
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), os = require('os');
const P = path.join(__dirname, '..');
const W = +(process.argv[2] || 1536), H = +(process.argv[3] || 864), X = process.argv[4] || '', out = process.argv[5] || fs.mkdtempSync(path.join(os.tmpdir(), 'mbo-flows-'));
fs.mkdirSync(out, { recursive: true });
// read the flows of click-through.sh here, with no bash, so the check also runs on Windows:
// FIX='...' is taken as written; LOCK="..." and SCORE="..." and each  s <name> <route> "<steps>"  get $NAME filled in and \" read as "
const sh = fs.readFileSync(path.join(P, 'tests/click-through.sh'), 'utf8').split(/\r?\n/);
const start = sh.findIndex(l => l.startsWith('FIX=')), end = sh.findIndex(l => l.startsWith('python3'));
const vars = {}, dq = t => t.replace(/\\(["\\$`])|\$\{?([A-Za-z_]\w*)\}?/g, (m, esc, name) => esc !== undefined ? esc : (vars[name] || ''));
const lines = [];
for (const l of sh.slice(start, end)) {
  let m;
  if ((m = /^([A-Z_]+)='([^']*)'/.exec(l))) vars[m[1]] = m[2];
  else if ((m = /^([A-Z_]+)="((?:[^"\\]|\\.)*)"/.exec(l))) vars[m[1]] = dq(m[2]);
  else if ((m = /^s (\S+) (\S+) "((?:[^"\\]|\\.)*)"/.exec(l))) lines.push([m[1], m[2], dq(m[3])]);
  else if (/^s /.test(l)) throw new Error('click-through.sh: a flow line this reader does not understand: ' + l);
}
if (!lines.length) throw new Error('click-through.sh: no flows found');
(async () => {
  const br = await require('./browser').launch(); let bad = 0;
  const file = require('url').pathToFileURL(path.join(P, 'Executive MBO Management System - Tweaked UI.html')).href;
  for (const [name, route, q] of lines) {
    const ctx = await br.newContext({ viewport: { width: W, height: H } }); const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(file + '?fresh=1&still=1&' + X + q + '#' + route);
    await page.waitForTimeout(120);
    const crash = await page.$('#crash'); const txt = crash ? await crash.textContent() : '';
    await page.screenshot({ path: path.join(out, name + '.png') });
    if (crash || errs.length) { bad++; console.log('BAD', name, txt.slice(0, 160), errs.join(' | ').slice(0, 200)); }
    await ctx.close();
  }
  console.log('checked', lines.length, 'flows,', bad, 'bad. Pictures in', out);
  await br.close(); process.exit(bad ? 1 : 0);
})();
