import * as THREE from 'three';
import { LandmarkDefinition } from './LandmarkTypes';
import {
  createLandmarkSignMaterial,
  getSharedBoxGeo,
  getSharedCylinderGeo,
  getSharedLandmarkBasic,
  getSharedLandmarkMaterial,
} from './LandmarkMaterials';
import { UnifiedPhysicsManager } from '../physics/UnifiedPhysicsManager';

export interface BuiltLandmarkExterior {
  group: THREE.Group;
  detailGroup: THREE.Group;
  beaconMesh?: THREE.Mesh;
  animatedParts: Array<{ mesh: THREE.Object3D; axis: 'y' | 'z'; speed: number }>;
  colliderIds: string[];
  dispose: () => void;
}

export function buildLandmarkExterior(lm: LandmarkDefinition): BuiltLandmarkExterior {
  const group = new THREE.Group();
  group.name = `landmark_ext_${lm.id}`;
  group.position.set(lm.worldX, lm.padElevation, lm.worldZ);

  const detailGroup = new THREE.Group();
  detailGroup.name = `landmark_ext_detail_${lm.id}`;
  group.add(detailGroup);

  const animatedParts: Array<{ mesh: THREE.Object3D; axis: 'y' | 'z'; speed: number }> = [];
  const colliderIds: string[] = [];

  const hw = lm.footprintHalfW;
  const hd = lm.footprintHalfD;
  const aboveFloors = lm.floors.filter((f) => !f.isBasement && !f.isRoof);
  const totalHeight = Math.max(
    4.6,
    aboveFloors.reduce((acc, f) => acc + f.ceilingH, 0) + 0.4
  );

  const wallMat = getSharedLandmarkMaterial('ext_wall', lm.primaryColor, { roughness: 0.72, metalness: 0.15 });
  const accentMat = getSharedLandmarkMaterial('ext_accent', lm.accentColor, { roughness: 0.45, metalness: 0.4 });
  const darkMetalMat = getSharedLandmarkMaterial('dark_metal', 0x1e293b, { roughness: 0.38, metalness: 0.72 });
  const concreteMat = getSharedLandmarkMaterial('concrete', 0x64748b, { roughness: 0.88, metalness: 0.05 });
  const asphaltMat = getSharedLandmarkMaterial('asphalt', 0x262930, { roughness: 0.92, metalness: 0.04 });
  const glassMat = getSharedLandmarkMaterial('glass', 0x7dd3fc, {
    roughness: 0.1,
    metalness: 0.3,
    transparent: true,
    opacity: 0.46,
    doubleSide: true,
  });

  // 1. Concrete retaining plinth apron sealing basement rim & creating flush compound pad
  const apronW = hw * 2 + 24;
  const apronD = hd * 2 + 24;
  const apronMesh = new THREE.Mesh(getSharedBoxGeo(apronW, 0.34, apronD), concreteMat);
  apronMesh.position.set(0, -0.11, 0);
  apronMesh.receiveShadow = true;
  group.add(apronMesh);

  // Extended asphalt forecourt / parking lot + approach driveway spur
  const courtMesh = new THREE.Mesh(getSharedBoxGeo(lm.padRadius * 1.45, 0.14, lm.padRadius * 1.45), asphaltMat);
  courtMesh.position.set(0, -0.05, 0);
  courtMesh.receiveShadow = true;
  group.add(courtMesh);

  // Smooth entry threshold ramp at South Entrance (+Z) bridging apron (0.06) to F1 slab (0.24)
  const entryRamp = new THREE.Mesh(getSharedBoxGeo(6.2, 0.22, 3.6), concreteMat);
  entryRamp.position.set(0, 0.11, hd + 1.5);
  entryRamp.receiveShadow = true;
  group.add(entryRamp);

  // Approach road spur extending past pad edge toward world roads
  const spurLen = 32;
  const spurX = lm.approachSide === 'E' ? lm.padRadius * 0.72 + spurLen * 0.45 : lm.approachSide === 'W' ? -(lm.padRadius * 0.72 + spurLen * 0.45) : 0;
  const spurZ = lm.approachSide === 'S' ? lm.padRadius * 0.72 + spurLen * 0.45 : lm.approachSide === 'N' ? -(lm.padRadius * 0.72 + spurLen * 0.45) : 0;
  const spurW = lm.approachSide === 'E' || lm.approachSide === 'W' ? spurLen : 8.2;
  const spurD = lm.approachSide === 'N' || lm.approachSide === 'S' ? spurLen : 8.2;
  const spurMesh = new THREE.Mesh(getSharedBoxGeo(spurW, 0.12, spurD), asphaltMat);
  spurMesh.position.set(spurX, -0.04, spurZ);
  spurMesh.receiveShadow = true;
  group.add(spurMesh);

  // 2. Main Exterior Building Shell (with wide open South Main Entrance X in [-2.6..+2.6], Y < 3.6m)
  // North wall
  const northWall = new THREE.Mesh(getSharedBoxGeo(hw * 2, totalHeight, 0.42), wallMat);
  northWall.position.set(0, totalHeight * 0.5, -hd);
  northWall.castShadow = true;
  northWall.receiveShadow = true;

  // West & East walls
  const westWall = new THREE.Mesh(getSharedBoxGeo(0.42, totalHeight, hd * 2), wallMat);
  westWall.position.set(-hw, totalHeight * 0.5, 0);
  westWall.castShadow = true;
  const eastWall = new THREE.Mesh(getSharedBoxGeo(0.42, totalHeight, hd * 2), wallMat);
  eastWall.position.set(hw, totalHeight * 0.5, 0);
  eastWall.castShadow = true;

  // South wall split around main double doorway (gap X in [-2.6 .. +2.6], height 3.6m)
  const segW = hw - 2.6;
  const southLeft = new THREE.Mesh(getSharedBoxGeo(segW, totalHeight, 0.42), wallMat);
  southLeft.position.set(-(2.6 + segW * 0.5), totalHeight * 0.5, hd);
  southLeft.castShadow = true;
  const southRight = new THREE.Mesh(getSharedBoxGeo(segW, totalHeight, 0.42), wallMat);
  southRight.position.set(2.6 + segW * 0.5, totalHeight * 0.5, hd);
  southRight.castShadow = true;
  const headerH = Math.max(0.8, totalHeight - 3.6);
  const southHeader = new THREE.Mesh(getSharedBoxGeo(5.2, headerH, 0.42), wallMat);
  southHeader.position.set(0, 3.6 + headerH * 0.5, hd);

  // Entrance Canopy & Crisp Facade Sign
  const canopy = new THREE.Mesh(getSharedBoxGeo(7.4, 0.28, 3.2), darkMetalMat);
  canopy.position.set(0, 3.68, hd + 1.6);
  const signBack = new THREE.Mesh(getSharedBoxGeo(9.2, 1.45, 0.24), darkMetalMat);
  signBack.position.set(0, 4.55, hd + 0.34);
  const signFace = new THREE.Mesh(
    getSharedBoxGeo(8.8, 1.25, 0.08),
    createLandmarkSignMaterial(lm.id, lm.shortName, `${lm.category.toUpperCase()} SECTOR #${lm.index}`, lm.accentColor)
  );
  signFace.position.set(0, 4.55, hd + 0.48);

  // Architectural trim bands & glazing strips per floor
  group.add(northWall, westWall, eastWall, southLeft, southRight, southHeader, canopy, signBack, signFace);

  for (let fl = 0; fl < aboveFloors.length; fl++) {
    const bandY = fl * 3.8 + 2.05;
    if (bandY + 0.7 < totalHeight) {
      const glassSLeft = new THREE.Mesh(getSharedBoxGeo(Math.max(2, segW - 1.5), 1.35, 0.08), glassMat);
      glassSLeft.position.set(-(2.6 + segW * 0.5), bandY, hd + 0.24);
      const glassSRight = new THREE.Mesh(getSharedBoxGeo(Math.max(2, segW - 1.5), 1.35, 0.08), glassMat);
      glassSRight.position.set(2.6 + segW * 0.5, bandY, hd + 0.24);
      const glassN = new THREE.Mesh(getSharedBoxGeo(hw * 1.75, 1.35, 0.08), glassMat);
      glassN.position.set(0, bandY, -hd - 0.24);
      detailGroup.add(glassSLeft, glassSRight, glassN);
    }
  }

  // Parapet cornice ring (roof slab is either walkable roof floor from interior or capped shell)
  const hasRoofFloor = lm.floors.some((f) => f.isRoof);
  if (!hasRoofFloor) {
    const roofCap = new THREE.Mesh(getSharedBoxGeo(hw * 2 + 0.6, 0.36, hd * 2 + 0.6), darkMetalMat);
    roofCap.position.set(0, totalHeight + 0.18, 0);
    group.add(roofCap);
  }
  const parapetBand = new THREE.Mesh(getSharedBoxGeo(hw * 2 + 0.8, 0.45, hd * 2 + 0.8), accentMat);
  parapetBand.position.set(0, totalHeight - 0.2, 0);
  group.add(parapetBand);

  // Beacon light indicator on tall structures
  const beaconMat = getSharedLandmarkBasic(lm.accentColor);
  const beaconMesh = new THREE.Mesh(getSharedCylinderGeo(0.28, 0.28, 0.45, 8), beaconMat);
  beaconMesh.position.set(hw - 1.2, totalHeight + 1.4, hd - 1.2);
  detailGroup.add(beaconMesh);

  // 3. Unique Architecture Silhouettes & Exterior Props per exteriorStyle
  const style = lm.exteriorStyle;

  if (style === 'airport' || style === 'airbase') {
    // Runway strip & parked jet / aircraft
    const runway = new THREE.Mesh(getSharedBoxGeo(96, 0.14, 14), asphaltMat);
    runway.position.set(0, -0.02, -hd - 24);
    detailGroup.add(runway);
    for (let r = -36; r <= 36; r += 12) {
      const dash = new THREE.Mesh(getSharedBoxGeo(6, 0.16, 0.6), getSharedLandmarkBasic(0xf8fafc));
      dash.position.set(r, 0.0, -hd - 24);
      detailGroup.add(dash);
    }
    // Air Traffic Control Tower Spire
    const tower = new THREE.Mesh(getSharedCylinderGeo(2.2, 2.8, 16, 10), wallMat);
    tower.position.set(hw + 7, 8, -hd + 2);
    const cab = new THREE.Mesh(getSharedCylinderGeo(4.2, 3.0, 3.2, 10), glassMat);
    cab.position.set(hw + 7, 17.2, -hd + 2);
    const dish = new THREE.Mesh(getSharedBoxGeo(3.6, 0.5, 0.5), accentMat);
    dish.position.set(hw + 7, 19.6, -hd + 2);
    animatedParts.push({ mesh: dish, axis: 'y', speed: 1.2 });
    detailGroup.add(tower, cab, dish);

    // Parked aircraft fuselage & swept wings
    const fuselage = new THREE.Mesh(
      getSharedCylinderGeo(1.3, 1.1, 14, 10),
      getSharedLandmarkMaterial('plane', style === 'airbase' ? 0x4b5563 : 0xf1f5f9, { metalness: 0.5, roughness: 0.35 })
    );
    fuselage.rotation.z = Math.PI / 2;
    fuselage.position.set(-hw - 14, 1.8, -hd - 6);
    const wings = new THREE.Mesh(getSharedBoxGeo(3.2, 0.25, 16), darkMetalMat);
    wings.position.set(-hw - 14, 1.7, -hd - 6);
    detailGroup.add(fuselage, wings);
  } else if (style === 'seaport' || style === 'naval_base') {
    const seaOffsetZ = lm.approachSide === 'N' ? 28 : -28;
    const harborWater = new THREE.Mesh(
      getSharedBoxGeo(64, 0.4, 28),
      getSharedLandmarkMaterial('harbor_water', 0x0e4f6e, { roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.85 })
    );
    harborWater.position.set(0, -1.2, seaOffsetZ);
    detailGroup.add(harborWater);

    // Dock Gantry Crane
    const craneLegL = new THREE.Mesh(getSharedBoxGeo(1.1, 13, 1.1), accentMat);
    craneLegL.position.set(-10, 6.5, seaOffsetZ * 0.52);
    const craneLegR = craneLegL.clone();
    craneLegR.position.x = 10;
    const craneBoom = new THREE.Mesh(getSharedBoxGeo(26, 1.2, 2.2), accentMat);
    craneBoom.position.set(0, 13.2, seaOffsetZ * 0.55);
    detailGroup.add(craneLegL, craneLegR, craneBoom);

    // Stacked Cargo Containers & Moored Vessel
    const containerColors = [0x991b1b, 0x1d4ed8, 0xd97706, 0x047857];
    for (let c = 0; c < 4; c++) {
      const cMesh = new THREE.Mesh(
        getSharedBoxGeo(6.2, 2.6, 2.5),
        getSharedLandmarkMaterial(`cont_${c}`, containerColors[c], { roughness: 0.65, metalness: 0.45 })
      );
      cMesh.position.set(-hw - 8, 1.3 + (c >= 2 ? 2.6 : 0), (c % 2) * 3.2 - 1.5);
      detailGroup.add(cMesh);
    }
    const hull = new THREE.Mesh(getSharedBoxGeo(24, 3.5, 6.4), darkMetalMat);
    hull.position.set(4, 0.2, seaOffsetZ);
    const bridge = new THREE.Mesh(getSharedBoxGeo(5, 4.2, 4.8), wallMat);
    bridge.position.set(-3, 3.8, seaOffsetZ);
    detailGroup.add(hull, bridge);
  } else if (style === 'nuclear') {
    // Hyperbolic Cooling Tower + Containment Dome
    const towerLower = new THREE.Mesh(getSharedCylinderGeo(6.8, 9.2, 13, 16), concreteMat);
    towerLower.position.set(-hw - 12, 6.5, -4);
    const towerUpper = new THREE.Mesh(getSharedCylinderGeo(8.2, 6.8, 10, 16), concreteMat);
    towerUpper.position.set(-hw - 12, 18, -4);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(9.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      wallMat
    );
    dome.position.set(hw + 12, 0, -2);
    detailGroup.add(towerLower, towerUpper, dome);
  } else if (style === 'oil_refinery') {
    // Cracking Towers, Flare Stack & Spherical Storage Tanks
    for (let t = 0; t < 3; t++) {
      const col = new THREE.Mesh(getSharedCylinderGeo(1.5, 1.7, 15 + t * 2, 12), darkMetalMat);
      col.position.set(-hw - 8 - t * 5, (15 + t * 2) * 0.5, -6 + t * 3);
      detailGroup.add(col);
    }
    const tankMat = getSharedLandmarkMaterial('lpg_tank', 0xe2e8f0, { roughness: 0.3, metalness: 0.65 });
    for (let s = 0; s < 2; s++) {
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 10), tankMat);
      sphere.position.set(hw + 10, 4.8, -6 + s * 10);
      detailGroup.add(sphere);
    }
    const flare = new THREE.Mesh(getSharedCylinderGeo(0.45, 0.7, 20, 8), darkMetalMat);
    flare.position.set(hw + 10, 10, -16);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), getSharedLandmarkBasic(0xf97316));
    flame.position.set(hw + 10, 20.6, -16);
    detailGroup.add(flare, flame);
  } else if (style === 'water_plant') {
    // Twin Circular Clarifier Basins
    for (let b = 0; b < 2; b++) {
      const basinWall = new THREE.Mesh(getSharedCylinderGeo(9.2, 9.6, 2.2, 20), concreteMat);
      basinWall.position.set(-hw - 12, 1.1, -8 + b * 20);
      const waterDisk = new THREE.Mesh(
        getSharedCylinderGeo(8.5, 8.5, 0.25, 20),
        getSharedLandmarkMaterial('clarifier_water', 0x0284c7, { roughness: 0.15, transparent: true, opacity: 0.88 })
      );
      waterDisk.position.set(-hw - 12, 1.9, -8 + b * 20);
      const bridge = new THREE.Mesh(getSharedBoxGeo(17.5, 0.35, 1.1), accentMat);
      bridge.position.set(-hw - 12, 2.35, -8 + b * 20);
      animatedParts.push({ mesh: bridge, axis: 'y', speed: 0.22 });
      detailGroup.add(basinWall, waterDisk, bridge);
    }
  } else if (style === 'power_grid') {
    // High-Voltage Transformer Yard & Lattice Pylons
    for (let p = 0; p < 3; p++) {
      const xform = new THREE.Mesh(getSharedBoxGeo(3.6, 3.2, 2.6), darkMetalMat);
      xform.position.set(-hw - 9, 1.6, -8 + p * 8);
      const pylon = new THREE.Mesh(getSharedCylinderGeo(0.55, 1.6, 15, 4), darkMetalMat);
      pylon.position.set(hw + 10, 7.5, -8 + p * 8);
      const cross = new THREE.Mesh(getSharedBoxGeo(6.4, 0.35, 0.35), accentMat);
      cross.position.set(hw + 10, 13.5, -8 + p * 8);
      detailGroup.add(xform, pylon, cross);
    }
  } else if (style === 'stadium') {
    // Stadium Floodlight Pylons + Green Turf Pitch
    const pitch = new THREE.Mesh(
      getSharedBoxGeo(28, 0.14, 18),
      getSharedLandmarkMaterial('turf', 0x15803d, { roughness: 0.85 })
    );
    pitch.position.set(0, 0.02, -hd - 14);
    detailGroup.add(pitch);
    const corners = [
      [-18, -hd - 24],
      [18, -hd - 24],
      [-18, -hd - 4],
      [18, -hd - 4],
    ];
    for (const [cx, cz] of corners) {
      const mast = new THREE.Mesh(getSharedCylinderGeo(0.45, 0.7, 17, 8), darkMetalMat);
      mast.position.set(cx, 8.5, cz);
      const lightRack = new THREE.Mesh(getSharedBoxGeo(3.8, 1.6, 0.4), getSharedLandmarkBasic(0xfef08a));
      lightRack.position.set(cx, 17.2, cz);
      detailGroup.add(mast, lightRack);
    }
  } else if (style === 'observatory' || style === 'radar_base' || style === 'space_centre') {
    // Hemisphere Dome / Radome + Dish Array
    const domeBase = new THREE.Mesh(getSharedCylinderGeo(7.5, 8.0, 2.2, 16), wallMat);
    domeBase.position.set(0, totalHeight + 1.1, -2);
    const domeCap = new THREE.Mesh(
      new THREE.SphereGeometry(7.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      wallMat
    );
    domeCap.position.set(0, totalHeight + 2.2, -2);
    detailGroup.add(domeBase, domeCap);

    if (style === 'observatory') {
      const barrel = new THREE.Mesh(getSharedCylinderGeo(0.7, 0.9, 6.2, 12), accentMat);
      barrel.rotation.x = Math.PI * 0.28;
      barrel.position.set(0, totalHeight + 6.4, 2.5);
      detailGroup.add(barrel);
    } else {
      const dish = new THREE.Mesh(
        new THREE.ConeGeometry(4.6, 2.2, 16, 1, true),
        getSharedLandmarkMaterial('dish', 0xf1f5f9, { doubleSide: true, metalness: 0.4 })
      );
      dish.rotation.x = -Math.PI * 0.35;
      dish.position.set(-hw - 10, 6.5, -4);
      animatedParts.push({ mesh: dish, axis: 'y', speed: 0.35 });
      detailGroup.add(dish);
    }
  } else if (style === 'secretariat') {
    // Neoclassical Columns Portico + Dome
    for (let c = -3; c <= 3; c++) {
      if (Math.abs(c) < 1) continue;
      const col = new THREE.Mesh(getSharedCylinderGeo(0.42, 0.48, 5.2, 10), wallMat);
      col.position.set(c * 2.4, 2.6, hd + 2.6);
      detailGroup.add(col);
    }
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(6.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      accentMat
    );
    dome.position.set(0, totalHeight, 0);
    detailGroup.add(dome);
  } else if (style === 'fire_complex') {
    // 4-Story Hose Training Tower + Red Engine Bays
    const hoseTower = new THREE.Mesh(getSharedBoxGeo(4.8, 16, 4.8), wallMat);
    hoseTower.position.set(hw + 3.2, 8, -hd + 3.5);
    const trim = new THREE.Mesh(getSharedBoxGeo(5.1, 0.6, 5.1), accentMat);
    trim.position.set(hw + 3.2, 15.6, -hd + 3.5);
    detailGroup.add(hoseTower, trim);
  } else if (style === 'prison' || style === 'quarantine' || style === 'refugee_camp') {
    // Corner Watchtowers & Perimeter Security Wall with wide south entrance gap
    const towerOffsets = [
      [-hw - 12, -hd - 12],
      [hw + 12, -hd - 12],
      [-hw - 12, hd + 12],
      [hw + 12, hd + 12],
    ];
    for (const [tx, tz] of towerOffsets) {
      const post = new THREE.Mesh(getSharedBoxGeo(2.8, 8.5, 2.8), concreteMat);
      post.position.set(tx, 4.25, tz);
      const booth = new THREE.Mesh(getSharedBoxGeo(3.6, 2.4, 3.6), accentMat);
      booth.position.set(tx, 9.6, tz);
      detailGroup.add(post, booth);
    }
  } else if (style === 'hospital' || style === 'police_hq' || style === 'eoc' || style === 'cbd_tower') {
    // Rooftop Helipad Emblem & Emergency Cross/Badge
    const heliPad = new THREE.Mesh(getSharedCylinderGeo(5.2, 5.2, 0.14, 18), darkMetalMat);
    heliPad.position.set(0, totalHeight + 0.12, 0);
    const hLeft = new THREE.Mesh(getSharedBoxGeo(0.6, 0.16, 3.8), getSharedLandmarkBasic(0xfacc15));
    hLeft.position.set(-1.3, totalHeight + 0.16, 0);
    const hRight = hLeft.clone();
    hRight.position.x = 1.3;
    const hCross = new THREE.Mesh(getSharedBoxGeo(3.2, 0.16, 0.6), getSharedLandmarkBasic(0xfacc15));
    hCross.position.set(0, totalHeight + 0.16, 0);
    detailGroup.add(heliPad, hLeft, hRight, hCross);
  }

  // Register outer structural walls into collider list (split around South doorway X in [-2.6..+2.6])
  const baseY = lm.padElevation;
  const registerCompoundColliders = (phys: UnifiedPhysicsManager) => {
    const addBox = (suffix: string, lx: number, ly: number, lz: number, w: number, h: number, d: number) => {
      const cid = `lm_ext_${lm.id}_${suffix}`;
      phys.registerBoxCollider(cid, 'building', [lm.worldX + lx, baseY + ly, lm.worldZ + lz], w, h, d, 0, false);
      colliderIds.push(cid);
    };
    addBox('wall_n', 0, totalHeight * 0.5, -hd, hw * 2, totalHeight, 0.5);
    addBox('wall_w', -hw, totalHeight * 0.5, 0, 0.5, totalHeight, hd * 2);
    addBox('wall_e', hw, totalHeight * 0.5, 0, 0.5, totalHeight, hd * 2);
    addBox('wall_sl', -(2.6 + segW * 0.5), totalHeight * 0.5, hd, segW, totalHeight, 0.5);
    addBox('wall_sr', 2.6 + segW * 0.5, totalHeight * 0.5, hd, segW, totalHeight, 0.5);
    addBox('wall_sh', 0, 3.6 + headerH * 0.5, hd, 5.2, headerH, 0.5);
  };

  const physMgr = UnifiedPhysicsManager.getInstance();
  if (physMgr) {
    registerCompoundColliders(physMgr);
  }

  const dispose = () => {
    const pm = UnifiedPhysicsManager.getInstance();
    if (pm) {
      for (const cid of colliderIds) pm.unregisterCollider(cid);
    }
    colliderIds.length = 0;
    group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (child.geometry && !child.geometry.userData?.__sharedResource) child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => {
            if (m && !m.userData?.__sharedResource) m.dispose();
          });
        } else if (child.material && !child.material.userData?.__sharedResource) {
          child.material.dispose();
        }
      }
    });
  };

  return { group, detailGroup, beaconMesh, animatedParts, colliderIds, dispose };
}
