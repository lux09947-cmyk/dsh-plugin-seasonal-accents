import { PLUGIN_ID, STORAGE_KEY, createRuntime } from './runtime.js';
import { createI18n } from './i18n.js';
import { createSettingsComponents } from './settings-panel.js';

/**
 * Self-contained CSS: the accepted core stylesheet (prepended by the build)
 * followed by the plugin's adapter/settings styles. Injected into a single
 * <style data-plugin="..."> tag, with reference counting to avoid duplicates.
 */
const STYLE_TEXT = __SA_CORE_CSS_JSON__ + '\n' + __SA_APP_CSS_JSON__;
const STYLE_SELECTOR = 'style[data-plugin="' + PLUGIN_ID + '"]';

function warn(scope, error) {
  try {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn('[seasonal-accents] ' + scope, error);
    }
  } catch {
    /* logging must never break the host */
  }
}

/**
 * Idempotently install the plugin stylesheet. Reuses an existing
 * style[data-plugin] tag, keeps a data-sa-refs counter so duplicate applies/
 * hot reloads never stack tags, and removes the tag when the last owner
 * disposes. Returns a disposer (never throws).
 */
function acquireStyle() {
  if (typeof document === 'undefined') return function () {};
  let style = null;
  try {
    style = document.querySelector(STYLE_SELECTOR);
    if (!style) {
      style = document.createElement('style');
      style.setAttribute('data-plugin', PLUGIN_ID);
      style.setAttribute('data-seasonal-accents', 'stylesheet');
      const parent = document.head || document.documentElement;
      if (!parent) return function () {};
      parent.appendChild(style);
    }
    if (style.textContent !== STYLE_TEXT) style.textContent = STYLE_TEXT;
    const rawRefs = Number(style.getAttribute('data-sa-refs') || '0');
    const refs = Number.isFinite(rawRefs) && rawRefs > 0 ? Math.floor(rawRefs) : 0;
    style.setAttribute('data-sa-refs', String(refs + 1));
  } catch (error) {
    warn('style injection failed', error);
    if (style && style.parentNode && style.getAttribute('data-seasonal-accents') === 'stylesheet') {
      try { style.parentNode.removeChild(style); } catch { /* ignore */ }
    }
    return function () {};
  }

  let released = false;
  return function releaseStyle() {
    if (released) return;
    released = true;
    try {
      if (!style || !style.parentNode) return;
      const rawRefs = Number(style.getAttribute('data-sa-refs') || '1');
      const remaining = (Number.isFinite(rawRefs) ? rawRefs : 1) - 1;
      if (remaining <= 0) {
        style.parentNode.removeChild(style);
      } else {
        style.setAttribute('data-sa-refs', String(remaining));
      }
    } catch (error) {
      warn('style cleanup failed', error);
    }
  };
}

export const name = PLUGIN_ID;
export const inject = ['slots'];

/**
 * Cordis client entry. Every side effect is an effect owned by the plugin
 * context: removing/disabling the plugin reverses the style tag, runtime
 * controller, observers/timers, theme bridge, locale listener and both slots.
 */
export function apply(ctx) {
  if (!ctx) return;
  const doc = typeof document !== 'undefined' ? document : null;
  const React = require('react');
  const i18n = createI18n(ctx);
  const runtime = createRuntime(ctx, i18n, core);
  const components = createSettingsComponents({ React, i18n, runtime });

  // 1) CSS <style data-plugin="dsh-plugin-seasonal-accents">
  ctx.effect(() => acquireStyle(), 'seasonal-accents: styles');

  // 2) Runtime: Composer adapter + viewport fallback + theme bridge.
  ctx.effect(() => runtime.start(), 'seasonal-accents: runtime');

  // 3) Optional host locale events. The locale service itself is read lazily.
  if (typeof ctx.on === 'function') {
    try {
      ctx.effect(() => {
        const off = ctx.on('locale/change', () => {
          try { i18n.refresh(ctx); } catch (error) { warn('locale refresh', error); }
        });
        return () => { if (typeof off === 'function') off(); };
      }, 'seasonal-accents: locale');
    } catch (error) {
      warn('locale listener registration', error);
    }
  }

  // The host locale plugin (and its <html lang> sync) may finish booting after
  // this client entry runs. Re-read the locale on the next macrotasks so the
  // first label/render does not stay stuck on the document's initial lang.
  ctx.effect(() => {
    let cancelled = false;
    const timers = [0, 120, 500, 1500].map((delay) => setTimeout(() => {
      if (cancelled) return;
      try { i18n.refresh(ctx); } catch { /* locale is optional */ }
    }, delay));
    return () => {
      cancelled = true;
      timers.forEach((timer) => clearTimeout(timer));
    };
  }, 'seasonal-accents: locale boot sync');

  // 4) Settings section + matching navigation icon slot.
  let slots = ctx.slots || null;
  if (!slots && typeof ctx.get === 'function') {
    try { slots = ctx.get('slots'); } catch { /* optional */ }
  }
  if (slots && typeof slots.inject === 'function' && typeof slots.register === 'function') {
    ctx.effect(() => slots.inject('settings.section', () => slots.register({
      name: 'settings.section',
      id: 'seasonal-accents',
      order: 36,
      label: () => i18n.t('nav.label'),
    }, components.SettingsSection)), 'seasonal-accents: settings section');

    ctx.effect(() => slots.inject('settings.section.icon', () => slots.register({
      name: 'settings.section.icon',
      id: 'seasonal-accents',
      order: 36,
      label: () => i18n.t('nav.label'),
    }, components.SectionIcon)), 'seasonal-accents: settings icon');
  } else {
    warn('slots service unavailable; settings section was not registered', new Error('missing ctx.slots'));
  }
}

// The build strips the ESM `export` keywords and evaluates this file inside a
// private factory closure. Publish the real ModuleLoader exports explicitly.
module.exports.name = name;
module.exports.inject = inject;
module.exports.apply = apply;
module.exports.STORAGE_KEY = STORAGE_KEY;
module.exports.default = module.exports;
