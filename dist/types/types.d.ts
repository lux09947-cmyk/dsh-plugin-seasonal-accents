/**
 * seasonal-accents — public type definitions.
 *
 * Zero runtime dependencies. This file is type-only and is erased at build time.
 */
/** Built-in season ids plus any user-defined preset id. */
export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter' | (string & {});
/** `auto` follows the calendar, `manual` pins `config.season`, `off` hides everything. */
export type AccentMode = 'auto' | 'manual' | 'off';
/** `auto` follows `data-theme` (html/body) first, then `prefers-color-scheme`. */
export type ThemeMode = 'light' | 'dark' | 'auto';
/** Resolved theme actually used for palette selection. */
export type ResolvedTheme = 'light' | 'dark';
export type ParticleShape = 'petal' | 'firefly' | 'leaf' | 'snow';
/** Inclusive month/day window. `start > end` means the window crosses New Year. */
export interface DateRange {
    startMonth: number;
    startDay: number;
    endMonth: number;
    endDay: number;
}
export interface PaletteTokens {
    /** CSS colors for particles. Must contain at least one valid color. */
    particles: string[];
    /** Main color of the composer top-edge decoration. */
    edgeFill: string;
    /** Soft glow color for the composer edge (usually an rgba() color). */
    edgeGlow: string;
    /** Min / max base alpha applied to particles (0-1). */
    alphaRange: [number, number];
}
export interface SeasonPreset {
    id: SeasonId;
    /** Display name, e.g. "冬雪". */
    label: string;
    shape: ParticleShape;
    dateRanges: DateRange[];
    /** Suggested ambient particle count (24-48 for built-ins). */
    defaultCount: number;
    /** Vertical speed range in CSS px/s. Fireflies may use negative values. */
    speedY: [number, number];
    /** Horizontal drift range in CSS px/s (may be negative). */
    driftX: [number, number];
    /** Particle radius / half-size range in CSS px. */
    size: [number, number];
    /** Gravity acceleration (px/s^2) used for typing-burst particles. */
    burstGravity: number;
    palettes: {
        light: PaletteTokens;
        dark: PaletteTokens;
    };
}
/** Shape accepted for custom presets: partial fields plus a required `id`. */
export type CustomPresetInput = Partial<SeasonPreset> & {
    id: string;
};
export interface SeasonalAccentsConfig {
    mode: AccentMode;
    /** Effective in `manual` mode. */
    season: SeasonId;
    /** `auto` follows prefers-color-scheme or data-theme. */
    theme: ThemeMode;
    /** 0.25 - 1.5 multiplier, default 1. */
    density: number;
    /** Whether the composer top-edge decoration is shown. */
    composerEdge: boolean;
    /** Whether input / keydown triggers falling bursts. */
    typingBurst: boolean;
    /** Whether the hover "hide accents" button is rendered. */
    showHideButton: boolean;
    /** localStorage key, default 'dsh.seasonalAccents'. */
    storageKey?: string;
    /** Extra presets, or partial overrides of a built-in preset keyed by id. */
    customPresets?: Record<string, CustomPresetInput>;
}
export interface SeasonalAccentsController {
    getConfig(): SeasonalAccentsConfig;
    getActiveSeason(): SeasonPreset | null;
    updateConfig(patch: Partial<SeasonalAccentsConfig>): void;
    setMode(mode: AccentMode): void;
    setSeason(season: SeasonId): void;
    triggerBurst(rect?: DOMRect, count?: number): void;
    destroy(): void;
}
export interface SeasonalAccentsOptions {
    /** Target composer container (optional; without it a fixed viewport layer is used). */
    composerEl?: HTMLElement | null;
    /** Element whose `input` / `keydown` events trigger bursts (optional). */
    inputEl?: HTMLElement | null;
    initialConfig?: Partial<SeasonalAccentsConfig>;
    onConfigChange?: (config: SeasonalAccentsConfig) => void;
}
/** Layout mode: overlaying a composer container, or a fixed full-viewport layer. */
export type AccentLayout = 'composer' | 'viewport';
/** Minimal rectangle shape accepted by the canvas renderer (DOMRect is compatible). */
export interface RectLike {
    left: number;
    top: number;
    width: number;
    height: number;
}
