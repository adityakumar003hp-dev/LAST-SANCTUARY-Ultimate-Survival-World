import * as THREE from 'three';
import {
  getSkinPBR,
  getFabricPBR,
  getZombieFleshPBR,
} from '../../utils/proceduralTextures';

export type HumanoidHairStyle =
  | 'short'
  | 'parted'
  | 'ponytail'
  | 'bun'
  | 'long'
  | 'beanie'
  | 'station_master_cap'
  | 'conductor_cap'
  | 'beret'
  | 'fedora'
  | 'turban'
  | 'bandana'
  | 'none';

export interface HumanoidBuildOptions {
  facing?: '-Z' | '+Z';
  skinColor?: number;
  jacketColor?: number;
  shirtColor?: number;
  pantsColor?: number;
  bootColor?: number;
  hairColor?: number;
  accentColor?: number;
  eyeColor?: number;
  fabricStyle?: 'tactical' | 'denim' | 'wool' | 'leather' | 'uniform';
  genderPresentation?: 'masculine' | 'feminine' | 'neutral';
  hairStyle?: HumanoidHairStyle;
  hasBackpack?: boolean;
  packColor?: number;
  hasBandana?: boolean;
  bandanaColor?: number;
  hasBeard?: boolean;
  hasStethoscope?: boolean;
  hasHeadset?: boolean;
  hasHolster?: boolean;
  hasMedicArmband?: boolean;
  hasBelt?: boolean;
  armAliasStyle?: 'full' | 'short'; // full = leftArm/rightArm, short = lArm/rArm
  initialRightArmPitch?: number;
  castShadow?: boolean;
  name?: string;
}

export interface RealisticHumanoidRig {
  group: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  torsoMesh: THREE.Mesh;
  headMesh: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  leftFoot: THREE.Group;
  rightFoot: THREE.Group;
}

// ============================================================================
// MODULE-CACHED SHARED ANATOMICAL GEOMETRIES & POOLED MATERIALS
// Real adult human proportions (~1.79m tall, ~7.6 heads, ~49% leg ratio)
// ============================================================================

interface SharedHumanoidGeometries {
  neck: THREE.LatheGeometry;
  torsoMasc: THREE.LatheGeometry;
  torsoFem: THREE.LatheGeometry;
  pelvis: THREE.LatheGeometry;
  shoulderCap: THREE.SphereGeometry;
  armUpper: THREE.LatheGeometry;
  armFore: THREE.LatheGeometry;
  legThigh: THREE.LatheGeometry;
  legShin: THREE.LatheGeometry;
  cranium: THREE.SphereGeometry;
  jaw: THREE.SphereGeometry;
  noseBridge: THREE.ConeGeometry;
  ear: THREE.SphereGeometry;
  eyeSclera: THREE.SphereGeometry;
  eyeIris: THREE.SphereGeometry;
  eyePupil: THREE.SphereGeometry;
  lip: THREE.CapsuleGeometry;
  brow: THREE.BoxGeometry;
  palm: THREE.BoxGeometry;
  finger: THREE.CapsuleGeometry;
  bootAnkle: THREE.LatheGeometry;
  bootInstep: THREE.SphereGeometry;
  bootSole: THREE.BoxGeometry;
  bootHeel: THREE.BoxGeometry;
  hairCap: THREE.SphereGeometry;
  belt: THREE.CylinderGeometry;
  buckle: THREE.BoxGeometry;
  collarWing: THREE.BoxGeometry;
  pocket: THREE.BoxGeometry;
  button: THREE.CylinderGeometry;
  packMain: THREE.BoxGeometry;
  packRoll: THREE.CylinderGeometry;
  packStrap: THREE.BoxGeometry;
}

let cachedGeos: SharedHumanoidGeometries | null = null;
const matCache = new Map<string, THREE.Material>();

function createLatheProfile(points: Array<[number, number]>, segments = 14): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

function getSharedGeos(): SharedHumanoidGeometries {
  if (cachedGeos) return cachedGeos;

  // 1. Sculpted anatomical torso (spine pivot at y = 0 corresponds to waist ~0.95m; shoulders at +0.47m)
  const torsoMasc = createLatheProfile([
    [0.005, -0.02],
    [0.148, 0.00],  // waist / belt top
    [0.156, 0.14],  // obliques
    [0.190, 0.28],  // ribcage flare
    [0.208, 0.40],  // chest / lats
    [0.172, 0.49],  // trapezius slope
    [0.068, 0.53],  // collarbone opening
  ], 16);
  torsoMasc.scale(1.12, 1.0, 0.70);

  const torsoFem = createLatheProfile([
    [0.005, -0.02],
    [0.148, 0.00],  // hip transition
    [0.128, 0.13],  // tapered waist
    [0.168, 0.30],  // ribcage / bust contour
    [0.176, 0.39],  // upper chest
    [0.148, 0.48],  // slender shoulders
    [0.060, 0.52],  // collarbone
  ], 16);
  torsoFem.scale(1.04, 1.0, 0.70);

  // Pelvis centered around hips pivot y = 0
  const pelvis = createLatheProfile([
    [0.005, -0.10],
    [0.135, -0.08],
    [0.164, 0.00],
    [0.155, 0.08],
    [0.005, 0.10],
  ], 14);
  pelvis.scale(1.12, 1.0, 0.74);

  // Realistic human neck (from y=0.51 to y=0.65 above spine pivot)
  const neck = createLatheProfile([
    [0.072, -0.02],
    [0.056, 0.03],
    [0.053, 0.10],
    [0.058, 0.14],
  ], 12);

  // 2. Sculpted upper arm & forearm (shoulder y=0, elbow y=-0.28, wrist y=-0.53)
  const armUpper = createLatheProfile([
    [0.062, -0.01], // deltoid cap
    [0.058, -0.11], // bicep/tricep swell
    [0.047, -0.24], // elbow taper
    [0.043, -0.29],
  ], 12);
  const armFore = createLatheProfile([
    [0.047, -0.27], // elbow crease
    [0.049, -0.35], // forearm musculature
    [0.036, -0.49], // wrist taper
    [0.031, -0.53],
  ], 12);

  // 3. Sculpted thigh (hip y=0 -> knee y=-0.41) & calf/shin (knee y=-0.40 -> ankle y=-0.80)
  const legThigh = createLatheProfile([
    [0.090, 0.02],  // hip socket
    [0.088, -0.13], // upper thigh / glute transition
    [0.074, -0.30], // lower quadriceps
    [0.060, -0.41], // knee joint
  ], 12);
  const legShin = createLatheProfile([
    [0.061, -0.39], // kneecap
    [0.065, -0.51], // gastrocnemius calf muscle
    [0.048, -0.68], // lower shin / achilles
    [0.041, -0.79], // ankle
  ], 12);

  // 4. Articulated ankle & sculpted boot/shoe (ankle pivot at y=0, ground sole bottom at -0.07)
  const bootAnkle = createLatheProfile([
    [0.048, -0.045],
    [0.050, 0.015],
    [0.052, 0.075],
    [0.046, 0.105],
  ], 12);
  bootAnkle.scale(1.0, 1.0, 1.16);

  const bootInstep = new THREE.SphereGeometry(0.056, 12, 8);
  bootInstep.scale(0.95, 0.56, 1.65);

  const cranium = new THREE.SphereGeometry(0.118, 18, 14);
  cranium.scale(0.88, 1.08, 1.02);

  const jaw = new THREE.SphereGeometry(0.092, 14, 10);
  jaw.scale(0.82, 0.86, 0.96);

  const finger = new THREE.CapsuleGeometry(0.0085, 0.036, 3, 6);
  const packMain = new THREE.BoxGeometry(0.32, 0.40, 0.15);

  cachedGeos = {
    neck,
    torsoMasc,
    torsoFem,
    pelvis,
    shoulderCap: new THREE.SphereGeometry(0.068, 12, 10),
    armUpper,
    armFore,
    legThigh,
    legShin,
    cranium,
    jaw,
    noseBridge: new THREE.ConeGeometry(0.018, 0.052, 6),
    ear: new THREE.SphereGeometry(0.025, 8, 8),
    eyeSclera: new THREE.SphereGeometry(0.019, 10, 8),
    eyeIris: new THREE.SphereGeometry(0.011, 8, 8),
    eyePupil: new THREE.SphereGeometry(0.006, 6, 6),
    lip: new THREE.CapsuleGeometry(0.0085, 0.030, 3, 8),
    brow: new THREE.BoxGeometry(0.046, 0.011, 0.015),
    palm: new THREE.BoxGeometry(0.052, 0.064, 0.030),
    finger,
    bootAnkle,
    bootInstep,
    bootSole: new THREE.BoxGeometry(0.108, 0.024, 0.245),
    bootHeel: new THREE.BoxGeometry(0.098, 0.022, 0.075),
    hairCap: new THREE.SphereGeometry(0.124, 16, 12),
    belt: new THREE.CylinderGeometry(0.168, 0.168, 0.050, 16),
    buckle: new THREE.BoxGeometry(0.052, 0.058, 0.020),
    collarWing: new THREE.BoxGeometry(0.082, 0.11, 0.022),
    pocket: new THREE.BoxGeometry(0.088, 0.085, 0.018),
    button: new THREE.CylinderGeometry(0.009, 0.009, 0.010, 8),
    packMain,
    packRoll: new THREE.CylinderGeometry(0.052, 0.052, 0.30, 10),
    packStrap: new THREE.BoxGeometry(0.040, 0.38, 0.026),
  };

  cachedGeos.ear.scale(0.42, 1.0, 0.65);
  cachedGeos.eyeSclera.scale(1.15, 0.78, 0.55);
  cachedGeos.eyeIris.scale(1.0, 1.0, 0.45);
  cachedGeos.eyePupil.scale(1.0, 1.0, 0.4);
  cachedGeos.belt.scale(1.12, 1.0, 0.72);
  cachedGeos.packRoll.rotateZ(Math.PI / 2);

  Object.values(cachedGeos).forEach((geo) => {
    (geo as THREE.BufferGeometry).userData.__sharedResource = true;
  });

  return cachedGeos;
}

function getPooledSkinMat(hex: number): THREE.MeshStandardMaterial {
  const k = `skin_${hex}`;
  const existing = matCache.get(k);
  if (existing) return existing as THREE.MeshStandardMaterial;
  const pbr = getSkinPBR(hex);
  const m = new THREE.MeshStandardMaterial({
    map: pbr.albedo,
    normalMap: pbr.normal,
    roughnessMap: pbr.roughness,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.62,
    metalness: 0.0,
    envMapIntensity: 0.95,
  });
  m.userData.__sharedResource = true;
  matCache.set(k, m);
  return m;
}

function getPooledFabricMat(
  hex: number,
  style: 'tactical' | 'denim' | 'wool' | 'leather' | 'uniform'
): THREE.MeshStandardMaterial {
  const k = `fab_${hex}_${style}`;
  const existing = matCache.get(k);
  if (existing) return existing as THREE.MeshStandardMaterial;
  const pbr = getFabricPBR(hex, style);
  pbr.albedo.repeat.set(2, 2);
  pbr.normal.repeat.set(2, 2);
  pbr.roughness.repeat.set(2, 2);
  const m = new THREE.MeshStandardMaterial({
    map: pbr.albedo,
    normalMap: pbr.normal,
    roughnessMap: pbr.roughness,
    normalScale: new THREE.Vector2(style === 'leather' ? 1.0 : 0.85, style === 'leather' ? 1.0 : 0.85),
    roughness: style === 'leather' ? 0.48 : 0.85,
    metalness: style === 'leather' ? 0.06 : 0.02,
    envMapIntensity: style === 'leather' ? 1.15 : 0.85,
  });
  m.userData.__sharedResource = true;
  matCache.set(k, m);
  return m;
}

function getPooledSimpleMat(key: string, params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  const existing = matCache.get(key);
  if (existing) return existing as THREE.MeshStandardMaterial;
  const m = new THREE.MeshStandardMaterial(params);
  m.userData.__sharedResource = true;
  matCache.set(key, m);
  return m;
}

function getPooledEyeCorneaMat(hex: number): THREE.MeshStandardMaterial {
  const k = `iris_${hex}`;
  const existing = matCache.get(k);
  if (existing) return existing as THREE.MeshStandardMaterial;
  const m = new THREE.MeshStandardMaterial({
    color: hex,
    roughness: 0.1,
    metalness: 0.05,
    envMapIntensity: 1.4,
  });
  m.userData.__sharedResource = true;
  matCache.set(k, m);
  return m;
}

// ============================================================================
// MAIN UNIFIED ARTICULATED HUMANOID BUILDER
// ============================================================================

export function buildRealisticHumanoid(opts: HumanoidBuildOptions = {}): RealisticHumanoidRig {
  const g = getSharedGeos();
  const dir = opts.facing === '+Z' ? 1 : -1; // -1 = -Z forward (Player/Companion/RailwayNPC), +1 = +Z forward (Town/Zombie)
  const castShadow = opts.castShadow ?? true;
  const armUseFull = (opts.armAliasStyle ?? 'full') === 'full';
  const isFem = opts.genderPresentation === 'feminine';

  const skinColor = opts.skinColor ?? 0xd8a882;
  const jacketColor = opts.jacketColor ?? 0x3b443b;
  const shirtColor = opts.shirtColor ?? 0x262c33;
  const pantsColor = opts.pantsColor ?? 0x232b38;
  const bootColor = opts.bootColor ?? 0x1a1715;
  const hairColor = opts.hairColor ?? 0x241a14;
  const accentColor = opts.accentColor ?? 0xb88c42;
  const eyeColor = opts.eyeColor ?? 0x3b5868;
  const fabricStyle = opts.fabricStyle ?? 'tactical';

  const skinMat = getPooledSkinMat(skinColor);
  const jacketMat = getPooledFabricMat(jacketColor, fabricStyle);
  const shirtMat = getPooledFabricMat(shirtColor, 'uniform');
  const pantsMat = getPooledFabricMat(pantsColor, 'denim');
  const bootMat = getPooledFabricMat(bootColor, 'leather');
  const hairMat = getPooledSimpleMat(`hair_${hairColor}`, { color: hairColor, roughness: 0.86, metalness: 0.04 });
  const soleMat = getPooledSimpleMat('boot_sole', { color: 0x111214, roughness: 0.94 });
  const eyeWhiteMat = getPooledSimpleMat('eye_sclera', { color: 0xf4f2ec, roughness: 0.22 });
  const irisMat = getPooledEyeCorneaMat(eyeColor);
  const pupilMat = getPooledSimpleMat('eye_pupil', { color: 0x0b0b0e, roughness: 0.08 });
  const lipMat = getPooledSimpleMat(`lip_${skinColor}`, {
    color: new THREE.Color(skinColor).lerp(new THREE.Color(0x884244), 0.45),
    roughness: 0.55,
  });
  const metalTrim = getPooledSimpleMat(`metal_${accentColor}`, {
    color: accentColor,
    metalness: 0.82,
    roughness: 0.26,
  });

  const root = new THREE.Group();
  if (opts.name) root.name = opts.name;
  root.userData.__facing = opts.facing ?? '-Z';

  // --- 0. HIPS ROOT PIVOT (y = 0.89m above ground; drives COM bounce, pelvic sway & hip counter-twist) ---
  const hips = new THREE.Group();
  hips.name = 'hips';
  hips.position.set(0, 0.89, 0);
  hips.userData.__restY = 0.89;
  root.add(hips);

  const pelvisMesh = new THREE.Mesh(g.pelvis, pantsMat);
  pelvisMesh.position.set(0, 0, 0);
  pelvisMesh.castShadow = castShadow;
  hips.add(pelvisMesh);

  // Leather Utility Belt + Metallic Buckle
  if (opts.hasBelt !== false) {
    const beltMesh = new THREE.Mesh(g.belt, bootMat);
    beltMesh.position.set(0, 0.04, 0);
    hips.add(beltMesh);

    const buckleMesh = new THREE.Mesh(g.buckle, metalTrim);
    buckleMesh.position.set(0, 0.04, dir * 0.13);
    hips.add(buckleMesh);
  }

  if (opts.hasHolster) {
    const holster = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.16, 0.095), bootMat);
    holster.position.set(0.165, -0.07, dir * 0.03);
    hips.add(holster);
  }

  // --- 1. SPINE / UPPER BODY PIVOT (y = +0.06 above hips => 0.95m world; drives counter-twist & lean) ---
  const spine = new THREE.Group();
  spine.name = 'spine';
  spine.position.set(0, 0.06, 0);
  hips.add(spine);

  const torsoGeo = isFem ? g.torsoFem : g.torsoMasc;
  const torsoMesh = new THREE.Mesh(torsoGeo, jacketMat);
  torsoMesh.name = 'torso';
  torsoMesh.position.set(0, 0, 0);
  torsoMesh.castShadow = castShadow;
  torsoMesh.receiveShadow = true;
  spine.add(torsoMesh);

  const neckMesh = new THREE.Mesh(g.neck, skinMat);
  neckMesh.position.set(0, 0.52, 0);
  neckMesh.rotation.x = -dir * 0.06; // subtle natural cervical forward tilt
  neckMesh.castShadow = castShadow;
  spine.add(neckMesh);

  const innerShirt = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.092, 0.12, 10), shirtMat);
  innerShirt.position.set(0, 0.48, dir * 0.036);
  spine.add(innerShirt);

  // Tailored Jacket Lapels, Placket & Chest Pockets
  for (const side of [-1, 1]) {
    const collar = new THREE.Mesh(g.collarWing, jacketMat);
    collar.position.set(side * 0.068, 0.49, dir * 0.118);
    collar.rotation.z = side * (dir < 0 ? 0.25 : -0.25);
    collar.rotation.y = dir * side * 0.18;
    spine.add(collar);

    const pocket = new THREE.Mesh(g.pocket, jacketMat);
    pocket.position.set(side * 0.105, 0.31, dir * 0.134);
    spine.add(pocket);

    const pBtn = new THREE.Mesh(g.button, metalTrim);
    pBtn.rotation.x = Math.PI / 2;
    pBtn.position.set(side * 0.105, 0.335, dir * 0.145);
    spine.add(pBtn);
  }
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.47, 0.016), shirtMat);
  placket.position.set(0, 0.23, dir * 0.142);
  spine.add(placket);

  if (opts.hasBackpack) {
    const pMat = getPooledFabricMat(opts.packColor ?? 0x2b3226, 'tactical');
    const pack = new THREE.Mesh(g.packMain, pMat);
    pack.name = 'backpack';
    pack.position.set(0, 0.27, -dir * 0.185);
    pack.castShadow = castShadow;
    spine.add(pack);

    const roll = new THREE.Mesh(g.packRoll, getPooledFabricMat(0x504637, 'wool'));
    roll.position.set(0, 0.50, -dir * 0.185);
    spine.add(roll);

    for (const side of [-0.12, 0.12]) {
      const strap = new THREE.Mesh(g.packStrap, pMat);
      strap.position.set(side, 0.29, -dir * 0.045);
      spine.add(strap);
    }
  }

  if (opts.hasStethoscope) {
    const tube = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.012, 6, 14, Math.PI * 1.2),
      getPooledSimpleMat('steth_tube', { color: 0x181c22, roughness: 0.4 })
    );
    tube.rotation.x = Math.PI / 2 - 0.35;
    tube.rotation.z = dir < 0 ? Math.PI : 0;
    tube.position.set(0, 0.49, dir * 0.032);
    spine.add(tube);
  }

  // --- 2. ANATOMICAL HEAD GROUP (1.68m world height, crown ~1.80m) ---
  const headMesh = new THREE.Group();
  headMesh.name = 'head';
  headMesh.position.set(0, 0.72, dir * 0.012);
  spine.add(headMesh);

  const cranium = new THREE.Mesh(g.cranium, skinMat);
  cranium.castShadow = castShadow;
  headMesh.add(cranium);

  const jaw = new THREE.Mesh(g.jaw, skinMat);
  jaw.position.set(0, -0.048, dir * 0.022);
  jaw.castShadow = castShadow;
  headMesh.add(jaw);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(g.ear, skinMat);
    ear.position.set(side * 0.106, -0.005, -dir * 0.005);
    headMesh.add(ear);
  }

  const nose = new THREE.Mesh(g.noseBridge, skinMat);
  nose.rotation.x = dir * (Math.PI / 2.6);
  nose.position.set(0, -0.005, dir * 0.116);
  headMesh.add(nose);

  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(g.eyeSclera, eyeWhiteMat);
    sclera.position.set(side * 0.042, 0.020, dir * 0.106);
    headMesh.add(sclera);

    const iris = new THREE.Mesh(g.eyeIris, irisMat);
    iris.position.set(side * 0.042, 0.020, dir * 0.114);
    headMesh.add(iris);

    const pupil = new THREE.Mesh(g.eyePupil, pupilMat);
    pupil.position.set(side * 0.042, 0.020, dir * 0.117);
    headMesh.add(pupil);

    const brow = new THREE.Mesh(g.brow, hairMat);
    brow.position.set(side * 0.042, 0.048, dir * 0.109);
    brow.rotation.z = side * (dir < 0 ? 0.07 : -0.07);
    headMesh.add(brow);
  }

  const lips = new THREE.Mesh(g.lip, lipMat);
  lips.rotation.z = Math.PI / 2;
  lips.position.set(0, -0.056, dir * 0.104);
  headMesh.add(lips);

  if (opts.hasBeard) {
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.094, 12, 8), hairMat);
    beard.scale.set(0.86, 0.65, 0.96);
    beard.position.set(0, -0.072, dir * 0.026);
    headMesh.add(beard);
  }

  const hStyle: HumanoidHairStyle = opts.hairStyle ?? 'short';
  if (hStyle !== 'none') {
    const topCap = new THREE.Mesh(g.hairCap, hairMat);
    topCap.scale.set(0.95, 0.72, 1.03);
    topCap.position.set(0, 0.044, -dir * 0.010);
    headMesh.add(topCap);

    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.116, 12, 10), hairMat);
    backHair.scale.set(0.90, 0.92, 0.72);
    backHair.position.set(0, 0.0, -dir * 0.044);
    headMesh.add(backHair);

    if (hStyle === 'parted') {
      const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.044, 0.088), hairMat);
      fringe.position.set(0.016, 0.092, dir * 0.060);
      fringe.rotation.z = -0.14;
      headMesh.add(fringe);
    } else if (hStyle === 'ponytail') {
      const tail1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.15, 4, 8), hairMat);
      tail1.position.set(0, -0.015, -dir * 0.132);
      tail1.rotation.x = dir * 0.35;
      headMesh.add(tail1);
    } else if (hStyle === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), hairMat);
      bun.position.set(0, 0.072, -dir * 0.124);
      headMesh.add(bun);
    } else if (hStyle === 'long') {
      const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.132, 0.20, 12), hairMat);
      drape.position.set(0, -0.065, -dir * 0.036);
      headMesh.add(drape);
    } else if (hStyle === 'beanie') {
      const knit = getPooledFabricMat(0x2e3b48, 'wool');
      const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.132, 14, 10), knit);
      beanie.scale.set(0.95, 0.78, 1.02);
      beanie.position.set(0, 0.060, -dir * 0.004);
      headMesh.add(beanie);
    } else if (hStyle === 'station_master_cap' || hStyle === 'conductor_cap') {
      const cColor = hStyle === 'station_master_cap' ? 0x1e3a5f : 0x111827;
      const capMat = getPooledFabricMat(cColor, 'uniform');
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.134, 0.114, 0.072, 16), capMat);
      crown.position.set(0, 0.116, 0);
      headMesh.add(crown);
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.140, 0.140, 0.015, 14, 1, false, 0, Math.PI), soleMat);
      visor.rotation.y = dir < 0 ? -Math.PI / 2 : Math.PI / 2;
      visor.position.set(0, 0.084, dir * 0.052);
      headMesh.add(visor);
      const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.012, 10), metalTrim);
      badge.rotation.x = Math.PI / 2;
      badge.position.set(0, 0.116, dir * 0.122);
      headMesh.add(badge);
    } else if (hStyle === 'beret') {
      const beret = new THREE.Mesh(new THREE.SphereGeometry(0.136, 14, 10), getPooledFabricMat(0x5b1d28, 'wool'));
      beret.scale.set(1.06, 0.42, 1.04);
      beret.position.set(0.024, 0.100, -dir * 0.008);
      beret.rotation.z = -0.18;
      headMesh.add(beret);
    } else if (hStyle === 'fedora') {
      const hatMat = getPooledFabricMat(0x3a322d, 'wool');
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.100, 0.118, 0.090, 14), hatMat);
      crown.position.set(0, 0.120, 0);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.184, 0.184, 0.013, 18), hatMat);
      brim.position.set(0, 0.076, 0);
      headMesh.add(crown, brim);
    } else if (hStyle === 'turban') {
      const turbMat = getPooledFabricMat(opts.accentColor ?? 0xb83828, 'uniform');
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.044, 8, 16), turbMat);
      wrap.rotation.x = Math.PI / 2 - 0.12;
      wrap.position.set(0, 0.076, 0);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.120, 14, 10), turbMat);
      crown.scale.set(0.95, 0.72, 1.02);
      crown.position.set(0, 0.092, 0);
      headMesh.add(wrap, crown);
    }
  }

  if (opts.hasBandana || hStyle === 'bandana') {
    const bMat = getPooledFabricMat(opts.bandanaColor ?? 0xa83232, 'uniform');
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.124, 0.122, 0.046, 16), bMat);
    band.position.set(0, 0.070, 0);
    headMesh.add(band);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), bMat);
    knot.position.set(0, 0.070, -dir * 0.128);
    headMesh.add(knot);
  }

  if (opts.hasHeadset) {
    const hsMat = getPooledSimpleMat('headset_blk', { color: 0x1a1e24, metalness: 0.78, roughness: 0.25 });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.012, 6, 14, Math.PI), hsMat);
    arc.position.set(0, 0.016, 0);
    const mic = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.010, 0.090), hsMat);
    mic.position.set(0.112, -0.032, dir * 0.056);
    headMesh.add(arc, mic);
  }

  // --- 3. ARTICULATED SCULPTED ARMS WITH ELBOW SUB-PIVOTS (mounted on spine) ---
  const shoulderX = isFem ? 0.205 : 0.232;
  const elbowRestingSign = dir < 0 ? 1 : -1;

  const buildArm = (side: -1 | 1, pivotName: string): { arm: THREE.Group; forearm: THREE.Group } => {
    const arm = new THREE.Group();
    arm.name = pivotName;
    arm.position.set(side * shoulderX, 0.47, 0);
    arm.rotation.z = side * 0.065; // natural resting arm adduction angle (away from ribs)

    const shoulder = new THREE.Mesh(g.shoulderCap, jacketMat);
    shoulder.castShadow = castShadow;
    arm.add(shoulder);

    const upper = new THREE.Mesh(g.armUpper, jacketMat);
    upper.castShadow = castShadow;
    arm.add(upper);

    if (side < 0 && opts.hasMedicArmband) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.066, 0.066, 0.095, 10),
        getPooledSimpleMat('medic_red', { color: 0xd92626, roughness: 0.45 })
      );
      band.position.set(0, -0.13, 0);
      arm.add(band);
    }

    const forearmPivot = new THREE.Group();
    forearmPivot.name = side < 0 ? 'leftForearm' : 'rightForearm';
    forearmPivot.position.set(0, -0.28, 0);
    forearmPivot.rotation.x = elbowRestingSign * 0.16; // natural human resting elbow curve
    arm.add(forearmPivot);

    const fore = new THREE.Mesh(g.armFore, jacketMat);
    fore.position.set(0, 0.28, 0);
    fore.castShadow = castShadow;
    forearmPivot.add(fore);

    const palm = new THREE.Mesh(g.palm, skinMat);
    palm.position.set(0, -0.28, 0);
    forearmPivot.add(palm);

    const thumb = new THREE.Mesh(g.finger, skinMat);
    thumb.position.set(-side * 0.028, -0.275, dir * 0.018);
    thumb.rotation.z = side * 0.48;
    forearmPivot.add(thumb);

    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(g.finger, skinMat);
      finger.position.set((f - 1.5) * 0.012, -0.325, dir * 0.008);
      finger.rotation.x = dir * 0.18; // gently relaxed finger curl
      forearmPivot.add(finger);
    }

    spine.add(arm);
    return { arm, forearm: forearmPivot };
  };

  const leftArmBuilt = buildArm(-1, armUseFull ? 'leftArm' : 'lArm');
  const rightArmBuilt = buildArm(1, armUseFull ? 'rightArm' : 'rArm');
  if (opts.initialRightArmPitch !== undefined) {
    rightArmBuilt.arm.rotation.x = opts.initialRightArmPitch;
  }

  // --- 4. ARTICULATED LEGS WITH KNEE + ANKLE/FOOT PIVOTS (mounted on hips; sole bottom at y=0.00m) ---
  const hipSocketX = isFem ? 0.094 : 0.100;

  const buildLeg = (side: -1 | 1, pivotName: string): { leg: THREE.Group; shin: THREE.Group; foot: THREE.Group } => {
    const leg = new THREE.Group();
    leg.name = pivotName;
    leg.position.set(side * hipSocketX, -0.02, 0);

    const thigh = new THREE.Mesh(g.legThigh, pantsMat);
    thigh.castShadow = castShadow;
    leg.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.name = side < 0 ? 'leftShin' : 'rightShin';
    shinPivot.position.set(0, -0.41, 0);
    leg.add(shinPivot);

    const shin = new THREE.Mesh(g.legShin, pantsMat);
    shin.position.set(0, 0.41, 0);
    shin.castShadow = castShadow;
    shinPivot.add(shin);

    // True ankle pivot: world y = 0.89 - 0.02 - 0.41 - 0.39 = 0.07m; sole bottom at local y = -0.07 => 0.00m!
    const footPivot = new THREE.Group();
    footPivot.name = side < 0 ? 'leftFoot' : 'rightFoot';
    footPivot.position.set(0, -0.39, 0);
    shinPivot.add(footPivot);

    const bootAnkle = new THREE.Mesh(g.bootAnkle, bootMat);
    bootAnkle.position.set(0, 0.015, 0);
    bootAnkle.castShadow = castShadow;
    footPivot.add(bootAnkle);

    const bootInstep = new THREE.Mesh(g.bootInstep, bootMat);
    bootInstep.position.set(0, -0.036, dir * 0.056);
    bootInstep.castShadow = castShadow;
    footPivot.add(bootInstep);

    const bootSole = new THREE.Mesh(g.bootSole, soleMat);
    bootSole.position.set(0, -0.058, dir * 0.044);
    footPivot.add(bootSole);

    const bootHeel = new THREE.Mesh(g.bootHeel, soleMat);
    bootHeel.position.set(0, -0.059, -dir * 0.032);
    footPivot.add(bootHeel);

    hips.add(leg);
    return { leg, shin: shinPivot, foot: footPivot };
  };

  const leftLegBuilt = buildLeg(-1, armUseFull ? 'leftLeg' : 'lLeg');
  const rightLegBuilt = buildLeg(1, armUseFull ? 'rightLeg' : 'rLeg');

  return {
    group: root,
    hips,
    spine,
    torsoMesh,
    headMesh,
    leftArm: leftArmBuilt.arm,
    rightArm: rightArmBuilt.arm,
    leftForearm: leftArmBuilt.forearm,
    rightForearm: rightArmBuilt.forearm,
    leftLeg: leftLegBuilt.leg,
    rightLeg: rightLegBuilt.leg,
    leftShin: leftLegBuilt.shin,
    rightShin: rightLegBuilt.shin,
    leftFoot: leftLegBuilt.foot,
    rightFoot: rightLegBuilt.foot,
  };
}

// ============================================================================
// ANATOMICAL ZOMBIE HORROR RIG (With Safe Multi-Material Flash Support)
// ============================================================================

export function buildRealisticZombie(
  type: 'walker' | 'runner' | 'brute' | 'screamer' | 'crawler' | 'spitter' | 'juggernaut' | 'stalker' | 'alpha_boss',
  scale: number,
  appearance?: { clothHex?: number; pantsHex?: number }
): THREE.Group {
  const g = getSharedGeos();
  const isBrute = type === 'brute' || type === 'juggernaut' || type === 'alpha_boss';
  const dir = 1; // ZombieManager faces +Z

  const fleshPBR = getZombieFleshPBR(isBrute);
  const fleshMat = getPooledSimpleMat(`zombie_flesh_${isBrute ? 'b' : 'n'}`, {
    map: fleshPBR.albedo,
    normalMap: fleshPBR.normal,
    roughnessMap: fleshPBR.roughness,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.76,
    metalness: 0.04,
  });

  const clothHex =
    appearance?.clothHex ??
    (type === 'brute'
      ? 0x2c2e28
      : type === 'juggernaut'
        ? 0x1e293b
        : type === 'alpha_boss'
          ? 0x3b0764
          : type === 'spitter'
            ? 0x1a2e05
            : type === 'stalker'
              ? 0x09090b
              : type === 'runner'
                ? 0x3b2826
                : type === 'screamer'
                  ? 0x352b3b
                  : 0x282b2e);
  const clothMat = getPooledFabricMat(clothHex, 'tactical');
  const pantsMat = getPooledFabricMat(appearance?.pantsHex ?? 0x1b1e22, 'denim');
  const boneMat = getPooledSimpleMat('zombie_bone', { color: 0xd6ccb4, roughness: 0.55 });
  const bloodMat = getPooledSimpleMat('zombie_blood', { color: 0x5c0c10, roughness: 0.25, metalness: 0.1 });
  const soleMat = getPooledSimpleMat('zombie_boot_sole', { color: 0x0f1114, roughness: 0.9 });
  const eyeHex =
    type === 'spitter' ? 0x84cc16 : type === 'stalker' ? 0x38bdf8 : type === 'alpha_boss' ? 0xf59e0b : 0xff2233;
  const eyeGlowMat = getPooledSimpleMat(`zombie_eye_glow_${type}`, {
    color: eyeHex,
    emissive: eyeHex,
    emissiveIntensity: type === 'alpha_boss' ? 2.4 : 1.65,
    roughness: 0.15,
  });

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  // Hunched spine / emaciated chest
  const torso = new THREE.Mesh(isBrute ? g.torsoMasc : g.torsoFem, clothMat);
  torso.position.set(0, 0.94, 0.03);
  torso.rotation.x = type === 'crawler' ? 0.55 : type === 'stalker' ? 0.34 : 0.18;
  torso.castShadow = true;
  root.add(torso);

  if (type === 'juggernaut' || type === 'alpha_boss') {
    const armorMat = getPooledSimpleMat(`z_armor_${type}`, {
      color: type === 'alpha_boss' ? 0x450a0a : 0x334155,
      metalness: 0.78,
      roughness: 0.32,
      emissive: type === 'alpha_boss' ? 0x991b1b : 0x000000,
      emissiveIntensity: type === 'alpha_boss' ? 0.5 : 0,
    });
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.34, 0.25), armorMat);
    chestPlate.position.set(0, 1.24, 0.06);
    root.add(chestPlate);
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), armorMat);
      pauldron.position.set(side * 0.28, 1.44, 0.04);
      root.add(pauldron);
    }
    if (type === 'alpha_boss') {
      const coreMat = getPooledSimpleMat('alpha_boss_core', {
        color: 0xf97316,
        emissive: 0xf59e0b,
        emissiveIntensity: 2.0,
        roughness: 0.2,
      });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 1), coreMat);
      core.position.set(0, 1.24, 0.20);
      root.add(core);
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.30, 6), coreMat);
        horn.position.set(side * 0.11, 1.84, 0.08);
        horn.rotation.z = -side * 0.35;
        root.add(horn);
      }
    }
  } else if (type === 'spitter') {
    const acidMat = getPooledSimpleMat('spitter_acid_sac', {
      color: 0x84cc16,
      emissive: 0x65a30d,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    const sac1 = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), acidMat);
    sac1.position.set(-0.085, 1.26, 0.15);
    const sac2 = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), acidMat);
    sac2.position.set(0.10, 1.14, 0.14);
    root.add(sac1, sac2);
  }

  // Exposed necrotic wound & ribs across torn chest
  const wound = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), bloodMat);
  wound.scale.set(1.1, 1.35, 0.45);
  wound.position.set(0.045, 1.20, 0.135);
  root.add(wound);
  for (let r = 0; r < 3; r++) {
    const rib = new THREE.Mesh(new THREE.CapsuleGeometry(0.010, 0.095, 3, 6), boneMat);
    rib.rotation.z = Math.PI / 2 - 0.12;
    rib.position.set(0.036, 1.25 - r * 0.045, 0.152);
    root.add(rib);
  }

  const pelvis = new THREE.Mesh(g.pelvis, pantsMat);
  pelvis.position.set(0, 0.88, 0);
  root.add(pelvis);

  const neck = new THREE.Mesh(g.neck, fleshMat);
  neck.position.set(0, 1.44, 0.08);
  neck.rotation.x = 0.25;
  root.add(neck);

  // Gaunt Skull Head + Open Jagged Jaw + Glowing Sunken Eyes
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 1.65, 0.11);
  head.rotation.x = 0.14;
  head.rotation.z = type === 'screamer' ? -0.18 : 0.08;
  root.add(head);

  const cranium = new THREE.Mesh(g.cranium, fleshMat);
  cranium.scale.set(0.92, 1.06, 1.02);
  cranium.castShadow = true;
  head.add(cranium);

  const jaw = new THREE.Mesh(g.jaw, fleshMat);
  jaw.position.set(0, -0.068, 0.030);
  jaw.rotation.x = type === 'screamer' || type === 'spitter' ? 0.35 : 0.18;
  head.add(jaw);

  for (let t = -2; t <= 2; t++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.022, 4), boneMat);
    tooth.rotation.x = Math.PI;
    tooth.position.set(t * 0.013, -0.044, 0.105);
    head.add(tooth);
  }

  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), bloodMat);
    socket.scale.set(1.1, 0.85, 0.45);
    socket.position.set(side * 0.042, 0.020, dir * 0.105);
    head.add(socket);

    const eye = new THREE.Mesh(g.eyeIris, eyeGlowMat);
    eye.position.set(side * 0.042, 0.020, dir * 0.114);
    head.add(eye);
  }

  // Reached Zombie Arms with Tattered Sleeves + Articulated Elbow & Pale Clawed Forearms
  const buildZombieArm = (side: -1 | 1, name: string, reachRot: number) => {
    const arm = new THREE.Group();
    arm.name = name;
    arm.position.set(side * 0.245, 1.40, 0.06);
    arm.rotation.x = reachRot;

    const shoulder = new THREE.Mesh(g.shoulderCap, clothMat);
    const upper = new THREE.Mesh(g.armUpper, clothMat);
    arm.add(shoulder, upper);

    const forearmPivot = new THREE.Group();
    forearmPivot.name = side < 0 ? 'leftForearm' : 'rightForearm';
    forearmPivot.position.set(0, -0.28, 0);
    arm.add(forearmPivot);

    const fore = new THREE.Mesh(g.armFore, fleshMat);
    fore.position.set(0, 0.28, 0);
    const palm = new THREE.Mesh(g.palm, fleshMat);
    palm.position.set(0, -0.28, 0);
    forearmPivot.add(fore, palm);

    for (let f = 0; f < 4; f++) {
      const claw = new THREE.Mesh(g.finger, bloodMat);
      claw.position.set((f - 1.5) * 0.013, -0.33, 0.012);
      claw.rotation.x = 0.45;
      forearmPivot.add(claw);
    }
    root.add(arm);
  };
  buildZombieArm(-1, 'leftArm', -Math.PI / 2.8);
  buildZombieArm(1, 'rightArm', -Math.PI / 2.6);

  // Shambling Legs with Articulated Knee Pivots (ground bottom at y=0)
  const buildZombieLeg = (side: -1 | 1, name: string) => {
    const leg = new THREE.Group();
    leg.name = name;
    leg.position.set(side * 0.105, 0.87, 0);
    const thigh = new THREE.Mesh(g.legThigh, pantsMat);
    thigh.castShadow = true;
    leg.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.name = side < 0 ? 'leftShin' : 'rightShin';
    shinPivot.position.set(0, -0.41, 0);
    leg.add(shinPivot);

    const shin = new THREE.Mesh(g.legShin, side > 0 ? fleshMat : pantsMat);
    shin.position.set(0, 0.41, 0);
    const boot = new THREE.Mesh(g.bootInstep, bloodMat);
    boot.position.set(0, -0.425, 0.048);
    const sole = new THREE.Mesh(g.bootSole, soleMat);
    sole.position.set(0, -0.448, 0.040);
    shinPivot.add(shin, boot, sole);
    root.add(leg);
  };
  buildZombieLeg(-1, 'leftLeg');
  buildZombieLeg(1, 'rightLeg');

  // Record original per-mesh material for damage flash restoration
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.userData.origMaterial = obj.material;
    }
  });

  return root;
}
