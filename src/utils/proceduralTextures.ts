import * as THREE from 'three';

const textureCache: Record<string, THREE.CanvasTexture> = {};
interface UpgradeRegistration {
  currentSize: number;
  requestedMaxSize: number;
  upgradeFn: (targetSize: number) => void;
}
const upgradeRegistry = new Map<string, UpgradeRegistration>();
const queuedUpgradeKeys = new Set<string>();
const lazyTaskQueue: Array<() => void> = [];
let lazyTimerId: number | null = null;
let textureGeneration = 0;
let configuredMaxDim = 256;
let configuredAnisotropy = 4;

export interface PBRTextureSet {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
}

export function configureProceduralTextureQuality(opts: { maxDim?: number; maxAnisotropy?: number }) {
  let raisedDim = false;
  if (typeof opts.maxDim === 'number' && opts.maxDim >= 64) {
    const nextDim = Math.min(1024, Math.max(64, Math.floor(opts.maxDim)));
    if (nextDim > configuredMaxDim) {
      raisedDim = true;
    }
    configuredMaxDim = nextDim;
  }
  if (typeof opts.maxAnisotropy === 'number' && opts.maxAnisotropy >= 1) {
    configuredAnisotropy = Math.min(16, Math.max(1, Math.floor(opts.maxAnisotropy)));
    for (const tex of Object.values(textureCache)) {
      if (tex && tex.anisotropy !== configuredAnisotropy) {
        tex.anisotropy = configuredAnisotropy;
        tex.needsUpdate = true;
      }
    }
  }
  if (raisedDim && upgradeRegistry.size > 0) {
    const gen = textureGeneration;
    upgradeRegistry.forEach((reg, key) => {
      const targetSize = getTargetTexSize(reg.requestedMaxSize);
      if (targetSize > reg.currentSize && !queuedUpgradeKeys.has(key)) {
        queuedUpgradeKeys.add(key);
        lazyTaskQueue.push(() => {
          queuedUpgradeKeys.delete(key);
          if (gen !== textureGeneration) return;
          const latestTarget = getTargetTexSize(reg.requestedMaxSize);
          if (latestTarget > reg.currentSize && (textureCache[key + '_a'] || textureCache[key])) {
            reg.currentSize = latestTarget;
            reg.upgradeFn(latestTarget);
          }
        });
      }
    });
    if (lazyTaskQueue.length > 0) {
      scheduleLazyPump();
    }
  }
}

export function getProceduralTextureStats(): { cachedTextures: number; pendingLazyUpgrades: number; maxDim: number } {
  return {
    cachedTextures: Object.keys(textureCache).length,
    pendingLazyUpgrades: lazyTaskQueue.length,
    maxDim: configuredMaxDim,
  };
}

export function disposeProceduralTextures() {
  textureGeneration++;
  lazyTaskQueue.length = 0;
  upgradeRegistry.clear();
  queuedUpgradeKeys.clear();
  if (lazyTimerId !== null) {
    window.clearTimeout(lazyTimerId);
    lazyTimerId = null;
  }
  for (const key of Object.keys(textureCache)) {
    const tex = textureCache[key];
    if (tex) {
      tex.dispose();
    }
    delete textureCache[key];
  }
}

function getTargetTexSize(requested: number): number {
  return Math.max(64, Math.min(requested, configuredMaxDim));
}

function getInitialTexSize(requested: number): number {
  return Math.max(64, Math.min(requested, configuredMaxDim, configuredMaxDim >= 512 ? 256 : 128));
}

function pumpLazyQueue(deadline?: { timeRemaining?: () => number; didTimeout?: boolean }) {
  lazyTimerId = null;
  if (lazyTaskQueue.length === 0) return;

  // Run one micro-task per idle slice (or up to ~6ms burst) so main-thread frame pacing stays silky smooth
  const start = performance.now();
  do {
    const task = lazyTaskQueue.shift();
    if (task) {
      try {
        task();
      } catch {}
    }
    if (lazyTaskQueue.length === 0) break;
    const idleLeft = typeof deadline?.timeRemaining === 'function' ? deadline.timeRemaining() : 0;
    if (idleLeft <= 2.5 || performance.now() - start >= 5.5) {
      break;
    }
  } while (lazyTaskQueue.length > 0);

  if (lazyTaskQueue.length > 0) {
    scheduleLazyPump();
  }
}

function scheduleLazyPump() {
  if (lazyTimerId !== null) return;
  const ric = (window as unknown as {
    requestIdleCallback?: (cb: (deadline: { timeRemaining: () => number; didTimeout: boolean }) => void, opts?: { timeout: number }) => number;
  }).requestIdleCallback;
  if (typeof ric === 'function') {
    lazyTimerId = window.setTimeout(() => {
      ric((deadline) => pumpLazyQueue(deadline), { timeout: 240 });
    }, 36);
  } else {
    lazyTimerId = window.setTimeout(() => pumpLazyQueue(), 48);
  }
}

/**
 * Splits a heavy hi-res PBR upgrade (albedo compute -> normal upload -> roughness upload)
 * across separate idle frames so 512/1024 textures never cause a frame hitch.
 */
function enqueueSplitPBRUpgrade(
  key: string,
  initialSize: number,
  requestedMaxSize: number,
  stepsFactory: (targetSize: number) => Array<() => void>
) {
  const reg: UpgradeRegistration = {
    currentSize: initialSize,
    requestedMaxSize,
    upgradeFn: (latestTarget: number) => {
      const steps = stepsFactory(latestTarget);
      for (let i = steps.length - 1; i >= 0; i--) {
        lazyTaskQueue.unshift(steps[i]);
      }
      scheduleLazyPump();
    },
  };
  upgradeRegistry.set(key, reg);

  const targetSize = getTargetTexSize(requestedMaxSize);
  if (targetSize <= initialSize || queuedUpgradeKeys.has(key)) return;
  queuedUpgradeKeys.add(key);
  const gen = textureGeneration;
  lazyTaskQueue.push(() => {
    queuedUpgradeKeys.delete(key);
    if (gen !== textureGeneration) return;
    const latestTarget = getTargetTexSize(requestedMaxSize);
    if (latestTarget > reg.currentSize && (textureCache[key + '_a'] || textureCache[key])) {
      reg.currentSize = latestTarget;
      reg.upgradeFn(latestTarget);
    }
  });
  scheduleLazyPump();
}

function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Tileable periodic value noise on a toroidal integer grid of period `period`
 */
function tileNoise(u: number, v: number, period: number, seed: number): number {
  const gx = (((u % 1) + 1) % 1) * period;
  const gy = (((v % 1) + 1) % 1) * period;
  const x0 = Math.floor(gx) % period;
  const y0 = Math.floor(gy) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const fx = gx - Math.floor(gx);
  const fy = gy - Math.floor(gy);
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2D(x0, y0, seed);
  const n10 = hash2D(x1, y0, seed);
  const n01 = hash2D(x0, y1, seed);
  const n11 = hash2D(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileFBM(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let val = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    val += amp * tileNoise(u, v, p, seed + o * 17.3);
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return val / norm;
}

function drawIntoCanvas(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, data: ImageData | null) => void,
  pixelMode: boolean
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  if (pixelMode) {
    const img = ctx.createImageData(width, height);
    draw(ctx, width, height, img);
    ctx.putImageData(img, 0, 0);
  } else {
    draw(ctx, width, height, null);
  }
  return canvas;
}

function makeCanvasTexture(
  width: number,
  height: number,
  isColor: boolean,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, data: ImageData | null) => void,
  pixelMode = false
): THREE.CanvasTexture {
  const canvas = drawIntoCanvas(width, height, draw, pixelMode);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = configuredAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function refreshExistingTexture(
  texture: THREE.CanvasTexture,
  width: number,
  height: number,
  isColor: boolean,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, data: ImageData | null) => void,
  pixelMode = false
) {
  const prevCanvas = texture.image as HTMLCanvasElement | undefined;
  const canvas = drawIntoCanvas(width, height, draw, pixelMode);
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.image = canvas;
  texture.anisotropy = configuredAnisotropy;
  texture.needsUpdate = true;
  if (prevCanvas && prevCanvas !== canvas && 'width' in prevCanvas) {
    prevCanvas.width = 0;
    prevCanvas.height = 0;
  }
}

/**
 * Generates an accurate seamlessly tiled Tangent-Space Normal Map via a 3x3 Sobel operator on a float heightfield.
 */
function drawSobelNormals(heights: Float32Array, w: number, strength: number, img: ImageData | null) {
  if (!img) return;
  const d = img.data;
  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % w) + w) % w;
    return heights[wy * w + wx];
  };

  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
}

function heightFieldToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number
): THREE.CanvasTexture {
  return makeCanvasTexture(
    size,
    size,
    false,
    (_ctx, w, _h, img) => drawSobelNormals(heights, w, strength, img),
    true
  );
}

function drawRoughnessField(roughValues: Float32Array, w: number, img: ImageData | null) {
  if (!img) return;
  const d = img.data;
  for (let i = 0; i < w * w; i++) {
    const v = Math.max(0, Math.min(255, Math.round(roughValues[i] * 255)));
    const idx = i * 4;
    d[idx] = v;
    d[idx + 1] = v;
    d[idx + 2] = v;
    d[idx + 3] = 255;
  }
}

function heightFieldToRoughnessTexture(
  roughValues: Float32Array,
  size: number
): THREE.CanvasTexture {
  return makeCanvasTexture(
    size,
    size,
    false,
    (_ctx, w, _h, img) => drawRoughnessField(roughValues, w, img),
    true
  );
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

// ============================================================================
// 1. TERRAIN & GRASS PBR (With Real Soil Grit, Clumps, Sobel Normal)
// ============================================================================

export function getTerrainPBR(): PBRTextureSet {
  const key = 'terrain_pbr_v3_512';
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const buildTerrainFields = (size: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const macro = tileFBM(u, v, 5, 4, 11);
        const micro = tileFBM(u, v, 32, 3, 29);
        const blade = tileNoise(u * 1.4, v * 0.6, 64, 41);
        const pebble = tileNoise(u, v, 48, 59);
        const grit = hash2D(x, y, 53);
        const hVal = macro * 0.42 + micro * 0.30 + blade * 0.14 + pebble * 0.08 + grit * 0.06;
        heights[y * size + x] = hVal;

        const mossMix = Math.max(0, Math.min(1, (macro - 0.34) * 2.55));
        const aoCrevice = 0.80 + hVal * 0.28;
        const soilR = (56 + micro * 30 + pebble * 14 + grit * 10) * aoCrevice;
        const soilG = (46 + micro * 24 + pebble * 11 + grit * 8) * aoCrevice;
        const soilB = (31 + micro * 16 + pebble * 8 + grit * 6) * aoCrevice;

        const grassR = (46 + micro * 36 + blade * 18 + grit * 9) * aoCrevice;
        const grassG = (84 + micro * 50 + blade * 22 + grit * 11) * aoCrevice;
        const grassB = (33 + micro * 22 + blade * 10 + grit * 6) * aoCrevice;

        const idx = (y * size + x) * 4;
        d[idx] = clampByte(soilR + (grassR - soilR) * mossMix);
        d[idx + 1] = clampByte(soilG + (grassG - soilG) * mossMix);
        d[idx + 2] = clampByte(soilB + (grassB - soilB) * mossMix);
        d[idx + 3] = 255;

        roughs[y * size + x] = 0.70 + (1.0 - mossMix) * 0.20 + (pebble > 0.78 ? -0.14 : 0) - grit * 0.05;
      }
    }
  };

  const initSize = getInitialTexSize(1024);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_ctx, w, _h, img) => buildTerrainFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 3.6);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);

  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 1024, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildTerrainFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 3.6, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getTerrainTexture(): THREE.CanvasTexture {
  return getTerrainPBR().albedo;
}

export function getGrassPBR(groundColor: number = 0x3d7036): PBRTextureSet {
  const key = `grass_v3_512_${groundColor}`;
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const [br, bg, bb] = hexToRgb(groundColor);
  const buildGrassFields = (size: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    const mixR = br * 0.35 + 165 * 0.65;
    const mixG = bg * 0.35 + 165 * 0.65;
    const mixB = bb * 0.35 + 165 * 0.65;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const macro = tileFBM(u, v, 5, 4, 71);
        const fine = tileFBM(u, v, 32, 3, 97);
        const blade = tileNoise(u * 1.5, v * 0.55, 64, 113);
        const speckle = hash2D(x, y, 131);
        const hVal = macro * 0.40 + fine * 0.34 + blade * 0.16 + speckle * 0.10;
        heights[y * size + x] = hVal;

        const shade = 0.74 + hVal * 0.52;
        const idx = (y * size + x) * 4;
        d[idx] = clampByte(mixR * shade);
        d[idx + 1] = clampByte(mixG * shade);
        d[idx + 2] = clampByte(mixB * shade);
        d[idx + 3] = 255;

        roughs[y * size + x] = 0.74 + (1.0 - fine) * 0.22;
      }
    }
  };

  const initSize = getInitialTexSize(1024);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_ctx, w, _h, img) => buildGrassFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 3.3);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);

  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 1024, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildGrassFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 3.6, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getGrassTuftAlphaTexture(): THREE.CanvasTexture {
  const key = 'grass_tuft_alpha_v3';
  if (textureCache[key]) return textureCache[key];
  const drawGrassTuft = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.clearRect(0, 0, w, h);
    const scale = w / 256;
    // Draw 18 organic overlapping curved grass blades with warm sunlit tips, central rib vein & root shadow AO
    for (let i = 0; i < 18; i++) {
      const bx = (i / 17) * (w * 0.82) + w * 0.09 + (hash2D(i, 1, 7) - 0.5) * 11 * scale;
      const bh = h * (0.48 + hash2D(i, 2, 7) * 0.48);
      const lean = (hash2D(i, 3, 7) - 0.5) * 68 * scale;
      const bw = (8.5 + hash2D(i, 4, 7) * 6.5) * scale;
      const grad = ctx.createLinearGradient(bx, h, bx + lean, h - bh);
      grad.addColorStop(0, '#30491c');
      grad.addColorStop(0.35, '#598236');
      grad.addColorStop(0.75, '#8ab952');
      grad.addColorStop(1, '#bee27b');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bx - bw * 0.5, h);
      ctx.quadraticCurveTo(bx + lean * 0.35 - bw * 0.22, h - bh * 0.55, bx + lean, h - bh);
      ctx.quadraticCurveTo(bx + lean * 0.4 + bw * 0.24, h - bh * 0.52, bx + bw * 0.5, h);
      ctx.closePath();
      ctx.fill();

      // Subtle central blade midrib highlight for crisp close-up realism
      ctx.strokeStyle = 'rgba(220, 245, 165, 0.22)';
      ctx.lineWidth = Math.max(0.8, scale * 0.9);
      ctx.beginPath();
      ctx.moveTo(bx, h);
      ctx.quadraticCurveTo(bx + lean * 0.38, h - bh * 0.53, bx + lean * 0.96, h - bh * 0.94);
      ctx.stroke();
    }
  };
  const initSize = getInitialTexSize(512);
  const tex = makeCanvasTexture(initSize, initSize, true, (ctx, w, h) => drawGrassTuft(ctx, w, h));
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache[key] = tex;
  enqueueSplitPBRUpgrade(key, initSize, 512, (hiSize) => [
    () => refreshExistingTexture(tex, hiSize, hiSize, true, (ctx, w, h) => drawGrassTuft(ctx, w, h)),
  ]);
  return tex;
}

export function getFoliageTexture(tintHex = 0x264d24): THREE.CanvasTexture {
  const key = `foliage_leaf_v3_${tintHex}`;
  if (textureCache[key]) return textureCache[key];
  const [r, g, b] = hexToRgb(tintHex);
  const drawFoliage = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const scale = w / 256;
    ctx.fillStyle = `rgb(${Math.round(r * 0.54)}, ${Math.round(g * 0.54)}, ${Math.round(b * 0.54)})`;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 620; i++) {
      const lx = hash2D(i, 1, 91) * w;
      const ly = hash2D(i, 2, 91) * h;
      const ang = hash2D(i, 3, 91) * Math.PI * 2;
      const rx = (4.8 + hash2D(i, 4, 91) * 8.5) * scale;
      const ry = (2.2 + hash2D(i, 5, 91) * 4.2) * scale;
      const shade = 0.66 + hash2D(i, 6, 91) * 0.7;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang);
      ctx.fillStyle = `rgb(${clampByte(r * shade)}, ${clampByte(g * shade)}, ${clampByte(b * shade)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // Fine central leaf vein highlight
      ctx.strokeStyle = `rgba(${clampByte(r * (shade + 0.18))}, ${clampByte(g * (shade + 0.22))}, ${clampByte(b * (shade + 0.12))}, 0.35)`;
      ctx.lineWidth = Math.max(0.6, scale * 0.65);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.72, 0);
      ctx.lineTo(rx * 0.72, 0);
      ctx.stroke();
      ctx.restore();
    }
  };
  const initSize = getInitialTexSize(512);
  const tex = makeCanvasTexture(initSize, initSize, true, (ctx, w, h) => drawFoliage(ctx, w, h));
  textureCache[key] = tex;
  enqueueSplitPBRUpgrade(key, initSize, 512, (hiSize) => [
    () => refreshExistingTexture(tex, hiSize, hiSize, true, (ctx, w, h) => drawFoliage(ctx, w, h)),
  ]);
  return tex;
}

// ============================================================================
// 2. ARCHITECTURAL & MATERIAL PBR SETS (Wood, Brick, Concrete, Asphalt, Marble, Sandstone, Stone, Metal)
// ============================================================================

export function getWoodPBR(): PBRTextureSet {
  const key = 'wood_pbr_v3_512';
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const buildWoodFields = (size: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    const planks = 6;
    const plankH = size / planks;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      const plankIdx = Math.floor(y / plankH);
      const plankLocal = (y % plankH) / plankH;
      const seamDist = Math.min(plankLocal, 1 - plankLocal) * plankH;
      const isSeam = seamDist < Math.max(1.2, size / 196);

      for (let x = 0; x < size; x++) {
        const u = x / size;
        const grain = Math.sin(
          (v * 34 + tileFBM(u * 0.5, v * 4, 4, 3, 21 + plankIdx * 5) * 4.8) * Math.PI
        ) * 0.5 + 0.5;
        const fibers = tileNoise(u, v * 0.25, 48, 33 + plankIdx);
        const plankTint = 0.86 + hash2D(plankIdx, 1, 7) * 0.24;

        let hVal = grain * 0.45 + fibers * 0.4 + 0.15;
        if (isSeam) hVal *= 0.15;
        heights[y * size + x] = hVal;

        const lum = isSeam ? 0.28 : (0.72 + grain * 0.24 + fibers * 0.12) * plankTint;
        const idx = (y * size + x) * 4;
        d[idx] = clampByte(118 * lum);
        d[idx + 1] = clampByte(82 * lum);
        d[idx + 2] = clampByte(49 * lum);
        d[idx + 3] = 255;

        roughs[y * size + x] = isSeam ? 0.96 : 0.65 + (1 - grain) * 0.24;
      }
    }
  };

  const initSize = getInitialTexSize(1024);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildWoodFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 3.5);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);

  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 1024, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildWoodFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 3.8, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getWoodPlankTexture(): THREE.CanvasTexture {
  return getWoodPBR().albedo;
}

export function getStonePBR(): PBRTextureSet {
  const key = 'stone_pbr_v3_512';
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const buildStoneFields = (size: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const broad = tileFBM(u, v, 6, 4, 101);
        const fine = tileFBM(u, v, 32, 3, 109);
        const grain = hash2D(x, y, 113);
        const crack = Math.abs(tileFBM(u, v, 5, 3, 127) - 0.5);
        const isCrack = crack < 0.022;
        let hVal = broad * 0.52 + fine * 0.36 + grain * 0.12;
        if (isCrack) hVal *= 0.18;
        heights[y * size + x] = hVal;

        const micaSpec = grain > 0.94 ? 14 : 0;
        const base = isCrack ? 42 : 90 + hVal * 68 + micaSpec;
        const idx = (y * size + x) * 4;
        d[idx] = clampByte(base * 1.01);
        d[idx + 1] = clampByte(base * 1.0);
        d[idx + 2] = clampByte(base * 1.03);
        d[idx + 3] = 255;

        roughs[y * size + x] = isCrack ? 0.96 : grain > 0.94 ? 0.30 : 0.68 + (1 - hVal) * 0.25;
      }
    }
  };

  const initSize = getInitialTexSize(1024);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildStoneFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 3.8);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);

  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 1024, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildStoneFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 3.8, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getStoneTexture(): THREE.CanvasTexture {
  return getStonePBR().albedo;
}

export function getMetalPBR(): PBRTextureSet {
  const key = 'metal_scrap_pbr_v3';
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const buildMetalFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    for (let y = 0; y < w; y++) {
      const v = y / w;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const brush = tileFBM(u * 0.5, v * 4.0, 12, 3, 211);
        const microScratch = tileNoise(u * 2.0, v * 0.5, 48, 229);
        const rustMask = tileFBM(u, v, 5, 4, 223);
        const isRust = rustMask > 0.62;
        const rustAmt = isRust ? Math.min(1, (rustMask - 0.62) * 4.0) : 0;

        const hVal = brush * 0.34 + microScratch * 0.14 + 0.48 - rustAmt * 0.25;
        heights[y * w + x] = hVal;

        const steelR = 88 + brush * 46 + microScratch * 10;
        const steelG = 94 + brush * 48 + microScratch * 10;
        const steelB = 102 + brush * 50 + microScratch * 11;
        const rustR = 132 + brush * 26;
        const rustG = 66 + brush * 18;
        const rustB = 34 + brush * 12;

        const idx = (y * w + x) * 4;
        d[idx] = clampByte(steelR + (rustR - steelR) * rustAmt);
        d[idx + 1] = clampByte(steelG + (rustG - steelG) * rustAmt);
        d[idx + 2] = clampByte(steelB + (rustB - steelB) * rustAmt);
        d[idx + 3] = 255;

        roughs[y * w + x] = 0.32 + rustAmt * 0.58 + (1 - brush) * 0.14;
      }
    }
  };

  const initSize = getInitialTexSize(512);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildMetalFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 2.3);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);
  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 512, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildMetalFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 2.3, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getMetalScrapTexture(): THREE.CanvasTexture {
  return getMetalPBR().albedo;
}

export function getBrushedMetalPBR(baseHex = 0x7a8594): PBRTextureSet {
  const key = `brushed_metal_v3_${baseHex}`;
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const [br, bg, bb] = hexToRgb(baseHex);
  const buildBrushedFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    for (let y = 0; y < w; y++) {
      const v = y / w;
      const streak = tileNoise(0.25, v, 64, 307);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const micro = tileNoise(u, v * 3, 24, 311);
        const hVal = streak * 0.65 + micro * 0.35;
        heights[y * w + x] = hVal;
        const shade = 0.85 + hVal * 0.26;
        const idx = (y * w + x) * 4;
        d[idx] = clampByte(br * shade);
        d[idx + 1] = clampByte(bg * shade);
        d[idx + 2] = clampByte(bb * shade);
        d[idx + 3] = 255;
        roughs[y * w + x] = 0.21 + (1 - hVal) * 0.16;
      }
    }
  };

  const initSize = getInitialTexSize(512);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildBrushedFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 1.5);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);
  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 512, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildBrushedFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 1.5, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getBrickPBR(brickHex = 0x8a4234): PBRTextureSet {
  const key = `brick_v3_${brickHex}`;
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const [br, bg, bb] = hexToRgb(brickHex);
  const buildBrickFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    const rows = 8;
    const cols = 4;
    const rowH = w / rows;
    const colW = w / cols;
    const mortarW = Math.max(1.2, w / 108);
    for (let y = 0; y < w; y++) {
      const rIdx = Math.floor(y / rowH);
      const ry = y % rowH;
      const stagger = (rIdx % 2) * (colW * 0.5);
      for (let x = 0; x < w; x++) {
        const sx = (x + stagger) % w;
        const cIdx = Math.floor(sx / colW);
        const rx = sx % colW;
        const isMortar = ry < mortarW || rx < mortarW;
        const fine = tileFBM(x / w, y / w, 16, 3, 401);
        const chip = hash2D(x, y, 419);
        const brickTone = 0.84 + hash2D(cIdx, rIdx, 409) * 0.3;

        if (isMortar) {
          heights[y * w + x] = 0.16 + fine * 0.08;
          const m = 152 + fine * 28;
          const idx = (y * w + x) * 4;
          d[idx] = clampByte(m);
          d[idx + 1] = clampByte(m - 4);
          d[idx + 2] = clampByte(m - 10);
          d[idx + 3] = 255;
          roughs[y * w + x] = 0.95;
        } else {
          heights[y * w + x] = 0.65 + fine * 0.28 + chip * 0.07;
          const shade = brickTone * (0.86 + fine * 0.24);
          const idx = (y * w + x) * 4;
          d[idx] = clampByte(br * shade);
          d[idx + 1] = clampByte(bg * shade);
          d[idx + 2] = clampByte(bb * shade);
          d[idx + 3] = 255;
          roughs[y * w + x] = 0.78 + (1 - fine) * 0.16;
        }
      }
    }
  };

  const initSize = getInitialTexSize(512);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildBrickFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 3.4);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);

  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 512, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildBrickFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 3.5, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getConcretePBR(baseHex = 0xc5ccd4): PBRTextureSet {
  const key = `concrete_v3_${baseHex}`;
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const [br, bg, bb] = hexToRgb(baseHex);
  const buildConcreteFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    const seamStep = Math.max(32, w >> 1);
    for (let y = 0; y < w; y++) {
      const seamY = y % seamStep < 2;
      const v = y / w;
      for (let x = 0; x < w; x++) {
        const seamX = x % seamStep < 2;
        const u = x / w;
        const fine = tileFBM(u, v, 14, 4, 503);
        const micro = tileNoise(u, v, 48, 521);
        const pore = hash2D(x, y, 509);
        let hVal = fine * 0.62 + micro * 0.22 + pore * 0.16;
        if (seamX || seamY) hVal *= 0.3;
        heights[y * w + x] = hVal;

        const shade = seamX || seamY ? 0.72 : 0.87 + hVal * 0.22;
        const idx = (y * w + x) * 4;
        d[idx] = clampByte(br * shade);
        d[idx + 1] = clampByte(bg * shade);
        d[idx + 2] = clampByte(bb * shade);
        d[idx + 3] = 255;
        roughs[y * w + x] = 0.72 + (1 - fine) * 0.22;
      }
    }
  };

  const initSize = getInitialTexSize(512);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildConcreteFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 2.1);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);

  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 512, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildConcreteFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 2.2, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getAsphaltPBR(): PBRTextureSet {
  const key = 'asphalt_pbr_v3';
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const buildAsphaltFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    for (let y = 0; y < w; y++) {
      const v = y / w;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const grit = hash2D(x, y, 601);
        const aggregate = tileNoise(u, v, 56, 613);
        const wear = tileFBM(u, v, 6, 3, 607);
        const crackNoise = Math.abs(tileFBM(u, v, 4, 3, 631) - 0.5);
        const isCrack = crackNoise < 0.016;
        const hVal = isCrack ? 0.12 : grit * 0.45 + aggregate * 0.3 + wear * 0.25;
        heights[y * w + x] = hVal;

        const micaGlint = grit > 0.965 ? 16 : 0;
        const base = isCrack ? 18 : 30 + grit * 22 + aggregate * 15 + wear * 12 + micaGlint;
        const idx = (y * w + x) * 4;
        d[idx] = clampByte(base);
        d[idx + 1] = clampByte(base + 1);
        d[idx + 2] = clampByte(base + 4);
        d[idx + 3] = 255;
        roughs[y * w + x] = isCrack ? 0.44 : grit > 0.965 ? 0.45 : 0.70 + grit * 0.24;
      }
    }
  };

  const initSize = getInitialTexSize(512);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildAsphaltFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 3.0);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);

  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 512, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildAsphaltFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 3.0, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getSandstonePBR(baseHex = 0x9e382b): PBRTextureSet {
  const key = `sandstone_v3_${baseHex}`;
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const [br, bg, bb] = hexToRgb(baseHex);
  const buildSandstoneFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    const rowUnit = w / 6;
    const colUnit = w / 3;
    const jointW = Math.max(1.4, w / 140);
    for (let y = 0; y < w; y++) {
      const blockY = Math.floor(y / rowUnit);
      const isHJoint = y % Math.max(8, Math.round(rowUnit)) < jointW;
      for (let x = 0; x < w; x++) {
        const offset = (blockY % 2) * Math.round(colUnit * 0.5);
        const sx = (x + offset) % w;
        const blockX = Math.floor(sx / colUnit);
        const isVJoint = sx % Math.max(12, Math.round(colUnit)) < jointW;
        const strata = Math.sin((y / w) * 64.0 + tileFBM(x / w, y / w, 6, 3, 701) * 3.0) * 0.5 + 0.5;
        const fineGrain = tileNoise(x / w, y / w, 40, 727);
        const grit = hash2D(x, y, 709);
        const blockShade = 0.91 + hash2D(blockX, blockY, 719) * 0.16;

        const joint = isHJoint || isVJoint;
        const hVal = joint ? 0.22 : 0.54 + strata * 0.24 + fineGrain * 0.12 + grit * 0.1;
        heights[y * w + x] = hVal;

        const shade = joint ? 0.65 : blockShade * (0.85 + strata * 0.16 + fineGrain * 0.06 + grit * 0.05);
        const idx = (y * w + x) * 4;
        d[idx] = clampByte(br * shade);
        d[idx + 1] = clampByte(bg * shade);
        d[idx + 2] = clampByte(bb * shade);
        d[idx + 3] = 255;
        roughs[y * w + x] = joint ? 0.92 : 0.70 + (1 - strata) * 0.18;
      }
    }
  };

  const initSize = getInitialTexSize(512);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildSandstoneFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 2.4);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);
  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 512, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildSandstoneFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 2.4, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getMarbleTilePBR(baseHex = 0xe8edf2): PBRTextureSet {
  const key = `marble_tile_v3_${baseHex}`;
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const [br, bg, bb] = hexToRgb(baseHex);
  const buildMarbleFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    const tileStep = Math.max(16, w >> 2);
    const groutW = Math.max(1.5, w / 160);
    for (let y = 0; y < w; y++) {
      const groutY = y % tileStep < groutW;
      for (let x = 0; x < w; x++) {
        const groutX = x % tileStep < groutW;
        const veinNoise = Math.abs(tileFBM(x / w, y / w, 4, 4, 809) - 0.5);
        const vein = veinNoise < 0.03 ? 0.84 : veinNoise < 0.055 ? 0.92 : 1.0;
        const crystal = tileNoise(x / w, y / w, 20, 811);
        const grout = groutX || groutY;
        heights[y * w + x] = grout ? 0.2 : 0.92 + crystal * 0.08;

        const shade = grout ? 0.62 : vein * (0.93 + crystal * 0.1);
        const idx = (y * w + x) * 4;
        d[idx] = clampByte(br * shade);
        d[idx + 1] = clampByte(bg * shade);
        d[idx + 2] = clampByte(bb * shade);
        d[idx + 3] = 255;
        roughs[y * w + x] = grout ? 0.85 : 0.18 + (1 - crystal) * 0.14;
      }
    }
  };

  const initSize = getInitialTexSize(512);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildMarbleFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 1.6);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);
  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 512, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildMarbleFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 1.6, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getHazardStripeTexture(): THREE.CanvasTexture {
  if (textureCache['hazard']) return textureCache['hazard'];
  textureCache['hazard'] = makeCanvasTexture(128, 128, true, (ctx, w, h) => {
    ctx.fillStyle = '#e6ad12';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1c1b18';
    const stripeWidth = 24;
    for (let x = -w; x < w * 2; x += stripeWidth * 2) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + stripeWidth, 0);
      ctx.lineTo(x + stripeWidth + h, h);
      ctx.lineTo(x + h, h);
      ctx.closePath();
      ctx.fill();
    }
  });
  return textureCache['hazard'];
}

// ============================================================================
// 3. HUMAN SKIN, FABRIC & ZOMBIE FLESH PBR
// ============================================================================

export function getSkinPBR(skinHex: number = 0xdeb887): PBRTextureSet {
  const key = `skin_pbr_v2_${skinHex}`;
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const [br, bg, bb] = hexToRgb(skinHex);
  const buildSkinFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        const pore = hash2D(x, y, 907);
        const microCrease = tileNoise(x / w, y / w, 32, 919);
        const warmth = tileFBM(x / w, y / w, 6, 3, 911);
        heights[y * w + x] = 0.45 + pore * 0.2 + microCrease * 0.1 + warmth * 0.25;
        const idx = (y * w + x) * 4;
        const mod = 0.94 + warmth * 0.1 + pore * 0.04;
        d[idx] = clampByte(br * mod + 4);
        d[idx + 1] = clampByte(bg * (mod - 0.01));
        d[idx + 2] = clampByte(bb * (mod - 0.02));
        d[idx + 3] = 255;
        roughs[y * w + x] = 0.50 + (1 - warmth) * 0.14;
      }
    }
  };

  const initSize = getInitialTexSize(256);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildSkinFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 0.55);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);
  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 256, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildSkinFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 0.6, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getFabricPBR(
  clothHex: number,
  style: 'tactical' | 'denim' | 'wool' | 'leather' | 'uniform' = 'tactical'
): PBRTextureSet {
  const key = `fabric_v2_${clothHex}_${style}`;
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const [br, bg, bb] = hexToRgb(clothHex);
  const buildFabricFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    const step4 = Math.max(2, Math.round(w / 64));
    const step16 = Math.max(8, Math.round(w / 16));
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        let weave = 0.5;
        if (style === 'tactical') {
          const warp = (x % step4 === 0 ? 0.35 : 0) + (y % step4 === 0 ? 0.35 : 0);
          const ripstop = x % step16 === 0 || y % step16 === 0 ? 0.3 : 0;
          weave = warp * 0.6 + ripstop * 0.4 + 0.3;
        } else if (style === 'denim') {
          const twill = Math.sin((x + y) * (256 / w) * 0.55) * 0.3 + 0.5;
          weave = twill * 0.7 + hash2D(x, y, 953) * 0.3;
        } else if (style === 'leather') {
          weave = tileFBM(x / w, y / w, 16, 4, 967);
        } else {
          weave = Math.sin((x * 192) / w) * Math.cos((y * 192) / w) * 0.22 + 0.6 + hash2D(x, y, 971) * 0.15;
        }

        heights[y * w + x] = weave;
        const shade = 0.86 + weave * 0.24;
        const idx = (y * w + x) * 4;
        d[idx] = clampByte(br * shade);
        d[idx + 1] = clampByte(bg * shade);
        d[idx + 2] = clampByte(bb * shade);
        d[idx + 3] = 255;

        roughs[y * w + x] =
          style === 'leather'
            ? 0.40 + (1 - weave) * 0.2
            : style === 'uniform'
              ? 0.65 + (1 - weave) * 0.16
              : 0.78 + (1 - weave) * 0.16;
      }
    }
  };

  const initSize = getInitialTexSize(256);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildFabricFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, style === 'leather' ? 1.5 : 1.15);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);
  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 256, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildFabricFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, style === 'leather' ? 1.5 : 1.15, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getZombieFleshPBR(isBrute = false): PBRTextureSet {
  const prefix = isBrute ? 'zombie_brute_v3' : 'zombie_normal_v3';
  if (textureCache[prefix + '_a']) {
    return {
      albedo: textureCache[prefix + '_a'],
      normal: textureCache[prefix + '_n'],
      roughness: textureCache[prefix + '_r'],
    };
  }
  const buildZombieFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    const baseR = isBrute ? 74 : 96;
    const baseG = isBrute ? 82 : 110;
    const baseB = isBrute ? 68 : 88;
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        const rot = tileFBM(x / w, y / w, 6, 4, 1009);
        const vein = Math.abs(tileFBM(x / w, y / w, 10, 3, 1013) - 0.5);
        const isWound = rot > 0.66;
        const isVein = vein < 0.032;
        let hVal = 0.55 + tileFBM(x / w, y / w, 18, 3, 1019) * 0.35;
        if (isWound) hVal *= 0.45;
        heights[y * w + x] = hVal;

        let r = baseR * (0.85 + rot * 0.3);
        let g = baseG * (0.85 + rot * 0.3);
        let b = baseB * (0.85 + rot * 0.3);
        if (isWound) {
          r = 108;
          g = 26;
          b = 28;
        } else if (isVein) {
          r *= 0.62;
          g *= 0.72;
          b *= 0.75;
        }
        const idx = (y * w + x) * 4;
        d[idx] = clampByte(r);
        d[idx + 1] = clampByte(g);
        d[idx + 2] = clampByte(b);
        d[idx + 3] = 255;

        roughs[y * w + x] = isWound ? 0.30 : 0.72;
      }
    }
  };

  const initSize = getInitialTexSize(512);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildZombieFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 2.3);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);
  textureCache[prefix + '_a'] = albedo;
  textureCache[prefix + '_n'] = normal;
  textureCache[prefix + '_r'] = roughness;

  enqueueSplitPBRUpgrade(prefix, initSize, 512, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildZombieFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 2.3, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

// ============================================================================
// 4. NATURE: WATER RIPPLE NORMAL MAP, BARK, ROCK, WILDLIFE FUR/SCALES
// ============================================================================

export function getWaterRippleNormalMap(_time = 0): THREE.CanvasTexture {
  const key = 'water_ripple_v3';
  if (textureCache[key]) return textureCache[key];

  const buildRipples = (w: number, heights: Float32Array) => {
    for (let y = 0; y < w; y++) {
      const v = y / w;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        // Seamless multi-wave Gerstner ripple interference + fine capillary chop
        const w1 = Math.sin((u * 4 + v * 2) * Math.PI * 2);
        const w2 = Math.cos((u * 3 - v * 5) * Math.PI * 2) * 0.6;
        const w3 = Math.sin((u * 7 - v * 4) * Math.PI * 2) * 0.25;
        const w4 = tileFBM(u, v, 10, 4, 1103) * 1.45;
        heights[y * w + x] = (w1 + w2 + w3) * 0.22 + w4 * 0.48;
      }
    }
  };

  const initSize = getInitialTexSize(512);
  const heights = new Float32Array(initSize * initSize);
  buildRipples(initSize, heights);
  const normal = heightFieldToNormalTexture(heights, initSize, 2.4);
  textureCache[key] = normal;

  enqueueSplitPBRUpgrade(key, initSize, 512, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    return [
      () => buildRipples(hiSize, hiH),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 2.5, img), true),
    ];
  });

  return normal;
}

export function getBarkPBR(): PBRTextureSet {
  const key = 'nature_bark_pbr_v3';
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const buildBarkFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    for (let y = 0; y < w; y++) {
      const v = y / w;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const ridge = tileFBM(u * 2.5, v * 0.35, 16, 4, 1201);
        const furrow = Math.sin(u * Math.PI * 2 * 14 + ridge * 5.0) * 0.5 + 0.5;
        const moss = tileFBM(u, v, 5, 3, 1213);
        const isMoss = moss > 0.68;
        const hVal = furrow * 0.65 + ridge * 0.35;
        heights[y * w + x] = hVal;

        const creviceAo = 0.72 + hVal * 0.36;
        let r = (52 + hVal * 54) * creviceAo;
        let g = (37 + hVal * 40) * creviceAo;
        let b = (25 + hVal * 27) * creviceAo;
        if (isMoss) {
          r = r * 0.55 + 32;
          g = g * 0.55 + 64;
          b = b * 0.55 + 22;
        }
        const idx = (y * w + x) * 4;
        d[idx] = clampByte(r);
        d[idx + 1] = clampByte(g);
        d[idx + 2] = clampByte(b);
        d[idx + 3] = 255;
        roughs[y * w + x] = isMoss ? 0.82 : 0.86 + (1 - hVal) * 0.12;
      }
    }
  };

  const initSize = getInitialTexSize(512);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildBarkFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 3.8);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);
  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 512, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildBarkFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 3.8, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getRockPBR(): PBRTextureSet {
  const key = 'granite_rock_pbr_v3';
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const buildRockFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        const macro = tileFBM(x / w, y / w, 5, 4, 1301);
        const fine = tileFBM(x / w, y / w, 24, 3, 1327);
        const mica = hash2D(x, y, 1307);
        const lichen = tileFBM(x / w, y / w, 6, 3, 1319) > 0.7;
        const hVal = macro * 0.58 + fine * 0.22 + mica * 0.20;
        heights[y * w + x] = hVal;

        const sparkle = mica > 0.93 ? 16 : 0;
        let r = 82 + hVal * 64 + sparkle;
        let g = 86 + hVal * 64 + sparkle;
        let b = 90 + hVal * 66 + sparkle;
        if (lichen) {
          r = r * 0.65 + 26;
          g = g * 0.65 + 48;
          b = b * 0.65 + 22;
        }
        const idx = (y * w + x) * 4;
        d[idx] = clampByte(r);
        d[idx + 1] = clampByte(g);
        d[idx + 2] = clampByte(b);
        d[idx + 3] = 255;
        roughs[y * w + x] = mica > 0.92 ? 0.30 : 0.78 + (1 - macro) * 0.18;
      }
    }
  };

  const initSize = getInitialTexSize(512);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildRockFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 3.6);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);
  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 512, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildRockFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 3.6, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getDinosaurSkinPBR(speciesId: string, baseHex: number): PBRTextureSet {
  const key = `dino_v3_${speciesId}_${baseHex.toString(16)}`;
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const [br, bg, bb] = hexToRgb(baseHex);
  const buildDinoFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    const cell = Math.max(7, Math.round((w / 256) * 14));
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        const cx = Math.floor(x / cell);
        const cy = Math.floor(y / cell);
        const jx = (hash2D(cx, cy, 1409) - 0.5) * 0.35;
        const jy = (hash2D(cx, cy, 1423) - 0.5) * 0.35;
        const lx = (x % cell) / cell - 0.5 + jx;
        const ly = (y % cell) / cell - 0.5 + jy;
        const dist = Math.hypot(lx, ly) * 2.0;
        const scaleBump = Math.max(0, 1.0 - dist * dist);

        const stripe = Math.sin((y / w) * 28.0 + tileFBM(x / w, y / w, 4, 3, 1427) * 5.0) * 0.5 + 0.5;
        const hVal = scaleBump * 0.75 + tileFBM(x / w, y / w, 8, 3, 1433) * 0.25;
        heights[y * w + x] = hVal;

        const shade = (0.68 + scaleBump * 0.36) * (0.76 + stripe * 0.32);
        const idx = (y * w + x) * 4;
        d[idx] = clampByte(br * shade);
        d[idx + 1] = clampByte(bg * shade);
        d[idx + 2] = clampByte(bb * shade);
        d[idx + 3] = 255;
        roughs[y * w + x] = 0.44 + (1 - scaleBump) * 0.38;
      }
    }
  };

  const initSize = getInitialTexSize(512);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildDinoFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, 2.9);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);
  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 512, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildDinoFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, 2.9, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

export function getFurPBR(
  baseHex: number,
  pattern: 'solid' | 'striped' | 'spotted' | 'wool' | 'feather' = 'solid'
): PBRTextureSet {
  const key = `fur_v2_${baseHex.toString(16)}_${pattern}`;
  if (textureCache[key + '_a']) {
    return {
      albedo: textureCache[key + '_a'],
      normal: textureCache[key + '_n'],
      roughness: textureCache[key + '_r'],
    };
  }
  const [br, bg, bb] = hexToRgb(baseHex);
  const buildFurFields = (w: number, heights: Float32Array, roughs: Float32Array, img: ImageData | null) => {
    if (!img) return;
    const d = img.data;
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const v = y / w;
        const strand =
          pattern === 'wool'
            ? tileFBM(u, v, 16, 3, 1511)
            : tileNoise(u * 2.5, v * 0.4, 36, 1523) * 0.7 + tileFBM(u, v, 8, 2, 1531) * 0.3;

        let patMod = 1.0;
        if (pattern === 'striped') {
          const band = Math.sin(u * Math.PI * 10 + tileFBM(u, v, 4, 2, 1543) * 3.0);
          if (band > 0.35) patMod = 0.25;
        } else if (pattern === 'spotted') {
          const sNoise = tileFBM(u, v, 8, 2, 1549);
          if (sNoise > 0.64) patMod = 0.22;
        }

        heights[y * w + x] = strand;
        const shade = (0.78 + strand * 0.35) * patMod;
        const idx = (y * w + x) * 4;
        d[idx] = clampByte(br * shade);
        d[idx + 1] = clampByte(bg * shade);
        d[idx + 2] = clampByte(bb * shade);
        d[idx + 3] = 255;
        roughs[y * w + x] = pattern === 'feather' ? 0.60 + (1 - strand) * 0.2 : 0.84 + (1 - strand) * 0.14;
      }
    }
  };

  const initSize = getInitialTexSize(256);
  const heights = new Float32Array(initSize * initSize);
  const roughs = new Float32Array(initSize * initSize);
  const albedo = makeCanvasTexture(initSize, initSize, true, (_c, w, _h, img) => buildFurFields(w, heights, roughs, img), true);
  const normal = heightFieldToNormalTexture(heights, initSize, pattern === 'wool' ? 2.4 : 1.7);
  const roughness = heightFieldToRoughnessTexture(roughs, initSize);
  textureCache[key + '_a'] = albedo;
  textureCache[key + '_n'] = normal;
  textureCache[key + '_r'] = roughness;

  enqueueSplitPBRUpgrade(key, initSize, 256, (hiSize) => {
    const hiH = new Float32Array(hiSize * hiSize);
    const hiR = new Float32Array(hiSize * hiSize);
    return [
      () => refreshExistingTexture(albedo, hiSize, hiSize, true, (_c, w, _h, img) => buildFurFields(w, hiH, hiR, img), true),
      () => refreshExistingTexture(normal, hiSize, hiSize, false, (_c, w, _h, img) => drawSobelNormals(hiH, w, pattern === 'wool' ? 2.4 : 1.7, img), true),
      () => refreshExistingTexture(roughness, hiSize, hiSize, false, (_c, w, _h, img) => drawRoughnessField(hiR, w, img), true),
    ];
  });

  return { albedo, normal, roughness };
}

// ============================================================================
// 5. VOLUMETRIC PARTICLE & WEATHER TEXTURES (100% Procedural Alpha Sprites)
// ============================================================================

export function getSoftParticleTexture(): THREE.CanvasTexture {
  const key = 'particle_soft_glow_v1';
  if (textureCache[key]) return textureCache[key];
  const tex = makeCanvasTexture(64, 64, true, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, cx);
    grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.32, 'rgba(255,255,255,0.72)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache[key] = tex;
  return tex;
}

export function getSmokePuffTexture(): THREE.CanvasTexture {
  const key = 'particle_smoke_puff_v1';
  if (textureCache[key]) return textureCache[key];
  const size = 128;
  const tex = makeCanvasTexture(
    size,
    size,
    true,
    (_ctx, w, _h, img) => {
      if (!img) return;
      const d = img.data;
      const half = w * 0.5;
      for (let y = 0; y < w; y++) {
        for (let x = 0; x < w; x++) {
          const dx = (x - half) / half;
          const dy = (y - half) / half;
          const dist = Math.hypot(dx, dy);
          const n = tileFBM(x / w, y / w, 4, 4, 1777);
          const edge = Math.max(0, 1.0 - dist * (1.05 - n * 0.25));
          const alpha = Math.pow(edge, 1.55);
          const shade = 215 + n * 40;
          const idx = (y * w + x) * 4;
          d[idx] = clampByte(shade);
          d[idx + 1] = clampByte(shade);
          d[idx + 2] = clampByte(shade);
          d[idx + 3] = clampByte(alpha * 255);
        }
      }
    },
    true
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache[key] = tex;
  return tex;
}

export function getSnowflakeTexture(): THREE.CanvasTexture {
  const key = 'particle_snowflake_v1';
  if (textureCache[key]) return textureCache[key];
  const tex = makeCanvasTexture(64, 64, true, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, cx * 0.9);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.98)');
    grad.addColorStop(0.45, 'rgba(235,245,255,0.68)');
    grad.addColorStop(1.0, 'rgba(220,240,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * 20, cy + Math.sin(ang) * 20);
      ctx.stroke();
    }
  });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache[key] = tex;
  return tex;
}

