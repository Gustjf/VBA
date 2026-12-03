/* Reads every word on screen (text, hover help, labels for screen readers) on 42 pages and dialogs of the built prototype, and reports
   words the writing standard no longer uses:  node tests/words-check.js
   Add a word to the list "bad" when the standard retires it. Needs: Node with Playwright and its Chromium. Exit code 0 = none found. */
const { chromium } = require('playwright'); const path = require('path');
const file = require('url').pathToFileURL(path.join(__dirname, '..', 'Executive MBO Management System - Tweaked UI.html')).href;
const FIX = 'click:tbody tr:nth-child(9) [data-ek^="w|"];type:input[data-editing]=15', LOCK = FIX + ';click:%23top .btn.primary;click:[data-go];click:%23seal', SCORE = LOCK + ';click:%23top .btn.primary;click:[data-go]';
const pages = [['overview', 'noguide=1'], ['mbo/F03', 'noguide=1'], ['mbo/F03', 't=click:tbody tr.click td'], ['master', 'noguide=1'], ['master', 't=click:tbody tr.click td'], ['cascade', 'noguide=1'], ['cascade/who', 'noguide=1'], ['cascade/who', 't=click:[data-fk=wlshared]'], ['mbo/F03', 't=click:tbody tr.click td;click:[data-fold=used]'], ['history', 'noguide=1'], ['history/log', 'noguide=1'], ['tools', 'noguide=1'],
  ['overview', 't=click:[data-guide]'], ['overview', 't=click:[data-newmbo]'], ['mbo/F07', 't=click:[data-delmbo]'], ['mbo/F03', 't=click:[data-act=export]'], ['mbo/F03', 't=click:[data-add]'], ['mbo/F03', 't=click:[data-meet]'], ['mbo/F03', 't=click:[data-editmbo]'],
  ['overview', 't=click:%23top .btn.primary'], ['mbo/F12', 't=' + FIX + ';click:%23top .btn.primary'], ['mbo/F12', 't=' + FIX + ';click:%23top .btn.primary;click:[data-go]'], ['mbo/F12', 't=' + SCORE], ['mbo/F12', 't=' + SCORE + ';click:tbody tr.click td'], ['mbo/F12', 'forms=demo&t=' + SCORE + ';click:[data-selfreview]'], ['mbo/F12', 't=' + SCORE + ';click:[data-selfreview]'], ['tools', 'forms=demo&noguide=1'], ['overview', 't=' + SCORE + ';click:%23top .btn.primary'],
  ['overview', 't=click:.track'], ['overview', 't=click:[data-act=save]'], ['overview', 't=click:.rail-user'], ['tools', 't=click:[data-viewonly]'], ['tools', 't=click:[data-nextyear]'], ['master', 't=click:tbody tr.click td;click:[data-carriers]'], ['master', 't=click:[data-paste]'], ['mbo/F03', 't=click:tbody tr:nth-child(2) [data-ek^="w|"];type:input[data-editing]=12'],
  ['mbo/F03', 't=click:tbody tr.click td;type:%23pf-target=250'], ['mbo/F03', 't=click:[data-agree]'], ['history', 't=click:[data-restore]'], ['mbo/F03', 't=click:[data-readon]'], ['mbo/F03', 't=click:[data-readon];click:[data-go]'], ['overview', 'reading=1&t=click:[data-readoff]'],
  ['mbo/F12', 'forms=demo&t=' + LOCK + ';click:[data-nav=tools];click:[data-fmall]'], ['mbo/F12', 'forms=demo&t=' + LOCK + ';click:[data-nav=tools];click:[data-fmall];click:[data-fmedit=F03]'], ['mbo/F12', 'forms=demo&t=' + LOCK + ';click:[data-selfreview];click:%23dlg .fmfoot .linkbtn']];
(async () => {
  const br = await require('./browser').launch(); const seen = {}; const bad = /\b(sheets?|CEO MBOs?|MBOS|VPS|you|your|cycle|flag|flags|flagged|reminder)\b/g; let n = 0;
  for (const [route, q] of pages) {
    const p = await (await br.newContext({ viewport: { width: 1536, height: 730 } })).newPage();
    await p.goto(file + '?fresh=1&still=1&' + q + '#' + route); await p.waitForTimeout(150);
    const text = await p.evaluate(() => { const out = [document.body.innerText]; document.querySelectorAll('[title],[data-tip],[aria-label],[placeholder]').forEach(e => out.push(e.getAttribute('title') || '', e.getAttribute('data-tip') || '', e.getAttribute('aria-label') || '', e.getAttribute('placeholder') || '')); document.querySelectorAll('svg title').forEach(e => out.push(e.textContent)); return out.join('\n'); });
    text.split('\n').forEach(line => { if (line.match(bad) && !seen[line]) { seen[line] = 1; n++; console.log(route, '|', line.slice(0, 150)); } });
    await p.context().close();
  }
  console.log('pages scanned:', pages.length, '| lines with an old word:', n); await br.close();
  process.exit(n ? 1 : 0);
})();
