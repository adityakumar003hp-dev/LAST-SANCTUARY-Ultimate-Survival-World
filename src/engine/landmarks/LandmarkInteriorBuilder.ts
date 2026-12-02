import * as THREE from 'three';
import {
  LandmarkDefinition,
  LandmarkFloorSpec,
  LandmarkInteractableSpec,
  LandmarkRoomKind,
  LandmarkRoomSpec,
  LandmarkRuntimeRecord,
} from './LandmarkTypes';
import {
  getSharedBoxGeo,
  getSharedCylinderGeo,
  getSharedLandmarkBasic,
  getSharedLandmarkMaterial,
} from './LandmarkMaterials';
import { UnifiedPhysicsManager } from '../physics/UnifiedPhysicsManager';

export interface DoorVisualHandle {
  interactableId: string;
  roomId: string;
  mesh: THREE.Mesh;
  statusLed?: THREE.Mesh;
  colliderId: string;
  closedPos: THREE.Vector3;
  openPos: THREE.Vector3;
  isSecret: boolean;
}

export interface InteractableVisualHandle {
  spec: LandmarkInteractableSpec;
  worldPos: THREE.Vector3;
  indicatorMesh?: THREE.Mesh;
  propGroup: THREE.Group;
}

export interface BuiltLandmarkInterior {
  landmark: LandmarkDefinition;
  group: THREE.Group;
  elevatorCab: THREE.Group;
  elevatorCurrentY: number;
  elevatorTargetY: number;
  doors: Map<string, DoorVisualHandle>;
  interactables: InteractableVisualHandle[];
  colliderIds: string[];
  localLights: THREE.PointLight[];
  updateVisuals: (delta: number, record: LandmarkRuntimeRecord, playerPos: THREE.Vector3) => void;
  getFloorElevationAt: (worldX: number, worldY: number, worldZ: number) => number | null;
  getInteriorEnvelopeAt: (
    worldX: number,
    worldY: number,
    worldZ: number
  ) => {
    floorY: number;
    ceilingY: number;
    halfW: number;
    halfD: number;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    inElevator: boolean;
    elevBounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  } | null;
  snapElevatorToFloor: (floorY: number) => void;
  dispose: () => void;
}

function addRoomFurnitureProps(
  group: THREE.Group,
  room: LandmarkRoomSpec,
  baseY: number,
  accentColor: number
) {
  const cx = (room.minX + room.maxX) * 0.5;
  const cz = (room.minZ + room.maxZ) * 0.5;
  const w = room.maxX - room.minX;
  const d = room.maxZ - room.minZ;

  const metalMat = getSharedLandmarkMaterial('prop_metal', 0x334155, { roughness: 0.4, metalness: 0.7 });
  const woodMat = getSharedLandmarkMaterial('prop_wood', 0x784b2a, { roughness: 0.78, metalness: 0.05 });
  const whiteMat = getSharedLandmarkMaterial('prop_white', 0xe2e8f0, { roughness: 0.55, metalness: 0.1 });
  const accentMat = getSharedLandmarkMaterial('prop_accent', accentColor, { roughness: 0.45, metalness: 0.35 });
  const screenMat = getSharedLandmarkBasic(0x38bdf8);

  const kind: LandmarkRoomKind = room.kind;

  // Ceiling LED troffer bar (visual fixture, zero dynamic PointLight cost)
  const ceilingBar = new THREE.Mesh(
    getSharedBoxGeo(Math.min(2.6, w * 0.45), 0.08, 0.45),
    getSharedLandmarkBasic(room.isSecret ? 0xf59e0b : 0xe0f2fe)
  );
  ceilingBar.position.set(cx, baseY + 3.45, cz);
  group.add(ceilingBar);

  if (kind === 'medical' || kind === 'icu' || kind === 'morgue') {
    // Hospital beds / mortuary steel units
    const bed = new THREE.Mesh(getSharedBoxGeo(1.1, 0.65, 2.1), whiteMat);
    bed.position.set(cx + Math.min(1.4, w * 0.22), baseY + 0.35, cz);
    const monitor = new THREE.Mesh(getSharedBoxGeo(0.55, 0.5, 0.3), screenMat);
    monitor.position.set(cx + Math.min(1.4, w * 0.22), baseY + 1.15, cz - 0.8);
    group.add(bed, monitor);
  } else if (kind === 'lab' || kind === 'cleanroom') {
    // Stainless workbench & bio-hood cylinders
    const bench = new THREE.Mesh(getSharedBoxGeo(Math.min(3.2, w * 0.5), 0.9, 1.0), whiteMat);
    bench.position.set(cx, baseY + 0.45, room.minZ + 1.1);
    const vialTank = new THREE.Mesh(getSharedCylinderGeo(0.32, 0.32, 1.45, 10), accentMat);
    vialTank.position.set(cx + 0.9, baseY + 0.75, room.minZ + 1.1);
    group.add(bench, vialTank);
  } else if (kind === 'reactor' || kind === 'pump_hall' || kind === 'turbine_hall' || kind === 'utility') {
    // Glowing core / heavy turbine cylinder + piping
    const core = new THREE.Mesh(getSharedCylinderGeo(0.85, 0.95, 2.6, 14), metalMat);
    core.position.set(cx + 1.1, baseY + 1.3, cz - 0.6);
    const ring = new THREE.Mesh(getSharedCylinderGeo(0.95, 0.95, 0.25, 14), getSharedLandmarkBasic(0x22d3ee));
    ring.position.set(cx + 1.1, baseY + 1.85, cz - 0.6);
    group.add(core, ring);
  } else if (kind === 'server_room' || kind === 'comms' || kind === 'atc_cab' || kind === 'bunker_war_room') {
    // Server racks & dual curved telemetry consoles
    for (let r = -1; r <= 1; r += 2) {
      const rack = new THREE.Mesh(getSharedBoxGeo(0.85, 2.3, 0.9), metalMat);
      rack.position.set(cx + r * Math.min(1.8, w * 0.26), baseY + 1.15, room.minZ + 1.1);
      const led = new THREE.Mesh(getSharedBoxGeo(0.65, 1.6, 0.06), screenMat);
      led.position.set(cx + r * Math.min(1.8, w * 0.26), baseY + 1.25, room.minZ + 1.58);
      group.add(rack, led);
    }
    if (kind === 'bunker_war_room') {
      const mapTable = new THREE.Mesh(getSharedBoxGeo(2.8, 0.85, 1.8), metalMat);
      mapTable.position.set(cx, baseY + 0.42, cz + 0.6);
      const holoPad = new THREE.Mesh(getSharedBoxGeo(2.2, 0.08, 1.3), screenMat);
      holoPad.position.set(cx, baseY + 0.89, cz + 0.6);
      group.add(mapTable, holoPad);
    }
  } else if (kind === 'observatory_dome') {
    // Equatorial telescope pedestal & angled optical tube inside dome room
    const pier = new THREE.Mesh(getSharedCylinderGeo(0.75, 1.0, 2.0, 12), metalMat);
    pier.position.set(cx + 1.2, baseY + 1.0, cz);
    const tube = new THREE.Mesh(getSharedCylinderGeo(0.45, 0.55, 3.8, 12), accentMat);
    tube.rotation.x = Math.PI * 0.26;
    tube.position.set(cx + 1.2, baseY + 2.5, cz + 0.4);
    group.add(pier, tube);
  } else if (kind === 'cellblock') {
    // Steel cell partition bars
    for (let b = -2; b <= 2; b++) {
      const bar = new THREE.Mesh(getSharedCylinderGeo(0.05, 0.05, 3.0, 6), metalMat);
      bar.position.set(cx + b * 0.6, baseY + 1.5, room.minZ + 2.2);
      group.add(bar);
    }
  } else if (kind === 'warehouse_bay' || kind === 'hangar' || kind === 'storage' || kind === 'garage') {
    // Industrial pallet racks & cargo crates
    const rack = new THREE.Mesh(getSharedBoxGeo(Math.min(3.2, w * 0.45), 2.4, 1.1), metalMat);
    rack.position.set(cx + Math.min(1.6, w * 0.22), baseY + 1.2, room.minZ + 1.2);
    const crate = new THREE.Mesh(getSharedBoxGeo(1.1, 1.0, 1.1), woodMat);
    crate.position.set(cx + Math.min(1.6, w * 0.22), baseY + 0.5, cz + 0.8);
    group.add(rack, crate);
  } else if (kind === 'hydroponics') {
    // Tiered UV grow beds
    const tray = new THREE.Mesh(getSharedBoxGeo(Math.min(3.6, w * 0.55), 0.75, 1.4), metalMat);
    tray.position.set(cx + 0.9, baseY + 0.38, cz);
    const greens = new THREE.Mesh(
      getSharedBoxGeo(Math.min(3.3, w * 0.5), 0.3, 1.1),
      getSharedLandmarkMaterial('hydro_plants', 0x22c55e, { roughness: 0.7 })
    );
    greens.position.set(cx + 0.9, baseY + 0.85, cz);
    group.add(tray, greens);
  } else if (kind === 'library') {
    for (let s = 0; s < 2; s++) {
      const shelf = new THREE.Mesh(getSharedBoxGeo(0.6, 2.3, Math.min(3.2, d * 0.45)), woodMat);
      shelf.position.set(room.minX + 1.0 + s * 2.2, baseY + 1.15, cz);
      group.add(shelf);
    }
  } else if (kind === 'dormitory' || kind === 'suite') {
    const bed = new THREE.Mesh(getSharedBoxGeo(1.4, 0.55, 2.1), woodMat);
    bed.position.set(cx + Math.min(1.4, w * 0.2), baseY + 0.28, room.minZ + 1.4);
    const mattress = new THREE.Mesh(getSharedBoxGeo(1.25, 0.22, 1.9), whiteMat);
    mattress.position.set(cx + Math.min(1.4, w * 0.2), baseY + 0.62, room.minZ + 1.4);
    group.add(bed, mattress);
  } else {
    // Office / Lobby / Cafeteria / Armory / Security table & desk
    const desk = new THREE.Mesh(getSharedBoxGeo(Math.min(2.4, w * 0.42), 0.78, 1.0), woodMat);
    desk.position.set(cx + Math.min(1.2, w * 0.18), baseY + 0.39, cz + 0.2);
    const terminal = new THREE.Mesh(getSharedBoxGeo(0.55, 0.42, 0.18), screenMat);
    terminal.position.set(cx + Math.min(1.2, w * 0.18), baseY + 1.0, cz + 0.2);
    group.add(desk, terminal);
  }
}

function createInteractablePropMesh(spec: LandmarkInteractableSpec, accentColor: number): {
  group: THREE.Group;
  indicator: THREE.Mesh;
} {
  const g = new THREE.Group();
  const metalMat = getSharedLandmarkMaterial('int_metal', 0x334155, { roughness: 0.42, metalness: 0.72 });
  const woodMat = getSharedLandmarkMaterial('int_crate', 0x854d0e, { roughness: 0.8 });
  const accentMat = getSharedLandmarkMaterial('int_accent', accentColor, { roughness: 0.45, metalness: 0.35 });

  let bodyMesh: THREE.Mesh;
  if (spec.kind === 'generator' || spec.kind === 'industrial_machine' || spec.kind === 'water_pump') {
    bodyMesh = new THREE.Mesh(getSharedBoxGeo(1.25, 1.15, 0.9), accentMat);
    bodyMesh.position.y = 0.58;
  } else if (spec.kind === 'safe' || spec.kind === 'locker') {
    bodyMesh = new THREE.Mesh(getSharedBoxGeo(0.9, 1.65, 0.65), metalMat);
    bodyMesh.position.y = 0.83;
  } else if (spec.kind === 'terminal' || spec.kind === 'security_panel' || spec.kind === 'radio' || spec.kind === 'electrical_panel') {
    bodyMesh = new THREE.Mesh(getSharedBoxGeo(0.95, 1.35, 0.5), metalMat);
    bodyMesh.position.y = 0.68;
  } else if (spec.kind === 'document') {
    bodyMesh = new THREE.Mesh(getSharedBoxGeo(0.75, 0.8, 0.55), woodMat);
    bodyMesh.position.y = 0.4;
    const folder = new THREE.Mesh(getSharedBoxGeo(0.4, 0.06, 0.3), getSharedLandmarkBasic(0xfef08a));
    folder.position.y = 0.83;
    g.add(folder);
  } else if (spec.kind === 'elevator') {
    bodyMesh = new THREE.Mesh(getSharedBoxGeo(0.28, 0.5, 0.14), metalMat);
    bodyMesh.position.y = 1.25;
  } else {
    bodyMesh = new THREE.Mesh(getSharedBoxGeo(1.05, 0.82, 0.75), woodMat);
    bodyMesh.position.y = 0.41;
  }
  g.add(bodyMesh);

  const indColor =
    spec.kind === 'generator'
      ? 0xf59e0b
      : spec.kind === 'document'
        ? 0xfef08a
        : spec.kind === 'elevator'
          ? 0x38bdf8
          : 0x22c55e;
  const indicator = new THREE.Mesh(
    getSharedBoxGeo(0.24, 0.24, 0.24),
    new THREE.MeshBasicMaterial({ color: indColor })
  );
  indicator.position.y = bodyMesh.position.y + 0.78;
  g.add(indicator);

  return { group: g, indicator };
}

export function buildLandmarkInterior(
  lm: LandmarkDefinition,
  record: LandmarkRuntimeRecord
): BuiltLandmarkInterior {
  const group = new THREE.Group();
  group.name = `landmark_int_${lm.id}`;
  group.position.set(lm.worldX, lm.padElevation, lm.worldZ);

  const physMgr = UnifiedPhysicsManager.getInstance();
  const colliderIds: string[] = [];
  const doors = new Map<string, DoorVisualHandle>();
  const interactables: InteractableVisualHandle[] = [];
  const localLights: THREE.PointLight[] = [];

  const registerBox = (id: string, lx: number, ly: number, lz: number, w: number, h: number, d: number, isOpen = false) => {
    if (!physMgr) return;
    physMgr.registerBoxCollider(id, 'wall', [lm.worldX + lx, lm.padElevation + ly, lm.worldZ + lz], w, h, d, 0, isOpen);
    colliderIds.push(id);
  };

  const intWallMat = getSharedLandmarkMaterial('int_wall', 0xcbd5e1, { roughness: 0.8, doubleSide: true });
  const baseWallMat = getSharedLandmarkMaterial('basement_wall', 0x64748b, { roughness: 0.88, doubleSide: true });
  const floorMatMain = getSharedLandmarkMaterial('int_floor', 0x94a3b8, { roughness: 0.65 });
  const stairMat = getSharedLandmarkMaterial('stair_steel', 0x475569, { roughness: 0.55, metalness: 0.45 });
  const doorWoodMat = getSharedLandmarkMaterial('door_std', 0x5c4033, { roughness: 0.68 });
  const doorLockMat = getSharedLandmarkMaterial('door_locked', 0x1e293b, { roughness: 0.35, metalness: 0.75 });
  const elevMat = getSharedLandmarkMaterial('elev_cab', 0x334155, { roughness: 0.4, metalness: 0.7 });

  const emitSlabRect = (minX: number, maxX: number, minZ: number, maxZ: number, y: number, mat: THREE.Material) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    if (w <= 0.1 || d <= 0.1) return;
    const slab = new THREE.Mesh(getSharedBoxGeo(w, 0.24, d), mat);
    slab.position.set((minX + maxX) * 0.5, y - 0.12, (minZ + maxZ) * 0.5);
    slab.receiveShadow = true;
    group.add(slab);
  };

  // 1. Build every floor's slab (with aligned elevator + stairwell voids), basement perimeter walls, staircases, rooms & doors
  for (let fi = 0; fi < lm.floors.length; fi++) {
    const fl = lm.floors[fi];
    const hw = fl.halfW;
    const hd = fl.halfD;
    const fy = fl.floorY;

    const elev = fl.elevatorRect ?? { minX: -6.3, maxX: -3.1, minZ: -1.5, maxZ: 1.5 };
    const hasElevVoid = fi > 0 && !fl.isRoof; // ground/lowest floor has solid pit floor under cab
    const stairVoid = fl.stairDownRect;

    // Partition X bands cleanly so stairVoid & elevVoid never overlap floor slabs
    // Band 1: [-hw .. elev.minX]
    emitSlabRect(-hw, elev.minX, -hd, hd, fy, floorMatMain);
    // Band 2: [elev.minX .. elev.maxX]
    if (hasElevVoid) {
      emitSlabRect(elev.minX, elev.maxX, -hd, elev.minZ, fy, floorMatMain);
      emitSlabRect(elev.minX, elev.maxX, elev.maxZ, hd, fy, floorMatMain);
    } else {
      emitSlabRect(elev.minX, elev.maxX, -hd, hd, fy, floorMatMain);
    }
    // Band 3: [elev.maxX .. 2.9]
    const stairMinX = stairVoid ? stairVoid.minX : 2.9;
    const stairMaxX = stairVoid ? stairVoid.maxX : 6.5;
    emitSlabRect(elev.maxX, stairMinX, -hd, hd, fy, floorMatMain);
    // Band 4: Stairwell X slice
    if (stairVoid) {
      emitSlabRect(stairMinX, stairMaxX, -hd, stairVoid.minZ, fy, floorMatMain);
      emitSlabRect(stairMinX, stairMaxX, stairVoid.maxZ, hd, fy, floorMatMain);
    } else {
      emitSlabRect(stairMinX, stairMaxX, -hd, hd, fy, floorMatMain);
    }
    // Band 5: [stairMaxX .. hw]
    emitSlabRect(stairMaxX, hw, -hd, hd, fy, floorMatMain);

    // If roof floor, add subtle safety parapet around roof edge
    if (fl.isRoof) {
      const parapetH = 1.05;
      const pN = new THREE.Mesh(getSharedBoxGeo(hw * 2, parapetH, 0.25), stairMat);
      pN.position.set(0, fy + parapetH * 0.5, -hd);
      const pS = pN.clone();
      pS.position.z = hd;
      const pW = new THREE.Mesh(getSharedBoxGeo(0.25, parapetH, hd * 2), stairMat);
      pW.position.set(-hw, fy + parapetH * 0.5, 0);
      const pE = pW.clone();
      pE.position.x = hw;
      group.add(pN, pS, pW, pE);
      registerBox(`lm_${lm.id}_${fl.id}_parN`, 0, fy + parapetH * 0.5, -hd, hw * 2, parapetH, 0.35);
      registerBox(`lm_${lm.id}_${fl.id}_parS`, 0, fy + parapetH * 0.5, hd, hw * 2, parapetH, 0.35);
      registerBox(`lm_${lm.id}_${fl.id}_parW`, -hw, fy + parapetH * 0.5, 0, 0.35, parapetH, hd * 2);
      registerBox(`lm_${lm.id}_${fl.id}_parE`, hw, fy + parapetH * 0.5, 0, 0.35, parapetH, hd * 2);
    }

    // If basement floor, add full enclosed concrete outer retaining walls
    if (fl.isBasement) {
      const wh = fl.ceilingH;
      const wallCenterY = fy + wh * 0.5;
      const bN = new THREE.Mesh(getSharedBoxGeo(hw * 2, wh, 0.4), baseWallMat);
      bN.position.set(0, wallCenterY, -hd);
      const bS = bN.clone();
      bS.position.z = hd;
      const bW = new THREE.Mesh(getSharedBoxGeo(0.4, wh, hd * 2), baseWallMat);
      bW.position.set(-hw, wallCenterY, 0);
      const bE = bW.clone();
      bE.position.x = hw;
      group.add(bN, bS, bW, bE);
      registerBox(`lm_${lm.id}_${fl.id}_bwN`, 0, wallCenterY, -hd, hw * 2, wh, 0.5);
      registerBox(`lm_${lm.id}_${fl.id}_bwS`, 0, wallCenterY, hd, hw * 2, wh, 0.5);
      registerBox(`lm_${lm.id}_${fl.id}_bwW`, -hw, wallCenterY, 0, 0.5, wh, hd * 2);
      registerBox(`lm_${lm.id}_${fl.id}_bwE`, hw, wallCenterY, 0, 0.5, wh, hd * 2);
    }

    // Walkable Staircase Flight connecting this floor UP to floors[fi + 1]
    if (fi < lm.floors.length - 1 && fl.stairUpRect) {
      const nextFloor = lm.floors[fi + 1];
      const sr = fl.stairUpRect;
      const sx = (sr.minX + sr.maxX) * 0.5;
      const sw = sr.maxX - sr.minX - 0.3;
      const steps = 14;
      const spanZ = sr.maxZ - sr.minZ; // rises from +3.2 (south) to -3.2 (north)
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const stepY = fy + t * (nextFloor.floorY - fy);
        const stepZ = sr.maxZ - t * spanZ;
        const step = new THREE.Mesh(getSharedBoxGeo(sw, 0.22, spanZ / steps + 0.14), stairMat);
        step.position.set(sx, stepY - 0.11, stepZ);
        group.add(step);
      }
      // Guardrail post on stair west cheek wall (keeps walkway clean while guiding player)
      const rail = new THREE.Mesh(getSharedBoxGeo(0.12, 0.95, spanZ), stairMat);
      rail.position.set(sr.minX + 0.08, (fy + nextFloor.floorY) * 0.5 + 0.45, (sr.minZ + sr.maxZ) * 0.5);
      rail.rotation.x = Math.atan2(nextFloor.floorY - fy, spanZ);
      group.add(rail);
    }

    // Elevator shaft frame rails
    const ex = (elev.minX + elev.maxX) * 0.5;
    const ez = (elev.minZ + elev.maxZ) * 0.5;
    const shaftPillar = new THREE.Mesh(getSharedBoxGeo(0.24, fl.ceilingH, 0.24), stairMat);
    shaftPillar.position.set(elev.minX + 0.12, fy + fl.ceilingH * 0.5, elev.minZ + 0.12);
    const shaftPillar2 = shaftPillar.clone();
    shaftPillar2.position.set(elev.minX + 0.12, fy + fl.ceilingH * 0.5, elev.maxZ - 0.12);
    group.add(shaftPillar, shaftPillar2);

    // 2. Build Rooms with clean 2.2m doorways, partition walls, door meshes, and furniture props
    for (const room of fl.rooms) {
      const rw = room.maxX - room.minX;
      const rd = room.maxZ - room.minZ;
      const rcx = (room.minX + room.maxX) * 0.5;
      const rcz = (room.minZ + room.maxZ) * 0.5;
      const wallH = Math.min(3.55, fl.ceilingH - 0.15);
      const wallY = fy + wallH * 0.5;
      const wallT = 0.22;
      const doorGap = 2.25;

      const buildPartitionSide = (side: 'N' | 'S' | 'E' | 'W') => {
        const isHorizontal = side === 'N' || side === 'S';
        const span = isHorizontal ? rw : rd;
        const posX = side === 'W' ? room.minX : side === 'E' ? room.maxX : rcx;
        const posZ = side === 'N' ? room.minZ : side === 'S' ? room.maxZ : rcz;

        if (room.doorWall === side && span > doorGap + 0.8) {
          const wingLen = (span - doorGap) * 0.5;
          if (isHorizontal) {
            const w1 = new THREE.Mesh(getSharedBoxGeo(wingLen, wallH, wallT), intWallMat);
            w1.position.set(room.minX + wingLen * 0.5, wallY, posZ);
            const w2 = new THREE.Mesh(getSharedBoxGeo(wingLen, wallH, wallT), intWallMat);
            w2.position.set(room.maxX - wingLen * 0.5, wallY, posZ);
            const hdr = new THREE.Mesh(getSharedBoxGeo(doorGap, Math.max(0.4, wallH - 2.45), wallT), intWallMat);
            hdr.position.set(rcx, fy + 2.45 + Math.max(0.4, wallH - 2.45) * 0.5, posZ);
            group.add(w1, w2, hdr);
            registerBox(`${room.id}_w_${side}1`, w1.position.x, wallY, posZ, wingLen, wallH, wallT);
            registerBox(`${room.id}_w_${side}2`, w2.position.x, wallY, posZ, wingLen, wallH, wallT);
          } else {
            const w1 = new THREE.Mesh(getSharedBoxGeo(wallT, wallH, wingLen), intWallMat);
            w1.position.set(posX, wallY, room.minZ + wingLen * 0.5);
            const w2 = new THREE.Mesh(getSharedBoxGeo(wallT, wallH, wingLen), intWallMat);
            w2.position.set(posX, wallY, room.maxZ - wingLen * 0.5);
            const hdr = new THREE.Mesh(getSharedBoxGeo(wallT, Math.max(0.4, wallH - 2.45), doorGap), intWallMat);
            hdr.position.set(posX, fy + 2.45 + Math.max(0.4, wallH - 2.45) * 0.5, rcz);
            group.add(w1, w2, hdr);
            registerBox(`${room.id}_w_${side}1`, posX, wallY, w1.position.z, wallT, wallH, wingLen);
            registerBox(`${room.id}_w_${side}2`, posX, wallY, w2.position.z, wallT, wallH, wingLen);
          }

          // Door leaf if locked or secret (slides smoothly open when unlocked/triggered)
          if (room.requiresKeycardId || room.isSecret) {
            const doorMat = room.isSecret ? intWallMat : doorLockMat;
            const dW = isHorizontal ? doorGap - 0.1 : 0.16;
            const dD = isHorizontal ? 0.16 : doorGap - 0.1;
            const dMesh = new THREE.Mesh(getSharedBoxGeo(dW, 2.4, dD), doorMat);
            const doorX = isHorizontal ? rcx : posX;
            const doorZ = isHorizontal ? posZ : rcz;
            const closedPos = new THREE.Vector3(doorX, fy + 1.2, doorZ);
            const openPos = new THREE.Vector3(
              doorX + (isHorizontal ? doorGap * 0.92 : 0),
              fy + 1.2,
              doorZ + (isHorizontal ? 0 : doorGap * 0.92)
            );
            const isOpen =
              record.unlockedDoors.includes(room.id) ||
              record.openedDoors.includes(room.id) ||
              record.discoveredSecrets.includes(room.id);

            dMesh.position.copy(isOpen ? openPos : closedPos);
            group.add(dMesh);

            let statusLed: THREE.Mesh | undefined;
            if (!room.isSecret) {
              statusLed = new THREE.Mesh(
                getSharedBoxGeo(0.18, 0.24, 0.18),
                new THREE.MeshBasicMaterial({ color: isOpen ? 0x22c55e : 0xef4444 })
              );
              statusLed.position.set(doorX + (isHorizontal ? 1.2 : 0.2), fy + 1.4, doorZ + (isHorizontal ? 0.2 : 1.2));
              group.add(statusLed);
            }

            const cid = `lm_${lm.id}_door_${room.id}`;
            registerBox(cid, closedPos.x, closedPos.y, closedPos.z, dW + 0.1, 2.45, dD + 0.1, isOpen);

            doors.set(`${room.id}_door`, {
              interactableId: `${room.id}_door`,
              roomId: room.id,
              mesh: dMesh,
              statusLed,
              colliderId: cid,
              closedPos,
              openPos,
              isSecret: Boolean(room.isSecret),
            });
          } else {
            // Unlocked interior room has sleek open wooden/steel trim door leaf swung neatly ajar so walk-through works effortlessly
            const swing = new THREE.Mesh(getSharedBoxGeo(isHorizontal ? 0.12 : 1.0, 2.35, isHorizontal ? 1.0 : 0.12), doorWoodMat);
            swing.position.set(
              (isHorizontal ? rcx - doorGap * 0.48 : posX + (side === 'W' ? 0.55 : -0.55)),
              fy + 1.18,
              (isHorizontal ? posZ + (side === 'N' ? 0.55 : -0.55) : rcz - doorGap * 0.48)
            );
            group.add(swing);
          }
        } else {
          // Solid partition wall
          const wallGeo = isHorizontal ? getSharedBoxGeo(span, wallH, wallT) : getSharedBoxGeo(wallT, wallH, span);
          const wallMesh = new THREE.Mesh(wallGeo, intWallMat);
          wallMesh.position.set(posX, wallY, posZ);
          group.add(wallMesh);
          registerBox(`${room.id}_w_${side}`, posX, wallY, posZ, isHorizontal ? span : wallT, wallH, isHorizontal ? wallT : span);
        }
      };

      // Only generate inner walls facing into corridor / adjacent spaces (outer building shell already seals outer edges)
      if (room.minX > -hw + 1.2) buildPartitionSide('W');
      if (room.maxX < hw - 1.2) buildPartitionSide('E');
      if (room.minZ > -hd + 1.2) buildPartitionSide('N');
      if (room.maxZ < hd - 1.2) buildPartitionSide('S');

      addRoomFurnitureProps(group, room, fy, lm.accentColor);
    }

    // Add one subtle local PointLight on F1 Lobby for warm interior depth (light budget stays <= 1 per streamed interior!)
    if (fl.id === 'F1') {
      const lobbyLight = new THREE.PointLight(0xfff1d6, 1.4, 24, 1.8);
      lobbyLight.position.set(0, fy + 3.0, 0);
      group.add(lobbyLight);
      localLights.push(lobbyLight);
    }
  }

  // 3. Animated Elevator Cab Platform
  const firstElevFloorIdx = Math.min(lm.floors.length - 1, Math.max(0, record.elevatorFloorIndex || 0));
  const initialElevY = lm.floors[firstElevFloorIdx]?.floorY ?? 0.24;
  const elevRect0 = lm.floors[0]?.elevatorRect ?? { minX: -6.3, maxX: -3.1, minZ: -1.5, maxZ: 1.5 };
  const elevCabW = elevRect0.maxX - elevRect0.minX - 0.18;
  const elevCabD = elevRect0.maxZ - elevRect0.minZ - 0.18;
  const elevCx = (elevRect0.minX + elevRect0.maxX) * 0.5;
  const elevCz = (elevRect0.minZ + elevRect0.maxZ) * 0.5;

  const elevatorCab = new THREE.Group();
  elevatorCab.position.set(elevCx, initialElevY, elevCz);
  const cabFloor = new THREE.Mesh(getSharedBoxGeo(elevCabW, 0.22, elevCabD), elevMat);
  cabFloor.position.y = -0.11;
  const cabRoof = new THREE.Mesh(getSharedBoxGeo(elevCabW, 0.14, elevCabD), elevMat);
  cabRoof.position.y = 2.65;
  const cabBack = new THREE.Mesh(getSharedBoxGeo(0.14, 2.7, elevCabD), elevMat);
  cabBack.position.set(-elevCabW * 0.5 + 0.07, 1.35, 0);
  const cabStrip = new THREE.Mesh(getSharedBoxGeo(0.08, 0.18, elevCabD * 0.7), getSharedLandmarkBasic(0x38bdf8));
  cabStrip.position.set(-elevCabW * 0.5 + 0.15, 2.35, 0);
  elevatorCab.add(cabFloor, cabRoof, cabBack, cabStrip);
  group.add(elevatorCab);

  // 4. Populate Interactive Props (Terminals, Generators, Safes, Documents, Medical Gear, etc.)
  const floorYMap = new Map<string, number>();
  lm.floors.forEach((f) => floorYMap.set(f.id, f.floorY));

  for (const spec of lm.interactables) {
    if (spec.kind === 'locked_door' || spec.kind === 'secret_door' || spec.kind === 'door') continue;
    const flY = floorYMap.get(spec.floor) ?? 0.24;
    const { group: propGroup, indicator } = createInteractablePropMesh(spec, lm.accentColor);
    propGroup.position.set(spec.localX, flY, spec.localZ);
    group.add(propGroup);

    interactables.push({
      spec,
      worldPos: new THREE.Vector3(lm.worldX + spec.localX, lm.padElevation + flY, lm.worldZ + spec.localZ),
      indicatorMesh: indicator,
      propGroup,
    });
  }

  let elevatorCurrentY = initialElevY;
  let elevatorTargetY = initialElevY;

  const updateVisuals = (delta: number, rec: LandmarkRuntimeRecord, _playerPos: THREE.Vector3) => {
    const targetFloor = lm.floors[Math.min(lm.floors.length - 1, Math.max(0, rec.elevatorFloorIndex))];
    elevatorTargetY = targetFloor?.floorY ?? 0.24;
    if (Math.abs(elevatorCurrentY - elevatorTargetY) > 0.01) {
      const dir = Math.sign(elevatorTargetY - elevatorCurrentY);
      const step = Math.min(Math.abs(elevatorTargetY - elevatorCurrentY), delta * 3.6);
      elevatorCurrentY += dir * step;
      elevatorCab.position.y = elevatorCurrentY;
    }

    // Update doors slide & LED status
    doors.forEach((dh) => {
      const opened =
        rec.unlockedDoors.includes(dh.roomId) ||
        rec.openedDoors.includes(dh.roomId) ||
        rec.discoveredSecrets.includes(dh.roomId);
      const goal = opened ? dh.openPos : dh.closedPos;
      dh.mesh.position.lerp(goal, Math.min(1, delta * 9));
      if (dh.statusLed) {
        const mat = dh.statusLed.material as THREE.MeshBasicMaterial;
        mat.color.setHex(opened ? 0x22c55e : 0xef4444);
      }
      if (physMgr) physMgr.setDoorOpenState(dh.colliderId, opened);
    });

    // Update interactive node status indicators (dimmed once looted / green once powered)
    for (let i = 0; i < interactables.length; i++) {
      const iv = interactables[i];
      if (!iv.indicatorMesh) continue;
      const mat = iv.indicatorMesh.material as THREE.MeshBasicMaterial;
      if (iv.spec.kind === 'container' || iv.spec.kind === 'locker' || iv.spec.kind === 'safe') {
        const done = rec.lootedContainers.includes(iv.spec.id);
        mat.color.setHex(done ? 0x334155 : 0x22c55e);
      } else if (iv.spec.kind === 'generator') {
        mat.color.setHex(rec.powerRestored ? 0x22c55e : 0xf59e0b);
      }
    }
  };

  const getFloorElevationAt = (worldX: number, worldY: number, worldZ: number): number | null => {
    const lx = worldX - lm.worldX;
    const lz = worldZ - lm.worldZ;
    const ly = worldY - lm.padElevation;
    const maxHW = Math.max(...lm.floors.map((f) => f.halfW));
    const maxHD = Math.max(...lm.floors.map((f) => f.halfD));
    if (Math.abs(lx) > maxHW + 0.5 || Math.abs(lz) > maxHD + 0.5) return null;

    // 1. Check Elevator Cab platform
    if (
      lx >= elevRect0.minX - 0.15 &&
      lx <= elevRect0.maxX + 0.15 &&
      lz >= elevRect0.minZ - 0.15 &&
      lz <= elevRect0.maxZ + 0.15
    ) {
      if (Math.abs(ly - elevatorCurrentY) < 2.6) {
        return lm.padElevation + elevatorCurrentY;
      }
    }

    // 2. Check Walkable Stair Flights
    for (let fi = 0; fi < lm.floors.length - 1; fi++) {
      const fl = lm.floors[fi];
      const nextFl = lm.floors[fi + 1];
      const sr = fl.stairUpRect;
      if (!sr) continue;
      if (lx >= sr.minX - 0.15 && lx <= sr.maxX + 0.15 && lz >= sr.minZ - 0.25 && lz <= sr.maxZ + 0.25) {
        const t = THREE.MathUtils.clamp((sr.maxZ - lz) / (sr.maxZ - sr.minZ), 0, 1);
        const stairY = fl.floorY + t * (nextFl.floorY - fl.floorY);
        if (ly >= fl.floorY - 0.9 && ly <= nextFl.floorY + 1.35 && Math.abs(ly - stairY) <= 1.85) {
          return lm.padElevation + stairY;
        }
      }
    }

    // 3. Pick nearest valid floor slab <= ly + 1.35 (skipping voids directly over stairs/elev)
    let bestFloorY: number | null = null;
    for (let fi = lm.floors.length - 1; fi >= 0; fi--) {
      const fl = lm.floors[fi];
      if (Math.abs(lx) > fl.halfW + 0.35 || Math.abs(lz) > fl.halfD + 0.35) continue;
      if (ly >= fl.floorY - 1.1 && ly <= fl.floorY + 2.4) {
        // Avoid snagging if standing directly over an open stairDown void
        const sr = fl.stairDownRect;
        if (sr && lx > sr.minX + 0.2 && lx < sr.maxX - 0.2 && lz > sr.minZ + 0.2 && lz < sr.maxZ - 0.2) {
          continue;
        }
        bestFloorY = lm.padElevation + fl.floorY;
        break;
      }
    }
    return bestFloorY;
  };

  const getInteriorEnvelopeAt = (worldX: number, worldY: number, worldZ: number) => {
    const lx = worldX - lm.worldX;
    const lz = worldZ - lm.worldZ;
    const ly = worldY - lm.padElevation;
    const maxHW = Math.max(...lm.floors.map((f) => f.halfW));
    const maxHD = Math.max(...lm.floors.map((f) => f.halfD));
    if (Math.abs(lx) > maxHW || Math.abs(lz) > maxHD) return null;

    const inElevator =
      lx >= elevRect0.minX - 0.2 &&
      lx <= elevRect0.maxX + 0.2 &&
      lz >= elevRect0.minZ - 0.2 &&
      lz <= elevRect0.maxZ + 0.2;

    let activeFloor = lm.floors[0];
    let bestDiff = Infinity;
    for (const fl of lm.floors) {
      const diff = Math.abs(ly - fl.floorY);
      if (ly >= fl.floorY - 0.9 && ly <= fl.floorY + fl.ceilingH && diff < bestDiff) {
        bestDiff = diff;
        activeFloor = fl;
      }
    }
    if (activeFloor.isRoof) return null;
    return {
      floorY: lm.padElevation + activeFloor.floorY,
      ceilingY: lm.padElevation + activeFloor.floorY + activeFloor.ceilingH,
      halfW: activeFloor.halfW,
      halfD: activeFloor.halfD,
      bounds: {
        minX: lm.worldX - Math.max(0.6, activeFloor.halfW - 0.5),
        maxX: lm.worldX + Math.max(0.6, activeFloor.halfW - 0.5),
        minZ: lm.worldZ - Math.max(0.6, activeFloor.halfD - 0.5),
        maxZ: lm.worldZ + Math.max(0.6, activeFloor.halfD - 0.5),
      },
      inElevator,
      elevBounds: inElevator
        ? {
            minX: lm.worldX + elevRect0.minX + 0.25,
            maxX: lm.worldX + elevRect0.maxX - 0.25,
            minZ: lm.worldZ + elevRect0.minZ + 0.25,
            maxZ: lm.worldZ + elevRect0.maxZ - 0.25,
          }
        : undefined,
    };
  };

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

  const snapElevatorToFloor = (floorY: number) => {
    elevatorCurrentY = floorY;
    elevatorTargetY = floorY;
    elevatorCab.position.y = floorY;
  };

  return {
    landmark: lm,
    group,
    elevatorCab,
    elevatorCurrentY,
    elevatorTargetY,
    doors,
    interactables,
    colliderIds,
    localLights,
    updateVisuals,
    getFloorElevationAt,
    getInteriorEnvelopeAt,
    snapElevatorToFloor,
    dispose,
  };
}
