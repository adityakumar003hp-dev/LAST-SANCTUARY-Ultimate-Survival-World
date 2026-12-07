import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getBarkPBR, getRockPBR, getFoliageTexture, getMetalPBR } from '../../utils/proceduralTextures';
import { applyFoliageWindShader } from '../shaders/RealismShaders';

interface FloraGeoCache {
  trunkWithBranches: THREE.BufferGeometry;
  pineCanopy: THREE.BufferGeometry;
  pineSnowCap: THREE.BufferGeometry;
  broadleafCanopy: THREE.BufferGeometry;
  rockMerged: THREE.BufferGeometry;
  bushLeafMerged: THREE.BufferGeometry;
  bushBerryMerged: THREE.BufferGeometry;
  cactusMerged: THREE.BufferGeometry;
  scrapMetalMerged: THREE.BufferGeometry;
  scrapWheelMerged: THREE.BufferGeometry;
}

let floraCache: FloraGeoCache | null = null;
const matPool = new Map<string, THREE.MeshStandardMaterial>();

function displaceGeometryNoise(geo: THREE.BufferGeometry, amp: number, seed: number) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      Math.sin(x * 3.7 + y * 2.9 + seed) * Math.cos(z * 3.3 - y * 1.7 + seed * 0.5) * 0.65 +
      Math.sin(x * 7.1 - z * 6.3 + seed * 1.9) * 0.35;
    const factor = 1.0 + n * amp;
    pos.setXYZ(i, x * factor, y * (1 + n * amp * 0.65), z * factor);
  }
  geo.computeVertexNormals();
}

interface MergePart {
  geo: THREE.BufferGeometry;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

function mergeStaticParts(parts: MergePart[]): THREE.BufferGeometry {
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();

  const prepared: THREE.BufferGeometry[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    v.set(p.pos?.[0] ?? 0, p.pos?.[1] ?? 0, p.pos?.[2] ?? 0);
    e.set(p.rot?.[0] ?? 0, p.rot?.[1] ?? 0, p.rot?.[2] ?? 0, 'XYZ');
    q.setFromEuler(e);
    s.set(p.scale?.[0] ?? 1, p.scale?.[1] ?? 1, p.scale?.[2] ?? 1);
    m.compose(v, q, s);
    g.applyMatrix4(m);
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    prepared.push(g);
  }

  const merged = mergeGeometries(prepared, false);
  for (let i = 0; i < prepared.length; i++) {
    prepared[i].dispose();
  }
  if (!merged) {
    return parts[0].geo.clone();
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  merged.userData.__sharedResource = true;
  return merged;
}

function getFloraGeos(): FloraGeoCache {
  if (floraCache) return floraCache;

  // Root-flared tapered natural tree trunk
  const trunk = new THREE.LatheGeometry([
    new THREE.Vector2(0.56, 0.0),   // root flare
    new THREE.Vector2(0.38, 0.45),  // trunk base
    new THREE.Vector2(0.28, 1.8),   // mid trunk
    new THREE.Vector2(0.21, 3.2),   // upper trunk
    new THREE.Vector2(0.09, 4.4),   // spire tip
  ], 10);
  trunk.computeVertexNormals();

  const branch = new THREE.CylinderGeometry(0.06, 0.11, 1.45, 7);
  branch.translate(0, 0.72, 0);

  const trunkWithBranches = mergeStaticParts([
    { geo: trunk },
    { geo: branch, pos: [0, 1.85, 0], rot: [0, 1.0, 0.72] },
    { geo: branch, pos: [0, 2.30, 0], rot: [0, (1 / 3) * Math.PI * 2 + 1.0, 0.72] },
    { geo: branch, pos: [0, 2.75, 0], rot: [0, (2 / 3) * Math.PI * 2 + 1.0, 0.72] },
  ]);

  // Scalloped organic pine bough tiers merged into a single canopy draw call
  const pineBough1 = new THREE.LatheGeometry([
    new THREE.Vector2(0.05, 0.0),
    new THREE.Vector2(2.35, 0.2),
    new THREE.Vector2(2.05, 0.75),
    new THREE.Vector2(1.45, 1.55),
    new THREE.Vector2(0.55, 2.35),
    new THREE.Vector2(0.02, 2.6),
  ], 11);
  displaceGeometryNoise(pineBough1, 0.14, 1.1);

  const pineBough2 = new THREE.LatheGeometry([
    new THREE.Vector2(0.05, 0.0),
    new THREE.Vector2(1.85, 0.2),
    new THREE.Vector2(1.55, 0.7),
    new THREE.Vector2(0.95, 1.5),
    new THREE.Vector2(0.02, 2.2),
  ], 11);
  displaceGeometryNoise(pineBough2, 0.15, 2.7);

  const pineBough3 = new THREE.LatheGeometry([
    new THREE.Vector2(0.04, 0.0),
    new THREE.Vector2(1.25, 0.15),
    new THREE.Vector2(0.92, 0.7),
    new THREE.Vector2(0.02, 1.85),
  ], 10);
  displaceGeometryNoise(pineBough3, 0.16, 4.3);

  const pineCanopy = mergeStaticParts([
    { geo: pineBough1, pos: [0, 2.15, 0] },
    { geo: pineBough2, pos: [0, 3.55, 0], rot: [0, 0.8, 0] },
    { geo: pineBough3, pos: [0, 4.85, 0], rot: [0, 1.7, 0] },
  ]);

  const pineSnowCap = mergeStaticParts([
    { geo: pineBough3, pos: [0, 4.98, 0], scale: [0.88, 0.72, 0.88] },
  ]);

  const broadClump = new THREE.IcosahedronGeometry(1.15, 1);
  displaceGeometryNoise(broadClump, 0.22, 5.5);

  const broadleafCanopy = mergeStaticParts([
    { geo: broadClump, pos: [0, 4.35, 0], scale: [1.25, 1.25, 1.25] },
    { geo: broadClump, pos: [0.95, 3.65, 0.45], scale: [0.92, 0.92, 0.92] },
    { geo: broadClump, pos: [-0.9, 3.75, -0.45], scale: [0.95, 0.95, 0.95] },
    { geo: broadClump, pos: [0.35, 3.85, -0.95], scale: [0.88, 0.88, 0.88] },
    { geo: broadClump, pos: [-0.45, 3.55, 0.9], scale: [0.86, 0.86, 0.86] },
  ]);

  const rockMain = new THREE.IcosahedronGeometry(1.22, 1);
  displaceGeometryNoise(rockMain, 0.28, 7.7);
  rockMain.scale(1.15, 0.78, 1.0);
  rockMain.translate(0, 0.68, 0);

  const rockSub = new THREE.IcosahedronGeometry(0.68, 1);
  displaceGeometryNoise(rockSub, 0.26, 9.9);
  rockSub.scale(1.1, 0.72, 1.0);
  rockSub.translate(0, 0.34, 0);

  const rockMerged = mergeStaticParts([
    { geo: rockMain },
    { geo: rockSub, pos: [0.82, 0, 0.36], rot: [0, 1.1, 0] },
    { geo: rockSub, pos: [-0.75, 0, -0.42], rot: [0, 2.4, 0], scale: [0.75, 0.75, 0.75] },
  ]);

  const bushClump = new THREE.IcosahedronGeometry(0.56, 1);
  displaceGeometryNoise(bushClump, 0.24, 12.1);

  const bushLeafMerged = mergeStaticParts([
    { geo: bushClump, pos: [0, 0.45, 0] },
    { geo: bushClump, pos: [0.34, 0.35, 0.22], scale: [0.72, 0.72, 0.72] },
    { geo: bushClump, pos: [-0.3, 0.34, -0.2], scale: [0.68, 0.68, 0.68] },
  ]);

  const berry = new THREE.SphereGeometry(0.075, 7, 6);
  const berryParts: MergePart[] = [];
  for (let b = 0; b < 7; b++) {
    const theta = (b / 7) * Math.PI * 2;
    berryParts.push({
      geo: berry,
      pos: [Math.cos(theta) * 0.44, 0.46 + (b % 2) * 0.14, Math.sin(theta) * 0.44],
    });
  }
  const bushBerryMerged = mergeStaticParts(berryParts);

  const cactusCol = new THREE.CylinderGeometry(0.24, 0.28, 3.2, 10);
  cactusCol.translate(0, 1.6, 0);
  const cactusMerged = mergeStaticParts([
    { geo: cactusCol },
    { geo: branch, pos: [-0.2, 1.5, 0], rot: [0, 0, 1.15], scale: [1.6, 0.85, 1.6] },
    { geo: branch, pos: [0.2, 1.8, 0], rot: [0, 0, -1.15], scale: [1.6, 0.85, 1.6] },
  ]);

  const scrapChassis = new THREE.BoxGeometry(2.3, 0.62, 1.25);
  const scrapHood = new THREE.BoxGeometry(1.0, 0.1, 1.16);
  const scrapWheel = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12);
  const scrapGirder = new THREE.BoxGeometry(0.14, 1.5, 0.14);

  const scrapMetalMerged = mergeStaticParts([
    { geo: scrapChassis, pos: [0, 0.34, 0], rot: [0, 0, 0.08] },
    { geo: scrapHood, pos: [0.62, 0.78, 0], rot: [0, 0, -0.24] },
    { geo: scrapGirder, pos: [0.3, 0.72, -0.35], rot: [0.35, 0, 0] },
  ]);
  const scrapWheelMerged = mergeStaticParts([
    { geo: scrapWheel, pos: [-0.75, 0.36, 0.68], rot: [Math.PI / 2, 0, 0] },
  ]);

  // Dispose temporary source primitives used solely for baking
  [
    trunk, branch, pineBough1, pineBough2, pineBough3,
    broadClump, rockMain, rockSub, bushClump, berry,
    cactusCol, scrapChassis, scrapHood, scrapWheel, scrapGirder,
  ].forEach((g) => g.dispose());

  floraCache = {
    trunkWithBranches,
    pineCanopy,
    pineSnowCap,
    broadleafCanopy,
    rockMerged,
    bushLeafMerged,
    bushBerryMerged,
    cactusMerged,
    scrapMetalMerged,
    scrapWheelMerged,
  };
  return floraCache;
}

function getPooledBarkMat(): THREE.MeshStandardMaterial {
  const k = 'flora_bark_pbr';
  if (matPool.has(k)) return matPool.get(k)!;
  const pbr = getBarkPBR();
  const m = new THREE.MeshStandardMaterial({
    map: pbr.albedo,
    normalMap: pbr.normal,
    roughnessMap: pbr.roughness,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 0.9,
    metalness: 0.02,
  });
  m.userData.__sharedResource = true;
  matPool.set(k, m);
  return m;
}

function getPooledLeafMat(hex: number): THREE.MeshStandardMaterial {
  const k = `flora_leaf_${hex.toString(16)}`;
  if (matPool.has(k)) return matPool.get(k)!;
  const tex = getFoliageTexture(hex);
  const m = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.82,
    metalness: 0.03,
  });
  applyFoliageWindShader(m, 0.13, false);
  m.userData.__sharedResource = true;
  matPool.set(k, m);
  return m;
}

function getPooledBerryMat(): THREE.MeshStandardMaterial {
  const k = 'flora_berry_glossy';
  if (matPool.has(k)) return matPool.get(k)!;
  const tex = getFoliageTexture(0xb81a2c);
  const m = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.25,
    metalness: 0.04,
  });
  applyFoliageWindShader(m, 0.13, false);
  m.userData.__sharedResource = true;
  matPool.set(k, m);
  return m;
}

function getPooledRockMat(): THREE.MeshStandardMaterial {
  const k = 'flora_rock_pbr';
  if (matPool.has(k)) return matPool.get(k)!;
  const pbr = getRockPBR();
  const m = new THREE.MeshStandardMaterial({
    map: pbr.albedo,
    normalMap: pbr.normal,
    roughnessMap: pbr.roughness,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.86,
    metalness: 0.08,
  });
  m.userData.__sharedResource = true;
  matPool.set(k, m);
  return m;
}

function getPooledScrapMat(): THREE.MeshStandardMaterial {
  const k = 'flora_scrap_pbr';
  if (matPool.has(k)) return matPool.get(k)!;
  const pbr = getMetalPBR();
  const m = new THREE.MeshStandardMaterial({
    map: pbr.albedo,
    normalMap: pbr.normal,
    roughnessMap: pbr.roughness,
    roughness: 0.65,
    metalness: 0.65,
  });
  m.userData.__sharedResource = true;
  matPool.set(k, m);
  return m;
}

export function buildRealisticTree(biomeId?: string, variationSeed = 1): THREE.Group {
  const geos = getFloraGeos();
  const group = new THREE.Group();
  const barkMat = getPooledBarkMat();

  // Select canopy tint & species silhouette based on biome
  const isSnowy = biomeId === 'snow_peaks' || biomeId === 'taiga' || biomeId === 'glacier_field' || biomeId === 'tundra';
  const isDesert = biomeId === 'desert' || biomeId === 'sand_dunes';
  const isTropical = biomeId === 'tropical_jungle' || biomeId === 'dinosaur_valley' || biomeId === 'mangrove_delta';
  const isBroadleaf = !isSnowy && !isDesert && (variationSeed % 3 === 0 || biomeId === 'savannah' || biomeId === 'autumn_woods');

  if (isDesert) {
    const cMat = getPooledLeafMat(0x4b7740);
    const body = new THREE.Mesh(geos.cactusMerged, cMat);
    body.castShadow = true;
    body.receiveShadow = true;
    body.matrixAutoUpdate = false;
    body.updateMatrix();
    group.add(body);
    return group;
  }

  const trunk = new THREE.Mesh(geos.trunkWithBranches, barkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  trunk.matrixAutoUpdate = false;
  trunk.updateMatrix();
  group.add(trunk);

  const foliageColor = isSnowy
    ? 0x1c3d2c
    : isTropical
      ? 0x265c28
      : isBroadleaf
        ? 0x356429
        : 0x224924;
  const leafMat = getPooledLeafMat(foliageColor);

  if (isBroadleaf) {
    const canopy = new THREE.Mesh(geos.broadleafCanopy, leafMat);
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    canopy.matrixAutoUpdate = false;
    canopy.updateMatrix();
    group.add(canopy);
  } else {
    const canopy = new THREE.Mesh(geos.pineCanopy, leafMat);
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    canopy.matrixAutoUpdate = false;
    canopy.updateMatrix();
    group.add(canopy);

    if (isSnowy) {
      const snowMat = getPooledLeafMat(0xdce6ee);
      const cap = new THREE.Mesh(geos.pineSnowCap, snowMat);
      cap.matrixAutoUpdate = false;
      cap.updateMatrix();
      group.add(cap);
    }
  }

  return group;
}

export function buildRealisticRock(): THREE.Group {
  const geos = getFloraGeos();
  const mat = getPooledRockMat();
  const group = new THREE.Group();

  const main = new THREE.Mesh(geos.rockMerged, mat);
  main.castShadow = true;
  main.receiveShadow = true;
  main.matrixAutoUpdate = false;
  main.updateMatrix();

  group.add(main);
  return group;
}

export function buildRealisticBerryBush(): THREE.Group {
  const geos = getFloraGeos();
  const leafMat = getPooledLeafMat(0x2f5e28);
  const berryMat = getPooledBerryMat();

  const group = new THREE.Group();
  const leaves = new THREE.Mesh(geos.bushLeafMerged, leafMat);
  leaves.castShadow = true;
  leaves.matrixAutoUpdate = false;
  leaves.updateMatrix();

  const berries = new THREE.Mesh(geos.bushBerryMerged, berryMat);
  berries.matrixAutoUpdate = false;
  berries.updateMatrix();

  group.add(leaves, berries);
  return group;
}

export function buildRealisticScrapWreck(): THREE.Group {
  const geos = getFloraGeos();
  const scrapMat = getPooledScrapMat();
  const darkMat = getPooledRockMat();
  const group = new THREE.Group();

  const hull = new THREE.Mesh(geos.scrapMetalMerged, scrapMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  hull.matrixAutoUpdate = false;
  hull.updateMatrix();

  const wheel = new THREE.Mesh(geos.scrapWheelMerged, darkMat);
  wheel.matrixAutoUpdate = false;
  wheel.updateMatrix();

  group.add(hull, wheel);
  return group;
}
