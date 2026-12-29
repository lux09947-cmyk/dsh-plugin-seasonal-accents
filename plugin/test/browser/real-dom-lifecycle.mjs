#!/usr/bin/env node
/**
 * Optional real-browser lifecycle proof for the built plugin bundle.
 *
 * Unlike the dependency-free `npm test` suite (which uses a stub DOM/core),
 * this harness loads the REAL `client.js` (with the accepted core embedded)
 * in Chromium against a tiny Composer fixture and verifies:
 *   mount → host-class rewrite resilience → dispose (composer) → re-apply →
 *   Composer removal → viewport fallback → dispose → no residual .sa-* nodes,
 *   stylesheet, observers, listeners, timers, animation frames or slot hooks.
 *
 * Requirements (not package dependencies):
 *   - a Chromium-compatible browser (default: Microsoft Edge on Windows)
 *   - `playwright-core` resolvable from cwd or SA_PLAYWRIGHT_DIR
 * Run:
 *   SA_PLAYWRIGHT_DIR=<dir with node_modules/playwright-core> node test/browser/real-dom-lifecycle.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(here, '..', '..');
const coreRequire = createRequire(path.join(process.env.SA_PLAYWRIGHT_DIR || process.cwd(), 'package.json'));
const { chromium } = coreRequire('playwright-core');
const edgePath = process.env.SA_BROWSER_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const clientJs = fs.readFileSync(path.join(pluginRoot, 'client.js'));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const HTML = [
  '<!doctype html>',
  '<html lang="zh-CN"><head><meta charset="utf-8"><title>seasonal-accents lifecycle fixture</title>',
  '<style>',
  '  html,body{margin:0;min-height:100vh;background:#f6f6f9}',
  '  #card{width:640px;height:150px;margin:80px auto;border:1px solid #d7dae5;border-radius:18px;background:#fff}',
  '  #input{min-height:80px;padding:24px;outline:none}',
  '</style></head>',
  '<body data-theme="light">',
  '<div id="card" class="fixture-card" data-composer-card><div id="input" data-composer-input contenteditable="true">Type here…</div></div>',
  '</body></html>',
].join('\n');

const checks = [];
function check(name, condition, detail = '') {
  checks.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? 'PASS' : 'FAIL'} ${name}${condition ? '' : ' — ' + detail}`);
}

const server = http.createServer((request, response) => {
  if (request.url === '/client.js') {
    response.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
    response.end(clientJs);
    return;
  }
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  response.end(HTML);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

const browser = await chromium.launch({ executablePath: edgePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN' });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(String(error && error.message || error) + (error && error.stack ? '\nSTACK ' + error.stack : '')));
page.on('console', (message) => { if (message.type() === 'error') pageErrors.push('console: ' + message.text()); });

await page.addInitScript(() => {
  window.__ModuleLoader__ = { load(entry) { window.__loadedModule = entry; } };
  window.__activeRafs = new Set();
  window.__activeIntervals = new Set();
  window.__activeTimeouts = new Set();
  window.__observers = [];
  window.__trackListeners = false;
  window.__liveListeners = new Map();
  window.__listenerAdds = 0;
  window.__listenerRemoves = 0;

  const nativeRaf = window.requestAnimationFrame.bind(window);
  const nativeCancelRaf = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => {
    let id = 0;
    id = nativeRaf((time) => { window.__activeRafs.delete(id); if (typeof callback === 'function') callback(time); });
    window.__activeRafs.add(id);
    return id;
  };
  window.cancelAnimationFrame = (id) => { window.__activeRafs.delete(id); return nativeCancelRaf(id); };

  const nativeSetInterval = window.setInterval.bind(window);
  const nativeClearInterval = window.clearInterval.bind(window);
  window.setInterval = (callback, delay, ...args) => { const id = nativeSetInterval(callback, delay, ...args); window.__activeIntervals.add(id); return id; };
  window.clearInterval = (id) => { window.__activeIntervals.delete(id); return nativeClearInterval(id); };

  const nativeSetTimeout = window.setTimeout.bind(window);
  const nativeClearTimeout = window.clearTimeout.bind(window);
  window.setTimeout = (callback, delay, ...args) => {
    let id = 0;
    const wrapped = typeof callback === 'function'
      ? (...callArgs) => { window.__activeTimeouts.delete(id); return callback(...callArgs); }
      : callback;
    id = nativeSetTimeout(wrapped, delay, ...args);
    window.__activeTimeouts.add(id);
    return id;
  };
  window.clearTimeout = (id) => { window.__activeTimeouts.delete(id); return nativeClearTimeout(id); };

  const NativeMutationObserver = window.MutationObserver;
  window.MutationObserver = class TrackedMutationObserver extends NativeMutationObserver {
    constructor(callback) {
      super(callback);
      this.__connected = false;
      this.__observeCalls = [];
      window.__observers.push(this);
    }
    observe(target, options) { this.__connected = true; this.__observeCalls.push({ target, options }); return super.observe(target, options); }
    disconnect() { this.__connected = false; return super.disconnect(); }
  };

  const targetIds = new WeakMap();
  const listenerIds = new WeakMap();
  let nextTargetId = 1;
  let nextListenerId = 1;
  const targetId = (target) => { let id = targetIds.get(target); if (!id) { id = nextTargetId++; targetIds.set(target, id); } return id; };
  const listenerId = (listener) => {
    if (typeof listener === 'function' || (typeof listener === 'object' && listener !== null)) {
      let id = listenerIds.get(listener);
      if (!id) { id = nextListenerId++; listenerIds.set(listener, id); }
      return 'fn:' + id;
    }
    return 'raw:' + String(listener);
  };
  const captureOf = (options) => (typeof options === 'boolean' ? options : Boolean(options && options.capture));
  const nativeAdd = EventTarget.prototype.addEventListener;
  const nativeRemove = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.addEventListener = function trackedAdd(type, listener, options) {
    if (window.__trackListeners && listener != null) {
      const key = [targetId(this), type, listenerId(listener), captureOf(options) ? '1' : '0'].join('|');
      window.__liveListeners.set(key, (window.__liveListeners.get(key) || 0) + 1);
      window.__listenerAdds += 1;
    }
    return nativeAdd.call(this, type, listener, options);
  };
  EventTarget.prototype.removeEventListener = function trackedRemove(type, listener, options) {
    if (window.__trackListeners && listener != null) {
      const key = [targetId(this), type, listenerId(listener), captureOf(options) ? '1' : '0'].join('|');
      const count = window.__liveListeners.get(key) || 0;
      if (count > 0) {
        window.__listenerRemoves += 1;
        if (count === 1) window.__liveListeners.delete(key); else window.__liveListeners.set(key, count - 1);
      }
    }
    return nativeRemove.call(this, type, listener, options);
  };
});

async function snapshot() {
  return page.evaluate(() => {
    const saNodes = Array.from(document.querySelectorAll('.sa-host, [class^="sa-"], [class*=" sa-"]'));
    if (saNodes.length) {
      saNodes.splice(0, saNodes.length, ...saNodes.filter((node) => !(node.getAttribute('class') || '').split(/\s+/).some((token) => token.startsWith('sa-'))));
    }
    const style = document.querySelector('style[data-plugin="dsh-plugin-seasonal-accents"]');
    const card = document.getElementById('card');
    return {
      saNodeCount: saNodes.length,
      saClasses: saNodes.slice(0, 10).map((n) => n.tagName + '.' + n.getAttribute('class')),
      styleCount: document.querySelectorAll('style[data-plugin="dsh-plugin-seasonal-accents"]').length,
      styleRefs: style ? style.getAttribute('data-sa-refs') : null,
      styleLen: style ? style.textContent.length : 0,
      cardExists: Boolean(card),
      cardClass: card ? card.getAttribute('class') : null,
      cardStyle: card ? card.getAttribute('style') : null,
      cardPosition: card ? getComputedStyle(card).position : null,
      hostCount: document.querySelectorAll('.sa-host').length,
      canvasCount: document.querySelectorAll('canvas.sa-canvas').length,
      composerCanvas: document.querySelectorAll('canvas.sa-canvas--composer').length,
      viewportCanvas: document.querySelectorAll('canvas.sa-canvas--viewport').length,
      capCount: document.querySelectorAll('.sa-cap').length,
      hideCount: document.querySelectorAll('.sa-hide-btn').length,
      activeRafs: window.__activeRafs.size,
      activeIntervals: window.__activeIntervals.size,
      activeTimeouts: window.__activeTimeouts.size,
      connectedObservers: window.__observers.filter((o) => o.__connected).length,
      liveListeners: Array.from(window.__liveListeners.values()).reduce((a, b) => a + b, 0),
      liveListenerKeys: Array.from(window.__liveListeners.keys()),
      listenerAdds: window.__listenerAdds,
      listenerRemoves: window.__listenerRemoves,
      loaded: Boolean(window.__loadedModule),
      moduleId: window.__loadedModule ? window.__loadedModule.id : null,
    };
  });
}

async function loadClient() {
  return page.evaluate(async () => {
    window.__trackListeners = true;
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/client.js';
      script.onload = () => resolve(true);
      script.onerror = () => reject(new Error('failed to load /client.js'));
      document.head.appendChild(script);
    });
    const dummyReact = {
      createElement() { return null; }, useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}]; },
      useEffect() {}, useRef(initial) { return { current: initial }; }, useCallback(fn) { return fn; }, useMemo(fn) { return fn(); }, Fragment: 'Fragment',
    };
    const requireFn = (id) => { if (id === 'react') return dummyReact; throw new Error('unexpected require: ' + id); };
    return { moduleId: window.__loadedModule.id };
  });
}

async function applyPlugin(label) {
  return page.evaluate(() => {
    const effects = [];
    const slotRegistrations = [];
    const injections = [];
    const listeners = new Map();
    const slots = {
      register(registration, component) {
        const record = { registration, component, disposed: false };
        slotRegistrations.push(record);
        return () => { record.disposed = true; };
      },
      inject(slotName, registerFn) {
        const injection = { slotName, disposed: false };
        injections.push(injection);
        const disposeRegistration = registerFn();
        return () => { if (typeof disposeRegistration === 'function') disposeRegistration(); injection.disposed = true; };
      },
    };
    const ctx = {
      slots,
      effect(fn, label) { const dispose = fn(); effects.push({ label, dispose }); return () => { if (typeof dispose === 'function') dispose(); }; },
      on(event, callback) { listeners.set(event, callback); return () => { listeners.delete(event); }; },
      get(name) { return name === 'slots' ? slots : undefined; },
    };
    const plugin = window.__loadedModule.factory(window.__require);
    window.__test = { plugin, ctx, effects, slotRegistrations, injections, listeners };
    plugin.apply(ctx);
    return {
      exports: { name: plugin.name, inject: plugin.inject, hasApply: typeof plugin.apply === 'function', storageKey: plugin.STORAGE_KEY },
      effectLabels: effects.map((e) => e.label),
      slotNames: slotRegistrations.map((r) => r.registration.name),
      slotIds: slotRegistrations.map((r) => r.registration.id),
      slotOrders: slotRegistrations.map((r) => r.registration.order),
      slotLabels: slotRegistrations.map((r) => r.registration.label()),
      injectionNames: injections.map((i) => i.slotName),
      localeListenerCount: listeners.size,
    };
  });
}

async function disposePlugin() {
  return page.evaluate(() => {
    const t = window.__test;
    for (const effect of t.effects.slice().reverse()) { if (typeof effect.dispose === 'function') effect.dispose(); }
    return {
      slotDisposed: t.slotRegistrations.map((r) => r.disposed),
      injectionsDisposed: t.injections.map((i) => i.disposed),
      localeListenersRemaining: t.listeners.size,
      effectCount: t.effects.length,
    };
  });
}

try {
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
  const loaded = await loadClient();
  check('bundle registers itself via window.__ModuleLoader__.load', loaded.moduleId === 'dsh-plugin-seasonal-accents', JSON.stringify(loaded));

  // ---- Cycle A: local Composer mount, React class rewrite, full dispose ----
  const appliedA = await page.evaluate(() => {
    window.__require = (id) => {
      if (id !== 'react') throw new Error('unexpected require ' + id);
      return { createElement() { return null; }, useState(v) { return [typeof v === 'function' ? v() : v, () => {}]; }, useEffect() {}, useRef(v) { return { current: v }; }, useCallback(f) { return f; }, useMemo(f) { return f(); }, Fragment: 'Fragment' };
    };
    const effects = []; const slotsLog = []; const injections = []; const listeners = new Map();
    const slots = {
      register(registration, component) { const rec = { registration, component, disposed: false }; slotsLog.push(rec); return () => { rec.disposed = true; }; },
      inject(slotName, fn) { const inj = { slotName, disposed: false }; injections.push(inj); const disposeRegistration = fn(); return () => { if (typeof disposeRegistration === 'function') disposeRegistration(); inj.disposed = true; }; },
    };
    const ctx = {
      slots,
      effect(fn, label) { const dispose = fn(); effects.push({ label, dispose }); return dispose; },
      on(event, callback) { listeners.set(event, callback); return () => { listeners.delete(event); }; },
      get(name) { return name === 'slots' ? slots : undefined; },
    };
    const plugin = window.__loadedModule.factory(window.__require);
    window.__test = { plugin, ctx, effects, slotRegistrations: slotsLog, injections, listeners };
    plugin.apply(ctx);
    return {
      exports: { name: plugin.name, inject: plugin.inject, hasApply: typeof plugin.apply === 'function', storageKey: plugin.STORAGE_KEY },
      effectLabels: effects.map((e) => e.label), slotNames: slotsLog.map((r) => r.registration.name), slotIds: slotsLog.map((r) => r.registration.id), slotOrders: slotsLog.map((r) => r.registration.order), slotLabels: slotsLog.map((r) => r.registration.label()), injectionNames: injections.map((i) => i.slotName), localeListenerCount: listeners.size,
    };
  });
  console.log('APPLY-RESULT', JSON.stringify(appliedA));
  await sleep(350);
  let s = await snapshot();
  console.log('SNAPSHOT-A-MOUNTED', JSON.stringify(s));
  check('identity: name/inject/apply/STORAGE_KEY exported as expected', appliedA.exports.name === 'dsh-plugin-seasonal-accents' && Array.isArray(appliedA.exports.inject) && appliedA.exports.inject.includes('slots') && appliedA.exports.hasApply && appliedA.exports.storageKey === 'dsh.seasonalAccents', JSON.stringify(appliedA.exports));
  check('effects: 6 labelled dispose-returning effects registered', appliedA.effectLabels.length === 6, JSON.stringify(appliedA.effectLabels));
  check('slots: settings.section + settings.section.icon registered (id seasonal-accents, order 36, zh label)', appliedA.slotNames.join() === 'settings.section,settings.section.icon' && appliedA.slotIds.every((id) => id === 'seasonal-accents') && appliedA.slotOrders.every((o) => o === 36) && appliedA.slotLabels.every((l) => l === '季节性点缀'), JSON.stringify(appliedA));
  check('style: exactly one injected tag, refs=1, contains core+app CSS', s.styleCount === 1 && s.styleRefs === '1' && s.styleLen > 20000, JSON.stringify({ count: s.styleCount, refs: s.styleRefs, len: s.styleLen }));
  check('mount: local .sa-host + composer canvas + SVG cap + hide button on fixture card', s.hostCount === 1 && s.composerCanvas === 1 && s.viewportCanvas === 0 && s.capCount === 1 && s.hideCount === 1 && s.cardClass.split(/\s+/).includes('sa-host'), JSON.stringify({ host: s.hostCount, composer: s.composerCanvas, viewport: s.viewportCanvas, cap: s.capCount, hide: s.hideCount, cls: s.cardClass }));
  check('live resources while mounted: rAF, interval, observers, listeners all active', s.activeRafs > 0 && s.activeIntervals >= 1 && s.connectedObservers >= 3 && s.liveListeners > 5, JSON.stringify({ rafs: s.activeRafs, intervals: s.activeIntervals, observers: s.connectedObservers, listeners: s.liveListeners }));

  // Simulate React rewriting className without our class.
  await page.evaluate(() => { document.getElementById('card').className = 'fixture-card'; });
  await sleep(80);
  s = await snapshot();
  check('resilience: host class sa-host restored after React rewrites className', s.cardClass.split(/\s+/).includes('sa-host') && s.hostCount === 1 && s.composerCanvas === 1, JSON.stringify({ cls: s.cardClass, host: s.hostCount, canvas: s.composerCanvas }));

  const disposedA = await disposePlugin();
  await sleep(160);
  s = await snapshot();
  console.log('SNAPSHOT-A-DISPOSED', JSON.stringify(s));
  console.log('DISPOSE-A', JSON.stringify(disposedA));
  check('dispose A: no .sa-* nodes, style tag, host class or inline layout residue', s.saNodeCount === 0 && s.styleCount === 0 && s.hostCount === 0 && s.canvasCount === 0 && s.capCount === 0 && s.hideCount === 0 && s.cardClass === 'fixture-card' && (s.cardStyle === null || s.cardStyle === ''), JSON.stringify(s));
  check('dispose A: both slot registrations + injections disposed, locale listener removed', disposedA.slotDisposed.every(Boolean) && disposedA.injectionsDisposed.every(Boolean) && disposedA.localeListenersRemaining === 0, JSON.stringify(disposedA));
  check('dispose A: zero rAF / interval / observer / event-listener leaks', s.activeRafs === 0 && s.activeIntervals === 0 && s.connectedObservers === 0 && s.liveListeners === 0 && s.activeTimeouts === 0, JSON.stringify({ rafs: s.activeRafs, intervals: s.activeIntervals, observers: s.connectedObservers, listeners: s.liveListeners, timeouts: s.activeTimeouts, add: s.listenerAdds, remove: s.listenerRemoves, keys: s.liveListenerKeys }));
  await page.evaluate(() => { const input = document.getElementById('input'); input.focus(); input.dispatchEvent(new InputEvent('input', { bubbles: true, data: 'x' })); });
  await sleep(120);
  s = await snapshot();
  check('dispose A: typing after dispose creates no new animation frames or nodes', s.activeRafs === 0 && s.saNodeCount === 0 && s.styleCount === 0, JSON.stringify({ rafs: s.activeRafs, nodes: s.saNodeCount }));

  // ---- Cycle B: re-apply on the same page, then remove Composer -> viewport fallback -> dispose ----
  await page.evaluate(() => {
    const effects = []; const slotRegistrations = []; const injections = []; const listeners = new Map();
    const slots = {
      register(registration, component) { const record = { registration, component, disposed: false }; slotRegistrations.push(record); return () => { record.disposed = true; }; },
      inject(slotName, fn) { const injection = { slotName, disposed: false }; injections.push(injection); const disposeRegistration = fn(); return () => { if (typeof disposeRegistration === 'function') disposeRegistration(); injection.disposed = true; }; },
    };
    const ctx = { slots, effect(fn, label) { const dispose = fn(); effects.push({ label, dispose }); return dispose; }, on(event, callback) { listeners.set(event, callback); return () => { listeners.delete(event); }; }, get(name) { return name === 'slots' ? slots : undefined; } };
    const plugin = window.__loadedModule.factory(window.__require);
    window.__test = { plugin, ctx, effects, slotRegistrations, injections, listeners };
    plugin.apply(ctx);
  });
  await sleep(300);
  s = await snapshot();
  check('re-apply B: clean single style + single composer mount again', s.styleCount === 1 && s.styleRefs === '1' && s.hostCount === 1 && s.composerCanvas === 1 && s.cardClass.split(/\s+/).includes('sa-host'), JSON.stringify({ style: s.styleCount, refs: s.styleRefs, host: s.hostCount, canvas: s.composerCanvas, cls: s.cardClass }));

  await page.evaluate(() => { document.getElementById('card').remove(); });
  await sleep(420);
  s = await snapshot();
  console.log('SNAPSHOT-B-VIEWPORT', JSON.stringify(s));
  check('fallback: removing the Composer degrades to a fixed full-viewport canvas on body', s.composerCanvas === 0 && s.viewportCanvas === 1 && s.hostCount === 0 && s.capCount === 1 && s.hideCount === 1 && s.activeRafs > 0, JSON.stringify({ composer: s.composerCanvas, viewport: s.viewportCanvas, host: s.hostCount, cap: s.capCount, hide: s.hideCount, rafs: s.activeRafs }));
  const fixed = await page.evaluate(() => { const c = document.querySelector('canvas.sa-canvas--viewport'); if (!c) return null; const cs = getComputedStyle(c); return { position: cs.position, pointerEvents: cs.pointerEvents, parent: c.parentElement && c.parentElement.tagName, hidden: c.hidden }; });
  check('fallback: viewport canvas is fixed, click-through and attached to body', fixed && fixed.position === 'fixed' && fixed.pointerEvents === 'none' && fixed.parent === 'BODY' && fixed.hidden === false, JSON.stringify(fixed));

  const disposedB = await disposePlugin();
  await sleep(160);
  s = await snapshot();
  console.log('SNAPSHOT-B-DISPOSED', JSON.stringify(s));
  console.log('DISPOSE-B', JSON.stringify(disposedB));
  check('dispose B: viewport fallback fully removed, zero residue and zero leaks', s.saNodeCount === 0 && s.styleCount === 0 && s.hostCount === 0 && s.canvasCount === 0 && s.capCount === 0 && s.hideCount === 0 && s.activeRafs === 0 && s.activeIntervals === 0 && s.connectedObservers === 0 && s.liveListeners === 0 && s.activeTimeouts === 0 && s.cardExists === false, JSON.stringify(s));
  check('dispose B: slot registrations, injections and locale listener all released', disposedB.slotDisposed.every(Boolean) && disposedB.injectionsDisposed.every(Boolean) && disposedB.localeListenersRemaining === 0, JSON.stringify(disposedB));
  check('no page errors or console errors in the real-DOM lifecycle run', pageErrors.length === 0, pageErrors.slice(0, 5).join(' | '));

  const failed = checks.filter((c) => !c.ok);
  const reportDir = process.env.SA_E2E_REPORT_DIR ? path.resolve(process.env.SA_E2E_REPORT_DIR) : path.join(pluginRoot, 'docs');
  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(path.join(reportDir, 'real-dom-lifecycle-report.json'), JSON.stringify({ generatedAt: new Date().toISOString(), browser: 'Microsoft Edge (headless Chromium)', page: `http://127.0.0.1:${port}/`, checks, pageErrors }, null, 2));
  console.log(`SUMMARY ${checks.length - failed.length}/${checks.length} passed; errors=${pageErrors.length}; report=${path.join(reportDir, 'real-dom-lifecycle-report.json')}`);
  if (failed.length) process.exitCode = 1;
} catch (error) {
  console.error('LIFECYCLE-ABORT', error && error.stack || error);
  console.error('PAGE-ERRORS', JSON.stringify(pageErrors));
  try { console.log('ABORT-DEBUG', JSON.stringify(await page.evaluate(() => ({ loader: typeof window.__ModuleLoader, loaderKeys: window.__ModuleLoader ? Object.keys(window.__ModuleLoader) : null, loadedType: typeof window.__loadedModule, scripts: Array.from(document.scripts).map((s) => s.src), rsrc: window.__loadedModule })).catch((e) => ({ err: String(e) })))); } catch { /* ignore */ }
  try { console.log('ABORT-SNAPSHOT', JSON.stringify(await snapshot())); } catch { /* ignore */ }
  process.exitCode = 2;
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
