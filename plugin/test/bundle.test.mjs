/**
 * Bundle integration tests.
 *
 * Loads the real generated plugin/client.js through the same
 * window.__ModuleLoader__.load({ id, factory }) envelope DSH uses, evaluates
 * the factory with only a minimal host stub (React + a tiny DOM), and drives
 * the real plugin apply(ctx) lifecycle: effects, theme bridge, locale events,
 * slot registrations, duplicate style protection and full cleanup.
 *
 * No browser or network is required for this test; real DSH UI verification
 * lives in the separate browser E2E harness.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(HERE, '..');
const BUNDLE_PATH = path.join(PLUGIN_ROOT, 'client.js');
const BUNDLE_SOURCE = readFileSync(BUNDLE_PATH, 'utf8');
const PACKAGE = JSON.parse(readFileSync(path.join(PLUGIN_ROOT, 'package.json'), 'utf8'));
const PLUGIN_ID = PACKAGE.name;

function attrElement(tagName = 'div') {
  const attrs = Object.create(null);
  return {
    tagName,
    textContent: '',
    parentNode: null,
    style: {},
    getAttribute(name) { return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null; },
    setAttribute(name, value) { attrs[name] = String(value); },
    removeAttribute(name) { delete attrs[name]; },
    hasAttribute(name) { return Object.prototype.hasOwnProperty.call(attrs, name); },
  };
}

function createHost({ locale = 'zh-CN', htmlTheme = 'dark' } = {}) {
  const logs = [];
  const storage = new Map();
  const styleNodes = [];
  const observers = [];
  const html = attrElement('html');
  html.setAttribute('lang', locale);
  html.setAttribute('data-ds-theme-source', htmlTheme);
  const body = attrElement('body');
  const head = {
    children: [],
    appendChild(node) {
      node.parentNode = head;
      head.children.push(node);
      if (node.tagName === 'STYLE') styleNodes.push(node);
      return node;
    },
    removeChild(node) {
      const index = head.children.indexOf(node);
      if (index >= 0) head.children.splice(index, 1);
      const styleIndex = styleNodes.indexOf(node);
      if (styleIndex >= 0) styleNodes.splice(styleIndex, 1);
      node.parentNode = null;
      return node;
    },
  };

  class FakeMutationObserver {
    constructor(callback) { this.callback = callback; this.disconnected = false; this.options = []; observers.push(this); }
    observe(target, options) { this.options.push({ target, options }); }
    disconnect() { this.disconnected = true; }
  }

  const documentObj = {
    documentElement: html,
    body,
    head,
    createElement(tag) { return attrElement(String(tag).toUpperCase()); },
    querySelector(selector) {
      if (selector === `style[data-plugin="${PLUGIN_ID}"]`) {
        return styleNodes.find((style) => style.parentNode && style.getAttribute('data-plugin') === PLUGIN_ID) || null;
      }
      return null;
    },
    querySelectorAll() { return []; },
  };

  const windowObj = {
    document: documentObj,
    localStorage: {
      getItem(key) { return storage.has(key) ? storage.get(key) : null; },
      setItem(key, value) { storage.set(key, String(value)); },
      removeItem(key) { storage.delete(key); },
    },
    setTimeout, clearTimeout,
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
    matchMedia() { return { matches: false, addEventListener() {}, removeEventListener() {} }; },
    addEventListener() {}, removeEventListener() {},
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
  };
  documentObj.defaultView = windowObj;

  const loaded = [];
  windowObj.__ModuleLoader__ = { load(entry) { loaded.push(entry); } };

  const sandbox = {
    window: windowObj,
    document: documentObj,
    navigator: { language: locale },
    MutationObserver: FakeMutationObserver,
    localStorage: windowObj.localStorage,
    setTimeout, clearTimeout,
    console: {
      log: (...args) => logs.push(['log', ...args]),
      warn: (...args) => logs.push(['warn', ...args]),
      error: (...args) => logs.push(['error', ...args]),
    },
  };
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(BUNDLE_SOURCE, sandbox, { filename: 'plugin/client.js' });

  return { documentObj, html, body, styleNodes, observers, loaded, storage, logs, sandbox };
}

function createReactStub() {
  const calls = [];
  return {
    calls,
    createElement(type, props, ...children) { calls.push({ type, children }); return { type, props: props || {}, children }; },
    useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}]; },
    useEffect() {},
    useMemo(factory) { return factory(); },
    useRef(value) { return { current: value }; },
  };
}

function createHostContext(host, { localeService } = {}) {
  const service = localeService || { active: 'zh-CN', getLocale() { return { active: service.active }; } };
  const records = { injections: [], registrations: [], effects: [], listeners: new Map(), offCalls: 0 };
  const ctx = {
    get(name) {
      if (name === 'locale') return service;
      return undefined;
    },
    effect(fn, label) {
      const dispose = fn();
      records.effects.push({ label, dispose });
      return dispose;
    },
    on(event, fn) {
      if (!records.listeners.has(event)) records.listeners.set(event, new Set());
      records.listeners.get(event).add(fn);
      return () => { records.offCalls += 1; records.listeners.get(event).delete(fn); };
    },
    slots: {
      inject(name, register) {
        records.injections.push(name);
        return register();
      },
      register(definition, component) {
        const record = { ...definition, component, disposed: false };
        records.registrations.push(record);
        return () => { record.disposed = true; };
      },
    },
  };
  return { ctx, records, service };
}

function evaluateBundle(host) {
  assert.equal(host.loaded.length, 1, 'bundle must call __ModuleLoader__.load exactly once');
  const entry = host.loaded[0];
  assert.equal(typeof entry.factory, 'function');
  assert.equal(entry.id, PLUGIN_ID);
  const react = createReactStub();
  const requireFn = (id) => {
    if (id === 'react') return react;
    throw new Error(`unexpected external require: ${id}`);
  };
  const exports = entry.factory(requireFn);
  return { exports, react, requireFn };
}

test('bundle envelope follows DSH ModuleLoader and carries the real module exports', () => {
  const host = createHost();
  const { exports } = evaluateBundle(host);
  assert.equal(exports.name, PLUGIN_ID);
  assert.deepEqual([...exports.inject], ['slots']);
  assert.equal(typeof exports.apply, 'function');
  assert.equal(exports.STORAGE_KEY, 'dsh.seasonalAccents');
  assert.equal(exports.default, exports);
  // The generated bundle is a classic script, no ESM syntax or external requests.
  assert.doesNotMatch(BUNDLE_SOURCE, /^\s*(?:import|export)\b/m);
  assert.doesNotMatch(BUNDLE_SOURCE, /\bimport\s*\(/);
  assert.equal(BUNDLE_SOURCE.includes('__ModuleLoader__.load'), true);
  assert.equal(host.styleNodes.length, 0, 'merely loading the module must have no DOM side effects');
  assert.equal(host.observers.length, 0);
});

test('apply(ctx) injects one unified .sa- stylesheet and registers both settings slots', () => {
  const host = createHost();
  const { exports } = evaluateBundle(host);
  const { ctx, records, service } = createHostContext(host);

  exports.apply(ctx);

  // CSS: a single style tag, namespaced attributes, embedded core + plugin CSS.
  assert.equal(host.styleNodes.length, 1);
  const style = host.styleNodes[0];
  assert.equal(style.getAttribute('data-plugin'), PLUGIN_ID);
  assert.equal(style.getAttribute('data-seasonal-accents'), 'stylesheet');
  assert.equal(style.getAttribute('data-sa-refs'), '1');
  assert.equal(style.parentNode, host.documentObj.head);
  assert.match(style.textContent, /\.sa-host\s*\{/);
  assert.match(style.textContent, /\.sa-settings\b/);
  assert.match(style.textContent, /--dsw-alias-label-primary/);
  assert.match(style.textContent, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  // Every top-level selector of the unified stylesheet still carries .sa-.
  assert.equal(style.textContent.includes('.dsh-cost-meter'), false);
  assert.doesNotMatch(style.textContent, /^\s*@import\b/m);

  // Theme bridge has mapped DSH's dark theme marker onto the core contract.
  assert.equal(host.body.getAttribute('data-theme'), 'dark');

  // Slots: section + matching navigation icon, both using the plugin id.
  assert.deepEqual(records.injections, ['settings.section', 'settings.section.icon']);
  assert.equal(records.registrations.length, 2);
  const section = records.registrations.find((r) => r.name === 'settings.section');
  const icon = records.registrations.find((r) => r.name === 'settings.section.icon');
  assert.ok(section && icon);
  assert.equal(section.id, 'seasonal-accents');
  assert.equal(icon.id, 'seasonal-accents');
  assert.equal(section.order, 36);
  assert.equal(icon.order, 36);
  assert.equal(typeof section.component, 'function');
  assert.equal(typeof icon.component, 'function');
  assert.equal(section.label(), '季节性点缀');
  assert.equal(icon.label(), '季节性点缀');

  // Effects and locale listener are owned by ctx; observers are live.
  assert.equal(records.effects.length, 6, 'styles + runtime + locale + boot sync + two slots');
  assert.ok(records.listeners.get('locale/change')?.size === 1);
  assert.equal(host.observers.length, 2, 'theme + Composer observers');
  assert.equal(host.observers.filter((o) => !o.disconnected).length, 2);
  // In composer-only mode, a stub DOM with no Composer stays safely idle.
  assert.equal(host.logs.some(([level]) => level === 'error'), false, 'no error logs on stub DOM');

  // Host locale change flows through i18n into the registered label thunks.
  service.active = 'en-US';
  for (const fn of records.listeners.get('locale/change')) fn();
  assert.equal(section.label(), 'Seasonal Accents');
  assert.equal(icon.label(), 'Seasonal Accents');

  // Dispose every effect in reverse order like Cordis would on plugin removal.
  for (const effect of records.effects.slice().reverse()) {
    if (typeof effect.dispose === 'function') effect.dispose();
  }
  assert.equal(host.styleNodes.length, 0, 'style tag removed after final release');
  assert.equal(host.documentObj.head.children.length, 0);
  assert.equal(records.registrations.every((r) => r.disposed), true);
  assert.equal(records.listeners.get('locale/change').size, 0);
  assert.equal(records.offCalls, 1);
  assert.equal(host.observers.every((o) => o.disconnected), true);
  assert.equal(host.body.hasAttribute('data-theme'), false, 'theme attribute restored on dispose');
});

test('overlapping applies share one style tag by refcount and release independently', () => {
  const host = createHost();
  const { exports } = evaluateBundle(host);
  const first = createHostContext(host);
  const second = createHostContext(host);

  exports.apply(first.ctx);
  exports.apply(second.ctx);
  assert.equal(host.styleNodes.length, 1, 'duplicate apply must never stack style tags');
  assert.equal(host.styleNodes[0].getAttribute('data-sa-refs'), '2');
  assert.equal(host.documentObj.head.children.length, 1);
  assert.equal(first.records.registrations.length, 2);
  assert.equal(second.records.registrations.length, 2);

  // Idempotent disposer: calling the style release twice must not decrement twice.
  const releaseFirstStyle = first.records.effects.find((e) => e.label === 'seasonal-accents: styles').dispose;
  releaseFirstStyle();
  releaseFirstStyle();
  assert.equal(host.styleNodes.length, 1, 'second owner still holds the stylesheet');
  assert.equal(host.styleNodes[0].getAttribute('data-sa-refs'), '1');
  const releaseSecondStyle = second.records.effects.find((e) => e.label === 'seasonal-accents: styles').dispose;
  releaseSecondStyle();
  assert.equal(host.styleNodes.length, 0);
  assert.equal(host.documentObj.head.children.length, 0);
});

test('re-applying after a full dispose reuses a clean host with no stale listeners or nodes', () => {
  const host = createHost({ htmlTheme: 'light', locale: 'en-US' });
  const { exports } = evaluateBundle(host);

  for (let round = 0; round < 3; round += 1) {
    const enService = { active: 'en-US', getLocale() { return { active: this.active }; } };
    const { ctx, records } = createHostContext(host, { localeService: enService });
    exports.apply(ctx);
    assert.equal(host.styleNodes.length, 1);
    assert.equal(host.styleNodes[0].getAttribute('data-sa-refs'), '1');
    assert.equal(records.registrations.find((r) => r.name === 'settings.section').label(), 'Seasonal Accents');
    assert.equal(host.body.getAttribute('data-theme'), 'light');
    for (const effect of records.effects.slice().reverse()) {
      if (typeof effect.dispose === 'function') effect.dispose();
    }
    assert.equal(host.styleNodes.length, 0);
    assert.equal(host.body.hasAttribute('data-theme'), false);
    assert.equal(host.observers.slice(-2).every((o) => o.disconnected), true);
  }
});
