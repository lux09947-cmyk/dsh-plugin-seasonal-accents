#!/usr/bin/env node
/**
 * Zero-dependency static validation for dsh-plugin-seasonal-accents.
 * Exits non-zero with a readable list of failures. This is intentionally
 * stricter than a JSON parse: it checks the real host manifest contract,
 * patch syntax, locale parity, SVG hygiene, .sa- prefixing and bundle shape.
 */
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginDir = path.resolve(scriptDir, '..');
const rootDir = path.resolve(pluginDir, '..');
const PLUGIN_ID = 'dsh-plugin-seasonal-accents';
const failures = [];
let checks = 0;

function check(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

async function exists(target) {
  try { await stat(target); return true; } catch { return false; }
}

async function read(file) {
  return readFile(path.join(pluginDir, file), 'utf8');
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/**
 * Walk CSS blocks without a parser dependency. Recurses into conditional
 * at-rules (@media/@supports/...) and returns every ordinary selector block.
 */
function collectCss(css) {
  const source = stripCssComments(css);
  const selectors = [];
  const unsupportedAtRules = [];
  const imports = [];

  function scan(text) {
    let i = 0;
    let prelude = '';
    while (i < text.length) {
      const ch = text[i];
      if (ch === '"' || ch === "'") {
        const quote = ch;
        let j = i + 1;
        while (j < text.length) {
          if (text[j] === '\\') { j += 2; continue; }
          if (text[j] === quote) { j += 1; break; }
          j += 1;
        }
        prelude += text.slice(i, j);
        i = j;
        continue;
      }
      if (ch === '{') {
        const head = prelude.trim();
        prelude = '';
        let depth = 1;
        let j = i + 1;
        while (j < text.length && depth > 0) {
          if (text[j] === '"' || text[j] === "'") {
            const quote = text[j];
            j += 1;
            while (j < text.length) {
              if (text[j] === '\\') { j += 2; continue; }
              if (text[j] === quote) { j += 1; break; }
              j += 1;
            }
            continue;
          }
          if (text[j] === '{') depth += 1;
          else if (text[j] === '}') depth -= 1;
          j += 1;
        }
        const body = text.slice(i + 1, Math.max(i + 1, j - 1));
        if (head.startsWith('@')) {
          const name = (head.match(/^@([\w-]+)/) || [])[1] || '';
          if (['media', 'supports', 'layer', 'container', 'document'].includes(name)) {
            scan(body);
          } else if (name === 'import') {
            imports.push(head);
          } else {
            unsupportedAtRules.push(head);
          }
        } else if (head) {
          selectors.push(head);
        }
        i = j;
        continue;
      }
      if (ch === ';') {
        const statement = prelude.trim();
        if (/^@import\b/i.test(statement)) imports.push(statement);
        prelude = '';
        i += 1;
        continue;
      }
      prelude += ch;
      i += 1;
    }
  }

  scan(source);
  return { selectors, unsupportedAtRules, imports };
}

function splitSelectorList(selector) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const ch of selector) {
    if (ch === '(' || ch === '[') depth += 1;
    if (ch === ')' || ch === ']') depth -= 1;
    if (ch === ',' && depth === 0) { parts.push(current.trim()); current = ''; continue; }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function auditScopedCss(label, css) {
  const { selectors, unsupportedAtRules, imports } = collectCss(css);
  check(selectors.length > 0, `${label}: no CSS selector blocks found`);
  check(imports.length === 0, `${label}: external CSS @import is forbidden (${imports.join('; ')})`);
  check(unsupportedAtRules.length === 0, `${label}: unexpected at-rules (${unsupportedAtRules.map((s) => s.split(/\s/)[0]).join(', ')})`);
  const offenders = [];
  for (const selector of selectors) {
    for (const part of splitSelectorList(selector)) {
      if (!part.startsWith('.sa-')) offenders.push(part);
    }
  }
  check(offenders.length === 0, `${label}: selectors without .sa- prefix: ${offenders.slice(0, 8).join(' || ')}`);
  check(!/url\(\s*['"]?(?:https?:)?\/\//i.test(css), `${label}: external url() reference is forbidden`);
  check(!/@keyframes\b/i.test(stripCssComments(css)), `${label}: keyframes are not expected in this plugin`);
  return selectors.length;
}

async function main() {
  // 1) Manifest -----------------------------------------------------------
  const pkg = JSON.parse(await read('package.json'));
  check(pkg.name === PLUGIN_ID, 'package.json name mismatch');
  check(pkg.version === '0.1.0', 'package.json version should be 0.1.0');
  check(pkg.type === 'module', 'package.json must be ESM (type: module)');
  check(pkg.dependencies === undefined || Object.keys(pkg.dependencies).length === 0, 'runtime dependencies must be empty');
  check(pkg.dsh && pkg.dsh.manifestVersion === 1, 'dsh.manifestVersion must be 1');
  check(pkg.dsh.client && pkg.dsh.client.platform === 'web', 'dsh.client.platform must be web');
  check(pkg.dsh.client.immediately === true, 'dsh.client.immediately should be true so decorations mount after reload');
  check(Array.isArray(pkg.dsh.client.inject)
    && pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-slots')
    && pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings'), 'dsh.client.inject must name ui-slots and ui-settings');
  check(pkg.dsh.bundle && pkg.dsh.bundle.patch === './cordis.patch.yml', 'dsh.bundle.patch must point to ./cordis.patch.yml');
  check(pkg.engines && pkg.engines.node === '>=20', 'engines.node must be >=20');
  check(typeof pkg.engines.dsh === 'string' && pkg.engines.dsh.includes('0.3.0-rc.4') && pkg.engines.dsh.includes('<0.4.0'), 'engines.dsh must declare the 0.3.0-rc.4 to <0.4.0 range');
  for (const [name, range] of Object.entries(pkg.peerDependencies || {})) {
    check(pkg.peerDependenciesMeta && pkg.peerDependenciesMeta[name] && pkg.peerDependenciesMeta[name].optional === true, `peer ${name} must be optional`);
    check(typeof range === 'string' && range.length > 0, `peer ${name} needs a range`);
  }
  check(pkg.peerDependencies && pkg.peerDependencies.react, 'react peer dependency missing');
  const exportMap = pkg.exports || {};
  for (const key of ['.', './client', './cordis.patch.yml', './locale/*.json', './icon', './package.json']) {
    check(key in exportMap, `exports missing ${key}`);
  }
  for (const [key, value] of Object.entries(exportMap)) {
    const targets = typeof value === 'string' ? [value] : [value.default, value.import, value.require].filter(Boolean);
    for (const target of targets) {
      if (target.includes('*')) {
        const dir = path.join(pluginDir, path.dirname(target));
        check(await exists(dir), `exports ${key} target directory missing: ${target}`);
      } else {
        check(await exists(path.join(pluginDir, target)), `exports ${key} target missing: ${target}`);
      }
    }
  }
  for (const required of ['index.js', 'client.js', 'icon.svg', 'cordis.patch.yml', 'locale/zh.json', 'locale/en.json']) {
    check(pkg.files.includes(required) || required.startsWith('locale/'), `files list should ship ${required}`);
  }

  // 2) Host entry and patch ------------------------------------------------
  const indexModule = await import(pathToFileURL(path.join(pluginDir, 'index.js')).href);
  check(indexModule.name === PLUGIN_ID, 'index.js name export mismatch');
  check(Array.isArray(indexModule.inject) && indexModule.inject.length === 0, 'index.js should inject nothing');
  check(typeof indexModule.apply === 'function', 'index.js must export apply()');
  const patch = await read('cordis.patch.yml');
  check(/^-\s+insert:\s*$/m.test(patch), 'cordis.patch.yml needs a top-level "- insert:" entry');
  check(new RegExp(`-\\s+id:\\s*${PLUGIN_ID}\\s*\\n\\s+name:\\s*${PLUGIN_ID}`).test(patch), 'cordis.patch.yml must insert id/name matching the package');
  check(!/^\s*(?:replace|remove|update):/m.test(patch), 'cordis.patch.yml must only insert its own id');

  // 3) Locales and icon ----------------------------------------------------
  const zh = JSON.parse(await read('locale/zh.json'));
  const en = JSON.parse(await read('locale/en.json'));
  check(zh.meta && zh.meta.title && zh.meta.description, 'zh locale meta.title/description missing');
  check(en.meta && en.meta.title && en.meta.description, 'en locale meta.title/description missing');
  check(zh.meta.title !== en.meta.title, 'zh/en meta.title should be localized');
  check(zh.meta.description !== en.meta.description, 'zh/en meta.description should be localized');
  const icon = await read('icon.svg');
  check(/<svg[^>]*\bwidth="36"[^>]*\bheight="36"/.test(icon) && /viewBox="0 0 36 36"/.test(icon), 'icon.svg must be a 36x36 viewBox="0 0 36 36" icon');
  check(!/<script\b|<foreignObject\b|\bhref="https?:|\bon[a-z]+\s*=/i.test(icon), 'icon.svg must contain no scripts, foreignObject, event attrs or external links');
  check(!/<text\b/i.test(icon), 'icon.svg should not rely on font glyphs');

  // 4) Stylesheet scoping --------------------------------------------------
  const appCss = await read('src/app.css');
  const coreCss = await readFile(path.join(rootDir, 'dist', 'seasonal-accents.css'), 'utf8');
  const appSelectorCount = auditScopedCss('plugin/src/app.css', appCss);
  const coreSelectorCount = auditScopedCss('core seasonal-accents.css', coreCss);
  check(appSelectorCount >= 60, `app.css unexpectedly small (${appSelectorCount} selectors)`);
  for (const token of ['--dsw-alias-label-primary', '--dsw-alias-settings-card-fill', '--dsw-alias-brand-text', 'var(--sa-']) {
    check(appCss.includes(token), `app.css should consume DSH design tokens (${token})`);
  }
  check(/prefers-reduced-motion/.test(appCss), 'app.css should respect prefers-reduced-motion');
  check(/@media\s*\(max-width:\s*(\d+)px\)/.test(appCss), 'app.css should include responsive breakpoints');

  // 5) Client bundle -------------------------------------------------------
  const client = await read('client.js');
  check(client === (await readFile(path.join(pluginDir, 'client.js'), 'utf8')), 'client.js unreadable');
  check(client.includes('window.__ModuleLoader__.load({'), 'client.js must call window.__ModuleLoader__.load');
  check(client.includes(`id: "${PLUGIN_ID}"`), 'client.js module id must match package name');
  check(client.includes('factory: function seasonalAccentsFactory(require)'), 'client.js factory signature missing');
  check(!/__SA_CORE_CSS_JSON__|__SA_APP_CSS_JSON__/.test(client), 'client.js still contains unreplaced CSS placeholders');
  check(client.includes("data-plugin"), 'client.js must set data-plugin on its injected style');
  check(client.includes('data-sa-refs'), 'client.js must reference-count its style tag');
  for (const slot of ["'settings.section'", "'settings.section.icon'", 'order: 36', "id: 'seasonal-accents'", "require('react')"]) {
    check(client.includes(slot), `client.js missing expected registration token: ${slot}`);
  }
  check(!/^\s*(?:import|export)\b/m.test(client), 'client.js must not contain static ESM import/export statements');
  // Evaluate the real bundle in a minimal ModuleLoader host with NO document.
  // Factory evaluation must be inert; apply() is never invoked here.
  let loaded = null;
  const fakeReact = {
    createElement() { return null; },
    useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}]; },
    useEffect() {},
    useRef(value) { return { current: value }; },
    useMemo(factory) { return factory(); },
    useCallback(fn) { return fn; },
  };
  const sandbox = {
    window: { __ModuleLoader__: { load(entry) { loaded = entry; } } },
    console,
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(client, sandbox, { filename: 'client.js', timeout: 5000 });
  check(loaded && loaded.id === PLUGIN_ID, 'bundle did not register its module id with window.__ModuleLoader__.load');
  let clientExports = null;
  if (loaded && typeof loaded.factory === 'function') {
    try {
      clientExports = loaded.factory((name) => {
        if (name === 'react') return fakeReact;
        throw new Error('unexpected host module: ' + name);
      });
    } catch (error) {
      failures.push(`client factory failed to evaluate without a DOM: ${error && error.message}`);
    }
  }
  check(clientExports && clientExports.name === PLUGIN_ID, 'client exports.name mismatch');
  check(clientExports && Array.isArray(clientExports.inject) && clientExports.inject.includes('slots'), 'client exports.inject should include slots');
  check(clientExports && typeof clientExports.apply === 'function', 'client exports.apply missing');
  check(clientExports && clientExports.STORAGE_KEY === 'dsh.seasonalAccents', 'client STORAGE_KEY mismatch');

  // 6) Core regression artifacts exist (not modified by validation) --------
  for (const file of ['package.json', 'src/index.ts', 'dist/seasonal-accents.global.js', 'dist/seasonal-accents.esm.js', 'dist/seasonal-accents.css']) {
    check(await exists(path.join(rootDir, file)), `core artifact missing: ${file}`);
  }
  check(client.includes(JSON.stringify(coreCss)), 'client.js should embed the current core CSS verbatim');

  if (failures.length > 0) {
    console.error(`[validate] FAILED ${failures.length} check(s) out of ${checks}:`);
    for (const failure of failures) console.error('  - ' + failure);
    process.exit(1);
  }
  console.log(`[validate] OK — ${checks} static checks passed`);
  console.log(`[validate] CSS selectors: plugin=${appSelectorCount}, core=${coreSelectorCount}; client=${Buffer.byteLength(client)}B`);
  console.log('[validate] manifest / host entry / patch / locales / icon / CSS prefix / ModuleLoader bundle / hostless factory evaluation: PASS');
}

main().catch((error) => {
  console.error('[validate] crashed:', error);
  process.exit(1);
});
