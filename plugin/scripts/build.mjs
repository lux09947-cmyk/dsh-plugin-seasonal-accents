#!/usr/bin/env node
/**
 * Zero-dependency bundler for dsh-plugin-seasonal-accents.
 *
 * - Embeds the accepted core ESM bundle verbatim inside a private loadCore()
 *   closure (no window.SeasonalAccents global, no edits to ../src or ../dist).
 * - Prepends dist/seasonal-accents.css to plugin/src/app.css.
 * - Wraps the plugin in the exact window.__ModuleLoader__.load({id, factory})
 *   contract used by DeepSeek Harness web client modules.
 *
 * The authored app modules stay small ESM files for readability; this script
 * strips their local import/export statements and concatenates them inside the
 * factory closure. Only require('react') remains, provided by the DSH host.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginDir = path.resolve(scriptDir, '..');
const repoRoot = path.resolve(pluginDir, '..');
const pkg = JSON.parse(await readFile(path.join(pluginDir, 'package.json'), 'utf8'));
const PLUGIN_ID = pkg.name;
const APP_MODULES = ['i18n.js', 'runtime.js', 'settings-panel.js', 'factory.js'];

async function read(relativePath) {
  return readFile(path.join(pluginDir, relativePath), 'utf8');
}

function stripModuleSyntax(source, fileName) {
  const withoutImports = source.replace(/^import\s+[^\n]*?;\s*$/gm, '');
  if (/^\s*import\s+/m.test(withoutImports)) {
    throw new Error(`Unsupported multi-line import left in ${fileName}`);
  }
  return withoutImports.replace(/^export\s+/gm, '').trim();
}

function buildCoreLoader(esmSource) {
  const marker = '\nexport ';
  const exportIndex = esmSource.indexOf(marker);
  if (exportIndex < 0) throw new Error('Could not find ESM export boundary in core bundle');
  const preamble = esmSource.slice(0, exportIndex);
  if (!/const __api = __require\(['"]index['"]\);/.test(preamble)) {
    throw new Error('Core ESM preamble changed: __api entry not found');
  }
  // The preamble defines functions that reference window/document, but must
  // not depend on them while the factory closure is evaluated. That contract
  // is exercised by the hostless tests (factory evaluation with no DOM).
  return `function loadCore() {\n${preamble}\nreturn __api;\n}`;
}

const coreEsm = await readFile(path.join(repoRoot, 'dist', 'seasonal-accents.esm.js'), 'utf8');
const coreCss = await readFile(path.join(repoRoot, 'dist', 'seasonal-accents.css'), 'utf8');
const appCss = await read('src/app.css');

const coreLoader = buildCoreLoader(coreEsm);
const appChunks = [];
for (const fileName of APP_MODULES) {
  let source = stripModuleSyntax(await read(`src/${fileName}`), fileName);
  if (fileName === 'factory.js') {
    source = source
      .split('__SA_CORE_CSS_JSON__').join(JSON.stringify(coreCss))
      .split('__SA_APP_CSS_JSON__').join(JSON.stringify(appCss));
    if (source.includes('__SA_CORE_CSS_JSON__') || source.includes('__SA_APP_CSS_JSON__')) {
      throw new Error('CSS placeholder replacement failed in factory.js');
    }
  }
  appChunks.push(`/* ---- ${fileName} ---- */\n${source}`);
}

const factoryBody = [
  "'use strict';",
  'var module = { exports: {} };',
  'var exports = module.exports;',
  '',
  '/* Embedded accepted core (dist/seasonal-accents.esm.js preamble). */',
  coreLoader,
  'var core = loadCore();',
  '',
  appChunks.join('\n\n'),
  '',
  'return module.exports;',
].join('\n');

const banner = [
  '/*!',
  ` * ${PLUGIN_ID} v${pkg.version} — generated client bundle. DO NOT EDIT.`,
  ' * Built by plugin/scripts/build.mjs from:',
  ' *   - ../dist/seasonal-accents.esm.js (accepted core, embedded unchanged)',
  ' *   - ../dist/seasonal-accents.css   (accepted core styles)',
  ' *   - plugin/src/{i18n,runtime,settings-panel,factory}.js + app.css',
  ' * Runtime dependencies: none (the host provides require("react")).',
  ' */',
].join('\n');

const output = [
  banner,
  'window.__ModuleLoader__.load({',
  `  id: ${JSON.stringify(PLUGIN_ID)},`,
  '  factory: function seasonalAccentsFactory(require) {',
  factoryBody.split('\n').map((line) => (line ? `    ${line}` : '')).join('\n'),
  '  },',
  '});',
  '',
].join('\n');

const target = path.join(pluginDir, 'client.js');
await mkdir(pluginDir, { recursive: true });
await writeFile(target, output, 'utf8');

const sha256 = createHash('sha256').update(output).digest('hex');
console.log(`[build] ${path.relative(repoRoot, target)} ${Buffer.byteLength(output)} bytes sha256=${sha256}`);
console.log(`[build] embedded: core esm preamble ${Buffer.byteLength(coreEsm)}B, core css ${Buffer.byteLength(coreCss)}B, app css ${Buffer.byteLength(appCss)}B`);
