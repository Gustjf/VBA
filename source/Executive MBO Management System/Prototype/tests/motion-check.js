/* Checks the movement of the built prototype in headless Chromium (the engine of Microsoft Edge):  node tests/motion-check.js
   The other checks run with ?still=1, which turns every movement off, so they cannot see any of this.
   It looks at: the staged page entrance, the thumb that slides to the new choice (also at 125%), the mark in the side rail, the cell ring,
   the weight total that counts, the MBO panel (in, another MBO, out), undo, messages, Clean view / Grid view, dialogs (Esc, the guide,
   the lock and its seal), and that nothing moves when Windows has animations turned off.
   Needs: Node with Playwright and its Chromium. Takes about a minute. Exit code 0 = every line says ok. */
const { chromium } = require('playwright'); const path = require('path');
const P = path.join(__dirname, '..');
const file = require('url').pathToFileURL(path.join(P, 'Executive MBO Management System - Tweaked UI.html')).href;
let fails = 0; const ok = (c, m, x) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m + (x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };
(async () => {
  const br = await require('./browser').launch();
  async function open(q, route, opts) {
    const ctx = await br.newContext(Object.assign({ viewport: { width: 1366, height: 768 } }, opts || {}));
    const page = await ctx.newPage(); page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') page.errs.push(m.text()); });
    await page.goto(file + '?fresh=1&' + q + '#' + route); return page;
  }
  const anims = p => p.evaluate(() => document.getAnimations().map(a => ({ n: a.animationName || 'waapi', ps: a.effect.pseudoElement || '', t: a.effect.target && (a.effect.target.className && a.effect.target.className.baseVal !== undefined ? a.effect.target.className.baseVal : a.effect.target.className), st: a.playState })));
  for (const zoom of ['', 'zoom=125&']) {
    console.log('--- ' + (zoom || 'zoom=100'));
    // 1 page entrance
    let p = await open(zoom + 'noguide=1', 'overview');
    let a = await anims(p);
    ok(a.filter(x => x.n === 'rise').length >= 4, 'overview: blocks rise on load', a.filter(x => x.n === 'rise').length);
    ok(a.filter(x => x.n === 'waapi').length >= 2, 'overview: rings and bars sweep', a.filter(x => x.n === 'waapi').length);
    await p.waitForTimeout(1000);
    a = await anims(p);
    ok(a.filter(x => x.st === 'running').length === 0, 'overview: all motion finished after 1s', a.filter(x => x.st === 'running'));
    ok(await p.evaluate(() => [...document.querySelectorAll('.page > *')].every(e => getComputedStyle(e).transform === 'none' && getComputedStyle(e).opacity === '1')), 'overview: no transform or opacity left on blocks');
    // filter thumb
    const before = await p.evaluate(() => { const b = document.querySelector('[data-flip=ovfilter] .on').getBoundingClientRect(); return b.left; });
    await p.click('[data-flip=ovfilter] button:nth-child(2)');
    let th = await p.evaluate((before) => {
      const on = document.querySelector('[data-flip=ovfilter] .on'); const an = on.getAnimations({ subtree: true }).filter(x => x.effect.pseudoElement === '::before')[0];
      if (!an) return null; an.pause(); an.currentTime = 0;
      const k = (() => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;width:100px'; document.body.appendChild(d); const w = d.getBoundingClientRect().width / 100; d.remove(); return w; })();
      const res = { left: parseFloat(getComputedStyle(on, '::before').left), want: (before - on.getBoundingClientRect().left) / k, k }; an.play(); return res;
    }, before);
    ok(th && Math.abs(th.left - th.want) < 1.5, 'filter: thumb starts where the old choice was', th);
    await p.waitForTimeout(400);
    // the same page again does not arrive again; one sheet to the next only softens
    await p.click('[data-nav=overview]');
    ok(await p.evaluate(() => document.querySelector('.page').className) === 'page', 'overview again: nothing replays');
    await p.click('.rail-form'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.querySelector('.page').className) === 'page in', 'overview to a sheet: staged entrance');
    await p.click('[title="Next executive"]');
    ok(await p.evaluate(() => document.querySelector('.page').className) === 'page soft', 'sheet to sheet: softens only');
    ok(await p.evaluate(() => document.querySelector('[data-flip=mode] .on').getAttribute('aria-pressed')) === 'true', 'switch: the chosen side says so (aria-pressed)');
    await p.waitForTimeout(300);
    // rail arrive + nav
    await p.click('[data-nav=master]');
    ok(await p.evaluate(() => document.querySelector('.rail-item.on').classList.contains('arrive')), 'rail: new item arrives');
    ok(await p.evaluate(() => document.querySelectorAll('.arrive').length) === 1, 'rail: only one item arrives');
    await p.click('[data-flip=masterlevel] button:nth-child(2)');
    ok((await anims(p)).some(x => x.ps === '::before'), 'master: level thumb slides');
    // history tabs
    await p.click('[data-nav=history]'); await p.waitForTimeout(500);
    await p.click('[data-tab=log]');
    a = await anims(p);
    ok(a.some(x => x.ps === '::after'), 'history: tab underline slides');
    ok(await p.evaluate(() => document.querySelector('.page').className) === 'page part', 'history: tab change keeps the title still');
    ok(p.errs.length === 0, 'no errors', p.errs); await p.context().close();

    // 2 sheet: value change
    p = await open(zoom + 'noguide=1', 'mbo/F12'); await p.waitForTimeout(900);
    ok(await p.textContent('.total .v') === '95%', 'sheet: total is 95%');
    await p.click('tbody tr:nth-child(9) [data-ek^="w|"]'); await p.waitForSelector('input.cein');
    ok((await anims(p)).some(x => x.n === 'ringin'), 'cell: focus ring grows');
    await p.keyboard.type('15'); await p.keyboard.press('Enter');
    await p.waitForTimeout(90);
    const mid = await p.textContent('.total .v');
    ok(/^(9[5-9]|100)%$/.test(mid), 'sheet: total is counting', mid);
    ok(await p.evaluate(() => !!document.querySelector('.total .s.chg') && !!document.querySelector('.rail-form .st.chg')), 'sheet: status line and rail mark settle');
    ok(await p.evaluate(() => document.activeElement && document.activeElement.matches('input.cein')), 'sheet: the next cell is ready for typing at once');
    await p.waitForTimeout(700);
    ok(await p.textContent('.total .v') === '100%', 'sheet: total ends at 100%');
    await p.keyboard.press('Escape');
    // panel
    await p.click('tbody tr.click:nth-child(2) td:first-child');
    ok(await p.evaluate(() => document.querySelector('#panel').className) === 'in', 'panel: slides in');
    await p.waitForTimeout(400);
    await p.click('tbody tr.click:nth-child(4) td:first-child');
    ok(await p.evaluate(() => document.querySelector('#panel').className) === 'swap', 'panel: another MBO softens in');
    await p.evaluate(() => { document.querySelector('#p-body').scrollTop = 200; });
    await p.click('[data-closepanel]');
    let g = await p.evaluate(() => ({ ghost: !!document.querySelector('.panel-ghost'), panel: !!document.querySelector('#panel'), ids: document.querySelectorAll('.panel-ghost [id]').length, top: document.querySelector('.panel-ghost .p-body').scrollTop }));
    ok(g.ghost && !g.panel && g.ids === 0 && g.top === 200, 'panel: a picture of it leaves, scrolled the same, no ids', g);
    await p.waitForTimeout(350);
    ok(await p.evaluate(() => !document.querySelector('.panel-ghost')), 'panel: picture removed');
    // undo
    await p.keyboard.press('Control+z');
    ok(await p.evaluate(() => !!document.querySelector('[data-undo].undone')), 'undo: the arrow turns back');
    await p.waitForTimeout(150);
    ok(/^(9[5-9]|100)%$/.test(await p.textContent('.total .v')), 'undo: total counts back');
    await p.waitForTimeout(600);
    ok(await p.textContent('.total .v') === '95%', 'undo: total ends at 95%');
    // toast leaves
    ok(await p.evaluate(() => !!document.querySelector('.toast')), 'toast shown');
    await p.waitForTimeout(3600);
    ok(await p.evaluate(() => { const t = document.querySelector('.toast'); return !t || t.classList.contains('out'); }), 'toast: leaves after its time');
    // mode switch
    await p.click('[data-fk=modeData]');
    ok(await p.evaluate(() => document.querySelector('.page').classList.contains('soft')), 'mode: page softens');
    ok((await anims(p)).some(x => x.ps === '::before'), 'mode: thumb slides');
    await p.click('[data-nav=overview]');
    a = await anims(p);
    ok(a.filter(x => x.n === 'rise').length === 0 && a.filter(x => x.n === 'waapi').length === 0, 'data mode: no staged entrance, no sweep', a.map(x => x.n));
    ok(p.errs.length === 0, 'no errors', p.errs); await p.context().close();

    // 3 dialogs and the lock
    p = await open(zoom, 'mbo/F12'); await p.waitForTimeout(600);
    ok(await p.evaluate(() => document.querySelector('#dlg').open && document.querySelector('#dlg').classList.contains('fresh')), 'guide opens on first run');
    await p.keyboard.press('Escape');
    g = await p.evaluate(() => ({ open: document.querySelector('#dlg').open, ghost: !!document.querySelector('.dlg-ghost .dlg-box.wide') }));
    ok(!g.open && g.ghost, 'Esc: dialog closed at once, picture leaves', g);
    await p.waitForTimeout(300);
    ok(await p.evaluate(() => !document.querySelector('.dlg-ghost')), 'dialog picture removed');
    await p.click('[data-guide]'); await p.waitForTimeout(300);
    await p.click('.try:nth-child(1)');
    ok(await p.evaluate(() => document.activeElement && document.activeElement.id === 'pf-target'), 'guide "Change once": the target field has the cursor');
    await p.waitForTimeout(500);
    await p.evaluate(() => { location.hash = '#mbo/F12'; }); await p.waitForTimeout(500);
    await p.click('tbody tr:nth-child(9) [data-ek^="w|"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('15'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
    await p.click('#top .btn.primary'); await p.waitForTimeout(100);
    a = await anims(p);
    ok(a.filter(x => x.n === 'rise').length >= 4, 'lock dialog: its lines follow it in', a.filter(x => x.n === 'rise').length);
    await p.waitForTimeout(500);
    await p.click('[data-go]');
    g = await p.evaluate(() => ({ seal: !!document.querySelector('#seal'), moved: document.querySelector('.track').className, open: document.querySelector('#dlg').open }));
    ok(g.seal && g.moved === 'track' && !g.open, 'lock: seal shown, track waits', g);
    await p.waitForTimeout(700);
    await p.click('#seal');
    g = await p.evaluate(() => ({ moved: document.querySelector('.track').className, band: document.querySelector('.band').className }));
    ok(g.moved === 'track moved fwd' && /new/.test(g.band), 'lock: when the seal leaves, the track and the band show the change', g);
    await p.waitForTimeout(600);
    ok(await p.evaluate(() => !document.querySelector('#seal')), 'seal removed');
    ok(p.errs.length === 0, 'no errors', p.errs); await p.context().close();
  }
  // cascade map: one row per MBO, reachable by keyboard, tied to the panel and to the table under it
  console.log('--- cascade map');
  {
    const p = await open('noguide=1', 'cascade'); await p.waitForTimeout(700);
    ok(await p.evaluate(() => /CEO Strategic/.test(document.querySelector('.tree .node.th').textContent)) && await p.evaluate(() => !/CEO MBO/.test(document.body.innerText)), 'map: the top level is the CEO Strategic Objective');
    ok(await p.evaluate(() => [...document.querySelectorAll('.tree .row .node.ini')].map(n => n.querySelectorAll('text').length).join('')) === '222211', 'map: an MBO names its initiative where there is one, and stands alone where there is none');
    ok(await p.evaluate(() => { const td = document.querySelector('.tbl tr.group td'); return td.innerText.includes('MBOs') && !td.innerText.includes('MBOS'); }), 'a label in capitals keeps the small s of MBOs');
    ok(await p.evaluate(() => document.querySelectorAll('.tree .row').length) === 6 && await p.evaluate(() => document.querySelectorAll('.tree .wc').length) === 12, 'map: six MBO rows, two weights each');
    await p.focus('.tree .row:nth-of-type(2)'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => (document.querySelector('.p-code') || {}).textContent) === 'MBO 02', 'map: Enter on a row opens its MBO');
    ok(await p.evaluate(() => document.querySelectorAll('.tree .row.sel').length) === 1, 'map: the open MBO is marked on the map');
    ok(await p.evaluate(() => { const t = document.querySelector('.tree'); return t.scrollWidth <= t.clientWidth + 1; }), 'map: fits beside the panel without scrolling');
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.click('[data-ek="rw|G06|NA"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('10'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
    ok(await p.evaluate(() => document.querySelectorAll('.tree .row.flash').length) === 1, 'map: the changed MBO is highlighted on the map');
    ok(await p.evaluate(() => [...document.querySelectorAll('.tree .tot')].map(e => e.textContent).join('/')) === '100%/60%', 'map: the totals follow the change');
    await p.hover('tr[data-fk="row|G04"] td:nth-child(2)');
    ok(await p.evaluate(() => [...document.querySelectorAll('.tree .row.hot')].map(r => r.dataset.goal).join()) === 'G04', 'table: the row under the pointer is marked on the map');
    ok(await p.evaluate(() => document.querySelectorAll('tbody .flagline').length) > 0, 'table: an MBO with a flagged weight on a sheet says so');
    ok(await p.evaluate(() => [...document.querySelectorAll('tfoot td')].map(e => e.textContent).join('|')).then(t => t.includes('100%|60%')), 'table: the total counts the cascaded MBOs only');
    ok(p.errs.length === 0, 'no errors', p.errs); await p.context().close();
  }
  // keyboard and window: rows open with Enter, typing is never drawn over
  console.log('--- keyboard and resize');
  {
    const p = await open('noguide=1', 'overview'); await p.waitForTimeout(700);
    await p.focus('tbody tr.click'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.querySelector('h1').textContent) === 'Edward Song', 'Enter on an Overview row opens the sheet');
    await p.focus('tbody tr.click:nth-child(3)'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => (document.querySelector('.p-code') || {}).textContent) === 'MBO 03' && await p.evaluate(() => document.activeElement.tagName) === 'TR', 'Enter on an MBO row opens the panel and the row keeps the keyboard');
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.click('tbody tr:nth-child(2) [data-ek^="w|"]'); await p.waitForSelector('input.cein'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => !document.querySelector('#panel') && document.activeElement.dataset.ek === 'w|G03'), 'Enter in a cell moves to the next cell and opens nothing');
    await p.keyboard.type('33'); await p.setViewportSize({ width: 1100, height: 700 }); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.activeElement.value) === '33', 'a window resize keeps the text that is being typed');
    await p.keyboard.press('Escape'); await p.click('[data-act=save]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.getElementById(document.querySelector('#dlg').getAttribute('aria-labelledby')).textContent) === 'Save a version', 'a dialog is named by its title');
    ok(p.errs.length === 0, 'no errors', p.errs); await p.context().close();
  }
  // the things an admin does every day: add several MBOs, mark as agreed, a direction, a score of one's own, a page of paper
  console.log('--- daily work');
  {
    const p = await open('noguide=1', 'mbo/F12'); await p.waitForTimeout(700);
    await p.click('[data-agree]', { force: true }); await p.waitForTimeout(250);      /* marked as not available (aria-disabled), but it answers a click */
    ok(await p.evaluate(() => /add up to 100%/.test((document.querySelector('.toast') || {}).innerText || '') && !document.querySelector('.head-chips .chip.green')), 'Mark as agreed under 100% answers with the reason and marks nothing');
    await p.click('[data-add]'); await p.waitForTimeout(250); await p.keyboard.type('MBO 09'); await p.keyboard.press('Enter'); await p.waitForTimeout(350);
    ok(await p.evaluate(() => document.querySelector('#dlg').open && /1 added/i.test(document.querySelector('#dlg .eyebrow').innerText) && document.querySelector('#dlg .d-foot .btn').innerText.trim() === 'Done'), 'Add an MBO: Enter adds the first match and the dialog stays open, with Done');
    ok(await p.evaluate(() => document.activeElement.getAttribute('aria-label')) === 'Find an MBO', 'and the search field has the keyboard for the next one');
    await p.keyboard.type('MBO 10'); await p.keyboard.press('Enter'); await p.waitForTimeout(350);
    await p.click('#dlg .d-foot .btn'); await p.waitForTimeout(300);
    ok(await p.textContent('.total .v') === '115%' && await p.evaluate(() => document.querySelectorAll('tbody tr.click').length) === 12, 'two MBOs were added in one visit to the dialog');
    await p.keyboard.press('Control+z'); await p.waitForTimeout(250); await p.keyboard.press('Control+z'); await p.waitForTimeout(700);
    ok(await p.textContent('.total .v') === '95%', 'and two undos take both back');
    // threshold, target and cap are three typed numbers: none follows another, and numbers that go down are in order
    await p.click('tbody tr.click:nth-child(9) td:first-child'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => !document.querySelector('[data-dir]') && !/follow/i.test(document.querySelector('#panel').innerText)), 'the panel has no direction switch and promises no rule');
    await p.fill('#pf-target', '700'); await p.keyboard.press('Tab'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => [...document.querySelectorAll('#pf-threshold, #pf-target, #pf-cap')].map(e => e.value).join()) === '720,700,960', 'a new target leaves threshold and cap as they were');
    ok(await p.evaluate(() => !!document.querySelector('.help.warn') && /Check the order/.test(document.querySelector('.toast').innerText)), 'numbers in no order are pointed out, in the panel and in the message');
    await p.fill('#pf-cap', '650'); await p.keyboard.press('Tab'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => !document.querySelector('.help.warn') && !!document.querySelector('.scale')), 'threshold 720, target 700, cap 650 go down (less is better): in order, with its scale');
    // a result can be a few words instead of a number
    await p.fill('#pf-target', '3 sites doing X'); await p.keyboard.press('Tab'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.querySelector('#pf-target').value) === '3 sites doing X' && await p.evaluate(() => !document.querySelector('.scale') && !document.querySelector('.help.warn')), 'a target in words is kept as words: no scale, no order warning');
    ok(await p.evaluate(() => { const c = document.querySelector('[data-ek="g|G35|target"]'); return c.classList.contains('txt') && c.textContent === '3 sites doing X' && /3 sites doing X/.test(c.title); }), 'the table shows the words, whole on hover');
    ok(await p.evaluate(() => !!document.querySelector('#panel .cols1')), 'in the panel each of the three gets a full line');
    await p.fill('#pf-target', '12,5'); await p.keyboard.press('Tab'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => /not a number/.test(document.querySelector('.toast').innerText) && document.querySelector('[data-ek="g|G35|target"]').textContent === '3 sites doing X'), 'a mistyped number is refused and is not kept as words');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.keyboard.press('Control+z'); await p.waitForTimeout(250); await p.keyboard.press('Control+z'); await p.waitForTimeout(250); await p.keyboard.press('Control+z'); await p.waitForTimeout(600);
    // one page of paper, whatever the window
    const pdf = await p.pdf({ landscape: true, preferCSSPageSize: true, printBackground: true });
    ok((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length === 1, 'ten MBOs print on one landscape page');
    ok(await p.evaluate(() => document.querySelectorAll('tbody tr.click').length) === 10, 'and the screen is as before after printing');
    // scoring: a self-evaluation belongs to one executive
    await p.click('tbody tr:nth-child(9) [data-ek^="w|"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('15'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
    await p.click('#top .btn.primary'); await p.waitForTimeout(400); await p.click('[data-go]'); await p.waitForTimeout(400); await p.click('#seal'); await p.waitForTimeout(600);
    await p.click('#top .btn.primary'); await p.waitForTimeout(400); await p.click('[data-go]'); await p.waitForTimeout(500);
    await p.click('[data-ek="s|G11|self|impact"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('90'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => /self-evaluation of Jim Flynn/.test(document.querySelector('.toast').innerText)), 'a self-evaluation is typed for one executive, and the message says for whom');
    await p.evaluate(() => { location.hash = '#mbo/F10'; }); await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.querySelector('[data-ek="s|G11|self|impact"]').textContent) !== '90', 'another executive with the same MBO keeps a self-evaluation of their own');
    // the President final is for one executive too (decision 107)
    await p.click('[data-ek="s|G11|final|impact"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('111'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => /President final score of /.test(document.querySelector('.toast').innerText)), 'a President final score is typed for one executive, and the message says for whom');
    await p.evaluate(() => { location.hash = '#mbo/F12'; }); await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.querySelector('[data-ek="s|G11|final|impact"]').textContent) !== '111', 'another executive with the same MBO keeps a President final score of their own');
    // scores are typed in the MBO panel too: with the panel open the table has room for the totals only
    await p.click('tbody tr.click:nth-child(1) td:nth-child(2)'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.querySelectorAll('#panel .pscores .pr').length === 3 && !!document.querySelector('#panel .pscores .pr.priv .chip')), 'the panel has the three score sets of this executive, the private one marked');
    await p.fill('#ps-final-impact', '118'); await p.keyboard.press('Tab'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => /President final score of Jim Flynn changed/.test(document.querySelector('.toast:last-child').innerText) && document.querySelector('#ps-final-impact').value === '118'), 'a score typed in the panel is kept, and the message says for whom');
    ok(await p.evaluate(() => document.activeElement && document.activeElement.id) === 'ps-final-mgmt', 'Tab goes on to the next score');
    ok(await p.evaluate(() => document.querySelector('#panel .pscores .pr:last-child .tot').textContent) === '118', 'and the total of the set follows');
    await p.fill('#ps-self-mgmt', ''); await p.keyboard.press('Tab'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.querySelector('#ps-self-mgmt').value === '' && /self-evaluation of Jim Flynn changed/.test(document.querySelector('.toast:last-child').innerText)), 'an emptied field takes the score away');
    await p.keyboard.press('Control+z'); await p.waitForTimeout(500);
    await p.fill('#ps-final-mgmt', 'abc'); await p.keyboard.press('Tab'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => /That is not a number/.test(document.querySelector('.toast:last-child').innerText) && document.querySelector('#ps-final-mgmt').value !== 'abc'), 'what is not a number is refused, and the field shows the score as it is');
    await p.screenshot({ path: process.env.MBO_SHOT || '/dev/null' }).catch(() => {});
    await p.click('[data-closepanel]'); await p.waitForTimeout(400);
    // while scoring the three results share one column: no number is cut, and results in words get a line each
    ok(await p.evaluate(() => [...document.querySelectorAll('tbody tr.click td:nth-child(4)')].every(td => td.scrollWidth <= td.clientWidth + 1)), 'no threshold, target or cap is cut in the scoring table');
    await p.click('[data-meet]'); await p.waitForTimeout(700);
    ok(await p.evaluate(() => [...document.querySelectorAll('tbody tr.click td')].filter(td => /·/.test(td.textContent)).every(td => td.scrollWidth <= td.clientWidth + 1)), 'nor in the meeting view, where the text is larger');
    await p.click('[data-leave]'); await p.waitForTimeout(500);
    await p.evaluate(() => { location.hash = '#mbo/F03'; }); await p.waitForTimeout(600);
    ok(await p.evaluate(() => { const td = document.querySelector('td.ttc3'); return !!td && td.children.length === 3 && /3 sites: lorem ipsum$/.test(td.children[1].textContent); }), 'results in words are on three lines: threshold, target, cap');
    await p.evaluate(() => { location.hash = '#mbo/F12'; }); await p.waitForTimeout(600);
    ok(p.errs.length === 0, 'no errors', p.errs); await p.context().close();
  }
  // which executives have an MBO (decision 107)
  console.log('--- executives of an MBO');
  {
    const p = await open('noguide=1', 'master'); await p.waitForTimeout(700);
    await p.click('tbody tr.click:nth-child(5) td:nth-child(2)'); await p.waitForTimeout(400);
    const code = await p.evaluate(() => document.querySelector('#panel').innerText.match(/MBO \d+/)[0]);
    await p.click('[data-carriers]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.querySelectorAll('#dlg .pick-row.ck input:checked').length) === 16 && await p.locator('#dlg [data-go]').isDisabled(), 'the list opens with every executive that has the MBO, and nothing to apply');
    await p.locator('#dlg .pick-row.ck').nth(3).click(); await p.locator('#dlg .pick-row.ck').nth(8).click();
    ok(await p.evaluate(() => /14 of 16 selected · 2 removed/.test(document.querySelector('#dlg .pick-count').textContent)), 'the count says what changes');
    await p.click('#dlg [data-go]'); await p.waitForTimeout(500);
    ok(await p.evaluate(c => { const t = document.querySelector('.toast').innerText; return t.includes(c + ' removed from 2 executives') && /Used by 14 executives now/.test(t); }, code), 'two executives are taken off a cascaded MBO in one step, and the message says so');
    ok(await p.evaluate(() => /14 executives/.test(document.querySelector('#panel .sect h3 .n') ? [...document.querySelectorAll('#panel .sect h3')].map(e => e.textContent).join('|') : '')), 'the panel counts 14 executives');
    ok(await p.evaluate(() => { const t = document.querySelector('.toast'); return /do not add up to 100% now/.test(t.innerText) && t.querySelector('button').textContent === 'Show them'; }), 'the message names the consequence and leads to the executives that are not at 100% now');
    await p.click('.toast button:last-child'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => [...document.querySelectorAll('#panel .sect h3')].map(e => e.textContent).join('|').includes('16 executives')), 'undo puts both executives back in one step');
    // a new executive gets only the cascaded MBOs that are ticked: none at first
    await p.evaluate(() => { location.hash = '#overview'; }); await p.waitForTimeout(500);
    await p.click('[data-newmbo]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.querySelectorAll('#dlg .pick-row.ck').length === 6 && !document.querySelector('#dlg .pick-row.ck input:checked')), 'add an executive: six cascaded MBOs to select, none ticked');
    await p.fill('#nf-name', 'Executive 22'); await p.locator('#dlg .pick-row.ck').nth(0).click(); await p.locator('#dlg .pick-row.ck').nth(4).click();
    ok(await p.evaluate(() => /2 of 6 selected, 20% in total/.test(document.querySelector('#dlg .pick-count').textContent)), 'the count adds the standard weights');
    await p.click('#dlg [data-go]'); await p.waitForTimeout(600);
    ok(await p.evaluate(() => document.querySelectorAll('tbody tr.click').length) === 2, 'the new executive has the two selected MBOs and no other');
    ok(p.errs.length === 0, 'no errors', p.errs); await p.context().close();
  }
  // who has each MBO: the grid, the gaps on the map, the panel that folds, columns that are named when hidden, targets in words
  console.log('--- who has each MBO, and the panel');
  {
    const p = await open('noguide=1', 'cascade'); await p.waitForTimeout(700);
    ok(await p.evaluate(() => [...document.querySelectorAll('.tree svg text.part')].map(t => t.textContent).join()) === '14 of 15,14 of 15', 'the map says "14 of 15" on the two cascaded MBOs that one executive is without');
    await p.click('[data-tab=who]'); await p.waitForTimeout(600);
    ok(await p.evaluate(() => location.hash) === '#cascade/who', 'the grid has its own address');
    ok(await p.evaluate(() => document.querySelectorAll('.tbl.who tbody tr:not(.group)').length === 16 && document.querySelectorAll('.tbl.who thead th.whoh').length === 6), 'the grid: 16 executives down, 6 cascaded MBOs across');
    ok(await p.evaluate(() => [...document.querySelectorAll('button.whob[aria-pressed=false]')].map(b => b.dataset.who).join()) === 'F07|G06,F16|G05', 'two places are empty: the two executives without one cascaded MBO');
    ok(await p.evaluate(() => [...document.querySelectorAll('.tbl.who tfoot td')].map(t => t.textContent).join('|').includes('15 of 16')), 'the foot counts who has each MBO');
    await p.click('[data-who="F07|G06"]'); await p.waitForTimeout(600);
    ok(await p.evaluate(() => document.querySelector('[data-who="F07|G06"]').getAttribute('aria-pressed') === 'true' && /MBO 06 added to Jason Mayberry at 5%\. The total is now 105%/.test(document.querySelector('.toast').innerText)), 'a click on an empty place adds the MBO at the standard weight, and the message says the new total');
    ok(await p.evaluate(() => document.activeElement && document.activeElement.dataset.who) === 'F07|G06', 'the keyboard stays on the place');
    await p.keyboard.press('Enter'); await p.waitForTimeout(600);
    ok(await p.evaluate(() => document.querySelector('[data-who="F07|G06"]').getAttribute('aria-pressed') === 'false' && /MBO 06 removed from Jason Mayberry/.test(document.querySelector('.toast').innerText)), 'Enter on a filled place removes the MBO');
    await p.keyboard.press('Control+z'); await p.waitForTimeout(500); await p.keyboard.press('Control+z'); await p.waitForTimeout(600);
    ok(await p.evaluate(() => [...document.querySelectorAll('button.whob[aria-pressed=false]')].length) === 2, 'two times undo: as before');
    // the arrow keys move from place to place
    await p.focus('[data-who="F03|G02"]'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown');
    ok(await p.evaluate(() => document.activeElement.dataset.who) === 'F04|G03', 'the arrow keys move right and down in the grid');
    await p.focus('[data-who="F01|G01"]'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowLeft');
    ok(await p.evaluate(() => document.activeElement.dataset.who) === 'F01|G01', 'and stop at the edge');
    // the grid on paper: 16 executives on one landscape page
    await p.evaluate(() => window.dispatchEvent(new Event('beforeprint'))); await p.waitForTimeout(200);      /* what Ctrl+P does first */
    const gp = await p.pdf({ landscape: true, preferCSSPageSize: true, printBackground: true });
    await p.evaluate(() => window.dispatchEvent(new Event('afterprint'))); await p.waitForTimeout(300);
    ok((gp.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length === 1, 'the grid prints on one landscape page');
    await p.click('[data-fk=wlshared]'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.querySelectorAll('.tbl.who thead th.whoh').length === 8 && document.querySelector('#main').scrollWidth <= document.querySelector('#main').clientWidth + 1), 'the shared MBOs: 8 across, nothing off the side');
    await p.click('.tbl.who thead th.whoh button'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => !!document.querySelector('#panel') && document.querySelector('#panel [data-fold=used]').getAttribute('aria-expanded') === 'true'), 'a heading of the grid opens the MBO, with "Used by" open');
    // the panel from an executive's page: "Used by" starts folded and says how many; a click opens it
    await p.evaluate(() => { location.hash = '#mbo/F03'; }); await p.waitForTimeout(600);
    await p.click('tbody tr.click:nth-child(2) td'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => { const b = document.querySelector('#panel [data-fold=used]'); return b.getAttribute('aria-expanded') === 'false' && /16 executives/.test(b.textContent) && !document.querySelector('#panel .carry-row'); }), 'from an executive, "Used by" is folded and still says "16 executives"');
    await p.click('#panel [data-fold=used]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.querySelectorAll('#panel .carry-row').length > 0 && document.activeElement.dataset.fold === 'used'), 'a click unfolds it, and the keyboard stays on the heading');
    ok(await p.evaluate(() => document.querySelector('#panel [data-fold=miles]').getAttribute('aria-expanded')) === 'true', 'milestones that are filled in start open');
    // what is unfolded stays unfolded after the file is opened again
    await p.goto(p.url().replace('fresh=1&', '')); await p.reload(); await p.waitForTimeout(700); await p.click('tbody tr.click:nth-child(2) td');      /* "fresh" starts from nothing saved, so it is left out here */ await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.querySelector('#panel [data-fold=used]').getAttribute('aria-expanded')) === 'true', 'the unfolded part is still unfolded after the page is opened again');
    // a smaller window names the columns it leaves out
    await p.setViewportSize({ width: 1280, height: 590 }); await p.waitForTimeout(500);
    ok(await p.evaluate(() => { const c = document.querySelector('.toolbar .chip.quiet'), l = document.querySelector('.leftout'); return !!c && /3 columns not shown/.test(c.textContent) && /Definition of success, KPI, 2026 actual/.test(c.title) && !!l && /Definition of success, KPI, 2026 actual/.test(l.textContent); }), 'with the panel open at 1280 wide, the three columns left out are named');
    await p.click('[data-closepanel]'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => !document.querySelector('.toolbar .chip.quiet') && !document.querySelector('.leftout')), 'with the panel closed every column is back and nothing is said');
    // a target in words can be read in its place
    await p.setViewportSize({ width: 1536, height: 730 }); await p.waitForTimeout(500);
    ok(await p.evaluate(() => { const c = document.querySelector('[data-ek="g|G17|target"]'); return !!c && c.scrollHeight <= c.clientHeight + 1 && c.scrollWidth <= c.clientWidth + 1 && c.getBoundingClientRect().height > 30; }), 'a target in words wraps in its place and is not cut');
    // an executive with no MBOs yet is said to have none, not to be "100% under"
    await p.evaluate(() => { location.hash = '#overview'; }); await p.waitForTimeout(500);
    await p.click('[data-newmbo]'); await p.waitForTimeout(400); await p.fill('#nf-name', 'Executive 22'); await p.click('#dlg [data-go]'); await p.waitForTimeout(700);
    ok(await p.evaluate(() => /No MBOs yet/.test(document.querySelector('.total').textContent) && !/under 100%/.test(document.querySelector('.total').textContent) && /Use "Add an MBO"/.test(document.querySelector('.toolbar .hint').textContent)), 'an executive with no MBOs: "No MBOs yet", and where to start');
    ok(p.errs.length === 0, 'no errors', p.errs); await p.context().close();
  }
  // the self-review through Microsoft Forms: a form of their own for each executive, made from a Word file; replies from the results workbooks (decision 121)
  console.log('--- self-review, Microsoft Forms');
  {
    const os = require('os'), fs = require('fs'), zlib = require('zlib'), M = require(path.join(__dirname, '..', 'src', 'core.js'));
    const tmp = n => path.join(os.tmpdir(), 'mbo-' + Date.now() + '-' + n);
    const p = await open('noguide=1', 'mbo/F12'); await p.waitForTimeout(700);
    ok(await p.evaluate(() => !document.querySelector('[data-selfreview]')), 'in Draft there is no self-review yet');
    await p.click('tbody tr:nth-child(9) [data-ek^="w|"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('15'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
    await p.click('#top .btn.primary'); await p.waitForTimeout(400); await p.click('[data-go]'); await p.waitForTimeout(400); await p.click('#seal'); await p.waitForTimeout(600);
    // the guide: four items, each with a picture and its button
    await p.click('[data-selfreview]'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => { const d = document.querySelector('#dlg'); return /Make the form of Jim Flynn/.test(d.textContent) && d.querySelectorAll('.fmitem').length === 4 && d.querySelectorAll('.fmitem .fmpic > *').length === 4 && /Microsoft Forms/.test(d.querySelector('.eyebrow, .d-head').textContent) && !!d.querySelector('.fmark'); }), 'the guide has four steps, each with a picture of its item, under the name of Microsoft Forms');
    ok(await p.evaluate(() => { const img = [...document.querySelectorAll('#dlg .logopic img')]; return img.length === 2 && img.every(i => i.naturalWidth > 0 && i.getBoundingClientRect().right <= document.querySelector('#dlg .logopic').getBoundingClientRect().right + 1) && /MBO self-review 2027 - Jim Flynn/.test(document.querySelector('#dlg .docpic').textContent); }), 'the pictures show the Word file with its title and the two logos, inside their frames');
    const [d1] = await Promise.all([p.waitForEvent('download'), p.click('[data-fmdoc]')]); const docPath = tmp('q.docx'); await d1.saveAs(docPath); const docBytes = fs.readFileSync(docPath);
    ok(d1.suggestedFilename() === 'MBO self-review 2027 - Jim Flynn.docx' && docBytes[0] === 0x50 && docBytes.indexOf('20. Comment on MBO 36') > 0 && docBytes.indexOf('1. Result for MBO 01') > 0, 'the Word file is named for the executive and holds their 20 questions', d1.suggestedFilename());
    const [d2] = await Promise.all([p.waitForEvent('download'), p.click('[data-fmlogo]')]); const logoPath = tmp('logo.png'); await d2.saveAs(logoPath); const png = fs.readFileSync(logoPath);
    ok(d2.suggestedFilename() === 'Doosan Bobcat logo.png' && png[1] === 0x50 && png[2] === 0x4E && png.length > 3000, 'the logo downloads as a picture');
    await p.click('[data-fmcolor]'); await p.waitForTimeout(300); await p.focus('#fm-link'); await p.keyboard.press('Control+v'); await p.waitForTimeout(300);
    ok(await p.inputValue('#fm-link') === '005EB8', '"Copy" really puts the color on the clipboard: a paste gives 005EB8');
    await p.click('#dlg [data-go]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => /not a link to a form in Microsoft Forms.*Nothing was changed/.test(document.querySelector('#dlg .help.warn').textContent)), 'what is not a link to Microsoft Forms is refused with a sentence');
    await p.fill('#fm-link', 'https://forms.office.com/r/JimFlynn2027'); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
    ok(await p.evaluate(() => /The form of Jim Flynn is connected/.test(document.querySelector('.toast:last-child').innerText) && /Self-review of Jim Flynn/.test(document.querySelector('#dlg').textContent) && document.querySelector('#dlg [data-srlink]').href === 'https://forms.office.com/r/JimFlynn2027'), 'the link connects the form, and the dialog goes on to the email');
    ok(await p.evaluate(() => /Hello Jim,/.test(document.querySelector('#sr-text').textContent) && /Open the MBO self-review 2027/.test(document.querySelector('#sr-text').textContent) && !/forms\.office\.com/.test(document.querySelector('#sr-text').textContent)), 'the email is short, and the address is not shown in it');
    await p.click('[data-srcopy]'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => /The email is copied/.test(document.querySelector('.toast:last-child').innerText) && /Self-review sent/.test(document.querySelector('.head-chips').textContent)), 'copying the email marks the executive as sent');
    await p.evaluate(() => { const t = document.createElement('div'); t.id = 'pastehere'; t.contentEditable = 'true'; t.style.cssText = 'position:fixed;top:0;left:0;width:300px;height:100px;z-index:999;background:#fff'; document.body.appendChild(t); t.focus(); });
    await p.keyboard.press('Control+v'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => { const t = document.querySelector('#pastehere'), a = t.querySelector('a'); const okk = /Hello Jim,/.test(t.textContent) && !!a && a.href === 'https://forms.office.com/r/JimFlynn2027' && /Open the MBO self-review 2027/.test(a.textContent); t.remove(); return okk; }), 'a real paste gives the email with the link as a link');
    await p.evaluate(() => { const t = document.createElement('textarea'); t.id = 'plainhere'; t.style.cssText = 'position:fixed;top:0;left:0;width:300px;height:100px;z-index:999'; document.body.appendChild(t); t.focus(); });
    await p.keyboard.press('Control+v'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => { const t = document.querySelector('#plainhere'), v = t.value; t.remove(); return /^Hello Jim,/.test(v) && /Open the MBO self-review 2027:\r?\nhttps:\/\/forms\.office\.com\/r\/JimFlynn2027\r?\n/.test(v) && /Many thanks,\r?\nAaron$/.test(v.trim()); }), 'pasted where only plain text goes, the email has the address written out');
    // the browser refuses the copy: a second way is tried, and when that fails too the text is selected for Ctrl+C
    await p.click('[data-selfreview]'); await p.waitForTimeout(400);
    await p.evaluate(() => { window._exec = document.execCommand; document.execCommand = () => false; window._cw = navigator.clipboard.write; window._wrote = null; navigator.clipboard.write = items => { window._wrote = items; return Promise.resolve(); }; });
    await p.click('[data-srcopy]'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => !!window._wrote && window._wrote[0].types.includes('text/html') && window._wrote[0].types.includes('text/plain') && /The email is copied/.test(document.querySelector('.toast:last-child').innerText) && !document.querySelector('#dlg').open), 'when the first way to copy is refused, the second way copies the email, with and without the link as a link');
    await p.click('[data-selfreview]'); await p.waitForTimeout(400);
    await p.evaluate(() => { navigator.clipboard.write = () => Promise.reject(new Error('no')); });
    await p.click('[data-srcopy]'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => { const sel = String(window.getSelection()); return document.querySelector('#dlg').open && /Hello Jim,/.test(sel) && /Open the MBO self-review 2027/.test(sel) && /Press Ctrl\+C/.test(document.querySelector('.toast:last-child').innerText) && document.querySelector('#sr-text a').href === 'https://forms.office.com/r/JimFlynn2027'; }), 'when no way to copy works, the email stays open with its text selected and its real link, and the message says to press Ctrl+C');
    await p.evaluate(() => { document.execCommand = window._exec; navigator.clipboard.write = window._cw; });
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.click('[data-selfreview]'); await p.waitForTimeout(400); await p.click('#dlg .fmfoot .linkbtn'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const l = document.querySelector('#dlg [data-fmlock]'); return document.querySelectorAll('#dlg .fmitem').length === 4 && !document.querySelector('#fm-link') && !!l && /forms\.office\.com\/r\/JimFlynn2027/.test(l.textContent) && l.querySelector('a').href === 'https://forms.office.com/r/JimFlynn2027' && !l.querySelector('input'); }), '"Change the form" opens the guide again, with the connected link shown locked: there is no box to type in by accident');
    await p.focus('#dlg [data-fmlock] a'); await p.keyboard.type('xx'); await p.keyboard.press('Backspace'); await p.keyboard.press('Delete');
    ok(await p.evaluate(() => /forms\.office\.com\/r\/JimFlynn2027$/.test(document.querySelector('#dlg [data-fmlock] a').textContent)), 'typing, Backspace and Delete over a locked link change nothing');
    await p.click('#dlg [data-fmedit]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => { const i = document.querySelector('#fm-link'); return !!i && i.value === 'https://forms.office.com/r/JimFlynn2027' && document.activeElement === i && /Keep the old link/.test(document.querySelector('#dlg').textContent); }), 'the pencil opens the link for a change, with the old link in the box and a way back');
    await p.fill('#fm-link', 'https://forms.office.com/r/Other'); await p.click('#dlg .srsend .linkbtn'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => /JimFlynn2027$/.test(document.querySelector('#dlg [data-fmlock] a').textContent)), '"Keep the old link" drops what was typed');
    await p.click('#dlg [data-fmedit]'); await p.waitForTimeout(300);
    await p.fill('#fm-link', 'https://forms.office.com/Pages/DesignPageV2.aspx?subpage=design&id=abc'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => /for editing, not for answering.*Nothing was changed/.test(document.querySelector('#dlg .help.warn').textContent)), 'the address of the editing page is refused with a sentence');
    await p.fill('#fm-link', ''); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => /The form of Jim Flynn is disconnected/.test(document.querySelector('.toast:last-child').innerText) && !/is connected/.test(document.querySelector('.toast:last-child').innerText) && /Make the form of Jim Flynn/.test(document.querySelector('#dlg').textContent) && /Connect/.test(document.querySelector('#dlg [data-go]').textContent)), 'an emptied link disconnects the form, and the message says so');
    await p.fill('#fm-link', 'The link: https://forms.office.com/r/JimFlynn2027.'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.querySelector('#dlg [data-srlink]').href === 'https://forms.office.com/r/JimFlynn2027' && !document.querySelector('#dlg [data-fmstale]')), 'pasted with words around it, the link is found and the form is connected again');
    // the year goes back to Draft, a target changes, the year is locked again: the form now asks the old questions, and the app says so
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.click('#top .track'); await p.waitForTimeout(300); await p.click('[data-back]'); await p.waitForTimeout(300); await p.click('#dlg [data-go]'); await p.waitForTimeout(600);
    await p.click('tbody tr:nth-child(9) [data-ek$="|target"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('810'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    await p.click("#top .btn.primary"); await p.waitForTimeout(400); await p.click("[data-go]"); await p.waitForTimeout(400); await p.click("#seal"); await p.waitForTimeout(600);
    await p.click('[data-selfreview]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const n = document.querySelector('#dlg [data-fmstale]'); return !!n && /The MBOs changed after this form was made/.test(n.textContent) && /Change the form/.test(n.textContent); }), 'after a target changed, the dialog says that the form asks the old questions');
    await p.click('#dlg .fmfoot .linkbtn'); await p.waitForTimeout(400); await p.click('#dlg [data-go]'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => /Self-review of Jim Flynn/.test(document.querySelector('#dlg').textContent) && !document.querySelector('#dlg [data-fmstale]')), 'saving the link of the form that was made again clears the notice');
    // the same once more, confirmed in the list of all forms
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.click('#top .track'); await p.waitForTimeout(300); await p.click('[data-back]'); await p.waitForTimeout(300); await p.click('#dlg [data-go]'); await p.waitForTimeout(600);
    await p.click('tbody tr:nth-child(9) [data-ek$="|target"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('820'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
    await p.click("#top .btn.primary"); await p.waitForTimeout(400); await p.click("[data-go]"); await p.waitForTimeout(400); await p.click("#seal"); await p.waitForTimeout(600);
    await p.click('[data-nav=overview]'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => { const r = [...document.querySelectorAll('tbody tr.click')].find(x => /Jim Flynn/.test(x.textContent)); return /Form out of date/.test(r.textContent); }), 'the Overview says that the form of Jim Flynn is out of date');
    await p.click('[data-fmlist]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => /Self-review forms/.test(document.querySelector('#dlg h2').textContent) && document.querySelectorAll('#dlg .fmrows tbody tr').length === 16), 'the list of all forms also opens from the Overview, where the state of each self-review is shown');
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.querySelector('.toolbar').getBoundingClientRect().right <= window.innerWidth), 'the Overview with the button for the forms does not scroll sideways');
    await p.click('[data-nav=tools]'); await p.waitForTimeout(400); await p.click('[data-fmall]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const r = document.querySelector('[data-fmlock=F12]').closest('tr'); return /Out of date/.test(r.textContent) && /The MBOs changed after this form was made/.test(r.textContent) && !!r.querySelector('[data-fmfixed=F12]'); }), 'in the list, the row of a form that is out of date says so and offers "The form is corrected"');
    await p.click('[data-fmfixed=F12]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const r = document.querySelector('[data-fmlock=F12]').closest('tr'); return !/Out of date/.test(r.textContent) && !r.querySelector('[data-fmfixed]') && /JimFlynn2027$/.test(r.querySelector('[data-fmlock] a').textContent) && /noted as corrected/.test(document.querySelector('.toast:last-child').innerText); }), 'one click notes the form as corrected: the link stays, the row is in order again');
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.evaluate(() => { location.hash = '#mbo/F12'; }); await p.waitForTimeout(500);
    await p.click('[data-selfreview]').catch(() => {}); await p.click('#dlg .fmfoot .linkbtn'); await p.waitForTimeout(400);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    // Tools: everything for every executive in one file, and the list of links
    await p.evaluate(() => { location.hash = '#tools'; }); await p.waitForTimeout(600);
    ok(await p.evaluate(() => /1 of 16 forms are connected/.test(document.querySelector('.tools').textContent) && !!document.querySelector('.tools .fmtag .fmark')), 'the Tools page counts the connected forms');
    // every form in one list: paste a link, press Tab, paste the next
    await p.click('[data-fmall]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const d = document.querySelector('#dlg'); return /Self-review forms/.test(d.querySelector('h2').textContent) && d.querySelectorAll('.fmrows tbody tr').length === 16 && /1 of 16 connected/.test(d.querySelector('.eyebrow').textContent) && !d.querySelector('[data-fmrow=F12]') && /forms\.office\.com\/r\/JimFlynn2027/.test(d.querySelector('[data-fmlock=F12]').textContent) && !!d.querySelector('[data-fmrow=F03]') && d.getBoundingClientRect().bottom <= window.innerHeight; }), 'one list has every executive: a connected link is shown locked, an executive without a form has a box, and the count is at the top');
    await p.click('[data-fmedit=F12]'); await p.waitForTimeout(200); await p.keyboard.press('End'); await p.keyboard.type(' x'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.querySelector('#dlg').open && !document.querySelector('[data-fmrow=F12]') && /JimFlynn2027$/.test(document.querySelector('[data-fmlock=F12] a').textContent) && document.activeElement === document.querySelector('[data-fmedit=F12]')), 'in the list, Esc in an opened link keeps the old link, keeps the dialog open and returns to the pencil');
    await p.click('[data-fmedit=F12]'); await p.waitForTimeout(200); await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => /JimFlynn2027$/.test(document.querySelector('[data-fmlock=F12] a').textContent) && /1 of 16 connected/.test(document.querySelector('#dlg .eyebrow').textContent)), 'a link that was emptied and left is not taken away: the old link stays');
    await p.click('[data-fmedit=F12]'); await p.waitForTimeout(200); await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => /To take the link away, click "Disconnect"/.test(document.querySelector('[data-fmrow=F12]').closest('td').textContent)), 'emptied and Enter: the row says how a link is taken away on purpose');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.click('[data-fmedit=F12]'); await p.waitForTimeout(200); await p.keyboard.press('End'); await p.keyboard.type('  '); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => /JimFlynn2027$/.test(document.querySelector('[data-fmlock=F12] a').textContent) && !/Nothing was changed/.test(document.querySelector('[data-fmlock=F12]').closest('td').textContent)), 'spaces added at the end of a link change nothing');
    await p.fill('[data-fmrow=F03]', 'https://forms.office.com/r/JimFlynn2027'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => /already the form of Jim Flynn.*Nothing was changed/.test(document.querySelector('[data-fmrow=F03]').closest('td').textContent) && /1 of 16 connected/.test(document.querySelector('#dlg .eyebrow').textContent)), 'in the list, the link of another executive is refused in its own row');
    await p.fill('[data-fmrow=F03]', 'https://forms.office.com/r/Stacey2027'); await p.keyboard.press('Tab'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const r = document.querySelector('[data-fmlock=F03]').closest('tr'); return /Connected/.test(r.textContent) && !/Nothing was changed/.test(r.textContent) && !r.querySelector('input') && /2 of 16 connected/.test(document.querySelector('#dlg .eyebrow').textContent) && document.querySelector('#dlg').contains(document.activeElement) && /2 of 16 forms are connected/.test(document.querySelector('.tools').textContent); }), 'a good link is saved when its box is left: the row says Connected and locks, the count goes up, the page behind too, and the keyboard goes on');
    const [dRow] = await Promise.all([p.waitForEvent('download'), p.click('[data-fmrowdoc=F03]')]);
    ok(dRow.suggestedFilename() === 'MBO self-review 2027 - Stacey Breuer.docx', 'each row downloads the Word file of its executive');
    await p.click('[data-fmedit=F03]'); await p.waitForTimeout(200); await p.click('[data-fmoff=F03]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => /No form yet/.test(document.querySelector('[data-fmrow=F03]').closest('tr').textContent) && /1 of 16 connected/.test(document.querySelector('#dlg .eyebrow').textContent) && /is disconnected/.test(document.querySelector('.toast:last-child').innerText)), '"Disconnect" takes the link of that form away, on purpose');
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    const [d3] = await Promise.all([p.waitForEvent('download'), p.click('[data-fmzip]')]); const zipPath = tmp('all.zip'); await d3.saveAs(zipPath); const zb = fs.readFileSync(zipPath);
    ok(/files for Microsoft Forms\.zip$/.test(d3.suggestedFilename()) && zb.indexOf('Word files/MBO self-review 2027 - Amy Wilson.docx') > 0 && zb.indexOf('Doosan Bobcat logo.png') > 0 && zb.indexOf('How to make the forms.txt') > 0 && zb.indexOf(Buffer.from([0x89, 0x50, 0x4E, 0x47])) > 0, 'one zip file holds every Word file, the real logo and the guide');
    const [d4] = await Promise.all([p.waitForEvent('download'), p.click('[data-fmlinks]')]);
    ok(/links\.csv$/.test(d4.suggestedFilename()), 'the list of links downloads');
    await p.evaluate(() => { location.hash = '#mbo/F12'; }); await p.waitForTimeout(500);
    ok(await p.evaluate(() => !document.querySelector('[data-addreply]')), 'replies are added in the Scoring phase, not before');
    await p.click('#top .btn.primary'); await p.waitForTimeout(400); await p.click('[data-go]'); await p.waitForTimeout(600);
    // the results workbooks, as real .xlsx files with packed parts: one for each form
    const st = M.create();
    const xesc = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const colName = i => { let s2 = ''; i++; while (i) { s2 = String.fromCharCode(65 + (i - 1) % 26) + s2; i = Math.floor((i - 1) / 26); } return s2; };
    const zipOf = files => { const parts = [], cd = []; let off = 0; const u16 = n => Buffer.from([n & 255, n >> 8 & 255]), u32 = n => Buffer.from([n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255]);
      for (const [name, txt] of files) { const raw = Buffer.from(txt), z = zlib.deflateRawSync(raw), crc = zlib.crc32 ? zlib.crc32(raw) : 0, nm = Buffer.from(name);
        const loc = Buffer.concat([Buffer.from([0x50, 0x4B, 3, 4]), u16(20), u16(0), u16(8), u16(0), u16(0x21), u32(crc), u32(z.length), u32(raw.length), u16(nm.length), u16(0), nm, z]);
        cd.push(Buffer.concat([Buffer.from([0x50, 0x4B, 1, 2]), u16(20), u16(20), u16(0), u16(8), u16(0), u16(0x21), u32(crc), u32(z.length), u32(raw.length), u16(nm.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off), nm])); parts.push(loc); off += loc.length; }
      const c = Buffer.concat(cd); return Buffer.concat(parts.concat([c, Buffer.from([0x50, 0x4B, 5, 6]), u16(0), u16(0), u16(cd.length), u16(cd.length), u32(c.length), u32(off), u16(0)])); };
    const book = (id, replies, name) => { const q = M.formsQuestions(st, id), f = st.forms[id], table = [['ID', 'Start time', 'Completion time', 'Email', 'Name'].concat(q.map(x => x.title))];
      replies.forEach((rep, i) => table.push([i + 1, rep.when - 0.01, rep.when, 'x@example.com', f.name].concat(q.map(x => (rep.fill(x.no) || {})[x.kind] || ''))));
      const shared = [], sidx = {}, sheetXml = '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + table.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((v, ci) => v === '' ? '' : typeof v === 'number' ? '<c r="' + colName(ci) + (ri + 1) + '"><v>' + v + '</v></c>' : '<c r="' + colName(ci) + (ri + 1) + '" t="s"><v>' + (sidx[v] !== undefined ? sidx[v] : (sidx[v] = shared.push(v) - 1)) + '</v></c>').join('') + '</row>').join('') + '</sheetData></worksheet>';
      const sstXml = '<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + shared.map(v => '<si><t xml:space="preserve">' + xesc(v).replace(/\n/g, '_x000D_\n') + '</t></si>').join('') + '</sst>';
      const fp = tmp(name); fs.writeFileSync(fp, zipOf([['[Content_Types].xml', '<Types/>'], ['xl/workbook.xml', '<workbook/>'], ['xl/sharedStrings.xml', sstXml], ['xl/worksheets/sheet1.xml', sheetXml]])); return fp; };
    const bookJim = book('F12', [{ when: 46722.4, fill: n => n === 1 ? { result: '99' } : null }, { when: 46722.6, fill: n => n === 1 ? { result: '104', comment: 'Reached in October.\nTwo sites were late. <&>' } : n === 2 ? { result: '10.2' } : null }], 'MBO self-review 2027 - Jim Flynn(1-2).xlsx');
    const bookStacey = book('F03', [{ when: 46722.5, fill: n => n === 17 ? { result: '3 sites live', comment: 'The third site took longer than planned because the permit came late. '.repeat(4).trim() } : null }], 'MBO self-review 2027 - Stacey Breuer(1-1).xlsx');
    const bookEmpty = book('F05', [], 'MBO self-review 2027 - Tracy Schmitz(0).xlsx');
    const notBook = tmp('not-a-workbook.xlsx'); fs.writeFileSync(notBook, 'hello');
    await p.evaluate(() => { location.hash = '#overview'; }); await p.waitForTimeout(600);
    ok(await p.evaluate(() => /No reply yet\s*1/.test((document.querySelector('[data-fk=ovwait]') || {}).textContent || '')), 'the Overview counts who was sent an email and has not replied');
    let [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-addreply]')]); await fc.setFiles(notBook); await p.waitForTimeout(600);
    ok(await p.evaluate(() => /not an Excel workbook \(\.xlsx\)\. Nothing was changed/.test(document.querySelector('.toast:last-child').innerText) && !document.querySelector('#dlg').open), 'a file that is not a workbook is refused with a sentence');
    [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-addreply]')]);
    ok(fc.isMultiple(), 'several workbooks can be opened at once');
    await fc.setFiles([bookJim, bookStacey, bookEmpty, notBook]); await p.waitForTimeout(900);
    ok(await p.evaluate(() => { const rows = [...document.querySelectorAll('#dlg .reply-row')]; return rows.length === 2 && /Stacey Breuer/.test(rows[0].textContent) && /1 answer/.test(rows[0].textContent) && /Jim Flynn/.test(rows[1].textContent) && /2 answers/.test(rows[1].textContent) && /the latest of 2/.test(rows[1].textContent); }), 'each workbook says whose it is: one line for each executive, the latest reply of each');
    ok(await p.evaluate(() => /2 files are left out\..*Tracy Schmitz has not replied yet\..*not an Excel workbook/.test(document.querySelector('#dlg').textContent) && /Accept 3 answers of 2 executives/.test(document.querySelector('#dlg [data-go]').textContent)), 'the workbook with no reply and the wrong file are left out and said, and the button counts 3 answers of 2 executives');
    await p.click('#dlg [data-reply=F12]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => { const d = document.querySelector('#dlg .reply-detail'); return !!d && d.querySelectorAll('tbody tr').length === 2 && /Reached in October\.\s*Two sites were late\. <&>/.test(d.textContent) && /10\.2/.test(d.textContent); }), 'a click on a name shows the answers of that executive, as typed');
    await p.click('#dlg [data-go]'); await p.waitForTimeout(800);
    ok(await p.evaluate(() => /Replies of 2 executives accepted: 3 answers/.test(document.querySelector('.toast:last-child').innerText)), 'accepted: the message says how many answers of how many executives');
    ok(await p.evaluate(() => { const rows = [...document.querySelectorAll('tbody tr.click')]; const j = rows.find(r => /Jim Flynn/.test(r.textContent)), s2 = rows.find(r => /Stacey Breuer/.test(r.textContent)); return /Received .* · 2\/10/.test(j.textContent) && /Received .* · 1\/10/.test(s2.textContent); }), 'the Overview shows both as received, with how many MBOs each covers');
    await p.evaluate(() => { location.hash = '#mbo/F12'; }); await p.waitForTimeout(600);
    await p.click('tbody tr.click:nth-child(1) td:nth-child(2)'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.querySelector('#ps-self-result').value === '104' && document.querySelector('#ps-self-comment').value === 'Reached in October.\nTwo sites were late. <&>'), 'the words of the executive are in the self-evaluation of the MBO');
    await p.fill('#ps-self-result', '105 after the audit'); await p.keyboard.press('Tab'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => /MBO 01 self-evaluation result of Jim Flynn changed/.test(document.querySelector('.toast:last-child').innerText)), 'an admin corrects the result, and the message says so');
    await p.click('[data-closepanel]'); await p.waitForTimeout(300);
    await p.evaluate(() => { location.hash = '#history/log'; }); await p.waitForTimeout(600);
    ok(await p.evaluate(() => { const c = document.querySelector('tbody .change.long'); return !!c && /permit came late/.test(c.title) && c.getBoundingClientRect().height < 70; }), 'in the change log a long comment is held to three lines, whole on hover');
    // undo: first the correction, then all replies in one step. The email stays "sent" and the form stays connected
    await p.click('[data-undo]'); await p.waitForTimeout(400); await p.click('[data-undo]'); await p.waitForTimeout(600);
    await p.evaluate(() => { location.hash = '#mbo/F12'; }); await p.waitForTimeout(600);
    ok(await p.evaluate(() => /Self-review sent/.test(document.querySelector('.head-chips').textContent) && !/received/.test(document.querySelector('.head-chips').textContent)), 'undo takes all the replies back in one step, and the page still says that the email was sent');
    // from the page of the executive: one workbook, theirs
    await p.click('[data-selfreview]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => /Self-review of Jim Flynn/.test(document.querySelector('#dlg').textContent) && /Add the reply/.test(document.querySelector('#dlg [data-addone]').textContent)), 'after the undo the form is still connected, and the dialog offers "Add the reply"');
    [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#dlg [data-addone]')]); await fc.setFiles(bookStacey); await p.waitForTimeout(800);
    ok(await p.evaluate(() => /has the MBOs of Stacey Breuer, not of Jim Flynn\. Nothing was changed/.test(document.querySelector('.toast:last-child').innerText) && !document.querySelector('#dlg .reply-row')), 'the workbook of another executive, opened on this page, is refused by name');
    [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#dlg [data-addone]')]); await fc.setFiles(bookJim); await p.waitForTimeout(800);
    ok(await p.evaluate(() => /Reply of Jim Flynn/.test(document.querySelector('#dlg').textContent) && !!document.querySelector('#dlg .reply-detail') && /Accept 2 answers$/.test(document.querySelector('#dlg [data-go]').textContent.trim())), 'opened for one executive, the reply is shown open, ready to accept');
    await p.click('#dlg [data-go]'); await p.waitForTimeout(700);
    ok(await p.evaluate(() => /Reply of Jim Flynn accepted: 2 answers/.test(document.querySelector('.toast:last-child').innerText) && /Self-review received/.test(document.querySelector('.head-chips').textContent)), 'accepted on the page of the executive');
    await p.evaluate(() => { location.hash = '#overview'; }); await p.waitForTimeout(500);
    [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-addreply]')]); await fc.setFiles(bookJim); await p.waitForTimeout(700);
    ok(await p.evaluate(() => document.querySelector('#dlg [data-go]').disabled && /Nothing new to accept/.test(document.querySelector('#dlg [data-go]').textContent) && /Already in/.test(document.querySelector('#dlg .reply-row').textContent)), 'the same workbook opened again has nothing new');
    await p.keyboard.press('Escape');
    ok(p.errs.length === 0, 'no errors', p.errs); await p.context().close();
  }
  // reduced motion
  console.log('--- what the test users found (decision 130)');
  {
    let p = await open('noguide=1', 'mbo/F03', { viewport: { width: 1536, height: 730 } }); await p.waitForTimeout(500);
    ok(await p.evaluate(() => { const b = document.querySelector('#top [data-act="export"]'); return getComputedStyle(b.querySelector('.lb')).display !== 'none' && b.getBoundingClientRect().right <= innerWidth; }), 'at 1536 wide the top bar keeps the words "Export HQ Excel"');
    ok(await p.evaluate(() => { const h1 = document.querySelector('.h1row h1'), nx = document.querySelector('[data-fk="nextex"]'); return nx.getBoundingClientRect().right <= h1.getBoundingClientRect().left; }), 'previous and next stand before the name');
    const x1 = await p.evaluate(() => document.querySelector('[data-fk="nextex"]').getBoundingClientRect().left);
    await p.click('[data-fk="nextex"]'); await p.waitForTimeout(400);
    ok(Math.abs(await p.evaluate(() => document.querySelector('[data-fk="nextex"]').getBoundingClientRect().left) - x1) < 1, 'and "next" is in the same place for the next executive');
    await p.evaluate(() => { location.hash = '#mbo/F03'; }); await p.waitForTimeout(500);
    // agreed returns when the MBOs are back to what was agreed
    const setW = async v => { await p.click('[data-ek="w|G02"]'); await p.waitForSelector('input.cein[data-ek="w|G02"]'); await p.keyboard.type(v); await p.keyboard.press('Enter'); await p.waitForTimeout(150); await p.keyboard.press('Escape'); await p.waitForTimeout(300); };      /* a person is slower than one drawing of the page */
    await setW('15');
    ok(await p.evaluate(() => !document.querySelector('.head-chips .chip.green')), 'a changed weight takes the mark "agreed" away');
    await setW('10');
    ok(await p.evaluate(() => /Agreed with the executive, Nov 25/.test(document.querySelector('.head-chips').innerText) && /Stacey Breuer is marked as agreed again/.test(document.querySelector('.toast').innerText)), 'the weight back to what was agreed: agreed again, with the first date, and the message says so');
    // undo is seen in the list of changes of the executive, which downloads as a table
    await setW('15'); await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
    await p.click('[data-sheetlog]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const rows = [...document.querySelectorAll('tbody tr:not(.group)')]; return /Change undone/.test(rows[0].innerText) && rows[1].classList.contains('undone') && /Undone/.test(rows[1].innerText) && rows[2].classList.contains('undone'); }), 'the changes of one executive show the undo, and mark the lines it took back');
    ok(await p.evaluate(() => [...document.querySelectorAll('tbody tr:not(.group) td:first-child')].every(td => td.scrollWidth <= td.clientWidth + 1)), 'no time in the change log is cut');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-loglist]')]);
    const csvPath = require('path').join(require('os').tmpdir(), 'mbo-log-' + Date.now() + '.csv'); await dl.saveAs(csvPath); const csv = require('fs').readFileSync(csvPath, 'utf8');
    ok(/change log - Stacey Breuer .*\.csv$/.test(dl.suggestedFilename()) && /"Date","Time","Who"/.test(csv) && /"Undone"/.test(csv) && !/Jim Flynn/.test(csv), 'the list on screen downloads as a table for Excel, with this executive only');
    // a shared target: the panel says what a change does to "agreed"; the message names what stays and leads on
    await p.evaluate(() => { location.hash = '#master'; }); await p.waitForTimeout(400);
    await p.click('tbody tr.click:nth-child(3) td:nth-child(2)'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => /removes the mark "agreed" of 8 executives/.test((document.querySelector('#panel .agreednote') || {}).innerText || '')), 'before a shared target is changed, the panel says how many agreements it takes away');
    await p.fill('#pf-target', '250'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => { const t = document.querySelector('.toast'); return /8 executives are no longer marked as agreed\. Threshold and cap stay as typed\./.test(t.innerText) && [...t.querySelectorAll('button')].map(b => b.textContent).join('|') === 'Show who is not agreed|Undo'; }), 'after it, the message counts them, says that threshold and cap stay, and offers to show them');
    await p.click('.toast button'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => location.hash === '#overview' && document.querySelector('.seg button.on').textContent.startsWith('Not yet agreed')), '"Show them" opens the Overview on the executives that are not yet agreed');
    await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
    // the last executive reaches 100%: the message leads to the lock
    await p.evaluate(() => { location.hash = '#mbo/F12'; }); await p.waitForTimeout(400);
    await p.click('tbody tr:nth-child(9) [data-ek^="w|"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('15'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => { const t = document.querySelector('.toast'); return /every executive add up to 100% now/.test(t.innerText) && t.querySelector('button').textContent === 'Lock the year…'; }), 'the weight that completes the last executive offers "Lock the year"');
    await p.click('.toast button'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.querySelector('#dlg').open && /Lock 2027/.test(document.querySelector('#dlg h2').textContent)), 'and it opens the lock dialog');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    // Add an MBO: what was added stays in its place
    await p.click('[data-add]'); await p.waitForTimeout(300);
    const second = await p.evaluate(() => document.querySelectorAll('#dlg .pick-row')[1].innerText.match(/MBO \d+/)[0]), rowsBefore = await p.evaluate(() => document.querySelectorAll('#dlg .pick-row').length);
    const y1 = await p.evaluate(() => document.querySelectorAll('#dlg .pick-row')[2].getBoundingClientRect().top);
    await p.locator('#dlg .pick-row').nth(1).click(); await p.waitForTimeout(350);
    ok(await p.evaluate(({ second, rowsBefore }) => { const r = document.querySelectorAll('#dlg .pick-row'); return r.length === rowsBefore && r[1].classList.contains('done') && r[1].innerText.includes(second) && /Added at/.test(r[1].innerText) && r[1].tagName !== 'BUTTON'; }, { second, rowsBefore }), 'an MBO that was added stays in the list, marked "Added": the rows do not move');
    ok(Math.abs(await p.evaluate(() => document.querySelectorAll('#dlg .pick-row')[2].getBoundingClientRect().top) - y1) < 1.5, 'the next row is where it was, under the mouse');
    await p.click('#dlg .d-foot .btn'); await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
    // paste from Excel: what each column is
    await p.evaluate(() => { location.hash = '#master'; }); await p.waitForTimeout(400);
    await p.click('[data-paste]'); await p.waitForTimeout(300);
    await p.fill('#paste', 'Reduce claims\tClaims per 100\t6\t5\t4\nLaunch portal\tDealers live\t150\t200\t260');
    ok(await p.evaluate(() => [...document.querySelectorAll('#dlg [data-pastecol]')].map(s => s.value).join(',') === 'title,kpi,threshold,target,cap' && /Create 2 MBOs/.test(document.querySelector('#dlg [data-go]').textContent)), 'pasted columns of objective, KPI and three numbers are read as threshold, target and cap');
    await p.selectOption('#dlg [data-pastecol="1"]', 'initiative');
    ok(await p.evaluate(() => [...document.querySelectorAll('#dlg [data-pastecol]')].map(s => s.value).join(',') === 'title,initiative,threshold,target,cap' && document.activeElement.dataset.pastecol === '1'), 'a column is given another meaning above the preview, and the keyboard stays there');
    await p.selectOption('#dlg [data-pastecol="1"]', 'target');
    ok(await p.evaluate(() => [...document.querySelectorAll('#dlg [data-pastecol]')].map(s => s.value).join(',') === 'title,target,threshold,,cap' && /Target is not a number|Ready/.test(document.querySelector('#dlg .pastetbl tbody').innerText)), 'a thing is in one column only: the column that had it is not used');
    await p.selectOption('#dlg [data-pastecol="1"]', 'kpi'); await p.selectOption('#dlg [data-pastecol="3"]', 'target');
    await p.click('#dlg [data-go]'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => { const r = document.querySelector('tr.flash'); return !!r && /Reduce claims/.test(r.innerText) && /\b6\b[\s\S]*\b5\b[\s\S]*\b4\b/.test(r.innerText); }), 'the MBOs are created with threshold, target and cap in their places');
    // an individual MBO that no executive has: select the executive from the master list
    await p.click('tr.flash td:nth-child(2)'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => /Select the executive$/.test(document.querySelector('#panel [data-carriers]').innerText.trim())), 'an individual MBO with no executive offers "Select the executive"');
    await p.click('#panel [data-carriers]'); await p.waitForTimeout(300);
    await p.locator('#dlg .pick-row.ck').nth(2).click(); await p.locator('#dlg .pick-row.ck').nth(4).click();
    ok(await p.evaluate(() => document.querySelectorAll('#dlg .pick-row.ck input:checked').length === 1 && /1 of 16 selected/.test(document.querySelector('#dlg .pick-count').textContent)), 'one executive: a second tick takes the place of the first');
    await p.click('#dlg [data-go]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => /^Open /.test(document.querySelector('.toast button').textContent)), 'and the message leads to the page of that executive, where the weight is typed');
    await p.click('.toast button'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => /^#mbo\//.test(location.hash) && !!document.querySelector('#pf-weight')), 'the page opens with the MBO and its weight field');
    ok(p.errs.length === 0, 'no errors', p.errs);
    await p.close();
    // scoring: Enter after a run of Tab goes to the start of the next row
    p = await open('noguide=1', 'mbo/F12'); await p.waitForTimeout(400);
    await p.click('tbody tr:nth-child(9) [data-ek^="w|"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('15'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
    await p.click('#top .btn.primary'); await p.click('[data-go]'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    await p.click('tbody tr.click:nth-child(1) td:nth-child(2)'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => /Targets and weights are locked\. They can be changed again after the year is moved back to Draft\./.test(document.querySelector('#panel').innerText)), 'after the lock the panel says why nothing is typed, and when it can be');
    await p.click('[data-closepanel]'); await p.waitForTimeout(300);
    await p.click('#top .btn.primary'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => /Three sets of scores/.test(document.querySelector('#dlg').innerText) && /Self-review in Microsoft Forms/.test(document.querySelector('#dlg').innerText)), 'the scoring dialog counts three sets of scores and sets the self-review apart');
    await p.click('[data-go]'); await p.waitForTimeout(500);
    if (await p.evaluate(() => !!document.querySelector('[data-ek="s|G01|review|impact"]'))) {
      await p.click('[data-ek="s|G01|review|impact"]'); await p.waitForSelector('input.cein');
      for (const k of ['101', 'Tab', '5', 'Tab', '102', 'Tab', '4', 'Enter']) { if (/^\d/.test(k)) await p.keyboard.type(k); else { await p.keyboard.press(k); await p.waitForTimeout(120); } }
      await p.waitForTimeout(200);
      ok(await p.evaluate(() => (document.querySelector('input[data-editing]') || { dataset: {} }).dataset.ek) === 's|G02|review|impact', 'Enter after a run of Tab goes to the next row, in the column where the run started');
      await p.keyboard.type('99'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
      ok(await p.evaluate(() => (document.querySelector('input[data-editing]') || { dataset: {} }).dataset.ek) === 's|G03|review|impact', 'Enter with no Tab before it goes straight down');
      await p.keyboard.press('Escape');
    }
    await p.click('#top .btn.primary'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => /Closed without a complete score: /.test(document.querySelector('#dlg').innerText) && document.querySelectorAll('#dlg .checks .linkbtn').length === 15 && /15 executives have no complete/.test(document.querySelector('#dlg').innerText)), 'the close dialog names each executive without a complete President final score');
    await p.keyboard.press('Escape');
    ok(p.errs.length === 0, 'no errors', p.errs);
    await p.close();
    // a small laptop: the side list keeps its place while the MBO panel takes its room
    p = await open('noguide=1', 'mbo/F16', { viewport: { width: 1280, height: 590 } }); await p.waitForTimeout(400);
    const top0 = await p.evaluate(() => document.getElementById('rail-list').scrollTop);
    await p.click('tbody tr.click:nth-child(2) td:nth-child(3)'); await p.waitForTimeout(400); await p.click('[data-closepanel]'); await p.waitForTimeout(400);
    ok(top0 > 0 && await p.evaluate(() => document.getElementById('rail-list').scrollTop) === top0, 'in a small window the list of executives is where it was after the MBO panel closes');
    await p.evaluate(() => { location.hash = '#tools'; }); await p.waitForTimeout(300);
    ok(await p.evaluate(() => /The data file was not downloaded yet: the data is on this PC only\./.test(document.querySelector('.tools').innerText)), 'Tools says that the data file was not downloaded yet');
    await Promise.all([p.waitForEvent('download'), p.click('[data-dl]')]); await p.waitForTimeout(300);
    ok(await p.evaluate(() => /Last downloaded .* by Aaron\. No changes since then\./.test(document.querySelector('.tools').innerText)), 'and after a download, when and by whom');
    ok(p.errs.length === 0, 'no errors', p.errs);
    await p.close();
    // the second round of test users
    p = await open('noguide=1', 'master'); await p.waitForTimeout(400);
    await p.click('[data-ek="g|G02|target"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('250'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.hover('.toast'); await p.waitForTimeout(10600);
    ok(await p.evaluate(() => !!document.querySelector('.toast') && /MBO 02/.test(document.querySelector('.toast').innerText)), 'a message stays while the mouse rests on it, so a click on its button does not land on the table under it');
    await p.click('[data-nav="overview"]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => [...document.querySelectorAll('tbody .chip')].filter(c => c.textContent === 'No longer agreed' && /Agreed on Nov 25, 2026/.test(c.title)).length) === 8, 'the Overview marks the 8 executives whose agreement a change took away');
    await p.click('[data-nav="history"]'); await p.waitForTimeout(300); await p.click('.tabs button:nth-child(2), [data-tab="log"]').catch(() => {}); await p.waitForTimeout(300);
    ok(await p.evaluate(() => [...document.querySelectorAll('tbody td.clip')].some(td => td.textContent === '8 executives' && /Laura Ness Owens, Stacey Breuer/.test(td.title))), 'and the change log names them');
    await p.evaluate(() => { location.hash = '#mbo/F05'; }); await p.waitForTimeout(400);
    await p.click('[data-add]'); await p.waitForTimeout(300); await p.keyboard.type('Open two dealer training sites'); await p.waitForTimeout(150); await p.click('#dlg [data-go]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.querySelector('#panel .p-title').value) === 'Open two dealer training sites', 'a new MBO takes the words that were typed in the search and found nothing');
    ok(p.errs.length === 0, 'no errors', p.errs);
    await p.close();
    p = await open('noguide=1', 'mbo/F12'); await p.waitForTimeout(400);
    await p.click('tbody tr:nth-child(9) [data-ek^="w|"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('15'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); await p.keyboard.press('Escape');
    await p.click('#top .btn.primary'); await p.click('[data-go]'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    await p.click('tbody tr.click:nth-child(1) td:nth-child(2)'); await p.waitForTimeout(400);
    await p.click('#top .btn.primary'); await p.waitForTimeout(200); await p.click('[data-go]'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => !document.querySelector('#panel') && !!document.querySelector('[data-ek="s|G01|review|impact"]')), 'scoring starts with the MBO panel closed: every score can be typed in the table');
    await p.click('[data-meet]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => !!document.querySelector('#top .vzoom [data-fk="zoomIn"]')), 'the meeting view has the size control in its bar');
    await p.click('#top .vzoom [data-fk="zoomIn"]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.querySelector('#top .vzoom .pc').textContent) === '110%', 'and it makes the page larger');
    ok(p.errs.length === 0, 'no errors', p.errs);
    await p.close();
    // reading only (decision 132): a switch with a confirmation each way, a ribbon, and an answer for a reader who tries to type
    p = await open('noguide=1', 'mbo/F03', { viewport: { width: 1536, height: 730 } }); await p.waitForTimeout(400);
    ok(await p.evaluate(() => [...document.querySelectorAll('.vseg:not(.vread) button')].map(b => b.textContent).join('|')) === 'Clean view|Grid view', 'the two views are named "Clean view" and "Grid view"');
    ok(await p.evaluate(() => { const b = [...document.querySelectorAll('.vseg.vread button')]; return b.map(x => x.textContent).join('|') === 'Editing|Reading only' && b[0].classList.contains('on') && b.every(x => x.scrollWidth <= x.clientWidth + 1 && x.getBoundingClientRect().height < 30); }), 'under "View" a switch says "Editing" or "Reading only", each on one line');
    await p.click('[data-readon]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.querySelector('#dlg').open && document.querySelector('#dlg h2').textContent === 'Switch to reading only' && !document.querySelector('.band.reading')), 'reading only asks first: nothing is switched by the click itself');
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => !document.querySelector('.band.reading') && !!document.querySelector('[data-ek="w|G02"]')), 'Esc keeps editing');
    await p.click('[data-readon]'); await p.waitForTimeout(300); await p.click('#dlg [data-go]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const b = document.querySelector('.band.reading'); return !!b && /Reading only/i.test(b.querySelector('.rtag').textContent) && /Nothing can be changed until editing is turned on/.test(b.textContent) && !!b.querySelector('[data-readoff]') && document.documentElement.classList.contains('reading'); }), 'a ribbon on the page says "Reading only", why nothing changes, and has "Turn editing on"');
    ok(await p.evaluate(() => !document.querySelector('[data-ek]') && !document.querySelector('[data-add]') && !document.querySelector('[data-agree]') && !document.querySelector('[data-undo]') && !document.querySelector('#top .btn.primary') && !document.querySelector('[data-delmbo]')), 'no number opens and no button that changes data is on the page');
    ok(await p.evaluate(() => /Reading only is on\. To change this, turn editing on\./.test(document.querySelector('tbody td .ro').title)), 'a number says in its hover help why it does not open');
    const before = await p.evaluate(() => localStorage.getItem(Object.keys(localStorage).find(k => /tweaked-ui-\d+$/.test(k))));
    await p.dblclick('tbody tr.click:nth-child(2) td .ro'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => /Reading only is on\. Nothing was changed\. To change data, turn editing on\./.test(document.querySelector('.toast').innerText) && document.querySelector('.toast button').textContent === 'Turn editing on…'), 'a double click on a number is answered: what happened, the state of the data, what to do');
    await p.click('#panel .box.shared .field'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.querySelector('#pf-target').disabled && /Reading only is on/.test(document.querySelector('.toast').innerText)), 'a click on a field of the MBO panel is answered too');
    await p.keyboard.press('Control+z'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    for (const r of ['overview', 'master', 'cascade', 'cascade/who', 'history', 'history/log', 'tools']) {
      await p.evaluate(h => { location.hash = '#' + h; }, r); await p.waitForTimeout(350);
      if (!await p.evaluate(() => !!document.querySelector('.band.reading') && !document.querySelector('[data-ek]'))) ok(false, 'the ribbon is on the page ' + r + ', and nothing opens there');
    }
    ok(true, 'the ribbon is on every page');
    await p.evaluate(() => { location.hash = '#cascade/who'; }); await p.waitForTimeout(350);
    await p.locator('.tbl.who tbody td').nth(9).click(); await p.waitForTimeout(300);
    await p.evaluate(() => { location.hash = '#tools'; }); await p.waitForTimeout(350);
    ok(await p.evaluate(() => document.querySelector('[data-viewonly]').disabled && !document.querySelector('[data-dl]').disabled && !document.querySelector('[data-ro]').disabled), 'the downloads stay available, the demonstration waits for editing');
    ok(await p.evaluate(b => localStorage.getItem(Object.keys(localStorage).find(k => /tweaked-ui-\d+$/.test(k))) === b, before), 'after all of that the saved data is the same, to the last character');
    await p.evaluate(() => { location.hash = '#mbo/F03'; }); await p.waitForTimeout(350); await p.click('[data-meet]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const b = document.querySelector('.band.reading'); return !!b && b.getBoundingClientRect().height > 20 && !document.querySelector('[data-agree]') && !/change log marks/.test(document.querySelector('.toast').innerText); }), 'the meeting view shows the ribbon too, and offers no change');
    await p.click('[data-leave]'); await p.waitForTimeout(300);
    await p.click('.rail-user'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => { const d = document.querySelector('#dlg'), on = d.querySelector('.userlist button.on'); return d.open && !!on && /Reading only/.test(on.textContent) && !/Editing now/.test(d.textContent) && !d.querySelector('[data-reset]'); }), 'reading only: the dialog "Admins" says "Reading only" and has no "Reset the sample data"');
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.evaluate(() => { location.hash = '#tools'; }); await p.waitForTimeout(350);
    ok(await p.evaluate(() => { const off = [...document.querySelectorAll('.page .tools button')].filter(b => b.disabled); return off.length >= 3 && off.every(b => b.title === 'Available when editing is on.'); }), 'reading only: every button on Tools that is off says when it is available');
    await p.evaluate(() => { location.hash = '#mbo/F03'; }); await p.waitForTimeout(350);
    await p.goto(p.url().replace('fresh=1&', '')); await p.reload(); await p.waitForTimeout(600);      /* opened again, without the address switch that starts from the sample data */
    ok(await p.evaluate(() => !!document.querySelector('.band.reading') && !document.querySelector('[data-ek]')), 'the page opened again is still for reading only');
    await p.click('.band.reading [data-readoff]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.querySelector('#dlg').open && document.querySelector('#dlg h2').textContent === 'Turn editing on' && /as Aaron/.test(document.querySelector('#dlg').innerText) && !!document.querySelector('.band.reading')), 'turning editing on asks first, and says as whom');
    await p.click('#dlg [data-first]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => !!document.querySelector('.band.reading')), '"Stay in reading only" stays');
    await p.click('.vseg.vread [data-readoff]'); await p.waitForTimeout(300); await p.click('#dlg [data-go]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => !document.querySelector('.band.reading') && !!document.querySelector('[data-ek="w|G02"]') && /Editing is on\./.test(document.querySelector('.toast').innerText) && !document.documentElement.classList.contains('reading')), 'editing is on again: the ribbon is gone and the numbers open');
    await p.click('[data-ek="w|G02"]'); await p.waitForSelector('input.cein[data-ek="w|G02"]'); await p.keyboard.type('15'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    ok(await p.textContent('.total .v') === '105%', 'and a change is made as before');
    ok(p.errs.length === 0, 'no errors', p.errs);
    await p.close();
  }

  console.log('--- reduced motion');
  let p = await open('noguide=1', 'mbo/F12', { reducedMotion: 'reduce' }); await p.waitForTimeout(300);
  await p.click('tbody tr:nth-child(9) [data-ek^="w|"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('15'); await p.keyboard.press('Enter'); await p.waitForTimeout(40);
  ok(await p.textContent('.total .v') === '100%', 'reduced: total changes at once');
  await p.keyboard.press('Escape'); await p.click('tbody tr.click:nth-child(2) td:first-child'); await p.click('[data-closepanel]');
  ok(await p.evaluate(() => !document.querySelector('.panel-ghost')), 'reduced: no leaving picture');
  await p.click('#top .btn.primary'); await p.keyboard.press('Escape');
  ok(await p.evaluate(() => !document.querySelector('.dlg-ghost') && !document.querySelector('#dlg').open), 'reduced: dialog closes at once');
  ok(await p.evaluate(() => document.getAnimations().filter(a => a.constructor.name === 'Animation').length) === 0, 'reduced: no scripted movement');
  ok(p.errs.length === 0, 'no errors', p.errs);
  await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
