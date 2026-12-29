import type { SceneBackground } from './background';

/** Shading choices available to the Render workspace. */
export type RenderShading = 'lit' | 'texture' | 'solid';

/** Upscaling filter used between virtual and output resolution. */
export type RenderUpscale = 'nearest' | 'smooth';

/** Direct-shadow strategy for clean final renders. Preview always uses PCF. */
export type RenderShadowMode = 'pcf' | 'raytraced' | 'baked';

/** Clip planes used by the clean-render camera for perspective output. */
export const RENDER_PERSPECTIVE_NEAR = 0.01;
export const RENDER_PERSPECTIVE_FAR = 500;

/** Clip planes used by the clean-render camera for orthographic output. */
export const RENDER_ORTHOGRAPHIC_NEAR = 0.01;
export const RENDER_ORTHOGRAPHIC_FAR = 1000;

/** Clean still-frame request. Dimensions are explicit and independent of the viewport. */
/** Camera pose and projection used by one clean render. */
export interface RenderCameraPose {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly fov: number;
  readonly projection?: 'perspective' | 'orthographic';
  /** Vertical orthographic view size in scene meters. */
  readonly orthoScale?: number;
}

export interface RenderStillOptions {
  readonly width: number;
  readonly height: number;
  readonly shading: RenderShading;
  readonly shadowMode?: RenderShadowMode;
  readonly camera: RenderCameraPose;
  readonly transparent: boolean;
  readonly background: SceneBackground;
}
