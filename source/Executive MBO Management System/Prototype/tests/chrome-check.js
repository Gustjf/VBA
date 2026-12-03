/* The things only a real browser program can show, in the full Google Chrome (or Edge) with its window:
   the three downloads land as files one after the other, the data survives closing the tab, real key presses reach the page,
   a data file opens through the file picker, and the page prints.
     MBO_BROWSER=chrome xvfb-run -a node tests/chrome-check.js      (Linux; on Windows or macOS leave out xvfb-run)
   Without MBO_BROWSER it runs in headless Chromium, which is a weaker check. */
const path = require('path'), fs = require('fs'), os = require('os'), B = require('./browser');
const file = require('url').pathToFileURL(path.join(__dirname, '..', 'Executive MBO Management System - Tweaked UI.html')).href;
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' -> ' + JSON.stringify(x))); if (!c) fails++; };
(async () => {
  const br = await B.launch(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mbo-chrome-'));
  const ctx = await br.newContext({ viewport: { width: 1536, height: 730 }, acceptDownloads: true }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(file + '?fresh=1&noguide=1#tools'); await p.waitForTimeout(800);
  const ua = await p.evaluate(() => navigator.userAgent); console.log('browser:', br.version(), B.full ? '(full program, with a window)' : '(headless shell)', '|', ua);
  // three downloads, one click each, one after the other: Chrome asks before "multiple downloads" only when a page downloads with no click
  const get = async sel => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click(sel)]); const to = path.join(dir, d.suggestedFilename()); await d.saveAs(to); return to; };
  const ro = await get('[data-ro]'); await p.waitForTimeout(300);
  const data = await get('[data-dl]'); await p.waitForTimeout(300);
  await p.click('[data-act=export]'); await p.waitForTimeout(500); const xl = await get('#dlg [data-go]'); await p.waitForTimeout(500);
  ok(/\.html$/.test(ro) && fs.statSync(ro).size > 50000 && /<html/i.test(fs.readFileSync(ro, 'utf8').slice(0, 300)), 'the read-only copy lands as an .html file', path.basename(ro));
  ok(/\.json$/.test(data) && !!JSON.parse(fs.readFileSync(data, 'utf8')), 'the data file lands as a .json file that can be read', path.basename(data));
  const z = fs.readFileSync(xl); ok(/\.xlsx$/.test(xl) && z[0] === 0x50 && z[1] === 0x4B && z.length > 20000, 'the HQ Excel lands as an .xlsx workbook', path.basename(xl));
  ok(!/[\\/:*?"<>|]/.test(path.basename(ro) + path.basename(data) + path.basename(xl)), 'the file names have no character that Windows refuses');
  // a real change, typed with real keys, then the tab is closed and the file opened again
  await p.evaluate(() => { location.hash = '#mbo/F12'; }); await p.waitForTimeout(700);
  await p.click('tbody tr:nth-child(9) [data-ek^="w|"]'); await p.waitForSelector('input.cein'); await p.keyboard.type('15'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await p.waitForTimeout(900);
  ok(await p.textContent('.total .v') === '100%', 'a weight typed with the keyboard changes the total');
  await p.close(); const q = await ctx.newPage(); q.on('pageerror', e => errs.push(e.message));
  await q.goto(file + '?noguide=1#mbo/F12'); await q.waitForTimeout(900);
  ok(await q.textContent('.total .v') === '100%', 'the change is still there after the tab is closed and the file is opened again');
  // real key presses: undo, and the hidden debug mode (Chrome uses Ctrl+9 for "last tab" when a page does not take the key)
  await q.keyboard.press('Control+z'); await q.waitForTimeout(900);
  ok(await q.textContent('.total .v') === '100%', 'Ctrl+Z after the file is opened again changes nothing: undo steps belong to one open tab');
  await q.click('tbody tr:nth-child(9) [data-ek^="w|"]'); await q.waitForSelector('input.cein'); await q.keyboard.type('12'); await q.keyboard.press('Enter'); await q.waitForTimeout(700);      /* Enter opens the next number */
  await q.keyboard.press('Control+z'); await q.waitForTimeout(900);
  const tz = await q.textContent('.total .v'); ok(tz === '100%', 'Ctrl+Z, pressed right after Enter while the next number is open, takes back the last change', tz);
  await q.keyboard.press('Control+9'); await q.waitForTimeout(500);
  ok(await q.evaluate(() => !!document.querySelector('[data-dbgoff]')), 'Ctrl+9 opens the debug mode');
  await q.keyboard.press('Control+9'); await q.waitForTimeout(400);
  // the browser's own zoom (Ctrl + plus): the window gets fewer CSS pixels. 1536 wide at 150% is 1024.
  await q.setViewportSize({ width: 1024, height: 487 }); await q.waitForTimeout(600);
  ok(await q.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && !!document.querySelector('tbody tr.click')), 'at the browser zoom 150% nothing runs off the side');
  await q.setViewportSize({ width: 1536, height: 730 }); await q.waitForTimeout(400);
  // Chrome and Edge on Windows draw the scrollbar beside the page: it takes about 10 px that the headless browser never takes.
  // No table may need a sideways scrollbar because of it, with or without the MBO panel, at the sizes of a 1080p laptop.
  const wide = [];
  for (const [w, h, z] of [[1920, 950, ''], [1536, 730, ''], [1536, 730, 'mode=data&'], [1366, 650, ''], [1280, 590, ''], [1280, 590, 'zoom=125&'], [1024, 487, '']]) {
    await q.setViewportSize({ width: w, height: h });
    for (const r of ['overview', 'mbo/F03', 'mbo/F03+', 'master', 'master+', 'history/log', 'tools']) {
      await q.goto(file + '?still=1&noguide=1&' + z + '#' + r.replace('+', '')); await q.waitForTimeout(250);
      if (r.endsWith('+')) { await q.click('tbody tr.click td'); await q.waitForTimeout(250); }
      const over = await q.evaluate(() => { const m = document.querySelector('#main'); return m.scrollWidth - m.clientWidth; });
      if (over > 1) wide.push(w + 'x' + h + ' ' + z + r + ' +' + over);
    }
  }
  ok(wide.length === 0, 'no table needs a sideways scrollbar at 7 window sizes, with and without the MBO panel', wide);
  await q.setViewportSize({ width: 1536, height: 730 }); await q.goto(file + '?noguide=1#mbo/F12'); await q.waitForTimeout(600);
  // The same in the Locked, Scoring and Closed phases, where the tables are widest and the top bar's last button is longest:
  // no table scrolls sideways, nothing reaches past the window, and the top bar's buttons are all inside it.
  const wide2 = [];
  for (const [w, h, z] of [[1920, 950, ''], [1536, 730, ''], [1536, 730, 'mode=data&'], [1366, 650, ''], [1280, 590, ''], [1280, 590, 'zoom=125&'], [1024, 487, '']]) {
    await q.setViewportSize({ width: w, height: h });
    await q.goto(file + '?fresh=1&still=1&noguide=1&n=' + w + h + '&' + z + '#mbo/F12'); await q.waitForTimeout(300);      /* n: a new address each time, so the page starts again from the sample data */
    await q.click('tbody tr:nth-child(9) [data-ek^="w|"]'); await q.waitForSelector('input.cein'); await q.keyboard.type('15'); await q.keyboard.press('Enter'); await q.keyboard.press('Escape');
    for (const ph of ['locked', 'scoring', 'closed']) {
      await q.evaluate(() => { location.hash = '#mbo/F12'; }); await q.waitForTimeout(200);
      await q.click('#top .btn.primary'); await q.waitForTimeout(200); await q.click('[data-go]'); await q.waitForTimeout(250); if (ph === 'locked') { await q.click('#seal'); await q.waitForTimeout(250); }
      for (const r of ['overview', 'mbo/F12', 'mbo/F03', 'mbo/F12+', 'master+', 'cascade/who', 'history/log']) {
        await q.evaluate(x => { location.hash = '#' + x; }, r.replace('+', '')); await q.waitForTimeout(220);
        if (r.endsWith('+')) { await q.click('tbody tr.click td:nth-child(2)'); await q.waitForTimeout(220); }
        const o = await q.evaluate(() => { const m = document.querySelector('#main'), a = document.querySelector('.top-actions'); return [m.scrollWidth - m.clientWidth, document.documentElement.scrollWidth - innerWidth, a ? Math.round(a.getBoundingClientRect().right - innerWidth) : 0]; });
        if (o[0] > 1 || o[1] > 0 || o[2] > 0) wide2.push(w + 'x' + h + ' ' + z + ph + ' ' + r + ' ' + JSON.stringify(o));
        if (r.endsWith('+')) { await q.click('[data-closepanel]'); await q.waitForTimeout(150); }
      }
    }
  }
  await q.evaluate(() => { Object.keys(localStorage).filter(k => /^executive-mbo-management-system-tweaked-ui/.test(k)).forEach(k => localStorage.removeItem(k)); });      /* back to the sample data in Draft for the checks that follow */
  await q.goto(file + '?noguide=1&n=back#mbo/F12'); await q.waitForTimeout(400);
  // data saved under the keys the app had before its name got "Executive" in front is carried over once
  {
    await q.click('tbody tr:nth-child(9) [data-ek^="w|"]'); await q.waitForSelector('input.cein'); await q.keyboard.type('15'); await q.keyboard.press('Enter'); await q.keyboard.press('Escape'); await q.waitForTimeout(900);
    const moved = await q.evaluate(() => { const ks = Object.keys(localStorage).filter(k => /^executive-mbo-management-system/.test(k)); ks.forEach(k => { localStorage.setItem(k.replace(/^executive-/, ''), localStorage.getItem(k)); localStorage.removeItem(k); }); return ks.length; });
    await q.goto(file + '?noguide=1&n=carry#mbo/F12'); await q.waitForTimeout(600);
    const after = await q.evaluate(() => ({ old: Object.keys(localStorage).filter(k => /^mbo-management-system/.test(k)).length, now: Object.keys(localStorage).filter(k => /^executive-mbo-management-system/.test(k)).length, total: (document.querySelector('.total, .wt-total, .head') || document.body).textContent }));
    ok(moved >= 1 && after.old === 0 && after.now >= moved && /Adds up to 100%/.test(after.total), 'data saved under the old keys is carried over to the new ones: the change made before is still there, and the old keys are gone', JSON.stringify({ moved, old: after.old, now: after.now }));
    await q.evaluate(() => { Object.keys(localStorage).filter(k => /^executive-mbo-management-system-tweaked-ui/.test(k)).forEach(k => localStorage.removeItem(k)); });
    await q.goto(file + '?noguide=1&n=back2#mbo/F12'); await q.waitForTimeout(400);
  }
  ok(wide2.length === 0, 'Locked, Scoring and Closed: nothing scrolls sideways or reaches past the window at 7 window sizes', wide2);
  // A table heading that sticks while the page scrolls: it sits exactly under the band of the phase (no gap, no overlap) at every size,
  // it shows an edge so a row half under it reads as scrolled, and a place reached with the keyboard is never hidden under it.
  const loose = [];
  for (const [w, h, z] of [[1920, 950, ''], [1536, 730, ''], [1280, 590, ''], [1280, 590, 'zoom=125&'], [1024, 487, 'zoom=125&'], [1280, 590, 'mode=data&zoom=140&']]) {
    await q.setViewportSize({ width: w, height: h });
    for (const r of ['overview', 'mbo/F12', 'master', 'cascade/who', 'history/log']) {
      await q.goto(file + '?still=1&noguide=1&' + z + '#' + r); await q.waitForTimeout(250);
      const m = await q.evaluate(() => { const main = document.querySelector('#main'); main.scrollTop = 420; const band = main.querySelector('.band'), tb = main.querySelector('table.tbl'), mt = main.getBoundingClientRect().top;
        const bb = band ? band.getBoundingClientRect().bottom - mt : 0; if (!tb || tb.getBoundingClientRect().top - mt >= bb - 1) return null;
        return new Promise(res => requestAnimationFrame(() => res({ gap: Math.abs(tb.querySelector('thead').getBoundingClientRect().top - mt - bb), stuck: tb.classList.contains('stuck'), edge: getComputedStyle(tb.querySelector('thead')).filter !== 'none' }))); });
      if (m && (m.gap > 0.6 || !m.stuck || !m.edge)) loose.push(w + 'x' + h + ' ' + z + r + ' ' + JSON.stringify(m));
    }
  }
  ok(loose.length === 0, 'a stuck table heading sits exactly under the band and shows its edge, at 6 window setups on 5 screens', loose);
  await q.setViewportSize({ width: 1280, height: 590 }); await q.goto(file + '?still=1&noguide=1#cascade/who'); await q.waitForTimeout(400);
  await q.evaluate(() => { document.querySelector('#main').scrollTop = 500; }); await q.focus('[data-who="F16|G01"]');
  for (let i = 0; i < 12; i++) await q.keyboard.press('ArrowUp');
  ok(await q.evaluate(() => { const a = document.activeElement.getBoundingClientRect(), hd = document.querySelector('.tbl.who thead').getBoundingClientRect(); return a.top >= hd.bottom - 1; }), 'a place reached with the arrow keys is not hidden under the stuck heading');
  await q.setViewportSize({ width: 1536, height: 730 }); await q.goto(file + '?noguide=1#mbo/F12'); await q.waitForTimeout(600);
  // the data file opens again through the file picker
  await q.evaluate(() => { location.hash = '#tools'; }); await q.waitForTimeout(600);
  const [fc] = await Promise.all([q.waitForEvent('filechooser'), q.click('button:has-text("Open a data file")')]); await fc.setFiles(data); await q.waitForTimeout(800);
  ok(await q.evaluate(() => { const d = document.querySelector('#dlg'); return !!d && d.open; }), 'a data file picked in the file window is read');
  await q.click('#dlg [data-go]'); await q.waitForTimeout(900);
  await q.evaluate(() => { location.hash = '#mbo/F12'; }); await q.waitForTimeout(700);
  ok(await q.textContent('.total .v') === '95%', 'and it replaces the data: the file from before the change shows 95% again');
  // printing: what Ctrl+P makes
  await q.evaluate(() => window.dispatchEvent(new Event('beforeprint'))); await q.emulateMedia({ media: 'print' }); await q.waitForTimeout(500);
  ok(await q.evaluate(() => getComputedStyle(document.querySelector('#rail') || document.body).display === 'none' || !document.querySelector('#rail')), 'the print layout has no side rail');
  await q.emulateMedia({ media: null }); await q.evaluate(() => window.dispatchEvent(new Event('afterprint'))); await q.waitForTimeout(400);
  ok(await q.evaluate(() => !!document.querySelector('#rail, nav, aside')), 'the screen is back after printing');
  ok(errs.length === 0, 'no errors in the browser', errs);
  await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
