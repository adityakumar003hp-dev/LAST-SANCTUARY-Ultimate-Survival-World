import * as THREE from 'three';
import { LANDMARK_DEFINITIONS, getLandmarkById } from './LandmarkCatalog';
import {
  LandmarkDefinition,
  LandmarkFloorId,
  LandmarkRuntimeRecord,
  LandmarkSaveState,
  LandmarkTerminalSnapshot,
} from './LandmarkTypes';
import { BuiltLandmarkExterior, buildLandmarkExterior } from './LandmarkExteriorBuilder';
import { BuiltLandmarkInterior, buildLandmarkInterior } from './LandmarkInteriorBuilder';
import { LandmarkEntitiesManager } from './LandmarkEntitiesManager';
import { ZombieManager } from '../ZombieManager';
import { PlayerStats } from '../../types/game';
import { soundEngine } from '../../utils/audio';

const EXTERIOR_LOAD_DIST = 360;
const EXTERIOR_UNLOAD_DIST = 440;
const EXTERIOR_DETAIL_DIST = 190;
const INTERIOR_LOAD_DIST = 105;
const INTERIOR_UNLOAD_DIST = 138;

export interface LandmarkInteractionCallbacks {
  onPrompt: (msg: string) => void;
  onSubtitle: (speaker: string, role: string, text: string) => void;
  onItemCollected: (itemId: string, count: number) => void;
  onAddXP: (xp: number) => void;
  onOpenTerminal: (snapshot: LandmarkTerminalSnapshot) => void;
  onBoostPowerGrid?: (amount: number) => void;
  onBoostWaterSupply?: (liters: number) => void;
}

function createDefaultRecord(): LandmarkRuntimeRecord {
  return {
    discovered: false,
    exploredFloors: [],
    exploredRooms: [],
    unlockedDoors: [],
    openedDoors: [],
    lootedContainers: [],
    activatedMachinery: [],
    powerRestored: false,
    securityDisarmed: false,
    alarmsSilenced: false,
    completedObjectives: [],
    rescuedNpcIds: [],
    clearedZones: [],
    discoveredSecrets: [],
    collectedDocuments: [],
    elevatorFloorIndex: 0,
  };
}

export class LandmarkManager {
  private readonly scene: THREE.Scene;
  private readonly entitiesMgr: LandmarkEntitiesManager;
  private readonly exteriors = new Map<string, BuiltLandmarkExterior>();
  private readonly interiors = new Map<string, BuiltLandmarkInterior>();
  private readonly records = new Map<string, LandmarkRuntimeRecord>();
  private readonly collectedKeycards = new Set<string>();

  private activeLandmarkId: string | null = null;
  private hazardTimer = 0;
  private streamCheckTimer = 0;

  constructor(scene: THREE.Scene, initialSave?: LandmarkSaveState) {
    this.scene = scene;
    this.entitiesMgr = new LandmarkEntitiesManager(scene);

    for (const lm of LANDMARK_DEFINITIONS) {
      this.records.set(lm.id, createDefaultRecord());
    }
    if (initialSave) {
      this.importSaveData(initialSave);
    }
  }

  public getRecord(landmarkId: string): LandmarkRuntimeRecord {
    let rec = this.records.get(landmarkId);
    if (!rec) {
      rec = createDefaultRecord();
      this.records.set(landmarkId, rec);
    }
    return rec;
  }

  public getAllKeycards(): string[] {
    return Array.from(this.collectedKeycards);
  }

  public hasKeycard(keycardId?: string): boolean {
    if (!keycardId) return true;
    return this.collectedKeycards.has(keycardId);
  }

  public grantKeycard(keycardId: string): boolean {
    if (this.collectedKeycards.has(keycardId)) return false;
    this.collectedKeycards.add(keycardId);
    return true;
  }

  public update(
    delta: number,
    playerPos: THREE.Vector3,
    playerStats: PlayerStats,
    zombieMgr: ZombieManager | null,
    callbacks: LandmarkInteractionCallbacks
  ): void {
    this.streamCheckTimer += delta;
    const doStreamCheck = this.streamCheckTimer >= 0.35;
    if (doStreamCheck) {
      this.streamCheckTimer = 0;
    }

    let nearestId: string | null = null;
    let nearestDist = Infinity;

    for (let i = 0; i < LANDMARK_DEFINITIONS.length; i++) {
      const lm = LANDMARK_DEFINITIONS[i];
      const dx = playerPos.x - lm.worldX;
      const dz = playerPos.z - lm.worldZ;
      const dist = Math.hypot(dx, dz);

      if (dist < nearestDist) {
        nearestDist = dist;
        nearestId = lm.id;
      }

      // 1. Exterior streaming with hysteresis
      const ext = this.exteriors.get(lm.id);
      if (doStreamCheck) {
        if (!ext && dist <= EXTERIOR_LOAD_DIST) {
          const built = buildLandmarkExterior(lm);
          this.scene.add(built.group);
          this.exteriors.set(lm.id, built);
        } else if (ext && dist >= EXTERIOR_UNLOAD_DIST) {
          this.scene.remove(ext.group);
          ext.dispose();
          this.exteriors.delete(lm.id);
        } else if (ext) {
          ext.detailGroup.visible = dist <= EXTERIOR_DETAIL_DIST;
        }
      }

      // Animate nearby exterior radar dishes / beacon / clarifiers
      if (ext && dist <= EXTERIOR_DETAIL_DIST) {
        for (let a = 0; a < ext.animatedParts.length; a++) {
          const ap = ext.animatedParts[a];
          if (ap.axis === 'y') ap.mesh.rotation.y += ap.speed * delta;
          else ap.mesh.rotation.z += ap.speed * delta;
        }
      }

      // 2. Interior & Entities streaming with hysteresis
      const intr = this.interiors.get(lm.id);
      const rec = this.getRecord(lm.id);

      if (doStreamCheck) {
        if (!intr && dist <= INTERIOR_LOAD_DIST) {
          const builtInt = buildLandmarkInterior(lm, rec);
          this.scene.add(builtInt.group);
          this.interiors.set(lm.id, builtInt);
          this.entitiesMgr.spawnForLandmark(lm, rec, zombieMgr);
        } else if (intr && dist >= INTERIOR_UNLOAD_DIST) {
          this.entitiesMgr.despawnForLandmark(lm.id, zombieMgr);
          this.scene.remove(intr.group);
          intr.dispose();
          this.interiors.delete(lm.id);
        }
      }

      if (intr) {
        intr.updateVisuals(delta, rec, playerPos);
      }

      // 3. Discovery & Room/Floor exploration tracking
      if (dist <= lm.padRadius + 4) {
        if (!rec.discovered) {
          rec.discovered = true;
          rec.discoveredAt = Date.now();
          this.evaluateObjectives(lm, rec, callbacks);
          callbacks.onAddXP(120);
          callbacks.onPrompt(`DISCOVERED #${lm.index}: ${lm.name} (+120 XP)`);
          soundEngine.playDawnVictoryChime();
        }

        const lx = playerPos.x - lm.worldX;
        const lz = playerPos.z - lm.worldZ;
        const ly = playerPos.y - lm.padElevation;
        if (Math.abs(lx) <= lm.footprintHalfW + 0.5 && Math.abs(lz) <= lm.footprintHalfD + 0.5) {
          for (const fl of lm.floors) {
            if (ly >= fl.floorY - 0.8 && ly <= fl.floorY + fl.ceilingH) {
              if (!rec.exploredFloors.includes(fl.id)) {
                rec.exploredFloors.push(fl.id);
              }
              for (const rm of fl.rooms) {
                if (lx >= rm.minX && lx <= rm.maxX && lz >= rm.minZ && lz <= rm.maxZ) {
                  if (!rec.exploredRooms.includes(rm.id)) {
                    rec.exploredRooms.push(rm.id);
                    callbacks.onAddXP(25);
                  }
                }
              }
              break;
            }
          }
        }
      }
    }

    this.activeLandmarkId = nearestDist <= INTERIOR_LOAD_DIST ? nearestId : null;

    // 4. Entities update & kill tracking
    this.entitiesMgr.update(delta, playerPos, zombieMgr, (lmId, infSpecId) => {
      const lm = getLandmarkById(lmId);
      const rec = this.getRecord(lmId);
      if (!rec.clearedZones.includes(infSpecId)) {
        rec.clearedZones.push(infSpecId);
        if (lm) {
          this.evaluateObjectives(lm, rec, callbacks);
        }
      }
    });

    // 5. Hazard simulation inside active landmarks
    if (this.activeLandmarkId) {
      this.updateActiveHazards(delta, this.activeLandmarkId, playerPos, playerStats, callbacks);
    }
  }

  private updateActiveHazards(
    delta: number,
    landmarkId: string,
    playerPos: THREE.Vector3,
    playerStats: PlayerStats,
    callbacks: LandmarkInteractionCallbacks
  ): void {
    const lm = getLandmarkById(landmarkId);
    if (!lm || lm.hazard === 'none') return;
    const rec = this.getRecord(landmarkId);
    const lx = playerPos.x - lm.worldX;
    const lz = playerPos.z - lm.worldZ;
    if (Math.abs(lx) > lm.footprintHalfW + 8 && Math.abs(lz) > lm.footprintHalfD + 8) return;

    // Check if hazard is mitigated (restoring power activates HEPA scrubbers/coolant/breakers)
    const mitigatedByPower =
      rec.powerRestored && (lm.hazard === 'toxic_spores' || lm.hazard === 'electrified' || lm.hazard === 'radiation');
    const mitigatedByAlarm = rec.alarmsSilenced && lm.hazard === 'lockdown_alarm';
    if (mitigatedByPower || mitigatedByAlarm) return;

    this.hazardTimer += delta;
    if (this.hazardTimer < 1.2) return;
    this.hazardTimer = 0;

    const hasMask = playerStats.equippedMaskId === 'gas_mask';
    if (lm.hazard === 'radiation') {
      if (!hasMask) {
        playerStats.radiationExposure = Math.min(100, (playerStats.radiationExposure ?? 0) + 1.8);
        playerStats.health = Math.max(1, playerStats.health - 1.2);
        callbacks.onPrompt(`HAZARD [${lm.shortName}]: Radiation Leak! Equip CBRN Gas Mask or restore B1 coolant power.`);
      }
    } else if (lm.hazard === 'toxic_spores' || lm.hazard === 'biohazard') {
      if (!hasMask) {
        playerStats.infection = Math.min(100, playerStats.infection + 1.4);
        playerStats.health = Math.max(1, playerStats.health - 1.0);
        callbacks.onPrompt(`HAZARD [${lm.shortName}]: Airborne Spores! Equip CBRN Mask or restore HEPA generator.`);
      }
    } else if (lm.hazard === 'electrified') {
      if (playerPos.y < lm.padElevation - 0.5) {
        playerStats.health = Math.max(1, playerStats.health - 1.5);
        callbacks.onPrompt(`HAZARD [${lm.shortName}]: Live Arcing Cable in B1! Activate stabilizer generator.`);
      }
    }
  }

  public getFloorElevationAt(worldX: number, worldY: number, worldZ: number): number | null {
    for (const intr of this.interiors.values()) {
      const y = intr.getFloorElevationAt(worldX, worldY, worldZ);
      if (y !== null) return y;
    }
    return null;
  }

  public getInteriorEnvelopeAt(worldX: number, worldY: number, worldZ: number) {
    for (const intr of this.interiors.values()) {
      const env = intr.getInteriorEnvelopeAt(worldX, worldY, worldZ);
      if (env) return env;
    }
    return null;
  }

  public getNearestPrompt(playerPos: THREE.Vector3): string | null {
    const npcHit = this.entitiesMgr.getNearestNpc(playerPos, 3.2);
    if (npcHit) {
      return npcHit.npc.spec.rescuable
        ? `[E] Talk / Evacuate ${npcHit.npc.spec.name} (${npcHit.npc.spec.role})`
        : `[E] Speak with ${npcHit.npc.spec.name} (${npcHit.npc.spec.role})`;
    }

    const intHit = this.findNearestInteractable(playerPos, 3.0);
    if (!intHit) return null;

    const { landmark, spec } = intHit;
    const rec = this.getRecord(landmark.id);
    if (spec.kind === 'locked_door') {
      if (rec.unlockedDoors.includes(spec.roomId)) return `[E] Open / Close ${spec.label}`;
      return `[E] Unlock ${spec.label} (${spec.requiredKeycardLabel ?? 'Keycard Required'})`;
    }
    if (spec.kind === 'secret_door') {
      return rec.discoveredSecrets.includes(spec.roomId)
        ? `[E] ${spec.label} (Open)`
        : `[E] Inspect Wall Panel (${spec.label})`;
    }
    if (spec.kind === 'container' || spec.kind === 'locker' || spec.kind === 'safe') {
      return rec.lootedContainers.includes(spec.id)
        ? `${spec.label} (Empty — Already Searched)`
        : `[E] Search ${spec.label}`;
    }
    if (spec.kind === 'generator') {
      return rec.powerRestored
        ? `${spec.label} (ONLINE)`
        : `[E] Start ${spec.label} (Restore Building Power)`;
    }
    if (spec.kind === 'elevator') {
      return `[E] Use ${spec.label}`;
    }
    if (spec.kind === 'terminal' || spec.kind === 'security_panel') {
      return `[E] Access ${spec.label}`;
    }
    return `[E] Use ${spec.label}`;
  }

  private findNearestInteractable(playerPos: THREE.Vector3, maxDist = 3.0) {
    let best: { landmark: LandmarkDefinition; spec: LandmarkDefinition['interactables'][number]; dist: number } | null = null;
    for (const intr of this.interiors.values()) {
      const lm = intr.landmark;
      const floorYMap = new Map<string, number>();
      lm.floors.forEach((f) => floorYMap.set(f.id, f.floorY));

      for (const spec of lm.interactables) {
        const wy = lm.padElevation + (floorYMap.get(spec.floor) ?? 0.24);
        if (Math.abs(wy - playerPos.y) > 2.2) continue;
        const wx = lm.worldX + spec.localX;
        const wz = lm.worldZ + spec.localZ;
        const d = Math.hypot(wx - playerPos.x, wz - playerPos.z);
        if (d < maxDist && (!best || d < best.dist)) {
          best = { landmark: lm, spec, dist: d };
        }
      }
    }
    return best;
  }

  public handleInteract(
    playerPos: THREE.Vector3,
    playerStats: PlayerStats,
    callbacks: LandmarkInteractionCallbacks
  ): boolean {
    // 1. Friendly / Rescuable NPC interaction
    const npcHit = this.entitiesMgr.getNearestNpc(playerPos, 3.2);
    if (npcHit) {
      const { landmarkId, npc } = npcHit;
      const lm = getLandmarkById(landmarkId);
      const rec = this.getRecord(landmarkId);
      const line = npc.spec.dialogue[Math.floor(Math.random() * npc.spec.dialogue.length)];
      callbacks.onSubtitle(npc.spec.name, npc.spec.role, line);
      soundEngine.playUIClick();

      if (npc.spec.giftKeycardId && this.grantKeycard(npc.spec.giftKeycardId)) {
        callbacks.onPrompt(`Received ${npc.spec.giftKeycardLabel ?? npc.spec.giftKeycardId}!`);
      }

      if (npc.spec.rescuable && !rec.rescuedNpcIds.includes(npc.spec.id)) {
        rec.rescuedNpcIds.push(npc.spec.id);
        for (const rew of npc.spec.rescueRewardItems ?? []) {
          callbacks.onItemCollected(rew.itemId, rew.count);
        }
        callbacks.onAddXP(110);
        callbacks.onPrompt(`${npc.spec.name} escorted to safety! (+110 XP & Survival Supplies)`);
        this.entitiesMgr.removeNpcVisual(landmarkId, npc.spec.id);
        if (lm) this.evaluateObjectives(lm, rec, callbacks);
      }
      return true;
    }

    // 2. Facility Interactive Object / Door / Machinery
    const hit = this.findNearestInteractable(playerPos, 3.0);
    if (!hit) return false;

    const { landmark: lm, spec } = hit;
    const rec = this.getRecord(lm.id);
    soundEngine.playUIClick();

    if (spec.kind === 'locked_door') {
      if (rec.unlockedDoors.includes(spec.roomId)) {
        const idx = rec.openedDoors.indexOf(spec.roomId);
        if (idx >= 0) rec.openedDoors.splice(idx, 1);
        else rec.openedDoors.push(spec.roomId);
        soundEngine.playDoorOpenClose(idx < 0);
        return true;
      }
      if (this.hasKeycard(spec.requiredKeycardId)) {
        rec.unlockedDoors.push(spec.roomId);
        rec.openedDoors.push(spec.roomId);
        soundEngine.playDoorOpenClose(true);
        callbacks.onAddXP(75);
        callbacks.onPrompt(`Unlocked ${spec.label} using ${spec.requiredKeycardLabel ?? 'Keycard'}! (+75 XP)`);
        this.evaluateObjectives(lm, rec, callbacks);
      } else {
        callbacks.onPrompt(`LOCKED: Requires ${spec.requiredKeycardLabel ?? spec.requiredKeycardId}. Search lockers/offices in ${lm.shortName}!`);
      }
      return true;
    }

    if (spec.kind === 'secret_door') {
      if (!rec.discoveredSecrets.includes(spec.roomId)) {
        if (spec.requiredKeycardId && !this.hasKeycard(spec.requiredKeycardId)) {
          callbacks.onPrompt(`SEALED PANEL: Requires ${spec.requiredKeycardLabel ?? 'Clearance Card'}.`);
          return true;
        }
        rec.discoveredSecrets.push(spec.roomId);
        rec.openedDoors.push(spec.roomId);
        soundEngine.playVaultDoorThud();
        callbacks.onAddXP(160);
        callbacks.onPrompt(`SECRET ROOM DISCOVERED: ${spec.label}! (+160 XP)`);
        this.evaluateObjectives(lm, rec, callbacks);
      } else {
        const idx = rec.openedDoors.indexOf(spec.roomId);
        if (idx >= 0) rec.openedDoors.splice(idx, 1);
        else rec.openedDoors.push(spec.roomId);
      }
      return true;
    }

    if (spec.kind === 'generator') {
      if (!rec.powerRestored) {
        rec.powerRestored = true;
        if (!rec.activatedMachinery.includes(spec.id)) rec.activatedMachinery.push(spec.id);
        callbacks.onAddXP(140);
        if (lm.hasPowerGridLink) {
          callbacks.onBoostPowerGrid?.(0.18);
          callbacks.onPrompt(`${spec.label}: ONLINE! Building & Regional Grid stabilized (+140 XP)`);
        } else {
          callbacks.onPrompt(`${spec.label}: ONLINE! Elevators, lights & filtration systems restored (+140 XP)`);
        }
        this.evaluateObjectives(lm, rec, callbacks);
      } else {
        callbacks.onPrompt(`${spec.label} is already running cleanly.`);
      }
      return true;
    }

    if (spec.kind === 'elevator') {
      if (lm.requiresPowerForElevator && !rec.powerRestored) {
        callbacks.onPrompt(`ELEVATOR OFFLINE: Restore ${lm.shortName} backup generator first (or use Stairwell).`);
        return true;
      }
      callbacks.onOpenTerminal(this.getTerminalSnapshot(lm.id, playerPos));
      return true;
    }

    if (spec.kind === 'terminal' || spec.kind === 'security_panel') {
      if (spec.kind === 'security_panel' && (!rec.securityDisarmed || !rec.alarmsSilenced)) {
        rec.securityDisarmed = true;
        rec.alarmsSilenced = true;
        if (!rec.activatedMachinery.includes(spec.id)) rec.activatedMachinery.push(spec.id);
        callbacks.onAddXP(65);
        this.evaluateObjectives(lm, rec, callbacks);
      }
      callbacks.onOpenTerminal(this.getTerminalSnapshot(lm.id, playerPos));
      return true;
    }

    if (spec.kind === 'container' || spec.kind === 'locker' || spec.kind === 'safe') {
      if (rec.lootedContainers.includes(spec.id)) {
        callbacks.onPrompt(`${spec.label} has already been looted.`);
        return true;
      }
      rec.lootedContainers.push(spec.id);
      const rewards: string[] = [];
      for (const item of spec.lootTable ?? [{ itemId: 'canned_beans', count: 2 }, { itemId: 'electronic_parts', count: 3 }]) {
        callbacks.onItemCollected(item.itemId, item.count);
        rewards.push(`${item.count}x ${item.itemId.replace(/_/g, ' ')}`);
      }
      if (spec.keycardRewardId && this.grantKeycard(spec.keycardRewardId)) {
        rewards.push(spec.keycardRewardLabel ?? spec.keycardRewardId);
      }
      callbacks.onAddXP(55);
      callbacks.onPrompt(`Searched ${spec.label}: +${rewards.join(', ')}`);
      return true;
    }

    if (spec.kind === 'document') {
      const already = rec.collectedDocuments.some((d) => d.id === spec.id);
      if (!already && spec.documentTitle && spec.documentBody) {
        rec.collectedDocuments.push({ id: spec.id, title: spec.documentTitle, body: spec.documentBody });
        callbacks.onAddXP(70);
      }
      if (spec.keycardRewardId && this.grantKeycard(spec.keycardRewardId)) {
        callbacks.onPrompt(`Found ${spec.keycardRewardLabel}!`);
      }
      callbacks.onSubtitle(
        spec.documentTitle || spec.label,
        `${lm.shortName} Archive Record`,
        spec.documentBody || 'Recovered facility dossier logged in terminal archive.'
      );
      this.evaluateObjectives(lm, rec, callbacks);
      return true;
    }

    if (spec.requiresPower && !rec.powerRestored) {
      callbacks.onPrompt(`${spec.label} requires building power! Activate the generator first.`);
      return true;
    }

    if (spec.kind === 'medical_equipment') {
      playerStats.health = Math.min(playerStats.maxHealth, playerStats.health + 55);
      playerStats.infection = Math.max(0, playerStats.infection - 35);
      if (!rec.activatedMachinery.includes(spec.id)) {
        rec.activatedMachinery.push(spec.id);
        callbacks.onAddXP(65);
      }
      callbacks.onPrompt(`${spec.label}: Treated wounds (+55 HP, -35% Infection).`);
      this.evaluateObjectives(lm, rec, callbacks);
      return true;
    }

    if (spec.kind === 'lab_equipment') {
      if (!rec.activatedMachinery.includes(spec.id)) {
        rec.activatedMachinery.push(spec.id);
        callbacks.onItemCollected('antibiotic_shot', 1);
        callbacks.onAddXP(85);
        if (spec.keycardRewardId && this.grantKeycard(spec.keycardRewardId)) {
          callbacks.onPrompt(`${spec.label}: Synthesized +1 Antidote & recovered ${spec.keycardRewardLabel}!`);
        } else {
          callbacks.onPrompt(`${spec.label}: Analysis complete (+1 Broad-Spectrum Antidote, +85 XP).`);
        }
        this.evaluateObjectives(lm, rec, callbacks);
      } else {
        callbacks.onPrompt(`${spec.label} cycle already completed.`);
      }
      return true;
    }

    if (spec.kind === 'water_pump') {
      if (!rec.activatedMachinery.includes(spec.id)) {
        rec.activatedMachinery.push(spec.id);
        callbacks.onItemCollected('clean_water', 3);
        callbacks.onBoostWaterSupply?.(120);
        callbacks.onAddXP(80);
        callbacks.onPrompt(`${spec.label}: Filtration ONLINE! Filled +3 Purified Canteens (+80 XP).`);
        this.evaluateObjectives(lm, rec, callbacks);
      } else {
        playerStats.thirst = Math.min(100, playerStats.thirst + 35);
        callbacks.onPrompt(`${spec.label}: Drank filtered water (+35% Thirst).`);
      }
      return true;
    }

    if (spec.kind === 'industrial_machine') {
      if (!rec.activatedMachinery.includes(spec.id)) {
        rec.activatedMachinery.push(spec.id);
        callbacks.onItemCollected('metal_scrap', 5);
        callbacks.onItemCollected('electronic_parts', 4);
        callbacks.onAddXP(80);
        callbacks.onPrompt(`${spec.label}: Salvaged +5 Metal Scrap & +4 Circuit Components (+80 XP).`);
        this.evaluateObjectives(lm, rec, callbacks);
      } else {
        callbacks.onPrompt(`${spec.label} fabrication batch already collected.`);
      }
      return true;
    }

    if (spec.kind === 'radio' || spec.kind === 'telescope' || spec.kind === 'electrical_panel') {
      if (!rec.activatedMachinery.includes(spec.id)) {
        rec.activatedMachinery.push(spec.id);
        callbacks.onAddXP(110);
        if (spec.keycardRewardId && this.grantKeycard(spec.keycardRewardId)) {
          callbacks.onPrompt(`${spec.label}: Activated & retrieved ${spec.keycardRewardLabel} (+110 XP)!`);
        } else {
          callbacks.onPrompt(`${spec.label}: Activated & logged telemetry (+110 XP)!`);
        }
        this.evaluateObjectives(lm, rec, callbacks);
      } else {
        callbacks.onPrompt(`${spec.label}: Signal online.`);
      }
      return true;
    }

    return false;
  }

  public selectElevatorFloor(
    landmarkId: string,
    targetFloorIndex: number,
    playerPos: THREE.Vector3
  ): { ok: boolean; message: string } {
    const lm = getLandmarkById(landmarkId);
    if (!lm) return { ok: false, message: 'Landmark not found.' };
    const rec = this.getRecord(landmarkId);
    if (lm.requiresPowerForElevator && !rec.powerRestored) {
      return { ok: false, message: 'Elevator requires building power to operate.' };
    }
    const targetFloor = lm.floors[targetFloorIndex];
    if (!targetFloor) return { ok: false, message: 'Invalid floor selection.' };
    if (targetFloor.lockedByDefault && !this.hasKeycard(targetFloor.requiredKeycardId)) {
      return {
        ok: false,
        message: `Access restricted: requires ${targetFloor.requiredKeycardId ?? 'Authorization Keycard'}.`,
      };
    }

    rec.elevatorFloorIndex = targetFloorIndex;
    const intr = this.interiors.get(landmarkId);
    if (intr) {
      const lx = playerPos.x - lm.worldX;
      const lz = playerPos.z - lm.worldZ;
      const elev = targetFloor.elevatorRect ?? { minX: -6.3, maxX: -3.1, minZ: -1.5, maxZ: 1.5 };
      // If player is inside or standing right at the elevator shaft on any floor, move player cleanly with cab
      if (lx >= elev.minX - 1.5 && lx <= elev.maxX + 1.5 && lz >= elev.minZ - 1.5 && lz <= elev.maxZ + 1.5) {
        intr.snapElevatorToFloor(targetFloor.floorY);
        playerPos.x = lm.worldX + (elev.minX + elev.maxX) * 0.5;
        playerPos.z = lm.worldZ + (elev.minZ + elev.maxZ) * 0.5;
        playerPos.y = lm.padElevation + targetFloor.floorY + 0.08;
      }
    }
    return { ok: true, message: `Elevator dispatched to ${targetFloor.label}.` };
  }

  public disarmLandmarkSecurity(landmarkId: string): boolean {
    const rec = this.getRecord(landmarkId);
    rec.securityDisarmed = true;
    rec.alarmsSilenced = true;
    return true;
  }

  private evaluateObjectives(
    lm: LandmarkDefinition,
    rec: LandmarkRuntimeRecord,
    callbacks: LandmarkInteractionCallbacks
  ): void {
    for (const obj of lm.objectives) {
      if (rec.completedObjectives.includes(obj.id)) continue;
      let done = false;
      if (obj.kind === 'discover') done = rec.discovered;
      else if (obj.kind === 'restore_power') done = rec.powerRestored;
      else if (obj.kind === 'clear_infected') done = rec.clearedZones.length >= obj.targetCount;
      else if (obj.kind === 'rescue_npc') done = rec.rescuedNpcIds.length >= obj.targetCount;
      else if (obj.kind === 'find_secret') done = rec.discoveredSecrets.length >= obj.targetCount;
      else if (obj.kind === 'activate_system') done = rec.activatedMachinery.length >= obj.targetCount;
      else if (obj.kind === 'collect_intel') done = rec.collectedDocuments.length >= obj.targetCount;

      if (done) {
        rec.completedObjectives.push(obj.id);
        callbacks.onAddXP(125);
        callbacks.onPrompt(`OBJECTIVE COMPLETE [${lm.shortName}]: ${obj.title} (+125 XP)`);
      }
    }
  }

  public getTerminalSnapshot(landmarkId: string, playerPos: THREE.Vector3): LandmarkTerminalSnapshot {
    const lm = getLandmarkById(landmarkId) ?? LANDMARK_DEFINITIONS[0];
    const rec = this.getRecord(lm.id);
    const ly = playerPos.y - lm.padElevation;
    let currentFloorId: LandmarkFloorId = 'F1';
    let bestDiff = Infinity;
    for (const fl of lm.floors) {
      const diff = Math.abs(ly - fl.floorY);
      if (diff < bestDiff) {
        bestDiff = diff;
        currentFloorId = fl.id;
      }
    }
    const elevFl = lm.floors[Math.min(lm.floors.length - 1, Math.max(0, rec.elevatorFloorIndex))];
    return {
      landmarkId: lm.id,
      index: lm.index,
      name: lm.name,
      category: lm.category,
      description: lm.description,
      hazard: lm.hazard,
      powerRestored: rec.powerRestored,
      securityDisarmed: rec.securityDisarmed,
      alarmsSilenced: rec.alarmsSilenced,
      currentFloorId,
      elevatorFloorId: elevFl?.id ?? 'F1',
      requiresPowerForElevator: lm.requiresPowerForElevator,
      floors: lm.floors,
      interactables: lm.interactables,
      record: { ...rec },
      collectedKeycards: Array.from(this.collectedKeycards),
      objectives: lm.objectives,
      npcsRemaining: lm.npcs.filter((n) => n.rescuable && !rec.rescuedNpcIds.includes(n.id)).length,
      infectedRemaining: Math.max(0, lm.infected.length - rec.clearedZones.length),
    };
  }

  public getMapSummaries(): Array<{
    id: string;
    index: number;
    name: string;
    shortName: string;
    category: LandmarkDefinition['category'];
    worldX: number;
    worldZ: number;
    discovered: boolean;
    powerRestored: boolean;
    exploredRoomsCount: number;
    totalRoomsCount: number;
    completedObjectivesCount: number;
    totalObjectivesCount: number;
  }> {
    return LANDMARK_DEFINITIONS.map((lm) => {
      const rec = this.getRecord(lm.id);
      const totalRoomsCount = lm.floors.reduce((s, f) => s + f.rooms.length, 0);
      return {
        id: lm.id,
        index: lm.index,
        name: lm.name,
        shortName: lm.shortName,
        category: lm.category,
        worldX: lm.worldX,
        worldZ: lm.worldZ,
        discovered: rec.discovered,
        powerRestored: rec.powerRestored,
        exploredRoomsCount: rec.exploredRooms.length,
        totalRoomsCount,
        completedObjectivesCount: rec.completedObjectives.length,
        totalObjectivesCount: lm.objectives.length,
      };
    });
  }

  public exportSaveData(): LandmarkSaveState {
    const recordsObj: Record<string, LandmarkRuntimeRecord> = {};
    this.records.forEach((rec, id) => {
      recordsObj[id] = {
        ...rec,
        exploredFloors: [...rec.exploredFloors],
        exploredRooms: [...rec.exploredRooms],
        unlockedDoors: [...rec.unlockedDoors],
        openedDoors: [...rec.openedDoors],
        lootedContainers: [...rec.lootedContainers],
        activatedMachinery: [...rec.activatedMachinery],
        completedObjectives: [...rec.completedObjectives],
        rescuedNpcIds: [...rec.rescuedNpcIds],
        clearedZones: [...rec.clearedZones],
        discoveredSecrets: [...rec.discoveredSecrets],
        collectedDocuments: rec.collectedDocuments.map((d) => ({ ...d })),
      };
    });
    return {
      version: 1,
      collectedKeycards: Array.from(this.collectedKeycards),
      records: recordsObj,
    };
  }

  public importSaveData(save: LandmarkSaveState): void {
    if (!save || typeof save !== 'object') return;
    this.collectedKeycards.clear();
    if (Array.isArray(save.collectedKeycards)) {
      for (const k of save.collectedKeycards) this.collectedKeycards.add(k);
    }
    if (save.records && typeof save.records === 'object') {
      for (const [id, rec] of Object.entries(save.records)) {
        if (!rec) continue;
        this.records.set(id, {
          ...createDefaultRecord(),
          ...rec,
          exploredFloors: Array.isArray(rec.exploredFloors) ? [...rec.exploredFloors] : [],
          exploredRooms: Array.isArray(rec.exploredRooms) ? [...rec.exploredRooms] : [],
          unlockedDoors: Array.isArray(rec.unlockedDoors) ? [...rec.unlockedDoors] : [],
          openedDoors: Array.isArray(rec.openedDoors) ? [...rec.openedDoors] : [],
          lootedContainers: Array.isArray(rec.lootedContainers) ? [...rec.lootedContainers] : [],
          activatedMachinery: Array.isArray(rec.activatedMachinery) ? [...rec.activatedMachinery] : [],
          completedObjectives: Array.isArray(rec.completedObjectives) ? [...rec.completedObjectives] : [],
          rescuedNpcIds: Array.isArray(rec.rescuedNpcIds) ? [...rec.rescuedNpcIds] : [],
          clearedZones: Array.isArray(rec.clearedZones) ? [...rec.clearedZones] : [],
          discoveredSecrets: Array.isArray(rec.discoveredSecrets) ? [...rec.discoveredSecrets] : [],
          collectedDocuments: Array.isArray(rec.collectedDocuments) ? rec.collectedDocuments.map((d) => ({ ...d })) : [],
        });
      }
    }
  }

  public dispose(zombieMgr: ZombieManager | null): void {
    this.entitiesMgr.disposeAll(zombieMgr);
    for (const intr of this.interiors.values()) {
      this.scene.remove(intr.group);
      intr.dispose();
    }
    this.interiors.clear();
    for (const ext of this.exteriors.values()) {
      this.scene.remove(ext.group);
      ext.dispose();
    }
    this.exteriors.clear();
  }
}
