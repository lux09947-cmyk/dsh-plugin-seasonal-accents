/**
 * seasonal-accents — date window matching, preset resolution, config validation,
 * theme resolution and defensive localStorage persistence.
 *
 * This module is pure (no DOM access except explicit Storage arguments), so it can
 * be unit-tested in Node.
 */
import type { AccentMode, CustomPresetInput, DateRange, ParticleShape, ResolvedTheme, SeasonPreset, SeasonalAccentsConfig, ThemeMode } from './types';
export declare const DEFAULT_STORAGE_KEY = "dsh.seasonalAccents";
export declare const DENSITY_MIN = 0.25;
export declare const DENSITY_MAX = 1.5;
export declare const MAX_DEFAULT_COUNT = 120;
export declare const DEFAULT_CONFIG: SeasonalAccentsConfig;
export type PersistedSeasonalAccentsConfig = Pick<SeasonalAccentsConfig, 'mode' | 'season' | 'theme' | 'density' | 'composerEdge' | 'typingBurst' | 'showHideButton'>;
export declare function isRecord(value: unknown): value is Record<string, unknown>;
export declare function isAccentMode(value: unknown): value is AccentMode;
export declare function isThemeMode(value: unknown): value is ThemeMode;
export declare function isParticleShape(value: unknown): value is ParticleShape;
export declare function daysInMonth(month: number): number;
export declare function isValidMonthDay(month: unknown, day: unknown): boolean;
export declare function isValidDateRange(range: unknown): range is DateRange;
/**
 * Inclusive month/day match. When start > end the window wraps around New Year:
 * for 12/1 -> 1/1, Dec 28 and Jan 1 both match, Jan 2 does not.
 */
export declare function isDateInRange(month: number, day: number, range: DateRange): boolean;
export declare function dateMatchesRange(date: Date, range: DateRange): boolean;
/** First matching preset in priority order, or null during gap days. */
export declare function findSeasonForDate(date: Date, presets: readonly SeasonPreset[]): SeasonPreset | null;
/**
 * Accepts plain CSS colors usable on both DOM and canvas (no var(), no markup).
 * In browsers CSS.supports() gives the authoritative answer; Node tests fall back
 * to conservative syntax checks.
 */
export declare function isValidCssColor(value: unknown): value is string;
export declare function clonePreset(source: SeasonPreset): SeasonPreset;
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
export declare function resolvePresets(customPresets?: Record<string, CustomPresetInput> | null): ResolvedPresets;
/** Keep only well-formed custom preset records, normalizing the object key to their id. */
export declare function sanitizeCustomPresets(raw: unknown): Record<string, CustomPresetInput> | undefined;
export declare function cloneConfig(config: SeasonalAccentsConfig): SeasonalAccentsConfig;
/**
 * Merge a (possibly untrusted) partial patch onto `base`, validating and clamping
 * each field. Invalid values are ignored (the base value is kept).
 */
export declare function mergeConfig(base: SeasonalAccentsConfig, patch: unknown): SeasonalAccentsConfig;
export declare function createInitialConfig(initial?: Partial<SeasonalAccentsConfig> | unknown): SeasonalAccentsConfig;
export declare function pickPersistedConfig(config: SeasonalAccentsConfig): PersistedSeasonalAccentsConfig;
/** Access window.localStorage without ever throwing (private mode, sandboxed frames…). */
export declare function getSafeStorage(): Storage | null;
/**
 * Read stored user preferences (only the user-adjustable fields) on top of `base`.
 * Missing / corrupted / unreadable storage silently falls back to `base`.
 * `customPresets` always comes from code (base), never from storage.
 */
export declare function readPersistedConfig(storageKey: string, base: SeasonalAccentsConfig, storage?: Storage | null): SeasonalAccentsConfig;
/** Persist user preferences; never throws. Returns true when setItem succeeded. */
export declare function writePersistedConfig(config: SeasonalAccentsConfig, storage?: Storage | null): boolean;
/**
 * Resolve a concrete palette theme:
 * - explicit config `light` / `dark` always wins;
 * - `auto` first follows an explicit `data-theme="light|dark"` attribute
 *   (documentElement or body), then `prefers-color-scheme`.
 */
export declare function resolveTheme(themeMode: ThemeMode, dataTheme: string | null | undefined, prefersDark: boolean): ResolvedTheme;
