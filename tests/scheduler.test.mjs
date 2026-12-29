// Unit tests for the pure seasonal-accents logic (no DOM required).
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BUILTIN_PRESETS,
  BUILTIN_SEASON_IDS,
  PARTICLE_SHAPES,
  SHAPE_BASE,
} from '../dist/esm/presets.js';
import {
  DEFAULT_CONFIG,
  isValidCssColor,
  DEFAULT_STORAGE_KEY,
  DENSITY_MAX,
  DENSITY_MIN,
  MAX_DEFAULT_COUNT,
  cloneConfig,
  createInitialConfig,
  daysInMonth,
  findSeasonForDate,
  isDateInRange,
  isValidDateRange,
  isValidMonthDay,
  mergeConfig,
  readPersistedConfig,
  resolvePresets,
  resolveTheme,
  sanitizeCustomPresets,
  writePersistedConfig,
} from '../dist/esm/scheduler.js';

const at = (year, month, day, hour = 12) => new Date(year, month - 1, day, hour, 0, 0, 0);
const clone = (value) => JSON.parse(JSON.stringify(value));

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    },
    keys: () => [...map.keys()],
  };
}

/* -------------------------------------------------------------------------- */
/* Date scheduling                                                            */
/* -------------------------------------------------------------------------- */

test('built-in seasons only match their own windows, including the cross-year winter window', () => {
  const { list, map } = resolvePresets();
  assert.deepEqual(list.map((p) => p.id), ['spring', 'summer', 'autumn', 'winter']);
  assert.deepEqual(Object.keys(map), ['spring', 'summer', 'autumn', 'winter']);

  const activeId = (year, month, day) => findSeasonForDate(at(year, month, day), list)?.id ?? null;

  // Spring: Mar 1 – May 15 (inclusive on both ends).
  assert.equal(activeId(2026, 2, 28), null);
  assert.equal(activeId(2026, 3, 1), 'spring');
  assert.equal(activeId(2026, 5, 15), 'spring');
  assert.equal(activeId(2026, 5, 16), null);

  // Summer: Jun 1 – Aug 31.
  assert.equal(activeId(2026, 5, 31), null);
  assert.equal(activeId(2026, 6, 1), 'summer');
  assert.equal(activeId(2026, 8, 31), 'summer');
  assert.equal(activeId(2026, 9, 1), null);

  // Autumn: Sep 15 – Nov 30.
  assert.equal(activeId(2026, 9, 14), null);
  assert.equal(activeId(2026, 9, 15), 'autumn');
  assert.equal(activeId(2026, 11, 30), 'autumn');
  assert.equal(activeId(2026, 12, 1), 'winter');

  // Winter: Dec 1 – Jan 1 (crosses the year boundary). Jan 2 belongs to no season.
  assert.equal(activeId(2026, 1, 1), 'winter');
  assert.equal(activeId(2026, 1, 2), null);
  assert.equal(activeId(2026, 12, 31), 'winter');
  assert.equal(activeId(2027, 1, 1), 'winter');
  assert.equal(activeId(2027, 1, 2), null);

  // Leap day is covered only when a custom window includes it.
  assert.equal(activeId(2024, 2, 29), null);
});

test('date range validation handles month lengths, leap years and reversed cross-year windows', () => {
  assert.equal(daysInMonth(1), 31);
  assert.equal(daysInMonth(2), 29);
  assert.equal(daysInMonth(4), 30);
  assert.equal(daysInMonth(12), 31);

  assert.equal(isValidMonthDay(1, 1), true);
  assert.equal(isValidMonthDay(2, 29), true);
  assert.equal(isValidMonthDay(2, 30), false);
  assert.equal(isValidMonthDay(4, 31), false);
  assert.equal(isValidMonthDay(4, 30), true);
  assert.equal(isValidMonthDay(0, 10), false);
  assert.equal(isValidMonthDay(13, 10), false);
  assert.equal(isValidMonthDay(5, 0), false);
  assert.equal(isValidMonthDay(5.5, 1), false);
  assert.equal(isValidMonthDay('5', 1), false);

  assert.equal(isValidDateRange({ startMonth: 3, startDay: 1, endMonth: 5, endDay: 15 }), true);
  assert.equal(isValidDateRange({ startMonth: 12, startDay: 1, endMonth: 1, endDay: 1 }), true);
  assert.equal(isValidDateRange({ startMonth: 2, startDay: 29, endMonth: 2, endDay: 29 }), true);
  assert.equal(isValidDateRange({ startMonth: 2, startDay: 30, endMonth: 3, endDay: 1 }), false);
  assert.equal(isValidDateRange({ startMonth: 3, startDay: 20, endMonth: 3, endDay: 10 }), false);
  assert.equal(isValidDateRange(null), false);
  assert.equal(isValidDateRange('spring'), false);
  assert.equal(isValidDateRange({ startMonth: 3, startDay: 1 }), false);

  const yearEnd = { startMonth: 12, startDay: 28, endMonth: 1, endDay: 3 };
  assert.equal(isDateInRange(12, 28, yearEnd), true);
  assert.equal(isDateInRange(12, 31, yearEnd), true);
  assert.equal(isDateInRange(1, 1, yearEnd), true);
  assert.equal(isDateInRange(1, 3, yearEnd), true);
  assert.equal(isDateInRange(1, 4, yearEnd), false);
  assert.equal(isDateInRange(12, 27, yearEnd), false);

  // Invalid dates never match anything.
  assert.equal(findSeasonForDate(new Date('not a date'), [{ id: 'x', dateRanges: [yearEnd] }]), null);
  assert.equal(findSeasonForDate(at(2026, 12, 30), [{ id: 'x', dateRanges: [{ startMonth: 2, startDay: 30, endMonth: 3, endDay: 1 }] }]), null);
});

/* -------------------------------------------------------------------------- */
/* Presets & merging                                                          */
/* -------------------------------------------------------------------------- */

test('built-in presets have complete physics, both palettes and distinct shapes', () => {
  assert.deepEqual([...BUILTIN_SEASON_IDS], ['spring', 'summer', 'autumn', 'winter']);
  assert.deepEqual([...PARTICLE_SHAPES], ['petal', 'firefly', 'leaf', 'snow']);
  assert.equal(new Set(Object.values(SHAPE_BASE)).size, 4);

  for (const id of BUILTIN_SEASON_IDS) {
    const preset = BUILTIN_PRESETS[id];
    assert.equal(preset.id, id);
    assert.ok(preset.label.length > 0);
    assert.equal(SHAPE_BASE[preset.shape], id);
    assert.ok(Number.isInteger(preset.defaultCount) && preset.defaultCount >= 1 && preset.defaultCount <= MAX_DEFAULT_COUNT);
    assert.ok(Array.isArray(preset.speedY) && preset.speedY.length === 2 && preset.speedY[0] <= preset.speedY[1]);
    assert.ok(Array.isArray(preset.driftX) && preset.driftX.length === 2 && preset.driftX[0] <= preset.driftX[1]);
    assert.ok(Array.isArray(preset.size) && preset.size.length === 2 && preset.size[0] > 0 && preset.size[0] <= preset.size[1]);
    assert.ok(Number.isFinite(preset.burstGravity) && preset.burstGravity >= 0);
    assert.ok(preset.dateRanges.length >= 1 && preset.dateRanges.every(isValidDateRange));

    for (const theme of ['light', 'dark']) {
      const p = preset.palettes[theme];
      assert.ok(Array.isArray(p.particles) && p.particles.length >= 1);
      assert.ok(p.particles.every(isValidCssColor), `${id}.${theme} particle colors must be valid CSS colors`);
      assert.ok(isValidCssColor(p.edgeFill), `${id}.${theme} edgeFill`);
      assert.ok(isValidCssColor(p.edgeGlow), `${id}.${theme} edgeGlow`);
      assert.ok(Array.isArray(p.alphaRange) && p.alphaRange[0] > 0 && p.alphaRange[0] <= p.alphaRange[1] && p.alphaRange[1] <= 1);
    }
    // Light and dark palettes really adapt instead of duplicating the same colors.
    assert.notDeepEqual(preset.palettes.light.particles, preset.palettes.dark.particles);
  }

  assert.equal(BUILTIN_PRESETS.summer.speedY[0] < 0, true, 'fireflies should be able to rise');
  assert.deepEqual(
    BUILTIN_SEASON_IDS.map((id) => BUILTIN_PRESETS[id].shape),
    ['petal', 'firefly', 'leaf', 'snow'],
  );
  assert.equal(BUILTIN_PRESETS.winter.dateRanges[0].startMonth > BUILTIN_PRESETS.winter.dateRanges[0].endMonth, true);
});

test('resolvePresets merges overrides over built-ins and builds new shapes from their base', () => {
  const resolved = resolvePresets({
    spring: {
      id: 'spring',
      label: '早春樱',
      defaultCount: 10,
      dateRanges: [{ startMonth: 3, startDay: 1, endMonth: 3, endDay: 10 }],
      palettes: { light: { particles: ['#123456', '#abcdef'] } },
    },
    ginkgo: {
      id: 'ginkgo',
      label: '金桂',
      shape: 'leaf',
      dateRanges: [{ startMonth: 3, startDay: 1, endMonth: 3, endDay: 10 }],
      burstGravity: 90,
    },
  });

  assert.deepEqual(
    resolved.list.map((p) => p.id),
    ['spring', 'ginkgo', 'summer', 'autumn', 'winter'],
  );

  const spring = resolved.map.spring;
  assert.equal(spring.label, '早春樱');
  assert.equal(spring.defaultCount, 10);
  assert.equal(spring.shape, 'petal');
  assert.deepEqual(spring.palettes.light.particles, ['#123456', '#abcdef']);
  assert.equal(spring.palettes.light.edgeFill, BUILTIN_PRESETS.spring.palettes.light.edgeFill, 'missing palette tokens inherit');
  assert.deepEqual(spring.palettes.dark, clone(BUILTIN_PRESETS.spring.palettes.dark), 'theme not overridden stays intact');
  assert.deepEqual(spring.dateRanges, [{ startMonth: 3, startDay: 1, endMonth: 3, endDay: 10 }]);
  assert.deepEqual(spring.speedY, BUILTIN_PRESETS.spring.speedY, 'unspecified physics inherit');

  const ginkgo = resolved.map.ginkgo;
  assert.equal(ginkgo.label, '金桂');
  assert.equal(ginkgo.shape, 'leaf');
  assert.deepEqual(ginkgo.speedY, BUILTIN_PRESETS.autumn.speedY);
  assert.deepEqual(ginkgo.size, BUILTIN_PRESETS.autumn.size);
  assert.equal(ginkgo.palettes.light.edgeFill, BUILTIN_PRESETS.autumn.palettes.light.edgeFill);
  assert.equal(ginkgo.burstGravity, 90);
  assert.equal(ginkgo.defaultCount, BUILTIN_PRESETS.autumn.defaultCount);

  // Custom presets are evaluated before the remaining built-ins.
  assert.equal(findSeasonForDate(at(2026, 3, 5), resolved.list)?.id, 'spring');
  assert.equal(findSeasonForDate(at(2026, 3, 5), resolvePresets({ ginkgo: { id: 'ginkgo', label: '金桂', shape: 'leaf', dateRanges: [{ startMonth: 3, startDay: 1, endMonth: 3, endDay: 10 }] } }).list)?.id, 'ginkgo');

  // Input objects are never mutated or aliased by the resolver.
  assert.deepEqual(ginkgo.palettes.light.particles, BUILTIN_PRESETS.autumn.palettes.light.particles);
  ginkgo.palettes.light.particles.push('#000000');
  assert.equal(BUILTIN_PRESETS.autumn.palettes.light.particles.includes('#000000'), false);
  assert.equal(resolved.list.length, 5);
});

test('resolvePresets tolerates malformed custom presets and never aliases built-ins', () => {
  const base = resolvePresets();
  assert.equal(base.list.length, 4);
  assert.notEqual(base.map.spring, BUILTIN_PRESETS.spring);
  assert.notEqual(base.map.spring.palettes, BUILTIN_PRESETS.spring.palettes);

  const s = base.map.spring.palettes.light.particles;
  const original = BUILTIN_PRESETS.spring.palettes.light.particles;
  s.push('#000000');
  assert.equal(original.includes('#000000'), false);

  // Null/number entries are ignored; invalid values fall back to sane defaults or the base.
  const weird = resolvePresets({
    broken: null,
    alsoBroken: 42,
    mystery: {
      id: 'mystery',
      defaultCount: -10,
      shape: 'unknown-shape',
      speedY: ['fast', 3],
      palettes: { light: { particles: ['not-a-color'], alphaRange: ['x', 'y'] } },
      dateRanges: [{ startMonth: 99, startDay: 1, endMonth: 1, endDay: 1 }],
    },
  });
  const mystery = weird.map.mystery;
  assert.ok(mystery);
  assert.equal(mystery.id, 'mystery');
  assert.equal(mystery.label, 'mystery');
  assert.equal(mystery.shape, 'petal', 'invalid shape falls back to the spring base');
  assert.equal(mystery.defaultCount, 1, 'finite counts are clamped to the supported range');
  assert.deepEqual(mystery.speedY, BUILTIN_PRESETS.spring.speedY);
  assert.deepEqual(mystery.palettes.light.particles, BUILTIN_PRESETS.spring.palettes.light.particles);
  assert.deepEqual(mystery.dateRanges, BUILTIN_PRESETS.spring.dateRanges);

  // Custom override with a bad color filters out the bad entry instead of throwing.
  const filtered = resolvePresets({ spring: { palettes: { light: { particles: ['not-a-color', '#112233'] } } } });
  assert.deepEqual(filtered.map.spring.palettes.light.particles, ['#112233']);

  // Custom presets with duplicate inner ids: the first valid definition wins.
  const ordered = resolvePresets({
    first: { id: 'x-dupe', label: 'First' },
    second: { id: 'x-dupe', label: 'Second' },
  });
  assert.equal(ordered.map['x-dupe'].label, 'First');
  assert.equal(ordered.list.filter((p) => p.id === 'x-dupe').length, 1);

  // The customPresets container is a plain id => definition record, not an array.
  assert.deepEqual(
    resolvePresets([{ id: 'x-dupe', label: 'Array entry' }]).list.map((p) => p.id),
    ['spring', 'summer', 'autumn', 'winter'],
  );
});

/* -------------------------------------------------------------------------- */
/* Config merging & persistence                                               */
/* -------------------------------------------------------------------------- */

test('defaults, clamping and type guards in mergeConfig', () => {
  assert.deepEqual(clone(DEFAULT_CONFIG), {
    mode: 'auto',
    season: 'spring',
    theme: 'auto',
    density: 1,
    composerEdge: true,
    typingBurst: true,
    showHideButton: true,
    storageKey: 'dsh.seasonalAccents',
  });
  assert.equal(DEFAULT_STORAGE_KEY, 'dsh.seasonalAccents');
  assert.equal(DENSITY_MIN, 0.25);
  assert.equal(DENSITY_MAX, 1.5);

  const initial = createInitialConfig();
  assert.deepEqual(initial, DEFAULT_CONFIG);
  assert.notEqual(initial, DEFAULT_CONFIG);

  const merged = mergeConfig(DEFAULT_CONFIG, {
    density: 9,
    mode: 'invalid-mode',
    season: ' winter ',
    theme: 'dark',
    composerEdge: false,
    typingBurst: false,
    showHideButton: false,
  });
  assert.equal(merged.density, DENSITY_MAX);
  assert.equal(merged.mode, 'auto');
  assert.equal(merged.season, 'winter');
  assert.equal(merged.theme, 'dark');
  assert.equal(merged.composerEdge, false);
  assert.equal(merged.typingBurst, false);
  assert.equal(merged.showHideButton, false);

  assert.equal(mergeConfig(DEFAULT_CONFIG, { density: 0.01 }).density, DENSITY_MIN);
  assert.equal(mergeConfig(DEFAULT_CONFIG, { density: 'oops' }).density, 1);
  assert.equal(mergeConfig(DEFAULT_CONFIG, { density: Number.NaN }).density, 1);
  assert.equal(mergeConfig(DEFAULT_CONFIG, { density: Number.POSITIVE_INFINITY }).density, 1);
  assert.equal(mergeConfig(DEFAULT_CONFIG, { density: '0.75' }).density, 1, 'numeric strings are not coerced');
  assert.equal(mergeConfig(DEFAULT_CONFIG, { density: 0.75 }).density, 0.75);

  // Wrong types for booleans / enums leave the base value untouched.
  const guarded = mergeConfig(
    { ...DEFAULT_CONFIG, mode: 'manual', season: 'autumn', theme: 'dark' },
    { mode: 'hack', season: '   ', theme: 'light-ish', composerEdge: 'yes', typingBurst: 0, showHideButton: null },
  );
  assert.equal(guarded.mode, 'manual');
  assert.equal(guarded.season, 'autumn');
  assert.equal(guarded.theme, 'dark');
  assert.equal(guarded.composerEdge, true);
  assert.equal(guarded.typingBurst, true);
  assert.equal(guarded.showHideButton, true);

  // A patch of null/non-object is a no-op.
  assert.deepEqual(mergeConfig(DEFAULT_CONFIG, null), DEFAULT_CONFIG);
  assert.deepEqual(mergeConfig(DEFAULT_CONFIG, 'nope'), DEFAULT_CONFIG);
  // Manual mode accepts only strings (existence is the renderer's job).
  const custom = mergeConfig(DEFAULT_CONFIG, { mode: 'manual', season: 'ginkgo' });
  assert.equal(custom.mode, 'manual');
  assert.equal(custom.season, 'ginkgo');

  // storageKey is validated and trimmed; invalid values leave the base key untouched.
  assert.equal(mergeConfig(DEFAULT_CONFIG, { storageKey: '  custom.key  ' }).storageKey, 'custom.key');
  assert.equal(mergeConfig(DEFAULT_CONFIG, { storageKey: '   ' }).storageKey, DEFAULT_STORAGE_KEY);
  assert.equal(mergeConfig(DEFAULT_CONFIG, { storageKey: 123 }).storageKey, DEFAULT_STORAGE_KEY);

  // customPresets are sanitized to object entries with a usable id.
  assert.equal(sanitizeCustomPresets(null), undefined);
  assert.equal(sanitizeCustomPresets('x'), undefined);
  assert.deepEqual(sanitizeCustomPresets({ bad: 3, nope: null }), {});
  const withCustom = mergeConfig(DEFAULT_CONFIG, {
    customPresets: {
      ginkgo: { id: 'ginkgo', label: '金桂', shape: 'leaf' },
      untitled: { shape: 'snow' },
      mismatch: { id: 'other', label: 'Mismatch' },
      invalid: 'x',
      42: { id: 'number-key' },
    },
  });
  assert.deepEqual(Object.keys(withCustom.customPresets).sort(), ['ginkgo', 'number-key', 'other', 'untitled']);
  assert.equal(withCustom.customPresets.ginkgo.id, 'ginkgo');
  assert.equal(withCustom.customPresets.untitled.id, 'untitled');
  // Entries whose inner id disagrees with their map key are normalized to the declared id.
  assert.equal(withCustom.customPresets.other.id, 'other');
  assert.equal(withCustom.customPresets['number-key'].id, 'number-key');

  // Passing null/undefined clears the field; unrelated patches keep it.
  const kept = mergeConfig(withCustom, { density: 0.5 });
  assert.equal(kept.customPresets.ginkgo.label, '金桂');
  assert.ok(kept.customPresets.ginkgo !== withCustom.customPresets.ginkgo, 'customPresets are cloned');
  assert.equal(mergeConfig(withCustom, { customPresets: null }).customPresets, undefined);
  assert.equal(mergeConfig(withCustom, { customPresets: 'x' }).customPresets, undefined);
});

test('cloneConfig and createInitialConfig isolate nested customPresets', () => {
  const config = createInitialConfig({
    customPresets: {
      ginkgo: {
        id: 'ginkgo',
        label: '金桂',
        shape: 'leaf',
        dateRanges: [{ startMonth: 10, startDay: 1, endMonth: 10, endDay: 31 }],
        palettes: { light: { particles: ['#b8860b'] } },
      },
    },
  });
  const copy = cloneConfig(config);
  assert.deepEqual(copy, config);
  copy.customPresets.ginkgo.label = 'Changed';
  copy.customPresets.ginkgo.palettes.light.particles.push('#000000');
  copy.customPresets.ginkgo.dateRanges[0].startDay = 31;
  assert.equal(config.customPresets.ginkgo.label, '金桂');
  assert.deepEqual(config.customPresets.ginkgo.palettes.light.particles, ['#b8860b']);
  assert.equal(config.customPresets.ginkgo.dateRanges[0].startDay, 1);
  assert.doesNotThrow(() => JSON.stringify(createInitialConfig()));
});

test('persistence writes only the seven user fields and reads defensively', () => {
  const storage = memoryStorage();
  const base = mergeConfig(createInitialConfig(), {
    customPresets: { ginkgo: { id: 'ginkgo', label: '金桂', shape: 'leaf' } },
    storageKey: 'custom.key',
    mode: 'manual',
    season: 'autumn',
    theme: 'dark',
    density: 1.2,
    composerEdge: false,
    typingBurst: false,
    showHideButton: false,
  });

  assert.equal(writePersistedConfig(base, storage), true);
  assert.deepEqual(storage.keys(), ['custom.key']);
  const raw = JSON.parse(storage.getItem('custom.key'));
  assert.deepEqual(Object.keys(raw).sort(), [
    'composerEdge',
    'density',
    'mode',
    'season',
    'showHideButton',
    'theme',
    'typingBurst',
  ]);
  assert.equal('customPresets' in raw, false, 'code-owned presets are never persisted');
  assert.equal('storageKey' in raw, false);

  const loaded = readPersistedConfig('custom.key', createInitialConfig(), storage);
  assert.equal(loaded.mode, 'manual');
  assert.equal(loaded.season, 'autumn');
  assert.equal(loaded.theme, 'dark');
  assert.equal(loaded.density, 1.2);
  assert.equal(loaded.composerEdge, false);
  assert.equal(loaded.typingBurst, false);
  assert.equal(loaded.showHideButton, false);
  assert.equal(loaded.customPresets, undefined, 'no presets injected from storage');
  assert.equal(loaded.storageKey, DEFAULT_STORAGE_KEY, 'storage key always comes from the host base config');

  // Host-provided customPresets survive when a stored config is read on top of them.
  const hostBase = mergeConfig(createInitialConfig(), {
    customPresets: { ginkgo: { id: 'ginkgo', label: '金桂', shape: 'leaf' } },
    storageKey: 'custom.key',
  });
  const loadedOnHost = readPersistedConfig('custom.key', hostBase, storage);
  assert.equal(loadedOnHost.customPresets.ginkgo.label, '金桂');
  assert.equal(loadedOnHost.composerEdge, false);

  // Malformed JSON / wrong shapes fall back to the base config.
  const corrupt = memoryStorage({ k: '{not-json' });
  assert.deepEqual(readPersistedConfig('k', createInitialConfig(), corrupt), DEFAULT_CONFIG);
  const arrayJson = memoryStorage({ k: '[1,2,3]' });
  assert.deepEqual(readPersistedConfig('k', createInitialConfig(), arrayJson), DEFAULT_CONFIG);
  const nullJson = memoryStorage({ k: 'null' });
  assert.deepEqual(readPersistedConfig('k', createInitialConfig(), nullJson), DEFAULT_CONFIG);

  // Missing key and unavailable storage are silent no-ops.
  assert.deepEqual(readPersistedConfig('absent', createInitialConfig(), storage), DEFAULT_CONFIG);
  assert.deepEqual(readPersistedConfig('k', createInitialConfig(), null), DEFAULT_CONFIG);
  assert.equal(writePersistedConfig(createInitialConfig(), null), false);

  // Throwing storage (Safari private mode, blocked cookies) is swallowed.
  const throwing = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('quota');
    },
  };
  assert.deepEqual(readPersistedConfig('k', createInitialConfig(), throwing), DEFAULT_CONFIG);
  assert.equal(writePersistedConfig(createInitialConfig(), throwing), false);

  // Unknown keys in storage are ignored and values are validated on read.
  const weird = memoryStorage({
    k: JSON.stringify({
      mode: 'hack',
      season: '   ',
      theme: 'dark',
      density: 99,
      composerEdge: 'yes',
      typingBurst: 0,
      showHideButton: null,
      customPresets: { x: { id: 'x' } },
      storageKey: 'evil',
      injected: true,
    }),
  });
  const parsed = readPersistedConfig('k', createInitialConfig(), weird);
  assert.equal(parsed.mode, 'auto');
  assert.equal(parsed.season, 'spring');
  assert.equal(parsed.theme, 'dark');
  assert.equal(parsed.density, DENSITY_MAX);
  assert.equal(parsed.composerEdge, true);
  assert.equal(parsed.typingBurst, true);
  assert.equal(parsed.showHideButton, true);
  assert.equal(parsed.customPresets, undefined);
  assert.equal(parsed.storageKey, DEFAULT_STORAGE_KEY, 'a stored storageKey is ignored');
  assert.equal(parsed.storageKey === 'evil', false);
  assert.equal('injected' in parsed, false);
});

/* -------------------------------------------------------------------------- */
/* Theme resolution                                                           */
/* -------------------------------------------------------------------------- */

test('resolveTheme respects explicit choice, data-theme override and OS preference', () => {
  assert.equal(resolveTheme('dark', 'light', false), 'dark');
  assert.equal(resolveTheme('light', 'dark', true), 'light');
  assert.equal(resolveTheme('auto', 'dark', false), 'dark');
  assert.equal(resolveTheme('auto', 'light', true), 'light');
  assert.equal(resolveTheme('auto', ' DARK ', false), 'dark');
  assert.equal(resolveTheme('auto', 'unknown', true), 'dark');
  assert.equal(resolveTheme('auto', null, false), 'light');
  assert.equal(resolveTheme('auto', undefined, true), 'dark');
});

test('isValidCssColor accepts common CSS color notations and rejects junk', () => {
  for (const ok of ['#fff', '#ffff', '#fffa', '#112233', '#11223344', 'rgb(1, 2, 3)', 'rgba(1,2,3,0.5)', 'rgb(10% 20% 30%)', 'hsl(210 50% 50%)', 'rebeccapurple', 'transparent']) {
    assert.equal(isValidCssColor(ok), true, ok);
  }
  for (const bad of ['', '  ', 'not-a-color', '#12', '#12345', '#gggggg', 'rgb(1,2', 'javascript:alert(1)', 'red; background:url(x)', 'var(--accent)', 123, null]) {
    assert.equal(isValidCssColor(bad), false, String(bad));
  }
});
