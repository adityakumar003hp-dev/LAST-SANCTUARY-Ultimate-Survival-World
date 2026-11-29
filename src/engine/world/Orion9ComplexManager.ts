import * as THREE from 'three';
import { getTerrainHeight } from '../Terrain';
import { UnifiedPhysicsManager } from '../physics/UnifiedPhysicsManager';
import { buildRealisticHumanoid } from '../rendering/RealisticHumanoidBuilder';
import { soundEngine } from '../../utils/audio';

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
}

export interface Orion9Station {
  id: string;
  name: string;
  prompt: string;
  position: THREE.Vector3;
  clue: string;
}

/**
 * ORION-9 Expedition Complex at world (220, 0, -90):
 * - 12 Expedition Specialists organized into 3 teams of 4 (Alpha, Beta, Gamma) + 1 Boss (Commander Kaelen Vance)
 * - 3 Specialized Hazmat Trucks + 1 Boss Command SUV
 * - Briefing Room, Suit Prep Lockers, Decontamination Airlock, Comms & Monitoring Center, Vehicle Service Bay
 */
export class Orion9ComplexManager {
  public readonly root: THREE.Group;
  public readonly centerX = 220;
  public readonly centerZ = -90;
  public readonly groundY: number;

  public readonly specialists: Orion9Specialist[] = [];
  public readonly stations: Orion9Station[] = [];
  private readonly vehicleGroups: THREE.Group[] = [];
  private readonly radarDishGroup: THREE.Group;
  private readonly crystalBeaconMats: THREE.MeshStandardMaterial[] = [];
  private readonly deconChamberMat: THREE.MeshStandardMaterial;
  private readonly truckBeaconMat: THREE.MeshStandardMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  public expeditionState: 'standby' | 'cordon' | 'active' = 'standby';
  private deconPulseTimer = 0;
  private animTimer = 0;

  constructor(private readonly scene: THREE.Scene) {
    this.groundY = getTerrainHeight(this.centerX, this.centerZ);
    this.root = new THREE.Group();
    this.root.name = 'ORION9_Expedition_Complex';
    this.root.position.set(this.centerX, this.groundY, this.centerZ);
    this.scene.add(this.root);

    this.radarDishGroup = new THREE.Group();
    this.deconChamberMat = this.mat(0x0ea5e9, 0.25, 0.3, 0x0369a1);
    this.truckBeaconMat = this.mat(0xf59e0b, 0.2, 0.4, 0xd97706);

    this.buildComplex();
    this.spawnVehicles();
    this.spawnSpecialistsAndBoss();
    this.registerColliders();
  }

  private mat(color: number, roughness = 0.7, metalness = 0.25, emissive = 0): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive,
      emissiveIntensity: emissive ? 0.5 : 0,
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
    const tarmac = this.mat(0x262a2e, 0.92, 0.08);
    const concrete = this.mat(0x5b6268, 0.88, 0.12);
    const wallArmor = this.mat(0x2e3740, 0.65, 0.55);
    const roofDark = this.mat(0x161b20, 0.5, 0.65);
    const hazardYellow = this.mat(0xf59e0b, 0.45, 0.25, 0x451a03);
    const screenCyan = this.mat(0x22d3ee, 0.2, 0.4, 0x0891b2);
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, roughness: 0.15 });
    this.materials.push(glassMat);

    // Asphalt Staging Compound Pad (54m x 42m)
    this.box(this.root, 0, 0.06, 0, 54, 0.2, 42, tarmac);

    // Security Perimeter Walls with South Entry Gate Opening (Z = +20.5)
    this.box(this.root, 0, 1.5, -20.5, 54, 3.0, 0.6, wallArmor);
    this.box(this.root, -26.7, 1.5, 0, 0.6, 3.0, 41, wallArmor);
    this.box(this.root, 26.7, 1.5, 0, 0.6, 3.0, 41, wallArmor);
    this.box(this.root, -17.5, 1.5, 20.5, 19, 3.0, 0.6, wallArmor);
    this.box(this.root, 17.5, 1.5, 20.5, 19, 3.0, 0.6, wallArmor);
    this.box(this.root, 0, 4.0, 20.5, 14, 0.7, 0.9, hazardYellow);

    const buildings: Array<{ id: string; name: string; x: number; z: number; w: number; d: number; clue: string; accent: THREE.Material }> = [
      { id: 'orion9_briefing', name: 'Command Briefing Room', x: -15, z: -12, w: 12, d: 8.5, clue: 'ORION-9 expedition briefings, Crystal 1–5 extraction vectors, and Commander Vance’s directives.', accent: hazardYellow },
      { id: 'orion9_decon', name: 'Suit Prep & Decontamination Airlock', x: 0, z: -12, w: 10, d: 8.5, clue: 'Positive-pressure containment suit lockers, respirators, and decon showers for crystal recovery.', accent: screenCyan },
      { id: 'orion9_comms', name: 'Comms & Monitoring Center', x: 15, z: -12, w: 12, d: 8.5, clue: 'Satellite crystal harmonic scanners tracking 5 outer meteorite fragments across the valley.', accent: screenCyan },
      { id: 'orion9_service_bay', name: 'Expedition Vehicle Service Bay', x: -16, z: 6, w: 13, d: 9.5, clue: 'Heavy hazmat lift racks, radiation shields, and winch calibration for the 3 ORION-9 trucks.', accent: hazardYellow },
    ];

    for (const b of buildings) {
      const g = new THREE.Group();
      g.name = b.id;
      g.position.set(b.x, 0, b.z);
      this.root.add(g);

      this.box(g, 0, 0.25, 0, b.w, 0.4, b.d, concrete);
      this.box(g, 0, 2.2, 0, b.w - 0.3, 3.5, b.d - 0.3, wallArmor);
      this.box(g, 0, 4.05, 0, b.w + 0.4, 0.35, b.d + 0.4, roofDark);
      this.box(g, 0, 2.1, b.d / 2 - 0.1, b.w * 0.55, 1.5, 0.1, glassMat);
      this.box(g, 0, 3.3, b.d / 2 + 0.08, b.w * 0.7, 0.35, 0.12, b.accent);

      this.stations.push({
        id: b.id,
        name: b.name,
        prompt: `[E] Inspect ORION-9 ${b.name}`,
        position: new THREE.Vector3(this.centerX + b.x, this.groundY + 1.0, this.centerZ + b.z + b.d / 2 + 1.1),
        clue: b.clue,
      });
    }

    // Rotating Satellite Radar Mast atop Comms & Monitoring Center (x=15, z=-12)
    this.radarDishGroup.position.set(15, 4.4, -12);
    this.root.add(this.radarDishGroup);
    this.box(this.radarDishGroup, 0, 0.7, 0, 0.28, 1.4, 0.28, concrete);
    this.box(this.radarDishGroup, 0, 1.55, 0.25, 2.2, 0.9, 0.22, screenCyan);

    // Decontamination UV / Mist Arch outside Suit Prep & Decon Airlock (x=0, z=-7.2)
    this.box(this.root, 0, 2.3, -7.2, 3.8, 0.24, 0.6, this.deconChamberMat);

    // Five Crystal Field Telemetry Pillars outside Comms Center (Crystals 1..5 recovery status)
    for (let i = 0; i < 5; i++) {
      const m = this.mat(0x1e293b, 0.3, 0.5, 0x0f172a);
      this.crystalBeaconMats.push(m);
      this.box(this.root, 10.5 + i * 2.2, 0.85, -6.4, 0.45, 1.6, 0.45, concrete);
      this.box(this.root, 10.5 + i * 2.2, 1.82, -6.4, 0.38, 0.38, 0.38, m);
    }
  }

  /** Spawns exactly 3 Specialized ORION-9 Recovery Trucks + 1 Boss Command SUV */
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
        name: spec.label,
        prompt: `[E] Inspect ${spec.label}`,
        position: new THREE.Vector3(this.centerX + spec.x, this.groundY + 1.0, this.centerZ + spec.z + 3.6),
        clue: `${spec.label} outfitted with lead-lined Crystal containment canisters & hazmat life support.`,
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
      name: 'Commander Vance Boss Command SUV',
      prompt: '[E] Inspect ORION-9 Boss Command SUV',
      position: new THREE.Vector3(this.centerX - 2, this.groundY + 1.0, this.centerZ + 14.0),
      clue: 'Armored command vehicle reserved for Commander Kaelen Vance—encrypted orbital radar link active.',
    });
  }

  /** Spawns 12 ORION-9 Specialists (3 Teams of 4) + 1 Separate Boss (Commander Kaelen Vance) */
  private spawnSpecialistsAndBoss() {
    const specs: Array<{
      id: string;
      name: string;
      team: Orion9Specialist['team'];
      role: string;
      x: number;
      z: number;
      suit: number;
      pants: number;
      dialogue: string;
      isBoss?: boolean;
    }> = [
      // 1 Separate Boss
      {
        id: 'orion_boss_vance',
        name: 'Commander Kaelen Vance',
        team: 'Command',
        role: 'ORION-9 Expedition Director (Boss)',
        x: -14,
        z: -5.5,
        suit: 0x0f172a,
        pants: 0x1e293b,
        isBoss: true,
        dialogue: 'All 3 teams and 3 trucks roll out on your signal. Bring Crystals 1–5 to Outpost 7—and keep Crystal 6 anchored inside Aurelion.',
      },
      // Team Alpha (4 Specialists)
      { id: 'alpha_1', name: 'Dr. Aris Thorne', team: 'Alpha', role: 'Team Alpha Lead', x: 3.5, z: 0.5, suit: 0xd97706, pants: 0x292524, dialogue: 'Team Alpha respirators sealed. Ready to extract Crystal 1 at Sector 4 Crater.' },
      { id: 'alpha_2', name: 'Spec. Maya Lin', team: 'Alpha', role: 'Field Spectroscopist', x: 5.2, z: 0.5, suit: 0xd97706, pants: 0x292524, dialogue: 'Atmospheric spores spike near unshielded shards—keep filters fresh.' },
      { id: 'alpha_3', name: 'Spec. Devon Brooks', team: 'Alpha', role: 'Heavy Winch Operator', x: 6.9, z: 0.5, suit: 0xd97706, pants: 0x292524, dialogue: 'Truck 01 containment hoist tested to 4 tons.' },
      { id: 'alpha_4', name: 'Spec. Nadia Kors', team: 'Alpha', role: 'Hazmat Medic', x: 8.6, z: 0.5, suit: 0xd97706, pants: 0x292524, dialogue: 'If anyone hits the 60-second bio-stun threshold, our antivirals buy extra seconds.' },
      // Team Beta (4 Specialists)
      { id: 'beta_1', name: 'Dr. Priya Nair', team: 'Beta', role: 'Team Beta Lead', x: 11.0, z: 0.5, suit: 0x0891b2, pants: 0x1e293b, dialogue: 'Team Beta handles cryogenic crystal containment sleeves for transport to Outpost 7.' },
      { id: 'beta_2', name: 'Spec. Tomas Novak', team: 'Beta', role: 'Cryo Valve Tech', x: 12.7, z: 0.5, suit: 0x0891b2, pants: 0x1e293b, dialogue: 'Chamber 1–5 seals at the Research Facility match our canister couplings.' },
      { id: 'beta_3', name: 'Spec. Hannah Cole', team: 'Beta', role: 'Telemetry Specialist', x: 14.4, z: 0.5, suit: 0x0891b2, pants: 0x1e293b, dialogue: 'All 5 field crystal beacons are locked on our Comms array.' },
      { id: 'beta_4', name: 'Spec. Isaac Reid', team: 'Beta', role: 'Decon Engineer', x: 16.1, z: 0.5, suit: 0x0891b2, pants: 0x1e293b, dialogue: 'Pass through our airlock anytime after Crater perimeter sweeps.' },
      // Team Gamma (4 Specialists)
      { id: 'gamma_1', name: 'Capt. Mateo Reyes', team: 'Gamma', role: 'Team Gamma Tactical Lead', x: 18.5, z: 0.5, suit: 0x4b5563, pants: 0x1f2937, dialogue: 'Team Gamma runs armed convoy security alongside Truck 03.' },
      { id: 'gamma_2', name: 'Spec. Omar Hassan', team: 'Gamma', role: 'Recon Marksman', x: 20.2, z: 0.5, suit: 0x4b5563, pants: 0x1f2937, dialogue: 'Feral packs swarm toward sirens—keep turrets clear on ridge crossings.' },
      { id: 'gamma_3', name: 'Spec. Claire Bennett', team: 'Gamma', role: 'Drone Spotter', x: 21.9, z: 0.5, suit: 0x4b5563, pants: 0x1f2937, dialogue: 'Scanning highway trenches and industrial quarries ahead of the convoy.' },
      { id: 'gamma_4', name: 'Spec. Viktor Sato', team: 'Gamma', role: 'Ordnance Tech', x: 23.6, z: 0.5, suit: 0x4b5563, pants: 0x1f2937, dialogue: 'Suppression rounds loaded. We hold the perimeter while Alpha & Beta seal shards.' },
    ];

    const visorGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.12));
    const packGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 0.44, 0.18));
    const visorMat = this.mat(0x22d3ee, 0.15, 0.4, 0x0ea5e9);
    const bossVisorMat = this.mat(0xfbbf24, 0.15, 0.5, 0xb45309);
    const badgeMat = this.mat(0xffffff, 0.4, 0.6, 0x38bdf8);

    for (const s of specs) {
      const built = buildRealisticHumanoid({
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
      grp.name = `ORION9_${s.id}`;
      grp.position.set(s.x, 0, s.z);

      // Add Contamination Respirator Visor, Oxygen Pack & Shoulder Insignia
      const visor = new THREE.Mesh(visorGeo, s.isBoss ? bossVisorMat : visorMat);
      visor.position.set(0, 1.58, 0.18);
      grp.add(visor);

      const pack = new THREE.Mesh(packGeo, s.isBoss ? bossVisorMat : visorMat);
      pack.position.set(0, 1.24, -0.2);
      grp.add(pack);

      const insignia = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.1, 0.1, 0.04)), badgeMat);
      insignia.position.set(0.24, 1.38, 0.06);
      grp.add(insignia);

      this.root.add(grp);

      this.specialists.push({
        id: s.id,
        name: s.name,
        team: s.team,
        role: s.role,
        suitColor: s.suit,
        isBoss: s.isBoss,
        mesh: grp,
        position: new THREE.Vector3(this.centerX + s.x, this.groundY, this.centerZ + s.z),
        dialogue: s.dialogue,
      });
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private registerColliders() {
    const phys = UnifiedPhysicsManager.getInstance();
    if (!phys) return;
    const ox = this.centerX;
    const oy = this.groundY;
    const oz = this.centerZ;

    phys.registerBoxCollider('orion9_wall_n', 'wall', [ox, oy + 1.5, oz - 20.5], 54, 3.0, 0.6);
    phys.registerBoxCollider('orion9_wall_w', 'wall', [ox - 26.7, oy + 1.5, oz], 0.6, 3.0, 41);
    phys.registerBoxCollider('orion9_wall_e', 'wall', [ox + 26.7, oy + 1.5, oz], 0.6, 3.0, 41);
    phys.registerBoxCollider('orion9_wall_sw', 'wall', [ox - 17.5, oy + 1.5, oz + 20.5], 19, 3.0, 0.6);
    phys.registerBoxCollider('orion9_wall_se', 'wall', [ox + 17.5, oy + 1.5, oz + 20.5], 19, 3.0, 0.6);

    phys.registerBoxCollider('orion9_bld_briefing', 'building', [ox - 15, oy + 2.0, oz - 12], 12, 3.8, 8.5);
    phys.registerBoxCollider('orion9_bld_decon', 'building', [ox, oy + 2.0, oz - 12], 10, 3.8, 8.5);
    phys.registerBoxCollider('orion9_bld_comms', 'building', [ox + 15, oy + 2.0, oz - 12], 12, 3.8, 8.5);
    phys.registerBoxCollider('orion9_bld_bay', 'building', [ox - 16, oy + 2.0, oz + 6], 13, 3.8, 9.5);
  }

  public setExpeditionState(state: 'standby' | 'cordon' | 'active', crystalFlags?: { c1?: boolean; c2?: boolean; c3?: boolean; c4?: boolean; c5?: boolean }) {
    this.expeditionState = state;
    const states = [crystalFlags?.c1, crystalFlags?.c2, crystalFlags?.c3, crystalFlags?.c4, crystalFlags?.c5];
    this.crystalBeaconMats.forEach((m, idx) => {
      const active = Boolean(states[idx]);
      m.color.setHex(active ? 0x22d3ee : 0x334155);
      m.emissive.setHex(active ? 0x06b6d4 : 0x0f172a);
      m.emissiveIntensity = active ? 1.8 : 0.2;
    });
  }

  public update(playerPos: THREE.Vector3, delta = 0.016) {
    const distSq =
      (playerPos.x - this.centerX) * (playerPos.x - this.centerX) +
      (playerPos.z - this.centerZ) * (playerPos.z - this.centerZ);
    this.root.visible = distSq < 260 * 260;
    if (!this.root.visible) return;

    this.animTimer += delta;
    this.radarDishGroup.rotation.y += delta * (this.expeditionState === 'active' ? 1.15 : 0.35);
    this.truckBeaconMat.emissiveIntensity =
      this.expeditionState === 'active' ? 1.0 + Math.sin(this.animTimer * 7.5) * 0.8 : 0.2;

    if (this.deconPulseTimer > 0) {
      this.deconPulseTimer = Math.max(0, this.deconPulseTimer - delta);
      this.deconChamberMat.emissiveIntensity = 1.6 + Math.sin(this.animTimer * 14.0) * 0.7;
    } else {
      this.deconChamberMat.emissiveIntensity = 0.35;
    }
  }

  public getInteractionPrompt(playerPos: THREE.Vector3): string | null {
    if (!this.root.visible) return null;
    for (const sp of this.specialists) {
      if (Math.hypot(playerPos.x - sp.position.x, playerPos.z - sp.position.z) < 3.0) {
        return `[E] Speak with ${sp.name} (${sp.isBoss ? 'BOSS · ORION-9' : `Team ${sp.team} · ${sp.role}`})`;
      }
    }
    for (const st of this.stations) {
      if (Math.hypot(playerPos.x - st.position.x, playerPos.z - st.position.z) < 3.4) {
        return st.prompt;
      }
    }
    return null;
  }

  public handleInteract(playerPos: THREE.Vector3, engine: any): boolean {
    if (!this.root.visible) return false;
    for (const sp of this.specialists) {
      if (Math.hypot(playerPos.x - sp.position.x, playerPos.z - sp.position.z) < 3.0) {
        soundEngine.playUIClick();
        engine.callbacks?.onPrologueSubtitle?.({
          speaker: `${sp.name} [${sp.team}]`,
          text: sp.dialogue,
          duration: 5.0,
        });
        engine.callbacks?.onInteractionPrompt(`[ORION-9] ${sp.name}: ${sp.dialogue}`);
        engine.storylineManager?.notifyMissionInteraction(playerPos, 1);
        return true;
      }
    }
    for (const st of this.stations) {
      if (Math.hypot(playerPos.x - st.position.x, playerPos.z - st.position.z) < 3.4) {
        soundEngine.playUIClick();
        if (st.id === 'orion9_decon') {
          this.deconPulseTimer = 6.0;
        }
        engine.callbacks?.onPrologueSubtitle?.({
          speaker: `ORION-9 · ${st.name}`,
          text: st.clue,
          duration: 4.8,
        });
        engine.callbacks?.onInteractionPrompt(`[ORION-9] ${st.name}: ${st.clue}`);
        engine.storylineManager?.notifyMissionInteraction(playerPos, 1);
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
