import * as THREE from 'three';
import { getTerrainHeight } from '../Terrain';
import { UnifiedPhysicsManager } from '../physics/UnifiedPhysicsManager';
import { buildRealisticHumanoid } from '../rendering/RealisticHumanoidBuilder';
import { soundEngine } from '../../utils/audio';

export interface SettlementStation {
  id: string;
  flagKey: 'wallsSecured' | 'prophylaxisDelivered' | 'pumpRestored' | 'radioLinked';
  name: string;
  prompt: string;
  position: THREE.Vector3;
  clue: string;
}

export interface SettlementFlagsState {
  wallsSecured: boolean;
  prophylaxisDelivered: boolean;
  pumpRestored: boolean;
  radioLinked: boolean;
}

/**
 * Day 18 Functional Structure: The Lost Settlement at (1120, y, 80)
 * - Fortified Timber Palisade & East Watchtower Gate
 * - Medical Triage Pavilion (Crystal-6 prophylaxis administration)
 * - Solar Water Cistern & Pump House (automated cistern flow & beacon)
 * - Long-Range Settlement Radio Transceiver Mast (links to Oakridge Media Network)
 * - Watch Commander Elena Vasquez + 4 surviving settlers
 */
export class LostSettlementManager {
  public readonly root: THREE.Group;
  public readonly centerX = 1120;
  public readonly centerZ = 80;
  public readonly groundY: number;

  public readonly stations: SettlementStation[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly gateBeaconMat: THREE.MeshStandardMaterial;
  private readonly pumpGlowMat: THREE.MeshStandardMaterial;
  private readonly radioBeaconMat: THREE.MeshStandardMaterial;
  private readonly waterDiscMat: THREE.MeshStandardMaterial;
  private readonly turbineBladeGroup: THREE.Group;

  private state: SettlementFlagsState = {
    wallsSecured: false,
    prophylaxisDelivered: false,
    pumpRestored: false,
    radioLinked: false,
  };
  private animTime = 0;

  constructor(private readonly scene: THREE.Scene) {
    this.groundY = getTerrainHeight(this.centerX, this.centerZ);
    this.root = new THREE.Group();
    this.root.name = 'Lost_Settlement_1120';
    this.root.position.set(this.centerX, this.groundY, this.centerZ);
    this.scene.add(this.root);

    this.gateBeaconMat = this.mat(0xf59e0b, 0.35, 0.3, 0x78350f);
    this.pumpGlowMat = this.mat(0x475569, 0.3, 0.5, 0x000000);
    this.radioBeaconMat = this.mat(0xef4444, 0.2, 0.4, 0x7f1d1d);
    this.waterDiscMat = this.mat(0x0ea5e9, 0.15, 0.2, 0x0369a1);
    this.turbineBladeGroup = new THREE.Group();

    this.buildSettlement();
    this.registerColliders();
  }

  private mat(color: number, roughness = 0.8, metalness = 0.15, emissive = 0): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive,
      emissiveIntensity: emissive ? 0.65 : 0,
    });
    this.materials.push(m);
    return m;
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private box(parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sy: number, sz: number, m: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(sx, sy, sz)), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private buildSettlement() {
    const earth = this.mat(0x3f3a34, 0.96, 0.02);
    const timber = this.mat(0x6b4c35, 0.88, 0.05);
    const tarpBlue = this.mat(0x1d4ed8, 0.72, 0.08);
    const whiteMed = this.mat(0xe2e8f0, 0.6, 0.15);
    const steel = this.mat(0x4b5563, 0.5, 0.65);
    const concrete = this.mat(0x64748b, 0.85, 0.1);

    // Compacted Earth Courtyard (42m x 36m)
    this.box(this.root, 0, 0.05, 0, 42, 0.16, 36, earth);

    // Timber Palisade Perimeter with West Rail Entry Gate (x = -20.5)
    this.box(this.root, 0, 1.7, -17.5, 42, 3.4, 0.6, timber);
    this.box(this.root, 0, 1.7, 17.5, 42, 3.4, 0.6, timber);
    this.box(this.root, 20.5, 1.7, 0, 0.6, 3.4, 35, timber);
    this.box(this.root, -20.5, 1.7, -10.5, 0.6, 3.4, 14, timber);
    this.box(this.root, -20.5, 1.7, 10.5, 0.6, 3.4, 14, timber);

    // Gate Watchtower & Status Beacon (x = -20.5, z = 0)
    this.box(this.root, -20.5, 4.3, 0, 1.2, 0.6, 8.2, timber);
    this.box(this.root, -20.5, 5.1, 0, 1.4, 0.5, 1.4, this.gateBeaconMat);

    // 1. Medical Triage Pavilion (South-East)
    const med = new THREE.Group();
    med.position.set(8, 0, 8);
    this.root.add(med);
    this.box(med, 0, 0.2, 0, 11, 0.3, 8, concrete);
    this.box(med, 0, 1.8, 0, 10.4, 3.0, 7.4, whiteMed);
    this.box(med, 0, 3.45, 0, 11.2, 0.4, 8.2, tarpBlue);

    // 2. Solar Water Cistern & Pump House (North-East)
    const pump = new THREE.Group();
    pump.position.set(10, 0, -9);
    this.root.add(pump);
    this.box(pump, 0, 0.2, 0, 10, 0.3, 7, concrete);
    this.box(pump, -2.2, 1.6, 0, 4.4, 2.8, 4.4, steel);
    const tank = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(1.7, 1.7, 2.8, 16)), steel);
    tank.position.set(2.4, 1.6, 0);
    tank.castShadow = true;
    pump.add(tank);
    const waterTop = new THREE.Mesh(this.trackGeo(new THREE.CircleGeometry(1.5, 16)), this.waterDiscMat);
    waterTop.rotation.x = -Math.PI / 2;
    waterTop.position.set(2.4, 3.05, 0);
    pump.add(waterTop);
    this.box(pump, -2.2, 3.15, 0, 2.8, 0.22, 2.8, this.pumpGlowMat);

    // Wind/pump rotor indicator
    this.turbineBladeGroup.position.set(-2.2, 3.6, 0);
    this.box(this.turbineBladeGroup, 0, 0, 0, 2.6, 0.12, 0.22, whiteMed);
    this.box(this.turbineBladeGroup, 0, 0, 0, 0.22, 0.12, 2.6, whiteMed);
    pump.add(this.turbineBladeGroup);

    // 3. Long-Range Settlement Radio Transceiver Mast (North-West)
    const radio = new THREE.Group();
    radio.position.set(-9, 0, -9);
    this.root.add(radio);
    this.box(radio, 0, 1.5, 0, 6.2, 2.8, 5.4, steel);
    const mast = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.14, 0.28, 9.5, 8)), steel);
    mast.position.set(0, 7.4, 0);
    radio.add(mast);
    this.box(radio, 0, 12.2, 0, 0.55, 0.55, 0.55, this.radioBeaconMat);

    // 4. Watch Commander Elena Vasquez & 4 Surviving Settlers
    const settlers = [
      { name: 'Commander Elena Vasquez', x: -16, z: 1.5, shirt: 0x334155 },
      { name: 'Medic Jonah Cruz', x: 6.5, z: 3.5, shirt: 0xe2e8f0 },
      { name: 'Hydro Tech Maya P.', x: 7.2, z: -4.5, shirt: 0x0284c7 },
      { name: 'Comms Op Leo Tang', x: -9.0, z: -5.2, shirt: 0xd97706 },
      { name: 'Scout Asha Patel', x: -12.0, z: 7.5, shirt: 0x16a34a },
    ];
    for (const s of settlers) {
      const npc = buildRealisticHumanoid({
        skinColor: 0xd8a882,
        shirtColor: s.shirt,
        pantsColor: 0x1e293b,
        hairColor: 0x1c1917,
        fabricStyle: 'uniform',
      });
      npc.group.name = `settlement_npc_${s.name.replace(/\s+/g, '_')}`;
      npc.group.position.set(s.x, 0, s.z);
      this.root.add(npc.group);
    }

    const stationDefs: Array<{
      id: string;
      flagKey: SettlementStation['flagKey'];
      name: string;
      x: number;
      z: number;
      clue: string;
    }> = [
      {
        id: 'settlement_gate',
        flagKey: 'wallsSecured',
        name: 'Lost Settlement West Gate & Commander Vasquez',
        x: -16,
        z: 1.5,
        clue: 'Barricades reinforced with rail relief timber and ORION-9 steel plates—perimeter holds!',
      },
      {
        id: 'settlement_triage',
        flagKey: 'prophylaxisDelivered',
        name: 'Settlement Medical Triage Pavilion',
        x: 6.5,
        z: 3.5,
        clue: 'Crystal-6-stabilized prophylaxis distributed—all feverish settlers recovering.',
      },
      {
        id: 'settlement_pump',
        flagKey: 'pumpRestored',
        name: 'Solar Water Cistern & Pump House',
        x: 7.2,
        z: -4.5,
        clue: 'Solar battery bank & aquifer cistern pressurized—clean drinking water flowing.',
      },
      {
        id: 'settlement_radio',
        flagKey: 'radioLinked',
        name: 'Regional Settlement Radio Mast',
        x: -9.0,
        z: -5.2,
        clue: 'Settlement transceiver locked onto Oakridge Media Tower & Nexus—4 hubs unified!',
      },
    ];

    for (const st of stationDefs) {
      this.stations.push({
        id: st.id,
        flagKey: st.flagKey,
        name: st.name,
        prompt: `[E] Coordinate ${st.name}`,
        position: new THREE.Vector3(this.centerX + st.x, this.groundY + 1.0, this.centerZ + st.z),
        clue: st.clue,
      });
    }
  }

  private registerColliders() {
    const phys = UnifiedPhysicsManager.getInstance();
    if (!phys) return;
    const ox = this.centerX;
    const oy = this.groundY;
    const oz = this.centerZ;
    phys.registerBoxCollider('ls_palisade_n', 'wall', [ox, oy + 1.7, oz - 17.5], 42, 3.4, 0.6);
    phys.registerBoxCollider('ls_palisade_s', 'wall', [ox, oy + 1.7, oz + 17.5], 42, 3.4, 0.6);
    phys.registerBoxCollider('ls_palisade_e', 'wall', [ox + 20.5, oy + 1.7, oz], 0.6, 3.4, 35);
    phys.registerBoxCollider('ls_med_pavilion', 'building', [ox + 8, oy + 1.8, oz + 8], 10.6, 3.5, 7.6);
    phys.registerBoxCollider('ls_pump_house', 'building', [ox + 10, oy + 1.6, oz - 9], 9.8, 3.2, 6.8);
    phys.registerBoxCollider('ls_radio_hut', 'building', [ox - 9, oy + 1.5, oz - 9], 6.2, 3.0, 5.4);
  }

  public syncState(flags: Partial<SettlementFlagsState>) {
    this.state = { ...this.state, ...flags };
    this.gateBeaconMat.color.setHex(this.state.wallsSecured ? 0x22c55e : 0xf59e0b);
    this.gateBeaconMat.emissive.setHex(this.state.wallsSecured ? 0x16a34a : 0x78350f);
    this.pumpGlowMat.emissive.setHex(this.state.pumpRestored ? 0x06b6d4 : 0x000000);
    this.radioBeaconMat.color.setHex(this.state.radioLinked ? 0x38bdf8 : 0xef4444);
    this.radioBeaconMat.emissive.setHex(this.state.radioLinked ? 0x0284c7 : 0x7f1d1d);
  }

  public update(delta: number, playerPos: THREE.Vector3) {
    const distSq =
      (playerPos.x - this.centerX) * (playerPos.x - this.centerX) +
      (playerPos.z - this.centerZ) * (playerPos.z - this.centerZ);
    this.root.visible = distSq < 260 * 260;
    if (!this.root.visible) return;

    if (this.state.pumpRestored) {
      this.animTime += delta;
      this.turbineBladeGroup.rotation.y += delta * 2.8;
      this.waterDiscMat.emissiveIntensity = 0.6 + Math.sin(this.animTime * 3.0) * 0.25;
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
        if (engine.storylineManager?.storyFlags) {
          engine.storylineManager.storyFlags.settlement = {
            ...(engine.storylineManager.storyFlags.settlement || {}),
            [st.flagKey]: true,
          };
          this.syncState(engine.storylineManager.storyFlags.settlement);
        }
        engine.callbacks?.onPrologueSubtitle?.({
          speaker: `Lost Settlement · ${st.name}`,
          text: st.clue,
          duration: 4.8,
        });
        engine.callbacks?.onInteractionPrompt(`[SETTLEMENT] ${st.name}: ${st.clue}`);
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
