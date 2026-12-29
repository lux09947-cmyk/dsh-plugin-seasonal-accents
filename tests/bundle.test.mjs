// Packaging checks: bundles evaluate without a DOM, export the public surface, stay dependency-free.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = (name) => path.join(root, 'dist', name);

const PUBLIC_EXPORTS = [
  'BUILTIN_PRESETS',
  'BUILTIN_SEASON_IDS',
  'BURST_THROTTLE_MS',
  'DEFAULT_STORAGE_KEY',
  'DENSITY_MAX',
  'DENSITY_MIN',
  'MAX_BURST_PARTICLES',
  'createSeasonalAccents',
  'default',
].sort();

test('package.json declares zero runtime dependencies and points at built artifacts', async () => {
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'seasonal-accents');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.peerDependencies, undefined);
  assert.equal(pkg.optionalDependencies, undefined);
  assert.equal(pkg.main, './dist/seasonal-accents.esm.js');
  assert.equal(pkg.types, './dist/types/index.d.ts');
  assert.equal(pkg.style, './dist/seasonal-accents.css');
  assert.equal(pkg.exports['.'].default, './dist/seasonal-accents.esm.js');
  assert.equal(pkg.exports['.'].style, './dist/seasonal-accents.css');
  assert.equal(pkg.exports['.'].types, './dist/types/index.d.ts');
  assert.equal(pkg.exports['./styles.css'], './dist/seasonal-accents.css');
  assert.ok(Array.isArray(pkg.files) && pkg.files.includes('dist'));

  for (const file of [
    'seasonal-accents.esm.js',
    'seasonal-accents.global.js',
    'seasonal-accents.css',
    'types/index.d.ts',
  ]) {
    const info = await stat(dist(file));
    assert.ok(info.size > 0, `${file} should be built`);
  }
});

test('ESM bundle has the full named export surface and default export', async () => {
  const mod = await import('../dist/seasonal-accents.esm.js');
  assert.deepEqual(Object.keys(mod).sort(), PUBLIC_EXPORTS);
  assert.equal(typeof mod.createSeasonalAccents, 'function');
  assert.equal(mod.default, mod.createSeasonalAccents);
  assert.deepEqual([...mod.BUILTIN_SEASON_IDS], ['spring', 'summer', 'autumn', 'winter']);
  assert.deepEqual(Object.keys(mod.BUILTIN_PRESETS), ['spring', 'summer', 'autumn', 'winter']);
  assert.equal(typeof mod.BURST_THROTTLE_MS, 'number');
  assert.equal(typeof mod.DEFAULT_STORAGE_KEY, 'string');
  assert.equal(typeof mod.DENSITY_MIN, 'number');
  assert.equal(typeof mod.DENSITY_MAX, 'number');
  assert.equal(typeof mod.MAX_BURST_PARTICLES, 'number');
  assert.equal(mod.MAX_BURST_PARTICLES, 60);
  assert.equal(mod.BURST_THROTTLE_MS, 120);
  assert.ok(mod.DENSITY_MIN < mod.DENSITY_MAX);
});

test('global IIFE bundle attaches window.SeasonalAccents and works without a DOM at load time', async () => {
  const code = await readFile(dist('seasonal-accents.global.js'), 'utf8');
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'seasonal-accents.global.js' });

  assert.ok(sandbox.SeasonalAccents, 'window.SeasonalAccents should exist');
  assert.deepEqual(Object.keys(sandbox.SeasonalAccents).sort(), PUBLIC_EXPORTS);
  assert.equal(typeof sandbox.SeasonalAccents.createSeasonalAccents, 'function');
  assert.equal(sandbox.SeasonalAccents.default, sandbox.SeasonalAccents.createSeasonalAccents);
  assert.deepEqual([...sandbox.SeasonalAccents.BUILTIN_SEASON_IDS], ['spring', 'summer', 'autumn', 'winter']);

  // No document: getConfig-style pure data is available, but creating needs the DOM.
  const create = sandbox.SeasonalAccents.createSeasonalAccents;
  assert.throws(() => create({ mode: 'manual' }), /requires a browser DOM environment/);
  assert.throws(() => create({ mode: 'manual', composerEl: {} }), /requires a browser DOM environment/);
});

test('ESM bundle imports cleanly in a DOM-less Node process', async () => {
  assert.equal(typeof globalThis.document, 'undefined');
  const mod = await import('../dist/seasonal-accents.esm.js');
  assert.throws(
    () => mod.createSeasonalAccents({ mode: 'manual', season: 'spring' }),
    /\[seasonal-accents\] createSeasonalAccents\(\) requires a browser DOM environment\./,
  );
});

test('distributed CSS keeps every selector under the .sa- prefix', async () => {
  const css = await readFile(dist('seasonal-accents.css'), 'utf8');
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  // Strip declaration blocks but keep at-rule preludes and selectors.
  const selectors = [];
  let prelude = '';
  for (const char of withoutComments) {
    if (char === '{') {
      selectors.push(prelude.trim());
      prelude = '';
    } else if (char === '}') {
      prelude = '';
    } else {
      prelude += char;
    }
  }
  const plainSelectors = selectors.filter((s) => !s.startsWith('@'));
  assert.ok(plainSelectors.length >= 10);
  for (const selector of plainSelectors) {
    for (const part of selector.split(',')) {
      const trimmed = part.trim();
      assert.ok(trimmed.startsWith('.sa-'), `selector must start with .sa-: ${trimmed}`);
    }
  }
  const classNames = [...withoutComments.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]);
  assert.ok(classNames.length >= 12);
  for (const name of classNames) {
    assert.ok(name.startsWith('sa-'), `class must use sa- prefix: .${name}`);
  }
  assert.ok(classNames.length >= new Set(classNames).size);
  for (const selector of plainSelectors) {
    assert.equal(selector.includes('#'), false, 'no id selectors in the stylesheet');
  }
});

test('full-screen stacking keeps the floating hide button one layer above the canvas', async () => {
  const css = await readFile(dist('seasonal-accents.css'), 'utf8');
  const canvasRule = /\.sa-canvas--viewport\s*\{([^}]*)\}/.exec(css);
  assert.ok(canvasRule, 'missing .sa-canvas--viewport rule');
  assert.match(canvasRule[1], /z-index:\s*var\(--sa-viewport-z,\s*2147482000\);/);

  const buttonRule = /\.sa-hide-btn--floating\s*\{([^}]*)\}/.exec(css);
  assert.ok(buttonRule, 'missing .sa-hide-btn--floating rule');
  assert.match(buttonRule[1], /z-index:\s*calc\(var\(--sa-viewport-z,\s*2147482000\)\s*\+\s*1\);/);
});
