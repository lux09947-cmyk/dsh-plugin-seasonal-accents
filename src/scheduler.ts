/**
 * seasonal-accents — date window matching, preset resolution, config validation,
 * theme resolution and defensive localStorage persistence.
 *
 * This module is pure (no DOM access except explicit Storage arguments), so it can
 * be unit-tested in Node.
 */

import type {
  AccentMode,
  CustomPresetInput,
  DateRange,
  PaletteTokens,
  ParticleShape,
  ResolvedTheme,
  SeasonPreset,
  SeasonalAccentsConfig,
  ThemeMode,
} from './types';
import { BUILTIN_PRESETS, BUILTIN_SEASON_IDS, PARTICLE_SHAPES, SHAPE_BASE } from './presets';
import type { BuiltinSeasonId } from './presets';

export const DEFAULT_STORAGE_KEY = 'dsh.seasonalAccents';
export const DENSITY_MIN = 0.25;
export const DENSITY_MAX = 1.5;
export const MAX_DEFAULT_COUNT = 120;

export const DEFAULT_CONFIG: SeasonalAccentsConfig = {
  mode: 'auto',
  season: 'spring',
  theme: 'auto',
  density: 1,
  composerEdge: true,
  typingBurst: true,
  showHideButton: true,
  storageKey: DEFAULT_STORAGE_KEY,
};

export type PersistedSeasonalAccentsConfig = Pick<
  SeasonalAccentsConfig,
  'mode' | 'season' | 'theme' | 'density' | 'composerEdge' | 'typingBurst' | 'showHideButton'
>;

const PERSISTED_KEYS: readonly (keyof PersistedSeasonalAccentsConfig)[] = [
  'mode',
  'season',
  'theme',
  'density',
  'composerEdge',
  'typingBurst',
  'showHideButton',
];

/* -------------------------------------------------------------------------- */
/* Small runtime guards                                                       */
/* -------------------------------------------------------------------------- */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isAccentMode(value: unknown): value is AccentMode {
  return value === 'auto' || value === 'manual' || value === 'off';
}

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'auto';
}

export function isParticleShape(value: unknown): value is ParticleShape {
  return typeof value === 'string' && (PARTICLE_SHAPES as readonly string[]).includes(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function cloneJson<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item: unknown) => cloneJson(item)) as unknown as T;
  }
  if (isRecord(value)) {
    const copy: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      copy[key] = cloneJson(value[key]);
    }
    return copy as T;
  }
  return value;
}

/* -------------------------------------------------------------------------- */
/* Date window matching                                                       */
/* -------------------------------------------------------------------------- */

// February allows 29 so leap-day windows remain expressible.
const DAYS_IN_MONTH: readonly number[] = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function daysInMonth(month: number): number {
  if (!Number.isInteger(month) || month < 1 || month > 12) return 0;
  return DAYS_IN_MONTH[month - 1] ?? 0;
}

export function isValidMonthDay(month: unknown, day: unknown): boolean {
  return (
    typeof month === 'number' &&
    typeof day === 'number' &&
    Number.isInteger(month) &&
    Number.isInteger(day) &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth(month)
  );
}

export function isValidDateRange(range: unknown): range is DateRange {
  if (!isRecord(range)) return false;
  if (
    !isValidMonthDay(range.startMonth, range.startDay) ||
    !isValidMonthDay(range.endMonth, range.endDay)
  ) {
    return false;
  }
  // A reversed window is only meaningful when it wraps across the year boundary
  // (start month after end month). Within one month start must not follow end.
  const { startMonth, startDay, endMonth, endDay } = range as unknown as DateRange;
  if (startMonth === endMonth && startDay > endDay) return false;
  return true;
}

function dayKey(month: number, day: number): number {
  return month * 100 + day;
}

/**
 * Inclusive month/day match. When start > end the window wraps around New Year:
 * for 12/1 -> 1/1, Dec 28 and Jan 1 both match, Jan 2 does not.
 */
export function isDateInRange(month: number, day: number, range: DateRange): boolean {
  if (!isValidMonthDay(month, day) || !isValidDateRange(range)) return false;
  const value = dayKey(month, day);
  const start = dayKey(range.startMonth, range.startDay);
  const end = dayKey(range.endMonth, range.endDay);
  return start <= end ? value >= start && value <= end : value >= start || value <= end;
}

export function dateMatchesRange(date: Date, range: DateRange): boolean {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return false;
  return isDateInRange(date.getMonth() + 1, date.getDate(), range);
}

/** First matching preset in priority order, or null during gap days. */
export function findSeasonForDate(
  date: Date,
  presets: readonly SeasonPreset[],
): SeasonPreset | null {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  const month = date.getMonth() + 1;
  const day = date.getDate();
  for (const preset of presets) {
    for (const range of preset.dateRanges) {
      if (isDateInRange(month, day, range)) return preset;
    }
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/* Color validation                                                           */
/* -------------------------------------------------------------------------- */

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNC_COLOR_RE = /^(?:rgb|rgba|hsl|hsla)\(\s*[^;{}<>]+\s*\)$/i;
const NAMED_COLOR_RE = /^[a-z]{3,24}$/i;

/**
 * Accepts plain CSS colors usable on both DOM and canvas (no var(), no markup).
 * In browsers CSS.supports() gives the authoritative answer; Node tests fall back
 * to conservative syntax checks.
 */
export function isValidCssColor(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const candidate = value.trim();
  if (!candidate || candidate.length > 96) return false;
  if (/[;{}<>]|var\(/i.test(candidate)) return false;
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
    try {
      return CSS.supports('color', candidate);
    } catch {
      return false;
    }
  }
  return (
    HEX_COLOR_RE.test(candidate) || FUNC_COLOR_RE.test(candidate) || NAMED_COLOR_RE.test(candidate)
  );
}

function normalizeColor(value: unknown, fallback: string): string {
  return isValidCssColor(value) ? value.trim() : fallback;
}

/* -------------------------------------------------------------------------- */
/* Preset normalization                                                       */
/* -------------------------------------------------------------------------- */

function clonePalette(source: PaletteTokens): PaletteTokens {
  return {
    particles: [...source.particles],
    edgeFill: source.edgeFill,
    edgeGlow: source.edgeGlow,
    alphaRange: [source.alphaRange[0], source.alphaRange[1]],
  };
}

function cloneDateRange(source: DateRange): DateRange {
  return {
    startMonth: source.startMonth,
    startDay: source.startDay,
    endMonth: source.endMonth,
    endDay: source.endDay,
  };
}

export function clonePreset(source: SeasonPreset): SeasonPreset {
  return {
    id: source.id,
    label: source.label,
    shape: source.shape,
    dateRanges: source.dateRanges.map(cloneDateRange),
    defaultCount: source.defaultCount,
    speedY: [source.speedY[0], source.speedY[1]],
    driftX: [source.driftX[0], source.driftX[1]],
    size: [source.size[0], source.size[1]],
    burstGravity: source.burstGravity,
    palettes: {
      light: clonePalette(source.palettes.light),
      dark: clonePalette(source.palettes.dark),
    },
  };
}

function normalizeNumberPair(
  raw: unknown,
  fallback: [number, number],
  min: number,
  max: number,
): [number, number] {
  if (!Array.isArray(raw)) return [fallback[0], fallback[1]];
  const pair = raw as unknown[];
  const first = pair[0];
  const second = pair[1];
  if (
    typeof first !== 'number' ||
    typeof second !== 'number' ||
    !Number.isFinite(first) ||
    !Number.isFinite(second)
  ) {
    return [fallback[0], fallback[1]];
  }
  const a = clamp(first, min, max);
  const b = clamp(second, min, max);
  return a <= b ? [a, b] : [b, a];
}

function mergePalette(base: PaletteTokens, raw: unknown): PaletteTokens {
  const out = clonePalette(base);
  if (!isRecord(raw)) return out;

  if (Array.isArray(raw.particles)) {
    const colors: string[] = [];
    for (const entry of raw.particles as unknown[]) {
      if (!isValidCssColor(entry)) continue;
      const color = entry.trim();
      if (!colors.includes(color)) colors.push(color);
      if (colors.length >= 16) break;
    }
    if (colors.length > 0) out.particles = colors;
  }

  out.edgeFill = normalizeColor(raw.edgeFill, out.edgeFill);
  out.edgeGlow = normalizeColor(raw.edgeGlow, out.edgeGlow);
  out.alphaRange = normalizeNumberPair(raw.alphaRange, out.alphaRange, 0, 1);
  return out;
}

function normalizeDateRanges(raw: unknown, fallback: DateRange[]): DateRange[] {
  if (!Array.isArray(raw)) return fallback.map(cloneDateRange);
  const valid: DateRange[] = [];
  for (const entry of raw as unknown[]) {
    if (isValidDateRange(entry)) valid.push(cloneDateRange(entry));
  }
  return valid.length > 0 ? valid : fallback.map(cloneDateRange);
}

function getBuiltinPreset(id: string): SeasonPreset | null {
  if (!Object.prototype.hasOwnProperty.call(BUILTIN_PRESETS, id)) return null;
  return BUILTIN_PRESETS[id as BuiltinSeasonId];
}

function mergePreset(
  id: string,
  base: SeasonPreset,
  raw: Record<string, unknown>,
  isBuiltinOverride: boolean,
): SeasonPreset {
  const shape: ParticleShape = isParticleShape(raw.shape) ? raw.shape : base.shape;

  let label = isBuiltinOverride ? base.label : id;
  if (typeof raw.label === 'string' && raw.label.trim().length > 0) {
    label = raw.label.trim().slice(0, 40);
  }

  let defaultCount = base.defaultCount;
  if (typeof raw.defaultCount === 'number' && Number.isFinite(raw.defaultCount)) {
    defaultCount = clamp(Math.round(raw.defaultCount), 1, MAX_DEFAULT_COUNT);
  }

  let burstGravity = base.burstGravity;
  if (typeof raw.burstGravity === 'number' && Number.isFinite(raw.burstGravity)) {
    burstGravity = clamp(raw.burstGravity, 0, 5000);
  }

  const rawPalettes = isRecord(raw.palettes) ? raw.palettes : {};

  return {
    id,
    label,
    shape,
    dateRanges: normalizeDateRanges(raw.dateRanges, base.dateRanges),
    defaultCount,
    speedY: normalizeNumberPair(raw.speedY, base.speedY, -600, 600),
    driftX: normalizeNumberPair(raw.driftX, base.driftX, -600, 600),
    size: normalizeNumberPair(raw.size, base.size, 0.4, 64),
    burstGravity,
    palettes: {
      light: mergePalette(base.palettes.light, rawPalettes.light),
      dark: mergePalette(base.palettes.dark, rawPalettes.dark),
    },
  };
}

export interface ResolvedPresets {
  /** Priority order: custom presets first (definition order), then remaining built-ins. */
  list: SeasonPreset[];
  map: Record<string, SeasonPreset>;
}

/**
 * Resolve built-in presets plus user customizations.
 *
 * - `customPresets[id]` with a built-in id partially overrides that preset (deep-merged
 *   for palettes; omitted / invalid fields inherit the built-in value).
 * - A new id inherits unspecified fields from the built-in preset matching its `shape`
 *   (or `spring` if no valid shape is given).
 * - Custom presets take priority over built-ins when automatic date windows overlap.
 */
export function resolvePresets(
  customPresets?: Record<string, CustomPresetInput> | null,
): ResolvedPresets {
  const list: SeasonPreset[] = [];
  const map: Record<string, SeasonPreset> = {};

  if (isRecord(customPresets)) {
    const entries = customPresets as Record<string, unknown>;
    for (const key of Object.keys(entries)) {
      const raw = entries[key];
      if (!isRecord(raw)) continue;
      const rawId = raw.id;
      const id = typeof rawId === 'string' && rawId.trim().length > 0 ? rawId.trim() : key.trim();
      if (!id || Object.prototype.hasOwnProperty.call(map, id)) continue;

      const builtin = getBuiltinPreset(id);
      let base: SeasonPreset;
      if (builtin) {
        base = builtin;
      } else {
        base = isParticleShape(raw.shape)
          ? BUILTIN_PRESETS[SHAPE_BASE[raw.shape]]
          : BUILTIN_PRESETS.spring;
      }

      const preset = mergePreset(id, base, raw, builtin !== null);
      list.push(preset);
      map[id] = preset;
    }
  }

  for (const builtinId of BUILTIN_SEASON_IDS) {
    if (Object.prototype.hasOwnProperty.call(map, builtinId)) continue;
    const preset = clonePreset(BUILTIN_PRESETS[builtinId]);
    list.push(preset);
    map[builtinId] = preset;
  }

  return { list, map };
}

/* -------------------------------------------------------------------------- */
/* Config validation & persistence                                            */
/* -------------------------------------------------------------------------- */

/** Keep only well-formed custom preset records, normalizing the object key to their id. */
export function sanitizeCustomPresets(raw: unknown): Record<string, CustomPresetInput> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, CustomPresetInput> = {};
  for (const key of Object.keys(raw)) {
    const value = raw[key];
    if (!isRecord(value)) continue;
    const rawId = value.id;
    const id = typeof rawId === 'string' && rawId.trim().length > 0 ? rawId.trim() : key.trim();
    if (!id) continue;
    const copy = cloneJson(value) as Record<string, unknown>;
    copy.id = id;
    out[id] = copy as unknown as CustomPresetInput;
  }
  return out;
}

export function cloneConfig(config: SeasonalAccentsConfig): SeasonalAccentsConfig {
  const out: SeasonalAccentsConfig = {
    mode: config.mode,
    season: config.season,
    theme: config.theme,
    density: config.density,
    composerEdge: config.composerEdge,
    typingBurst: config.typingBurst,
    showHideButton: config.showHideButton,
  };
  if (config.storageKey !== undefined) out.storageKey = config.storageKey;
  if (config.customPresets !== undefined) out.customPresets = cloneJson(config.customPresets);
  return out;
}

/**
 * Merge a (possibly untrusted) partial patch onto `base`, validating and clamping
 * each field. Invalid values are ignored (the base value is kept).
 */
export function mergeConfig(base: SeasonalAccentsConfig, patch: unknown): SeasonalAccentsConfig {
  const out = cloneConfig(base);
  if (!isRecord(patch)) return out;

  if ('mode' in patch && isAccentMode(patch.mode)) out.mode = patch.mode;
  if ('theme' in patch && isThemeMode(patch.theme)) out.theme = patch.theme;
  if ('season' in patch && typeof patch.season === 'string' && patch.season.trim().length > 0) {
    out.season = patch.season.trim();
  }
  if ('density' in patch && typeof patch.density === 'number' && Number.isFinite(patch.density)) {
    out.density = clamp(patch.density, DENSITY_MIN, DENSITY_MAX);
  }
  if ('composerEdge' in patch && typeof patch.composerEdge === 'boolean') {
    out.composerEdge = patch.composerEdge;
  }
  if ('typingBurst' in patch && typeof patch.typingBurst === 'boolean') {
    out.typingBurst = patch.typingBurst;
  }
  if ('showHideButton' in patch && typeof patch.showHideButton === 'boolean') {
    out.showHideButton = patch.showHideButton;
  }
  if ('storageKey' in patch) {
    if (typeof patch.storageKey === 'string' && patch.storageKey.trim().length > 0) {
      out.storageKey = patch.storageKey.trim();
    }
  }
  if ('customPresets' in patch) {
    const sanitized = sanitizeCustomPresets(patch.customPresets);
    if (sanitized !== undefined) out.customPresets = sanitized;
    else delete out.customPresets;
  }
  return out;
}

export function createInitialConfig(initial?: Partial<SeasonalAccentsConfig> | unknown): SeasonalAccentsConfig {
  return mergeConfig(cloneConfig(DEFAULT_CONFIG), initial ?? {});
}

export function pickPersistedConfig(config: SeasonalAccentsConfig): PersistedSeasonalAccentsConfig {
  return {
    mode: config.mode,
    season: config.season,
    theme: config.theme,
    density: config.density,
    composerEdge: config.composerEdge,
    typingBurst: config.typingBurst,
    showHideButton: config.showHideButton,
  };
}

/** Access window.localStorage without ever throwing (private mode, sandboxed frames…). */
export function getSafeStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * Read stored user preferences (only the user-adjustable fields) on top of `base`.
 * Missing / corrupted / unreadable storage silently falls back to `base`.
 * `customPresets` always comes from code (base), never from storage.
 */
export function readPersistedConfig(
  storageKey: string,
  base: SeasonalAccentsConfig,
  storage: Storage | null = getSafeStorage(),
): SeasonalAccentsConfig {
  if (!storage) return cloneConfig(base);

  let rawText: string | null = null;
  try {
    rawText = storage.getItem(storageKey);
  } catch {
    return cloneConfig(base);
  }
  if (!rawText) return cloneConfig(base);

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText) as unknown;
  } catch {
    return cloneConfig(base);
  }
  if (!isRecord(parsed)) return cloneConfig(base);

  const patch: Record<string, unknown> = {};
  for (const key of PERSISTED_KEYS) {
    if (Object.prototype.hasOwnProperty.call(parsed, key)) patch[key] = parsed[key];
  }
  return mergeConfig(base, patch);
}

/** Persist user preferences; never throws. Returns true when setItem succeeded. */
export function writePersistedConfig(
  config: SeasonalAccentsConfig,
  storage: Storage | null = getSafeStorage(),
): boolean {
  if (!storage) return false;
  const key = config.storageKey || DEFAULT_STORAGE_KEY;
  try {
    storage.setItem(key, JSON.stringify(pickPersistedConfig(config)));
    return true;
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* Theme resolution                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Resolve a concrete palette theme:
 * - explicit config `light` / `dark` always wins;
 * - `auto` first follows an explicit `data-theme="light|dark"` attribute
 *   (documentElement or body), then `prefers-color-scheme`.
 */
export function resolveTheme(
  themeMode: ThemeMode,
  dataTheme: string | null | undefined,
  prefersDark: boolean,
): ResolvedTheme {
  if (themeMode === 'light' || themeMode === 'dark') return themeMode;
  const explicit = (dataTheme ?? '').trim().toLowerCase();
  if (explicit === 'dark' || explicit === 'light') return explicit;
  return prefersDark ? 'dark' : 'light';
}
