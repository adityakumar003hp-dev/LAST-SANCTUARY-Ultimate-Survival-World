/** Deterministic, chunk-streamed six-track railway network. */
import * as THREE from 'three';
import { POIStructure } from '../../types/game';
import { CHUNK_SIZE } from './WorldCoordinates';
import {
  getRailwayGradeY,
  RAILWAY_BALLAST_CENTER_Y,
  RAILWAY_BALLAST_HEIGHT,
  RAILWAY_RAIL_CENTER_Y,
  RAILWAY_RAIL_HEIGHT,
  RAILWAY_SLEEPER_CENTER_Y,
  RAILWAY_SLEEPER_HEIGHT,
} from './RailwayGrade';

export type RailwayTrackId = 'F1' | 'F2' | 'F3' | 'B1' | 'B2' | 'B3';
export const RAILWAY_TRACKS: ReadonlyArray<{ id: RailwayTrackId; direction: 'forward' | 'backward'; playerDrivable: boolean; zOffset: number }> = [
  { id: 'F1', direction: 'forward', playerDrivable: false, zOffset: 150 },
  { id: 'F2', direction: 'forward', playerDrivable: false, zOffset: 162 },
  { id: 'F3', direction: 'forward', playerDrivable: false, zOffset: 174 },
  { id: 'B3', direction: 'backward', playerDrivable: false, zOffset: 186 },
  { id: 'B2', direction: 'backward', playerDrivable: false, zOffset: 198 },
  { id: 'B1', direction: 'backward', playerDrivable: false, zOffset: 210 },
];

const railMat = new THREE.MeshStandardMaterial({ color: 0x76828c, metalness: 0.86, roughness: 0.28 });
const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x493b2d, roughness: 0.92 });
const ballastMat = new THREE.MeshStandardMaterial({ color: 0x55534f, roughness: 1 });
const mastMat = new THREE.MeshStandardMaterial({ color: 0x59636b, metalness: 0.82, roughness: 0.34 });
const wireMat = new THREE.MeshStandardMaterial({ color: 0x252b30, metalness: 0.9, roughness: 0.25 });
const insulatorMat = new THREE.MeshStandardMaterial({ color: 0x8b7650, roughness: 0.55 });
[railMat, sleeperMat, ballastMat, mastMat, wireMat, insulatorMat].forEach((m) => {
  m.userData.__sharedResource = true;
});

const gradeSegment = 16;
const ballastChunkGeo = new THREE.BoxGeometry(gradeSegment + 0.04, RAILWAY_BALLAST_HEIGHT, 5.6);
const railChunkGeo = new THREE.BoxGeometry(gradeSegment + 0.04, RAILWAY_RAIL_HEIGHT, 0.14);
const sleeperChunkGeo = new THREE.BoxGeometry(0.32, RAILWAY_SLEEPER_HEIGHT, 3.0);
const mastGeo = new THREE.BoxGeometry(0.34, 9.5, 0.34);
const crossArmGeo = new THREE.BoxGeometry(0.34, 0.22, 88);
const insulatorGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.55, 8);
const contactWireGeo = new THREE.CylinderGeometry(0.025, 0.025, CHUNK_SIZE, 6);
[ballastChunkGeo, railChunkGeo, sleeperChunkGeo, mastGeo, crossArmGeo, insulatorGeo, contactWireGeo].forEach((g) => {
  g.userData.__sharedResource = true;
});

const STATION_SPACING = 1200;

/** Shared continuous surveyed grade; also used by AI train positioning. */
const railwayGrade = getRailwayGradeY;

function hash01(x: number, z: number, seed: number, salt: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 0.017 + salt * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function addRailSegment(group: THREE.Group, a: THREE.Vector3, b: THREE.Vector3, material: THREE.Material, radius = 0.075) {
  const delta = new THREE.Vector3().subVectors(b, a);
  const length = delta.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 6), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
}

const _catMat4 = new THREE.Matrix4();
const _catPos = new THREE.Vector3();
const _catScale = new THREE.Vector3(1, 1, 1);
const _idQuat = new THREE.Quaternion();
const _wireQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));

export class RailwayNetworkGenerator {
  /** Full station perimeter & radius protection (platforms, skywalks, terminal, forecourt plaza, gatehouses). */
  public static isProtectedRailwayStationArea(x: number, z: number): boolean {
    const nearestStationX = Math.round(x / STATION_SPACING) * STATION_SPACING;
    const dx = x - nearestStationX;
    const absDx = Math.abs(dx);
    // Rectangular terminal envelope: skywalks Z=108..268, platforms X=-90..+90,
    // main concourse Z=239..291, forecourt & checkpoints Z=291..346 (+ generous buffer).
    if (absDx <= 124 && z >= 94 && z <= 366) {
      return true;
    }
    // Radial perimeter guard (150m radius centered on station terminal/plaza midpoint Z=236).
    const dz = z - 236;
    if (dx * dx + dz * dz <= 150 * 150) {
      return true;
    }
    return false;
  }

  /** Railway right-of-way and station premises: excludes foreign trees, rocks, POIs and wildlife. */
  public static isProtectedRailwayZone(x: number, z: number): boolean {
    // Six parallel tracks occupy z=150..210; reserve a wider safety corridor
    // for ballast shoulders, overhead equipment, and the entire railway station premises.
    if (z >= 134 && z <= 226) return true;
    return RailwayNetworkGenerator.isProtectedRailwayStationArea(x, z);
  }

  public static isTrackZone(x: number, z: number): boolean {
    return z >= 142 && z <= 218;
  }
  /** Every chunk uses the same world-aligned six-track corridor, so boundaries join exactly. */
  public static createChunk(cx: number, cz: number, seed: number, pois: POIStructure[]): THREE.Group {
    const group = new THREE.Group();
    group.name = `railway_chunk_${cx}_${cz}`;
    group.userData.trackCount = 6;
    group.userData.trackIds = RAILWAY_TRACKS.map(t => t.id);
    group.userData.playerDrivableTracks = [];
    group.userData.aiControlledTracks = ['F1', 'F2', 'F3', 'B1', 'B2', 'B3'];
    // One deterministic east-west railway corridor, kept well clear of the apartment town.
    // Each track is owned by its deterministic z-chunk row; x-chunks join seamlessly.
    const minX = cx * CHUNK_SIZE;
    const centerX = minX + CHUNK_SIZE * 0.5;
    for (const track of RAILWAY_TRACKS) {
      if (Math.floor(track.zOffset / CHUNK_SIZE) !== cz) continue;
      const z = track.zOffset;
      const gradeY = railwayGrade(centerX, z, seed);
      // Level continuous ballast bed & dual steel rails spanning full chunk cleanly
      const fullBallast = new THREE.Mesh(ballastChunkGeo, ballastMat);
      fullBallast.scale.x = CHUNK_SIZE / (gradeSegment + 0.04);
      fullBallast.position.set(centerX, gradeY + RAILWAY_BALLAST_CENTER_Y, z);
      fullBallast.receiveShadow = true;
      fullBallast.matrixAutoUpdate = false;
      fullBallast.updateMatrix();
      group.add(fullBallast);
      for (const side of [-1, 1]) {
        const fullRail = new THREE.Mesh(railChunkGeo, railMat);
        fullRail.scale.x = CHUNK_SIZE / (gradeSegment + 0.04);
        fullRail.position.set(centerX, gradeY + RAILWAY_RAIL_CENTER_Y, z + side * 0.88);
        fullRail.receiveShadow = true;
        fullRail.matrixAutoUpdate = false;
        fullRail.updateMatrix();
        group.add(fullRail);
      }
      const sleeperSpacing = 1.6;
      const count = Math.floor(CHUNK_SIZE / sleeperSpacing);
      const sleepers = new THREE.InstancedMesh(sleeperChunkGeo, sleeperMat, count);
      for (let i = 0; i < count; i++) {
        const x = minX + i * sleeperSpacing + sleeperSpacing * 0.5;
        _catMat4.makeTranslation(x, railwayGrade(x, z, seed) + RAILWAY_SLEEPER_CENTER_Y, z);
        sleepers.setMatrixAt(i, _catMat4);
      }
      sleepers.instanceMatrix.needsUpdate = true;
      sleepers.computeBoundingSphere();
      sleepers.matrixAutoUpdate = false;
      sleepers.updateMatrix();
      group.add(sleepers);
      group.userData[track.id] = { direction: track.direction, playerDrivable: track.playerDrivable, z };
    }

    // Realistic 25 kV-style overhead catenary: batched into 4 InstancedMeshes (56 draw calls -> 4).
    const mastXPositions: number[] = [];
    for (let x = minX + 32; x < minX + CHUNK_SIZE; x += 64) {
      mastXPositions.push(x);
    }
    const mastCount = mastXPositions.length;
    if (mastCount > 0) {
      const portalCount = mastCount * RAILWAY_TRACKS.length;
      const masts = new THREE.InstancedMesh(mastGeo, mastMat, mastCount);
      const crossArms = new THREE.InstancedMesh(crossArmGeo, mastMat, mastCount);
      const insulators = new THREE.InstancedMesh(insulatorGeo, insulatorMat, portalCount);
      const contactWires = new THREE.InstancedMesh(contactWireGeo, wireMat, portalCount);

      let portalIdx = 0;
      for (let m = 0; m < mastCount; m++) {
        const x = mastXPositions[m];
        const mastY = railwayGrade(x, 180, seed);
        _catPos.set(x, mastY + 4.75, 132);
        _catMat4.compose(_catPos, _idQuat, _catScale);
        masts.setMatrixAt(m, _catMat4);

        _catPos.set(x, mastY + 9.1, 176);
        _catMat4.compose(_catPos, _idQuat, _catScale);
        crossArms.setMatrixAt(m, _catMat4);

        for (let t = 0; t < RAILWAY_TRACKS.length; t++) {
          const track = RAILWAY_TRACKS[t];
          const wireY = railwayGrade(x, track.zOffset, seed) + 8.2;
          _catPos.set(x, wireY + 0.32, track.zOffset);
          _catMat4.compose(_catPos, _idQuat, _catScale);
          insulators.setMatrixAt(portalIdx, _catMat4);

          _catPos.set(centerX, wireY, track.zOffset);
          _catMat4.compose(_catPos, _wireQuat, _catScale);
          contactWires.setMatrixAt(portalIdx, _catMat4);
          portalIdx++;
        }
      }

      [masts, crossArms, insulators, contactWires].forEach((inst) => {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();
        group.add(inst);
      });
    }
    // Chunk-edge continuity is exact because every track uses the same world-aligned x grid.
    group.userData.worldAligned = true;
    group.userData.apartmentExclusionRadius = 115;
    group.matrixAutoUpdate = false;
    group.updateMatrix();
    return group;
  }
}
