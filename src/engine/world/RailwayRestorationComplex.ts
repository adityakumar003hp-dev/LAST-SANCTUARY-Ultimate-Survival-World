import * as THREE from 'three';
import { getTerrainHeight } from '../Terrain';
import { UnifiedPhysicsManager } from '../physics/UnifiedPhysicsManager';
import { buildRealisticHumanoid } from '../rendering/RealisticHumanoidBuilder';
import { soundEngine } from '../../utils/audio';
import type { CampaignRailwayFlags } from '../campaign/StorylineCheckpointManager';

export interface RailwayYardStation {
  id: string;
  flagKey: keyof CampaignRailwayFlags;
  name: string;
  prompt: string;
  position: THREE.Vector3;
  clue: string;
}

/**
 * Railway Restoration Complex at (340, 0, 112) connected by steel spur directly to Track F1 (Z = 138):
 * - Covered Train Shed + stalled Service Locomotive
 * - Heavy Maintenance Workshop + Track Repair Bay
 * - Electrical Substation + Generator Building
 * - Signal Control Tower + Engineer Offices + Spare Parts Warehouse
 * - Dedicated Testing Track + Chief Engineer Kaito & Track Crew NPCs
 */
export class RailwayRestorationComplex {
  public readonly root: THREE.Group;
  public readonly centerX = 340;
  public readonly centerZ = 112;
  public readonly groundY: number;

  public readonly stations: RailwayYardStation[] = [];
  private readonly signalLampMat: THREE.MeshStandardMaterial;
  private readonly substationGlowMat: THREE.MeshStandardMaterial;
  private readonly shedLightMat: THREE.MeshStandardMaterial;
  private readonly trackObstructionGroup: THREE.Group;
  private readonly testLocomotive: THREE.Group;
  private readonly generatorFanGroup: THREE.Group;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private state: CampaignRailwayFlags = {
    clearedTracks: false,
    generatorOnline: false,
    substationOnline: false,
    signalsOnline: false,
    testRunDone: false,
    operational: false,
  };
  private testLocoX = -16;
  private kaitoPos: THREE.Vector3;

  constructor(private readonly scene: THREE.Scene) {
    this.groundY = getTerrainHeight(this.centerX, this.centerZ);
    this.root = new THREE.Group();
    this.root.name = 'Railway_Restoration_Complex';
    this.root.position.set(this.centerX, this.groundY, this.centerZ);
    this.scene.add(this.root);

    this.signalLampMat = this.mat(0xef4444, 0.2, 0.3, 0x991b1b);
    this.substationGlowMat = this.mat(0x475569, 0.3, 0.5, 0x000000);
    this.shedLightMat = this.mat(0x64748b, 0.25, 0.3, 0x000000);
    this.trackObstructionGroup = new THREE.Group();
    this.testLocomotive = new THREE.Group();
    this.generatorFanGroup = new THREE.Group();
    this.kaitoPos = new THREE.Vector3(this.centerX - 18, this.groundY, this.centerZ - 4);

    this.buildComplex();
    this.registerColliders();
  }

  private mat(color: number, roughness = 0.78, metalness = 0.25, emissive = 0): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive,
      emissiveIntensity: emissive ? 0.6 : 0,
    });
    this.materials.push(m);
    return m;
  }

  private box(parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sy: number, sz: number, m: THREE.Material): THREE.Mesh {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    this.geometries.push(g);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private buildComplex() {
    const gravel = this.mat(0x3b3d40, 0.96, 0.04);
    const concrete = this.mat(0x71767a, 0.88, 0.1);
    const steelRoof = this.mat(0x273038, 0.55, 0.65);
    const steelRail = this.mat(0x9ca3af, 0.35, 0.85);
    const brickWall = this.mat(0x7c3f34, 0.85, 0.08);
    const hazard = this.mat(0xd97706, 0.5, 0.25, 0x451a03);
    const darkMetal = this.mat(0x1f252b, 0.6, 0.75);

    // Ballast yard floor (72m x 44m)
    this.box(this.root, 0, 0.05, 0, 72, 0.16, 44, gravel);

    // Connected Spur Rails linking Restoration Yard (Z_local=+10 -> +26) directly into Main Line F1 (Z=138)
    for (const rz of [8.5, 10.0]) {
      this.box(this.root, 0, 0.22, rz, 68, 0.16, 0.16, steelRail);
    }
    // Connector spur north toward Main Track F1 (Z_local +10 -> +26 => World Z 122 -> 138)
    for (const rx of [22.0, 23.5]) {
      this.box(this.root, rx, 0.22, 18.0, 0.16, 0.16, 17.0, steelRail);
    }

    // 1. Covered Train Shed (East-Center over Spur Track)
    const shed = new THREE.Group();
    shed.position.set(-4, 0, 9.2);
    this.root.add(shed);
    this.box(shed, 0, 3.2, -4.4, 24, 6.2, 0.5, steelRoof);
    this.box(shed, 0, 3.2, 4.4, 24, 6.2, 0.5, steelRoof);
    this.box(shed, 0, 6.4, 0, 24.4, 0.45, 9.4, steelRoof);
    this.box(shed, 0, 5.9, 0, 20, 0.2, 1.2, this.shedLightMat);

    // 2. Heavy Maintenance Workshop Gantry + Testing Locomotive
    this.box(this.root, -14, 2.2, 2.2, 8.5, 0.35, 0.35, hazard);
    this.box(this.root, -18, 1.1, 2.2, 0.35, 2.2, 0.35, steelRoof);
    this.box(this.root, -10, 1.1, 2.2, 0.35, 2.2, 0.35, steelRoof);

    this.testLocomotive.position.set(this.testLocoX, 0.3, 9.25);
    this.root.add(this.testLocomotive);
    this.box(this.testLocomotive, 0, 0.85, 0, 11.5, 0.85, 2.75, darkMetal);
    this.box(this.testLocomotive, 0, 2.15, 0, 10.6, 1.85, 2.55, brickWall);
    this.box(this.testLocomotive, 4.9, 2.2, 0, 0.15, 0.85, 2.0, this.shedLightMat);
    this.box(this.testLocomotive, 0, 3.2, 0, 1.8, 0.35, 1.2, steelRail);

    // Overhead 25kV Catenary Portals & Power Line connecting Substation -> Shed -> Track Line F1 (Z=138)
    for (const cz of [9.25, 16.0, 24.0]) {
      this.box(this.root, 20.0, 2.8, cz, 0.3, 5.6, 0.3, steelRoof);
      this.box(this.root, 25.5, 2.8, cz, 0.3, 5.6, 0.3, steelRoof);
      this.box(this.root, 22.75, 5.5, cz, 6.0, 0.25, 0.25, hazard);
    }
    this.box(this.root, 22.75, 5.15, 17.0, 0.08, 0.08, 17.5, this.substationGlowMat);
    this.box(this.root, 0, 5.15, 9.25, 62, 0.08, 0.08, this.substationGlowMat);

    // 3. Track Repair Obstructions (Cleared interactively on Day 15)
    this.trackObstructionGroup.position.set(16, 0, 9.25);
    this.root.add(this.trackObstructionGroup);
    this.box(this.trackObstructionGroup, 0, 0.75, 0, 2.4, 1.1, 3.0, concrete);
    this.box(this.trackObstructionGroup, 1.4, 0.85, -0.6, 1.5, 1.3, 1.2, hazard);

    // 4. Electrical Substation & Generator Building (North-West side of yard)
    const sub = new THREE.Group();
    sub.position.set(-20, 0, -11);
    this.root.add(sub);
    this.box(sub, 0, 0.2, 0, 12, 0.3, 8, concrete);
    this.box(sub, -2.5, 1.6, 0, 3.8, 2.5, 3.8, darkMetal);
    this.box(sub, 2.5, 1.6, 0, 3.8, 2.5, 3.8, darkMetal);
    this.box(sub, 0, 3.0, 0, 10, 0.25, 0.3, this.substationGlowMat);

    const gen = new THREE.Group();
    gen.position.set(-4, 0, -11);
    this.root.add(gen);
    this.box(gen, 0, 1.8, 0, 11, 3.4, 8, steelRoof);
    this.box(gen, -4.5, 3.6, -2.2, 0.6, 1.6, 0.6, steelRail);
    this.box(gen, 4.5, 3.6, -2.2, 0.6, 1.6, 0.6, steelRail);
    this.generatorFanGroup.position.set(0, 3.65, 0);
    this.box(this.generatorFanGroup, 0, 0, 0, 3.2, 0.14, 0.28, steelRail);
    this.box(this.generatorFanGroup, 0, 0, 0, 0.28, 0.14, 3.2, steelRail);
    gen.add(this.generatorFanGroup);

    // 5. Signal Control Tower (Overlooking Spur & Mainline)
    const tower = new THREE.Group();
    tower.position.set(12, 0, -10);
    this.root.add(tower);
    this.box(tower, 0, 3.2, 0, 5.2, 6.4, 5.2, brickWall);
    this.box(tower, 0, 6.8, 0, 6.2, 1.2, 6.2, steelRoof);
    this.box(tower, 0, 5.6, 2.8, 3.2, 0.5, 0.3, this.signalLampMat);

    // 6. Engineer Offices & Spare Parts Warehouse (with copper coil & bogie crates)
    this.box(this.root, -18, 1.8, -1.5, 9, 3.4, 7, brickWall);
    this.box(this.root, 24, 2.0, -10, 11, 3.8, 8.5, steelRoof);
    this.box(this.root, 22, 0.65, -4.8, 1.6, 1.2, 1.6, hazard);
    this.box(this.root, 25, 0.65, -4.8, 1.8, 1.1, 1.4, darkMetal);

    // Chief Engineer Kaito & 2 Yard Crew Engineers
    const engineerDefs = [
      { name: 'Chief Engineer Kaito', x: -18, z: 3.2, shirt: 0xf59e0b },
      { name: 'Yard Tech Lin', x: -2, z: 1.5, shirt: 0x0284c7 },
      { name: 'Signal Tech Mara', x: 12, z: -5.5, shirt: 0x16a34a },
    ];
    for (const e of engineerDefs) {
      const npc = buildRealisticHumanoid({
        skinColor: 0xd8a882,
        shirtColor: e.shirt,
        pantsColor: 0x1f2937,
        hairColor: 0x1c1917,
        fabricStyle: 'uniform',
      });
      npc.group.position.set(e.x, 0, e.z);
      this.root.add(npc.group);
    }

    // Register Interactive Operations Stations
    const stationSpecs: Array<{
      id: string;
      flagKey: keyof CampaignRailwayFlags;
      name: string;
      x: number;
      z: number;
      clue: string;
    }> = [
      { id: 'rail_clear_tracks', flagKey: 'clearedTracks', name: 'Track Repair Bay', x: 16, z: 5.5, clue: 'Heavy concrete debris & derailed ties blocking the siding cleared—rails passable to Track F1.' },
      { id: 'rail_workshop', flagKey: 'testRunDone', name: 'Heavy Maintenance Workshop & Gantry', x: -14, z: 3.0, clue: 'Pantograph hoist, hydraulic jacks, and traction brakes calibrated cleanly.' },
      { id: 'rail_parts', flagKey: 'clearedTracks', name: 'Spare Parts & Material Storage', x: 24, z: -4.8, clue: 'Spare traction motors, copper busbars, and high-voltage relay coils inventoried for restoration.' },
      { id: 'rail_generator', flagKey: 'generatorOnline', name: 'Railway Generator Building', x: -4, z: -6.2, clue: 'Twin diesel yard turbines spinning at full 480V base load.' },
      { id: 'rail_substation', flagKey: 'substationOnline', name: '25kV Electrical Substation', x: -20, z: -6.2, clue: 'Catenary traction buses energized along Mainline F1/B1 and Restoration Shed.' },
      { id: 'rail_signals', flagKey: 'signalsOnline', name: 'Signal Control Tower', x: 12, z: -6.2, clue: 'Track block interlock relays online—all signals reporting steady green/yellow aspects.' },
      { id: 'rail_test_run', flagKey: 'testRunDone', name: 'Testing Track Diagnostic Console', x: -4, z: 4.5, clue: 'Autonomous service locomotive completed yard loop diagnostics cleanly.' },
      { id: 'rail_office_kaito', flagKey: 'operational', name: 'Chief Engineer Kaito & Offices', x: -18, z: 3.2, clue: 'All restored corridor timetables locked with Nexus Command—First Departure ready at Oakridge Station!' },
    ];

    for (const s of stationSpecs) {
      this.stations.push({
        id: s.id,
        flagKey: s.flagKey,
        name: s.name,
        prompt: `[E] Operate ${s.name}`,
        position: new THREE.Vector3(this.centerX + s.x, this.groundY + 1.0, this.centerZ + s.z),
        clue: s.clue,
      });
    }
  }

  private registerColliders() {
    const phys = UnifiedPhysicsManager.getInstance();
    if (!phys) return;
    const ox = this.centerX;
    const oy = this.groundY;
    const oz = this.centerZ;
    phys.registerBoxCollider('rail_yard_gen', 'building', [ox - 4, oy + 1.8, oz - 11], 11, 3.6, 8);
    phys.registerBoxCollider('rail_yard_sub', 'building', [ox - 20, oy + 1.6, oz - 11], 12, 3.2, 8);
    phys.registerBoxCollider('rail_yard_tower', 'building', [ox + 12, oy + 3.2, oz - 10], 5.4, 6.6, 5.4);
    phys.registerBoxCollider('rail_yard_office', 'building', [ox - 18, oy + 1.8, oz - 1.5], 9, 3.6, 7);
    phys.registerBoxCollider('rail_yard_parts', 'building', [ox + 24, oy + 2.0, oz - 10], 11, 3.8, 8.5);
    phys.registerBoxCollider('rail_shed_n', 'wall', [ox - 4, oy + 3.2, oz + 4.8], 24, 6.2, 0.6);
    phys.registerBoxCollider('rail_shed_s', 'wall', [ox - 4, oy + 3.2, oz + 13.6], 24, 6.2, 0.6);
  }

  public syncState(flags: Partial<CampaignRailwayFlags>) {
    this.state = { ...this.state, ...flags };
    this.trackObstructionGroup.visible = !this.state.clearedTracks;
    this.substationGlowMat.emissive.setHex(this.state.substationOnline ? 0x06b6d4 : 0x000000);
    this.shedLightMat.emissive.setHex(this.state.generatorOnline || this.state.substationOnline ? 0xfbbf24 : 0x000000);
    this.signalLampMat.color.setHex(this.state.signalsOnline ? 0x22c55e : 0xef4444);
    this.signalLampMat.emissive.setHex(this.state.signalsOnline ? 0x16a34a : 0x991b1b);
  }

  public update(delta: number, playerPos: THREE.Vector3) {
    const distSq =
      (playerPos.x - this.centerX) * (playerPos.x - this.centerX) +
      (playerPos.z - this.centerZ) * (playerPos.z - this.centerZ);
    this.root.visible = distSq < 280 * 280;
    if (!this.root.visible) return;

    if (this.state.generatorOnline || this.state.operational) {
      this.generatorFanGroup.rotation.y += delta * 4.5;
    }

    if (this.state.testRunDone || this.state.operational) {
      this.testLocoX += delta * 3.2;
      if (this.testLocoX > 18) this.testLocoX = -18;
      this.testLocomotive.position.x = this.testLocoX;
    }
  }

  public getInteractionPrompt(playerPos: THREE.Vector3): string | null {
    if (!this.root.visible) return null;
    for (const st of this.stations) {
      if (Math.hypot(playerPos.x - st.position.x, playerPos.z - st.position.z) < 3.6) {
        return st.prompt;
      }
    }
    return null;
  }

  public handleInteract(playerPos: THREE.Vector3, engine: any): boolean {
    if (!this.root.visible) return false;
    for (const st of this.stations) {
      if (Math.hypot(playerPos.x - st.position.x, playerPos.z - st.position.z) < 3.6) {
        soundEngine.playUIClick();
        if (engine.storylineManager?.storyFlags?.railway) {
          engine.storylineManager.storyFlags.railway[st.flagKey] = true;
          this.syncState(engine.storylineManager.storyFlags.railway);
        }
        engine.callbacks?.onPrologueSubtitle?.({
          speaker: `Railway Restoration · ${st.name}`,
          text: st.clue,
          duration: 4.8,
        });
        engine.callbacks?.onInteractionPrompt(`[RAILWAY] ${st.name}: ${st.clue}`);
        engine.storylineManager?.notifyMissionInteraction(playerPos, 1);
        engine.triggerAutoSave?.();
        return true;
      }
    }
    return false;
  }

  public dispose() {
    this.scene.remove(this.root);
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
