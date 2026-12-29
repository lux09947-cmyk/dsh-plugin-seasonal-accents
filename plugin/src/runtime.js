/**
 * Browser-side runtime for dsh-plugin-seasonal-accents.
 *
 * Responsibilities:
 *  - find the live DeepSeek Harness Composer ([data-composer-card] +
 *    [data-composer-input]) and mount the core locally on it;
 *  - fall back to the core's full-viewport mode when no Composer is available;
 *  - debounce a lightweight MutationObserver to rebind after session switches
 *    or Composer rebuilds, always destroying the previous controller first;
 *  - bridge DSH's theme attributes (html[data-ds-theme-source] +
 *    body[data-ds-dark-theme]) to the data-theme attribute the core follows,
 *    reversibly, so the existing core stays untouched;
 *  - own the persisted config / preview / reset surface used by the settings UI.
 */
export const PLUGIN_ID = 'dsh-plugin-seasonal-accents';
export const STORAGE_KEY = 'dsh.seasonalAccents';

export const DEFAULT_CONFIG = Object.freeze({
  mode: 'auto',
  season: 'spring',
  theme: 'auto',
  density: 1,
  composerEdge: true,
  typingBurst: true,
  showHideButton: true,
});

const MODES = ['auto', 'manual', 'off'];
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const THEMES = ['auto', 'light', 'dark'];
const CARD_SELECTOR = '[data-composer-card]';
const INPUT_PROBE_SELECTOR = '[data-composer-input], [contenteditable="true"], textarea';
const RECONCILE_DEBOUNCE_MS = 80;

function warn(scope, error) {
  try {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(`[seasonal-accents] ${scope}`, error);
    }
  } catch {
    /* never let logging break the host */
  }
}

/** Copy only the seven persisted fields, sanitising external values. */
export function normalizeConfig(raw, base) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const fallback = base || DEFAULT_CONFIG;
  const rawDensity = source.density;
  const density = typeof rawDensity === 'number'
    || (typeof rawDensity === 'string' && rawDensity.trim() !== '')
    ? Number(rawDensity)
    : NaN;
  return {
    mode: MODES.indexOf(source.mode) >= 0 ? source.mode : fallback.mode,
    season: SEASONS.indexOf(source.season) >= 0 ? source.season : fallback.season,
    theme: THEMES.indexOf(source.theme) >= 0 ? source.theme : fallback.theme,
    density: Number.isFinite(density) ? Math.min(1.5, Math.max(0.25, density)) : fallback.density,
    composerEdge: typeof source.composerEdge === 'boolean' ? source.composerEdge : fallback.composerEdge,
    typingBurst: typeof source.typingBurst === 'boolean' ? source.typingBurst : fallback.typingBurst,
    showHideButton: typeof source.showHideButton === 'boolean' ? source.showHideButton : fallback.showHideButton,
  };
}

function normalizeThemeValue(value) {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return normalized === 'dark' || normalized === 'light' ? normalized : '';
}

/**
 * Resolve the concrete DSH theme from the attributes the host actually writes:
 *   html[data-ds-theme-source="system|light|dark"]
 *   body[data-ds-dark-theme]  (presence means dark)
 * Returns null when the document is not inside DSH (no DSH theme markers).
 */
export function resolveDshTheme(doc) {
  if (!doc) return null;
  const html = doc.documentElement;
  const body = doc.body;
  if (!html || !body) return null;
  const htmlSource = normalizeThemeValue(html.getAttribute('data-ds-theme-source'));
  const bodySource = normalizeThemeValue(body.getAttribute('data-ds-theme-source'));
  const present = html.hasAttribute('data-ds-theme-source')
    || body.hasAttribute('data-ds-theme-source')
    || html.hasAttribute('data-ds-dark-theme')
    || body.hasAttribute('data-ds-dark-theme');
  if (!present) return null;
  const source = htmlSource || bodySource;
  if (source === 'dark' || source === 'light') return source;
  return body.hasAttribute('data-ds-dark-theme') || html.hasAttribute('data-ds-dark-theme')
    ? 'dark'
    : 'light';
}

/**
 * Reversible theme bridge.
 *
 * The core understands config.theme: auto|light|dark (auto resolves
 * data-theme then prefers-color-scheme). DSH exposes its concrete light/dark
 * state through data-ds-theme-source + body[data-ds-dark-theme]. When the page
 * has no explicit data-theme of its own, write the resolved DSH value to
 * body[data-theme] and keep it in sync; on stop() restore the original value.
 * If some other code already supplies data-theme, we never fight it.
 */
function createThemeBridge(doc) {
  let observer = null;
  let owned = false;
  let original = null;
  let written = null;

  function forgetOwnership() {
    owned = false;
    original = null;
    written = null;
  }

  function restore() {
    const body = doc.body;
    if (owned && body && body.getAttribute('data-theme') === written) {
      try {
        if (original === null) body.removeAttribute('data-theme');
        else body.setAttribute('data-theme', original);
      } catch {
        /* ignore */
      }
    }
    forgetOwnership();
  }

  function sync() {
    const html = doc.documentElement;
    const body = doc.body;
    if (!html || !body) return;

    // Someone else changed the body value after our last write: let it win.
    if (owned && body.getAttribute('data-theme') !== written) forgetOwnership();

    // An explicit theme on <html> always wins; the core reads it first.
    if (normalizeThemeValue(html.getAttribute('data-theme'))) return;

    const current = body.getAttribute('data-theme');
    // Respect an existing explicit body theme that we do not own.
    if (!owned && normalizeThemeValue(current)) return;

    const resolved = resolveDshTheme(doc);
    if (!resolved) {
      if (owned) restore();
      return;
    }
    if (!owned) {
      original = current;
      owned = true;
    }
    written = resolved;
    if (current !== resolved) {
      try {
        body.setAttribute('data-theme', resolved);
      } catch (error) {
        forgetOwnership();
        warn('theme bridge could not write data-theme', error);
      }
    }
  }

  function start() {
    if (observer) return;
    try { sync(); } catch (error) { warn('theme bridge initial sync', error); }
    if (typeof MutationObserver !== 'function') return;
    observer = new MutationObserver(() => {
      try { sync(); } catch (error) { warn('theme bridge sync', error); }
    });
    const options = {
      attributes: true,
      attributeFilter: ['data-theme', 'data-ds-dark-theme', 'data-ds-theme-source'],
    };
    try {
      observer.observe(doc.documentElement, options);
      if (doc.body) observer.observe(doc.body, options);
    } catch (error) {
      warn('theme bridge observer', error);
      observer.disconnect();
      observer = null;
    }
  }

  function stop() {
    if (observer) {
      try { observer.disconnect(); } catch { /* ignore */ }
      observer = null;
    }
    try { restore(); } catch (error) { warn('theme bridge restore', error); }
  }

  return { start, stop, sync };
}

function isElementVisible(element) {
  if (!element) return false;
  try {
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  } catch {
    return false;
  }
}

function findInput(card) {
  for (const selector of ['[data-composer-input]', '[contenteditable="true"]', 'textarea']) {
    const input = card.querySelector(selector);
    if (input) return input;
  }
  return null;
}

/** Locate the currently visible Composer card with a usable input element. */
export function findComposerTarget(doc) {
  if (!doc) return null;
  let cards = [];
  try {
    cards = Array.from(doc.querySelectorAll(CARD_SELECTOR));
  } catch {
    return null;
  }
  for (const card of cards) {
    if (!card.isConnected || !isElementVisible(card)) continue;
    const input = findInput(card);
    if (!input || !isElementVisible(input)) continue;
    return { card, input };
  }
  return null;
}

/**
 * @param {object} ctx Host Cordis client context (kept for diagnostics/future use).
 * @param {{t: Function, subscribe: Function}} i18n
 * @param {{createSeasonalAccents: Function}} core Core module namespace.
 */
export function createRuntime(ctx, i18n, core) {
  const win = window;
  const doc = document;
  const createController = core && typeof core.createSeasonalAccents === 'function'
    ? core.createSeasonalAccents
    : null;

  let disposed = true;
  let started = false;
  let controller = null;
  let currentCard = null;
  let currentInput = null;
  let layout = 'none';
  let lastConfig = normalizeConfig(DEFAULT_CONFIG);
  let observer = null;
  let hostObserver = null;
  let reconcileTimer = 0;
  let i18nUnsubscribe = null;
  const themeBridge = createThemeBridge(doc);
  const listeners = new Set();

  function notify() {
    if (disposed) return;
    listeners.forEach((listener) => {
      try { listener(); } catch (error) { warn('subscriber callback', error); }
    });
  }

  function handleControllerChange(next) {
    if (disposed) return;
    if (next && typeof next === 'object') {
      lastConfig = normalizeConfig(next, lastConfig);
    }
    notify();
  }

  function destroyController() {
    const old = controller;
    controller = null;
    currentCard = null;
    currentInput = null;
    if (hostObserver) {
      try { hostObserver.disconnect(); } catch { /* ignore */ }
      hostObserver = null;
    }
    if (old) {
      try { old.destroy(); } catch (error) { warn('controller.destroy', error); }
    }
  }

  /**
   * The host Composer is a framework-rendered element whose `className` is
   * rewritten whenever React re-renders it. The core adds `.sa-host` while
   * mounting, but a later host render can silently drop that class — taking
   * the hover reveal for the hide button (and the isolation context) with it.
   * Keep the host class patched while a local controller is attached, without
   * touching any other host class or attribute.
   */
  function ensureComposerHostClass() {
    if (disposed || layout !== 'composer' || !currentCard) return;
    const list = currentCard.classList;
    if (!list || typeof list.contains !== 'function' || typeof list.add !== 'function') return;
    try {
      if (!list.contains('sa-host')) list.add('sa-host');
    } catch (error) {
      warn('composer host class', error);
    }
  }

  function watchComposerHost(card) {
    if (hostObserver) {
      try { hostObserver.disconnect(); } catch { /* ignore */ }
      hostObserver = null;
    }
    const list = card && card.classList;
    if (typeof MutationObserver !== 'function' || !list || typeof list.add !== 'function') return;
    try {
      hostObserver = new MutationObserver((records) => {
        if (disposed || layout !== 'composer' || !currentCard) return;
        if (records.some((record) => record && record.target === currentCard)) {
          ensureComposerHostClass();
        }
      });
      hostObserver.observe(card, { attributes: true, attributeFilter: ['class'] });
    } catch (error) {
      warn('composer host observer', error);
      if (hostObserver) {
        try { hostObserver.disconnect(); } catch { /* ignore */ }
      }
      hostObserver = null;
    }
  }

  function mountViewport() {
    if (!createController) {
      layout = 'none';
      return;
    }
    try {
      const next = createController({
        initialConfig: Object.assign({}, lastConfig),
        storageKey: STORAGE_KEY,
        onConfigChange: handleControllerChange,
      });
      controller = next;
      currentCard = null;
      currentInput = null;
      layout = 'viewport';
    } catch (error) {
      warn('full-viewport fallback failed', error);
      controller = null;
      layout = 'none';
    }
  }

  function mountComposer(target) {
    if (!createController) {
      layout = 'none';
      return false;
    }
    try {
      const next = createController({
        composerEl: target.card,
        inputEl: target.input,
        initialConfig: Object.assign({}, lastConfig),
        storageKey: STORAGE_KEY,
        onConfigChange: handleControllerChange,
      });
      controller = next;
      currentCard = target.card;
      currentInput = target.input;
      layout = 'composer';
      ensureComposerHostClass();
      watchComposerHost(target.card);
      return true;
    } catch (error) {
      warn('local Composer mount failed; falling back to full viewport', error);
      destroyController();
      return false;
    }
  }

  function reconcile() {
    reconcileTimer = 0;
    if (disposed) return;
    const target = findComposerTarget(doc);

    if (target) {
      if (controller && layout === 'composer'
        && currentCard === target.card && currentInput === target.input) {
        ensureComposerHostClass();
        return; // already mounted on this exact Composer and input
      }
      // Rebuild or switch: destroy the old instance before creating a new one.
      destroyController();
      if (!mountComposer(target)) {
        layout = 'none';
      }
      notify();
      return;
    }

    // Keep a live local mount while it is temporarily hidden (for example
    // behind the settings dialog); the host has not actually removed it.
    if (controller && layout === 'composer' && currentCard && currentInput
      && currentCard.isConnected && currentInput.isConnected
      && currentCard.contains(currentInput)) {
      return;
    }

    // Composer-only policy: do not scatter snow/particles on non-chat screens.
    if (controller) {
      destroyController();
    }
    layout = 'none';
    notify();
  }

  function isRelevantMutation(mutation) {
    for (const node of mutation.addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.matches(CARD_SELECTOR) || node.querySelector(CARD_SELECTOR)
        || node.matches(INPUT_PROBE_SELECTOR) || node.querySelector(INPUT_PROBE_SELECTOR)) {
        return true;
      }
    }
    for (const node of mutation.removedNodes) {
      if (node.nodeType !== 1) continue;
      const holdsCurrent = currentCard
        && (node === currentCard || (typeof node.contains === 'function' && node.contains(currentCard)));
      if (holdsCurrent || node.matches(CARD_SELECTOR) || node.querySelector(CARD_SELECTOR)
        || node.matches(INPUT_PROBE_SELECTOR) || node.querySelector(INPUT_PROBE_SELECTOR)) {
        return true;
      }
    }
    return false;
  }

  function onMutations(mutations) {
    if (disposed || reconcileTimer) return;
    let relevant = false;
    for (const mutation of mutations) {
      if (isRelevantMutation(mutation)) {
        relevant = true;
        break;
      }
    }
    if (!relevant) return;
    try {
      reconcileTimer = win.setTimeout(() => {
        try { reconcile(); } catch (error) { warn('reconcile', error); }
      }, RECONCILE_DEBOUNCE_MS);
    } catch {
      reconcileTimer = 0;
    }
  }

  function persistFallbackConfig() {
    try {
      win.localStorage.setItem(STORAGE_KEY, JSON.stringify(lastConfig));
    } catch {
      /* storage can be unavailable (private mode, permissions) */
    }
  }

  function updateConfig(patch) {
    if (disposed || !patch || typeof patch !== 'object') return;
    let nextPatch = patch;
    // Switching from Auto to Manual without naming a season should keep the
    // seasonal accent the user is currently looking at (e.g. Winter Snow on a
    // December day) instead of jumping to the stored fallback preset.
    if (patch.mode === 'manual' && patch.season === undefined && lastConfig.mode === 'auto' && controller) {
      try {
        const current = controller.getActiveSeason();
        if (current && ['spring', 'summer', 'autumn', 'winter'].indexOf(current.id) >= 0) {
          nextPatch = Object.assign({}, patch, { season: current.id });
        }
      } catch (error) {
        warn('controller.getActiveSeason failed', error);
      }
    }
    if (controller) {
      try {
        controller.updateConfig(nextPatch);
        return;
      } catch (error) {
        warn('controller.updateConfig failed; applying via fallback store', error);
      }
    }
    // No mounted controller: keep the settings usable and persist them so a
    // later mount (or page reload) picks them up from the same storage key.
    lastConfig = normalizeConfig(Object.assign({}, lastConfig, nextPatch), lastConfig);
    persistFallbackConfig();
    notify();
  }

  function reset() {
    updateConfig(Object.assign({}, DEFAULT_CONFIG));
  }

  function preview() {
    if (disposed || !controller) return false;
    try {
      controller.triggerBurst();
      return true;
    } catch (error) {
      warn('controller.triggerBurst failed', error);
      return false;
    }
  }

  function getView() {
    let config = lastConfig;
    let active = null;
    if (controller) {
      try {
        const fromController = normalizeConfig(controller.getConfig(), lastConfig);
        lastConfig = fromController;
        config = fromController;
      } catch (error) {
        warn('controller.getConfig failed', error);
      }
      try {
        const current = controller.getActiveSeason();
        active = current && typeof current === 'object' ? Object.assign({}, current) : null;
      } catch (error) {
        warn('controller.getActiveSeason failed', error);
      }
    }
    return {
      config: Object.assign({}, config),
      active,
      layout,
    };
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function start() {
    if (started && !disposed) return () => dispose();
    started = true;
    disposed = false;

    try { themeBridge.start(); } catch (error) { warn('theme bridge start', error); }
    if (i18n && typeof i18n.subscribe === 'function') {
      try {
        i18nUnsubscribe = i18n.subscribe(() => {
          if (!disposed) notify();
        });
      } catch (error) {
        warn('i18n subscribe', error);
      }
    }
    if (typeof MutationObserver === 'function') {
      try {
        observer = new MutationObserver(onMutations);
        observer.observe(doc.documentElement, { childList: true, subtree: true });
      } catch (error) {
        warn('composer observer', error);
        if (observer) {
          try { observer.disconnect(); } catch { /* ignore */ }
        }
        observer = null;
      }
    }

    try { reconcile(); } catch (error) { warn('initial reconcile', error); }
    return () => dispose();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (reconcileTimer) {
      try { win.clearTimeout(reconcileTimer); } catch { /* ignore */ }
      reconcileTimer = 0;
    }
    if (observer) {
      try { observer.disconnect(); } catch { /* ignore */ }
      observer = null;
    }
    if (i18nUnsubscribe) {
      try { i18nUnsubscribe(); } catch { /* ignore */ }
      i18nUnsubscribe = null;
    }
    try { themeBridge.stop(); } catch (error) { warn('theme bridge stop', error); }
    destroyController();
    listeners.clear();
  }

  return {
    start,
    updateConfig,
    reset,
    preview,
    getView,
    subscribe,
  };
}
