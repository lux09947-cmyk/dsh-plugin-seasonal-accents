#!/usr/bin/env node
/**
 * seasonal-accents — zero-dependency build script.
 *
 * Uses Node's built-in TypeScript type stripper (`module.stripTypeScriptTypes`,
 * Node >= 22.13 / 23.2+) plus a tiny ESM-to-factory bundler. No npm packages are
 * needed to produce dist/.
 *
 * Outputs:
 *   dist/esm/*.js                      ES modules (one per source module)
 *   dist/seasonal-accents.esm.js       single-file ES module bundle
 *   dist/seasonal-accents.global.js    IIFE bundle -> window.SeasonalAccents
 *   dist/seasonal-accents.css          stylesheet copy
 *
 * Type declarations are emitted separately by `tsc` (`npm run build:types`).
 */

import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const srcDir = join(root, 'src');
const distDir = join(root, 'dist');
const esmDir = join(distDir, 'esm');

let stripTypeScriptTypes;
try {
  ({ stripTypeScriptTypes } = require('node:module'));
} catch {
  stripTypeScriptTypes = undefined;
}
if (typeof stripTypeScriptTypes !== 'function') {
  console.error(
    '[seasonal-accents] This build script needs `module.stripTypeScriptTypes` (Node >= 22.13 or >= 23.2).\n' +
      'Prebuilt bundles are available in dist/ — or upgrade Node and run `npm run build` again.',
  );
  process.exit(1);
}

const MODULES = ['presets', 'scheduler', 'renderer', 'composer-cap', 'index'];

function readVersion() {
  try {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    return typeof pkg.version === 'string' ? pkg.version : '0.1.0';
  } catch {
    return '0.1.0';
  }
}

function indent(text, pad) {
  return text
    .split('\n')
    .map((line) => (line.length > 0 ? pad + line : line))
    .join('\n');
}

function normalizeId(spec) {
  if (!spec.startsWith('.')) {
    throw new Error(`Non-relative import "${spec}" is not allowed (zero runtime dependencies).`);
  }
  return spec.replace(/^\.\//, '').replace(/\.(?:js|ts)$/, '');
}

function addJsExtension(spec) {
  if (/\.(?:js|mjs|css)$/.test(spec)) return spec;
  return `${spec}.js`;
}

/** Rewrite extensionless relative imports so the per-module dist/esm files run directly. */
function toEsm(code) {
  return code
    .replace(/(from\s*['"])(\.\/[^'"]+)(['"])/g, (_m, pre, spec, post) => `${pre}${addJsExtension(spec)}${post}`)
    .replace(/(import\s*['"])(\.\/[^'"]+)(['"])/g, (_m, pre, spec, post) => `${pre}${addJsExtension(spec)}${post}`);
}

function compileBindings(clause, requestExpr) {
  const trimmed = clause.trim();
  if (!trimmed) throw new Error('Empty import clause.');

  if (trimmed.startsWith('*')) {
    const match = trimmed.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
    if (!match) throw new Error(`Unsupported namespace import: ${trimmed}`);
    return `const ${match[1]} = ${requestExpr};`;
  }

  if (trimmed.startsWith('{')) {
    if (!trimmed.endsWith('}')) throw new Error(`Unsupported named import: ${trimmed}`);
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return '';
    const items = inner
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((item) => {
        if (/^[A-Za-z_$][\w$]*$/.test(item)) return item;
        const match = item.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
        if (!match) throw new Error(`Unsupported import binding: ${item}`);
        return `${match[1]}: ${match[2]}`;
      });
    return `const { ${items.join(', ')} } = ${requestExpr};`;
  }

  // Combined default + named/namespace import: `import Def, { a } from './x'`.
  if (trimmed.includes(',')) {
    const comma = trimmed.indexOf(',');
    const first = trimmed.slice(0, comma).trim();
    const rest = trimmed.slice(comma + 1).trim();
    return `${compileBindings(first, requestExpr)}\n${compileBindings(rest, requestExpr)}`;
  }

  if (/^[A-Za-z_$][\w$]*$/.test(trimmed)) {
    return `const { default: ${trimmed} } = ${requestExpr};`;
  }
  throw new Error(`Unsupported import clause: ${trimmed}`);
}

/**
 * Convert a stripped ES module into a CommonJS-like factory body.
 * Returns the transformed body plus the exported-name -> local-name mapping.
 */
function transformModule(source, name) {
  let code = source;
  const exportsMap = new Map();

  if (/^export\s+(?:\*|\{[^}]*\})\s+from\b/m.test(code)) {
    throw new Error(`[${name}] re-exports with "from" are not supported by this build script.`);
  }

  // Side-effect imports: import './x';
  code = code.replace(/^import\s+['"]([^'"]+)['"]\s*;?[ \t]*$/gm, (_match, spec) => {
    return `__require(${JSON.stringify(normalizeId(spec))});`;
  });

  // Named / default / namespace imports (may span multiple lines).
  code = code.replace(
    /^import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]\s*;?[ \t]*$/gm,
    (_match, clause, spec) => {
      const request = `__require(${JSON.stringify(normalizeId(spec))})`;
      return compileBindings(clause, request);
    },
  );

  // Collect exported declarations before removing the `export` keyword.
  const declarationPatterns = [
    /^export\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/gm,
    /^export\s+class\s+([A-Za-z_$][\w$]*)/gm,
    /^export\s+(?:const|let|var)\s+([A-Za-z_$][\w$]*)/gm,
  ];
  for (const pattern of declarationPatterns) {
    for (const match of code.matchAll(pattern)) {
      exportsMap.set(match[1], match[1]);
    }
  }
  code = code.replace(/^export\s+(?=(?:async\s+)?function\b|class\b|const\b|let\b|var\b)/gm, '');

  // Local export lists: export { a, b as c };
  code = code.replace(/^export\s*\{([^}]*)\}\s*;?[ \t]*$/gm, (_match, inner) => {
    for (const rawItem of inner.split(',')) {
      const item = rawItem.trim();
      if (!item) continue;
      const parts = item.split(/\s+as\s+/);
      const local = parts[0].trim();
      const exported = (parts[1] ?? local).trim();
      if (!/^[A-Za-z_$][\w$]*$/.test(local) || !/^[A-Za-z_$][\w$]*$/.test(exported)) {
        throw new Error(`[${name}] unsupported export list item: ${item}`);
      }
      exportsMap.set(exported, local);
    }
    return '';
  });

  // Default export: only `export default <expr>;` is used by this project.
  code = code.replace(/^export\s+default\s+([^;\n]+);[ \t]*$/gm, (_match, expression) => {
    exportsMap.set('default', '__sa_default__');
    return `const __sa_default__ = ${expression};`;
  });

  const leftover = code.match(/^\s*(?:import|export)\b.*$/m);
  if (leftover) {
    throw new Error(`[${name}] unsupported module syntax left after transform: ${leftover[0].trim()}`);
  }
  if (/__sa_default__/.test(source) && !source.includes('export default')) {
    throw new Error(`[${name}] reserved identifier __sa_default__ is used in source.`);
  }

  return { factoryBody: code, exports: [...exportsMap.entries()] };
}

function makeRuntime(built) {
  const factories = [];
  for (const [name, info] of built) {
    const returned = info.exports.map(([exported, local]) =>
      exported === local ? local : `${JSON.stringify(exported)}: ${local}`,
    );
    factories.push(
      `  ${JSON.stringify(name)}: function (__exports, __require) {\n${indent(info.factoryBody, '    ')}\n    return { ${returned.join(', ')} };\n  }`,
    );
  }

  return `const __modules = {\n${factories.join(',\n')}\n};
const __cache = Object.create(null);
function __require(id) {
  const cached = __cache[id];
  if (cached) return cached.exports;
  const factory = __modules[id];
  if (!factory) throw new Error('[seasonal-accents] unknown module: ' + id);
  const record = { exports: {} };
  __cache[id] = record;
  const returned = factory(record.exports, __require);
  if (returned && typeof returned === 'object') {
    for (const key of Object.keys(returned)) record.exports[key] = returned[key];
  }
  return record.exports;
}
`;
}

/* -------------------------------------------------------------------------- */
/* Build                                                                      */
/* -------------------------------------------------------------------------- */

const version = readVersion();
const banner = `/*! seasonal-accents v${version} | zero runtime dependencies | generated by scripts/build.mjs */\n`;

rmSync(esmDir, { recursive: true, force: true });
mkdirSync(esmDir, { recursive: true });

const built = new Map();
let indexExports = [];

for (const name of MODULES) {
  const sourcePath = join(srcDir, `${name}.ts`);
  const tsSource = readFileSync(sourcePath, 'utf8');
  const stripped = stripTypeScriptTypes(tsSource, {
    mode: 'strip',
    sourceUrl: sourcePath,
    sourceMap: false,
  });

  // Per-module ESM output.
  writeFileSync(join(esmDir, `${name}.js`), toEsm(stripped), 'utf8');

  // Bundled factory output.
  const { factoryBody, exports } = transformModule(stripped, name);
  built.set(name, { factoryBody, exports });
  if (name === 'index') indexExports = exports;
}

const runtime = makeRuntime(built);

// 1) Global (IIFE) bundle — loaded via a plain <script> tag, works from file://.
const globalBundle = `${banner}(function (global) {
  'use strict';
${indent(runtime, '  ')}
  const __api = __require('index');
  global.SeasonalAccents = __api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
`;
writeFileSync(join(distDir, 'seasonal-accents.global.js'), globalBundle, 'utf8');

// 2) Single-file ES module bundle.
const namedExports = indexExports.filter(([exported]) => exported !== 'default');
const esmLines = namedExports.map(
  ([exported]) => `export const ${exported} = __api[${JSON.stringify(exported)}];`,
);
const hasDefault = indexExports.some(([exported]) => exported === 'default');
if (hasDefault) esmLines.push('export default __api.default;');
const esmBundle = `${banner}${runtime}
const __api = __require('index');
${esmLines.join('\n')}
`;
writeFileSync(join(distDir, 'seasonal-accents.esm.js'), esmBundle, 'utf8');

// 3) Stylesheet.
copyFileSync(join(srcDir, 'styles.css'), join(distDir, 'seasonal-accents.css'));

const sizeOf = (file) => `${(readFileSync(join(distDir, file)).length / 1024).toFixed(1)} kB`;
console.log('[seasonal-accents] build complete:');
console.log(`  dist/seasonal-accents.global.js  ${sizeOf('seasonal-accents.global.js')}`);
console.log(`  dist/seasonal-accents.esm.js     ${sizeOf('seasonal-accents.esm.js')}`);
console.log(`  dist/seasonal-accents.css        ${sizeOf('seasonal-accents.css')}`);
console.log(`  dist/esm/*.js                    ${MODULES.length} modules`);
console.log(`  public exports: ${indexExports.map(([name]) => name).join(', ')}`);
