/**
 * seasonal-accents — configurable multi-season accent layer for composers.
 *
 * Zero runtime dependencies. Browser-only: import is safe during SSR, but
 * `createSeasonalAccents()` must be called in a DOM environment.
 */
import { BUILTIN_PRESETS, BUILTIN_SEASON_IDS } from './presets';
import { BURST_THROTTLE_MS, MAX_BURST_PARTICLES } from './renderer';
import { DEFAULT_STORAGE_KEY, DENSITY_MAX, DENSITY_MIN } from './scheduler';
import type { AccentLayout, AccentMode, CustomPresetInput, DateRange, PaletteTokens, ParticleShape, ResolvedTheme, RectLike, SeasonId, SeasonPreset, SeasonalAccentsConfig, SeasonalAccentsController, SeasonalAccentsOptions, ThemeMode } from './types';
export type { AccentLayout, AccentMode, CustomPresetInput, DateRange, PaletteTokens, ParticleShape, ResolvedTheme, RectLike, SeasonId, SeasonPreset, SeasonalAccentsConfig, SeasonalAccentsController, SeasonalAccentsOptions, ThemeMode, };
/** Re-export a few useful constants alongside the controller. */
export { BUILTIN_PRESETS, BUILTIN_SEASON_IDS, BURST_THROTTLE_MS, DEFAULT_STORAGE_KEY, DENSITY_MAX, DENSITY_MIN, MAX_BURST_PARTICLES, };
/**
 * Create a seasonal accent controller.
 *
 * - With `composerEl` (a container, not a form control) the canvas overlays that
 *   composer and the seasonal top-edge decoration hugs its top border.
 * - Without a usable composer container the particles cover the viewport as a
 *   fixed, click-through layer.
 *
 * The returned controller owns every DOM node, timer, observer and listener it
 * creates; call `destroy()` to remove them all.
 */
export declare function createSeasonalAccents(options?: SeasonalAccentsOptions): SeasonalAccentsController;
export default createSeasonalAccents;
