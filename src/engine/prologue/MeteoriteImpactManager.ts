import * as THREE from 'three';
import { getTerrainHeight } from '../Terrain';
import { soundEngine } from '../../utils/audio';
import { DynamicPropPhysicsManager } from '../physics/DynamicPropPhysicsManager';
import { buildRealisticHumanoid } from '../rendering/RealisticHumanoidBuilder';
import { ZombieManager } from '../ZombieManager';

export interface ExposedVictimRecord {
  id: string;
  name: string;
  role: string;
  shirtColor: number;
  pantsColor: number;
  position: [number, number, number];
  stage: 'unexposed' | 'stunned' | 'infected';
  stunTimer: number; // Real 60s countdown during Day 2/3 exposure
  mesh?: THREE.Group;
  ringMesh?: THREE.Mesh;
}

const EXPOSED_SIXTEEN_DEFS: Array<Omit<ExposedVictimRecord, 'stage' | 'stunTimer' | 'mesh' | 'ringMesh'>> = [
  { id: 'exp_01', name: 'Elena Vance-Rios', role: 'Sector 4 Paramedic', shirtColor: 0x0ea5e9, pantsColor: 0x1e293b, position: [96, 0, 72] },
  { id: 'exp_02', name: 'Sgt. Miller', role: 'National Guard Perimeter', shirtColor: 0x4d5d43, pantsColor: 0x2f3829, position: [101, 0, 66] },
  { id: 'exp_03', name: 'Carlos Vega', role: 'Emergency Firefighter', shirtColor: 0xdc2626, pantsColor: 0x1f2937, position: [94, 0, 84] },
  { id: 'exp_04', name: 'Dr. Nina Patel', role: 'Oakridge Trauma Intern', shirtColor: 0xe2e8f0, pantsColor: 0x334155, position: [122, 0, 71] },
  { id: 'exp_05', name: 'Trevor Hayes', role: 'Tow Truck Driver', shirtColor: 0xd97706, pantsColor: 0x27272a, position: [126, 0, 82] },
  { id: 'exp_06', name: 'Officer Grant', role: 'Oakridge Traffic Officer', shirtColor: 0x1e3a8a, pantsColor: 0x172554, position: [99, 0, 93] },
  { id: 'exp_07', name: 'Mei-Ling Zhou', role: 'Civilian Geologist', shirtColor: 0x059669, pantsColor: 0x374151, position: [118, 0, 95] },
  { id: 'exp_08', name: 'Marcus Holloway Jr.', role: 'Student Commuter', shirtColor: 0x7c3aed, pantsColor: 0x1f2937, position: [89, 0, 77] },
  { id: 'exp_09', name: 'Angela Cruz', role: 'Clinic Lab Courier', shirtColor: 0x0284c7, pantsColor: 0x475569, position: [105, 0, 62] },
  { id: 'exp_10', name: 'Frank O’Connor', role: 'Utility Power Lineman', shirtColor: 0xeab308, pantsColor: 0x292524, position: [130, 0, 76] },
  { id: 'exp_11', name: 'Rachel Kim', role: 'News Audio Tech', shirtColor: 0xdb2777, pantsColor: 0x18181b, position: [92, 0, 68] },
  { id: 'exp_12', name: 'Tariq Al-Mansoor', role: 'Ambulance Driver', shirtColor: 0x0f766e, pantsColor: 0x1e293b, position: [114, 0, 64] },
  { id: 'exp_13', name: 'Sofia Lindqvist', role: 'School Bus Monitor', shirtColor: 0xf59e0b, pantsColor: 0x27272a, position: [124, 0, 90] },
  { id: 'exp_14', name: 'Derrick Cole', role: 'Highway Mechanic', shirtColor: 0x4b5563, pantsColor: 0x111827, position: [107, 0, 97] },
  { id: 'exp_15', name: 'Hannah Gallagher', role: 'Neighborhood Nurse', shirtColor: 0x38bdf8, pantsColor: 0xf1f5f9, position: [86, 0, 88] },
  { id: 'exp_16', name: 'Devon Brooks-Hall', role: 'Field Survey Assistant', shirtColor: 0x65a30d, pantsColor: 0x262626, position: [131, 0, 86] },
];

export class MeteoriteImpactManager {
  public scene: THREE.Scene;
  public group: THREE.Group;
  public craterCenter: THREE.Vector3 = new THREE.Vector3(110, 0, 80);
  public isImpacted: boolean = false;
  public isMeteorInFlight: boolean = false;

  // Exposed 16 victims & cameraman Owen Mercer escape footage
  public exposedSixteen: ExposedVictimRecord[] = [];
  public cameramanFootageRecovered: boolean = false;
  private footagePos: THREE.Vector3 = new THREE.Vector3(36, 0, 18);
  private footageGroup: THREE.Group | null = null;
  private cameramanGroup: THREE.Group | null = null;

  // Meteor bolide mesh during flight
  private meteorGroup: THREE.Group | null = null;
  private meteorProgress: number = 0;
  private startSkyPos: THREE.Vector3 = new THREE.Vector3(-120, 220, -180);
  private endImpactPos: THREE.Vector3 = new THREE.Vector3(110, 0, 80);

  // Crater Core Mesh
  private coreCrystal: THREE.Mesh | null = null;
  private smokeParticles: THREE.Points | null = null;
  private gasPlumeRing: THREE.Mesh | null = null;
  private particleTime: number = 0;
  private emergencyResponseGroup: THREE.Group | null = null;
  private responseTime = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'meteorite_site';
    this.scene.add(this.group);

    this.craterCenter.y = getTerrainHeight(this.craterCenter.x, this.craterCenter.z);
    this.endImpactPos.copy(this.craterCenter);
    this.footagePos.y = getTerrainHeight(this.footagePos.x, this.footagePos.z);

    this.exposedSixteen = EXPOSED_SIXTEEN_DEFS.map((def) => ({
      ...def,
      stage: 'unexposed',
      stunTimer: 60,
    }));
  }

  public launchMeteorFlight() {
    if (this.meteorGroup) return;

    this.isMeteorInFlight = true;
    this.meteorProgress = 0;

    this.meteorGroup = new THREE.Group();
    this.meteorGroup.name = 'incoming_meteorite';

    const rockGeo = new THREE.DodecahedronGeometry(2.8, 1);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xff3300,
      emissive: 0xff4400,
      emissiveIntensity: 3.5,
      roughness: 0.2,
    });
    const rock = new THREE.Mesh(rockGeo, rockMat);

    const coronaGeo = new THREE.SphereGeometry(4.2, 12, 12);
    const coronaMat = new THREE.MeshBasicMaterial({
      color: 0xffbb22,
      transparent: true,
      opacity: 0.65,
    });
    const corona = new THREE.Mesh(coronaGeo, coronaMat);

    const tailGeo = new THREE.ConeGeometry(3.5, 30, 8);
    const tailMat = new THREE.MeshBasicMaterial({
      color: 0xff5511,
      transparent: true,
      opacity: 0.55,
    });
    const tail = new THREE.Mesh(tailGeo, tailMat);
    tail.position.z = -15;
    tail.rotation.x = Math.PI / 2;

    this.meteorGroup.add(rock, corona, tail);
    this.meteorGroup.position.copy(this.startSkyPos);
    this.scene.add(this.meteorGroup);

    soundEngine.playMeteorRumble(5.0);
  }

  public update(delta: number, zombieMgr?: ZombieManager, dayCount: number = 2): { impactJustOccurred: boolean; screenShake: number } {
    let impactJustOccurred = false;
    let screenShake = 0;

    if (this.isMeteorInFlight && this.meteorGroup) {
      this.meteorProgress += delta * 0.28;
      if (this.meteorProgress < 1.0) {
        const t = this.meteorProgress;
        this.meteorGroup.position.lerpVectors(this.startSkyPos, this.endImpactPos, t);
        this.meteorGroup.rotation.x += delta * 4;
        this.meteorGroup.rotation.y += delta * 6;
      } else {
        this.isMeteorInFlight = false;
        if (this.meteorGroup) {
          this.scene.remove(this.meteorGroup);
          this.meteorGroup = null;
        }
        this.spawnPhysicalCrater();
        this.spawnEmergencyResponse();
        this.triggerExposedSixteen();
        soundEngine.playMeteorExplosion();
        impactJustOccurred = true;
        screenShake = 1.0;
      }
    }

    if (this.isImpacted && this.coreCrystal) {
      this.particleTime += delta;
      const pulse = 1.8 + Math.sin(this.particleTime * 3) * 0.8;
      (this.coreCrystal.material as THREE.MeshStandardMaterial).emissiveIntensity = pulse;
      if (this.gasPlumeRing) {
        this.gasPlumeRing.rotation.z += delta * 0.35;
      }
    }

    // Update exact 16 exposed victims' real 60s countdown -> Day 3 preserved-identity transformation
    if (this.isImpacted && zombieMgr) {
      for (const v of this.exposedSixteen) {
        if (v.stage !== 'stunned') continue;
        // Victims finish stunned countdown automatically (60s real time), and rapidly complete on Day 3+
        const rate = dayCount >= 3 ? Math.max(1, v.stunTimer) : 1;
        v.stunTimer = Math.max(0, v.stunTimer - delta * rate);

        if (v.mesh) {
          v.mesh.rotation.z = Math.sin(this.particleTime * 9 + v.position[0]) * 0.08;
        }

        if (v.stunTimer <= 0) {
          v.stage = 'infected';
          if (v.mesh) {
            this.group.remove(v.mesh);
            v.mesh = undefined;
          }
          const gy = getTerrainHeight(v.position[0], v.position[2]);
          const prevOutbreak = zombieMgr.isOutbreakActive;
          zombieMgr.isOutbreakActive = true;
          const spawned = zombieMgr.spawnZombie(
            'runner',
            [v.position[0], gy, v.position[2]],
            true,
            {
              name: v.name,
              role: v.role,
              clothHex: v.shirtColor,
              pantsHex: v.pantsColor,
            }
          );
          if (dayCount < 3) {
            zombieMgr.isOutbreakActive = prevOutbreak;
          }
          if (spawned) {
            const mesh = zombieMgr.zombieMeshes.get(spawned.id);
            if (mesh) {
              mesh.userData.preservedIdentity = `${v.name} (${v.role})`;
              mesh.userData.exposedVictimId = v.id;
            }
          }
        }
      }
    }

    return { impactJustOccurred, screenShake };
  }

  /** Exposes and stuns all 16 named Sector 4 victims for a real 60-second bio-shock window. */
  public triggerExposedSixteen() {
    const ringGeo = new THREE.RingGeometry(0.45, 0.72, 14);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.75 });

    for (const v of this.exposedSixteen) {
      if (v.stage !== 'unexposed') continue;
      v.stage = 'stunned';
      v.stunTimer = 60.0;

      const gy = getTerrainHeight(v.position[0], v.position[2]);
      const built = buildRealisticHumanoid({
        skinColor: 0xd4a373,
        shirtColor: v.shirtColor,
        pantsColor: v.pantsColor,
        hairColor: 0x262626,
      });
      built.group.name = `exposed_victim_${v.id}`;
      built.group.position.set(v.position[0], gy, v.position[2]);
      // Kneeling/staggered stunned posture
      built.group.rotation.x = 0.22;

      const halo = new THREE.Mesh(ringGeo, ringMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.08;
      built.group.add(halo);

      v.mesh = built.group;
      v.ringMesh = halo;
      this.group.add(built.group);
    }
  }

  public syncStateFromCheckpoint(recoveredFootage: boolean, exposeSixteen: boolean, forceConvertExposed: boolean) {
    this.cameramanFootageRecovered = recoveredFootage;
    if (this.footageGroup) {
      this.footageGroup.visible = !recoveredFootage;
    }
    if (exposeSixteen) {
      this.triggerExposedSixteen();
    }
    if (forceConvertExposed) {
      for (const v of this.exposedSixteen) {
        if (v.stage === 'stunned') {
          v.stunTimer = Math.min(v.stunTimer, 0.2);
        }
      }
    }
  }

  /** Spawn visible emergency & ORION-9 response cordon + Cameraman Owen Mercer rig & discoverable footage. */
  public spawnEmergencyResponse(): void {
    if (this.emergencyResponseGroup) return;
    const response = new THREE.Group();
    response.name = 'meteorite_emergency_response';
    const cx = this.craterCenter.x;
    const cz = this.craterCenter.z;
    const vehicleBody = new THREE.MeshStandardMaterial({ color: 0xd62828, metalness: 0.35, roughness: 0.55 });
    const policeBody = new THREE.MeshStandardMaterial({ color: 0x172b4d, metalness: 0.35, roughness: 0.5 });
    const militaryBody = new THREE.MeshStandardMaterial({ color: 0x59634a, metalness: 0.25, roughness: 0.75 });
    const orionTruckBody = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.35 });
    const orionAccent = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x92400e, emissiveIntensity: 0.45 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x8fc9df, roughness: 0.16, metalness: 0.14, transparent: true, opacity: 0.7 });
    const tire = new THREE.MeshStandardMaterial({ color: 0x111315, roughness: 0.9 });

    const makeVehicle = (name: string, x: number, z: number, material: THREE.Material, kind: 'police' | 'fire' | 'military' | 'orion_truck' | 'orion_boss') => {
      const vehicle = new THREE.Group();
      vehicle.name = name;
      const isTruck = kind === 'fire' || kind === 'orion_truck';
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(isTruck ? 5.8 : 4.8, 1.05, isTruck ? 2.35 : 2.1), material);
      chassis.position.y = 1.0;
      chassis.castShadow = true;
      vehicle.add(chassis);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(isTruck ? 2.5 : 2.2, 1.05, 1.85), kind === 'orion_truck' ? orionAccent : material);
      cabin.position.set(-0.25, 2.0, 0);
      cabin.castShadow = true;
      vehicle.add(cabin);
      const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 1.62), glass);
      windscreen.position.set(0.88, 2.02, 0);
      vehicle.add(windscreen);
      for (const wx of [-1.55, 1.55]) {
        for (const wz of [-1.02, 1.02]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.28, 12), tire);
          wheel.rotation.x = Math.PI / 2;
          wheel.position.set(wx, 0.48, wz);
          vehicle.add(wheel);
        }
      }
      if (kind !== 'military') {
        const emissiveCol = kind === 'police' ? 0x164bff : kind === 'orion_truck' || kind === 'orion_boss' ? 0xf59e0b : 0xff2020;
        const light = new THREE.Mesh(
          new THREE.BoxGeometry(1.0, 0.18, 0.48),
          new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: emissiveCol, emissiveIntensity: 2 })
        );
        light.position.set(-0.2, 2.62, 0);
        vehicle.add(light);
      }
      vehicle.position.set(x, getTerrainHeight(x, z), z);
      vehicle.rotation.y = Math.atan2(cx - x, cz - z);
      response.add(vehicle);
      return vehicle;
    };

    // Civic Emergency Responders + ORION-9 Arrival Cordon (3 ORION-9 Trucks + 1 Boss SUV)
    makeVehicle('emergency_police_car_01', cx - 24, cz - 17, policeBody, 'police');
    makeVehicle('emergency_police_car_02', cx + 25, cz - 13, policeBody, 'police');
    makeVehicle('fire_rescue_engine_01', cx - 27, cz + 15, vehicleBody, 'fire');
    makeVehicle('military_response_vehicle_01', cx + 29, cz + 16, militaryBody, 'military');
    makeVehicle('orion9_cordon_truck_01', cx - 18, cz - 26, orionTruckBody, 'orion_truck');
    makeVehicle('orion9_cordon_truck_02', cx + 10, cz - 28, orionTruckBody, 'orion_truck');
    makeVehicle('orion9_cordon_truck_03', cx + 31, cz - 2, orionTruckBody, 'orion_truck');
    makeVehicle('orion9_cordon_boss_suv', cx - 5, cz - 25, orionTruckBody, 'orion_boss');

    const responderMats = [
      new THREE.MeshStandardMaterial({ color: 0xff8c24, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0xe7e7e7, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0x536348, roughness: 0.85 }),
    ];
    const responderPositions: Array<[number, number, number]> = [
      [cx - 17, cz - 6, 0], [cx - 15, cz - 3, 0], [cx - 20, cz + 3, 0],
      [cx + 17, cz - 5, 2], [cx + 19, cz - 1, 2], [cx + 16, cz + 5, 2],
      [cx - 7, cz + 20, 1], [cx - 3, cz + 22, 1], [cx + 4, cz + 21, 1],
      [cx + 9, cz - 21, 2], [cx + 13, cz - 19, 2],
    ];
    responderPositions.forEach(([x, z, team], index) => {
      const person = new THREE.Group();
      person.name = `emergency_responder_${index + 1}`;
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.85, 4, 8), responderMats[team]);
      body.position.y = 1.0;
      body.castShadow = true;
      person.add(body);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), responderMats[team]);
      helmet.position.y = 1.72;
      person.add(helmet);
      person.position.set(x, getTerrainHeight(x, z), z);
      person.rotation.y = Math.atan2(cx - x, cz - z);
      response.add(person);
    });

    const sprayMat = new THREE.MeshBasicMaterial({ color: 0x9bdcf7, transparent: true, opacity: 0.48 });
    for (const [x, z, targetX, targetZ] of [
      [cx - 20, cz + 15, cx - 5, cz + 3],
      [cx - 22, cz + 17, cx + 2, cz - 1],
    ] as number[][]) {
      const start = new THREE.Vector3(x, getTerrainHeight(x, z) + 1.4, z);
      const end = new THREE.Vector3(targetX, getTerrainHeight(targetX, targetZ) + 1.0, targetZ);
      const direction = end.clone().sub(start);
      const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.075, direction.length(), 6), sprayMat);
      stream.position.copy(start).add(end).multiplyScalar(0.5);
      stream.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
      response.add(stream);
    }

    // Cameraman Owen Mercer at outer crater rim + discoverable dropped camera rig in Oakridge Cross-Alley
    const camNpc = buildRealisticHumanoid({
      skinColor: 0xd8a882,
      shirtColor: 0x2563eb,
      pantsColor: 0x1e293b,
      hairColor: 0x262626,
    });
    camNpc.group.name = 'cameraman_owen_mercer';
    camNpc.group.position.set(cx - 22, getTerrainHeight(cx - 22, cz - 10), cz - 10);
    const camBox = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.25, 0.55), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    camBox.position.set(0.28, 1.52, 0.15);
    camNpc.group.add(camBox);
    response.add(camNpc.group);
    this.cameramanGroup = camNpc.group;

    this.footageGroup = new THREE.Group();
    this.footageGroup.name = 'owen_mercer_dropped_footage';
    this.footageGroup.position.copy(this.footagePos);
    const droppedCam = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.65), new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4 }));
    droppedCam.position.y = 0.22;
    const recBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.18), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 2.0 }));
    recBeacon.position.set(0, 0.46, 0);
    this.footageGroup.add(droppedCam, recBeacon);
    response.add(this.footageGroup);

    this.scene.add(response);
    this.emergencyResponseGroup = response;
  }

  public spawnPhysicalCrater() {
    if (this.isImpacted) return;
    this.isImpacted = true;

    DynamicPropPhysicsManager.getInstance()?.applyRadialImpulse(this.craterCenter, 120, 24.0);

    const cx = this.craterCenter.x;
    const cy = getTerrainHeight(cx, this.craterCenter.z);
    const cz = this.craterCenter.z;

    const basinGeo = new THREE.RingGeometry(0.5, 14, 24, 6);
    const basinMat = new THREE.MeshStandardMaterial({
      color: 0x181512,
      roughness: 0.95,
      metalness: 0.1,
    });
    const basin = new THREE.Mesh(basinGeo, basinMat);
    basin.rotation.x = -Math.PI / 2;
    basin.position.set(cx, cy + 0.1, cz);
    basin.receiveShadow = true;
    this.group.add(basin);

    // Escaping Gas Vapor Cloud Ring
    const gasGeo = new THREE.RingGeometry(2.5, 12.5, 24);
    const gasMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
    });
    this.gasPlumeRing = new THREE.Mesh(gasGeo, gasMat);
    this.gasPlumeRing.rotation.x = -Math.PI / 2;
    this.gasPlumeRing.position.set(cx, cy + 0.45, cz);
    this.group.add(this.gasPlumeRing);

    const crystalGeo = new THREE.OctahedronGeometry(2.4, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x00ffcc,
      emissive: 0x00ccaa,
      emissiveIntensity: 2.2,
      roughness: 0.15,
      metalness: 0.9,
    });
    this.coreCrystal = new THREE.Mesh(crystalGeo, crystalMat);
    this.coreCrystal.position.set(cx, cy + 1.2, cz);
    this.coreCrystal.castShadow = true;
    this.group.add(this.coreCrystal);

    const alienLight = new THREE.PointLight(0x00ffcc, 3.5, 28, 1.5);
    alienLight.position.set(cx, cy + 2.0, cz);
    this.group.add(alienLight);

    const shardGeo = new THREE.DodecahedronGeometry(0.7, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x2e1d38,
      emissive: 0x6e22aa,
      emissiveIntensity: 0.8,
      roughness: 0.4,
      metalness: 0.8,
    });

    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2;
      const r = 4 + (i % 3) * 2.5;
      const sx = cx + Math.cos(angle) * r;
      const sz = cz + Math.sin(angle) * r;
      const sy = getTerrainHeight(sx, sz);

      const shard = new THREE.Mesh(shardGeo, shardMat);
      shard.name = `meteorite_ore_${i}`;
      shard.position.set(sx, sy + 0.35, sz);
      shard.rotation.set(Math.random(), Math.random(), Math.random());
      shard.castShadow = true;
      this.group.add(shard);
    }

    const particleCount = 45;
    const pGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = cx + (Math.random() - 0.5) * 5;
      positions[i * 3 + 1] = cy + Math.random() * 18;
      positions[i * 3 + 2] = cz + (Math.random() - 0.5) * 5;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0x444444,
      size: 2.2,
      transparent: true,
      opacity: 0.4,
    });
    this.smokeParticles = new THREE.Points(pGeo, pMat);
    this.group.add(this.smokeParticles);
  }

  public getInteractionPrompt(playerPos: THREE.Vector3): string | null {
    if (!this.isImpacted) return null;

    if (!this.cameramanFootageRecovered && Math.hypot(playerPos.x - this.footagePos.x, playerPos.z - this.footagePos.z) < 3.4) {
      return '[E] Recover Cameraman Owen Mercer’s Crater Impact Footage';
    }

    if (this.cameramanGroup && Math.hypot(playerPos.x - this.cameramanGroup.position.x, playerPos.z - this.cameramanGroup.position.z) < 3.4) {
      return '[E] Talk to Cameraman Owen Mercer (Filming ORION-9 Cordon)';
    }

    for (const v of this.exposedSixteen) {
      if (v.stage === 'stunned' && Math.hypot(playerPos.x - v.position[0], playerPos.z - v.position[2]) < 3.2) {
        return `[E] Triage ${v.name} (${v.role} · BIO-SHOCK ${Math.ceil(v.stunTimer)}s)`;
      }
    }

    if (Math.hypot(playerPos.x - this.craterCenter.x, playerPos.z - this.craterCenter.z) < 9.5) {
      return '[E] Scan Meteorite Crater Core & Escaping Crystalline Gas';
    }
    return null;
  }

  public handleInteract(playerPos: THREE.Vector3, engine: any): boolean {
    if (!this.isImpacted) return false;

    if (!this.cameramanFootageRecovered && Math.hypot(playerPos.x - this.footagePos.x, playerPos.z - this.footagePos.z) < 3.4) {
      soundEngine.playUIClick();
      this.cameramanFootageRecovered = true;
      if (this.footageGroup) this.footageGroup.visible = false;
      if (engine.storylineManager?.storyFlags) {
        engine.storylineManager.storyFlags.cameramanFootageRecovered = true;
      }
      engine.callbacks?.onPrologueSubtitle?.({
        speaker: 'Recovered Camera Footage',
        text: 'Raw video shows ORION-9 Commander Vance sealing Sector 4 as toxic vapor knocked out 16 bystanders.',
        duration: 5.5,
      });
      engine.callbacks?.onInteractionPrompt('Recovered Owen Mercer’s Impact Memory Card!');
      engine.storylineManager?.notifyMissionInteraction(playerPos, 1);
      engine.triggerAutoSave?.();
      return true;
    }

    if (this.cameramanGroup && Math.hypot(playerPos.x - this.cameramanGroup.position.x, playerPos.z - this.cameramanGroup.position.z) < 3.4) {
      soundEngine.playUIClick();
      engine.callbacks?.onPrologueSubtitle?.({
        speaker: 'Owen Mercer (Cameraman)',
        text: 'I got the impact, the 16 stunned civilians, and ORION-9’s 3 trucks arriving! Heading toward Oakridge Alley—don’t let Vance take my tape!',
        duration: 5.0,
      });
      engine.storylineManager?.notifyMissionInteraction(playerPos, 1);
      return true;
    }

    for (const v of this.exposedSixteen) {
      if (v.stage === 'stunned' && Math.hypot(playerPos.x - v.position[0], playerPos.z - v.position[2]) < 3.2) {
        soundEngine.playUIClick();
        engine.callbacks?.onPrologueSubtitle?.({
          speaker: `Medical Scan · ${v.name}`,
          text: `${v.role} suffering 60-second crystalline gas bio-shock (${Math.ceil(v.stunTimer)}s left before cellular conversion).`,
          duration: 4.5,
        });
        engine.storylineManager?.notifyMissionInteraction(playerPos, 1);
        return true;
      }
    }

    if (Math.hypot(playerPos.x - this.craterCenter.x, playerPos.z - this.craterCenter.z) < 9.5) {
      soundEngine.playUIClick();
      engine.callbacks?.onPrologueSubtitle?.({
        speaker: 'Sector 4 Crater Scan',
        text: 'Crater vents crystalline pathogen gas; telemetry counts five outer shards + an unknown sixth impact signature at AURELION.',
        duration: 5.0,
      });
      engine.storylineManager?.notifyMissionInteraction(playerPos, 1);
      return true;
    }

    return false;
  }

  public dispose() {
    this.scene.remove(this.group);
    if (this.emergencyResponseGroup) this.scene.remove(this.emergencyResponseGroup);
    if (this.meteorGroup) this.scene.remove(this.meteorGroup);
    this.group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    });
  }
}
