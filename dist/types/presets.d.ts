/**
 * seasonal-accents — built-in season presets.
 *
 * Palette notes:
 * - Light palettes use medium/saturated tones so particles stay visible on white or
 *   off-white composers (plain white snow would disappear on a light background).
 * - Dark palettes use softer, lower-alpha luminous tones so they never glare on dark
 *   surfaces.
 * All physics values are expressed in CSS pixels per second.
 */
import type { ParticleShape, SeasonPreset } from './types';
export declare const BUILTIN_SEASON_IDS: readonly ["spring", "summer", "autumn", "winter"];
export type BuiltinSeasonId = (typeof BUILTIN_SEASON_IDS)[number];
export declare const PARTICLE_SHAPES: readonly ParticleShape[];
/** Built-in preset used as the inheritance base for each particle shape. */
export declare const SHAPE_BASE: Record<ParticleShape, BuiltinSeasonId>;
export declare const BUILTIN_PRESETS: Record<BuiltinSeasonId, SeasonPreset>;
