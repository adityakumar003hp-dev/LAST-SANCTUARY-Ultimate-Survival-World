import * as THREE from 'three';
import { getWaterRippleNormalMap } from '../../utils/proceduralTextures';

/**
 * Shared global shader uniforms updated once per frame with zero allocations.
 * Drives synchronized wind gusts, rain wetness & puddles, solar scattering, and lightning flashes
 * across terrain, water, vegetation, and cinematic post-processing.
 */
export const RealismShaderGlobals = {
  uTime: { value: 0 },
  uWindStrength: { value: 0.75 },
  uWetness: { value: 0.0 },
  uRainIntensity: { value: 0.0 },
  uLightningFlash: { value: 0.0 },
  uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
  uSunColor: { value: new THREE.Color(0xfff6e5) },
  uHorizonColor: { value: new THREE.Color(0xb8d9f0) },
};

const GLSL_NOISE_HELPERS = /* glsl */ `
float rHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float rVNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(rHash21(i + vec2(0.0, 0.0)), rHash21(i + vec2(1.0, 0.0)), u.x),
    mix(rHash21(i + vec2(0.0, 1.0)), rHash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float rFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * rVNoise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}
`;

/**
 * Upgrades any terrain MeshStandardMaterial with:
 * 1) Multi-scale world-space noise breakup (kills tiling across 260m+ expanses)
 * 2) Steep cliff strata & micro-gravel shading
 * 3) Dynamic Rain Wetness & Specular Puddle Pools driven by uWetness
 */
export function enhanceTerrainMaterialWithRealism(mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  mat.customProgramCacheKey = () => 'terrain_realism_v3';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = RealismShaderGlobals.uTime;
    shader.uniforms.uWetness = RealismShaderGlobals.uWetness;
    shader.uniforms.uRainIntensity = RealismShaderGlobals.uRainIntensity;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRealWorldPos;
        varying vec3 vRealWorldNorm;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 rWorldPos = modelMatrix * vec4(transformed, 1.0);
        vRealWorldPos = rWorldPos.xyz;
        vec3 rawWorldNorm = mat3(modelMatrix) * objectNormal;
        vRealWorldNorm = length(rawWorldNorm) > 0.0001 ? normalize(rawWorldNorm) : vec3(0.0, 1.0, 0.0);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWetness;
        uniform float uRainIntensity;
        varying vec3 vRealWorldPos;
        varying vec3 vRealWorldNorm;
        ${GLSL_NOISE_HELPERS}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float camDist = length(vRealWorldPos - cameraPosition);
        float nearDetailFade = 1.0 - smoothstep(28.0, 95.0, camDist);
        float midDetailFade = 1.0 - smoothstep(70.0, 240.0, camDist);
        float slopeAmt = clamp((0.86 - vRealWorldNorm.y) * 3.5, 0.0, 1.0);

        float rMacro = rFbm(vRealWorldPos.xz * 0.042);
        float rMid = (midDetailFade > 0.01 || slopeAmt > 0.02) ? rFbm(vRealWorldPos.xz * 0.36) : 0.5;
        float rMicro = (nearDetailFade > 0.01) ? mix(0.5, rVNoise(vRealWorldPos.xz * 4.2), nearDetailFade) : 0.5;
        float rDetail = 0.80 + rMacro * 0.24 + (rMid - 0.5) * 0.20 * midDetailFade + (rMicro - 0.5) * 0.14;
        diffuseColor.rgb *= rDetail;

        // Horizontal geological strata bands & mineral weathering on steep rock faces
        if (slopeAmt > 0.02) {
          float strata = 0.82 + 0.30 * sin(vRealWorldPos.y * 5.4 + rMid * 4.6 + rMacro * 2.1);
          diffuseColor.rgb *= mix(1.0, strata, slopeAmt);
        }

        // Rain wetness absorption, organic puddle pools & active raindrop ripples
        float flatMask = smoothstep(0.86, 0.96, vRealWorldNorm.y) * smoothstep(-0.2, 0.35, vRealWorldPos.y);
        float puddleMask = 0.0;
        if (uWetness > 0.01 && flatMask > 0.01) {
          float puddleNoise = rFbm(vRealWorldPos.xz * 0.16);
          puddleMask = smoothstep(0.56 - uWetness * 0.18, 0.70 - uWetness * 0.12, puddleNoise) * flatMask * uWetness;
          diffuseColor.rgb *= mix(1.0, 0.60, uWetness * 0.85);
          diffuseColor.rgb *= mix(1.0, 0.70, puddleMask);

          if (puddleMask > 0.06 && uRainIntensity > 0.02 && camDist < 55.0) {
            vec2 prg = vRealWorldPos.xz * 2.15;
            vec2 pCell = floor(prg);
            vec2 pLocal = fract(prg) - 0.5;
            float pRnd = rHash21(pCell);
            float pPhase = fract(uTime * 2.1 + pRnd * 6.283);
            float pRing = smoothstep(0.055, 0.0, abs(length(pLocal) - pPhase * 0.45)) * (1.0 - pPhase);
            diffuseColor.rgb += vec3(0.14, 0.17, 0.20) * pRing * puddleMask * uRainIntensity * nearDetailFade;
          }
        }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // Screen-space micro-relief perturbation from multi-octave world noise (zero extra texture fetch)
        if (nearDetailFade > 0.02) {
          float microBump = (rMid - 0.5) * 0.08 + (rMicro - 0.5) * 0.05;
          vec3 dpdx = dFdx(vViewPosition);
          vec3 dpdy = dFdy(vViewPosition);
          float dbdx = dFdx(microBump);
          float dbdy = dFdy(microBump);
          vec3 surfCrossX = cross(normal, dpdy);
          vec3 surfCrossY = cross(dpdx, normal);
          float det = dot(dpdx, surfCrossX);
          if (abs(det) > 1e-6) {
            vec3 bumpPerturb = sign(det) * (dbdx * surfCrossX + dbdy * surfCrossY);
            float perturbStrength = mix(0.28, 0.05, puddleMask) * nearDetailFade;
            normal = normalize(abs(det) * normal - perturbStrength * bumpPerturb);
          }
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (0.5 - rMicro) * 0.11 * nearDetailFade, 0.05, 1.0);
        if (uWetness > 0.01) {
          roughnessFactor = mix(roughnessFactor, 0.30, uWetness * 0.62);
          roughnessFactor = mix(roughnessFactor, 0.035, puddleMask);
        }`
      );
  };
  return mat;
}

const SHARED_WATER_MATS = new Map<string, THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial>();

/**
 * Photorealistic Gerstner Wave + Fresnel Sky Reflection + Sun Specular Glitter + Rain Ripple Water Material
 * Pooled per color/mode to eliminate shader recompiles across streamed chunks.
 */
export function createRealisticWaterMaterial(
  waterColorHex: number = 0x154d69,
  isPool: boolean = false,
  usePhysicalClearcoat: boolean = true
): THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial {
  const poolKey = `${waterColorHex}_${isPool ? 1 : 0}_${usePhysicalClearcoat ? 1 : 0}`;
  const cached = SHARED_WATER_MATS.get(poolKey);
  if (cached) return cached;

  const rippleNormal = getWaterRippleNormalMap();
  rippleNormal.wrapS = THREE.RepeatWrapping;
  rippleNormal.wrapT = THREE.RepeatWrapping;
  if (!isPool && rippleNormal.repeat.x < 8) {
    rippleNormal.repeat.set(16, 16);
  }

  const commonParams: THREE.MeshStandardMaterialParameters = {
    color: waterColorHex,
    roughness: isPool ? 0.05 : 0.07,
    metalness: 0.08,
    envMapIntensity: 1.65,
    normalMap: rippleNormal,
    normalScale: new THREE.Vector2(isPool ? 0.45 : 1.05, isPool ? 0.45 : 1.05),
    transparent: true,
    opacity: isPool ? 0.82 : 0.88,
  };

  const mat = usePhysicalClearcoat
    ? new THREE.MeshPhysicalMaterial({
        ...commonParams,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        ior: 1.333,
        reflectivity: 0.94,
      })
    : new THREE.MeshStandardMaterial(commonParams);

  const ampScale = isPool ? 0.16 : 1.0;
  mat.customProgramCacheKey = () =>
    `${isPool ? 'realistic_pool_water_v4' : 'realistic_river_water_v4'}_${usePhysicalClearcoat ? 'phys' : 'std'}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = RealismShaderGlobals.uTime;
    shader.uniforms.uWindStrength = RealismShaderGlobals.uWindStrength;
    shader.uniforms.uRainIntensity = RealismShaderGlobals.uRainIntensity;
    shader.uniforms.uSunDir = RealismShaderGlobals.uSunDir;
    shader.uniforms.uSunColor = RealismShaderGlobals.uSunColor;
    shader.uniforms.uHorizonColor = RealismShaderGlobals.uHorizonColor;
    shader.uniforms.uAmpScale = { value: ampScale };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWindStrength;
        uniform float uAmpScale;
        varying vec3 vWaterWorldPos;
        varying vec3 vWaterWorldNormal;
        varying float vWaveCrest;`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec4 wBasePos = modelMatrix * vec4(position, 1.0);
        float wt = uTime * (0.9 + uWindStrength * 0.35);
        float a1 = 0.068 * uAmpScale * (0.8 + uWindStrength * 0.35);
        float a2 = 0.040 * uAmpScale * (0.8 + uWindStrength * 0.35);
        float a3 = 0.020 * uAmpScale * (0.8 + uWindStrength * 0.35);
        float a4 = 0.012 * uAmpScale * (0.8 + uWindStrength * 0.35);
        float p1 = dot(wBasePos.xz, vec2(0.42, 0.26)) + wt * 1.65;
        float p2 = dot(wBasePos.xz, vec2(-0.31, 0.58)) - wt * 1.25;
        float p3 = dot(wBasePos.xz, vec2(0.85, -0.45)) + wt * 2.2;
        float p4 = dot(wBasePos.xz, vec2(-0.72, -0.68)) + wt * 2.75;
        float dx = cos(p1) * 0.42 * a1 - cos(p2) * 0.31 * a2 + cos(p3) * 0.85 * a3 - cos(p4) * 0.72 * a4;
        float dz = cos(p1) * 0.26 * a1 + cos(p2) * 0.58 * a2 - cos(p3) * 0.45 * a3 - cos(p4) * 0.68 * a4;
        objectNormal = normalize(vec3(-dx, 1.0, -dz));
        vWaterWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float wh = sin(p1) * a1 + sin(p2) * a2 + sin(p3) * a3 + sin(p4) * a4;
        transformed.y += wh;
        vWaveCrest = clamp((wh / max(0.001, a1 + a2 + a3)) * 0.5 + 0.5, 0.0, 1.0);`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uRainIntensity;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uHorizonColor;
        varying vec3 vWaterWorldPos;
        varying vec3 vWaterWorldNormal;
        varying float vWaveCrest;
        ${GLSL_NOISE_HELPERS}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 wDeltaCam = cameraPosition - vWaterWorldPos;
        float wCamDistSq = dot(wDeltaCam, wDeltaCam);
        if (wCamDistSq < 25600.0) {
          // Animated dual-layer caustic shimmer + deep absorption tint (within 160m)
          float c1 = rVNoise(vWaterWorldPos.xz * 1.35 + vec2(uTime * 0.45, -uTime * 0.32));
          float c2 = rVNoise(vWaterWorldPos.xz * 2.45 - vec2(uTime * 0.38, uTime * 0.52));
          float caustic = pow(clamp(c1 * c2 * 2.25, 0.0, 1.0), 2.1);
          diffuseColor.rgb += vec3(0.08, 0.24, 0.26) * caustic;

          // Subtle wind chop foam on high wave crests
          float crestFoam = smoothstep(0.74, 0.95, vWaveCrest) * smoothstep(0.42, 0.78, c1);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.89, 0.94), crestFoam * 0.36);

          // Expanding concentric raindrop rings during rain / thunderstorms (within 65m)
          if (uRainIntensity > 0.02 && wCamDistSq < 4225.0) {
            vec2 rg = vWaterWorldPos.xz * 1.75;
            vec2 cell = floor(rg);
            vec2 local = fract(rg) - 0.5;
            float rnd = rHash21(cell);
            float phase = fract(uTime * 1.95 + rnd * 6.283);
            float dist = length(local);
            float ring = smoothstep(0.048, 0.0, abs(dist - phase * 0.48)) * (1.0 - phase);
            diffuseColor.rgb += vec3(0.35, 0.46, 0.54) * ring * uRainIntensity * 0.78;
          }
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 wRawView = cameraPosition - vWaterWorldPos;
        vec3 wViewDir = normalize(length(wRawView) > 0.001 ? wRawView : vec3(0.0, 1.0, 0.0));
        vec3 wNormal = normalize(length(vWaterWorldNormal) > 0.001 ? vWaterWorldNormal : vec3(0.0, 1.0, 0.0));
        float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(wViewDir, wNormal), 0.0), 4.0);
        // Atmospheric sky Fresnel bounce
        totalEmissiveRadiance += uHorizonColor * fresnel * 0.36;
        // Crisp solar specular glitter across micro-waves
        vec3 safeSun = length(uSunDir) > 0.001 ? uSunDir : vec3(0.45, 0.72, 0.52);
        vec3 sunDirN = normalize(safeSun);
        vec3 halfVec = normalize(sunDirN + wViewDir + vec3(0.0, 0.0001, 0.0));
        float sparkle = pow(max(dot(wNormal, halfVec), 0.0), 150.0);
        totalEmissiveRadiance += uSunColor * min(sparkle * 1.05, 2.0);
        totalEmissiveRadiance = clamp(totalEmissiveRadiance, vec3(0.0), vec3(2.8));`
      );
  };

  mat.userData.__sharedResource = true;
  SHARED_WATER_MATS.set(poolKey, mat);
  return mat;
}

/**
 * Adds natural GPU wind sway & sunlit leaf translucency to tree canopies and instanced grass.
 */
export function applyFoliageWindShader(
  mat: THREE.MeshStandardMaterial,
  swayAmplitude: number = 0.14,
  isGrassBlade: boolean = false
): THREE.MeshStandardMaterial {
  mat.customProgramCacheKey = () => `foliage_wind_v2_${isGrassBlade ? 'grass' : 'tree'}_${swayAmplitude.toFixed(2)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = RealismShaderGlobals.uTime;
    shader.uniforms.uWindStrength = RealismShaderGlobals.uWindStrength;
    shader.uniforms.uWetness = RealismShaderGlobals.uWetness;
    shader.uniforms.uSunDir = RealismShaderGlobals.uSunDir;
    shader.uniforms.uSunColor = RealismShaderGlobals.uSunColor;
    shader.uniforms.uSwayAmp = { value: swayAmplitude };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWindStrength;
        uniform float uSwayAmp;
        varying vec3 vFoliageWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 fBase = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fBase = instanceMatrix * fBase;
        #endif
        vec4 fWorld = modelMatrix * fBase;
        float hFactor = ${isGrassBlade ? 'clamp(uv.y, 0.0, 1.0)' : 'clamp(transformed.y * 0.35, 0.0, 1.5)'};
        float gust = sin(uTime * 1.45 + fWorld.x * 0.18 + fWorld.z * 0.14) * 0.65
                   + sin(uTime * 3.1 + fWorld.x * 0.7 - fWorld.z * 0.6) * 0.35;
        float flutter = sin(uTime * 5.2 + position.x * 4.0 + position.z * 4.0) * 0.18;
        float swayAmt = (gust + flutter) * uSwayAmp * uWindStrength * hFactor * hFactor;
        transformed.x += swayAmt;
        transformed.z += swayAmt * 0.65;
        vFoliageWorldPos = fWorld.xyz + vec3(swayAmt, 0.0, swayAmt * 0.65);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWetness;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vFoliageWorldPos;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if (uWetness > 0.01) {
          roughnessFactor = mix(roughnessFactor, 0.28, uWetness * 0.55);
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Subtle subsurface backlit sun glow through leaves & grass tips
        vec3 fRawView = vFoliageWorldPos - cameraPosition;
        vec3 fViewDir = normalize(length(fRawView) > 0.001 ? fRawView : vec3(0.0, 0.0, 1.0));
        vec3 fSunDir = normalize(length(uSunDir) > 0.001 ? uSunDir : vec3(0.45, 0.72, 0.52));
        float sss = pow(clamp(dot(fViewDir, fSunDir), 0.0, 1.0), 3.6);
        totalEmissiveRadiance += clamp(diffuseColor.rgb * uSunColor * sss * 0.32, vec3(0.0), vec3(1.5));`
      );
  };
  return mat;
}

/**
 * Photorealistic Post-Processing Lens & Atmospheric Scattering Pass:
 * - Volumetric radial solar shafts (god rays) when looking toward the sun
 * - Subtle optical vignette & micro-contrast grading
 * - Dynamic sprint / damage / underwater chromatic dispersion
 * - Anti-banding sky dither + strict NaN/Inf safeguards against whiteout/blackout frames
 */
export const CinematicPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSunScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
    uSunShaftIntensity: { value: 0.18 },
    uSunColor: { value: new THREE.Color(0xffdfa8) },
    uChromatic: { value: 0.0006 },
    uVignette: { value: 0.22 },
    uContrast: { value: 1.055 },
    uSaturation: { value: 1.07 },
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uSunScreenPos;
    uniform float uSunShaftIntensity;
    uniform vec3 uSunColor;
    uniform float uChromatic;
    uniform float uVignette;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uTime;
    varying vec2 vUv;

    vec3 sanitizeHdr(vec3 c) {
      float rx = (c.r >= 0.0 && c.r <= 64.0) ? c.r : 0.0;
      float gx = (c.g >= 0.0 && c.g <= 64.0) ? c.g : 0.0;
      float bx = (c.b >= 0.0 && c.b <= 64.0) ? c.b : 0.0;
      return clamp(vec3(rx, gx, bx), vec3(0.0), vec3(8.0));
    }

    void main() {
      vec2 baseUv = clamp(vUv, vec2(0.001), vec2(0.999));
      vec2 toCenter = baseUv - 0.5;
      float radialDist = length(toCenter);

      // Subtle edge-weighted optical chromatic dispersion (fast single fetch when uChromatic <= 0.00015)
      vec3 centerSample = texture2D(tDiffuse, baseUv).rgb;
      vec3 col = centerSample;
      if (uChromatic > 0.00015) {
        vec2 caOffset = clamp(toCenter * radialDist * uChromatic, vec2(-0.012), vec2(0.012));
        float r = texture2D(tDiffuse, clamp(baseUv + caOffset, vec2(0.001), vec2(0.999))).r;
        float b = texture2D(tDiffuse, clamp(baseUv - caOffset, vec2(0.001), vec2(0.999))).b;
        col = vec3(r, centerSample.g, b);
      }
      col = sanitizeHdr(col);

      // Interleaved dither dot for smooth radial rays & zero gradient banding
      float frameDither = fract(sin(dot(baseUv * 800.0 + mod(uTime, 120.0) * 7.0, vec2(12.9898, 78.233))) * 43758.5453);

      // Volumetric radial sun-shaft scattering (8 interleaved samples when sun is in front of camera)
      bool sunPosValid =
        (uSunScreenPos.x >= -1.2 && uSunScreenPos.x <= 2.2) &&
        (uSunScreenPos.y >= -1.2 && uSunScreenPos.y <= 2.2);
      if (uSunShaftIntensity > 0.005 && sunPosValid) {
        vec2 deltaUv = (baseUv - uSunScreenPos) * (1.0 / 8.0) * 0.74;
        vec2 sampleUv = baseUv - deltaUv * (frameDither * 0.45);
        float decay = 1.0;
        vec3 godRay = vec3(0.0);
        for (int i = 0; i < 8; i++) {
          sampleUv -= deltaUv;
          vec3 sCol = sanitizeHdr(texture2D(tDiffuse, clamp(sampleUv, 0.002, 0.998)).rgb);
          float lum = dot(sCol, vec3(0.299, 0.587, 0.114));
          float skyMask = smoothstep(0.76, 1.35, lum);
          godRay += min(sCol, vec3(1.5)) * skyMask * decay;
          decay *= 0.82;
        }
        float sunFade = smoothstep(1.25, 0.25, length(uSunScreenPos - 0.5));
        col += clamp(godRay * uSunColor * (min(uSunShaftIntensity, 0.35) * 0.11 * sunFade), vec3(0.0), vec3(0.42));
      }

      // Linear-HDR soft shoulder + micro-contrast around mid-grey (0.18) prevents highlight clipping & black crush
      col = col / (1.0 + col * 0.06);
      const float linearPivot = 0.18;
      col = max(vec3(0.0), (col - linearPivot) * uContrast + linearPivot);
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = max(vec3(0.0), mix(vec3(luma), col, uSaturation));

      // Natural optical lens vignette
      float vig = smoothstep(0.95, 0.25, radialDist);
      col *= mix(clamp(1.0 - uVignette, 0.35, 1.0), 1.0, vig);

      // Ultra-subtle film dither eliminates sky/fog gradient banding
      col += (frameDither - 0.5) * 0.008;

      gl_FragColor = vec4(sanitizeHdr(col), 1.0);
    }
  `,
};

/**
 * High-Performance Spatial Upscaling Pass (FidelityFX CAS-inspired 5-tap edge-adaptive upscaler):
 * - Runs at full native output resolution on the final screen pass
 * - Reconstructs crisp silhouettes & fine foliage/building edges when internal resolution is scaled down
 * - Uses adaptive contrast limiting to prevent halos or overshoot ringing
 */
export const UpscaleSharpenShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uSharpness: { value: 0.55 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexelSize;
    uniform float uSharpness;
    varying vec2 vUv;

    void main() {
      vec2 uv = clamp(vUv, vec2(0.0005), vec2(0.9995));
      vec3 e = clamp(texture2D(tDiffuse, uv).rgb, vec3(0.0), vec3(1.0));

      if (uSharpness <= 0.01) {
        gl_FragColor = vec4(e, 1.0);
        return;
      }

      vec3 b = clamp(texture2D(tDiffuse, clamp(uv + vec2(0.0, -uTexelSize.y), vec2(0.0005), vec2(0.9995))).rgb, vec3(0.0), vec3(1.0));
      vec3 d = clamp(texture2D(tDiffuse, clamp(uv + vec2(-uTexelSize.x, 0.0), vec2(0.0005), vec2(0.9995))).rgb, vec3(0.0), vec3(1.0));
      vec3 f = clamp(texture2D(tDiffuse, clamp(uv + vec2(uTexelSize.x, 0.0), vec2(0.0005), vec2(0.9995))).rgb, vec3(0.0), vec3(1.0));
      vec3 h = clamp(texture2D(tDiffuse, clamp(uv + vec2(0.0, uTexelSize.y), vec2(0.0005), vec2(0.9995))).rgb, vec3(0.0), vec3(1.0));

      // Local contrast envelope across 5-tap cross
      vec3 mn = min(e, min(min(b, h), min(d, f)));
      vec3 mx = max(e, max(max(b, h), max(d, f)));

      // Contrast-adaptive sharpening lobe (zero ringing on high-contrast edges)
      vec3 amp = clamp(min(mn, 1.0 - mx) / max(mx, vec3(0.0001)), vec3(0.0), vec3(1.0));
      amp = sqrt(amp);

      float peak = -1.0 / mix(8.5, 4.75, clamp(uSharpness, 0.0, 1.0));
      vec3 w = amp * peak;

      vec3 upscaled = (e + (b + d + f + h) * w) / max(vec3(0.001), 1.0 + 4.0 * w);
      gl_FragColor = vec4(clamp(upscaled, vec3(0.0), vec3(1.0)), 1.0);
    }
  `,
};

