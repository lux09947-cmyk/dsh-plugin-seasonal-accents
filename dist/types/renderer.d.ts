/**
 * seasonal-accents — Canvas 2D particle engine.
 *
 * Highlights:
 * - Ambient particles per shape: petal / firefly / leaf / snow.
 * - Firefly glow is a radial gradient (no canvas shadow blur anywhere).
 * - Typing bursts are throttled (>= 120 ms) and capped at 60 live burst particles.
 * - The renderer never owns timers: the controller drives start/stop around
 *   visibilitychange, reduced-motion and mode changes.
 */
import type { PaletteTokens, RectLike, SeasonPreset } from './types';
export declare const BURST_THROTTLE_MS = 120;
export declare const MAX_BURST_PARTICLES = 60;
export declare const MAX_AMBIENT_PARTICLES = 120;
export declare class ParticleRenderer {
    private readonly canvas;
    private readonly ctx;
    /** Canvas CSS size in px. */
    private width;
    private height;
    private preset;
    private palette;
    private density;
    private ambient;
    private bursts;
    private rafId;
    private running;
    private lastTime;
    private lastBurstAt;
    private readonly rgbCache;
    private snowBins;
    private snowCaps;
    private snowWidth;
    private cornerLeft;
    private cornerRight;
    private draining;
    private ambientFade;
    private normalizeCtx;
    private normalizeTried;
    constructor(canvas: HTMLCanvasElement);
    getAmbientCount(): number;
    getBurstCount(): number;
    isRunning(): boolean;
    /**
     * Fade airborne particles out smoothly without freezing them in mid-air.
     * Once faded out (and bursts complete), the loop stops itself while keeping
     * the accumulated snowbank resting statically on the composer edge.
     */
    setDraining(active: boolean): void;
    getSize(): {
        width: number;
        height: number;
    };
    /** Set the host composer's top-left / top-right corner radii so snow stays strictly on the flat edge. */
    setCornerRadii(left: number, right: number): void;
    /**
     * Apply the active preset and theme palette.
     * Passing (null, null) clears everything and stops the loop.
     * Re-applying the same preset object (e.g. density/theme change) keeps the
     * ambient particles alive instead of reseeding them.
     */
    setPreset(preset: SeasonPreset | null, palette: PaletteTokens | null, density: number): void;
    private targetAmbientCount;
    private seedAmbient;
    private reconcileAmbientCount;
    private spawnAmbient;
    /**
     * Resize the backing store. `dpr` is supplied by the controller as
     * Math.min(window.devicePixelRatio || 1, 2).
     */
    resize(cssWidth: number, cssHeight: number, dpr: number): void;
    start(): void;
    stop(): void;
    /** Stop, drop all particles and wipe the canvas (used for reduced motion / off). */
    clear(): void;
    destroy(): void;
    private clearCanvas;
    private frame;
    private update;
    /**
     * Spawn a burst of temporary particles with gravity. Throttled to one call per
     * BURST_THROTTLE_MS (120 ms) and hard-capped at MAX_BURST_PARTICLES (60) live
     * burst particles. Returns whether particles were spawned.
     */
    triggerBurst(rect?: DOMRect | RectLike | null, count?: number): boolean;
    private draw;
    private drawShape;
    private snowEdgePads;
    private snowTaper;
    private ensureSnowBins;
    private snowHeightAt;
    private depositSnow;
    private erodeSnow;
    private spawnLandingDust;
    private drawSnowBank;
    private rgbOf;
    /** Resolve named / hsl colors through a detached 1x1 canvas when parsing fails. */
    private normalizeColorWithCanvas;
}
