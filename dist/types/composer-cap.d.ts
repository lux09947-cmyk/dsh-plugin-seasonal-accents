/**
 * seasonal-accents — composer top-edge SVG decoration + hover "hide accents" button.
 *
 * The SVG is generated with deterministic pseudo-random ornament placement from the
 * active preset's edge palette. Every generated node uses the `sa-` class prefix and
 * the decoration layer is purely decorative (aria-hidden, pointer-events: none).
 */
import type { ResolvedTheme, SeasonPreset } from './types';
export interface ComposerCapOptions {
    ownerDocument?: Document;
    onHide: () => void;
    floatingButton?: boolean;
    hideLabel?: string;
}
export interface ComposerCapController {
    readonly edgeEl: SVGSVGElement;
    readonly buttonEl: HTMLButtonElement;
    update(preset: SeasonPreset | null, theme: ResolvedTheme, showEdge: boolean, showHideButton: boolean, hostWidth: number): void;
    destroy(): void;
}
export declare function createComposerCap(options: ComposerCapOptions): ComposerCapController;
