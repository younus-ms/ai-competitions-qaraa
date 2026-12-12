/* Browser smoke test for the Qara'a app.

   Opens the app in headless Chrome, drives the real UI (demo analysis, tap mode, language
   switch, tabs), captures console errors, records every network request the page makes
   (there must be none beyond the file:// page itself), and writes two screenshots.

   Usage: node tests/browser-smoke.mjs [chrome-path]
   Needs a Chrome/Chromium binary; no npm packages. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = process.argv[2] || process.env.CHROME || '/usr/bin/google-chrome';
const APP = 'file://' + path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'index.html');
const OUT_DIR = process.env.SMOKE_OUT || os.tmpdir();
const sleep = ms => new Promise(r => setTimeout(r, ms));

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qaraa-chrome-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--window-size=1200,1600',
  '--hide-scrollbars', 'about:blank'
], { stdio: 'ignore' });

function portFromProfile() {
  const f = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100; i++) {
    if (fs.existsSync(f)) {
      const lines = fs.readFileSync(f, 'utf8').split('\n');
      if (lines[0]) return { port: Number(lines[0]), wsPath: lines[1] };
    }
    const t = Date.now(); while (Date.now() - t < 100) {}
  }
  throw new Error('Chrome did not start');
}

let msgId = 0;
const pending = new Map();
const events = [];
let ws;

function send(method, params = {}, sessionId) {
  const id = ++msgId;
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, method });
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('timeout: ' + method)); } }, 20000);
  });
}

async function evalJs(sessionId, expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
  if (r.exceptionDetails) throw new Error('page error: ' + (r.exceptionDetails.text || '') + ' ' + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description || ''));
  return r.result.value;
}

async function shot(sessionId, file) {
  await evalJs(sessionId, 'window.scrollTo(0,0); document.documentElement.scrollLeft = 0; document.body.scrollLeft = 0;');
  const r = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
  return file;
}

const summary = { app: APP, consoleErrors: [], pageErrors: [], requests: [], checks: {}, screenshots: [] };

try {
  const { port, wsPath } = portFromProfile();
  ws = new WebSocket('ws://127.0.0.1:' + port + (wsPath || '/devtools/browser'));
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = e => rej(new Error('ws error')); });
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      if (m.error) p.reject(new Error(p.method + ': ' + m.error.message)); else p.resolve(m.result);
      return;
    }
    events.push(m);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      summary.consoleErrors.push(m.params.args.map(a => a.value || a.description || '').join(' '));
    }
    if (m.method === 'Runtime.exceptionThrown') {
      summary.pageErrors.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description || ''));
    }
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
      summary.consoleErrors.push('[log] ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
    }
    if (m.method === 'Network.requestWillBeSent') {
      summary.requests.push(m.params.request.url);
    }
  };

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);
  await send('Network.enable', {}, sessionId);
  await send('Log.enable', {}, sessionId);
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 1600, deviceScaleFactor: 1, mobile: false }, sessionId);

  await send('Page.navigate', { url: APP }, sessionId);
  await sleep(1200);

  summary.checks.title = await evalJs(sessionId, 'document.title');
  summary.checks.dir = await evalJs(sessionId, 'document.documentElement.dir');
  summary.checks.tabs = await evalJs(sessionId, 'document.querySelectorAll(".tab").length');
  summary.checks.learner = await evalJs(sessionId, 'document.getElementById("learner").value');
  summary.checks.targetWords = await evalJs(sessionId, 'document.querySelectorAll("#target .w").length');

  // Demo 1: repeated phonological errors, typed mode.
  await evalJs(sessionId, 'document.getElementById("btnDemoA").click()');
  await sleep(600);
  summary.checks.demoARisk = await evalJs(sessionId, 'document.querySelector("#result h3").textContent');
  summary.checks.demoAErrors = await evalJs(sessionId, 'document.querySelectorAll("#result .words .w.bad").length');
  summary.checks.demoAPlan = await evalJs(sessionId, 'document.querySelectorAll("#plan .quiz").length');
  summary.checks.demoASessionRows = await evalJs(sessionId, 'document.querySelectorAll("#sessions tr").length');
  summary.screenshots.push(await shot(sessionId, path.join(OUT_DIR, 'qaraa-result-ar.png')));

  // Printable report (print media emulation; headless Chrome does not show a dialog).
  await evalJs(sessionId, 'document.getElementById("btnPrint").click()');
  await send('Emulation.setEmulatedMedia', { media: 'print' }, sessionId);
  await sleep(300);
  summary.checks.printReportChars = await evalJs(sessionId, 'document.getElementById("printArea").textContent.length');
  summary.checks.printLayout = await evalJs(sessionId, `(function(){
    var a=document.getElementById('printArea'), r=a.querySelector('.report');
    return JSON.stringify({vw:document.documentElement.clientWidth, area:Math.round(a.getBoundingClientRect().width), report:Math.round(r.getBoundingClientRect().width), left:Math.round(r.getBoundingClientRect().left), right:Math.round(r.getBoundingClientRect().right), body:Math.round(document.body.getBoundingClientRect().width)});
  })()`);
  summary.screenshots.push(await shot(sessionId, path.join(OUT_DIR, 'qaraa-report-print.png')));
  await send('Emulation.setEmulatedMedia', { media: '' }, sessionId);

  // Tap mode on a fresh passage.
  await evalJs(sessionId, `(function(){
    document.querySelector('.tab[data-tab=read]').click();
    document.querySelector('input[name=mode][value=tap]').click();
    document.getElementById('passage').value = 'p1';
    document.getElementById('passage').dispatchEvent(new Event('change'));
    var ws = document.querySelectorAll('#target .w');
    ws[0].click(); ws[3].click();
    document.getElementById('btnAnalyze').click();
    return true;
  })()`);
  await sleep(500);
  summary.checks.tapRisk = await evalJs(sessionId, 'document.querySelector("#result h3").textContent');
  summary.checks.tapMarkedWords = await evalJs(sessionId, 'document.querySelectorAll("#result .words .w.bad").length');
  summary.checks.sessionsAfterTap = await evalJs(sessionId, 'document.querySelectorAll("#sessions tr").length');
  summary.checks.logRows = await evalJs(sessionId, 'document.querySelectorAll("#logTable tr").length');

  // English interface.
  await evalJs(sessionId, 'document.getElementById("btnLang").click()');
  await sleep(500);
  summary.checks.dirEn = await evalJs(sessionId, 'document.documentElement.dir');
  summary.checks.titleEn = await evalJs(sessionId, 'document.querySelector(".tab[data-tab=read]").textContent');
  summary.checks.riskEn = await evalJs(sessionId, 'document.querySelector("#result h3").textContent');
  await evalJs(sessionId, `document.querySelector('.tab[data-tab=log]').click()`);
  await sleep(300);
  summary.screenshots.push(await shot(sessionId, path.join(OUT_DIR, 'qaraa-log-en.png')));

  // Settings dialog opens and shows the rules status.
  await evalJs(sessionId, 'document.getElementById("btnSettings").click()');
  await sleep(300);
  summary.checks.settingsOpen = await evalJs(sessionId, 'document.getElementById("settings").open');
  summary.checks.rulesStatus = await evalJs(sessionId, 'document.getElementById("rulesStatus").textContent');
  summary.screenshots.push(await shot(sessionId, path.join(OUT_DIR, 'qaraa-settings-en.png')));
  await evalJs(sessionId, 'document.getElementById("settings").close()');

  // Practice tab in Arabic, with the exercise cards built from demo A.
  await evalJs(sessionId, 'if (document.documentElement.dir !== "rtl") document.getElementById("btnLang").click();');
  await sleep(200);
  await evalJs(sessionId, `(function(){
    document.querySelector('.tab[data-tab=result]').click();
    var rows=document.querySelectorAll('#sessions tr');
    rows[rows.length-1].querySelector('button.link').click();
    document.querySelector('.tab[data-tab=train]').click();
    return true;
  })()`);
  await sleep(400);
  summary.checks.planCards = await evalJs(sessionId, 'document.querySelectorAll("#plan .quiz").length');
  summary.checks.planButtons = await evalJs(sessionId, 'document.querySelectorAll("#plan .quiz .opts button").length');
  await evalJs(sessionId, 'document.querySelector("#plan .quiz .opts button").click()');
  await sleep(300);
  summary.checks.exerciseFeedback = await evalJs(sessionId, 'document.querySelector("#plan .quiz .fb").textContent');
  summary.checks.exerciseLogged = await evalJs(sessionId, 'JSON.parse(localStorage.getItem("qaraa.v2.log")||"[]").filter(function(r){return r.type==="exercise_answer"}).length');
  summary.screenshots.push(await shot(sessionId, path.join(OUT_DIR, 'qaraa-practice-ar.png')));

  // Reading screen screenshot, in Arabic.
  await evalJs(sessionId, 'if (document.documentElement.dir !== "rtl") document.getElementById("btnLang").click();');
  await sleep(300);
  await evalJs(sessionId, `document.querySelector('.tab[data-tab=read]').click()`);
  await sleep(200);
  summary.screenshots.push(await shot(sessionId, path.join(OUT_DIR, 'qaraa-read-ar.png')));

  summary.checks.layout = await evalJs(sessionId, 'JSON.stringify({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,sx:window.scrollX})');
  summary.checks.storageKeys = await evalJs(sessionId, 'Object.keys(localStorage).filter(function(k){return k.indexOf("qaraa.")===0}).length');
  summary.checks.externalRequests = summary.requests.filter(u => !u.startsWith('file://') && !u.startsWith('data:'));
  summary.checks.requestCount = summary.requests.length;
} catch (e) {
  summary.fatal = String(e && e.stack || e);
} finally {
  try { chrome.kill('SIGKILL'); } catch (e) {}
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  console.log(JSON.stringify(summary, null, 2));
  const bad = summary.fatal || summary.pageErrors.length || summary.consoleErrors.length ||
    (summary.checks.externalRequests && summary.checks.externalRequests.length);
  process.exit(bad ? 1 : 0);
}
