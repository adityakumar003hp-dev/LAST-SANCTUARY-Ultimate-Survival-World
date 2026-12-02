/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';

/**
 * Realistic Atmospheric Sky Dome with Rayleigh-Mie Scattering,
 * dynamic Sun/Moon discs, star constellations, and drifting volumetric clouds.
 */
export class AtmosphericSky {
  public group: THREE.Group;
  private skyMesh: THREE.Mesh;
  private skyMaterial: THREE.ShaderMaterial;
  private sunLight: THREE.DirectionalLight;
  private starsGeometry: THREE.BufferGeometry;
  private starsPoints: THREE.Points;
  private _overcastTint: THREE.Color = new THREE.Color();

  constructor(scene: THREE.Scene, sunLight: THREE.DirectionalLight) {
    this.sunLight = sunLight;
    this.group = new THREE.Group();
    this.group.name = 'atmospheric_sky';

    // 1. Procedural Atmospheric Skydome (Rayleigh-Mie scatter, silver-lined multi-octave clouds, twilight belt & lunar mare)
    const domeGeo = new THREE.SphereGeometry(1150, 40, 28);

    this.skyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(0x1a508b) },
        bottomColor: { value: new THREE.Color(0x87ceeb) },
        horizonColor: { value: new THREE.Color(0xd6eaf8) },
        sunPosition: { value: new THREE.Vector3(0, 1, 0) },
        sunColor: { value: new THREE.Color(0xfff6dd) },
        moonColor: { value: new THREE.Color(0xdde8f5) },
        sunSize: { value: 0.035 },
        isNight: { value: 0.0 },
        isBloodMoon: { value: 0.0 },
        weatherOvercast: { value: 0.0 },
        lightningFlash: { value: 0.0 },
        time: { value: 0.0 },
        uApplyOutputTransform: { value: 1.0 },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        varying vec3 vLocalDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPos.xyz;
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform vec3 horizonColor;
        uniform vec3 sunPosition;
        uniform vec3 sunColor;
        uniform vec3 moonColor;
        uniform float sunSize;
        uniform float isNight;
        uniform float isBloodMoon;
        uniform float weatherOvercast;
        uniform float lightningFlash;
        uniform float time;
        uniform float uApplyOutputTransform;

        varying vec3 vWorldPosition;
        varying vec3 vLocalDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.52;
          mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
          for (int i = 0; i < 3; i++) {
            v += a * noise(p);
            p = rot * p * 2.04 + vec2(1.7, 9.2);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(length(vLocalDir) > 0.001 ? vLocalDir : vec3(0.0, 1.0, 0.0));
          float height = dir.y;
          vec3 sDir = normalize(length(sunPosition) > 0.001 ? sunPosition : vec3(0.0, 1.0, 0.0));
          float sunCos = dot(dir, sDir);

          // 1. Atmospheric Rayleigh + Horizon Haze Gradient (darkens realistically under storm overcast)
          vec3 overcastTint = mix(vec3(0.32, 0.37, 0.42), vec3(0.05, 0.07, 0.11), isNight);
          vec3 effTop = mix(topColor, overcastTint * 0.72, weatherOvercast * 0.85);
          vec3 effHor = mix(horizonColor, overcastTint * 1.15, weatherOvercast * 0.78);
          vec3 sky;
          float above = smoothstep(-0.08, 0.08, height);
          float hFactor = clamp(max(height, 0.0) * 1.85, 0.0, 1.0);
          vec3 upperSky = mix(effHor, effTop, pow(hFactor, 0.56));
          vec3 lowerSky = mix(effHor, bottomColor, smoothstep(0.0, 0.28, max(-height, 0.0)));
          sky = mix(lowerSky, upperSky, above);

          // Multi-stop Blood Moon crimson horizon scatter so distant fog melts seamlessly into the dome
          if (isBloodMoon > 0.05 && isNight > 0.1) {
            float bloodBand = exp(-pow((height - 0.03) * 4.2, 2.0));
            sky += vec3(0.24, 0.035, 0.045) * bloodBand * isBloodMoon * isNight * (1.0 - weatherOvercast * 0.45);
          }

          // Azimuthal horizon glow toward the sun during golden hour & dawn
          float sunAzimuthGlow = pow(max(0.0, sunCos), 3.0) * exp(-abs(height) * 5.2) * (1.0 - weatherOvercast * 0.85);
          sky += horizonColor * sunAzimuthGlow * (1.0 - isNight) * 0.35;

          // Subtle Milky Way star-dust band & polar Aurora Borealis curtains at night
          if (isNight > 0.05 && weatherOvercast < 0.7) {
            float mwCoord = dir.x * 0.68 + dir.y * 0.45 - dir.z * 0.58;
            float mwBand = exp(-mwCoord * mwCoord * 14.0) * clamp(height * 3.0, 0.0, 1.0);
            float mwNebula = fbm(dir.xz * 3.2 + dir.xy * 1.9);
            vec3 mwColor = mix(vec3(0.05, 0.08, 0.16), vec3(0.16, 0.04, 0.07), isBloodMoon);
            sky += mwColor * mwBand * (0.4 + mwNebula * 0.9) * isNight * (1.0 - weatherOvercast);

            if (height > 0.12 && isBloodMoon < 0.5) {
              float auroraWave = sin(dir.x * 7.5 + time * 0.18) * 0.35 + fbm(vec2(dir.x * 3.8 + time * 0.04, dir.z * 2.2));
              float ribbonMask = smoothstep(0.56, 0.86, auroraWave) * exp(-pow((height - 0.36) * 3.8, 2.0));
              vec3 auroraCol = mix(vec3(0.06, 0.48, 0.34), vec3(0.28, 0.14, 0.52), clamp((height - 0.25) * 3.2, 0.0, 1.0));
              sky += auroraCol * ribbonMask * 0.32 * isNight * (1.0 - weatherOvercast * 0.85);
            }
          }

          // 2. Solar & Lunar Discs + Mie Forward-Scattering Halo
          float clearVisibility = 1.0 - weatherOvercast * 0.88;
          if (isNight < 0.5) {
            float mieWide = pow(max(0.0, sunCos), 7.0) * 0.25 * (1.0 - weatherOvercast * 0.65);
            float sunGlow = pow(max(0.0, sunCos), 38.0) * 0.78 * clearVisibility;
            float sunDisc = smoothstep(1.0 - sunSize * 0.013, 1.0 - sunSize * 0.0025, sunCos) * 4.5 * clearVisibility;
            sky += (sunColor * sunDisc) + (sunColor * sunGlow) + (effHor * mieWide);
          } else {
            vec3 mDir = -sDir;
            float moonCos = dot(dir, mDir);
            float moonGlow = pow(max(0.0, moonCos), 28.0) * 0.45 * clearVisibility;
            float moonRadius = sunSize * 0.017;
            float moonDisc = smoothstep(1.0 - moonRadius, 1.0 - sunSize * 0.004, moonCos) * 2.6 * clearVisibility;

            if (moonCos > 1.0 - moonRadius) {
              float mare = fbm(dir.xy * 55.0);
              float crater = noise(dir.xy * 120.0) * 0.18;
              moonDisc *= (0.72 + mare * 0.28 - crater);
            }

            vec3 activeMoonColor = mix(moonColor, vec3(1.0, 0.16, 0.16), isBloodMoon);
            sky += (activeMoonColor * moonDisc) + (activeMoonColor * moonGlow * 0.85);
          }

          // 3. Two-Layer Drifting Volumetric Clouds with Sunlit Silver Lining & Storm Anvil Shading
          if (height > 0.025) {
            float horizonFade = smoothstep(0.025, 0.24, height);
            vec2 projUV = dir.xz / (height + 0.16);
            vec2 cloudUV1 = projUV * 0.58 + vec2(time * 0.0030, time * 0.0017);
            vec2 cloudUV2 = projUV * 1.42 + vec2(time * 0.0048, -time * 0.0014);

            float density1 = fbm(cloudUV1);
            float density2 = fbm(cloudUV2);
            float cloudShape = density1 * 0.70 + density2 * 0.30 + weatherOvercast * 0.24;
            float cloudMask = smoothstep(0.46 - weatherOvercast * 0.16, 0.74 - weatherOvercast * 0.12, cloudShape);

            // Sunward edge scattering + cloud-base self-shadowing
            float sunSilver = pow(max(0.0, sunCos), 6.0) * (1.0 - isNight) * (1.0 - weatherOvercast * 0.6);
            float cloudLight = clamp(0.45 + (density1 - density2) * 0.92 + sunSilver * 0.55 - weatherOvercast * 0.28, 0.18, 1.18);

            vec3 brightCloud = mix(vec3(1.0, 0.99, 0.97), sunColor, 0.25 + sunSilver * 0.45);
            brightCloud = mix(brightCloud, vec3(0.42, 0.46, 0.52), weatherOvercast * 0.75);
            vec3 shadowCloud = mix(effHor * 0.68, effTop * 0.85, 0.42);
            vec3 dayCloudColor = mix(shadowCloud, brightCloud, clamp(cloudLight, 0.0, 1.0));

            vec3 nightCloudColor = mix(vec3(0.05, 0.07, 0.12), vec3(0.24, 0.04, 0.06), isBloodMoon);
            vec3 cloudColor = mix(dayCloudColor, nightCloudColor, isNight);

            // Internal sheet lightning illuminating thick storm cloud ridges
            if (lightningFlash > 0.01) {
              float boltCell = pow(max(0.0, density1 - 0.35), 1.4);
              cloudColor += vec3(0.68, 0.80, 0.98) * min(lightningFlash, 2.2) * boltCell * 0.92;
            }

            sky = mix(sky, cloudColor, cloudMask * horizonFade * mix(0.84, 0.96, weatherOvercast));
          }

          gl_FragColor = vec4(clamp(sky, vec3(0.0), vec3(2.4)), 1.0);
          if (uApplyOutputTransform > 0.5) {
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false,
    });

    this.skyMesh = new THREE.Mesh(domeGeo, this.skyMaterial);
    this.skyMesh.frustumCulled = false;
    this.group.add(this.skyMesh);

    // 2. Realistic Chromatic Starfield Constellations
    const starCount = 2200;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const tmpColor = new THREE.Color();

    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.06 + Math.random() * 0.94);
      const r = 1120;

      starPositions[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      // Realistic stellar spectral temperatures (blue-white Rigel to warm amber Betelgeuse)
      const spec = Math.random();
      const bright = 0.45 + Math.pow(Math.random(), 2.2) * 0.55;
      if (spec < 0.25) tmpColor.setRGB(0.75 * bright, 0.85 * bright, 1.0 * bright);
      else if (spec < 0.8) tmpColor.setRGB(0.98 * bright, 0.98 * bright, 1.0 * bright);
      else tmpColor.setRGB(1.0 * bright, 0.84 * bright, 0.65 * bright);

      starColors[i * 3 + 0] = tmpColor.r;
      starColors[i * 3 + 1] = tmpColor.g;
      starColors[i * 3 + 2] = tmpColor.b;
    }

    this.starsGeometry = new THREE.BufferGeometry();
    this.starsGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.starsGeometry.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

    const starsMaterial = new THREE.PointsMaterial({
      size: 1.65,
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      sizeAttenuation: false,
    });

    this.starsPoints = new THREE.Points(this.starsGeometry, starsMaterial);
    this.starsPoints.frustumCulled = false;
    this.group.add(this.starsPoints);

    scene.add(this.group);
  }

  /**
   * Updates weather overcast cloud thickness and storm lightning flash.
   */
  public setWeatherState(overcast: number, lightningFlash: number) {
    this.skyMaterial.uniforms.weatherOvercast.value = THREE.MathUtils.clamp(overcast, 0, 1);
    this.skyMaterial.uniforms.lightningFlash.value = Math.max(0, Math.min(2.2, lightningFlash));
  }

  /**
   * Coordinates shader output encoding with EffectComposer OutputPass to avoid double tone-mapping/sRGB washout.
   */
  public setPostProcessingActive(active: boolean) {
    this.skyMaterial.uniforms.uApplyOutputTransform.value = active ? 0.0 : 1.0;
  }

  /**
   * Updates sky colors, sun disc angle, and star brightness according to real-time day/night simulation.
   */
  public update(
    timeMinutes: number,
    isNight: boolean,
    isDusk: boolean,
    isBloodMoon: boolean,
    delta: number,
    anchorPosition: THREE.Vector3
  ) {
    // Keep skydome centered around active view X/Z at ground horizon level (Y=0) so aerial cinematics never lift the horizon
    this.group.position.set(anchorPosition.x, 0, anchorPosition.z);

    const uniforms = this.skyMaterial.uniforms;
    uniforms.time.value += delta;
    uniforms.sunPosition.value.copy(this.sunLight.position);

    const hour = (timeMinutes % 1440) / 60;
    const overcastVis = 1.0 - (uniforms.weatherOvercast.value as number) * 0.85;

    // Atmospheric Rayleigh/Mie transitions (continuous, seam-free gradients)
    if (hour >= 5.5 && hour < 8.5) {
      // Dawn / Sunrise -> Crisp Daylight (smooth interpolation all the way to hour 8.5)
      const raw = (hour - 5.5) / 3.0;
      const t = raw * raw * (3 - 2 * raw);
      uniforms.topColor.value.setRGB(
        THREE.MathUtils.lerp(0.10, 0.12, t),
        THREE.MathUtils.lerp(0.24, 0.42, t),
        THREE.MathUtils.lerp(0.56, 0.82, t)
      );
      uniforms.bottomColor.value.setRGB(
        THREE.MathUtils.lerp(0.32, 0.28, t),
        THREE.MathUtils.lerp(0.25, 0.33, t),
        THREE.MathUtils.lerp(0.22, 0.36, t)
      );
      uniforms.horizonColor.value.setRGB(
        THREE.MathUtils.lerp(0.82, 0.64, t),
        THREE.MathUtils.lerp(0.58, 0.76, t),
        THREE.MathUtils.lerp(0.42, 0.86, t)
      );
      uniforms.sunColor.value.setRGB(1.0, THREE.MathUtils.lerp(0.86, 0.96, t), THREE.MathUtils.lerp(0.62, 0.90, t));
      uniforms.isNight.value = 0.0;
      uniforms.isBloodMoon.value = 0.0;
      (this.starsPoints.material as THREE.PointsMaterial).opacity = Math.max(0, 1.0 - raw * 2.2) * overcastVis;
    } else if (hour >= 8.5 && hour < 17.0) {
      // Crisp Daylight: Rich cobalt blue zenith, natural atmospheric horizon, grounded earth-haze nadir
      uniforms.topColor.value.setRGB(0.12, 0.42, 0.82);
      uniforms.bottomColor.value.setRGB(0.28, 0.33, 0.36);
      uniforms.horizonColor.value.setRGB(0.64, 0.76, 0.86);
      uniforms.sunColor.value.setRGB(1.0, 0.96, 0.90);
      uniforms.isNight.value = 0.0;
      uniforms.isBloodMoon.value = 0.0;
      (this.starsPoints.material as THREE.PointsMaterial).opacity = 0.0;
    } else if (hour >= 17.0 && hour < 20.5) {
      // Sunset / Golden Hour: Amber, fiery crimson, deep twilight gradient
      const raw = (hour - 17.0) / 3.5;
      const t = raw * raw * (3 - 2 * raw);
      uniforms.topColor.value.setRGB(0.25 - t * 0.21, 0.28 - t * 0.24, 0.56 - t * 0.44);
      uniforms.bottomColor.value.setRGB(0.45 - t * 0.36, 0.24 - t * 0.18, 0.20 - t * 0.08);
      uniforms.horizonColor.value.setRGB(0.95 - t * 0.65, 0.48 - t * 0.36, 0.24 - t * 0.10);
      uniforms.sunColor.value.setRGB(1.0, 0.48, 0.18);
      uniforms.isNight.value = THREE.MathUtils.clamp((raw - 0.5) * 4.0, 0.0, 1.0);
      uniforms.isBloodMoon.value = isBloodMoon ? 1.0 : 0.0;
      (this.starsPoints.material as THREE.PointsMaterial).opacity = Math.max(0, (raw - 0.5) * 2.0) * overcastVis;
    } else {
      // Night / Midnight / Blood Moon
      if (isBloodMoon) {
        uniforms.topColor.value.setRGB(0.07, 0.015, 0.03);
        uniforms.bottomColor.value.setRGB(0.14, 0.03, 0.045);
        uniforms.horizonColor.value.setRGB(0.32, 0.07, 0.09);
        uniforms.isBloodMoon.value = 1.0;
      } else {
        uniforms.topColor.value.setRGB(0.02, 0.04, 0.08);
        uniforms.bottomColor.value.setRGB(0.04, 0.06, 0.12);
        uniforms.horizonColor.value.setRGB(0.07, 0.1, 0.16);
        uniforms.isBloodMoon.value = 0.0;
      }
      uniforms.isNight.value = 1.0;
      uniforms.moonColor.value.setRGB(0.85, 0.92, 1.0);
      (this.starsPoints.material as THREE.PointsMaterial).opacity = 0.95 * overcastVis;
    }
  }

  public getHorizonColor(out?: THREE.Color): THREE.Color {
    const c = this.skyMaterial.uniforms.horizonColor.value as THREE.Color;
    const overcast = this.skyMaterial.uniforms.weatherOvercast.value as number;
    const night = this.skyMaterial.uniforms.isNight.value as number;
    const target = out ? out.copy(c) : c;
    if (overcast > 0.01) {
      this._overcastTint.setRGB(
        THREE.MathUtils.lerp(0.32, 0.05, night) * 1.15,
        THREE.MathUtils.lerp(0.37, 0.07, night) * 1.15,
        THREE.MathUtils.lerp(0.42, 0.11, night) * 1.15
      );
      target.lerp(this._overcastTint, overcast * 0.78);
    }
    return target;
  }

  public dispose() {
    this.skyMesh.geometry.dispose();
    this.skyMaterial.dispose();
    this.starsGeometry.dispose();
    (this.starsPoints.material as THREE.Material).dispose();
  }
}
