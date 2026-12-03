/* One place that starts the browser for every check that needs one.
     node tests/motion-check.js                 headless Chromium (Playwright's small "headless shell"): fast, for every change
     MBO_BROWSER=chrome node tests/...          the full Google Chrome program with its window (on Linux under xvfb-run): what a person opens
     MBO_BROWSER=edge node tests/...            the Microsoft Edge program installed on the PC, with its window (no browser download needed)
     MBO_BROWSER=/path/to/chrome node tests/... a named Chrome or Edge program
   On Windows, in a Command Prompt:  set MBO_BROWSER=edge  then  node tests\\chrome-check.js   (PowerShell:  $env:MBO_BROWSER='edge')
   Google Chrome and Microsoft Edge share one engine (Chromium), so a pass in one is strong evidence for the other. */
const { chromium } = require('playwright'), fs = require('fs');
const want = process.env.MBO_BROWSER || '';
function chromePath() {
  if (want && want !== 'chrome') return want;
  const tries = ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'];
  return tries.find(p => fs.existsSync(p));
}
exports.full = !!want;
exports.launch = function (opts) {
  if (!want) return chromium.launch(opts || {});
  if (want === 'edge') return chromium.launch(Object.assign({ headless: false, channel: 'msedge' }, opts || {}));
  const path = chromePath();
  if (!path) throw new Error('MBO_BROWSER is set, but no Google Chrome program was found.');
  return chromium.launch(Object.assign({ headless: false, executablePath: path }, opts || {}));
};
