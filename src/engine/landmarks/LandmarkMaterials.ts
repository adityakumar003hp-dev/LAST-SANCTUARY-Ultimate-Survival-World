import * as THREE from 'three';

const materialPool = new Map<string, THREE.MeshStandardMaterial>();
const basicMatPool = new Map<string, THREE.MeshBasicMaterial>();
const signTexPool = new Map<string, THREE.CanvasTexture>();
const sharedGeoPool = new Map<string, THREE.BufferGeometry>();

function markSharedMat<T extends THREE.Material>(m: T): T {
  m.userData.__sharedResource = true;
  return m;
}

export function getSharedLandmarkMaterial(
  key: string,
  color: number,
  opts?: {
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    doubleSide?: boolean;
  }
): THREE.MeshStandardMaterial {
  const fullKey = `${key}_${color.toString(16)}_${opts?.roughness ?? 0.72}_${opts?.metalness ?? 0.12}_${opts?.opacity ?? 1}_${opts?.doubleSide ? 1 : 0}`;
  const cached = materialPool.get(fullKey);
  if (cached) return cached;

  const mat = markSharedMat(
    new THREE.MeshStandardMaterial({
      color,
      roughness: opts?.roughness ?? 0.72,
      metalness: opts?.metalness ?? 0.12,
      emissive: opts?.emissive ?? 0x000000,
      emissiveIntensity: opts?.emissiveIntensity ?? 0,
      transparent: opts?.transparent ?? false,
      opacity: opts?.opacity ?? 1,
      side: opts?.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    })
  );
  materialPool.set(fullKey, mat);
  return mat;
}

export function getSharedLandmarkBasic(color: number, transparent = false, opacity = 1): THREE.MeshBasicMaterial {
  const key = `${color.toString(16)}_${transparent ? 1 : 0}_${opacity}`;
  const cached = basicMatPool.get(key);
  if (cached) return cached;
  const mat = markSharedMat(
    new THREE.MeshBasicMaterial({
      color,
      transparent,
      opacity,
    })
  );
  basicMatPool.set(key, mat);
  return mat;
}

export function getSharedBoxGeo(w: number, h: number, d: number): THREE.BoxGeometry {
  const key = `box_${w.toFixed(2)}_${h.toFixed(2)}_${d.toFixed(2)}`;
  const cached = sharedGeoPool.get(key) as THREE.BoxGeometry | undefined;
  if (cached) return cached;
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.userData.__sharedResource = true;
  sharedGeoPool.set(key, geo);
  return geo;
}

export function getSharedCylinderGeo(rt: number, rb: number, h: number, segs = 12): THREE.CylinderGeometry {
  const key = `cyl_${rt.toFixed(2)}_${rb.toFixed(2)}_${h.toFixed(2)}_${segs}`;
  const cached = sharedGeoPool.get(key) as THREE.CylinderGeometry | undefined;
  if (cached) return cached;
  const geo = new THREE.CylinderGeometry(rt, rb, h, segs);
  geo.userData.__sharedResource = true;
  sharedGeoPool.set(key, geo);
  return geo;
}

export function createLandmarkSignMaterial(
  landmarkId: string,
  title: string,
  subtitle: string,
  accentHex: number
): THREE.MeshBasicMaterial {
  const key = `sign_${landmarkId}`;
  const cachedMat = basicMatPool.get(key);
  if (cachedMat) return cachedMat;

  let tex = signTexPool.get(key);
  if (!tex && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const hexStr = '#' + accentHex.toString(16).padStart(6, '0');
      ctx.fillStyle = '#090d14';
      ctx.fillRect(0, 0, 512, 160);
      ctx.fillStyle = hexStr;
      ctx.fillRect(0, 0, 512, 14);
      ctx.fillRect(0, 146, 512, 14);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(title.toUpperCase().slice(0, 28), 256, 74);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 18px monospace';
      ctx.fillText(subtitle.toUpperCase().slice(0, 38), 256, 114);
      tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.userData.__sharedResource = true;
      signTexPool.set(key, tex);
    }
  }

  const mat = markSharedMat(
    new THREE.MeshBasicMaterial({
      map: tex ?? null,
      color: tex ? 0xffffff : accentHex,
    })
  );
  basicMatPool.set(key, mat);
  return mat;
}
