import * as THREE from 'three';
import { LandmarkDefinition, LandmarkNpcSpec, LandmarkRuntimeRecord } from './LandmarkTypes';
import { buildRealisticHumanoid, RealisticHumanoidRig } from '../rendering/RealisticHumanoidBuilder';
import { ZombieManager } from '../ZombieManager';
import { getTerrainHeight } from '../Terrain';

export interface ActiveLandmarkNpc {
  spec: LandmarkNpcSpec;
  worldPos: THREE.Vector3;
  baseLocalPos: THREE.Vector3;
  rig: RealisticHumanoidRig;
  phase: number;
}

export class LandmarkEntitiesManager {
  private readonly scene: THREE.Scene;
  private readonly activeNpcsByLandmark = new Map<string, ActiveLandmarkNpc[]>();
  private readonly activeZombieIdsByLandmark = new Map<string, Map<string, string>>(); // landmarkId -> Map<zombieId, specId>

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public spawnForLandmark(
    lm: LandmarkDefinition,
    record: LandmarkRuntimeRecord,
    zombieMgr: ZombieManager | null
  ): void {
    this.despawnForLandmark(lm.id, zombieMgr);

    const floorYMap = new Map<string, number>();
    lm.floors.forEach((f) => floorYMap.set(f.id, f.floorY));

    // 1. Spawn friendly / rescuable personnel NPCs cleanly in safe room interiors
    const npcList: ActiveLandmarkNpc[] = [];
    for (let i = 0; i < lm.npcs.length; i++) {
      const spec = lm.npcs[i];
      // Already rescued & evacuated NPCs do not clutter facility unless stationary staff
      if (spec.rescuable && record.rescuedNpcIds.includes(spec.id)) continue;

      const flY = floorYMap.get(spec.floor) ?? 0.24;
      const worldY = lm.padElevation + flY;
      const roleLow = spec.role.toLowerCase();
      const rig = buildRealisticHumanoid({
        name: `lm_npc_${spec.id}`,
        facing: '+Z',
        shirtColor: spec.shirtColor,
        pantsColor: spec.pantsColor,
        fabricStyle:
          roleLow.includes('officer') || roleLow.includes('guard') || roleLow.includes('major') || roleLow.includes('col.') || roleLow.includes('cpl.') || roleLow.includes('cmdr')
            ? 'tactical'
            : roleLow.includes('medic') || roleLow.includes('doctor') || roleLow.includes('surgeon') || roleLow.includes('virologist')
              ? 'uniform'
              : 'denim',
        hasStethoscope: roleLow.includes('surgeon') || roleLow.includes('medic') || roleLow.includes('doctor'),
        hasHeadset: roleLow.includes('dispatch') || roleLow.includes('radar') || roleLow.includes('telemetry') || roleLow.includes('engineer'),
        hasHolster: roleLow.includes('guard') || roleLow.includes('sergeant') || roleLow.includes('officer') || roleLow.includes('warden') || roleLow.includes('major'),
        hasMedicArmband: roleLow.includes('medic') || roleLow.includes('relief') || roleLow.includes('surgeon'),
      });
      const wx = lm.worldX + spec.localX;
      const wz = lm.worldZ + spec.localZ;
      rig.group.position.set(wx, worldY, wz);
      this.scene.add(rig.group);

      npcList.push({
        spec,
        worldPos: new THREE.Vector3(wx, worldY, wz),
        baseLocalPos: new THREE.Vector3(spec.localX, flY, spec.localZ),
        rig,
        phase: i * 1.37,
      });
    }
    this.activeNpcsByLandmark.set(lm.id, npcList);

    // 2. Spawn infected threats inside & around facility if not already cleared
    if (zombieMgr) {
      const zMap = new Map<string, string>();
      for (let i = 0; i < lm.infected.length; i++) {
        const inf = lm.infected[i];
        if (record.clearedZones.includes(inf.id)) continue;

        const wx = lm.worldX + inf.localX;
        const wz = lm.worldZ + inf.localZ;
        const distFromCenter = Math.hypot(inf.localX, inf.localZ);
        const terrainY = getTerrainHeight(wx, wz);
        const wy = inf.isOutdoor
          ? (distFromCenter <= lm.padRadius + 1.5 ? Math.max(lm.padElevation, terrainY) : terrainY)
          : lm.padElevation + (floorYMap.get(inf.floor) ?? 0.24);

        const entity = zombieMgr.spawnZombie(
          inf.type,
          [wx, wy, wz],
          true,
          undefined,
          { bypassOutbreakCheck: true, landmarkId: lm.id, landmarkSpecId: inf.id }
        );
        if (entity) {
          entity.state = 'patrol';
          zMap.set(entity.id, inf.id);
        }
      }
      this.activeZombieIdsByLandmark.set(lm.id, zMap);
    }
  }

  public despawnForLandmark(landmarkId: string, zombieMgr: ZombieManager | null): void {
    const npcs = this.activeNpcsByLandmark.get(landmarkId);
    if (npcs) {
      for (const npc of npcs) {
        this.scene.remove(npc.rig.group);
      }
      this.activeNpcsByLandmark.delete(landmarkId);
    }

    const zMap = this.activeZombieIdsByLandmark.get(landmarkId);
    if (zMap && zombieMgr) {
      for (const zId of zMap.keys()) {
        zombieMgr.removeZombieById(zId);
      }
      this.activeZombieIdsByLandmark.delete(landmarkId);
    }
  }

  public update(
    delta: number,
    playerPos: THREE.Vector3,
    zombieMgr: ZombieManager | null,
    onInfectedZoneCleared: (landmarkId: string, infSpecId: string) => void
  ): void {
    // Animate stationary NPCs smoothly to face player when nearby & breathe gently
    this.activeNpcsByLandmark.forEach((npcs) => {
      for (let i = 0; i < npcs.length; i++) {
        const npc = npcs[i];
        npc.phase += delta * 1.6;
        const dx = playerPos.x - npc.worldPos.x;
        const dz = playerPos.z - npc.worldPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 10 && Math.abs(playerPos.y - npc.worldPos.y) < 2.2) {
          const targetYaw = Math.atan2(dx, dz);
          npc.rig.group.rotation.y = targetYaw;
        } else {
          npc.rig.group.rotation.y += Math.sin(npc.phase * 0.35) * delta * 0.25;
        }
        npc.rig.headMesh.rotation.y = Math.sin(npc.phase * 0.8) * 0.14;
      }
    });

    // Check if any landmark infected were killed and mark cleared
    if (zombieMgr) {
      this.activeZombieIdsByLandmark.forEach((zMap, landmarkId) => {
        for (const [zId, specId] of zMap.entries()) {
          const zEnt = zombieMgr.zombies.find((item) => item.id === zId);
          if (!zEnt || zEnt.state === 'dead') {
            zMap.delete(zId);
            onInfectedZoneCleared(landmarkId, specId);
          }
        }
      });
    }
  }

  public getNearestNpc(
    playerPos: THREE.Vector3,
    maxDist = 3.2
  ): { landmarkId: string; npc: ActiveLandmarkNpc } | null {
    let best: { landmarkId: string; npc: ActiveLandmarkNpc } | null = null;
    let bestD = maxDist;
    this.activeNpcsByLandmark.forEach((npcs, landmarkId) => {
      for (const npc of npcs) {
        if (Math.abs(npc.worldPos.y - playerPos.y) > 2.0) continue;
        const d = Math.hypot(npc.worldPos.x - playerPos.x, npc.worldPos.z - playerPos.z);
        if (d < bestD) {
          bestD = d;
          best = { landmarkId, npc };
        }
      }
    });
    return best;
  }

  public removeNpcVisual(landmarkId: string, npcId: string): void {
    const list = this.activeNpcsByLandmark.get(landmarkId);
    if (!list) return;
    const idx = list.findIndex((n) => n.spec.id === npcId);
    if (idx >= 0) {
      this.scene.remove(list[idx].rig.group);
      list.splice(idx, 1);
    }
  }

  public getActiveZombieIdsForLandmark(landmarkId: string): number {
    return this.activeZombieIdsByLandmark.get(landmarkId)?.size ?? 0;
  }

  public disposeAll(zombieMgr: ZombieManager | null): void {
    for (const id of Array.from(this.activeNpcsByLandmark.keys())) {
      this.despawnForLandmark(id, zombieMgr);
    }
  }
}
