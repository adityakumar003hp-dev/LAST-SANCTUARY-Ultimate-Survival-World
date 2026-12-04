import * as THREE from 'three';
import { getTerrainHeight } from '../Terrain';
import { UnifiedPhysicsManager } from '../physics/UnifiedPhysicsManager';
import { buildRealisticHumanoid } from '../rendering/RealisticHumanoidBuilder';
import { extractHumanRigBones, updateHumanGaitPose, type HumanRigBones } from '../rendering/HumanGaitAnimator';
import { soundEngine } from '../../utils/audio';
import {
  ORION9_BUILDINGS,
  ORION9_DOCUMENTS,
  ORION9_DOOR_SPECS,
  ORION9_F1_TOP,
  ORION9_F2_TOP,
  ORION9_OBJECTIVES,
  ORION9_ROOF_BOTTOM,
  ORION9_ROOF_TOP,
  ORION9_ROOMS,
  type Orion9BuildingMeta,
} from './Orion9Data';
import type {
  Orion9BuildingId,
  Orion9DocumentState,
  Orion9DoorState,
  Orion9FloorId,
  Orion9KeycardId,
  Orion9ObjectiveState,
  Orion9RoomSpec,
  Orion9SaveState,
  Orion9TerminalSnapshot,
  Orion9TerminalTab,
  Orion9VehicleStatus,
} from './Orion9Types';

export interface Orion9Specialist {
  id: string;
  name: string;
  team: 'Command' | 'Alpha' | 'Beta' | 'Gamma';
  role: string;
  suitColor: number;
  isBoss?: boolean;
  mesh: THREE.Group;
  position: THREE.Vector3;
  dialogue: string;
  roomId: string;
  gaitBones?: HumanRigBones;
  waypoints: Array<{ x: number; y: number; z: number }>;
  wpIdx: number;
  pauseTimer: number;
  walkPhase: number;
}

export interface Orion9Station {
  id: string;
  buildingId: Orion9BuildingId;
  roomId: string;
  floor: Orion9FloorId;
  name: string;
  prompt: string;
  position: THREE.Vector3;
  clue: string;
  kind:
    | 'terminal'
    | 'decon_airlock'
    | 'decon_shower'
    | 'decon_scan'
    | 'respirator'
    | 'oxygen'
    | 'medical'
    | 'radar'
    | 'crystal_monitor'
    | 'telemetry_lab'
    | 'bay_shutter'
    | 'workshop'
    | 'inspection'
    | 'containment'
    | 'fuel'
    | 'vehicle_control'
    | 'vehicle'
    | 'loot'
    | 'doc';
  tab?: Orion9TerminalTab;
  targetId?: string;
  rewardItems?: Array<{ id: string; count: number }>;
  rewardKeycard?: Orion9KeycardId;
  rewardXp?: number;
  unlockDocId?: string;
}

interface DoorRuntime extends Orion9DoorState {
  colliderId: string;
  panelMesh: THREE.Mesh;
  stripMat: THREE.MeshStandardMaterial;
  baseLocalPos: THREE.Vector3;
  orientation: 'x' | 'z';
  width: number;
  height: number;
  openFraction: number;
  triggerPos: THREE.Vector3;
}

interface WallOpening {
  min: number;
  max: number;
  topY: number;
}

interface InteriorEnvelope {
  buildingId: Orion9BuildingId;
  floor: Orion9FloorId;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  floorY: number;
  ceilingY: number;
  inStairwell: boolean;
}

const INTERIOR_LOAD_DIST_SQ = 115 * 115;
const INTERIOR_UNLOAD_DIST_SQ = 148 * 148;

/**
 * ORION-9 Expedition Complex at world (220, groundY, -90):
 * Preserves exact complex location, 54×42m staging pad, perimeter walls & south entrance,
 * rotating rooftop radar mast, UV decontamination arch, 5 field telemetry pillars,
 * 3 hazmat trucks + 1 Boss Command SUV, and all 12 specialists + Commander Kaelen Vance.
 *
 * All 4 buildings feature accessible physical entrances, 2 walkable interior floors (F1 & F2),
 * continuous interior staircases, segmented room partitions, animated functional doors/shutters
 * integrated with UnifiedPhysicsManager, discoverable loot/documents, and facility terminals.
 */
export class Orion9ComplexManager {
  public readonly root: THREE.Group;
  public readonly centerX = 220;
  public readonly centerZ = -90;
  public readonly groundY: number;

  public readonly specialists: Orion9Specialist[] = [];
  public readonly stations: Orion9Station[] = [];
  private readonly vehicleGroups: THREE.Group[] = [];
  private readonly buildingGroups: Map<Orion9BuildingId, THREE.Group> = new Map();
  private readonly interiorDetailGroups: Map<Orion9BuildingId, THREE.Group> = new Map();
  private interiorsLoaded = false;

  private readonly radarDishGroup: THREE.Group;
  private readonly crystalBeaconMats: THREE.MeshStandardMaterial[] = [];
  private readonly labCrystalMonitorMats: THREE.MeshStandardMaterial[] = [];
  private readonly deconChamberMat: THREE.MeshStandardMaterial;
  private readonly deconMistMeshes: THREE.Mesh[] = [];
  private readonly deconMistMat: THREE.MeshStandardMaterial;
  private readonly truckBeaconMat: THREE.MeshStandardMaterial;
  private readonly interiorPointLights: THREE.PointLight[] = [];

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly interiorGeometries: THREE.BufferGeometry[] = [];
  private readonly interiorMaterials: THREE.Material[] = [];
  private readonly interiorTextures: THREE.Texture[] = [];

  private readonly doors: DoorRuntime[] = [];
  private readonly discoveredRooms: Set<string> = new Set();
  private readonly collectedItems: Set<string> = new Set();
  private readonly activatedSystems: Set<string> = new Set();
  private readonly completedObjectives: Set<string> = new Set();
  private readonly facilityKeycards: Set<string> = new Set();
  private readonly discoveredDocs: Set<string> = new Set();
  private readonly vehicleConditions: Record<string, Orion9VehicleStatus>;

  public expeditionState: 'standby' | 'cordon' | 'active' = 'standby';
  public crystalFlags = {
    c1: false,
    c2: false,
    c3: false,
    c4: false,
    c5: false,
    c6_at_aurelion: true,
    c6_analyzed: false,
    c6_frequency_locked: false,
  };
  private deconPulseTimer = 0;
  private animTimer = 0;
  private lastScanStatus = 'Nominal — Baseline atmospheric profile pending local bio-scan.';
  private radarOverclocked = false;
  private lastKnownRoomId: string | null = null;
  private pendingRestoreData: Orion9SaveState | null = null;
  private readonly _lightWorldPos = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene, initialSave?: Orion9SaveState | null) {
    this.groundY = getTerrainHeight(this.centerX, this.centerZ);
    this.root = new THREE.Group();
    this.root.name = 'ORION9_Expedition_Complex';
    this.root.position.set(this.centerX, this.groundY, this.centerZ);
    this.scene.add(this.root);

    this.radarDishGroup = new THREE.Group();
    this.deconChamberMat = this.mat(0x0ea5e9, 0.25, 0.3, 0x0369a1);
    this.deconMistMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.materials.push(this.deconMistMat);
    this.truckBeaconMat = this.mat(0xf59e0b, 0.2, 0.4, 0xd97706);

    this.vehicleConditions = {
      orion_truck_1: {
        id: 'orion_truck_1',
        label: 'ORION-9 Recovery Truck 01 (Team Alpha)',
        team: 'Alpha',
        bayId: 'b4_bay_1',
        assignedCrystal: 'Crystal 1 · Sector 4 Crater',
        inspected: false,
        repaired: false,
        containmentSealed: false,
        batteryPct: 74,
      },
      orion_truck_2: {
        id: 'orion_truck_2',
        label: 'ORION-9 Containment Truck 02 (Team Beta)',
        team: 'Beta',
        bayId: 'b4_bay_2',
        assignedCrystal: 'Crystal 2–5 · Outpost 7 Cryo Sleeves',
        inspected: false,
        repaired: false,
        containmentSealed: false,
        batteryPct: 68,
      },
      orion_truck_3: {
        id: 'orion_truck_3',
        label: 'ORION-9 Tactical Truck 03 (Team Gamma)',
        team: 'Gamma',
        bayId: 'b4_bay_3',
        assignedCrystal: 'Perimeter Convoy Escort',
        inspected: false,
        repaired: false,
        containmentSealed: false,
        batteryPct: 79,
      },
      orion_boss_suv: {
        id: 'orion_boss_suv',
        label: 'Commander Vance Boss Command SUV',
        team: 'Command',
        bayId: 'South Yard Command Pad',
        assignedCrystal: 'Orbital & Aurelion Command Uplink',
        inspected: false,
        repaired: false,
        containmentSealed: true,
        batteryPct: 86,
      },
    };

    this.buildComplexShellsAndLayout();
    this.registerStationsMetadata();
    this.spawnVehicles();
    this.spawnSpecialistsAndBoss();
    this.registerStructuralColliders();

    if (initialSave) {
      this.restoreSaveData(initialSave);
    }
  }

  private mat(color: number, roughness = 0.7, metalness = 0.25, emissive = 0, isInterior = false): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive,
      emissiveIntensity: emissive ? 0.5 : 0,
    });
    if (isInterior) this.interiorMaterials.push(m);
    else this.materials.push(m);
    return m;
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T, isInterior = false): T {
    if (isInterior) this.interiorGeometries.push(g);
    else this.geometries.push(g);
    return g;
  }

  private box(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    m: THREE.Material,
    isInterior = false,
    castShadow = true
  ): THREE.Mesh {
    const g = this.trackGeo(new THREE.BoxGeometry(sx, sy, sz), isInterior);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private cyl(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    rt: number,
    rb: number,
    h: number,
    seg: number,
    m: THREE.Material,
    isInterior = false
  ): THREE.Mesh {
    const g = this.trackGeo(new THREE.CylinderGeometry(rt, rb, h, seg), isInterior);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /** Creates wall geometry AND registers real 'wall' colliders around physical openings */
  private addSegmentedWall(
    parent: THREE.Group,
    tagPrefix: string,
    bWorldX: number,
    bWorldZ: number,
    axis: 'x' | 'z',
    fixedCoord: number,
    spanStart: number,
    spanEnd: number,
    yBottom: number,
    yTop: number,
    thickness: number,
    wallMat: THREE.Material,
    openings: WallOpening[] = [],
    collidersOut?: Array<{ id: string; wx: number; wy: number; wz: number; sx: number; sy: number; sz: number }>
  ) {
    const sorted = [...openings].sort((a, b) => a.min - b.min);
    let cursor = spanStart;
    const wallHeight = yTop - yBottom;
    const centerY = (yBottom + yTop) * 0.5;
    let segIdx = 0;

    const emitBox = (midAlong: number, spanLen: number, yMid: number, h: number) => {
      if (spanLen < 0.04 || h < 0.04) return;
      segIdx++;
      const lx = axis === 'x' ? midAlong : fixedCoord;
      const lz = axis === 'x' ? fixedCoord : midAlong;
      const sx = axis === 'x' ? spanLen : thickness;
      const sz = axis === 'x' ? thickness : spanLen;
      this.box(parent, lx, yMid, lz, sx, h, sz, wallMat, false, yBottom < ORION9_F2_TOP);
      collidersOut?.push({
        id: `${tagPrefix}_${segIdx}`,
        wx: bWorldX + lx,
        wy: this.groundY + yMid,
        wz: bWorldZ + lz,
        sx,
        sy: h,
        sz,
      });
    };

    for (const op of sorted) {
      if (op.min > cursor + 0.04) {
        emitBox((cursor + op.min) * 0.5, op.min - cursor, centerY, wallHeight);
      }
      if (op.topY < yTop - 0.05) {
        const lintelH = yTop - op.topY;
        const lintelY = op.topY + lintelH * 0.5;
        emitBox((op.min + op.max) * 0.5, op.max - op.min, lintelY, lintelH);
      }
      cursor = Math.max(cursor, op.max);
    }
    if (spanEnd > cursor + 0.04) {
      emitBox((cursor + spanEnd) * 0.5, spanEnd - cursor, centerY, wallHeight);
    }
  }

  private readonly pendingWallColliders: Array<{ id: string; wx: number; wy: number; wz: number; sx: number; sy: number; sz: number }> = [];

  private buildComplexShellsAndLayout() {
    const tarmac = this.mat(0x262a2e, 0.92, 0.08);
    const concrete = this.mat(0x5b6268, 0.88, 0.12);
    const floorTile = this.mat(0x3a4149, 0.8, 0.15);
    const floorF2Tile = this.mat(0x313840, 0.78, 0.2);
    const stairMat = this.mat(0x475569, 0.7, 0.45);
    const wallArmor = this.mat(0x2e3740, 0.65, 0.55);
    const interiorPartition = this.mat(0x47525e, 0.7, 0.3);
    const roofDark = this.mat(0x161b20, 0.5, 0.65);
    const hazardYellow = this.mat(0xf59e0b, 0.45, 0.25, 0x451a03);
    const screenCyan = this.mat(0x22d3ee, 0.2, 0.4, 0x0891b2);
    const railMat = this.mat(0xf59e0b, 0.4, 0.5);
    const doorSteel = this.mat(0x334155, 0.35, 0.75);
    const airlockFrame = this.mat(0x0ea5e9, 0.3, 0.6, 0x0369a1);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.32,
      roughness: 0.15,
    });
    this.materials.push(glassMat);

    // Preserved Asphalt Staging Compound Pad (54m x 42m)
    this.box(this.root, 0, 0.06, 0, 54, 0.2, 42, tarmac, false, false);

    // Preserved Security Perimeter Walls with South Entry Gate Opening (Z = +20.5)
    this.box(this.root, 0, 1.5, -20.5, 54, 3.0, 0.6, wallArmor);
    this.box(this.root, -26.7, 1.5, 0, 0.6, 3.0, 41, wallArmor);
    this.box(this.root, 26.7, 1.5, 0, 0.6, 3.0, 41, wallArmor);
    this.box(this.root, -17.5, 1.5, 20.5, 19, 3.0, 0.6, wallArmor);
    this.box(this.root, 17.5, 1.5, 20.5, 19, 3.0, 0.6, wallArmor);
    this.box(this.root, 0, 4.0, 20.5, 14, 0.7, 0.9, hazardYellow);

    // Build each of the 4 Multi-Floor, Multi-Room Explorable Buildings at EXACT original coordinates
    for (const b of ORION9_BUILDINGS) {
      const g = new THREE.Group();
      g.name = b.id;
      g.position.set(b.localX, 0, b.localZ);
      this.root.add(g);
      this.buildingGroups.set(b.id, g);

      const interiorGroup = new THREE.Group();
      interiorGroup.name = `${b.id}_interior_details`;
      g.add(interiorGroup);
      this.interiorDetailGroups.set(b.id, interiorGroup);

      const hw = b.width * 0.5;
      const hd = b.depth * 0.5;
      const bwX = this.centerX + b.localX;
      const bwZ = this.centerZ + b.localZ;
      const accentMat = b.accentColor === 0xf59e0b ? hazardYellow : screenCyan;

      // Foundation & Floor 1 Slab (Walkable top at Y = ORION9_F1_TOP = 0.28)
      this.box(g, 0, ORION9_F1_TOP * 0.5, 0, b.width, ORION9_F1_TOP, b.depth, concrete, false, false);
      this.box(g, 0, ORION9_F1_TOP + 0.004, 0, b.width - 0.3, 0.01, b.depth - 0.3, floorTile, false, false);

      // Entry Aprons outside Exterior Doorways (smooth step from tarmac to F1_TOP)
      if (b.id === 'orion9_briefing' || b.id === 'orion9_decon') {
        this.box(g, 0, 0.14, hd + 0.55, 2.8, 0.22, 1.1, concrete, false, false);
      } else if (b.id === 'orion9_comms') {
        this.box(g, -1.2, 0.14, hd + 0.55, 2.4, 0.22, 1.1, concrete, false, false);
      } else if (b.id === 'orion9_service_bay') {
        this.box(g, -2.5, 0.14, hd + 0.55, 2.6, 0.22, 1.1, concrete, false, false);
        this.box(g, hw + 0.55, 0.14, 0, 1.1, 0.22, b.depth - 0.4, concrete, false, false);
      }

      // Floor 2 Structural Slabs around Stairwell Void (Walkable top at Y = ORION9_F2_TOP = 4.28)
      const sw = b.stairwell;
      const f2Thickness = 0.24;
      const f2CenterY = ORION9_F2_TOP - f2Thickness * 0.5;
      const isEastStair = sw.xMin > 0;
      const mainXMin = isEastStair ? -hw + 0.12 : sw.xMax;
      const mainXMax = isEastStair ? sw.xMin : hw - 0.12;
      const mainW = mainXMax - mainXMin;
      const mainMidX = (mainXMin + mainXMax) * 0.5;
      this.box(g, mainMidX, f2CenterY, 0, mainW, f2Thickness, b.depth - 0.24, floorF2Tile);

      const stairW = sw.xMax - sw.xMin;
      const stairMidX = (sw.xMin + sw.xMax) * 0.5;
      const nLandingZMin = -hd + 0.12;
      const nLandingD = sw.voidZMin - nLandingZMin;
      if (nLandingD > 0.1) {
        this.box(g, stairMidX, f2CenterY, (nLandingZMin + sw.voidZMin) * 0.5, stairW, f2Thickness, nLandingD, floorF2Tile);
      }
      const sRoomZMax = hd - 0.12;
      const sRoomD = sRoomZMax - sw.seSlabZMin;
      if (sRoomD > 0.1) {
        this.box(g, stairMidX, f2CenterY, (sw.seSlabZMin + sRoomZMax) * 0.5, stairW, f2Thickness, sRoomD, floorF2Tile);
      }

      // Interior 16-Step Staircase from zStart (F1) to zEnd (F2)
      const stepCount = 16;
      const rise = (ORION9_F2_TOP - ORION9_F1_TOP) / stepCount;
      const totalRun = sw.zEnd - sw.zStart; // negative (Northwards)
      const stepD = Math.abs(totalRun) / stepCount;
      for (let i = 0; i < stepCount; i++) {
        const frac = (i + 0.5) / stepCount;
        const stepTopY = ORION9_F1_TOP + (i + 1) * rise;
        const stepZ = sw.zStart + totalRun * frac;
        this.box(g, stairMidX, stepTopY - rise * 0.5, stepZ, stairW - 0.12, rise, stepD + 0.04, stairMat);
      }
      // Stairwell F2 Protective Handrail Divider (only F2 height so F1 entry is open)
      const railX = isEastStair ? sw.xMin : sw.xMax;
      const railZMid = (sw.voidZMin + sw.voidZMax) * 0.5;
      const railLen = sw.voidZMax - sw.voidZMin;
      this.box(g, railX, ORION9_F2_TOP + 0.55, railZMid, 0.1, 1.1, railLen, railMat);
      this.pendingWallColliders.push({
        id: `${b.id}_f2_stair_rail`,
        wx: bwX + railX,
        wy: this.groundY + ORION9_F2_TOP + 0.55,
        wz: bwZ + railZMid,
        sx: 0.14,
        sy: 1.15,
        sz: railLen,
      });

      // Roof Slab (Clear interior headroom on F2 up to ORION9_ROOF_BOTTOM = 8.04)
      this.box(g, 0, (ORION9_ROOF_BOTTOM + ORION9_ROOF_TOP) * 0.5, 0, b.width + 0.45, ORION9_ROOF_TOP - ORION9_ROOF_BOTTOM, b.depth + 0.45, roofDark);
      // Exterior Accent Band & Upper Panoramic Windows
      this.box(g, 0, 7.35, hd + 0.08, b.width * 0.72, 0.34, 0.12, accentMat, false, false);
      this.box(g, 0, 5.95, hd + 0.04, b.width * 0.52, 1.25, 0.08, glassMat, false, false);

      // Exterior Perimeter Walls with Physical Doorway Openings & Interior Partitions
      this.buildBuildingWallsAndDoors(b, g, bwX, bwZ, wallArmor, interiorPartition, doorSteel, airlockFrame, hazardYellow);
    }

    // Preserved Rotating Satellite Radar Mast atop Comms & Monitoring Center (X=15, Z=-12 on F2 roof Y=8.34)
    this.radarDishGroup.position.set(15, ORION9_ROOF_TOP, -12);
    this.root.add(this.radarDishGroup);
    this.box(this.radarDishGroup, 0, 0.7, 0, 0.32, 1.4, 0.32, concrete);
    this.box(this.radarDishGroup, 0, 1.55, 0.25, 2.3, 0.95, 0.24, screenCyan);

    // Preserved Decontamination UV / Mist Arch outside Suit Prep & Decon Airlock (x=0, z=-7.2)
    this.box(this.root, 0, 2.3, -7.2, 3.8, 0.24, 0.6, this.deconChamberMat);
    this.box(this.root, -1.8, 1.2, -7.2, 0.24, 2.4, 0.45, concrete);
    this.box(this.root, 1.8, 1.2, -7.2, 0.24, 2.4, 0.45, concrete);
    const archMist = this.box(this.root, 0, 1.2, -7.2, 3.3, 2.1, 0.55, this.deconMistMat, false, false);
    this.deconMistMeshes.push(archMist);

    // Preserved Five Crystal Field Telemetry Pillars outside Comms Center (Crystals 1..5 recovery status)
    for (let i = 0; i < 5; i++) {
      const m = this.mat(0x1e293b, 0.3, 0.5, 0x0f172a);
      this.crystalBeaconMats.push(m);
      this.box(this.root, 10.5 + i * 2.2, 0.85, -6.4, 0.45, 1.6, 0.45, concrete);
      this.box(this.root, 10.5 + i * 2.2, 1.82, -6.4, 0.38, 0.38, 0.38, m);
    }
  }

  private buildBuildingWallsAndDoors(
    b: Orion9BuildingMeta,
    g: THREE.Group,
    bwX: number,
    bwZ: number,
    wallArmor: THREE.Material,
    partMat: THREE.Material,
    doorSteel: THREE.Material,
    airlockMat: THREE.Material,
    hazardMat: THREE.Material
  ) {
    const hw = b.width * 0.5;
    const hd = b.depth * 0.5;
    const WT = 0.24;
    const PT = 0.16;

    const addWall = (
      tag: string,
      axis: 'x' | 'z',
      fixed: number,
      s0: number,
      s1: number,
      y0: number,
      y1: number,
      thick: number,
      m: THREE.Material,
      openings: WallOpening[] = []
    ) => {
      this.addSegmentedWall(g, `${b.id}_${tag}`, bwX, bwZ, axis, fixed, s0, s1, y0, y1, thick, m, openings, this.pendingWallColliders);
    };

    const addDoor = (
      specId: string,
      orientation: 'x' | 'z',
      lx: number,
      lyBottom: number,
      lz: number,
      width: number,
      height: number,
      doorMat: THREE.Material
    ) => {
      const spec = ORION9_DOOR_SPECS.find((d) => d.id === specId)!;
      const sx = orientation === 'x' ? width - 0.08 : 0.1;
      const sz = orientation === 'x' ? 0.1 : width - 0.08;
      const centerY = lyBottom + height * 0.5;
      const panel = this.box(g, lx, centerY, lz, sx, height, sz, doorMat);

      const stripColor = spec.isLocked ? 0xef4444 : spec.isOpen ? 0x10b981 : 0xf59e0b;
      const stripMat = new THREE.MeshStandardMaterial({
        color: stripColor,
        emissive: stripColor,
        emissiveIntensity: 0.9,
        roughness: 0.3,
      });
      this.materials.push(stripMat);
      this.box(panel, 0, height * 0.35, orientation === 'x' ? 0.06 : 0, orientation === 'x' ? width * 0.65 : 0.14, 0.12, orientation === 'x' ? 0.14 : width * 0.65, stripMat, false, false);

      const cid = `orion9_${spec.id}`;
      this.doors.push({
        ...spec,
        colliderId: cid,
        panelMesh: panel,
        stripMat,
        baseLocalPos: new THREE.Vector3(lx, centerY, lz),
        orientation,
        width,
        height,
        openFraction: spec.isOpen ? 1 : 0,
        triggerPos: new THREE.Vector3(bwX + lx, this.groundY + lyBottom + 1.0, bwZ + lz),
      });
    };

    if (b.id === 'orion9_briefing') {
      // Exterior full-height perimeter walls
      addWall('ext_n', 'x', -hd + WT * 0.5, -hw, hw, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor);
      addWall('ext_w', 'z', -hw + WT * 0.5, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor);
      addWall('ext_e', 'z', hw - WT * 0.5, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor);
      addWall('ext_s', 'x', hd - WT * 0.5, -hw, hw, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor, [
        { min: -1.1, max: 1.1, topY: ORION9_F1_TOP + 2.65 },
      ]);
      addDoor('door_b1_main', 'x', 0, ORION9_F1_TOP, hd - WT * 0.5, 2.15, 2.55, airlockMat);

      // F1 Interior Partitions
      // Reception / Briefing Hall divider at z = +0.50
      addWall('f1_rec_div', 'x', 0.5, -hw + WT, 3.55, ORION9_F1_TOP, ORION9_F2_TOP - 0.24, PT, partMat, [
        { min: -1.2, max: 0.9, topY: ORION9_F1_TOP + 2.65 },
      ]);
      // F1 Stairwell west partition wall at x = 3.62 with north and south entry openings
      addWall('f1_stair_div', 'z', 3.62, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_F2_TOP - 0.24, PT, partMat, [
        { min: -3.9, max: -2.2, topY: ORION9_F1_TOP + 2.65 },
        { min: 2.35, max: 4.0, topY: ORION9_F1_TOP + 2.65 },
      ]);

      // F2 Interior Partitions
      // North wall separating Tactical (-4.1..-0.9) from Vance Office & Upper Hall (-0.82..+4.1)
      addWall('f2_tac_s', 'x', -0.82, -hw + WT, 3.62, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: 1.35, max: 3.25, topY: ORION9_F2_TOP + 2.65 },
      ]);
      // East wall of Tactical opening to Stair Landing (x=3.62, z=-4.1..-2.05)
      addWall('f2_land_w', 'z', 3.62, -hd + WT, -0.82, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: -3.9, max: -2.1, topY: ORION9_F2_TOP + 2.65 },
      ]);
      // Vance Office East wall (x=-0.78, z=-0.82..+4.1), doorway at z=[-0.65..+0.85]
      addWall('f2_vance_e', 'z', -0.78, -0.82, hd - WT, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: -0.65, max: 0.85, topY: ORION9_F2_TOP + 2.65 },
      ]);
      addDoor('door_b1_vance', 'z', -0.78, ORION9_F2_TOP, 0.1, 1.5, 2.55, doorSteel);

      // Mission Archive North wall (z = +0.85, x = -0.78..+3.62), open doorway x=[1.25..3.05]
      addWall('f2_arch_n', 'x', 0.85, -0.78, 3.62, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: 1.25, max: 3.05, topY: ORION9_F2_TOP + 2.65 },
      ]);
      // Classified Records North & West vault enclosure (x=3.62, z=1.15..4.1 & z=1.15, x=3.62..5.88)
      addWall('f2_cls_n', 'x', 1.15, 3.62, hw - WT, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, hazardMat);
      addWall('f2_cls_w', 'z', 3.62, 1.15, hd - WT, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, hazardMat, [
        { min: 1.85, max: 3.45, topY: ORION9_F2_TOP + 2.65 },
      ]);
      addDoor('door_b1_classified', 'z', 3.62, ORION9_F2_TOP, 2.65, 1.6, 2.55, hazardMat);
    } else if (b.id === 'orion9_decon') {
      addWall('ext_n', 'x', -hd + WT * 0.5, -hw, hw, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor);
      addWall('ext_w', 'z', -hw + WT * 0.5, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor);
      addWall('ext_e', 'z', hw - WT * 0.5, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor);
      addWall('ext_s', 'x', hd - WT * 0.5, -hw, hw, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor, [
        { min: -1.0, max: 1.0, topY: ORION9_F1_TOP + 2.65 },
      ]);
      addDoor('door_b2_outer', 'x', 0, ORION9_F1_TOP, hd - WT * 0.5, 2.0, 2.55, airlockMat);

      // F1 Airlock & Shower Spine (x = -1.55 and x = +1.50)
      addWall('f1_w_div', 'z', -1.55, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_F2_TOP - 0.24, PT, partMat, [
        { min: -3.4, max: -1.8, topY: ORION9_F1_TOP + 2.6 },
        { min: -0.1, max: 1.35, topY: ORION9_F1_TOP + 2.6 },
      ]);
      addWall('f1_w_cross', 'x', -0.3, -hw + WT, -1.55, ORION9_F1_TOP, ORION9_F2_TOP - 0.24, PT, partMat);
      addWall('f1_e_div', 'z', 1.5, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_F2_TOP - 0.24, PT, partMat, [
        { min: -3.6, max: -2.0, topY: ORION9_F1_TOP + 2.6 },
        { min: 2.35, max: 3.95, topY: ORION9_F1_TOP + 2.6 },
      ]);
      // Inner Airlock Wall z = +1.45 across center [-1.55..+1.50]
      addWall('f1_airlock_in', 'x', 1.45, -1.55, 1.5, ORION9_F1_TOP, ORION9_F2_TOP - 0.24, PT, airlockMat, [
        { min: -0.9, max: 0.9, topY: ORION9_F1_TOP + 2.65 },
      ]);
      addDoor('door_b2_inner', 'x', 0, ORION9_F1_TOP, 1.45, 1.8, 2.55, airlockMat);

      // F2 Partitions
      addWall('f2_land_w', 'z', 2.86, -hd + WT, -1.25, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: -3.9, max: -2.15, topY: ORION9_F2_TOP + 2.65 },
      ]);
      // Hazmat Locker Room south wall z = -1.25 across [-4.88..+2.86]
      addWall('f2_locker_s', 'x', -1.25, -hw + WT, 2.86, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: 0.6, max: 2.4, topY: ORION9_F2_TOP + 2.65 },
      ]);
      // Respirator / Oxygen / Medical south-wing corridor wall z = +0.85 across [-4.88..+4.88] (clear of stair void)
      addWall('f2_resp_n', 'x', 0.85, -hw + WT, 1.72, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: -3.9, max: -2.2, topY: ORION9_F2_TOP + 2.65 },
        { min: -0.7, max: 0.9, topY: ORION9_F2_TOP + 2.65 },
      ]);
      addWall('f2_resp_o2_div', 'z', -1.55, 0.85, hd - WT, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat);
      addWall('f2_o2_med_div', 'z', 1.72, 0.95, hd - WT, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat);
      addWall('f2_med_n', 'x', 0.95, 1.72, hw - WT, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: 1.85, max: 2.85, topY: ORION9_F2_TOP + 2.65 },
      ]);
    } else if (b.id === 'orion9_comms') {
      addWall('ext_n', 'x', -hd + WT * 0.5, -hw, hw, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor);
      addWall('ext_w', 'z', -hw + WT * 0.5, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor);
      addWall('ext_e', 'z', hw - WT * 0.5, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor);
      // South Entrance centered at lx=-1.20 (right between Crystal Pillars 2 and 3!)
      addWall('ext_s', 'x', hd - WT * 0.5, -hw, hw, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor, [
        { min: -2.1, max: -0.3, topY: ORION9_F1_TOP + 2.65 },
      ]);
      addDoor('door_b3_main', 'x', -1.2, ORION9_F1_TOP, hd - WT * 0.5, 1.8, 2.55, airlockMat);

      // F1 Partitions
      addWall('f1_mid_x', 'x', 0.25, -hw + WT, 3.62, ORION9_F1_TOP, ORION9_F2_TOP - 0.24, PT, partMat, [
        { min: -3.5, max: -1.8, topY: ORION9_F1_TOP + 2.65 },
        { min: -0.4, max: 0.95, topY: ORION9_F1_TOP + 2.65 },
      ]);
      addWall('f1_sat_rad_div', 'z', -0.5, -hd + WT, 0.25, ORION9_F1_TOP, ORION9_F2_TOP - 0.24, PT, partMat, [
        { min: -3.1, max: -1.4, topY: ORION9_F1_TOP + 2.65 },
      ]);
      addWall('f1_emerg_w', 'z', 1.05, 0.25, hd - WT, ORION9_F1_TOP, ORION9_F2_TOP - 0.24, PT, partMat, [
        { min: 1.4, max: 3.0, topY: ORION9_F1_TOP + 2.65 },
      ]);
      addDoor('door_b3_emergency', 'z', 1.05, ORION9_F1_TOP, 2.2, 1.6, 2.55, hazardMat);

      addWall('f1_stair_div', 'z', 3.62, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_F2_TOP - 0.24, PT, partMat, [
        { min: -3.9, max: -2.2, topY: ORION9_F1_TOP + 2.65 },
        { min: 2.35, max: 4.0, topY: ORION9_F1_TOP + 2.65 },
      ]);

      // F2 Partitions
      addWall('f2_land_w', 'z', 3.62, -hd + WT, -2.0, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: -3.9, max: -2.15, topY: ORION9_F2_TOP + 2.65 },
      ]);
      addWall('f2_lab_div', 'x', -0.2, -hw + WT, 2.0, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: -1.6, max: 1.4, topY: ORION9_F2_TOP + 2.65 },
      ]);
      // Core Server Vault F2 South-East
      addWall('f2_srv_n', 'x', 1.15, 3.62, hw - WT, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, airlockMat);
      addWall('f2_srv_w', 'z', 3.62, 1.15, hd - WT, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, airlockMat, [
        { min: 1.85, max: 3.45, topY: ORION9_F2_TOP + 2.65 },
      ]);
      addDoor('door_b3_server', 'z', 3.62, ORION9_F2_TOP, 2.65, 1.6, 2.55, airlockMat);
    } else if (b.id === 'orion9_service_bay') {
      addWall('ext_n', 'x', -hd + WT * 0.5, -hw, hw, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor);
      addWall('ext_w', 'z', -hw + WT * 0.5, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor);
      addWall('ext_s', 'x', hd - WT * 0.5, -hw, hw, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor, [
        { min: -3.4, max: -1.6, topY: ORION9_F1_TOP + 2.65 },
      ]);
      addDoor('door_b4_south', 'x', -2.5, ORION9_F1_TOP, hd - WT * 0.5, 1.8, 2.55, doorSteel);

      // East Wall with 3 Wide Truck Service Bay Roll-Up Doors!
      addWall('ext_e', 'z', hw - WT * 0.5, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_ROOF_BOTTOM, WT, wallArmor, [
        { min: -4.25, max: -1.95, topY: ORION9_F1_TOP + 3.25 },
        { min: -1.15, max: 1.15, topY: ORION9_F1_TOP + 3.25 },
        { min: 1.95, max: 4.25, topY: ORION9_F1_TOP + 3.25 },
      ]);
      addDoor('door_b4_bay1', 'z', hw - WT * 0.5, ORION9_F1_TOP, -3.1, 2.3, 3.15, hazardMat);
      addDoor('door_b4_bay2', 'z', hw - WT * 0.5, ORION9_F1_TOP, 0.0, 2.3, 3.15, hazardMat);
      addDoor('door_b4_bay3', 'z', hw - WT * 0.5, ORION9_F1_TOP, 3.1, 2.3, 3.15, hazardMat);

      // F1 West Stairwell wall (x = -4.38, open at north & south landings)
      addWall('f1_stair_div', 'z', -4.38, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_F2_TOP - 0.24, PT, partMat, [
        { min: -4.4, max: -2.25, topY: ORION9_F1_TOP + 2.65 },
        { min: 2.3, max: 4.4, topY: ORION9_F1_TOP + 2.65 },
      ]);
      // F1 Inspection vs Workshop divider (z = 0.0, x = -4.38..-0.48 with wide passage)
      addWall('f1_insp_ws_div', 'x', 0.0, -4.38, -0.48, ORION9_F1_TOP, ORION9_F2_TOP - 0.24, PT, partMat, [
        { min: -3.4, max: -1.4, topY: ORION9_F1_TOP + 2.65 },
      ]);
      // F1 Workshop/Inspection vs Bay Apron Structural Column Spine (x = -0.48 with 3 open bay entries)
      addWall('f1_bay_spine', 'z', -0.48, -hd + WT, hd - WT, ORION9_F1_TOP, ORION9_F2_TOP - 0.24, 0.2, partMat, [
        { min: -4.1, max: -2.1, topY: ORION9_F1_TOP + 2.9 },
        { min: -0.95, max: 0.95, topY: ORION9_F1_TOP + 2.9 },
        { min: 2.1, max: 4.1, topY: ORION9_F1_TOP + 2.9 },
      ]);

      // F2 Partitions
      addWall('f2_land_e', 'z', -4.38, -hd + WT, -2.05, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: -4.4, max: -2.25, topY: ORION9_F2_TOP + 2.65 },
      ]);
      addWall('f2_parts_s', 'x', -1.1, -4.38, -0.45, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: -3.2, max: -1.35, topY: ORION9_F2_TOP + 2.65 },
      ]);
      addWall('f2_fuel_n', 'x', 0.95, -hw + WT, -0.45, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, hazardMat, [
        { min: -3.2, max: -1.35, topY: ORION9_F2_TOP + 2.65 },
      ]);
      addWall('f2_east_div', 'z', -0.42, -hd + WT, hd - WT, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: -2.7, max: -0.8, topY: ORION9_F2_TOP + 2.65 },
        { min: 1.35, max: 3.15, topY: ORION9_F2_TOP + 2.65 },
      ]);
      addWall('f2_cont_ctrl_div', 'x', 0.0, -0.42, hw - WT, ORION9_F2_TOP, ORION9_ROOF_BOTTOM, PT, partMat, [
        { min: 1.8, max: 3.8, topY: ORION9_F2_TOP + 2.65 },
      ]);
    }
  }

  private createCanvasSignTexture(title: string, subtitle: string, accentHex: string): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 14, 128);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 124);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(title, 28, 54);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '20px monospace';
    ctx.fillText(subtitle, 28, 94);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.interiorTextures.push(tex);
    return tex;
  }

  private addSign(parent: THREE.Object3D, x: number, y: number, z: number, ry: number, title: string, sub: string, accent = '#22d3ee') {
    const tex = this.createCanvasSignTexture(title, sub, accent);
    const mat = new THREE.MeshStandardMaterial({
      color: tex ? 0xffffff : 0x1e293b,
      map: tex ?? undefined,
      emissive: 0x0f172a,
      emissiveIntensity: 0.35,
      roughness: 0.45,
    });
    this.interiorMaterials.push(mat);
    const geo = this.trackGeo(new THREE.BoxGeometry(1.7, 0.42, 0.04), true);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    parent.add(mesh);
  }

  private addConsole(parent: THREE.Object3D, x: number, floorTop: number, z: number, screenMat: THREE.Material, deskMat: THREE.Material, rotY = 0) {
    const grp = new THREE.Group();
    grp.position.set(x, floorTop, z);
    grp.rotation.y = rotY;
    parent.add(grp);
    this.box(grp, 0, 0.44, 0, 1.45, 0.88, 0.72, deskMat, true, false);
    const monitor = this.box(grp, 0, 1.12, -0.18, 1.15, 0.48, 0.07, screenMat, true, false);
    monitor.rotation.x = -0.15;
    this.box(grp, 0, 0.9, 0.14, 0.65, 0.04, 0.24, deskMat, true, false);
  }

  /** Streams detailed interior furniture, equipment, signs, and localized lights when near ORION-9 */
  private loadInteriorDetails() {
    if (this.interiorsLoaded) return;
    this.interiorsLoaded = true;

    const deskDark = this.mat(0x1e293b, 0.55, 0.45, 0, true);
    const woodMahogany = this.mat(0x5c2d16, 0.45, 0.15, 0, true);
    const steelRack = this.mat(0x64748b, 0.4, 0.75, 0, true);
    const cyanScreen = this.mat(0x22d3ee, 0.18, 0.3, 0x0891b2, true);
    const amberScreen = this.mat(0xfbbf24, 0.2, 0.3, 0xb45309, true);
    const greenScreen = this.mat(0x34d399, 0.2, 0.3, 0x059669, true);
    const redScreen = this.mat(0xf87171, 0.2, 0.3, 0xb91c1c, true);
    const orangeDrum = this.mat(0xea580c, 0.45, 0.3, 0x431407, true);
    const yellowTank = this.mat(0xeab308, 0.35, 0.4, 0, true);
    const medWhite = this.mat(0xe2e8f0, 0.45, 0.15, 0, true);
    const o2Green = this.mat(0x16a34a, 0.35, 0.45, 0, true);

    // Light budget: max 4 soft ceiling point lights (toggled dynamically in update based on proximity)
    const addBayLight = (parent: THREE.Group, lx: number, ly: number, lz: number, color: number) => {
      const pt = new THREE.PointLight(color, 1.35, 16, 1.6);
      pt.position.set(lx, ly, lz);
      parent.add(pt);
      this.interiorPointLights.push(pt);
    };

    // --- BUILDING 1 DETAILS ---
    const g1 = this.interiorDetailGroups.get('orion9_briefing');
    if (g1) {
      addBayLight(g1, -1.0, 3.6, 0.0, 0xfef3c7);
      addBayLight(g1, -1.0, 7.6, 0.0, 0xfde68a);
      // F1 Reception counter, turnstile post & computer
      this.box(g1, -3.2, ORION9_F1_TOP + 0.5, 2.25, 2.8, 1.0, 0.75, deskDark, true, false);
      this.addConsole(g1, -3.2, ORION9_F1_TOP, 2.25, amberScreen, deskDark, 0);
      this.box(g1, -1.65, ORION9_F1_TOP + 0.48, 2.25, 0.18, 0.96, 0.7, steelRack, true, false);
      this.addSign(g1, -3.2, ORION9_F1_TOP + 2.6, 0.62, 0, 'RECEPTION & SECURITY', 'CLEARANCE CHECKPOINT', '#f59e0b');

      // F1 Main Briefing Hall: Central Holographic Valley Map Table + Tiered Chairs
      this.box(g1, -1.2, ORION9_F1_TOP + 0.45, -1.8, 3.4, 0.9, 1.9, deskDark, true, false);
      this.box(g1, -1.2, ORION9_F1_TOP + 0.95, -1.8, 2.9, 0.12, 1.45, cyanScreen, true, false);
      // Mini 3D valley peaks on map table
      this.box(g1, -1.9, ORION9_F1_TOP + 1.15, -1.9, 0.4, 0.3, 0.4, amberScreen, true, false);
      this.box(g1, -0.5, ORION9_F1_TOP + 1.12, -1.7, 0.32, 0.24, 0.32, greenScreen, true, false);
      this.addConsole(g1, -4.6, ORION9_F1_TOP, -3.1, cyanScreen, deskDark, Math.PI * 0.25);
      this.addSign(g1, -1.2, ORION9_F1_TOP + 2.8, -3.95, 0, 'BRIEFING HALL · ORION-9', 'EXPEDITION OPS', '#22d3ee');

      // F2 Tactical Planning Room
      this.box(g1, -2.5, ORION9_F2_TOP + 0.44, -2.5, 2.6, 0.88, 1.4, deskDark, true, false);
      this.box(g1, -2.5, ORION9_F2_TOP + 0.92, -2.5, 2.1, 0.08, 1.0, amberScreen, true, false);
      this.addConsole(g1, -4.7, ORION9_F2_TOP, -2.8, amberScreen, deskDark, Math.PI * 0.5);
      this.addSign(g1, -1.5, ORION9_F2_TOP + 2.6, -3.95, 0, 'TACTICAL PLANNING', 'CONVOY VECTORING', '#f59e0b');

      // F2 Commander Vance's Private Office
      this.box(g1, -3.6, ORION9_F2_TOP + 0.42, 2.4, 2.2, 0.84, 1.0, woodMahogany, true, false);
      this.addConsole(g1, -3.6, ORION9_F2_TOP, 2.4, amberScreen, woodMahogany, Math.PI);
      this.box(g1, -5.25, ORION9_F2_TOP + 1.05, 1.5, 0.55, 2.1, 1.3, woodMahogany, true, false);
      this.addSign(g1, -3.2, ORION9_F2_TOP + 2.6, 3.95, Math.PI, 'CMDR KAELEN VANCE', 'PRIVATE OFFICE', '#f59e0b');

      // F2 Mission Archive shelves + PC
      this.box(g1, 0.5, ORION9_F2_TOP + 1.1, 3.4, 1.8, 2.2, 0.55, steelRack, true, false);
      this.box(g1, 2.5, ORION9_F2_TOP + 1.1, 3.4, 1.3, 2.2, 0.55, steelRack, true, false);
      this.addConsole(g1, 1.5, ORION9_F2_TOP, 2.15, cyanScreen, deskDark, Math.PI);
      this.addSign(g1, 1.5, ORION9_F2_TOP + 2.6, 3.95, Math.PI, 'MISSION ARCHIVE', 'METEORITE & OUTPOST 7', '#38bdf8');

      // F2 Classified Records Vault
      this.box(g1, 4.9, ORION9_F2_TOP + 1.0, 3.4, 1.1, 2.0, 0.65, steelRack, true, false);
      this.box(g1, 4.9, ORION9_F2_TOP + 0.45, 2.1, 0.9, 0.9, 0.7, redScreen, true, false);
      this.addSign(g1, 4.75, ORION9_F2_TOP + 2.55, 3.95, Math.PI, 'CLASSIFIED VAULT', 'AURELION CRYSTAL 6', '#ef4444');
    }

    // --- BUILDING 2 DETAILS ---
    const g2 = this.interiorDetailGroups.get('orion9_decon');
    if (g2) {
      addBayLight(g2, 0, 3.6, 0, 0xcffafe);
      addBayLight(g2, 0, 7.6, 0, 0xe0f2fe);
      // F1 Airlock Panel & Showers
      this.box(g2, 1.15, ORION9_F1_TOP + 1.1, 2.75, 0.25, 1.5, 0.5, cyanScreen, true, false);
      // Dual shower booths
      this.box(g2, -0.75, ORION9_F1_TOP + 1.35, -1.2, 0.95, 2.6, 0.95, steelRack, true, false);
      this.box(g2, 0.75, ORION9_F1_TOP + 1.35, -1.2, 0.95, 2.6, 0.95, steelRack, true, false);
      const innerMist = this.box(g2, 0, ORION9_F1_TOP + 1.25, -1.2, 2.4, 2.2, 1.2, this.deconMistMat, true, false);
      this.deconMistMeshes.push(innerMist);
      this.addConsole(g2, 0, ORION9_F1_TOP, -3.2, cyanScreen, deskDark, 0);
      this.addSign(g2, 0, ORION9_F1_TOP + 2.7, -3.95, 0, 'DECON SHOWERS & AIRLOCK', 'POSITIVE PRESSURE', '#22d3ee');

      // F1 Bio-Scanner & Contam Storage
      this.box(g2, -3.3, ORION9_F1_TOP + 1.2, 1.9, 1.4, 2.3, 0.4, greenScreen, true, false);
      this.addConsole(g2, -3.3, ORION9_F1_TOP, 3.2, greenScreen, deskDark, Math.PI);
      this.cyl(g2, -3.8, ORION9_F1_TOP + 0.55, -2.5, 0.38, 0.38, 1.1, 10, orangeDrum, true);
      this.cyl(g2, -2.7, ORION9_F1_TOP + 0.55, -2.9, 0.38, 0.38, 1.1, 10, orangeDrum, true);
      this.box(g2, -3.4, ORION9_F1_TOP + 0.42, -1.6, 1.1, 0.84, 0.7, steelRack, true, false);
      this.addSign(g2, -3.3, ORION9_F1_TOP + 2.6, -3.95, 0, 'CONTAMINATED GEAR', 'BIOHAZARD LOCKUP', '#f97316');

      // F2 Hazmat Lockers (Alpha Amber, Beta Cyan, Gamma Slate)
      const lockerCols = [0xd97706, 0x0891b2, 0x4b5563];
      for (let i = 0; i < 3; i++) {
        const lm = this.mat(lockerCols[i], 0.4, 0.5, 0, true);
        this.box(g2, -3.6 + i * 2.1, ORION9_F2_TOP + 1.05, -3.4, 1.4, 2.1, 0.65, lm, true, false);
      }
      this.addConsole(g2, 1.4, ORION9_F2_TOP, -3.2, cyanScreen, deskDark, 0);
      this.addSign(g2, -1.5, ORION9_F2_TOP + 2.6, -3.95, 0, 'HAZMAT SUIT LOCKERS', 'TEAMS ALPHA · BETA · GAMMA', '#22d3ee');

      // F2 Respirator Prep & Oxygen Storage & Medical Exam
      this.box(g2, -3.2, ORION9_F2_TOP + 0.45, 2.8, 2.0, 0.9, 0.85, deskDark, true, false);
      this.box(g2, -3.2, ORION9_F2_TOP + 1.02, 2.8, 0.8, 0.25, 0.4, cyanScreen, true, false);
      for (let i = 0; i < 4; i++) {
        this.cyl(g2, -0.7 + i * 0.48, ORION9_F2_TOP + 0.68, 3.25, 0.16, 0.16, 1.35, 8, o2Green, true);
      }
      this.box(g2, 0.1, ORION9_F2_TOP + 0.5, 2.1, 1.4, 1.0, 0.6, greenScreen, true, false);
      // Medical Bed & Exam Terminal
      this.box(g2, 3.4, ORION9_F2_TOP + 0.42, 2.8, 1.2, 0.84, 2.1, medWhite, true, false);
      this.addConsole(g2, 3.4, ORION9_F2_TOP, 1.65, greenScreen, deskDark, 0);
      this.addSign(g2, 3.35, ORION9_F2_TOP + 2.6, 3.95, Math.PI, 'MEDICAL EXAM BAY', 'BIO-TRIAGE & ANTIDOTES', '#10b981');
    }

    // --- BUILDING 3 DETAILS ---
    const g3 = this.interiorDetailGroups.get('orion9_comms');
    if (g3) {
      addBayLight(g3, -1.0, 3.6, 0, 0xbae6fd);
      addBayLight(g3, -1.0, 7.6, 0, 0xa5f3fc);
      // F1 Comms Control, Sat Tracking, Radar Control, Emergency Comms
      this.addConsole(g3, -3.1, ORION9_F1_TOP, 2.1, cyanScreen, deskDark, 0);
      this.addConsole(g3, -3.1, ORION9_F1_TOP, -2.5, cyanScreen, deskDark, 0);
      this.box(g3, -4.8, ORION9_F1_TOP + 1.2, -2.4, 0.6, 1.6, 1.2, deskDark, true, false);
      this.addConsole(g3, 1.6, ORION9_F1_TOP, -2.5, amberScreen, deskDark, 0);
      this.cyl(g3, 1.6, ORION9_F1_TOP + 1.2, -3.5, 0.25, 0.25, 2.4, 10, steelRack, true);
      this.addConsole(g3, 2.35, ORION9_F1_TOP, 2.45, redScreen, deskDark, Math.PI);
      this.addSign(g3, -3.1, ORION9_F1_TOP + 2.6, 3.95, Math.PI, 'COMMS & SATELLITE', 'ORBITAL LINK', '#22d3ee');
      this.addSign(g3, 2.35, ORION9_F1_TOP + 2.6, 3.95, Math.PI, 'EMERGENCY COMMS', 'OUTPOST 7 EAS RELAY', '#ef4444');

      // F2 Crystal Telemetry Lab & 5 Crystal Monitoring Stations & Server Room
      this.addConsole(g3, -2.6, ORION9_F2_TOP, -2.6, cyanScreen, deskDark, 0);
      this.cyl(g3, -4.5, ORION9_F2_TOP + 0.65, -2.5, 0.35, 0.4, 1.3, 10, amberScreen, true);
      this.addSign(g3, -2.0, ORION9_F2_TOP + 2.6, -3.95, 0, 'CRYSTAL TELEMETRY LAB', 'C6 AURELION RESONANCE', '#22d3ee');

      // 5 Dedicated Crystal Monitoring Terminals along F2 South Window
      this.labCrystalMonitorMats.length = 0;
      for (let i = 0; i < 5; i++) {
        const cm = new THREE.MeshStandardMaterial({
          color: this.crystalFlags[`c${i + 1}` as 'c1'] ? 0x22d3ee : 0x334155,
          emissive: this.crystalFlags[`c${i + 1}` as 'c1'] ? 0x06b6d4 : 0x0f172a,
          emissiveIntensity: this.crystalFlags[`c${i + 1}` as 'c1'] ? 1.1 : 0.25,
          roughness: 0.25,
        });
        this.interiorMaterials.push(cm);
        this.labCrystalMonitorMats.push(cm);
        this.addConsole(g3, -4.6 + i * 1.85, ORION9_F2_TOP, 2.5, cm, deskDark, Math.PI);
      }
      this.addSign(g3, -1.0, ORION9_F2_TOP + 2.6, 3.95, Math.PI, 'CRYSTAL MONITORS C1–C5', 'LIVE SHARD TRACKING', '#06b6d4');

      // F2 Server Room Racks
      this.box(g3, 4.9, ORION9_F2_TOP + 1.15, 2.0, 0.75, 2.3, 0.9, cyanScreen, true, false);
      this.box(g3, 4.9, ORION9_F2_TOP + 1.15, 3.2, 0.75, 2.3, 0.9, deskDark, true, false);
      this.addSign(g3, 4.75, ORION9_F2_TOP + 2.55, 3.95, Math.PI, 'CORE SERVER VAULT', 'ENCRYPTED STORAGE', '#38bdf8');
    }

    // --- BUILDING 4 DETAILS ---
    const g4 = this.interiorDetailGroups.get('orion9_service_bay');
    if (g4) {
      addBayLight(g4, 1.5, 3.6, 0, 0xfef3c7);
      addBayLight(g4, 1.5, 7.6, 0, 0xfde68a);
      // Three Truck Bay Gantries, Tool Cabinets & Service Terminals
      for (let i = 0; i < 3; i++) {
        const bz = -3.1 + i * 3.1;
        this.box(g4, 2.9, ORION9_F1_TOP + 0.03, bz, 5.2, 0.04, 0.14, yellowTank, true, false);
        this.box(g4, 2.9, ORION9_F1_TOP + 3.2, bz, 5.2, 0.18, 0.22, steelRack, true, false);
        this.addConsole(g4, 0.65, ORION9_F1_TOP, bz, amberScreen, deskDark, Math.PI * 0.5);
        this.addSign(g4, 2.9, ORION9_F1_TOP + 3.4, bz, -Math.PI * 0.5, `BAY 0${i + 1}`, i === 0 ? 'TRUCK 01 ALPHA' : i === 1 ? 'TRUCK 02 BETA' : 'TRUCK 03 GAMMA', '#f59e0b');
      }
      // Workshop bench & Inspection diagnostic frame
      this.box(g4, -2.5, ORION9_F1_TOP + 0.48, 3.4, 2.6, 0.96, 0.85, orangeDrum, true, false);
      this.addConsole(g4, -2.5, ORION9_F1_TOP, -2.6, cyanScreen, deskDark, 0);
      this.box(g4, -2.4, ORION9_F1_TOP + 0.04, -2.4, 2.4, 0.06, 2.6, yellowTank, true, false);
      this.addSign(g4, -2.4, ORION9_F1_TOP + 2.6, 4.45, Math.PI, 'WORKSHOP & INSPECTION', 'REPAIR & DIAGNOSTICS', '#f59e0b');

      // F2 Containment Loading Crane, Spare Parts Shelving, Fuel & Battery Bank, Vehicle Control Terminal
      this.box(g4, 2.8, ORION9_F2_TOP + 2.8, -2.3, 4.8, 0.26, 0.35, yellowTank, true, false);
      this.box(g4, 2.8, ORION9_F2_TOP + 0.6, -2.3, 2.4, 1.2, 1.2, cyanScreen, true, false);
      this.addConsole(g4, 0.8, ORION9_F2_TOP, -2.3, amberScreen, deskDark, Math.PI * 0.5);

      this.box(g4, -2.4, ORION9_F2_TOP + 1.1, -3.5, 2.8, 2.2, 0.7, steelRack, true, false);
      this.addSign(g4, -2.4, ORION9_F2_TOP + 2.6, -4.4, 0, 'SPARE PARTS DEPOT', 'TIRES · FILTERS · SEALS', '#94a3b8');

      // Fuel drums & Battery bank
      for (let i = 0; i < 3; i++) {
        this.cyl(g4, -5.2 + i * 0.95, ORION9_F2_TOP + 0.55, 3.6, 0.34, 0.34, 1.1, 10, yellowTank, true);
      }
      this.box(g4, -2.2, ORION9_F2_TOP + 0.85, 3.4, 1.9, 1.7, 0.75, greenScreen, true, false);
      this.addSign(g4, -3.2, ORION9_F2_TOP + 2.6, 4.4, Math.PI, 'FUEL & BATTERY STORAGE', 'HV EV RECHARGE', '#22c55e');

      // Vehicle Control Master Terminal
      this.addConsole(g4, 3.0, ORION9_F2_TOP, 2.4, amberScreen, deskDark, Math.PI);
      this.addSign(g4, 3.0, ORION9_F2_TOP + 2.6, 4.4, Math.PI, 'VEHICLE CONTROL', 'SHUTTER & FLEET DISPATCH', '#f59e0b');
    }
  }

  private unloadInteriorDetails() {
    if (!this.interiorsLoaded) return;
    this.interiorsLoaded = false;
    this.interiorPointLights.length = 0;
    this.labCrystalMonitorMats.length = 0;
    for (const grp of this.interiorDetailGroups.values()) {
      while (grp.children.length > 0) {
        grp.remove(grp.children[0]);
      }
    }
    this.interiorGeometries.forEach((g) => g.dispose());
    this.interiorGeometries.length = 0;
    this.interiorMaterials.forEach((m) => m.dispose());
    this.interiorMaterials.length = 0;
    this.interiorTextures.forEach((t) => t.dispose());
    this.interiorTextures.length = 0;
  }

  private registerStationsMetadata() {
    const pushSt = (
      bId: Orion9BuildingId,
      bx: number,
      by: number,
      bz: number,
      s: Omit<Orion9Station, 'buildingId' | 'position'>
    ) => {
      const b = ORION9_BUILDINGS.find((x) => x.id === bId)!;
      this.stations.push({
        ...s,
        buildingId: bId,
        position: new THREE.Vector3(this.centerX + b.localX + bx, this.groundY + by, this.centerZ + b.localZ + bz),
      });
    };

    // Building 1 Stations
    pushSt('orion9_briefing', -3.2, ORION9_F1_TOP, 2.25, {
      id: 'b1_reception_pc',
      roomId: 'b1_reception',
      floor: 'F1',
      name: 'Reception Security Terminal',
      prompt: '[E] Access ORION-9 Reception Security Terminal',
      clue: 'Visitor logs, facility map, and clearance controls for all four ORION-9 buildings.',
      kind: 'terminal',
      tab: 'map',
    });
    pushSt('orion9_briefing', -1.8, ORION9_F1_TOP, 2.25, {
      id: 'loot_b1_sec_key',
      roomId: 'b1_reception',
      floor: 'F1',
      name: 'ORION-9 Security Keycard & Supplies',
      prompt: '[E] Collect ORION-9 Security Keycard',
      clue: 'Unlocks Commander Vance’s private office on Floor 2 + salvaged circuit components.',
      kind: 'loot',
      rewardKeycard: 'orion9_security',
      rewardItems: [{ id: 'electronic_parts', count: 2 }, { id: 'flashlight_battery', count: 1 }],
      rewardXp: 35,
    });
    pushSt('orion9_briefing', -1.2, ORION9_F1_TOP, -1.8, {
      id: 'b1_briefing_pc',
      roomId: 'b1_briefing_hall',
      floor: 'F1',
      name: 'Main Expedition Briefing Console',
      prompt: '[E] Open Expedition Briefing Objectives',
      clue: 'Displays ORION-9 operational directives, C1–C5 recovery vectors, and Outpost 7 coordination.',
      kind: 'terminal',
      tab: 'briefing',
      targetId: 'obj_command_briefing_hall',
    });
    pushSt('orion9_briefing', -2.5, ORION9_F2_TOP, -2.5, {
      id: 'b1_tactical_pc',
      roomId: 'b1_tactical',
      floor: 'F2',
      name: 'Tactical Planning Map Table',
      prompt: '[E] Inspect F2 Tactical Valley Plot',
      clue: 'Live convoy routes linking Oakridge, Sector 4 Crater, ORION-9, and Outpost 7.',
      kind: 'terminal',
      tab: 'briefing',
    });
    pushSt('orion9_briefing', -3.6, ORION9_F2_TOP, 2.4, {
      id: 'b1_vance_pc',
      roomId: 'b1_vance_office',
      floor: 'F2',
      name: "Commander Vance's Command Computer",
      prompt: "[E] Read Vance's Encrypted Orders",
      clue: 'Commander Kaelen Vance’s expedition orders safeguarding Aurelion Crystal 6.',
      kind: 'terminal',
      tab: 'briefing',
      unlockDocId: 'doc_b1_vance_orders',
    });
    pushSt('orion9_briefing', -2.4, ORION9_F2_TOP, 2.4, {
      id: 'loot_b1_cmd_key',
      roomId: 'b1_vance_office',
      floor: 'F2',
      name: 'Executive Command Keycard',
      prompt: '[E] Collect Command Keycard & Rations',
      clue: 'Unlocks the F2 Classified Records Vault + field rations.',
      kind: 'loot',
      rewardKeycard: 'orion9_command',
      rewardItems: [{ id: 'canned_beans', count: 2 }, { id: 'energy_bar', count: 2 }],
      rewardXp: 45,
    });
    pushSt('orion9_briefing', 1.5, ORION9_F2_TOP, 2.15, {
      id: 'b1_archive_pc',
      roomId: 'b1_archive',
      floor: 'F2',
      name: 'Mission Archive Index',
      prompt: '[E] Query Mission & Meteorite Archive',
      clue: 'Meteorite bolide fragmentation trajectory and Outpost 7 liaison records.',
      kind: 'terminal',
      tab: 'archive',
      unlockDocId: 'doc_b1_meteor',
    });
    pushSt('orion9_briefing', 4.9, ORION9_F2_TOP, 2.1, {
      id: 'loot_b1_classified',
      roomId: 'b1_classified',
      floor: 'F2',
      name: 'Classified Crystal-6 Ledger & Vault Cache',
      prompt: '[E] Decrypt Classified Crystal-6 Vault Ledger',
      clue: 'Restricted Crystal Research Facility proof of Crystal 6 resonance stabilization at Aurelion.',
      kind: 'loot',
      unlockDocId: 'doc_b1_classified',
      rewardItems: [{ id: 'electronic_parts', count: 3 }, { id: 'antibiotic_shot', count: 1 }, { id: 'medkit', count: 1 }],
      rewardXp: 100,
    });

    // Building 2 Stations
    pushSt('orion9_decon', 1.1, ORION9_F1_TOP, 2.75, {
      id: 'b2_airlock_ctrl',
      roomId: 'b2_airlock',
      floor: 'F1',
      name: 'Pressurized Airlock Control',
      prompt: '[E] Cycle Decontamination Airlock & UV Arch',
      clue: 'Interlocks outer/inner seals, fires UV mist arch, and clears surface spore load.',
      kind: 'decon_airlock',
    });
    pushSt('orion9_decon', 0, ORION9_F1_TOP, -3.2, {
      id: 'b2_shower_ctrl',
      roomId: 'b2_showers',
      floor: 'F1',
      name: 'Decontamination Shower Manifold',
      prompt: '[E] Activate Decontamination Wash (+HP / Cleanse)',
      clue: 'Purges radiation exposure to 0%, reduces infection by 35%, and restores +25 HP.',
      kind: 'decon_shower',
    });
    pushSt('orion9_decon', -3.3, ORION9_F1_TOP, 3.1, {
      id: 'b2_scanner_pc',
      roomId: 'b2_scanner',
      floor: 'F1',
      name: 'Contamination Bio-Scanner',
      prompt: '[E] Run Full Bio-Contamination Scan',
      clue: 'Measures pathogen spore load and opens Building 2 Medical/Decon telemetry.',
      kind: 'decon_scan',
    });
    pushSt('orion9_decon', -3.3, ORION9_F1_TOP, -1.6, {
      id: 'loot_b2_contam',
      roomId: 'b2_contam_storage',
      floor: 'F1',
      name: 'Quarantined Gear Locker',
      prompt: '[E] Salvage Sealed Filter Supplies',
      clue: 'Recover sealed charcoal filters & cloth from quarantined crates.',
      kind: 'loot',
      rewardItems: [{ id: 'charcoal_filter', count: 2 }, { id: 'cloth_fabric', count: 3 }],
      rewardXp: 40,
    });
    pushSt('orion9_decon', 1.4, ORION9_F2_TOP, -3.2, {
      id: 'b2_suit_pc',
      roomId: 'b2_lockers',
      floor: 'F2',
      name: 'Hazmat Suit Prep Terminal',
      prompt: '[E] Inspect Hazmat Suit Locker Readiness',
      clue: 'Verifies Alpha, Beta, and Gamma containment suit seals & Decon status.',
      kind: 'terminal',
      tab: 'decon',
    });
    pushSt('orion9_decon', -2.5, ORION9_F2_TOP, -3.2, {
      id: 'loot_b2_hazmat',
      roomId: 'b2_lockers',
      floor: 'F2',
      name: 'Spare CBRN Respirator Cache',
      prompt: '[E] Claim CBRN Respirator & Filters',
      clue: 'Contains a CBRN Gas Mask and spare activated charcoal filters.',
      kind: 'loot',
      rewardItems: [{ id: 'gas_mask', count: 1 }, { id: 'charcoal_filter', count: 2 }],
      rewardXp: 55,
    });
    pushSt('orion9_decon', -3.2, ORION9_F2_TOP, 2.8, {
      id: 'b2_respirator_station',
      roomId: 'b2_respirator',
      floor: 'F2',
      name: 'Respirator Calibration Bench',
      prompt: '[E] Calibrate Respirator & Purge Toxins',
      clue: 'Re-seals HEPA cartridges (+40 Oxygen, -15% Infection).',
      kind: 'respirator',
    });
    pushSt('orion9_decon', 0.1, ORION9_F2_TOP, 2.1, {
      id: 'b2_oxygen_station',
      roomId: 'b2_oxygen',
      floor: 'F2',
      name: 'Oxygen-Pack Refill Manifold',
      prompt: '[E] Refill Oxygen Tank (100% O2 + Stamina)',
      clue: 'Restores Oxygen reserve to 100% and replenishes stamina.',
      kind: 'oxygen',
    });
    pushSt('orion9_decon', 3.4, ORION9_F2_TOP, 1.65, {
      id: 'b2_med_pc',
      roomId: 'b2_medical',
      floor: 'F2',
      name: 'Medical Exam Diagnostic Station',
      prompt: '[E] Run Medical Stabilization (+35 HP / Audit)',
      clue: 'Treats wounds, administers antiviral flush, and unlocks Medical Audit log.',
      kind: 'medical',
      unlockDocId: 'doc_b2_medical',
    });
    pushSt('orion9_decon', 3.4, ORION9_F2_TOP, 3.5, {
      id: 'loot_b2_medkit',
      roomId: 'b2_medical',
      floor: 'F2',
      name: 'ORION-9 Medical Trauma Locker',
      prompt: '[E] Collect Medical Trauma Supplies',
      clue: 'Sterile trauma kits, bandages, and broad-spectrum antidote.',
      kind: 'loot',
      rewardItems: [{ id: 'medkit', count: 2 }, { id: 'bandage', count: 3 }, { id: 'antibiotic_shot', count: 1 }],
      rewardXp: 50,
    });

    // Building 3 Stations
    pushSt('orion9_comms', -3.1, ORION9_F1_TOP, 2.1, {
      id: 'b3_comms_pc',
      roomId: 'b3_comms_ctrl',
      floor: 'F1',
      name: 'Communications Control Desk',
      prompt: '[E] Open ORION-9 Comms & Telemetry Center',
      clue: 'Live relay between Outpost 7, Oakridge Railway Restoration, and Aurelion.',
      kind: 'terminal',
      tab: 'telemetry',
    });
    pushSt('orion9_comms', -3.1, ORION9_F1_TOP, -2.5, {
      id: 'b3_sat_pc',
      roomId: 'b3_sat_tracking',
      floor: 'F1',
      name: 'Satellite Tracking Uplink',
      prompt: '[E] Inspect Orbital Crystal Debris Track',
      clue: 'Displays low-Earth orbital impact trajectories across sectors.',
      kind: 'terminal',
      tab: 'telemetry',
    });
    pushSt('orion9_comms', 1.6, ORION9_F1_TOP, -2.5, {
      id: 'b3_radar_pc',
      roomId: 'b3_radar_ctrl',
      floor: 'F1',
      name: 'Rooftop Radar Array Control',
      prompt: '[E] Toggle Radar Sweep Overclock',
      clue: 'Accelerates rooftop radar rotation & performs valley threat sweep.',
      kind: 'radar',
    });
    pushSt('orion9_comms', 2.35, ORION9_F1_TOP, 2.45, {
      id: 'b3_emerg_pc',
      roomId: 'b3_emergency_comms',
      floor: 'F1',
      name: 'Emergency Communication Transmitter',
      prompt: '[E] Access Outpost 7 Emergency Relay',
      clue: 'Hardened red-line emergency transmitter linked with Outpost 7 Chambers 1–5.',
      kind: 'terminal',
      tab: 'archive',
      unlockDocId: 'doc_b3_outpost7',
    });
    pushSt('orion9_comms', 2.4, ORION9_F1_TOP, 3.6, {
      id: 'loot_b3_srv_key',
      roomId: 'b3_emergency_comms',
      floor: 'F1',
      name: 'Core Server Vault Keycard',
      prompt: '[E] Collect Core Server Vault Keycard',
      clue: 'Unlocks the F2 Core Server Room inside Comms & Monitoring Center.',
      kind: 'loot',
      rewardKeycard: 'orion9_server',
      rewardItems: [{ id: 'electronic_parts', count: 2 }],
      rewardXp: 35,
    });
    pushSt('orion9_comms', -2.6, ORION9_F2_TOP, -2.6, {
      id: 'b3_telemetry_pc',
      roomId: 'b3_telemetry_lab',
      floor: 'F2',
      name: 'Crystal Telemetry Laboratory Analyzer',
      prompt: '[E] Sync Crystal Harmonic Telemetry',
      clue: 'Analyzes C1–C5 shards alongside Aurelion’s protected Crystal 6 resonance.',
      kind: 'telemetry_lab',
    });
    pushSt('orion9_comms', -0.9, ORION9_F2_TOP, 2.5, {
      id: 'b3_crystal_bank',
      roomId: 'b3_crystal_monitors',
      floor: 'F2',
      name: 'Five Crystal Monitoring Stations (C1–C5)',
      prompt: '[E] Inspect Five Crystal Monitoring Bank',
      clue: 'Real-time recovery monitors synced to all five exterior field pillars.',
      kind: 'crystal_monitor',
    });
    pushSt('orion9_comms', 4.9, ORION9_F2_TOP, 2.0, {
      id: 'b3_server_pc',
      roomId: 'b3_server_room',
      floor: 'F2',
      name: 'ORION-9 Core Server Rack & Cache',
      prompt: '[E] Access Core Server Vault Data',
      clue: 'Encrypted telemetry & electronic circuit spares inside Building 3 F2 Vault.',
      kind: 'loot',
      rewardItems: [{ id: 'electronic_parts', count: 3 }, { id: 'metal_scrap', count: 2 }, { id: 'flashlight_battery', count: 2 }],
      rewardXp: 90,
    });

    // Building 4 Stations
    pushSt('orion9_service_bay', 0.65, ORION9_F1_TOP, -3.1, {
      id: 'b4_bay1_pc',
      roomId: 'b4_bay_1',
      floor: 'F1',
      name: 'Bay 01 Console (Truck 01 — Alpha)',
      prompt: '[E] Service & Inspect Recovery Truck 01',
      clue: 'Runs winch calibration & hull maintenance for Recovery Truck 01.',
      kind: 'terminal',
      tab: 'vehicles',
      targetId: 'orion_truck_1',
    });
    pushSt('orion9_service_bay', 0.65, ORION9_F1_TOP, 0.0, {
      id: 'b4_bay2_pc',
      roomId: 'b4_bay_2',
      floor: 'F1',
      name: 'Bay 02 Console (Truck 02 — Beta)',
      prompt: '[E] Service & Inspect Containment Truck 02',
      clue: 'Checks cryogenic canister sleeve pressure on Containment Truck 02.',
      kind: 'terminal',
      tab: 'vehicles',
      targetId: 'orion_truck_2',
    });
    pushSt('orion9_service_bay', 0.65, ORION9_F1_TOP, 3.1, {
      id: 'b4_bay3_pc',
      roomId: 'b4_bay_3',
      floor: 'F1',
      name: 'Bay 03 Console (Truck 03 — Gamma)',
      prompt: '[E] Service & Inspect Tactical Truck 03',
      clue: 'Armored escort & run-flat tire diagnostics for Tactical Truck 03.',
      kind: 'terminal',
      tab: 'vehicles',
      targetId: 'orion_truck_3',
    });
    pushSt('orion9_service_bay', -2.5, ORION9_F1_TOP, 3.4, {
      id: 'loot_b4_tools',
      roomId: 'b4_workshop',
      floor: 'F1',
      name: 'Mechanical Workshop Tool Chest',
      prompt: '[E] Collect Repair Hardware & Service Tools',
      clue: 'Stocked with salvaged steel, bolts, and heavy vehicle repair gear.',
      kind: 'loot',
      rewardItems: [{ id: 'metal_scrap', count: 4 }, { id: 'nails_bolts', count: 8 }],
      rewardXp: 45,
    });
    pushSt('orion9_service_bay', -2.5, ORION9_F1_TOP, -2.6, {
      id: 'b4_inspect_pc',
      roomId: 'b4_inspection',
      floor: 'F1',
      name: 'Vehicle Inspection Diagnostic Rig',
      prompt: '[E] Run Full ORION-9 Fleet Inspection',
      clue: 'Inspects Trucks 01–03 and Commander Vance’s SUV.',
      kind: 'inspection',
    });
    pushSt('orion9_service_bay', 0.8, ORION9_F2_TOP, -2.3, {
      id: 'b4_containment_pc',
      roomId: 'b4_containment_loading',
      floor: 'F2',
      name: 'Crystal Containment Loading Crane',
      prompt: '[E] Verify Containment Seals & Bay Manifest',
      clue: 'Certifies lead-lined crystal canisters for safe transport to Outpost 7.',
      kind: 'containment',
      unlockDocId: 'doc_b4_manifest',
    });
    pushSt('orion9_service_bay', -2.4, ORION9_F2_TOP, -3.3, {
      id: 'loot_b4_parts',
      roomId: 'b4_parts_storage',
      floor: 'F2',
      name: 'Spare Parts Inventory Rack',
      prompt: '[E] Collect Vehicle Spare Parts',
      clue: 'Replacement seals, alloy fasteners, and electronic relays.',
      kind: 'loot',
      rewardItems: [{ id: 'metal_scrap', count: 3 }, { id: 'electronic_parts', count: 2 }, { id: 'nails_bolts', count: 6 }],
      rewardXp: 45,
    });
    pushSt('orion9_service_bay', -2.2, ORION9_F2_TOP, 3.2, {
      id: 'b4_fuel_pc',
      roomId: 'b4_fuel_battery',
      floor: 'F2',
      name: 'Fuel & High-Voltage Battery Bank',
      prompt: '[E] Recharge Headlamp & Fleet Batteries',
      clue: 'Recharges flashlight power cells to 100% and tops off ORION-9 vehicle batteries.',
      kind: 'fuel',
    });
    pushSt('orion9_service_bay', 3.0, ORION9_F2_TOP, 2.4, {
      id: 'b4_control_pc',
      roomId: 'b4_control_terminal',
      floor: 'F2',
      name: 'Master Vehicle Control Terminal',
      prompt: '[E] Open Vehicle Bay Dispatch & Shutter Control',
      clue: 'Master control console for Bay Shutters 01–03, repairs, fuel, and deployment.',
      kind: 'vehicle_control',
      tab: 'vehicles',
    });
  }

  /** Preserves exact 3 Specialized ORION-9 Recovery Trucks + 1 Boss Command SUV */
  private spawnVehicles() {
    const truckDark = this.mat(0x1f2428, 0.45, 0.6);
    const hazmatOrange = this.mat(0xd97706, 0.4, 0.45, 0x3b1800);
    const bossSlate = this.mat(0x0f172a, 0.32, 0.72);
    const goldTrim = this.mat(0xfbbf24, 0.3, 0.85, 0x451a03);
    const glass = this.mat(0x7dd3fc, 0.15, 0.3);
    const tire = this.mat(0x111315, 0.9, 0.05);
    const tireGeo = this.trackGeo(new THREE.CylinderGeometry(0.55, 0.55, 0.34, 12));

    const truckSpecs = [
      { id: 'orion_truck_1', label: 'ORION-9 Recovery Truck 01 (Team Alpha)', x: 6, z: 6 },
      { id: 'orion_truck_2', label: 'ORION-9 Containment Truck 02 (Team Beta)', x: 13.5, z: 6 },
      { id: 'orion_truck_3', label: 'ORION-9 Tactical Truck 03 (Team Gamma)', x: 21, z: 6 },
    ];

    for (const spec of truckSpecs) {
      const vg = new THREE.Group();
      vg.name = spec.id;
      vg.position.set(spec.x, 0, spec.z);
      this.root.add(vg);

      this.box(vg, 0, 0.95, 0, 2.5, 0.85, 6.2, truckDark);
      this.box(vg, 0, 2.05, 1.85, 2.35, 1.35, 2.1, truckDark);
      this.box(vg, 0, 2.15, -1.15, 2.45, 1.65, 3.6, hazmatOrange);
      this.box(vg, 0, 2.25, 2.92, 2.0, 0.65, 0.1, glass);
      this.box(vg, 0, 2.85, 1.85, 1.4, 0.18, 0.4, this.truckBeaconMat);

      for (const wx of [-1.2, 1.2]) {
        for (const wz of [-2.0, 0, 2.0]) {
          const w = new THREE.Mesh(tireGeo, tire);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.55, wz);
          vg.add(w);
        }
      }
      this.vehicleGroups.push(vg);

      this.stations.push({
        id: spec.id,
        buildingId: 'orion9_service_bay',
        roomId: 'b4_bay_1',
        floor: 'F1',
        name: spec.label,
        prompt: `[E] Inspect ${spec.label}`,
        position: new THREE.Vector3(this.centerX + spec.x, this.groundY + 1.0, this.centerZ + spec.z + 3.6),
        clue: `${spec.label} outfitted with lead-lined Crystal containment canisters & hazmat life support.`,
        kind: 'vehicle',
        tab: 'vehicles',
        targetId: spec.id,
      });
    }

    // 1 Separate Boss Command SUV
    const suv = new THREE.Group();
    suv.name = 'orion_boss_suv';
    suv.position.set(-2, 0, 11);
    this.root.add(suv);
    this.box(suv, 0, 0.88, 0, 2.2, 0.85, 4.9, bossSlate);
    this.box(suv, 0, 1.65, -0.35, 2.05, 0.78, 2.75, bossSlate);
    this.box(suv, 0, 1.68, 1.05, 1.85, 0.55, 0.1, glass);
    this.box(suv, 0, 1.32, 0, 2.26, 0.12, 4.95, goldTrim);
    for (const wx of [-1.05, 1.05]) {
      for (const wz of [-1.55, 1.55]) {
        const w = new THREE.Mesh(tireGeo, tire);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.52, wz);
        suv.add(w);
      }
    }
    this.vehicleGroups.push(suv);
    this.stations.push({
      id: 'orion_boss_suv',
      buildingId: 'orion9_service_bay',
      roomId: 'b4_inspection',
      floor: 'F1',
      name: 'Commander Vance Boss Command SUV',
      prompt: '[E] Inspect ORION-9 Boss Command SUV',
      position: new THREE.Vector3(this.centerX - 2, this.groundY + 1.0, this.centerZ + 14.0),
      clue: 'Armored command vehicle reserved for Commander Kaelen Vance—encrypted orbital radar link active.',
      kind: 'vehicle',
      tab: 'vehicles',
      targetId: 'orion_boss_suv',
    });
  }

  /** Preserves ALL 12 ORION-9 Specialists (Alpha, Beta, Gamma × 4) + 1 Boss (Commander Kaelen Vance), patrolling assigned interior rooms & yards */
  private spawnSpecialistsAndBoss() {
    const specs: Array<{
      id: string;
      name: string;
      team: Orion9Specialist['team'];
      role: string;
      suit: number;
      pants: number;
      dialogue: string;
      roomId: string;
      waypoints: Array<{ x: number; y: number; z: number }>;
      isBoss?: boolean;
    }> = [
      // 1 Separate Boss (Building 1 F2 Tactical / Briefing Zone, also accessible via dialogue)
      {
        id: 'orion_boss_vance',
        name: 'Commander Kaelen Vance',
        team: 'Command',
        role: 'ORION-9 Expedition Director (Boss)',
        suit: 0x0f172a,
        pants: 0x1e293b,
        isBoss: true,
        roomId: 'b1_tactical',
        waypoints: [
          { x: -16.8, y: ORION9_F2_TOP, z: -14.2 },
          { x: -13.2, y: ORION9_F2_TOP, z: -14.2 },
        ],
        dialogue: 'All 3 teams and 3 trucks roll out on your signal. Bring Crystals 1–5 to Outpost 7—and keep Crystal 6 anchored inside Aurelion.',
      },
      // Team Alpha (4 Specialists)
      {
        id: 'alpha_1',
        name: 'Dr. Aris Thorne',
        team: 'Alpha',
        role: 'Team Alpha Lead',
        suit: 0xd97706,
        pants: 0x292524,
        roomId: 'b1_briefing_hall',
        waypoints: [
          { x: -17.5, y: ORION9_F1_TOP, z: -12.3 },
          { x: -13.5, y: ORION9_F1_TOP, z: -12.3 },
        ],
        dialogue: 'Team Alpha respirators sealed. Ready to extract Crystal 1 at Sector 4 Crater.',
      },
      {
        id: 'alpha_2',
        name: 'Spec. Maya Lin',
        team: 'Alpha',
        role: 'Field Spectroscopist',
        suit: 0xd97706,
        pants: 0x292524,
        roomId: 'b3_telemetry_lab',
        waypoints: [
          { x: 11.5, y: ORION9_F2_TOP, z: -13.4 },
          { x: 15.2, y: ORION9_F2_TOP, z: -13.4 },
        ],
        dialogue: 'Atmospheric spores spike near unshielded shards—Building 3 spectral lab confirms Aurelion Crystal 6 keeps C1–C5 in harmonic lock.',
      },
      {
        id: 'alpha_3',
        name: 'Spec. Devon Brooks',
        team: 'Alpha',
        role: 'Heavy Winch Operator',
        suit: 0xd97706,
        pants: 0x292524,
        roomId: 'b4_bay_1',
        waypoints: [
          { x: -12.5, y: ORION9_F1_TOP, z: 2.9 },
          { x: -8.8, y: 0.16, z: 2.9 },
        ],
        dialogue: 'Truck 01 containment hoist tested to 4 tons inside Bay 01.',
      },
      {
        id: 'alpha_4',
        name: 'Spec. Nadia Kors',
        team: 'Alpha',
        role: 'Hazmat Medic',
        suit: 0xd97706,
        pants: 0x292524,
        roomId: 'b2_medical',
        waypoints: [
          { x: 2.3, y: ORION9_F2_TOP, z: -9.2 },
          { x: 2.3, y: ORION9_F2_TOP, z: -10.4 },
        ],
        dialogue: 'If anyone hits the 60-second bio-stun threshold, our Building 2 F2 medical bay antivirals buy extra seconds.',
      },
      // Team Beta (4 Specialists)
      {
        id: 'beta_1',
        name: 'Dr. Priya Nair',
        team: 'Beta',
        role: 'Team Beta Lead',
        suit: 0x0891b2,
        pants: 0x1e293b,
        roomId: 'b4_containment_loading',
        waypoints: [
          { x: -14.8, y: ORION9_F2_TOP, z: 4.9 },
          { x: -11.0, y: ORION9_F2_TOP, z: 4.9 },
        ],
        dialogue: 'Team Beta oversees the F2 overhead containment gantry—preparing cryogenic crystal sleeves for transport to Outpost 7.',
      },
      {
        id: 'beta_2',
        name: 'Spec. Tomas Novak',
        team: 'Beta',
        role: 'Cryo Valve Tech',
        suit: 0x0891b2,
        pants: 0x1e293b,
        roomId: 'b4_bay_2',
        waypoints: [
          { x: -12.5, y: ORION9_F1_TOP, z: 6.0 },
          { x: -8.6, y: 0.16, z: 6.0 },
        ],
        dialogue: 'Chamber 1–5 seals at the Crystal Research Facility match our Bay 02 Truck 02 canister couplings.',
      },
      {
        id: 'beta_3',
        name: 'Spec. Hannah Cole',
        team: 'Beta',
        role: 'Telemetry Specialist',
        suit: 0x0891b2,
        pants: 0x1e293b,
        roomId: 'b3_comms_ctrl',
        waypoints: [
          { x: 11.2, y: ORION9_F1_TOP, z: -9.0 },
          { x: 14.8, y: ORION9_F1_TOP, z: -9.0 },
        ],
        dialogue: 'All 5 field crystal beacons and Building 3 F2 monitors are locked on our Comms array.',
      },
      {
        id: 'beta_4',
        name: 'Spec. Isaac Reid',
        team: 'Beta',
        role: 'Decon Engineer',
        suit: 0x0891b2,
        pants: 0x1e293b,
        roomId: 'b2_showers',
        waypoints: [
          { x: 0.0, y: ORION9_F1_TOP, z: -12.2 },
          { x: 0.0, y: ORION9_F1_TOP, z: -14.3 },
        ],
        dialogue: 'Pass through our Building 2 airlock and UV showers anytime after Crater perimeter sweeps.',
      },
      // Team Gamma (4 Specialists)
      {
        id: 'gamma_1',
        name: 'Capt. Mateo Reyes',
        team: 'Gamma',
        role: 'Team Gamma Tactical Lead',
        suit: 0x4b5563,
        pants: 0x1f2937,
        roomId: 'b1_reception',
        waypoints: [
          { x: -17.5, y: ORION9_F1_TOP, z: -9.3 },
          { x: -14.2, y: ORION9_F1_TOP, z: -9.3 },
        ],
        dialogue: 'Team Gamma runs armed convoy security alongside Truck 03. Check the Reception desk for clearance access.',
      },
      {
        id: 'gamma_2',
        name: 'Spec. Omar Hassan',
        team: 'Gamma',
        role: 'Recon Marksman',
        suit: 0x4b5563,
        pants: 0x1f2937,
        roomId: 'Expedition Staging Yard',
        waypoints: [
          { x: 3.0, y: 0.16, z: 0.5 },
          { x: 18.0, y: 0.16, z: 0.5 },
        ],
        dialogue: 'Feral packs swarm toward sirens—keep perimeter sightlines clear along the convoy yard.',
      },
      {
        id: 'gamma_3',
        name: 'Spec. Claire Bennett',
        team: 'Gamma',
        role: 'Drone Spotter',
        suit: 0x4b5563,
        pants: 0x1f2937,
        roomId: 'b3_radar_ctrl',
        waypoints: [
          { x: 15.5, y: ORION9_F1_TOP, z: -13.3 },
          { x: 17.6, y: ORION9_F1_TOP, z: -13.3 },
        ],
        dialogue: 'Monitoring rooftop radar sweeps—scanning highway trenches and industrial quarries ahead of the convoy.',
      },
      {
        id: 'gamma_4',
        name: 'Spec. Viktor Sato',
        team: 'Gamma',
        role: 'Ordnance Tech',
        suit: 0x4b5563,
        pants: 0x1f2937,
        roomId: 'b4_workshop',
        waypoints: [
          { x: -18.5, y: ORION9_F1_TOP, z: 8.5 },
          { x: -17.2, y: ORION9_F1_TOP, z: 7.4 },
        ],
        dialogue: 'Suppression rounds loaded in the Mechanical Workshop. We hold the yard while Alpha & Beta seal shards.',
      },
    ];

    const visorGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.12));
    const packGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 0.44, 0.18));
    const visorMat = this.mat(0x22d3ee, 0.15, 0.4, 0x0ea5e9);
    const bossVisorMat = this.mat(0xfbbf24, 0.15, 0.5, 0xb45309);
    const badgeMat = this.mat(0xffffff, 0.4, 0.6, 0x38bdf8);

    for (const s of specs) {
      const built = buildRealisticHumanoid({
        facing: '+Z',
        skinColor: 0xd8a882,
        shirtColor: s.suit,
        pantsColor: s.pants,
        hairColor: s.isBoss ? 0x2c2c34 : 0x1e1e22,
        fabricStyle: 'uniform',
      });
      const grp = built.group;
      if (s.isBoss) {
        grp.scale.setScalar(1.07);
      }
      const p0 = s.waypoints[0];
      grp.name = `ORION9_${s.id}`;
      grp.position.set(p0.x, p0.y, p0.z);

      // Contamination Respirator Visor, Oxygen Pack & Shoulder Insignia (articulated with head/spine)
      const visor = new THREE.Mesh(visorGeo, s.isBoss ? bossVisorMat : visorMat);
      visor.position.set(0, -0.02, 0.115);
      built.headMesh.add(visor);

      const pack = new THREE.Mesh(packGeo, s.isBoss ? bossVisorMat : visorMat);
      pack.position.set(0, 0.28, -0.185);
      built.spine.add(pack);

      const insignia = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.1, 0.1, 0.04)), badgeMat);
      insignia.position.set(0.21, 0.41, 0.04);
      built.spine.add(insignia);

      this.root.add(grp);

      this.specialists.push({
        id: s.id,
        name: s.name,
        team: s.team,
        role: s.role,
        suitColor: s.suit,
        isBoss: s.isBoss,
        mesh: grp,
        position: new THREE.Vector3(this.centerX + p0.x, this.groundY + p0.y, this.centerZ + p0.z),
        dialogue: s.dialogue,
        roomId: s.roomId,
        gaitBones: extractHumanRigBones(grp, '+Z'),
        waypoints: s.waypoints,
        wpIdx: 1 % s.waypoints.length,
        pauseTimer: 0.6,
        walkPhase: Math.random() * Math.PI * 2,
      });
    }
  }

  private registerStructuralColliders() {
    const phys = UnifiedPhysicsManager.getInstance();
    if (!phys) return;
    const ox = this.centerX;
    const oy = this.groundY;
    const oz = this.centerZ;

    // Purge any legacy solid whole-building colliders if present
    ['orion9_bld_briefing', 'orion9_bld_decon', 'orion9_bld_comms', 'orion9_bld_bay'].forEach((id) =>
      phys.unregisterCollider(id)
    );

    // Compound Perimeter Walls (South gate open)
    phys.registerBoxCollider('orion9_wall_n', 'wall', [ox, oy + 1.5, oz - 20.5], 54, 3.0, 0.6);
    phys.registerBoxCollider('orion9_wall_w', 'wall', [ox - 26.7, oy + 1.5, oz], 0.6, 3.0, 41);
    phys.registerBoxCollider('orion9_wall_e', 'wall', [ox + 26.7, oy + 1.5, oz], 0.6, 3.0, 41);
    phys.registerBoxCollider('orion9_wall_sw', 'wall', [ox - 17.5, oy + 1.5, oz + 20.5], 19, 3.0, 0.6);
    phys.registerBoxCollider('orion9_wall_se', 'wall', [ox + 17.5, oy + 1.5, oz + 20.5], 19, 3.0, 0.6);

    // Every Segmented Building Exterior Wall & Interior Room Partition Wall
    for (const c of this.pendingWallColliders) {
      phys.registerBoxCollider(c.id, 'wall', [c.wx, c.wy, c.wz], c.sx, c.sy, c.sz);
    }

    // Functional Doors Registered as 'door' Colliders
    for (const d of this.doors) {
      const b = ORION9_BUILDINGS.find((x) => x.id === d.buildingId)!;
      const sx = d.orientation === 'x' ? d.width : 0.18;
      const sz = d.orientation === 'x' ? 0.18 : d.width;
      phys.registerBoxCollider(
        d.colliderId,
        'door',
        [ox + b.localX + d.baseLocalPos.x, oy + d.baseLocalPos.y, oz + b.localZ + d.baseLocalPos.z],
        sx,
        d.height,
        sz,
        0,
        d.isOpen
      );
    }

    // 4 Preserved Vehicle Colliders (Truck 01..03 + Boss Command SUV)
    phys.registerBoxCollider('orion9_veh_truck1', 'prop', [ox + 6, oy + 1.4, oz + 6], 2.55, 2.8, 6.25);
    phys.registerBoxCollider('orion9_veh_truck2', 'prop', [ox + 13.5, oy + 1.4, oz + 6], 2.55, 2.8, 6.25);
    phys.registerBoxCollider('orion9_veh_truck3', 'prop', [ox + 21, oy + 1.4, oz + 6], 2.55, 2.8, 6.25);
    phys.registerBoxCollider('orion9_veh_boss_suv', 'prop', [ox - 2, oy + 1.1, oz + 11], 2.25, 2.2, 4.95);
  }

  /** Authoritative floor elevation for Player & NPCs (F1 slab, continuous stairwell ramp, F2 slab, roof deck) */
  public getFloorElevationAt(wx: number, wy: number, wz: number): number | null {
    const lx = wx - this.centerX;
    const lz = wz - this.centerZ;
    if (Math.abs(lx) > 29 || Math.abs(lz) > 23) return null;

    const relY = wy - this.groundY;
    for (const b of ORION9_BUILDINGS) {
      const bx = lx - b.localX;
      const bz = lz - b.localZ;
      const hw = b.width * 0.5;
      const hd = b.depth * 0.5;
      if (Math.abs(bx) > hw + 0.18 || Math.abs(bz) > hd + 0.18) continue;

      const sw = b.stairwell;
      const inStairColumn = bx >= sw.xMin - 0.12 && bx <= sw.xMax + 0.12;
      const inStairRun = bz >= sw.zEnd - 0.15 && bz <= sw.zStart + 0.15;

      // Handle staircase transitions cleanly (note: South-East Vault/Medical/Server slab sits at bz >= seSlabZMin on F2)
      if (inStairColumn && inStairRun) {
        if (bz >= sw.seSlabZMin && relY >= ORION9_F2_TOP - 0.85) {
          return this.groundY + ORION9_F2_TOP;
        }
        const t = THREE.MathUtils.clamp((bz - sw.zStart) / (sw.zEnd - sw.zStart), 0, 1);
        return this.groundY + ORION9_F1_TOP + t * (ORION9_F2_TOP - ORION9_F1_TOP);
      }

      if (relY >= ORION9_ROOF_TOP - 0.65) {
        return this.groundY + ORION9_ROOF_TOP;
      }
      if (relY >= ORION9_F2_TOP - 0.85) {
        return this.groundY + ORION9_F2_TOP;
      }
      if (Math.abs(bx) <= hw && Math.abs(bz) <= hd) {
        return this.groundY + ORION9_F1_TOP;
      }
      // Door entry apron ramp
      return this.groundY + 0.16;
    }

    // Open Compound Pad
    if (Math.abs(lx) <= 27 && Math.abs(lz) <= 21) {
      return this.groundY + 0.16;
    }
    return null;
  }

  /** Third-person camera containment inside ORION-9 rooms */
  public getInteriorEnvelopeAt(wx: number, wy: number, wz: number): InteriorEnvelope | null {
    const lx = wx - this.centerX;
    const lz = wz - this.centerZ;
    const relY = wy - this.groundY;
    for (const b of ORION9_BUILDINGS) {
      const bx = lx - b.localX;
      const bz = lz - b.localZ;
      const hw = b.width * 0.5 - 0.28;
      const hd = b.depth * 0.5 - 0.28;
      if (Math.abs(bx) > hw || Math.abs(bz) > hd) continue;
      if (relY >= ORION9_ROOF_BOTTOM - 0.1) return null;

      const isF2 = relY >= ORION9_F2_TOP - 0.55;
      const sw = b.stairwell;
      const inStairwell =
        bx >= sw.xMin - 0.25 && bx <= sw.xMax + 0.25 && bz >= sw.voidZMin - 0.3 && bz <= sw.voidZMax + 0.3;

      return {
        buildingId: b.id,
        floor: isF2 ? 'F2' : 'F1',
        bounds: {
          minX: this.centerX + b.localX - hw,
          maxX: this.centerX + b.localX + hw,
          minZ: this.centerZ + b.localZ - hd,
          maxZ: this.centerZ + b.localZ + hd,
        },
        floorY: this.groundY + (isF2 ? ORION9_F2_TOP : ORION9_F1_TOP),
        ceilingY: this.groundY + (isF2 ? ORION9_ROOF_BOTTOM : ORION9_F2_TOP - 0.24),
        inStairwell,
      };
    }
    return null;
  }

  public getRoomAt(wx: number, wy: number, wz: number): Orion9RoomSpec | null {
    const lx = wx - this.centerX;
    const lz = wz - this.centerZ;
    const relY = wy - this.groundY;
    if (relY >= ORION9_ROOF_BOTTOM - 0.15) return null;
    const floor: Orion9FloorId = relY >= ORION9_F2_TOP - 0.75 ? 'F2' : 'F1';

    for (const b of ORION9_BUILDINGS) {
      const bx = lx - b.localX;
      const bz = lz - b.localZ;
      if (Math.abs(bx) > b.width * 0.5 || Math.abs(bz) > b.depth * 0.5) continue;

      for (const rm of ORION9_ROOMS) {
        if (rm.buildingId !== b.id || rm.floor !== floor) continue;
        if (bx >= rm.xMin && bx <= rm.xMax && bz >= rm.zMin && bz <= rm.zMax) {
          return rm;
        }
      }
    }
    return null;
  }

  public getDiscoveredRoomIds(): string[] {
    return Array.from(this.discoveredRooms);
  }

  public getDoors(): Orion9DoorState[] {
    return this.doors.map(({ id, buildingId, floor, label, kind, isOpen, isLocked, requiredKeycard }) => ({
      id,
      buildingId,
      floor,
      label,
      kind,
      isOpen,
      isLocked,
      requiredKeycard,
    }));
  }

  public toggleDoor(doorId: string, engine?: any): boolean {
    const door = this.doors.find((d) => d.id === doorId);
    if (!door) return false;

    if (door.isLocked) {
      const req = door.requiredKeycard;
      if (req && this.facilityKeycards.has(req)) {
        door.isLocked = false;
        door.isOpen = true;
        this.applyDoorVisualAndPhysics(door);
        soundEngine.playUIClick();
        engine?.callbacks?.onInteractionPrompt?.(`[ORION-9] Unlocked ${door.label} with clearance keycard.`);
        this.evaluateObjectives(engine);
        return true;
      }
      const keyLocation =
        req === 'orion9_security'
          ? 'Reception Desk (Building 1 F1)'
          : req === 'orion9_command'
            ? "Commander Vance's Desk (Building 1 F2)"
            : req === 'orion9_server'
              ? 'Emergency Comms Room (Building 3 F1)'
              : 'ORION-9 Security Console';
      engine?.callbacks?.onInteractionPrompt?.(`[LOCKED] ${door.label} — Collect keycard at ${keyLocation} or unlock via ORION-9 Terminal.`);
      return false;
    }

    door.isOpen = !door.isOpen;
    // Functional Airlock Positive-Pressure Interlock (Building 2)
    if (door.isOpen && (door.id === 'door_b2_outer' || door.id === 'door_b2_inner')) {
      const siblingId = door.id === 'door_b2_outer' ? 'door_b2_inner' : 'door_b2_outer';
      const sibling = this.doors.find((d) => d.id === siblingId);
      if (sibling && sibling.isOpen) {
        sibling.isOpen = false;
        this.applyDoorVisualAndPhysics(sibling);
      }
      this.deconPulseTimer = Math.max(this.deconPulseTimer, 3.5);
      this.activatedSystems.add('decon_airlock_cycled');
    }

    this.applyDoorVisualAndPhysics(door);
    soundEngine.playUIClick();
    engine?.callbacks?.onInteractionPrompt?.(
      door.id === 'door_b2_outer' || door.id === 'door_b2_inner'
        ? `[ORION-9 AIRLOCK] ${door.label}: ${door.isOpen ? 'OPEN (Opposite Hatch Interlocked)' : 'SEALED'}`
        : `[ORION-9] ${door.label}: ${door.isOpen ? 'OPEN' : 'CLOSED'}`
    );
    this.evaluateObjectives(engine);
    return true;
  }

  public unlockDoor(doorId: string, bypass = false, engine?: any): boolean {
    const door = this.doors.find((d) => d.id === doorId);
    if (!door) return false;
    if (!bypass && door.requiredKeycard && !this.facilityKeycards.has(door.requiredKeycard)) {
      return false;
    }
    door.isLocked = false;
    door.isOpen = true;
    this.applyDoorVisualAndPhysics(door);
    soundEngine.playUIClick();
    this.evaluateObjectives(engine);
    return true;
  }

  private applyDoorVisualAndPhysics(door: DoorRuntime) {
    const phys = UnifiedPhysicsManager.getInstance();
    phys?.setDoorOpenState(door.colliderId, door.isOpen);
    const col = door.isLocked ? 0xef4444 : door.isOpen ? 0x10b981 : 0xf59e0b;
    door.stripMat.color.setHex(col);
    door.stripMat.emissive.setHex(col);
  }

  public setExpeditionState(
    state: 'standby' | 'cordon' | 'active',
    crystalFlags?: {
      c1?: boolean;
      c2?: boolean;
      c3?: boolean;
      c4?: boolean;
      c5?: boolean;
      c6_at_aurelion?: boolean;
      c6_analyzed?: boolean;
      c6_frequency_locked?: boolean;
    }
  ) {
    this.expeditionState = state;
    if (crystalFlags) {
      this.crystalFlags.c1 = Boolean(crystalFlags.c1);
      this.crystalFlags.c2 = Boolean(crystalFlags.c2);
      this.crystalFlags.c3 = Boolean(crystalFlags.c3);
      this.crystalFlags.c4 = Boolean(crystalFlags.c4);
      this.crystalFlags.c5 = Boolean(crystalFlags.c5);
      this.crystalFlags.c6_at_aurelion = crystalFlags.c6_at_aurelion ?? true;
      this.crystalFlags.c6_analyzed = Boolean(crystalFlags.c6_analyzed);
      this.crystalFlags.c6_frequency_locked = Boolean(crystalFlags.c6_frequency_locked);
    }

    const states = [this.crystalFlags.c1, this.crystalFlags.c2, this.crystalFlags.c3, this.crystalFlags.c4, this.crystalFlags.c5];
    this.crystalBeaconMats.forEach((m, idx) => {
      const active = Boolean(states[idx]);
      m.color.setHex(active ? 0x22d3ee : 0x334155);
      m.emissive.setHex(active ? 0x06b6d4 : 0x0f172a);
      m.emissiveIntensity = active ? 1.8 : 0.2;
    });
    this.labCrystalMonitorMats.forEach((m, idx) => {
      const active = Boolean(states[idx]);
      m.color.setHex(active ? 0x22d3ee : 0x334155);
      m.emissive.setHex(active ? 0x06b6d4 : 0x0f172a);
      m.emissiveIntensity = active ? 1.3 : 0.25;
    });
  }

  public update(playerPos: THREE.Vector3, delta = 0.016, engine?: any) {
    const distSq =
      (playerPos.x - this.centerX) * (playerPos.x - this.centerX) +
      (playerPos.z - this.centerZ) * (playerPos.z - this.centerZ);
    this.root.visible = distSq < 260 * 260;
    if (!this.root.visible) {
      if (this.interiorsLoaded && distSq > INTERIOR_UNLOAD_DIST_SQ) {
        this.unloadInteriorDetails();
      }
      return;
    }

    // Hysteresis Interior Prop Streaming (mobile VRAM safe)
    if (!this.interiorsLoaded && distSq <= INTERIOR_LOAD_DIST_SQ) {
      this.loadInteriorDetails();
    } else if (this.interiorsLoaded && distSq >= INTERIOR_UNLOAD_DIST_SQ) {
      this.unloadInteriorDetails();
    }

    // Dynamic lighting budget (only illuminate nearest building interior lights)
    for (const pt of this.interiorPointLights) {
      pt.getWorldPosition(this._lightWorldPos);
      const near = this._lightWorldPos.distanceToSquared(playerPos) < 26 * 26;
      pt.intensity = near ? 1.45 : 0.0;
    }

    this.animTimer += delta;
    const radarRate = this.radarOverclocked ? 2.4 : this.expeditionState === 'active' ? 1.15 : 0.35;
    this.radarDishGroup.rotation.y += delta * radarRate;
    this.truckBeaconMat.emissiveIntensity =
      this.expeditionState === 'active' || this.activatedSystems.has('fleet_dispatch')
        ? 1.0 + Math.sin(this.animTimer * 7.5) * 0.8
        : 0.25;

    // Smooth animated Door Slides & Roll-Up Bay Shutters
    for (const d of this.doors) {
      const target = d.isOpen ? 1 : 0;
      if (Math.abs(d.openFraction - target) > 0.005) {
        d.openFraction = THREE.MathUtils.damp(d.openFraction, target, 10, delta);
      } else {
        d.openFraction = target;
      }
      if (d.kind === 'shutter') {
        const sy = Math.max(0.14, 1 - d.openFraction * 0.86);
        d.panelMesh.scale.y = sy;
        d.panelMesh.position.y = d.baseLocalPos.y + d.height * 0.5 * (1 - sy);
      } else {
        const slideOffset = d.openFraction * (d.width * 0.9);
        if (d.orientation === 'x') {
          d.panelMesh.position.x = d.baseLocalPos.x + slideOffset;
        } else {
          d.panelMesh.position.z = d.baseLocalPos.z + slideOffset;
        }
      }
    }

    if (this.deconPulseTimer > 0) {
      this.deconPulseTimer = Math.max(0, this.deconPulseTimer - delta);
      this.deconChamberMat.emissiveIntensity = 1.6 + Math.sin(this.animTimer * 14.0) * 0.7;
      this.deconMistMat.opacity = 0.36 + Math.sin(this.animTimer * 10.0) * 0.14;
    } else {
      this.deconChamberMat.emissiveIntensity = 0.35;
      this.deconMistMat.opacity = 0.12;
    }

    // Room Discovery Tracking
    const currentRoom = this.getRoomAt(playerPos.x, playerPos.y, playerPos.z);
    if (currentRoom) {
      const newlyDiscovered = !this.discoveredRooms.has(currentRoom.id);
      if (newlyDiscovered) {
        this.discoveredRooms.add(currentRoom.id);
        this.evaluateObjectives(engine);
        engine?.callbacks?.onInteractionPrompt?.(`[ORION-9 DISCOVERED] ${currentRoom.name} (${currentRoom.floor})`);
      } else if (this.lastKnownRoomId !== currentRoom.id) {
        engine?.callbacks?.onInteractionPrompt?.(`[ORION-9 · ${currentRoom.floor}] ${currentRoom.name}`);
      }
      this.lastKnownRoomId = currentRoom.id;
    } else {
      this.lastKnownRoomId = null;
    }

    // Specialist & Boss Room Patrol Navigation
    for (const sp of this.specialists) {
      if (sp.waypoints.length < 2) continue;
      if (sp.pauseTimer > 0) {
        sp.pauseTimer -= delta;
        if (sp.gaitBones) {
          updateHumanGaitPose(
            sp.gaitBones,
            { speed: 0, walkSpeed: 1.5, runSpeed: 3.0, stridePhase: sp.walkPhase, idlePhase: this.animTimer * 2.0, isGrounded: true, isCrouching: false, isSwimming: false, isSleeping: false },
            delta
          );
        }
        continue;
      }
      const target = sp.waypoints[sp.wpIdx];
      const curLocalX = sp.mesh.position.x;
      const curLocalZ = sp.mesh.position.z;
      const dx = target.x - curLocalX;
      const dz = target.z - curLocalZ;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.15) {
        sp.wpIdx = (sp.wpIdx + 1) % sp.waypoints.length;
        sp.pauseTimer = 3.2;
        continue;
      }
      const speed = 1.25;
      const step = Math.min(dist, speed * delta);
      sp.mesh.position.x += (dx / dist) * step;
      sp.mesh.position.z += (dz / dist) * step;
      sp.mesh.position.y = THREE.MathUtils.damp(sp.mesh.position.y, target.y, 12, delta);
      const yaw = Math.atan2(dx, dz);
      sp.mesh.rotation.y = yaw;
      sp.position.set(this.centerX + sp.mesh.position.x, this.groundY + sp.mesh.position.y, this.centerZ + sp.mesh.position.z);
      sp.walkPhase += delta * 4.5;

      if (sp.gaitBones) {
        updateHumanGaitPose(
          sp.gaitBones,
          { speed, walkSpeed: 1.5, runSpeed: 3.0, stridePhase: sp.walkPhase, idlePhase: this.animTimer * 2.0, isGrounded: true, isCrouching: false, isSwimming: false, isSleeping: false },
          delta
        );
      }
    }
  }

  private resolveClosestInteractable(
    playerPos: THREE.Vector3
  ):
    | { kind: 'door'; door: DoorRuntime; dist: number }
    | { kind: 'specialist'; sp: Orion9Specialist; dist: number }
    | { kind: 'station'; st: Orion9Station; dist: number }
    | null {
    let best:
      | { kind: 'door'; door: DoorRuntime; dist: number }
      | { kind: 'specialist'; sp: Orion9Specialist; dist: number }
      | { kind: 'station'; st: Orion9Station; dist: number }
      | null = null;

    // 1. Functional Doors & Bay Shutters (floor-aware)
    for (const d of this.doors) {
      if (Math.abs(playerPos.y - d.triggerPos.y) >= 2.2) continue;
      const dist = Math.hypot(playerPos.x - d.triggerPos.x, playerPos.z - d.triggerPos.z);
      if (dist < 2.15 && (!best || dist < best.dist)) {
        best = { kind: 'door', door: d, dist };
      }
    }

    // 2. Personnel (floor-aware)
    for (const sp of this.specialists) {
      if (Math.abs(playerPos.y - (sp.position.y + 1.0)) >= 2.2) continue;
      const dist = Math.hypot(playerPos.x - sp.position.x, playerPos.z - sp.position.z);
      if (dist < 2.45 && (!best || dist < best.dist)) {
        best = { kind: 'specialist', sp, dist };
      }
    }

    // 3. Interactive Equipment, Computers, Keycards, Loot, Telemetry & Vehicles
    for (const st of this.stations) {
      if (st.kind === 'loot' && this.collectedItems.has(st.id)) continue;
      if (Math.abs(playerPos.y - (st.position.y + 0.8)) >= 2.1) continue;
      const distLimit = st.kind === 'vehicle' ? 3.5 : 2.35;
      const dist = Math.hypot(playerPos.x - st.position.x, playerPos.z - st.position.z);
      if (dist < distLimit && (!best || dist <= best.dist)) {
        best = { kind: 'station', st, dist };
      }
    }

    return best;
  }

  public getInteractionPrompt(playerPos: THREE.Vector3): string | null {
    if (!this.root.visible) return null;
    const hit = this.resolveClosestInteractable(playerPos);
    if (!hit) return null;

    if (hit.kind === 'door') {
      const d = hit.door;
      if (d.isLocked) {
        const hasKey = d.requiredKeycard && this.facilityKeycards.has(d.requiredKeycard);
        return hasKey
          ? `[E] Unlock & Open ${d.label} (Keycard Ready)`
          : `[E] ${d.label} (LOCKED — Keycard Needed)`;
      }
      return `[E] ${d.isOpen ? 'Close' : 'Open'} ${d.label}`;
    }

    if (hit.kind === 'specialist') {
      const sp = hit.sp;
      return `[E] Speak with ${sp.name} (${sp.isBoss ? 'BOSS · ORION-9' : `Team ${sp.team} · ${sp.role}`})`;
    }

    return hit.st.prompt;
  }

  public handleInteract(playerPos: THREE.Vector3, engine: any): boolean {
    if (!this.root.visible) return false;
    const hit = this.resolveClosestInteractable(playerPos);
    if (!hit) return false;

    if (hit.kind === 'door') {
      return this.toggleDoor(hit.door.id, engine);
    }

    if (hit.kind === 'specialist') {
      const sp = hit.sp;
      soundEngine.playUIClick();
      if (sp.isBoss) {
        this.activatedSystems.add('vance_briefed');
        this.discoveredDocs.add('doc_b1_vance_orders');
      }
      engine.callbacks?.onPrologueSubtitle?.({
        speaker: `${sp.name} [${sp.team}]`,
        text: sp.dialogue,
        duration: 5.0,
      });
      engine.callbacks?.onInteractionPrompt(`[ORION-9] ${sp.name}: ${sp.dialogue}`);
      engine.storylineManager?.notifyMissionInteraction(playerPos, 1);
      this.evaluateObjectives(engine);
      return true;
    }

    return this.interactWithStation(hit.st, playerPos, engine);
  }

  private interactWithStation(st: Orion9Station, playerPos: THREE.Vector3, engine: any): boolean {
    soundEngine.playUIClick();
    this.discoveredRooms.add(st.roomId);
    if (st.unlockDocId) {
      this.discoveredDocs.add(st.unlockDocId);
    }

    if (st.kind === 'loot') {
      this.collectedItems.add(st.id);
      if (st.rewardKeycard) {
        this.facilityKeycards.add(st.rewardKeycard);
      }
      st.rewardItems?.forEach((it) => engine.callbacks?.onItemCollected?.(it.id, it.count));
      if (st.rewardXp && typeof engine.addXP === 'function') {
        engine.addXP(st.rewardXp);
      } else if (st.rewardXp && engine.playerStats) {
        engine.playerStats.xp += st.rewardXp;
        engine.callbacks?.onStatsChange?.({ ...engine.playerStats });
      }
      const itemsText = (st.rewardItems ?? []).map((it) => `+${it.count} ${it.id.replace(/_/g, ' ')}`).join(', ');
      const keyText = st.rewardKeycard ? ` · Unlocked Keycard: ${st.rewardKeycard.replace(/_/g, ' ')}` : '';
      engine.callbacks?.onInteractionPrompt?.(`[ORION-9 LOOT] ${st.name}: ${itemsText}${keyText}`);
      engine.callbacks?.onPrologueSubtitle?.({
        speaker: `ORION-9 · ${st.name}`,
        text: `${st.clue} (${itemsText}${keyText})`,
        duration: 4.5,
      });
      engine.storylineManager?.notifyMissionInteraction(playerPos, 1);
      this.evaluateObjectives(engine);
      return true;
    }

    // Trigger physical system effects or open Terminal UI
    let openTab: Orion9TerminalTab | null = st.tab ?? null;
    if (st.kind === 'decon_airlock') {
      this.executeAction('cycle_airlock', undefined, engine);
    } else if (st.kind === 'decon_shower') {
      this.executeAction('run_decon_shower', undefined, engine);
    } else if (st.kind === 'decon_scan') {
      this.executeAction('run_bio_scan', undefined, engine);
      openTab = 'decon';
    } else if (st.kind === 'respirator') {
      this.executeAction('calibrate_respirator', undefined, engine);
    } else if (st.kind === 'oxygen') {
      this.executeAction('refill_oxygen', undefined, engine);
    } else if (st.kind === 'medical') {
      this.executeAction('medical_stabilize', undefined, engine);
    } else if (st.kind === 'radar') {
      this.executeAction('toggle_radar_overclock', undefined, engine);
    } else if (st.kind === 'telemetry_lab' || st.kind === 'crystal_monitor') {
      this.executeAction('sync_crystal_telemetry', undefined, engine);
      openTab = 'telemetry';
    } else if (st.kind === 'inspection') {
      this.executeAction('inspect_all_vehicles', undefined, engine);
      openTab = 'vehicles';
    } else if (st.kind === 'containment') {
      this.executeAction('seal_all_containment', undefined, engine);
    } else if (st.kind === 'fuel') {
      this.executeAction('recharge_fuel_battery', undefined, engine);
    } else if (st.kind === 'vehicle' && st.targetId) {
      this.executeAction('inspect_vehicle', st.targetId, engine);
      openTab = 'vehicles';
    }

    if (st.unlockDocId === 'doc_b1_vance_orders') {
      this.activatedSystems.add('vance_briefed');
    }
    if (st.id === 'b1_briefing_pc') {
      this.activatedSystems.add('briefing_reviewed');
    }

    engine.callbacks?.onPrologueSubtitle?.({
      speaker: `ORION-9 · ${st.name}`,
      text: st.clue,
      duration: 4.2,
    });
    engine.storylineManager?.notifyMissionInteraction(playerPos, 1);
    this.evaluateObjectives(engine);

    if (openTab && engine.callbacks?.onOpenOrion9Modal) {
      engine.callbacks.onOpenOrion9Modal(this.getTerminalSnapshot(st.buildingId, st.id, openTab, engine));
    } else {
      engine.callbacks?.onInteractionPrompt?.(`[ORION-9] ${st.name}: ${st.clue}`);
    }
    return true;
  }

  /** Unified functional gameplay executor used by BOTH 3D world stations AND ORION-9 Terminal UI buttons */
  public executeAction(actionId: string, payload?: string, engine?: any): boolean {
    soundEngine.playUIClick();
    const stats = engine?.playerStats;

    switch (actionId) {
      case 'toggle_door': {
        if (payload) return this.toggleDoor(payload, engine);
        return false;
      }
      case 'unlock_door_bypass': {
        if (payload) {
          this.activatedSystems.add(`bypass_${payload}`);
          return this.unlockDoor(payload, true, engine);
        }
        return false;
      }
      case 'cycle_airlock': {
        this.deconPulseTimer = 7.0;
        this.activatedSystems.add('decon_airlock_cycled');
        const outer = this.doors.find((d) => d.id === 'door_b2_outer');
        const inner = this.doors.find((d) => d.id === 'door_b2_inner');
        if (outer) {
          outer.isOpen = true;
          this.applyDoorVisualAndPhysics(outer);
        }
        if (inner) {
          inner.isOpen = true;
          this.applyDoorVisualAndPhysics(inner);
        }
        if (stats) {
          stats.radiationExposure = Math.max(0, (stats.radiationExposure ?? 0) - 35);
          engine?.callbacks?.onStatsChange?.({ ...stats });
        }
        engine?.callbacks?.onInteractionPrompt?.('[ORION-9 AIRLOCK] Positive-pressure cycle complete · UV Arch energized (-35% Radiation).');
        break;
      }
      case 'run_decon_shower': {
        this.deconPulseTimer = 6.5;
        this.activatedSystems.add('decon_showers_used');
        if (stats) {
          stats.health = Math.min(stats.maxHealth, stats.health + 25);
          stats.radiationExposure = 0;
          stats.infection = Math.max(0, (stats.infection ?? 0) - 35);
          engine?.callbacks?.onStatsChange?.({ ...stats });
        }
        engine?.callbacks?.onInteractionPrompt?.('[ORION-9 DECON] UV & Chemical wash complete (+25 HP, Radiation 0%, -35% Infection).');
        break;
      }
      case 'run_bio_scan': {
        this.activatedSystems.add('bio_scan_completed');
        const rad = Math.round(stats?.radiationExposure ?? 0);
        const inf = Math.round(stats?.infection ?? 0);
        this.lastScanStatus =
          rad === 0 && inf === 0
            ? 'Clear — Zero spore load or crystal radiation detected.'
            : `Alert — Radiation ${rad}% · Pathogen Load ${inf}%. Decon Showers recommended.`;
        engine?.callbacks?.onInteractionPrompt?.(`[ORION-9 BIO-SCAN] ${this.lastScanStatus}`);
        break;
      }
      case 'calibrate_respirator': {
        this.activatedSystems.add('respirator_calibrated');
        if (stats) {
          stats.oxygen = Math.min(stats.maxOxygen ?? 100, (stats.oxygen ?? 100) + 40);
          stats.infection = Math.max(0, (stats.infection ?? 0) - 15);
          engine?.callbacks?.onStatsChange?.({ ...stats });
        }
        engine?.callbacks?.onInteractionPrompt?.('[ORION-9 LIFE SUPPORT] HEPA-Carbon Respirator sealed (+40 O2, -15% Infection).');
        break;
      }
      case 'refill_oxygen': {
        this.activatedSystems.add('oxygen_refilled');
        if (stats) {
          stats.oxygen = stats.maxOxygen ?? 100;
          stats.stamina = Math.min(stats.maxStamina, stats.stamina + 40);
          engine?.callbacks?.onStatsChange?.({ ...stats });
        }
        engine?.callbacks?.onInteractionPrompt?.('[ORION-9 O2 DEPOT] Breathing Pack pressurized to 100% O2 (+40 Stamina).');
        break;
      }
      case 'medical_stabilize': {
        this.activatedSystems.add('medical_stabilized');
        this.discoveredDocs.add('doc_b2_medical');
        if (stats) {
          stats.health = Math.min(stats.maxHealth, stats.health + 35);
          stats.infection = Math.max(0, (stats.infection ?? 0) - 25);
          engine?.callbacks?.onStatsChange?.({ ...stats });
        }
        engine?.callbacks?.onInteractionPrompt?.('[ORION-9 MEDBAY] Bio-stabilizer administered (+35 HP, -25% Infection).');
        break;
      }
      case 'toggle_radar_overclock': {
        this.radarOverclocked = !this.radarOverclocked;
        this.activatedSystems.add('radar_calibrated');
        const activeZombies = engine?.zombieMgr?.zombies?.filter((z: any) => z.state !== 'dead').length ?? 0;
        engine?.callbacks?.onInteractionPrompt?.(
          `[ORION-9 RADAR] Rooftop Dish ${this.radarOverclocked ? 'OVERCLOCKED (High-Speed Sweep)' : 'Standard Sweep'} · ${activeZombies} hostiles tracked in sector.`
        );
        break;
      }
      case 'sync_crystal_telemetry': {
        this.activatedSystems.add('crystal_telemetry_synced');
        this.discoveredDocs.add('doc_b3_outpost7');
        engine?.storylineManager?.syncCampaignState?.();
        const cCount = [this.crystalFlags.c1, this.crystalFlags.c2, this.crystalFlags.c3, this.crystalFlags.c4, this.crystalFlags.c5].filter(Boolean).length;
        engine?.callbacks?.onInteractionPrompt?.(
          `[ORION-9 TELEMETRY] Synced ${cCount}/5 outer crystals with Outpost 7 · Crystal 6 safely anchored at Aurelion.`
        );
        break;
      }
      case 'review_briefing': {
        this.activatedSystems.add('briefing_reviewed');
        this.discoveredDocs.add('doc_b1_vance_orders');
        break;
      }
      case 'inspect_vehicle': {
        if (payload && this.vehicleConditions[payload]) {
          this.vehicleConditions[payload].inspected = true;
          this.activatedSystems.add(`inspected_${payload}`);
          engine?.callbacks?.onInteractionPrompt?.(`[ORION-9 FLEET] Inspected ${this.vehicleConditions[payload].label}.`);
        }
        break;
      }
      case 'service_vehicle': {
        if (payload && this.vehicleConditions[payload]) {
          const v = this.vehicleConditions[payload];
          v.inspected = true;
          v.repaired = true;
          v.containmentSealed = true;
          v.batteryPct = 100;
          this.activatedSystems.add(`serviced_${payload}`);
          engine?.callbacks?.onInteractionPrompt?.(`[ORION-9 SERVICE BAY] ${v.label}: Chassis repaired, containment sealed & 100% charged.`);
        }
        break;
      }
      case 'inspect_all_vehicles': {
        Object.values(this.vehicleConditions).forEach((v) => {
          v.inspected = true;
        });
        this.activatedSystems.add('fleet_inspected');
        engine?.callbacks?.onInteractionPrompt?.('[ORION-9 INSPECTION] Diagnostic scan complete across Recovery Trucks 01–03 & Vance SUV.');
        break;
      }
      case 'seal_all_containment': {
        this.discoveredDocs.add('doc_b4_manifest');
        this.activatedSystems.add('containment_loading_certified');
        Object.values(this.vehicleConditions).forEach((v) => {
          v.containmentSealed = true;
        });
        engine?.callbacks?.onInteractionPrompt?.('[ORION-9 GANTRY] Lead-lined crystal sleeves C1–C5 certified across Trucks 01–03.');
        break;
      }
      case 'recharge_fuel_battery': {
        this.activatedSystems.add('fuel_battery_recharged');
        if (stats) {
          stats.flashlightBattery = 100;
          engine?.callbacks?.onStatsChange?.({ ...stats });
        }
        Object.values(this.vehicleConditions).forEach((v) => {
          v.batteryPct = 100;
        });
        engine?.callbacks?.onInteractionPrompt?.('[ORION-9 ENERGY DEPOT] Headlamp Power Cell 100% & Fleet Batteries topped off.');
        break;
      }
      case 'toggle_bay_shutters_all': {
        const anyClosed = this.doors.some((d) => d.kind === 'shutter' && !d.isOpen);
        for (const d of this.doors) {
          if (d.kind === 'shutter') {
            d.isOpen = anyClosed;
            this.applyDoorVisualAndPhysics(d);
          }
        }
        this.activatedSystems.add('bay_shutters_cycled');
        break;
      }
      default:
        return false;
    }

    this.evaluateObjectives(engine);
    return true;
  }

  public evaluateObjectives(engine?: any) {
    const grant = (id: string, xp: number, title: string) => {
      if (this.completedObjectives.has(id)) return;
      this.completedObjectives.add(id);
      if (typeof engine?.addXP === 'function') {
        engine.addXP(xp);
      } else if (engine?.playerStats) {
        engine.playerStats.xp += xp;
        engine.callbacks?.onStatsChange?.({ ...engine.playerStats });
      }
      engine?.callbacks?.onInteractionPrompt?.(`[ORION-9 OBJECTIVE COMPLETE] ${title} (+${xp} XP)`);
    };

    if (
      (this.discoveredRooms.has('b1_briefing_hall') || this.activatedSystems.has('briefing_reviewed')) &&
      (this.discoveredRooms.has('b1_vance_office') || this.activatedSystems.has('vance_briefed'))
    ) {
      grant('obj_command_briefing', 120, ORION9_OBJECTIVES[0].title);
    }

    if (this.discoveredRooms.has('b1_classified') && this.discoveredDocs.has('doc_b1_classified')) {
      grant('obj_classified_intel', 150, ORION9_OBJECTIVES[1].title);
    }

    if (
      (this.activatedSystems.has('decon_airlock_cycled') || this.activatedSystems.has('decon_showers_used')) &&
      (this.activatedSystems.has('bio_scan_completed') || this.activatedSystems.has('respirator_calibrated') || this.activatedSystems.has('oxygen_refilled'))
    ) {
      grant('obj_decon_protocol', 120, ORION9_OBJECTIVES[2].title);
    }

    if (this.activatedSystems.has('radar_calibrated') && this.activatedSystems.has('crystal_telemetry_synced')) {
      grant('obj_comms_telemetry', 140, ORION9_OBJECTIVES[3].title);
    }

    const fleetServicedOrInspected = Object.values(this.vehicleConditions).every((v) => v.inspected || v.repaired);
    if (fleetServicedOrInspected && this.activatedSystems.has('containment_loading_certified')) {
      grant('obj_fleet_readiness', 160, ORION9_OBJECTIVES[4].title);
    }

    if (this.discoveredRooms.size >= 18) {
      grant('obj_full_recon', 250, ORION9_OBJECTIVES[5].title);
    }
  }

  public getTerminalSnapshot(
    activeBuildingId: Orion9BuildingId = 'orion9_briefing',
    activeStationId?: string,
    activeTab: Orion9TerminalTab = 'map',
    engine?: any
  ): Orion9TerminalSnapshot {
    const pos = engine?.player?.position;
    const room = pos ? this.getRoomAt(pos.x, pos.y, pos.z) : null;
    const floor: Orion9FloorId = room?.floor ?? (pos && pos.y - this.groundY >= ORION9_F2_TOP - 0.75 ? 'F2' : 'F1');

    const stats = engine?.playerStats;
    const story = engine?.storylineManager;

    return {
      activeBuildingId: room?.buildingId ?? activeBuildingId,
      activeStationId,
      activeTab,
      expeditionState: this.expeditionState,
      playerRoomId: room?.id ?? null,
      playerFloor: floor,
      currentMissionNumber: story?.currentMissionNumber ?? 1,
      currentCampaignDay: story?.campaignDay ?? engine?.dayCount ?? 1,
      currentMissionTitle: story?.currentMissionTitle ?? 'Oakridge Survival Operations',
      crystalFlags: { ...this.crystalFlags },
      rooms: ORION9_ROOMS.map((r) => ({ ...r, discovered: this.discoveredRooms.has(r.id) })),
      doors: this.getDoors(),
      objectives: ORION9_OBJECTIVES.map((o) => ({ ...o, completed: this.completedObjectives.has(o.id) })),
      documents: ORION9_DOCUMENTS.map((d) => ({ ...d, discovered: this.discoveredDocs.has(d.id) })),
      vehicles: Object.values(this.vehicleConditions).map((v) => ({ ...v })),
      personnel: this.specialists.map((sp) => {
        const rm = ORION9_ROOMS.find((r) => r.id === sp.roomId);
        return {
          id: sp.id,
          name: sp.name,
          team: sp.team,
          role: sp.role,
          roomName: rm ? `${rm.name} (${rm.floor})` : sp.roomId,
          isBoss: sp.isBoss,
        };
      }),
      keycards: Array.from(this.facilityKeycards),
      activatedSystems: Array.from(this.activatedSystems),
      collectedItems: Array.from(this.collectedItems),
      lastScanStatus: this.lastScanStatus,
      radarOverclocked: this.radarOverclocked,
      playerStatsSummary: {
        health: Math.round(stats?.health ?? 100),
        maxHealth: Math.round(stats?.maxHealth ?? 100),
        infection: Math.round(stats?.infection ?? 0),
        radiation: Math.round(stats?.radiationExposure ?? 0),
        oxygen: Math.round(stats?.oxygen ?? 100),
        flashlight: Math.round(stats?.flashlightBattery ?? 100),
      },
    };
  }

  public exportSaveData(): Orion9SaveState {
    const condCopy: Orion9SaveState['vehicleConditions'] = {};
    for (const [k, v] of Object.entries(this.vehicleConditions)) {
      condCopy[k] = {
        inspected: v.inspected,
        repaired: v.repaired,
        containmentSealed: v.containmentSealed,
        batteryPct: v.batteryPct,
      };
    }
    return {
      version: 1,
      discoveredRooms: Array.from(this.discoveredRooms),
      openedDoors: this.doors.filter((d) => d.isOpen).map((d) => d.id),
      unlockedDoors: this.doors.filter((d) => !d.isLocked).map((d) => d.id),
      collectedItems: Array.from(this.collectedItems),
      activatedSystems: Array.from(this.activatedSystems),
      completedObjectives: Array.from(this.completedObjectives),
      facilityKeycards: Array.from(this.facilityKeycards),
      discoveredDocs: Array.from(this.discoveredDocs),
      vehicleConditions: condCopy,
      lastScanStatus: this.lastScanStatus,
      radarOverclocked: this.radarOverclocked,
    };
  }

  public restoreSaveData(data?: Orion9SaveState | null) {
    if (!data) return;
    this.pendingRestoreData = data;
    this.discoveredRooms.clear();
    data.discoveredRooms?.forEach((r) => this.discoveredRooms.add(r));
    this.collectedItems.clear();
    data.collectedItems?.forEach((c) => this.collectedItems.add(c));
    this.activatedSystems.clear();
    data.activatedSystems?.forEach((s) => this.activatedSystems.add(s));
    this.completedObjectives.clear();
    data.completedObjectives?.forEach((o) => this.completedObjectives.add(o));
    this.facilityKeycards.clear();
    data.facilityKeycards?.forEach((k) => this.facilityKeycards.add(k));
    this.discoveredDocs.clear();
    data.discoveredDocs?.forEach((d) => this.discoveredDocs.add(d));
    if (data.lastScanStatus) this.lastScanStatus = data.lastScanStatus;
    this.radarOverclocked = Boolean(data.radarOverclocked);

    const openSet = new Set(data.openedDoors ?? []);
    const unlockSet = new Set(data.unlockedDoors ?? []);
    for (const d of this.doors) {
      if (unlockSet.has(d.id)) d.isLocked = false;
      if (data.openedDoors) {
        d.isOpen = openSet.has(d.id);
        d.openFraction = d.isOpen ? 1 : 0;
        if (d.kind === 'shutter') {
          const sy = Math.max(0.14, 1 - d.openFraction * 0.86);
          d.panelMesh.scale.y = sy;
          d.panelMesh.position.y = d.baseLocalPos.y + d.height * 0.5 * (1 - sy);
        } else {
          const slideOffset = d.openFraction * (d.width * 0.9);
          if (d.orientation === 'x') d.panelMesh.position.x = d.baseLocalPos.x + slideOffset;
          else d.panelMesh.position.z = d.baseLocalPos.z + slideOffset;
        }
      }
      this.applyDoorVisualAndPhysics(d);
    }

    if (data.vehicleConditions) {
      for (const [vid, vc] of Object.entries(data.vehicleConditions)) {
        if (this.vehicleConditions[vid]) {
          this.vehicleConditions[vid].inspected = Boolean(vc.inspected);
          this.vehicleConditions[vid].repaired = Boolean(vc.repaired);
          this.vehicleConditions[vid].containmentSealed = Boolean(vc.containmentSealed);
          if (typeof vc.batteryPct === 'number') {
            this.vehicleConditions[vid].batteryPct = vc.batteryPct;
          }
        }
      }
    }
  }

  public dispose() {
    this.unloadInteriorDetails();
    const phys = UnifiedPhysicsManager.getInstance();
    if (phys) {
      ['orion9_wall_n', 'orion9_wall_w', 'orion9_wall_e', 'orion9_wall_sw', 'orion9_wall_se', 'orion9_veh_truck1', 'orion9_veh_truck2', 'orion9_veh_truck3', 'orion9_veh_boss_suv'].forEach((id) =>
        phys.unregisterCollider(id)
      );
      this.pendingWallColliders.forEach((c) => phys.unregisterCollider(c.id));
      this.doors.forEach((d) => phys.unregisterCollider(d.colliderId));
    }
    this.scene.remove(this.root);
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
