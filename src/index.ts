/**
 * seasonal-accents — configurable multi-season accent layer for composers.
 *
 * Zero runtime dependencies. Browser-only: import is safe during SSR, but
 * `createSeasonalAccents()` must be called in a DOM environment.
 */

import { createComposerCap } from './composer-cap';
import { BUILTIN_PRESETS, BUILTIN_SEASON_IDS } from './presets';
import { BURST_THROTTLE_MS, MAX_BURST_PARTICLES, ParticleRenderer } from './renderer';
import {
  DEFAULT_STORAGE_KEY,
  DENSITY_MAX,
  DENSITY_MIN,
  cloneConfig,
  clonePreset,
  createInitialConfig,
  findSeasonForDate,
  getSafeStorage,
  isAccentMode,
  isRecord,
  mergeConfig,
  readPersistedConfig,
  resolvePresets,
  resolveTheme,
  writePersistedConfig,
} from './scheduler';
import type {
  AccentLayout,
  AccentMode,
  CustomPresetInput,
  DateRange,
  PaletteTokens,
  ParticleShape,
  ResolvedTheme,
  RectLike,
  SeasonId,
  SeasonPreset,
  SeasonalAccentsConfig,
  SeasonalAccentsController,
  SeasonalAccentsOptions,
  ThemeMode,
} from './types';

export type {
  AccentLayout,
  AccentMode,
  CustomPresetInput,
  DateRange,
  PaletteTokens,
  ParticleShape,
  ResolvedTheme,
  RectLike,
  SeasonId,
  SeasonPreset,
  SeasonalAccentsConfig,
  SeasonalAccentsController,
  SeasonalAccentsOptions,
  ThemeMode,
};

/** Re-export a few useful constants alongside the controller. */
export {
  BUILTIN_PRESETS,
  BUILTIN_SEASON_IDS,
  BURST_THROTTLE_MS,
  DEFAULT_STORAGE_KEY,
  DENSITY_MAX,
  DENSITY_MIN,
  MAX_BURST_PARTICLES,
};

const DAY_CHECK_INTERVAL_MS = 60_000;
const FORM_CONTROL_TAGS = new Set(['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON']);

function isHtmlElement(value: unknown): value is HTMLElement {
  return typeof HTMLElement !== 'undefined' && value instanceof HTMLElement;
}

function isFormControl(el: HTMLElement): boolean {
  return FORM_CONTROL_TAGS.has(el.tagName);
}

/**
 * Create a seasonal accent controller.
 *
 * - With `composerEl` (a container, not a form control) the canvas overlays that
 *   composer and the seasonal top-edge decoration hugs its top border.
 * - Without a usable composer container the particles cover the viewport as a
 *   fixed, click-through layer.
 *
 * The returned controller owns every DOM node, timer, observer and listener it
 * creates; call `destroy()` to remove them all.
 */
export function createSeasonalAccents(options: SeasonalAccentsOptions = {}): SeasonalAccentsController {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('[seasonal-accents] createSeasonalAccents() requires a browser DOM environment.');
  }

  const win = window;
  const doc = document;
  const opts: SeasonalAccentsOptions = isRecord(options) ? (options as SeasonalAccentsOptions) : {};
  const onConfigChange = typeof opts.onConfigChange === 'function' ? opts.onConfigChange : null;

  // A form control cannot host an overlay canvas — in that case treat it as inputEl.
  const composerOptionEl = isHtmlElement(opts.composerEl) ? opts.composerEl : null;
  const composerHost = composerOptionEl && !isFormControl(composerOptionEl) ? composerOptionEl : null;
  const inputEl = isHtmlElement(opts.inputEl)
    ? opts.inputEl
    : composerOptionEl && isFormControl(composerOptionEl)
      ? composerOptionEl
      : null;
  const layout: AccentLayout = composerHost ? 'composer' : 'viewport';
  const hostEl: HTMLElement = composerHost ?? doc.body ?? doc.documentElement;

  /* ---------------------------------------------------------------------- */
  /* Config state                                                           */
  /* ---------------------------------------------------------------------- */

  const baseConfig = createInitialConfig(opts.initialConfig);
  const initialStorage = getSafeStorage();
  let config: SeasonalAccentsConfig = readPersistedConfig(
    baseConfig.storageKey || DEFAULT_STORAGE_KEY,
    baseConfig,
    initialStorage,
  );
  let resolved = resolvePresets(config.customPresets);
  let activePreset: SeasonPreset | null = null;
  let destroyed = false;

  /* ---------------------------------------------------------------------- */
  /* Host placement                                                         */
  /* ---------------------------------------------------------------------- */

  let patchedHostClass = false;
  let patchedHostPosition = false;
  let previousHostPosition = '';
  if (composerHost) {
    patchedHostClass = !composerHost.classList.contains('sa-host');
    composerHost.classList.add('sa-host');
    try {
      if (win.getComputedStyle(composerHost).position === 'static') {
        previousHostPosition = composerHost.style.position;
        composerHost.style.position = 'relative';
        patchedHostPosition = true;
      }
    } catch {
      patchedHostPosition = false;
    }
  }

  const canvas = doc.createElement('canvas');
  canvas.className = `sa-canvas sa-canvas--${layout}`;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.setAttribute('role', 'presentation');
  canvas.hidden = true;
  hostEl.appendChild(canvas);

  const updateConfig = (patch: Partial<SeasonalAccentsConfig>): void => {
    if (destroyed) return;
    const before = cloneConfig(config);
    const next = mergeConfig(config, patch);
    if (JSON.stringify(before) === JSON.stringify(next)) return;

    const presetsChanged =
      JSON.stringify(before.customPresets ?? null) !== JSON.stringify(next.customPresets ?? null);
    config = next;
    if (presetsChanged) resolved = resolvePresets(config.customPresets);

    writePersistedConfig(config, getSafeStorage());
    applyVisualState();

    if (onConfigChange) {
      try {
        onConfigChange(cloneConfig(config));
      } catch (error) {
        console.error('[seasonal-accents] onConfigChange callback threw:', error);
      }
    }
  };

  const cap = createComposerCap({
    ownerDocument: doc,
    floatingButton: layout === 'viewport',
    hideLabel: '隐藏点缀',
    onHide: () => {
      if (!destroyed) updateConfig({ mode: 'off' });
    },
  });
  hostEl.appendChild(cap.edgeEl);
  hostEl.appendChild(cap.buttonEl);

  const renderer = new ParticleRenderer(canvas);

  /* ---------------------------------------------------------------------- */
  /* Environment queries                                                    */
  /* ---------------------------------------------------------------------- */

  const disposers: Array<() => void> = [];

  function queryMedia(query: string): MediaQueryList | null {
    try {
      return typeof win.matchMedia === 'function' ? win.matchMedia(query) : null;
    } catch {
      return null;
    }
  }

  const motionQuery = queryMedia('(prefers-reduced-motion: reduce)');
  const darkQuery = queryMedia('(prefers-color-scheme: dark)');
  let reducedMotion = Boolean(motionQuery && motionQuery.matches);
  let windowFocused = typeof doc.hasFocus === 'function' ? doc.hasFocus() : true;

  function readDataTheme(): string | null {
    const htmlTheme = doc.documentElement.getAttribute('data-theme');
    const bodyTheme = doc.body ? doc.body.getAttribute('data-theme') : null;
    for (const candidate of [htmlTheme, bodyTheme]) {
      const normalized = (candidate ?? '').trim().toLowerCase();
      if (normalized === 'light' || normalized === 'dark') return normalized;
    }
    return null;
  }

  function measure(): { width: number; height: number } {
    if (layout === 'composer' && composerHost) {
      return {
        width: composerHost.clientWidth,
        height: canvas.clientHeight || 92,
      };
    }
    const docEl = doc.documentElement;
    return {
      width: win.innerWidth || docEl.clientWidth || 0,
      height: win.innerHeight || docEl.clientHeight || 0,
    };
  }

  function currentDpr(): number {
    return Math.min(win.devicePixelRatio || 1, 2);
  }

  function computeActivePreset(): SeasonPreset | null {
    if (config.mode === 'off') return null;
    if (config.mode === 'manual') {
      return Object.prototype.hasOwnProperty.call(resolved.map, config.season)
        ? resolved.map[config.season] ?? null
        : null;
    }
    return findSeasonForDate(new Date(), resolved.list);
  }

  /* ---------------------------------------------------------------------- */
  /* Visual state + animation loop                                          */
  /* ---------------------------------------------------------------------- */

  function syncAnimation(): void {
    if (destroyed) return;
    const size = renderer.getSize();
    const canDisplay =
      !reducedMotion &&
      activePreset !== null &&
      doc.visibilityState !== 'hidden' &&
      size.width > 0 &&
      size.height > 0;
    if (!canDisplay) {
      renderer.setDraining(false);
      if (renderer.isRunning()) renderer.stop();
      return;
    }
    if (windowFocused) {
      renderer.setDraining(false);
      if (!renderer.isRunning()) renderer.start();
    } else {
      // Smoothly fade out airborne particles when app loses focus; the renderer stops itself.
      renderer.setDraining(true);
    }
  }

  function applyVisualState(): void {
    if (destroyed) return;
    const nextPreset = computeActivePreset();
    activePreset = nextPreset;
    const nextTheme = resolveTheme(
      config.theme,
      readDataTheme(),
      Boolean(darkQuery && darkQuery.matches),
    );

    if (nextPreset && !reducedMotion) {
      renderer.setPreset(nextPreset, nextPreset.palettes[nextTheme], config.density);
      canvas.hidden = false;
    } else {
      renderer.setPreset(null, null, config.density);
      canvas.hidden = true;
    }

    const size = measure();
    cap.update(
      nextPreset,
      nextTheme,
      layout === 'composer' && config.composerEdge,
      config.showHideButton,
      size.width,
    );
    syncAnimation();
  }

  function syncCornerRadii(): void {
    if (layout !== 'composer' || !composerHost) {
      renderer.setCornerRadii(0, 0);
      return;
    }
    try {
      const style = win.getComputedStyle(composerHost);
      const tl = parseFloat(style.borderTopLeftRadius) || 0;
      const tr = parseFloat(style.borderTopRightRadius) || 0;
      renderer.setCornerRadii(tl, tr);
    } catch {
      renderer.setCornerRadii(28, 28);
    }
  }

  function handleResize(): void {
    if (destroyed) return;
    syncCornerRadii();
    const { width, height } = measure();
    renderer.resize(width, height, currentDpr());
    applyVisualState();
  }

  /* ---------------------------------------------------------------------- */
  /* Listeners                                                              */
  /* ---------------------------------------------------------------------- */

  const onVisibilityChange = (): void => {
    if (destroyed) return;
    syncAnimation();
  };
  doc.addEventListener('visibilitychange', onVisibilityChange);
  disposers.push(() => doc.removeEventListener('visibilitychange', onVisibilityChange));

  const onWindowFocus = (): void => {
    if (destroyed) return;
    windowFocused = true;
    syncAnimation();
  };
  const onWindowBlur = (): void => {
    if (destroyed) return;
    windowFocused = false;
    syncAnimation();
  };
  win.addEventListener('focus', onWindowFocus);
  win.addEventListener('blur', onWindowBlur);
  disposers.push(() => win.removeEventListener('focus', onWindowFocus));
  disposers.push(() => win.removeEventListener('blur', onWindowBlur));

  const onWindowResize = (): void => {
    handleResize();
  };
  win.addEventListener('resize', onWindowResize);
  disposers.push(() => win.removeEventListener('resize', onWindowResize));

  if (motionQuery) {
    const onMotionChange = (): void => {
      reducedMotion = Boolean(motionQuery.matches);
      applyVisualState();
    };
    motionQuery.addEventListener('change', onMotionChange);
    disposers.push(() => motionQuery.removeEventListener('change', onMotionChange));
  }

  if (darkQuery) {
    const onDarkChange = (): void => {
      applyVisualState();
    };
    darkQuery.addEventListener('change', onDarkChange);
    disposers.push(() => darkQuery.removeEventListener('change', onDarkChange));
  }

  let themeObserver: MutationObserver | null = null;
  if (typeof MutationObserver === 'function') {
    themeObserver = new MutationObserver(() => {
      if (!destroyed) applyVisualState();
    });
    try {
      themeObserver.observe(doc.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme'],
      });
      if (doc.body) {
        themeObserver.observe(doc.body, {
          attributes: true,
          attributeFilter: ['data-theme'],
        });
      }
    } catch {
      themeObserver = null;
    }
  }

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver === 'function') {
    try {
      resizeObserver = new ResizeObserver(() => {
        handleResize();
      });
      resizeObserver.observe(layout === 'composer' && composerHost ? composerHost : doc.documentElement);
    } catch {
      resizeObserver = null;
    }
  }

  function inputBurstRect(): DOMRect | undefined {
    const anchorEl = layout === 'composer' && composerHost ? composerHost : inputEl;
    if (!anchorEl) return undefined;
    try {
      const box = anchorEl.getBoundingClientRect();
      const left = box.left + box.width * 0.12;
      const top = layout === 'composer'
        ? box.top - 16
        : box.top + Math.min(18, box.height * 0.25);
      const width = Math.max(0, box.width * 0.76);
      const height = layout === 'composer'
        ? 14
        : Math.min(22, Math.max(8, box.height * 0.25));
      if (typeof DOMRect === 'function') return new DOMRect(left, top, width, height);
      return {
        x: left,
        y: top,
        width,
        height,
        top,
        left,
        right: left + width,
        bottom: top + height,
        toJSON(): RectLike {
          return { left, top, width, height };
        },
      } as DOMRect;
    } catch {
      return undefined;
    }
  }

  if (inputEl) {
    const target = inputEl;
    const onInput = (): void => {
      if (destroyed || reducedMotion || !config.typingBurst) return;
      triggerBurst(inputBurstRect());
    };
    const onKeydown = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key;
      const isCharacter = typeof key === 'string' && key.length === 1;
      const isControlKey = key === 'Backspace' || key === 'Delete' || key === 'Enter';
      if (!isCharacter && !isControlKey) return;
      if (destroyed || reducedMotion || !config.typingBurst) return;
      triggerBurst(inputBurstRect());
    };
    target.addEventListener('input', onInput);
    target.addEventListener('keydown', onKeydown);
    disposers.push(() => target.removeEventListener('input', onInput));
    disposers.push(() => target.removeEventListener('keydown', onKeydown));
  }

  const dayTimer: ReturnType<typeof setInterval> | null = setInterval(() => {
    if (destroyed || config.mode !== 'auto') return;
    if (computeActivePreset() !== activePreset) applyVisualState();
  }, DAY_CHECK_INTERVAL_MS);

  /* ---------------------------------------------------------------------- */
  /* Public controller                                                      */
  /* ---------------------------------------------------------------------- */

  function triggerBurst(rect?: DOMRect, count?: number): void {
    if (destroyed || reducedMotion || activePreset === null) return;
    renderer.triggerBurst(rect ?? null, count);
  }

  const controller: SeasonalAccentsController = {
    getConfig(): SeasonalAccentsConfig {
      return cloneConfig(config);
    },

    getActiveSeason(): SeasonPreset | null {
      return activePreset ? clonePreset(activePreset) : null;
    },

    updateConfig,
    setMode(mode: AccentMode) {
      if (!isAccentMode(mode)) return;
      updateConfig({ mode });
    },
    setSeason(season: SeasonId) {
      if (typeof season !== 'string') return;
      const trimmed = season.trim();
      if (!trimmed) return;
      updateConfig({ season: trimmed, mode: 'manual' });
    },
    triggerBurst,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (dayTimer !== null) clearInterval(dayTimer);
      for (const dispose of disposers.splice(0)) {
        try {
          dispose();
        } catch {
          /* ignore faulty third-party listeners */
        }
      }
      try {
        resizeObserver?.disconnect();
      } catch {
        resizeObserver = null;
      }
      resizeObserver = null;
      try {
        themeObserver?.disconnect();
      } catch {
        themeObserver = null;
      }
      themeObserver = null;
      try {
        renderer.destroy();
      } catch {
        /* ignore context teardown errors */
      }
      try {
        canvas.remove();
      } catch {
        /* ignore */
      }
      try {
        cap.destroy();
      } catch {
        /* ignore */
      }
      if (composerHost) {
        if (patchedHostPosition) composerHost.style.position = previousHostPosition;
        if (patchedHostClass) composerHost.classList.remove('sa-host');
      }
      activePreset = null;
    },
  };

  // Initial layout + state.
  syncCornerRadii();
  const initialSize = measure();
  renderer.resize(initialSize.width, initialSize.height, currentDpr());
  applyVisualState();

  return controller;
}

export default createSeasonalAccents;
