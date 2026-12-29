import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  STORAGE_KEY,
  normalizeConfig,
  resolveDshTheme,
  findComposerTarget,
  createRuntime,
} from '../src/runtime.js';

const savedGlobals = {};
for (const name of ['window', 'document', 'MutationObserver']) {
  savedGlobals[name] = Object.getOwnPropertyDescriptor(globalThis, name);
}

test.afterEach(() => {
  for (const [name, saved] of Object.entries(savedGlobals)) {
    if (saved) Object.defineProperty(globalThis, name, saved);
    else delete globalThis[name];
  }
});

/* ------------------------------------------------------------------ */
/* Small fakes for pure DOM helpers                                    */
/* ------------------------------------------------------------------ */

class AttrBag {
  constructor(attrs = {}) {
    this.attrs = new Map(Object.entries(attrs).map(([key, value]) => [key, String(value)]));
  }
  getAttribute(key) { return this.attrs.has(key) ? this.attrs.get(key) : null; }
  hasAttribute(key) { return this.attrs.has(key); }
  setAttribute(key, value) { this.attrs.set(key, String(value)); }
  removeAttribute(key) { this.attrs.delete(key); }
}

function attrNode(attrs = {}) {
  return Object.assign(new AttrBag(attrs), { isConnected: true });
}

function themeDoc(htmlAttrs = {}, bodyAttrs = {}) {
  return { documentElement: attrNode(htmlAttrs), body: attrNode(bodyAttrs) };
}

function makeInput({ visible = true, connected = true, kind = 'data-composer-input' } = {}) {
  const input = {
    kind,
    isConnected: connected,
    width: visible ? 200 : 0,
    height: visible ? 24 : 0,
    getBoundingClientRect() { return { width: this.width, height: this.height }; },
  };
  return input;
}

function makeCard({ visible = true, connected = true, inputVisible = true, kinds } = {}) {
  const kind = kinds ? null : 'data-composer-input';
  const input = makeInput({ visible: inputVisible, connected, kind });
  const inputs = kinds
    ? { '[data-composer-input]': null, '[contenteditable="true"]': null, textarea: null }
    : null;
  if (kinds) {
    const preferred = makeInput({ visible: inputVisible, connected, kind: kinds[0] });
    inputs[kinds[0]] = preferred;
    for (const extra of kinds.slice(1)) inputs[extra] = makeInput({ visible: inputVisible, connected, kind: extra });
  }
  const classes = new Set(['dsh-composer-card']);
  const card = {
    nodeType: 1,
    isConnected: connected,
    width: visible ? 640 : 0,
    height: visible ? 150 : 0,
    input: inputs ? inputs[kinds[0]] : input,
    classList: {
      contains(name) { return classes.has(name); },
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
    },
    getBoundingClientRect() { return { width: this.width, height: this.height }; },
    querySelector(selector) {
      if (inputs) return inputs[selector] || null;
      return selector === '[data-composer-input]' ? input : null;
    },
    contains(node) { return node === this || node === this.input; },
    matches(selector) { return selector === '[data-composer-card]'; },
  };
  if (card.input) card.input.card = card;
  return card;
}

class FakeMutationObserver {
  static instances = [];
  constructor(callback) {
    this.callback = callback;
    this.calls = [];
    this.disconnected = false;
    FakeMutationObserver.instances.push(this);
  }
  observe(target, options) { this.calls.push({ target, options }); }
  disconnect() { this.disconnected = true; }
  trigger(mutations) {
    if (this.disconnected) throw new Error('observer used after disconnect');
    this.callback(mutations, this);
  }
  hasOptions(predicate) { return this.calls.some((call) => predicate(call.options)); }
}

function createEnv({ htmlAttrs = {}, bodyAttrs = {}, cards = [] } = {}) {
  const doc = themeDoc(htmlAttrs, bodyAttrs);
  doc.cards = cards;
  doc.querySelectorAll = (selector) => (selector === '[data-composer-card]' ? doc.cards.slice() : []);
  const storage = new Map();
  const timers = new Map();
  let nextTimer = 1;
  const win = {
    setTimeout(callback, ms) {
      const id = nextTimer++;
      timers.set(id, { callback, ms });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    localStorage: {
      setItem(key, value) { storage.set(key, String(value)); },
      getItem(key) { return storage.has(key) ? storage.get(key) : null; },
      removeItem(key) { storage.delete(key); },
    },
  };
  const env = {
    doc, win, storage, timers,
    pendingCount() { return timers.size; },
    delays() { return [...timers.values()].map((entry) => entry.ms); },
    flushTimers() {
      const due = [...timers.values()];
      timers.clear();
      for (const entry of due) entry.callback();
    },
  };
  return env;
}

function install(env) {
  Object.defineProperty(globalThis, 'window', { value: env.win, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'document', { value: env.doc, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'MutationObserver', { value: FakeMutationObserver, configurable: true, writable: true });
  FakeMutationObserver.instances = [];
}

function getObservers() {
  return {
    theme: FakeMutationObserver.instances.find((o) => o.hasOptions((x) => x && x.attributes === true)) || null,
    tree: FakeMutationObserver.instances.find((o) => o.hasOptions((x) => x && x.childList === true)) || null,
  };
}

function createFakeCore({ failComposer = 0, autoSeason = 'winter' } = {}) {
  const state = { instances: [], destroyed: 0, bursts: 0, failComposer };
  state.create = function createSeasonalAccents(options) {
    if (options.composerEl && state.failComposer > 0) {
      state.failComposer -= 1;
      throw new Error('simulated local mount failure');
    }
    let cfg = Object.assign({}, options.initialConfig);
    let destroyed = false;
    let instance;
    const activeFor = () => {
      if (cfg.mode === 'off') return null;
      return { id: cfg.mode === 'manual' ? cfg.season : autoSeason, name: 'stub-name', color: '#123456' };
    };
    instance = {
      options,
      get destroyed() { return destroyed; },
      getConfig() { return destroyed ? Object.assign({}, cfg) : Object.assign({}, cfg); },
      getActiveSeason() { return destroyed ? null : activeFor(); },
      updateConfig(patch) {
        if (destroyed) return;
        const before = JSON.stringify(cfg);
        const next = Object.assign({}, cfg, patch);
        if (typeof next.density === 'number') next.density = Math.min(1.5, Math.max(0.25, next.density));
        cfg = next;
        if (JSON.stringify(cfg) !== before && typeof options.onConfigChange === 'function') {
          options.onConfigChange(Object.assign({}, cfg));
        }
      },
      triggerBurst() { state.bursts += 1; return !destroyed; },
      destroy() { if (destroyed) return; destroyed = true; state.destroyed += 1; },
    };
    state.instances.push(instance);
    return instance;
  };
  state.createSeasonalAccents = state.create;
  return state;
}

function stubI18n() {
  const listeners = new Set();
  return {
    t: (key) => key,
    getLang: () => 'zh',
    setLang: () => false,
    refresh: () => false,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    emit() { for (const fn of listeners) fn(); },
    listenerCount() { return listeners.size; },
  };
}

/* ------------------------------------------------------------------ */
/* Pure helpers                                                        */
/* ------------------------------------------------------------------ */

test('normalizeConfig whitelists fields, keeps fallbacks and clamps density', () => {
  assert.deepEqual(normalizeConfig(null), { ...DEFAULT_CONFIG });
  assert.deepEqual(normalizeConfig('not-an-object'), { ...DEFAULT_CONFIG });
  assert.deepEqual(normalizeConfig({}), { ...DEFAULT_CONFIG });
  assert.deepEqual(normalizeConfig({
    mode: 'manual', season: 'autumn', theme: 'dark', density: 0.8,
    composerEdge: false, typingBurst: false, showHideButton: false,
  }), { mode: 'manual', season: 'autumn', theme: 'dark', density: 0.8, composerEdge: false, typingBurst: false, showHideButton: false });
  assert.equal(Object.isFrozen(DEFAULT_CONFIG), true);
  assert.equal(Object.isFrozen(normalizeConfig({})), false);

  const invalid = normalizeConfig({
    mode: 'party', season: 'monsoon', theme: 'neon', density: 'abc',
    composerEdge: 'false', typingBurst: 0, showHideButton: null,
    unknown: 'dropped', __proto__: { polluted: true },
  });
  assert.deepEqual(invalid, { ...DEFAULT_CONFIG });
  assert.equal('unknown' in invalid, false);
  assert.equal(({}).polluted, undefined);

  assert.equal(normalizeConfig({ density: 9 }).density, 1.5);
  assert.equal(normalizeConfig({ density: -9 }).density, 0.25);
  assert.equal(normalizeConfig({ density: '1.25' }).density, 1.25);
  assert.equal(normalizeConfig({ density: 0 }).density, 0.25);
  assert.equal(normalizeConfig({ density: Infinity }).density, DEFAULT_CONFIG.density);
  assert.equal(normalizeConfig({ density: NaN }).density, DEFAULT_CONFIG.density);
  assert.equal(normalizeConfig({ density: null }).density, DEFAULT_CONFIG.density);
  assert.equal(normalizeConfig({ density: '' }).density, DEFAULT_CONFIG.density);
  assert.equal(normalizeConfig({ density: '   ' }).density, DEFAULT_CONFIG.density);
  assert.equal(normalizeConfig({ density: true }).density, DEFAULT_CONFIG.density);

  const base = { mode: 'manual', season: 'summer', theme: 'dark', density: 0.5, composerEdge: false, typingBurst: false, showHideButton: false };
  const merged = normalizeConfig({ mode: 'auto', season: 'winter' }, base);
  assert.deepEqual(merged, { ...base, mode: 'auto', season: 'winter' });
});

test('resolveDshTheme reads DSH theme attributes and rejects non-DSH documents', () => {
  assert.equal(resolveDshTheme(null), null);
  assert.equal(resolveDshTheme({}), null);
  assert.equal(resolveDshTheme({ documentElement: attrNode(), body: attrNode({ 'data-theme': 'dark' }) }), null,
    'a core data-theme attribute alone is not a DSH theme marker');
  const cases = [
    [{ 'data-ds-theme-source': 'light' }, {}, 'light'],
    [{ 'data-ds-theme-source': 'dark' }, {}, 'dark'],
    [{ 'data-ds-theme-source': 'dark' }, { 'data-ds-dark-theme': '' }, 'dark'],
    [{ 'data-ds-theme-source': 'light' }, { 'data-ds-dark-theme': '' }, 'light'],
    [{ 'data-ds-theme-source': 'system' }, { 'data-ds-dark-theme': '' }, 'dark'],
    [{ 'data-ds-theme-source': 'system' }, {}, 'light'],
    [{}, { 'data-ds-theme-source': 'dark' }, 'dark'],
    [{}, { 'data-ds-theme-source': 'system' }, 'light'],
    [{ 'data-ds-dark-theme': '' }, {}, 'dark'],
    [{}, { 'data-ds-dark-theme': '0' }, 'dark'],
    [{ 'data-ds-theme-source': '  DARK  ' }, {}, 'dark'],
    [{ 'data-ds-theme-source': 'unexpected' }, {}, 'light'],
  ];
  for (const [htmlAttrs, bodyAttrs, expected] of cases) {
    assert.equal(resolveDshTheme(themeDoc(htmlAttrs, bodyAttrs)), expected, JSON.stringify([htmlAttrs, bodyAttrs]));
  }
});

test('findComposerTarget prefers a visible connected card and understands input fallbacks', () => {
  assert.equal(findComposerTarget(null), null);
  const hidden = makeCard({ visible: false });
  const disconnected = makeCard({ connected: false });
  const visible = makeCard();
  const doc = {
    querySelectorAll(selector) {
      assert.equal(selector, '[data-composer-card]');
      return [hidden, disconnected, visible];
    },
  };
  assert.deepEqual(findComposerTarget(doc), { card: visible, input: visible.input });
  hidden.visible = true;
  hidden.width = 600;
  hidden.height = 100;
  assert.equal(findComposerTarget({ querySelectorAll: () => [hidden] }).card, hidden);
  assert.equal(findComposerTarget({ querySelectorAll: () => [makeCard({ inputVisible: false })] }), null);
  const editable = makeCard({ kinds: ['[contenteditable="true"]', 'textarea'] });
  assert.equal(findComposerTarget({ querySelectorAll: () => [editable] }).input, editable.input);
  const textarea = makeCard({ kinds: ['textarea'] });
  assert.equal(findComposerTarget({ querySelectorAll: () => [textarea] }).input, textarea.input);
  assert.equal(findComposerTarget({ querySelectorAll: () => { throw new Error('broken document'); } }), null);
});

/* ------------------------------------------------------------------ */
/* Runtime lifecycle                                                   */
/* ------------------------------------------------------------------ */

test('runtime stays idle without Composer, bridges DSH theme, updates config and disposes cleanly', () => {
  const card = makeCard();
  const env = createEnv({
    htmlAttrs: { 'data-ds-theme-source': 'system' },
    bodyAttrs: { 'data-ds-dark-theme': '' },
    cards: [card],
  });
  install(env);
  const i18n = stubI18n();
  const core = createFakeCore();
  const runtime = createRuntime({}, i18n, core);

  assert.deepEqual(runtime.getView(), { config: { ...DEFAULT_CONFIG }, active: null, layout: 'none' });
  assert.equal(runtime.preview(), false);
  let notified = 0;
  const unsubscribe = runtime.subscribe(() => { notified += 1; });

  const stop = runtime.start();
  const { theme: themeObserver, tree: treeObserver } = getObservers();
  assert.ok(themeObserver, 'theme bridge should install a MutationObserver');
  assert.ok(treeObserver, 'composer observer should be installed');
  assert.equal(treeObserver.calls.length, 1);
  assert.equal(treeObserver.calls[0].target, env.doc.documentElement);
  assert.equal(treeObserver.calls[0].options.childList, true);
  assert.equal(treeObserver.calls[0].options.subtree, true);
  assert.equal(env.doc.body.getAttribute('data-theme'), 'dark', 'DSH dark theme is bridged to the core');
  assert.equal(core.instances.length, 1);
  assert.equal(core.instances[0].options.composerEl, card);
  assert.equal(core.instances[0].options.storageKey, STORAGE_KEY);
  assert.equal(core.instances[0].options.initialConfig.season, DEFAULT_CONFIG.season);
  assert.equal(typeof core.instances[0].options.onConfigChange, 'function');
  assert.equal(runtime.getView().layout, 'composer');
  assert.equal(runtime.getView().active.id, 'winter');
  assert.equal(notified, 1);

  // Update flows through the controller; the callback result is re-sanitised.
  runtime.updateConfig({ season: 'autumn', mode: 'manual', density: 9, theme: 'light', bogus: 'drop me' });
  let view = runtime.getView();
  assert.equal(view.config.mode, 'manual');
  assert.equal(view.config.season, 'autumn');
  assert.equal(view.config.theme, 'light');
  assert.equal(view.config.density, 1.5);
  assert.equal('bogus' in view.config, false);
  assert.equal(view.active.id, 'autumn');
  assert.equal(notified, 2);

  assert.equal(runtime.preview(), true);
  assert.equal(core.bursts, 1);

  runtime.reset();
  view = runtime.getView();
  assert.deepEqual(view.config, { ...DEFAULT_CONFIG });
  assert.equal(notified, 3);

  // i18n change republishes to the settings UI.
  i18n.emit();
  assert.equal(notified, 4);
  unsubscribe();
  i18n.emit();
  assert.equal(notified, 4);

  // Theme bridge follows host changes while the runtime is alive.
  env.doc.documentElement.setAttribute('data-ds-theme-source', 'light');
  env.doc.body.removeAttribute('data-ds-dark-theme');
  themeObserver.trigger([{ type: 'attributes' }]);
  assert.equal(env.doc.body.getAttribute('data-theme'), 'light');
  env.doc.body.setAttribute('data-ds-dark-theme', '');
  env.doc.documentElement.setAttribute('data-ds-theme-source', 'system');
  themeObserver.trigger([{ type: 'attributes' }]);
  assert.equal(env.doc.body.getAttribute('data-theme'), 'dark');

  // Dispose: controller destroyed, observers disconnected, theme restored,
  // listeners cleared and fallback updates ignored.
  stop();
  stop(); // idempotent disposal callback
  assert.equal(core.instances[0].destroyed, true);
  assert.equal(core.destroyed, 1);
  assert.equal(themeObserver.disconnected, true);
  assert.equal(treeObserver.disconnected, true);
  assert.equal(env.doc.body.hasAttribute('data-theme'), false);
  assert.equal(i18n.listenerCount(), 0);
  const notifiedAtStop = notified;
  runtime.updateConfig({ season: 'summer' });
  assert.equal(notified, notifiedAtStop);
  assert.equal(runtime.preview(), false);
  assert.equal(runtime.getView().config.season, DEFAULT_CONFIG.season);
});

test('theme bridge respects explicit page themes and external overrides', () => {
  // Existing explicit body theme: never touch it, never remove it.
  {
    const env = createEnv({
      htmlAttrs: { 'data-ds-theme-source': 'dark' },
      bodyAttrs: { 'data-theme': 'light' },
    });
    install(env);
    const runtime = createRuntime({}, stubI18n(), createFakeCore());
    const stop = runtime.start();
    const { theme } = getObservers();
    assert.equal(env.doc.body.getAttribute('data-theme'), 'light');
    theme.trigger([{ type: 'attributes' }]);
    assert.equal(env.doc.body.getAttribute('data-theme'), 'light');
    stop();
    assert.equal(env.doc.body.getAttribute('data-theme'), 'light');
  }
  // Existing <html data-theme> always wins; the bridge stays out of the way.
  {
    const env = createEnv({
      htmlAttrs: { 'data-theme': 'light', 'data-ds-theme-source': 'dark' },
      bodyAttrs: {},
    });
    install(env);
    const runtime = createRuntime({}, stubI18n(), createFakeCore());
    const stop = runtime.start();
    assert.equal(env.doc.body.hasAttribute('data-theme'), false);
    stop();
    assert.equal(env.doc.body.hasAttribute('data-theme'), false);
  }
  // An existing body value we adopted is restored on stop; an external edit
  // after our write wins and is never removed by stop().
  {
    const env = createEnv({
      htmlAttrs: { 'data-ds-theme-source': 'dark' },
      bodyAttrs: { 'data-theme': 'auto' },
    });
    install(env);
    const runtime = createRuntime({}, stubI18n(), createFakeCore());
    const stop = runtime.start();
    const { theme } = getObservers();
    assert.equal(env.doc.body.getAttribute('data-theme'), 'dark');
    stop();
    assert.equal(env.doc.body.getAttribute('data-theme'), 'auto', 'original body theme restored');
    FakeMutationObserver.instances = [];
    const second = createRuntime({}, stubI18n(), createFakeCore());
    const stopSecond = second.start();
    const theme2 = getObservers().theme;
    assert.equal(env.doc.body.getAttribute('data-theme'), 'dark');
    env.doc.body.setAttribute('data-theme', 'light'); // external owner overrides
    theme2.trigger([{ type: 'attributes' }]);
    assert.equal(env.doc.body.getAttribute('data-theme'), 'light');
    stopSecond();
    assert.equal(env.doc.body.getAttribute('data-theme'), 'light');
  }
  // When DSH markers disappear, an owned bridge write is rolled back.
  {
    const env = createEnv({ htmlAttrs: { 'data-ds-theme-source': 'dark' }, bodyAttrs: {} });
    install(env);
    const runtime = createRuntime({}, stubI18n(), createFakeCore());
    const stop = runtime.start();
    const { theme } = getObservers();
    assert.equal(env.doc.body.getAttribute('data-theme'), 'dark');
    env.doc.documentElement.removeAttribute('data-ds-theme-source');
    theme.trigger([{ type: 'attributes' }]);
    assert.equal(env.doc.body.hasAttribute('data-theme'), false);
    stop();
  }
});

test('Composer appears, rebuilds, survives temporary hiding, stays idle on removal and cleans up', () => {
  const env = createEnv();
  install(env);
  const i18n = stubI18n();
  const core = createFakeCore();
  const runtime = createRuntime({}, i18n, core);
  let notified = 0;
  runtime.subscribe(() => { notified += 1; });
  const stop = runtime.start();
  const { tree } = getObservers();
  assert.equal(core.instances.length, 0, 'does not mount full-viewport snow when no Composer exists');
  assert.equal(runtime.getView().layout, 'none');

  // 1) A Composer arrives. Work is debounced 80 ms.
  const cardA = makeCard();
  env.doc.cards.push(cardA);
  tree.trigger([{ addedNodes: [cardA], removedNodes: [] }]);
  assert.deepEqual(env.delays(), [80]);
  assert.equal(core.instances.length, 0, 'must not mount before the debounce fires');
  env.flushTimers();
  assert.equal(core.instances.length, 1);
  const localA = core.instances[0];
  assert.equal(localA.options.composerEl, cardA);
  assert.equal(localA.options.inputEl, cardA.input);
  assert.equal(runtime.getView().layout, 'composer');
  assert.equal(notified, 2);

  // 2) Non-elements and unrelated elements are ignored.
  tree.trigger([{ addedNodes: [{ nodeType: 3, textContent: 'text' }], removedNodes: [] }]);
  tree.trigger([{ addedNodes: [{ nodeType: 1, matches: () => false, querySelector: () => null }], removedNodes: [] }]);
  assert.equal(env.pendingCount(), 0);
  assert.equal(notified, 2);

  // 3) A new Composer (session switch) destroys the old controller first.
  const cardB = makeCard();
  env.doc.cards = [cardB];
  tree.trigger([{ addedNodes: [cardB], removedNodes: [cardA] }]);
  env.flushTimers();
  assert.equal(localA.destroyed, true);
  assert.equal(core.instances.length, 2);
  const localB = core.instances[1];
  assert.equal(localB.options.composerEl, cardB);
  assert.equal(runtime.getView().layout, 'composer');
  assert.equal(notified, 3);

  // 4) Temporarily hidden (e.g. behind a dialog) but still connected: keep
  //    the same live local mount rather than churning controllers.
  cardB.width = 0;
  cardB.height = 0;
  const probe = { nodeType: 1, matches: (selector) => selector.includes('[data-composer-input]'), querySelector: () => null };
  tree.trigger([{ addedNodes: [probe], removedNodes: [] }]);
  env.flushTimers();
  assert.equal(localB.destroyed, false);
  assert.equal(core.instances.length, 2);
  assert.equal(runtime.getView().layout, 'composer');

  // 5) A different visible Composer wins while the old one is hidden.
  const cardC = makeCard();
  env.doc.cards = [cardB, cardC];
  tree.trigger([{ addedNodes: [cardC], removedNodes: [] }]);
  env.flushTimers();
  assert.equal(localB.destroyed, true);
  assert.equal(core.instances.length, 3);
  const localC = core.instances[2];
  assert.equal(localC.options.composerEl, cardC);

  // 6) Preview works while mounted on Composer.
  runtime.preview();
  assert.equal(core.bursts, 1);

  // 7) Composer removed entirely → destroy local and stay idle (no viewport snow).
  env.doc.cards = [];
  cardB.isConnected = false;
  cardC.isConnected = false;
  tree.trigger([{ addedNodes: [], removedNodes: [cardC] }]);
  env.flushTimers();
  assert.equal(localC.destroyed, true);
  assert.equal(core.instances.length, 3);
  assert.equal(runtime.getView().layout, 'none');
  assert.equal(notified, 5);

  stop();
  assert.equal(tree.disconnected, true);
});

test('local mount failure stays idle without viewport snow; later Composer mutations retry', () => {
  const card = makeCard();
  const env = createEnv({ cards: [card] });
  install(env);
  const core = createFakeCore({ failComposer: 1 });
  const runtime = createRuntime({}, stubI18n(), core);
  const stop = runtime.start();
  assert.equal(runtime.getView().layout, 'none');
  assert.equal(core.instances.length, 0);
  assert.equal(core.destroyed, 0);

  const { tree } = getObservers();
  const replacement = makeCard();
  env.doc.cards = [replacement];
  tree.trigger([{ addedNodes: [replacement], removedNodes: [card] }]);
  env.flushTimers();
  assert.equal(core.instances.length, 1);
  assert.equal(core.instances[0].options.composerEl, replacement);
  assert.equal(runtime.getView().layout, 'composer');
  stop();
  assert.equal(core.instances[0].destroyed, true);
});

test('re-applies the sa-host class when the host framework rewrites className', () => {
  const card = makeCard();
  const env = createEnv({ cards: [card] });
  install(env);
  const core = createFakeCore();
  const runtime = createRuntime({}, stubI18n(), core);
  const stop = runtime.start();

  assert.equal(runtime.getView().layout, 'composer');
  assert.equal(card.classList.contains('sa-host'), true, 'core/runtime initially tag the host');
  assert.equal(card.classList.contains('dsh-composer-card'), true, 'foreign host classes stay untouched');

  const hostObserver = FakeMutationObserver.instances.find((o) => o.hasOptions((x) => x && x.attributeFilter && x.attributeFilter.includes('class')) && o.calls.some((call) => call.target === card));
  assert.ok(hostObserver, 'a host-specific class observer should be attached');

  // Simulate React re-rendering the Composer with its own className only.
  card.classList.remove('sa-host');
  hostObserver.trigger([{ type: 'attributes', target: card, attributeName: 'class' }]);
  assert.equal(card.classList.contains('sa-host'), true, 'class is restored after host re-render');
  assert.equal(card.classList.contains('dsh-composer-card'), true);

  // Attribute records for other nodes do not cause needless writes.
  card.classList.remove('sa-host');
  hostObserver.trigger([{ type: 'attributes', target: {}, attributeName: 'class' }]);
  assert.equal(card.classList.contains('sa-host'), false, 'unrelated records are ignored');
  hostObserver.trigger([{ type: 'attributes', target: card, attributeName: 'class' }]);
  assert.equal(card.classList.contains('sa-host'), true);

  stop();
  assert.equal(hostObserver.disconnected, true, 'host observer is disconnected on stop');
});

test('without a core controller, settings still update and persist through fallback storage', () => {
  const env = createEnv();
  install(env);
  const runtime = createRuntime({}, stubI18n(), {});
  const notifications = [];
  runtime.subscribe(() => notifications.push(runtime.getView().config));
  const stop = runtime.start();
  assert.equal(runtime.getView().layout, 'none');
  assert.equal(runtime.getView().active, null);
  assert.equal(notifications.length, 1, 'initial state is published on start');

  runtime.updateConfig({ season: 'autumn', mode: 'manual', density: 2.5, unknown: true });
  let stored = JSON.parse(env.storage.get(STORAGE_KEY));
  assert.deepEqual(stored, {
    mode: 'manual', season: 'autumn', theme: 'auto', density: 1.5,
    composerEdge: true, typingBurst: true, showHideButton: true,
  });
  assert.equal(JSON.stringify(runtime.getView().config), JSON.stringify(stored));
  assert.equal(notifications.length, 2);

  runtime.updateConfig(null); // no-op
  runtime.updateConfig('not-an-object'); // no-op
  assert.equal(notifications.length, 2);

  runtime.reset();
  stored = JSON.parse(env.storage.get(STORAGE_KEY));
  assert.deepEqual(stored, { ...DEFAULT_CONFIG });
  assert.equal(notifications.length, 3);
  assert.equal(runtime.preview(), false);
  stop();
});

test('repeated start returns a fresh disposer and disposal is idempotent', () => {
  const card = makeCard();
  const env = createEnv({ cards: [card] });
  install(env);
  const core = createFakeCore();
  const runtime = createRuntime({}, null, core);
  const stop1 = runtime.start();
  const stop2 = runtime.start();
  assert.equal(core.instances.length, 1, 'second start while active is a no-op');
  stop2();
  stop1();
  assert.equal(core.instances[0].destroyed, true);
  assert.equal(FakeMutationObserver.instances.every((o) => o.disconnected), true);
});

test('broken storage and throwing subscribers never break runtime control flow', () => {
  const env = createEnv();
  env.win.localStorage.setItem = () => { throw new Error('quota'); };
  install(env);
  const runtime = createRuntime({}, null, {});
  let ok = 0;
  runtime.subscribe(() => { throw new Error('bad listener'); });
  runtime.subscribe(() => { ok += 1; });
  const originalConsoleError = console.error;
  console.error = () => {};
  const stop = runtime.start();
  assert.equal(ok, 1);
  assert.doesNotThrow(() => runtime.updateConfig({ mode: 'off' }));
  assert.equal(ok, 2);
  assert.equal(runtime.getView().config.mode, 'off');
  stop();
  console.error = originalConsoleError;
});

test('switching Auto to Manual keeps the currently active season unless one is named', () => {
  const card = makeCard();
  const env = createEnv({ cards: [card] });
  install(env);
  const core = createFakeCore({ autoSeason: 'winter' });
  const runtime = createRuntime({}, null, core);
  const stop = runtime.start();

  assert.equal(runtime.getView().config.mode, 'auto');
  assert.equal(runtime.getView().active.id, 'winter', 'date-driven active accent is winter');

  // Settings mode switch: no explicit season → keep what the user is seeing.
  runtime.updateConfig({ mode: 'manual' });
  assert.equal(runtime.getView().config.mode, 'manual');
  assert.equal(runtime.getView().config.season, 'winter');
  assert.equal(core.instances[0].getConfig().season, 'winter', 'the season forwarded to the core controller is winter');

  // Explicit season card selection must still win.
  runtime.updateConfig({ mode: 'auto' });
  runtime.updateConfig({ season: 'summer', mode: 'manual' });
  assert.equal(runtime.getView().config.season, 'summer');

  // Leaving Off for Manual keeps the remembered season (no active accent while off).
  runtime.updateConfig({ mode: 'off' });
  runtime.updateConfig({ mode: 'manual' });
  assert.equal(runtime.getView().config.season, 'summer');
  stop();
});
