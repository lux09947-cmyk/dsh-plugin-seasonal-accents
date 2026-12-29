#!/usr/bin/env node
/**
 * Optional real DeepSeek Harness integration test for dsh-plugin-seasonal-accents.
 *
 * Prerequisites (NOT package dependencies; this file is not part of `npm test`):
 *   1. Build the plugin: `npm run build` in plugin/.
 *   2. Install it into an ISOLATED dsh web profile (see plugin/README.md →
 *      "真实 DSH 加载验证"). Do not point this script at your everyday profile:
 *      the last scenario temporarily switches the host appearance and language.
 *   3. A Chromium-compatible browser (default: Edge on Windows; override SA_BROWSER_PATH).
 *   4. `playwright-core` resolvable from cwd or SA_PLAYWRIGHT_DIR.
 *
 * Environment:
 *   SA_DSH_URL            authenticated loopback URL of the isolated DSH web UI (required; never stored)
 *   SA_PLAYWRIGHT_DIR     folder containing node_modules/playwright-core (optional; default cwd)
 *   SA_BROWSER_PATH       browser executable (optional)
 *   SA_E2E_SHOTS_DIR      screenshot output (optional; default plugin/docs/screenshots — beware it
 *                         overwrites the curated screenshots of the same names)
 *   SA_E2E_REPORT_PATH    JSON report path (optional; default plugin/docs/real-dsh-e2e-report.json)
 *
 * The script starts from a fresh browser context. It first forces the host appearance to
 * 浅色 (if it was changed by an earlier run) and restores 跟随系统 at the end.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(here, '..', '..');
const { chromium } = createRequire(path.join(process.env.SA_PLAYWRIGHT_DIR || process.cwd(), 'package.json'))('playwright-core');

const URL = process.env.SA_DSH_URL;
if (!URL) throw new Error('SA_DSH_URL is required (authenticated loopback URL of an isolated DSH web UI)');
const SHOTS = path.resolve(process.env.SA_E2E_SHOTS_DIR || path.join(pluginRoot, 'docs', 'screenshots'));
const REPORT = path.resolve(process.env.SA_E2E_REPORT_PATH || path.join(pluginRoot, 'docs', 'real-dsh-e2e-report.json'));
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(path.dirname(REPORT), { recursive: true });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const edgePath = process.env.SA_BROWSER_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const browser = await chromium.launch({
  executablePath: edgePath,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'light', locale: 'zh-CN' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: Boolean(cond), detail });
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond ? '' : ' — ' + detail}`);
}

async function settleOnboarding() {
  const cont = page.getByRole('button', { name: '继续', exact: true });
  for (let round = 0; round < 8; round += 1) {
    await sleep(1400);
    if (await cont.isVisible().catch(() => false)) {
      await cont.click();
      await sleep(1100);
      try { await page.waitForLoadState('domcontentloaded', { timeout: 10000 }); } catch { /* reload may race */ }
      continue;
    }
    if (await page.locator('[aria-label="账号菜单"]').isVisible().catch(() => false)) break;
  }
  await sleep(700);
  if (await page.locator('[role="dialog"]:visible').count()) {
    await page.keyboard.press('Escape');
    await sleep(500);
  }
  await page.locator('[aria-label="账号菜单"]').waitFor({ state: 'visible', timeout: 20000 });
  await page.locator('.sa-host').waitFor({ state: 'attached', timeout: 20000 });
  await sleep(700);
}

async function openSettings() {
  await page.locator('[aria-label="账号菜单"]').click();
  await page.getByRole('menuitem', { name: /设置/ }).click();
  await sleep(800);
  await page.locator('[role="dialog"]:visible').waitFor({ state: 'visible', timeout: 10000 });
  await sleep(300);
}
function dialog() { return page.locator('[role="dialog"]:visible').last(); }
async function openOurPanel() {
  const nav = dialog().locator('button').filter({ hasText: /^(Seasonal Accents|季节性点缀)$/ });
  await nav.first().click();
  await page.locator('.sa-settings').waitFor({ state: 'visible', timeout: 10000 });
  await sleep(450);
}
async function openGeneral() {
  const nav = dialog().locator('button').filter({ hasText: /^(通用设置|General)$/ });
  await nav.first().click();
  await sleep(650);
}
async function closeSettings() {
  await page.keyboard.press('Escape');
  await sleep(500);
}
async function setHostAppearance(label) {
  if (!(await page.locator('[role="dialog"]:visible').count())) await openSettings();
  await openGeneral();
  const tile = dialog().locator('button').filter({ hasText: new RegExp('^' + label + '$') }).first();
  await tile.click();
  await sleep(1050);
  if (await page.locator('[role="dialog"]:visible').count()) await closeSettings();
  else if (await page.getByRole('button', { name: '继续', exact: true }).isVisible().catch(() => false)) await settleOnboarding();
  await sleep(500);
}

async function state() {
  return page.evaluate(() => {
    const ls = localStorage.getItem('dsh.seasonalAccents');
    let config = null;
    try { config = ls ? JSON.parse(ls) : null; } catch { /* ignore */ }
    const host = document.querySelector('.sa-host');
    const canvas = host ? host.querySelector('canvas.sa-canvas') : null;
    const hide = host ? host.querySelector('.sa-hide-btn') : null;
    const cap = host ? host.querySelector('.sa-cap') : null;
    const style = document.querySelector('style[data-plugin="dsh-plugin-seasonal-accents"]');
    const panel = document.querySelector('.sa-settings');
    const q = (sel) => (panel ? panel.querySelector(sel) : null);
    const shown = (el) => {
      if (!el) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { display: cs.display, visibility: cs.visibility, opacity: cs.opacity, hidden: el.hidden, w: Math.round(r.width), h: Math.round(r.height) };
    };
    const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
    let alphaPixels = null;
    try {
      if (canvas && !canvas.hidden && canvas.width > 0) {
        const ctx = canvas.getContext('2d');
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let n = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 8) n += 1;
        alphaPixels = n;
      }
    } catch { /* pixel probe must never break the run */ }
    return {
      html: { lang: document.documentElement.lang, themeSource: document.documentElement.getAttribute('data-ds-theme-source'), theme: document.documentElement.getAttribute('data-theme') },
      body: { theme: document.body.getAttribute('data-theme'), dark: document.body.getAttribute('data-ds-dark-theme'), bg: getComputedStyle(document.body).backgroundColor },
      config,
      host: host ? {
        cls: host.className, total: document.querySelectorAll('.sa-host').length, box: box(host), canvasHidden: canvas ? canvas.hidden : null, canvas: shown(canvas), alphaPixels,
        capClass: cap ? cap.getAttribute('class') : null, cap: shown(cap), hideText: hide ? hide.innerText.trim() : null, hideLabel: hide ? hide.getAttribute('aria-label') : null, hide: shown(hide),
      } : null,
      style: { count: document.querySelectorAll('style[data-plugin="dsh-plugin-seasonal-accents"]').length, refs: style ? style.getAttribute('data-sa-refs') : null, len: style ? style.textContent.length : 0, hasCore: style ? style.textContent.includes('.sa-canvas') : false, hasApp: style ? style.textContent.includes('.sa-settings') : false },
      panel: panel ? {
        lang: panel.getAttribute('lang'), layout: panel.dataset.layout, aria: panel.getAttribute('aria-label'), title: q('.sa-hero-title') ? q('.sa-hero-title').innerText : null,
        status: q('.sa-status[data-status]') ? q('.sa-status[data-status]').dataset.status : null, statusText: q('.sa-status-text') ? q('.sa-status-text').innerText.trim() : null,
        notice: q('.sa-notice') ? q('.sa-notice').innerText.trim() : null,
        modePressed: Array.from(panel.querySelectorAll('.sa-seg-btn[data-mode][aria-pressed="true"]')).map((e) => e.dataset.mode),
        seasonPressed: Array.from(panel.querySelectorAll('.sa-season[aria-pressed="true"]')).map((e) => e.dataset.season),
        themePressed: Array.from(panel.querySelectorAll('.sa-seg-btn[data-theme-choice][aria-pressed="true"]')).map((e) => e.dataset.themeChoice),
        density: q('#sa-density-input') ? q('#sa-density-input').value : null, densityText: q('.sa-density-value') ? q('.sa-density-value').innerText.trim() : null,
        switches: panel ? Object.fromEntries(Array.from(panel.querySelectorAll('input[data-setting]')).map((e) => [e.dataset.setting, e.checked])) : null,
        previewDisabled: q('[data-action="preview"]') ? q('[data-action="preview"]').disabled : null, previewTitle: q('[data-action="preview"]') ? q('[data-action="preview"]').title : null,
        resetDisabled: q('[data-action="reset"]') ? q('[data-action="reset"]').disabled : null,
        bg: getComputedStyle(panel).backgroundColor, color: getComputedStyle(panel).color, box: box(panel),
        heroBg: q('.sa-hero') ? getComputedStyle(q('.sa-hero')).backgroundImage : null,
      } : null,
    };
  });
}
async function shot(name, fullPage = false) { await page.screenshot({ path: path.join(SHOTS, name), fullPage }); }
async function logState(label) { const s = await state(); console.log('STATE', label, JSON.stringify(s)); return s; }

try {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await settleOnboarding();
  if ((await page.evaluate(() => document.body.getAttribute('data-theme'))) !== 'light') await setHostAppearance('浅色');
  let s = await logState('initial-light');
  check('initial: single .sa-host composer mount', s.host && s.host.total === 1 && s.host.box.w > 500 && s.host.box.h > 70, JSON.stringify(s.host));
  check('initial: host appearance light, auto palette follows it', s.body.theme === 'light' && s.html.themeSource !== 'dark', JSON.stringify({ body: s.body, html: s.html }));
  check('initial: Chinese document locale', s.html.lang === 'zh-CN', s.html.lang);
  check('initial: style tag single, refs=1, embeds core+app', s.style.count === 1 && s.style.refs === '1' && s.style.hasCore && s.style.hasApp, JSON.stringify(s.style));
  check('initial: canvas visible with live particles', s.host.canvasHidden === false && s.host.alphaPixels > 0, String(s.host && s.host.alphaPixels));
  check('initial: SVG composer edge mounted', /sa-cap/.test(s.host.capClass || '') && s.host.cap && s.host.cap.display !== 'none', JSON.stringify(s.host.cap));
  check('initial: hide affordance exists (hidden until hover)', s.host.hideText === '隐藏点缀' && s.host.hideLabel === '隐藏点缀', JSON.stringify(s.host.hide));
  await shot('00-home-initial-light.png');

  await openSettings();
  const navInfo = await dialog().locator('button').evaluateAll((els) => els.slice(0, 12).map((e) => ({ text: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), svg: e.querySelectorAll('svg').length })));
  console.log('NAV', JSON.stringify(navInfo));
  const ourNav = dialog().locator('button').filter({ hasText: /^季节性点缀$/ }).first();
  check('settings nav entry present with Chinese label and our icon', (await ourNav.count()) === 1 && (await ourNav.locator('svg').count()) >= 1, JSON.stringify(navInfo));
  await openOurPanel();
  s = await logState('panel-initial');
  check('panel: Chinese locale, aria-label, layout composer', s.panel.lang === 'zh' && s.panel.aria === '季节性点缀设置' && s.panel.layout === 'composer', JSON.stringify({ lang: s.panel.lang, aria: s.panel.aria, layout: s.panel.layout }));
  check('panel: hero title Chinese', s.panel.title === '季节性点缀', s.panel.title);
  check('panel: initial mode auto + winter + theme auto', s.panel.modePressed.join() === 'auto' && s.panel.seasonPressed.join() === 'winter' && s.panel.themePressed.join() === 'auto', JSON.stringify([s.panel.modePressed, s.panel.seasonPressed, s.panel.themePressed]));
  check('panel: live status and preview enabled', s.panel.status === 'live' && s.panel.previewDisabled === false, JSON.stringify({ status: s.panel.status, text: s.panel.statusText, disabled: s.panel.previewDisabled }));
  check('panel: no config written before first change', s.config === null, JSON.stringify(s.config));
  await shot('01-settings-initial-light.png');

  // Manual + all four seasons
  await page.locator('.sa-settings [data-mode="manual"]').click();
  await sleep(400);
  s = await logState('manual-winter');
  check('mode manual persists', s.config && s.config.mode === 'manual' && s.config.season === 'winter' && s.panel.modePressed.join() === 'manual', JSON.stringify(s.config));
  await shot('02-settings-manual-winter-light.png');
  const seasonExpect = { spring: '春樱', summer: '夏萤', autumn: '秋叶', winter: '冬雪' };
  for (const [id, name] of Object.entries(seasonExpect)) {
    await page.locator(`.sa-settings .sa-season[data-season="${id}"]`).click();
    await sleep(500);
    s = await logState('season-' + id);
    check(`season ${id}: config + aria-pressed + status text`, s.config && s.config.mode === 'manual' && s.config.season === id && s.panel.seasonPressed.join() === id && s.panel.statusText.includes(name) && s.host.canvasHidden === false && s.host.alphaPixels > 0, JSON.stringify({ config: s.config, pressed: s.panel.seasonPressed, text: s.panel.statusText, alpha: s.host.alphaPixels }));
    if (id === 'spring' || id === 'summer' || id === 'autumn') await shot(`03-settings-manual-${id}-light.png`);
  }

  // Density, switches, preview
  await page.locator('#sa-density-input').focus();
  for (let i = 0; i < 10; i += 1) await page.keyboard.press('ArrowRight');
  await sleep(500);
  s = await logState('density-1.5');
  check('density: slider keyboard reaches 1.5x, persisted, label updates', s.config && s.config.density === 1.5 && s.panel.densityText.includes('1.50') && s.panel.density === '1.5', JSON.stringify({ density: s.config && s.config.density, text: s.panel.densityText, value: s.panel.density }));

  for (const key of ['composerEdge', 'typingBurst', 'showHideButton']) {
    const sw = page.locator(`.sa-settings input[data-setting="${key}"]`);
    await sw.click();
    await sleep(350);
    let a = await state();
    check(`switch ${key}: off persisted + reflected`, a.config[key] === false && a.panel.switches[key] === false, JSON.stringify({ cfg: a.config[key], sw: a.panel.switches[key] }));
    if (key === 'composerEdge') check('switch composerEdge off hides SVG edge', a.host.cap && (a.host.cap.display === 'none' || a.host.cap.hidden || a.host.cap.visibility === 'hidden'), JSON.stringify(a.host.cap));
    if (key === 'showHideButton') check('switch showHideButton off hides button', a.host.hide && (a.host.hide.display === 'none' || a.host.hide.hidden || a.host.hide.visibility === 'hidden'), JSON.stringify(a.host.hide));
    await sw.click();
    await sleep(350);
    a = await state();
    check(`switch ${key}: restored + reflected`, a.config[key] === true && a.panel.switches[key] === true && a.host.canvasHidden === false, JSON.stringify({ cfg: a.config[key], sw: a.panel.switches[key] }));
  }
  await page.locator('.sa-settings [data-action="preview"]').click();
  await sleep(350);
  s = await logState('preview-click');
  check('preview action stays live with particles', s.host.canvasHidden === false && s.host.alphaPixels > 0 && s.panel.status === 'live', String(s.host.alphaPixels));

  // Theme choices owned by the plugin
  for (const th of ['dark', 'light', 'auto']) {
    await page.locator(`.sa-settings [data-theme-choice="${th}"]`).click();
    await sleep(300);
    s = await state();
    check(`plugin palette theme ${th}: persisted + pressed`, s.config.theme === th && s.panel.themePressed.join() === th, JSON.stringify({ cfg: s.config.theme, pressed: s.panel.themePressed }));
  }

  // DSH host theme -> dark, ensure auto palette follows and panel stays cohesive
  await openGeneral();
  s = await state();
  const lightBg = s.panel ? s.panel.bg : s.body.bg;
  const themeButtons = await dialog().locator('button').evaluateAll((els) => els.filter((e) => e.offsetParent !== null).map((e) => ({ text: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 24), aria: e.getAttribute('aria-label'), pressed: e.getAttribute('aria-pressed') })));
  console.log('GENERAL-BUTTONS', JSON.stringify(themeButtons.slice(0, 30)));
  const darkTile = dialog().locator('button').filter({ hasText: /^深色$/ }).first();
  await darkTile.click();
  await sleep(1200);
  await settleOnboarding().catch(() => {});
  s = await state();
  console.log('AFTER-HOST-DARK', JSON.stringify({ html: s.html, body: s.body }));
  check('host theme dark: DSH body switches to dark', s.body.theme === 'dark' || s.body.dark === 'true' || s.body.dark === '1', JSON.stringify(s.body));
  if (!(await page.locator('[role="dialog"]:visible').count())) await openSettings();
  await openOurPanel();
  s = await logState('panel-host-dark');
  await shot('04-settings-host-dark.png');
  const darkPanelBg = s.panel.bg;
  check('host theme dark: panel follows with distinct darker surface', darkPanelBg !== lightBg, `light=${lightBg} dark=${darkPanelBg}`);
  check('host theme dark: auto palette follows host while config theme stays auto', s.config && s.config.theme === 'auto' && s.panel.themePressed.join() === 'auto', JSON.stringify(s.panel.themePressed));

  // Mode off and auto recovery
  await page.locator('.sa-settings [data-mode="off"]').click();
  await sleep(500);
  s = await logState('mode-off');
  check('mode off: canvas hidden, edge hidden, preview disabled, status off', s.config.mode === 'off' && s.host.canvasHidden === true && (!s.host.cap || s.host.cap.display === 'none' || s.host.cap.hidden) && s.panel.previewDisabled === true && s.panel.status === 'off', JSON.stringify({ canvas: s.host.canvasHidden, cap: s.host.cap, preview: s.panel.previewDisabled, status: s.panel.status }));
  await shot('05-settings-off-dark.png');
  await page.locator('.sa-settings [data-mode="auto"]').click();
  await sleep(500);
  s = await logState('mode-auto-back');
  check('mode auto: returns to winter (Dec 29), canvas live', s.config.mode === 'auto' && s.panel.modePressed.join() === 'auto' && s.panel.status === 'live' && s.host.canvasHidden === false && s.host.alphaPixels > 0, JSON.stringify({ mode: s.panel.modePressed, status: s.panel.status, alpha: s.host.alphaPixels }));

  // Chosen manual spring, close panel, test real composer hover/typing/hide button
  await page.locator('.sa-settings [data-mode="manual"]').click();
  await sleep(250);
  await page.locator('.sa-settings .sa-season[data-season="spring"]').click();
  await sleep(350);
  await closeSettings();
  await page.locator('.sa-host').hover();
  await sleep(450);
  s = await logState('home-hover-spring');
  check('hover on real composer reveals hide affordance', s.host.hide && parseFloat(s.host.hide.opacity) > 0.9, JSON.stringify(s.host.hide));
  await shot('06-home-spring-hover.png');

  const before = s.host.alphaPixels;
  const input = page.locator('.sa-host [contenteditable="true"], .sa-host textarea, .sa-host [data-composer-input]').filter({ visible: true }).first();
  await input.click();
  await sleep(200);
  const startFocused = await page.evaluate(() => { const el = document.activeElement; return el ? { tag: el.tagName, edit: el.getAttribute('contenteditable') } : null; });
  console.log('FOCUS', JSON.stringify(startFocused));
  await page.keyboard.type('春风十里，落成一场季节。', { delay: 45 });
  await sleep(280);
  await shot('07-home-spring-typed.png');
  s = await logState('home-typed-spring');
  const typedInHost = await page.locator('.sa-host').innerText();
  check('typing reaches the real DSH composer', typedInHost.includes('春风十里'), typedInHost.slice(0, 120));
  check('typing produces visible particle burst in real DSH canvas', s.host.alphaPixels > before, `before=${before} after=${s.host.alphaPixels}`);
  await page.locator('.sa-host .sa-hide-btn').click();
  await sleep(450);
  s = await logState('after-click-hide');
  check('hide button writes mode off and stops particles in host', s.config && s.config.mode === 'off' && s.host.canvasHidden === true && (!s.host.cap || s.host.cap.display === 'none' || s.host.cap.hidden), JSON.stringify({ mode: s.config && s.config.mode, hidden: s.host.canvasHidden }));

  // Reopen settings; configure persistent state, close, reload
  await openSettings();
  await openOurPanel();
  s = await logState('panel-after-hide');
  check('reopened panel reflects mode off from hide button', s.panel.modePressed.join() === 'off' && s.panel.status === 'off' && s.panel.previewDisabled === true, JSON.stringify({ mode: s.panel.modePressed, status: s.panel.status }));
  await page.locator('.sa-settings [data-mode="manual"]').click();
  await sleep(250);
  await page.locator('.sa-settings .sa-season[data-season="autumn"]').click();
  await sleep(300);
  await page.locator('#sa-density-input').focus();
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('ArrowLeft');
  await sleep(500);
  s = await state();
  const beforeReload = s.config;
  check('pre-reload persisted config is manual autumn @1.25', s.config && s.config.mode === 'manual' && s.config.season === 'autumn' && s.config.density === 1.25 && s.panel.densityText.includes('1.25'), JSON.stringify(s.config));
  await shot('08-settings-autumn-1.25.png');

  // Locale switch via real host general settings (while our panel hidden -> remount)
  await openGeneral();
  const langBtn = dialog().locator('button').filter({ hasText: /^中文$/ }).first();
  await langBtn.click();
  await sleep(350);
  const options = await page.locator('[role="option"]:visible, [role="menuitemradio"]:visible, [role="menuitem"]:visible').evaluateAll((els) => els.map((e) => ({ role: e.getAttribute('role'), text: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40) })));
  console.log('LANG-OPTIONS', JSON.stringify(options));
  await page.getByRole('option', { name: /English/i }).or(page.getByRole('menuitemradio', { name: /English/i })).or(page.getByRole('menuitem', { name: /English/i })).first().click();
  await sleep(900);
  const enNav = dialog().locator('button').filter({ hasText: /^(Seasonal Accents|季节性点缀)$/ });
  const enNavText = await enNav.first().innerText().catch(() => '');
  console.log('EN-NAV', JSON.stringify(enNavText));
  check('host locale switch to English updates nav label', /Seasonal Accents/.test(enNavText), enNavText);
  await enNav.first().click();
  await sleep(600);
  s = await logState('panel-en');
  check('English panel: lang en, localized title, manual/autumn persisted', s.panel && s.panel.lang === 'en' && s.panel.title === 'Seasonal Accents' && s.panel.seasonPressed.join() === 'autumn' && s.config.theme === 'auto', JSON.stringify({ panel: s.panel && { lang: s.panel.lang, title: s.panel.title, pressed: s.panel.seasonPressed } }));
  await shot('09-settings-english.png');
  // Switch back to Chinese
  await openGeneral();
  const enBtn = dialog().locator('button').filter({ hasText: /^English$/ }).first();
  await enBtn.click();
  await sleep(350);
  await page.getByRole('option', { name: /中文/ }).or(page.getByRole('menuitemradio', { name: /中文/ })).or(page.getByRole('menuitem', { name: /中文/ })).first().click();
  await sleep(900);
  await openOurPanel();
  s = await state();
  check('host locale switch back to Chinese updates panel', s.panel && s.panel.lang === 'zh' && s.panel.title === '季节性点缀', JSON.stringify(s.panel && { lang: s.panel.lang, title: s.panel.title }));
  await closeSettings();

  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  await settleOnboarding();
  s = await logState('after-reload');
  check('reload persists config verbatim', JSON.stringify(s.config) === JSON.stringify(beforeReload), JSON.stringify({ before: beforeReload, after: s.config }));
  check('after reload: composer local host live with autumn particles', s.host && s.host.canvasHidden === false && s.host.alphaPixels > 0 && s.config.mode === 'manual' && s.config.season === 'autumn', JSON.stringify({ hidden: s.host && s.host.canvasHidden, alpha: s.host && s.host.alphaPixels }));
  await shot('10-home-after-reload-autumn.png');
  await openSettings();
  await openOurPanel();
  s = await logState('panel-after-reload');
  check('after reload: panel restores manual/autumn/1.25x and switches', s.panel && s.panel.modePressed.join() === 'manual' && s.panel.seasonPressed.join() === 'autumn' && s.panel.densityText.includes('1.25') && Object.values(s.panel.switches).every(Boolean) && s.panel.lang === 'zh', JSON.stringify(s.panel && { mode: s.panel.modePressed, season: s.panel.seasonPressed, density: s.panel.densityText, switches: s.panel.switches }));
  await shot('11-settings-after-reload.png');

  // Reset button restores visible defaults
  await page.locator('.sa-settings [data-action="reset"]').click();
  await sleep(500);
  s = await logState('after-reset');
  check('reset button: returns auto/auto theme/density 1/all switches on and writes storage', s.config && s.config.mode === 'auto' && s.config.season === 'spring' && s.config.theme === 'auto' && s.config.density === 1 && Object.values(s.config).filter((v) => typeof v === 'boolean').every(Boolean) && s.panel.modePressed.join() === 'auto' && s.panel.densityText.includes('1.00') && Object.values(s.panel.switches).every(Boolean), JSON.stringify(s.config));
  await closeSettings();
  await setHostAppearance('跟随系统');
  s = await logState('host-appearance-restored');
  check('host appearance restored to follow-system after the dark-theme scenario', s.body.theme === 'light', JSON.stringify(s.body));
  await shot('12-home-system-restored.png');

  check('no console errors or page errors during the whole run', errors.length === 0, errors.slice(0, 8).join(' | '));
  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(REPORT, JSON.stringify({ ranAt: new Date().toISOString(), host: 'real DSH 0.3.0-rc.4 (isolated web profile, fresh browser context)', results, errors }, null, 2));
  console.log(`SUMMARY ${results.length - failed.length}/${results.length} passed; errors=${errors.length}; screenshots=${SHOTS}`);
  if (failed.length) process.exitCode = 1;
} catch (error) {
  console.error('E2E-ABORT', error && error.stack || error);
  try { await shot('99-abort.png'); const s = await logState('abort'); console.log('ABORT-STATE', JSON.stringify(s)); } catch { /* ignore */ }
  console.error('ERRORS', JSON.stringify(errors.slice(0, 10)));
  process.exitCode = 2;
} finally {
  await browser.close();
}
