import {
  CanvasTexture,
  Color,
  FrontSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  LineBasicMaterial,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NearestFilter,
  RepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  type Texture
} from 'three';
import type { Theme } from '../../design/theme';
import type { FogSettings } from './fog';

/** Shared viewport materials. */
export interface ViewportMaterials {
  readonly solid: MeshLambertMaterial;
  readonly lit: MeshLambertMaterial;
  readonly ps1: ShaderMaterial;
  readonly wire: LineBasicMaterial;
  readonly wireOverlay: LineBasicMaterial;
  readonly wireTube: MeshBasicMaterial;
  readonly wireOverlayTube: MeshBasicMaterial;
  readonly ps1Texture: Texture;
  readonly litTexture: Texture;
}

/** PS1-specific uniforms kept on the material for lightweight runtime toggles. */
export interface Ps1Uniforms {
  uMap: { value: Texture | null };
  uTint: { value: Color };
  uSnapResolution: { value: Vector2 };
  uSnapEnabled: { value: number };
  uAffineEnabled: { value: number };
  uAlphaCutoff: { value: number };
  uAlphaBlend: { value: number };
  uFogEnabled: { value: number };
  uFogColor: { value: Color };
  uFogNear: { value: number };
  uFogFar: { value: number };
  uFogDensity: { value: number };
  uFogMode: { value: number };
}

/**
 * Build the procedural checker used by the viewport material fixture.
 *
 * This is a viewport material fixture, not a document texture. The later
 * texture stack will replace it with authored layers. A visible checker is
 * important because it makes affine UV swimming and nearest-filter crunch
 * observable while moving the camera.
 */
function createCheckerTexture(theme: Theme, nearest: boolean): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Unable to create the checker texture canvas.');
  }

  const cells = 4;
  const cellSize = canvas.width / cells;
  for (let y = 0; y < cells; y += 1) {
    for (let x = 0; x < cells; x += 1) {
      context.fillStyle =
        (x + y) % 2 === 0 ? theme.textureA.css : theme.textureB.css;
      context.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.name = nearest ? 'loupoli-checker-ps1' : 'loupoli-checker-lit';
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 1;
  if (nearest) {
    texture.magFilter = NearestFilter;
    texture.minFilter = NearestFilter;
    texture.generateMipmaps = false;
  } else {
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
  }
  texture.needsUpdate = true;
  return texture;
}

/**
 * The custom PS1 unlit material.
 *
 * Vertices are snapped to a virtual low-resolution raster after projection but
 * before the perspective divide is committed, and affine UVs are reconstructed
 * manually because GLSL ES 3.00 has no `noperspective` qualifier.
 */
export function createPs1Material(texture: Texture): ShaderMaterial {
  const material = new ShaderMaterial({
    name: 'loupoli-ps1-unlit',
    side: FrontSide,    transparent: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      #include <batching_pars_vertex>
      uniform vec2 uSnapResolution;
      uniform float uSnapEnabled;

      varying vec2 vUv;
      varying vec2 vAffineUv;
      varying float vAffineW;
      varying vec3 vColor;
      varying float vFogDepth;
      attribute vec3 color;

      void main() {
        #include <batching_vertex>
        vec4 localPosition = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          localPosition = instanceMatrix * localPosition;
        #endif
        #ifdef USE_BATCHING
          localPosition = batchingMatrix * localPosition;
        #endif
        vec4 mvPosition = modelViewMatrix * localPosition;
        vec4 clip = projectionMatrix * mvPosition;

        // Quantize in normalized device coordinates, then reconstruct clip
        // space with the original w. Keeping w untouched preserves clipping and
        // depth while giving the characteristic PS1 vertex wobble.
        // Only snap vertices in front of the camera. Vertices with tiny or
        // negative w are at or behind the near plane: their projected NDC is
        // undefined or unstable, and snapping them produces huge clip-space
        // coordinates that can cover the whole frame after clipping. Leave
        // them untouched so the hardware clipper handles them.
        if (uSnapEnabled > 0.5 && clip.w > 0.00001) {
          vec2 halfResolution = max(uSnapResolution * 0.5, vec2(1.0));
          vec2 ndc = clip.xy / clip.w;
          ndc = floor(ndc * halfResolution + 0.5) / halfResolution;
          clip.xy = ndc * clip.w;
        }

        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = color * instanceColor;
        #else
          vColor = color;
        #endif
        // Dividing these two perspective-correct varyings in the fragment
        // shader cancels perspective correction and yields affine UV mapping.
        vAffineUv = uv * clip.w;
        vAffineW = clip.w;
        vFogDepth = -mvPosition.z;

        gl_Position = clip;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uTint;
      uniform float uAffineEnabled;
      uniform float uAlphaCutoff;
      uniform float uAlphaBlend;
      uniform float uFogEnabled;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uFogDensity;
      uniform float uFogMode;

      varying vec2 vUv;
      varying vec2 vAffineUv;
      varying float vAffineW;
      varying vec3 vColor;
      varying float vFogDepth;

      void main() {
        vec2 uv = uAffineEnabled > 0.5 ? vAffineUv / vAffineW : vUv;
        vec4 texel = texture2D(uMap, uv);
        if (uAlphaCutoff > 0.0 && texel.a < uAlphaCutoff) {
          discard;
        }
        float outAlpha = uAlphaBlend > 0.5 ? texel.a : 1.0;
        vec3 color = texel.rgb * uTint * vColor;
        if (uFogEnabled > 0.5) {
          float fog = uFogMode > 0.5
            ? 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth)
            : clamp((vFogDepth - uFogNear) / max(uFogFar - uFogNear, 0.0001), 0.0, 1.0);
          color = mix(color, uFogColor, fog);
        }
        gl_FragColor = vec4(color, outAlpha);

        #include <colorspace_fragment>
      }
    `,
    uniforms: {
      uMap: { value: texture },
      uTint: { value: new Color(1, 1, 1) },
      uSnapResolution: { value: new Vector2(320, 240) },
      uSnapEnabled: { value: 0 },
      uAffineEnabled: { value: 0 },
      uAlphaCutoff: { value: 0 },
      uAlphaBlend: { value: 0 },
      uFogEnabled: { value: 0 },
      uFogColor: { value: new Color('#20242a') },
      uFogNear: { value: 4 },
      uFogFar: { value: 28 },
      uFogDensity: { value: 0.08 },
      uFogMode: { value: 0 }
    } satisfies Ps1Uniforms & Record<string, unknown>
  });

  return material;
}

/** PS1 unlit material with skeletal position deformation enabled. */
export function createSkinnedPs1Material(
  texture: Texture,
  tint: Color
): ShaderMaterial {
  return new ShaderMaterial({
    name: 'loupoli-ps1-skinned',
    side: FrontSide,
    transparent: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      uniform vec2 uSnapResolution;
      uniform float uSnapEnabled;

      varying vec2 vUv;
      varying vec2 vAffineUv;
      varying float vAffineW;
      varying float vFogDepth;

      void main() {
        vec3 transformed = position;
        #ifdef USE_SKINNING
          #include <skinbase_vertex>
          #include <skinning_vertex>
        #endif
        vec4 localPosition = vec4(transformed, 1.0);
        vec4 mvPosition = modelViewMatrix * localPosition;
        vec4 clip = projectionMatrix * mvPosition;

        // Only snap vertices in front of the camera. Vertices with tiny or
        // negative w are at or behind the near plane: their projected NDC is
        // undefined or unstable, and snapping them produces huge clip-space
        // coordinates that can cover the whole frame after clipping. Leave
        // them untouched so the hardware clipper handles them.
        if (uSnapEnabled > 0.5 && clip.w > 0.00001) {
          vec2 halfResolution = max(uSnapResolution * 0.5, vec2(1.0));
          vec2 ndc = clip.xy / clip.w;
          ndc = floor(ndc * halfResolution + 0.5) / halfResolution;
          clip.xy = ndc * clip.w;
        }

        vUv = uv;
        vAffineUv = uv * clip.w;
        vAffineW = clip.w;
        vFogDepth = -mvPosition.z;
        gl_Position = clip;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uTint;
      uniform float uAffineEnabled;
      uniform float uAlphaCutoff;
      uniform float uAlphaBlend;
      uniform float uFogEnabled;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uFogDensity;
      uniform float uFogMode;

      varying vec2 vUv;
      varying vec2 vAffineUv;
      varying float vAffineW;
      varying float vFogDepth;

      void main() {
        vec2 uv = uAffineEnabled > 0.5 ? vAffineUv / vAffineW : vUv;
        vec4 texel = texture2D(uMap, uv);
        if (uAlphaCutoff > 0.0 && texel.a < uAlphaCutoff) {
          discard;
        }
        float outAlpha = uAlphaBlend > 0.5 ? texel.a : 1.0;
        vec3 color = texel.rgb * uTint;
        if (uFogEnabled > 0.5) {
          float fog = uFogMode > 0.5
            ? 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth)
            : clamp((vFogDepth - uFogNear) / max(uFogFar - uFogNear, 0.0001), 0.0, 1.0);
          color = mix(color, uFogColor, fog);
        }
        gl_FragColor = vec4(color, outAlpha);

        #include <colorspace_fragment>
      }
    `,
    uniforms: {
      uMap: { value: texture },
      uTint: { value: tint.clone() },
      uSnapResolution: { value: new Vector2(320, 240) },
      uSnapEnabled: { value: 0 },
      uAffineEnabled: { value: 0 },
      uAlphaCutoff: { value: 0 },
      uAlphaBlend: { value: 0 },
      uFogEnabled: { value: 0 },
      uFogColor: { value: new Color('#20242a') },
      uFogNear: { value: 4 },
      uFogFar: { value: 28 },
      uFogDensity: { value: 0.08 },
      uFogMode: { value: 0 }
    } satisfies Ps1Uniforms & Record<string, unknown>
  });
}

/** Construct the four viewport material paths plus their shared helpers. */
export function createViewportMaterials(theme: Theme): ViewportMaterials {
  const ps1Texture = createCheckerTexture(theme, true);
  const litTexture = createCheckerTexture(theme, false);

  const solid = new MeshLambertMaterial({
    name: 'loupoli-solid',
    color: theme.solidMaterial.color,
    vertexColors: true,
    flatShading: false,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1
  });

  const lit = new MeshLambertMaterial({
    name: 'loupoli-lit',
    color: new Color(1, 1, 1),
    map: litTexture,
    vertexColors: true,
    flatShading: false,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1
  });

  const wire = new LineBasicMaterial({
    name: 'loupoli-wire',
    fog: false,
    color: theme.wireframe.color,
    transparent: true,
    opacity: Math.max(theme.wireframe.alpha, 0.55),
    depthWrite: false,
    toneMapped: false
  });
  const wireOverlay = new LineBasicMaterial({
    name: 'loupoli-wire-front',
    fog: false,
    color: theme.wireframe.color,
    transparent: true,
    opacity: Math.max(theme.wireframe.alpha, 0.7),
    depthTest: true,
    depthWrite: false,
    toneMapped: false
  });
  const wireTube = new MeshBasicMaterial({
    name: 'loupoli-wire-tube',
    fog: false,
    color: theme.wireframe.color,
    transparent: true,
    opacity: Math.max(theme.wireframe.alpha, 0.55),
    depthWrite: false,
    toneMapped: false
  });
  const wireOverlayTube = new MeshBasicMaterial({
    name: 'loupoli-wire-front-tube',
    fog: false,
    color: theme.wireframe.color,
    transparent: true,
    opacity: Math.max(theme.wireframe.alpha, 0.7),
    depthTest: true,
    depthWrite: false,
    toneMapped: false
  });


  return {
    solid,
    lit,
    ps1: createPs1Material(ps1Texture),
    wire,
    wireOverlay,
    wireTube,
    wireOverlayTube,
    ps1Texture,
    litTexture
  };
}

/** Dispose every material/texture produced by the factory. */
export function disposeViewportMaterials(materials: ViewportMaterials): void {
  materials.solid.dispose();
  materials.lit.dispose();
  materials.ps1.dispose();
  materials.wire.dispose();
  materials.wireOverlay.dispose();
  materials.wireTube.dispose();
  materials.wireOverlayTube.dispose();
  materials.ps1Texture.dispose();
  materials.litTexture.dispose();
}

/** Apply scene fog to a PS1 ShaderMaterial, including double-sided clones. */
export function applyPs1Fog(
  material: ShaderMaterial,
  fog: FogSettings
): void {
  const uniforms = material.uniforms as unknown as Ps1Uniforms;
  uniforms.uFogEnabled.value = fog.enabled ? 1 : 0;
  uniforms.uFogColor.value.set(fog.color);
  uniforms.uFogNear.value = fog.near;
  uniforms.uFogFar.value = fog.far;
  uniforms.uFogDensity.value = fog.density;
  uniforms.uFogMode.value = fog.mode === 'exp2' ? 1 : 0;
}
