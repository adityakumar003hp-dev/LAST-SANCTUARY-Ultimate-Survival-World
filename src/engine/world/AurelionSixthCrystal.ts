import * as THREE from 'three';
import { getTerrainHeight } from '../Terrain';
import { UnifiedPhysicsManager } from '../physics/UnifiedPhysicsManager';
import { soundEngine } from '../../utils/audio';

export class AurelionSixthCrystal {
  public readonly root: THREE.Group;
  public readonly worldPos: THREE.Vector3;
  private readonly craterGroup: THREE.Group;
  private readonly crystalMesh: THREE.Mesh;
  private readonly resonanceRing: THREE.Mesh;
  private readonly consoleScreenMat: THREE.MeshStandardMaterial;
  private readonly crystalMat: THREE.MeshStandardMaterial;
  private readonly tripodGlowMat: THREE.MeshStandardMaterial;
  private readonly rebirthWaveMesh: THREE.Mesh;
  private readonly rebirthWaveMat: THREE.MeshBasicMaterial;
  private readonly skyBeamMesh: THREE.Mesh;
  private readonly disposedGeos: THREE.BufferGeometry[] = [];
  private readonly disposedMats: THREE.Material[] = [];

  public isDiscovered = false;
  public isAnalyzed = false;
  public isContainmentActive = false;
  public isFrequencyLocked = false;
  private pulseTime = 0;
  private rebirthWaveTimer = -1;

  constructor(private readonly scene: THREE.Scene) {
    // Ground-level Courtyard Lawn inside AURELION Compound:
    // Compound origin (-26, 0, 38), local (-16, 0, -28) -> world (-42, y, 10).
    const wx = -42;
    const wz = 10;
    const wy = getTerrainHeight(wx, wz);
    this.worldPos = new THREE.Vector3(wx, wy, wz);

    this.root = new THREE.Group();
    this.root.name = 'aurelion_sixth_crystal_site';
    this.root.position.copy(this.worldPos);
    this.scene.add(this.root);

    this.craterGroup = new THREE.Group();
    this.craterGroup.name = 'crystal_6_ground_containment';
    this.root.add(this.craterGroup);

    const concreteMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.85, metalness: 0.15 }));
    const basaltMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.95 }));
    const steelMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.4, metalness: 0.78 }));
    const hazardMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe6a119, roughness: 0.55, emissive: 0x3b2400, emissiveIntensity: 0.25 }));

    this.crystalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 2.2,
        roughness: 0.12,
        metalness: 0.85,
      })
    );
    this.consoleScreenMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      })
    );
    this.tripodGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.4,
      })
    );

    // 1. Sunken basalt basin & concrete containment collar (flush at ground level inside AURELION)
    const basinGeo = this.trackGeo(new THREE.RingGeometry(0.4, 3.1, 20));
    const basin = new THREE.Mesh(basinGeo, basaltMat);
    basin.rotation.x = -Math.PI / 2;
    basin.position.y = 0.08;
    basin.receiveShadow = true;
    this.craterGroup.add(basin);

    const collarGeo = this.trackGeo(new THREE.TorusGeometry(3.25, 0.24, 8, 24));
    const collar = new THREE.Mesh(collarGeo, concreteMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.22;
    this.craterGroup.add(collar);

    // 2. Buried Crystal 6 spire anchored into Aurelion bedrock
    const crystalGeo = this.trackGeo(new THREE.OctahedronGeometry(1.15, 0));
    this.crystalMesh = new THREE.Mesh(crystalGeo, this.crystalMat);
    this.crystalMesh.name = 'crystal_6_spire';
    this.crystalMesh.scale.set(0.9, 1.85, 0.9);
    this.crystalMesh.position.set(0, 1.15, 0);
    this.crystalMesh.castShadow = true;
    this.craterGroup.add(this.crystalMesh);

    // 3. Harmonic resonance halo ring
    const ringGeo = this.trackGeo(new THREE.TorusGeometry(1.75, 0.06, 8, 28));
    this.resonanceRing = new THREE.Mesh(ringGeo, this.tripodGlowMat);
    this.resonanceRing.rotation.x = Math.PI / 2;
    this.resonanceRing.position.y = 0.85;
    this.craterGroup.add(this.resonanceRing);

    // 4. Four Field Sensor Tripods & Hazard Posts around ground collar
    const postGeo = this.trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 1.15, 8));
    const tipGeo = this.trackGeo(new THREE.SphereGeometry(0.11, 8, 8));
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const px = Math.cos(ang) * 3.45;
      const pz = Math.sin(ang) * 3.45;
      const post = new THREE.Mesh(postGeo, hazardMat);
      post.position.set(px, 0.58, pz);
      this.craterGroup.add(post);

      const tip = new THREE.Mesh(tipGeo, this.tripodGlowMat);
      tip.position.set(px, 1.2, pz);
      this.craterGroup.add(tip);
    }

    // 5. Portable Analysis & Containment Console right next to collar
    const pedestalGeo = this.trackGeo(new THREE.BoxGeometry(1.1, 1.15, 0.65));
    const pedestal = new THREE.Mesh(pedestalGeo, steelMat);
    pedestal.position.set(3.8, 0.58, 1.4);
    pedestal.rotation.y = -Math.PI / 3;
    this.craterGroup.add(pedestal);

    const screenGeo = this.trackGeo(new THREE.BoxGeometry(0.92, 0.52, 0.08));
    const screen = new THREE.Mesh(screenGeo, this.consoleScreenMat);
    screen.position.set(3.8, 1.22, 1.4);
    screen.rotation.y = -Math.PI / 3;
    screen.rotation.x = -0.35;
    this.craterGroup.add(screen);

    // 6. Rebirth Expanding Harmonic Wave & Skyward Pillar (Ignited on Day 20 M199)
    this.rebirthWaveMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.0, side: THREE.DoubleSide })
    );
    this.rebirthWaveMesh = new THREE.Mesh(this.trackGeo(new THREE.RingGeometry(1.5, 3.2, 36)), this.rebirthWaveMat);
    this.rebirthWaveMesh.rotation.x = -Math.PI / 2;
    this.rebirthWaveMesh.position.y = 0.45;
    this.rebirthWaveMesh.visible = false;
    this.craterGroup.add(this.rebirthWaveMesh);

    this.skyBeamMesh = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.45, 1.35, 95, 16, 1, true)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.22, side: THREE.DoubleSide }))
    );
    this.skyBeamMesh.position.y = 48;
    this.skyBeamMesh.visible = false;
    this.craterGroup.add(this.skyBeamMesh);

    // Register small console collider so player walks cleanly around the spire
    const phys = UnifiedPhysicsManager.getInstance();
    phys?.registerBoxCollider('aurelion_crystal6_core', 'prop', [wx, wy + 1.0, wz], 2.2, 2.2, 2.2);
    phys?.registerBoxCollider('aurelion_crystal6_console', 'prop', [wx + 3.8, wy + 0.7, wz + 1.4], 1.2, 1.4, 1.0);

    this.setDiscovered(false, false);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposedMats.push(m);
    return m;
  }

  public setDiscovered(discovered: boolean, frequencyLocked: boolean = false) {
    this.isDiscovered = discovered;
    this.isFrequencyLocked = frequencyLocked;
    this.craterGroup.visible = discovered;
  }

  public triggerRebirthPulse() {
    this.setDiscovered(true, true);
    this.rebirthWaveTimer = 0.001;
    this.rebirthWaveMesh.visible = true;
    this.rebirthWaveMesh.scale.setScalar(1);
    this.skyBeamMesh.visible = true;
  }

  public update(delta: number, playerPos: THREE.Vector3) {
    if (!this.isDiscovered) return;
    const distSq =
      (playerPos.x - this.worldPos.x) * (playerPos.x - this.worldPos.x) +
      (playerPos.z - this.worldPos.z) * (playerPos.z - this.worldPos.z);
    if (distSq > 140 * 140) {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;
    this.pulseTime += delta;
    this.crystalMesh.rotation.y += delta * (this.isFrequencyLocked ? 1.1 : 0.45);
    this.resonanceRing.rotation.z += delta * 0.7;
    this.crystalMat.emissiveIntensity = (this.isFrequencyLocked ? 2.8 : 1.7) + Math.sin(this.pulseTime * 3.0) * 0.55;

    if (this.rebirthWaveTimer > 0) {
      this.rebirthWaveTimer += delta;
      const progress = Math.min(1, this.rebirthWaveTimer / 5.5);
      const scale = 1 + progress * 48;
      this.rebirthWaveMesh.scale.setScalar(scale);
      this.rebirthWaveMat.opacity = Math.max(0, (1 - progress) * 0.65);
      if (progress >= 1) {
        this.rebirthWaveTimer = -1;
        this.rebirthWaveMesh.visible = false;
      }
    }
  }

  public getInteractionPrompt(playerPos: THREE.Vector3, campaignDay: number, missionNumber: number): string | null {
    if (Math.abs(playerPos.y - this.worldPos.y) > 4.0) return null;
    const dist = Math.hypot(playerPos.x - this.worldPos.x, playerPos.z - this.worldPos.z);
    if (dist > 5.5) return null;

    if (!this.isDiscovered && campaignDay < 5 && missionNumber < 40) {
      return null;
    }
    if (missionNumber === 198) {
      return '[E] Open Rebirth Directive Console (Choose Humanity’s Future)';
    }
    if (missionNumber >= 199) {
      return '[E] Ignite Unified Crystal 6 Rebirth Pulse (Inside AURELION)';
    }
    if (campaignDay >= 14 || missionNumber >= 133) {
      return '[E] Synchronize Crystal 6 Harmonic Telemetry with Facility Chambers 1–5';
    }
    return '[E] Inspect & Analyze Crystal 6 (Ground-Level Aurelion Containment)';
  }

  public handleInteract(playerPos: THREE.Vector3, engine: any): boolean {
    const day = engine.storylineManager?.campaignDay ?? 1;
    const mission = engine.storylineManager?.currentMissionNumber ?? 1;
    const prompt = this.getInteractionPrompt(playerPos, day, mission);
    if (!prompt) return false;

    soundEngine.playUIClick();
    this.setDiscovered(true, this.isFrequencyLocked || mission >= 136);
    this.isAnalyzed = true;
    this.isContainmentActive = true;

    if (engine.storylineManager?.storyFlags?.crystals) {
      engine.storylineManager.storyFlags.crystals.c6_at_aurelion = true;
      engine.storylineManager.storyFlags.crystals.c6_analyzed = true;
      if (mission >= 133) {
        engine.storylineManager.storyFlags.crystals.c6_frequency_locked = true;
        this.isFrequencyLocked = true;
      }
    }

    if (mission === 198) {
      engine.callbacks?.onOpenEndingModal?.();
      return true;
    }

    if (mission >= 199) {
      this.triggerRebirthPulse();
      engine.weatherManager?.setWeather?.('clear');
      engine.callbacks?.onPrologueSubtitle?.({
        speaker: 'AURELION HARMONIC CORE',
        text: 'Crystal 6 (Aurelion Bedrock) & Crystals 1–5 (Outpost 7) locked at 100% — Basin atmospheric cure pulse emitted!',
        duration: 5.5,
      });
      engine.callbacks?.onInteractionPrompt('REBIRTH PULSE IGNITED — Crystal 6 unified with Facility Chambers 1–5!');
    } else if (mission >= 133) {
      engine.callbacks?.onPrologueSubtitle?.({
        speaker: 'Dr. Maya',
        text: 'Harmonic uplink locked! Chambers 1–5 at the Crystal Research Facility are receiving Crystal 6’s stabilization key.',
        duration: 5.0,
      });
      engine.callbacks?.onInteractionPrompt('Crystal 6 Resonance Synced with Remote Facility (Stays anchored in AURELION)');
    } else {
      engine.callbacks?.onPrologueSubtitle?.({
        speaker: 'Dr. Maya',
        text: 'Crystal 6 is fused into AURELION’s bedrock at ground level—it cannot be moved, and it shields the compound.',
        duration: 5.0,
      });
      engine.callbacks?.onInteractionPrompt('Crystal 6 Scanned — Permanently Anchored at Ground Level inside AURELION');
    }

    engine.storylineManager?.notifyMissionInteraction(playerPos, 1);
    engine.triggerAutoSave?.();
    return true;
  }

  public dispose() {
    this.scene.remove(this.root);
    this.disposedGeos.forEach((g) => g.dispose());
    this.disposedMats.forEach((m) => m.dispose());
  }
}
