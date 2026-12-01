import * as THREE from 'three';
import { SolidCollider, SurfaceMaterialType, SurfacePhysicsProfile } from '../../types/physics';
import { getTerrainHeight } from '../Terrain';

export class UnifiedPhysicsManager {
  private static instance: UnifiedPhysicsManager | null = null;
  public colliders: Map<string, SolidCollider> = new Map();
  public debugGroup: THREE.Group | null = null;
  public isDebugActive: boolean = false;
  private scene: THREE.Scene;
  private _nearbyColliders: SolidCollider[] = [];

  // Surface physics profiles
  public surfaceProfiles: Record<SurfaceMaterialType, SurfacePhysicsProfile> = {
    concrete: { friction: 1.0, traction: 1.0, dragFactor: 1.0, slidingTendency: 0.0, footstepSound: 'footstep_concrete' },
    asphalt: { friction: 1.0, traction: 1.0, dragFactor: 1.0, slidingTendency: 0.0, footstepSound: 'footstep_concrete' },
    grass: { friction: 0.95, traction: 0.95, dragFactor: 1.0, slidingTendency: 0.05, footstepSound: 'footstep_grass' },
    dirt: { friction: 0.92, traction: 0.92, dragFactor: 1.0, slidingTendency: 0.08, footstepSound: 'footstep_grass' },
    mud: { friction: 0.65, traction: 0.70, dragFactor: 0.75, slidingTendency: 0.20, footstepSound: 'footstep_grass' },
    sand: { friction: 0.80, traction: 0.82, dragFactor: 0.85, slidingTendency: 0.15, footstepSound: 'footstep_grass' },
    gravel: { friction: 0.88, traction: 0.88, dragFactor: 0.92, slidingTendency: 0.12, footstepSound: 'footstep_concrete' },
    snow: { friction: 0.82, traction: 0.80, dragFactor: 0.88, slidingTendency: 0.18, footstepSound: 'footstep_snow' },
    ice: { friction: 0.20, traction: 0.25, dragFactor: 1.05, slidingTendency: 0.85, footstepSound: 'footstep_concrete' },
    wood: { friction: 0.98, traction: 0.98, dragFactor: 1.0, slidingTendency: 0.02, footstepSound: 'footstep_wood' },
    metal: { friction: 0.92, traction: 0.90, dragFactor: 1.0, slidingTendency: 0.05, footstepSound: 'footstep_concrete' },
    shallow_water: { friction: 0.60, traction: 0.65, dragFactor: 0.65, slidingTendency: 0.10, footstepSound: 'footstep_water' },
    deep_water: { friction: 0.40, traction: 0.40, dragFactor: 0.45, slidingTendency: 0.0, footstepSound: 'footstep_water' },
  };

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    UnifiedPhysicsManager.instance = this;
  }

  public static getInstance(): UnifiedPhysicsManager | null {
    return UnifiedPhysicsManager.instance;
  }

  // --- Register Colliders ---
  public registerBoxCollider(
    id: string,
    category: SolidCollider['category'],
    position: THREE.Vector3 | [number, number, number],
    width: number,
    height: number,
    depth: number,
    rotationY: number = 0,
    isOpen: boolean = false
  ): SolidCollider {
    const pos = position instanceof THREE.Vector3 ? position.clone() : new THREE.Vector3(position[0], position[1], position[2]);
    const collider: SolidCollider = {
      id,
      category,
      shape: 'box',
      position: pos,
      halfExtents: new THREE.Vector3(width * 0.5, height * 0.5, depth * 0.5),
      rotationY,
      isSolid: true,
      isOpen,
    };
    this.colliders.set(id, collider);
    return collider;
  }

  public registerCylinderCollider(
    id: string,
    category: SolidCollider['category'],
    position: THREE.Vector3 | [number, number, number],
    radius: number,
    height: number = 2.0
  ): SolidCollider {
    const pos = position instanceof THREE.Vector3 ? position.clone() : new THREE.Vector3(position[0], position[1], position[2]);
    const collider: SolidCollider = {
      id,
      category,
      shape: 'cylinder',
      position: pos,
      radius,
      height,
      isSolid: true,
    };
    this.colliders.set(id, collider);
    return collider;
  }

  public unregisterCollider(id: string) {
    this.colliders.delete(id);
  }

  public updateColliderPosition(id: string, pos: THREE.Vector3 | [number, number, number], rotY?: number) {
    const c = this.colliders.get(id);
    if (!c) return;
    if (pos instanceof THREE.Vector3) {
      c.position.copy(pos);
    } else {
      c.position.set(pos[0], pos[1], pos[2]);
    }
    if (rotY !== undefined) c.rotationY = rotY;
  }

  public setDoorOpenState(id: string, isOpen: boolean) {
    const c = this.colliders.get(id);
    if (c) c.isOpen = isOpen;
  }

  private readonly _resolvePosScratch = new THREE.Vector3();
  private readonly _hitNormalScratch = new THREE.Vector3();
  private readonly _resolveResult: {
    resolvedPos: THREE.Vector3;
    collided: boolean;
    collidedWith: SolidCollider | null;
    hitNormal: THREE.Vector3 | null;
  } = {
    resolvedPos: this._resolvePosScratch,
    collided: false,
    collidedWith: null,
    hitNormal: null,
  };

  // --- Authoritative Player & Entity Collision Resolution with Smooth Wall Sliding ---
  public resolveMovement(
    currentPos: THREE.Vector3,
    desiredPos: THREE.Vector3,
    playerRadius: number = 0.40,
    playerHeight: number = 1.85,
    ignoreId?: string
  ): {
    resolvedPos: THREE.Vector3;
    collided: boolean;
    collidedWith: SolidCollider | null;
    hitNormal: THREE.Vector3 | null;
  } {
    const result = this._resolvePosScratch.copy(desiredPos);
    let hitNormal: THREE.Vector3 | null = null;
    let collidedWith: SolidCollider | null = null;
    let anyCollision = false;

    // Fast distance query filter taking collider extents into account (reusing pooled array)
    const nearbyColliders = this._nearbyColliders;
    nearbyColliders.length = 0;
    for (const c of this.colliders.values()) {
      if (c.id === ignoreId || !c.isSolid || c.isOpen) continue;
      const reachX = (c.halfExtents ? c.halfExtents.x : c.radius || 2) + playerRadius + 4.0;
      const reachZ = (c.halfExtents ? c.halfExtents.z : c.radius || 2) + playerRadius + 4.0;
      const dx = Math.abs(c.position.x - currentPos.x);
      const dz = Math.abs(c.position.z - currentPos.z);
      if (dx <= reachX && dz <= reachZ) {
        nearbyColliders.push(c);
      }
    }

    // Step 1: Test position with 2-pass solver to prevent corner-tunneling
    let testX = result.x;
    let testZ = result.z;

    for (let pass = 0; pass < 2; pass++) {
      let passCollided = false;
      for (let ci = 0; ci < nearbyColliders.length; ci++) {
        const c = nearbyColliders[ci];
        // Check vertical overlap
        const cBottom = c.position.y - (c.halfExtents ? c.halfExtents.y : 0);
        const cTop = c.position.y + (c.halfExtents ? c.halfExtents.y : c.height || 2.0);
        const pBottom = desiredPos.y;
        const pTop = desiredPos.y + playerHeight;

        if (pTop <= cBottom || pBottom >= cTop) continue;

        if (c.shape === 'box' && c.halfExtents) {
          const cosR = c.rotationY ? Math.cos(-c.rotationY) : 1;
          const sinR = c.rotationY ? Math.sin(-c.rotationY) : 0;
          const worldDx = testX - c.position.x;
          const worldDz = testZ - c.position.z;

          const localX = worldDx * cosR - worldDz * sinR;
          const localZ = worldDx * sinR + worldDz * cosR;

          const limitX = c.halfExtents.x + playerRadius;
          const limitZ = c.halfExtents.z + playerRadius;

          if (Math.abs(localX) < limitX && Math.abs(localZ) < limitZ) {
            anyCollision = true;
            passCollided = true;
            collidedWith = c;

            // Determine shallowest penetration normal
            const penX = limitX - Math.abs(localX);
            const penZ = limitZ - Math.abs(localZ);

            if (penX < penZ) {
              const signX = localX >= 0 ? 1 : -1;
              const normWorldX = signX * cosR;
              const normWorldZ = -signX * sinR;
              hitNormal = this._hitNormalScratch.set(normWorldX, 0, normWorldZ);

              // Wall slide: cancel displacement into the wall, keep tangent
              const pushDist = limitX - Math.abs(localX) + 0.005;
              const pushX = signX * pushDist;
              const correctedLocalX = localX + pushX;

              const worldCorrX = correctedLocalX * cosR - localZ * -sinR;
              const worldCorrZ = correctedLocalX * -sinR + localZ * cosR;
              testX = c.position.x + worldCorrX;
              testZ = c.position.z + worldCorrZ;
            } else {
              const signZ = localZ >= 0 ? 1 : -1;
              const normWorldX = signZ * sinR;
              const normWorldZ = signZ * cosR;
              hitNormal = this._hitNormalScratch.set(normWorldX, 0, normWorldZ);

              const pushDist = limitZ - Math.abs(localZ) + 0.005;
              const pushZ = signZ * pushDist;
              const correctedLocalZ = localZ + pushZ;

              const worldCorrX = localX * cosR - correctedLocalZ * -sinR;
              const worldCorrZ = localX * -sinR + correctedLocalZ * cosR;
              testX = c.position.x + worldCorrX;
              testZ = c.position.z + worldCorrZ;
            }
          }
        } else if (c.shape === 'cylinder' && c.radius) {
          const dx = testX - c.position.x;
          const dz = testZ - c.position.z;
          const dist = Math.hypot(dx, dz);
          const minDist = c.radius + playerRadius;

          if (dist < minDist && dist > 0.0001) {
            anyCollision = true;
            passCollided = true;
            collidedWith = c;
            const overlap = minDist - dist + 0.005;
            const nx = dx / dist;
            const nz = dz / dist;
            hitNormal = this._hitNormalScratch.set(nx, 0, nz);
            testX += nx * overlap;
            testZ += nz * overlap;
          }
        }
      }
      if (!passCollided) break;
    }

    result.x = testX;
    result.z = testZ;

    this._resolveResult.resolvedPos = result;
    this._resolveResult.collided = anyCollision;
    this._resolveResult.collidedWith = collidedWith;
    this._resolveResult.hitNormal = hitNormal;
    return this._resolveResult;
  }

  private readonly _camSegResult = {
    obstructed: false,
    distance: 0,
    fraction: 1,
  };

  /**
   * Analytic segment probe from camera pivot (head/target) to desired camera position
   * against solid walls, buildings, doors, and tall props (pillars, furniture, cabinets).
   */
  public probeCameraSegment(
    origin: THREE.Vector3,
    target: THREE.Vector3,
    collisionMargin: number = 0.24,
    ignoreId?: string
  ): { obstructed: boolean; distance: number; fraction: number } {
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const dz = target.z - origin.z;
    const segLen = Math.hypot(dx, dy, dz);

    if (segLen < 0.05) {
      this._camSegResult.obstructed = false;
      this._camSegResult.distance = segLen;
      this._camSegResult.fraction = 1;
      return this._camSegResult;
    }

    const invLen = 1 / segLen;
    const dirX = dx * invLen;
    const dirY = dy * invLen;
    const dirZ = dz * invLen;

    const midX = (origin.x + target.x) * 0.5;
    const midY = (origin.y + target.y) * 0.5;
    const midZ = (origin.z + target.z) * 0.5;
    const halfSeg = segLen * 0.5 + 0.5;

    let bestT = segLen;
    let hit = false;
    const probePad = 0.14;

    for (const c of this.colliders.values()) {
      if (c.id === ignoreId || !c.isSolid || c.isOpen) continue;
      if (c.category !== 'wall' && c.category !== 'building' && c.category !== 'prop' && c.category !== 'door') {
        continue;
      }

      if (c.shape === 'box' && c.halfExtents) {
        const hx = c.halfExtents.x + probePad;
        const hy = c.halfExtents.y + 0.06;
        const hz = c.halfExtents.z + probePad;
        const maxExtent = Math.max(hx, hy, hz) + halfSeg;
        if (
          Math.abs(c.position.x - midX) > maxExtent ||
          Math.abs(c.position.y - midY) > maxExtent ||
          Math.abs(c.position.z - midZ) > maxExtent
        ) {
          continue;
        }

        const cosR = c.rotationY ? Math.cos(-c.rotationY) : 1;
        const sinR = c.rotationY ? Math.sin(-c.rotationY) : 0;

        const relOx = origin.x - c.position.x;
        const relOy = origin.y - c.position.y;
        const relOz = origin.z - c.position.z;

        const localOx = relOx * cosR - relOz * sinR;
        const localOz = relOx * sinR + relOz * cosR;
        const localDx = dirX * cosR - dirZ * sinR;
        const localDz = dirX * sinR + dirZ * cosR;

        // 3D Slab ray-AABB intersection in collider-local space
        let tMin = 0.01;
        let tMax = bestT;

        // X slab
        if (Math.abs(localDx) < 1e-6) {
          if (localOx < -hx || localOx > hx) continue;
        } else {
          const invD = 1 / localDx;
          let t1 = (-hx - localOx) * invD;
          let t2 = (hx - localOx) * invD;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          if (t1 > tMin) tMin = t1;
          if (t2 < tMax) tMax = t2;
          if (tMin > tMax) continue;
        }

        // Y slab
        if (Math.abs(dirY) < 1e-6) {
          if (relOy < -hy || relOy > hy) continue;
        } else {
          const invD = 1 / dirY;
          let t1 = (-hy - relOy) * invD;
          let t2 = (hy - relOy) * invD;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          if (t1 > tMin) tMin = t1;
          if (t2 < tMax) tMax = t2;
          if (tMin > tMax) continue;
        }

        // Z slab
        if (Math.abs(localDz) < 1e-6) {
          if (localOz < -hz || localOz > hz) continue;
        } else {
          const invD = 1 / localDz;
          let t1 = (-hz - localOz) * invD;
          let t2 = (hz - localOz) * invD;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          if (t1 > tMin) tMin = t1;
          if (t2 < tMax) tMax = t2;
          if (tMin > tMax) continue;
        }

        // Only clamp on entry face (ignore if camera pivot originates inside collider volume)
        const enteredInside =
          Math.abs(localOx) < hx - 0.02 &&
          Math.abs(relOy) < hy - 0.02 &&
          Math.abs(localOz) < hz - 0.02;
        if (!enteredInside && tMin > 0.01 && tMin < bestT) {
          bestT = tMin;
          hit = true;
        }
      } else if (c.shape === 'cylinder' && c.radius) {
        const r = c.radius + probePad;
        const cBottom = c.position.y - 0.04;
        const cTop = c.position.y + (c.height || 2.0) + 0.08;
        const maxExtent = r + (c.height || 2.0) + halfSeg;
        if (
          Math.abs(c.position.x - midX) > maxExtent ||
          Math.abs(c.position.z - midZ) > maxExtent
        ) {
          continue;
        }

        const ocX = origin.x - c.position.x;
        const ocZ = origin.z - c.position.z;
        // Skip if origin is already inside cylinder radius & height
        if (ocX * ocX + ocZ * ocZ < (r - 0.02) * (r - 0.02) && origin.y >= cBottom && origin.y <= cTop) {
          continue;
        }

        const a = dirX * dirX + dirZ * dirZ;
        if (a < 1e-6) continue;
        const b = 2 * (ocX * dirX + ocZ * dirZ);
        const c0 = ocX * ocX + ocZ * ocZ - r * r;
        const disc = b * b - 4 * a * c0;
        if (disc < 0) continue;

        const sqrtDisc = Math.sqrt(disc);
        const tHit = (-b - sqrtDisc) / (2 * a);
        if (tHit > 0.01 && tHit < bestT) {
          const hitY = origin.y + dirY * tHit;
          if (hitY >= cBottom && hitY <= cTop) {
            bestT = tHit;
            hit = true;
          }
        }
      }
    }

    if (hit && bestT < segLen) {
      const safeDist = Math.max(0.28, Math.min(segLen, bestT - collisionMargin));
      this._camSegResult.obstructed = true;
      this._camSegResult.distance = safeDist;
      this._camSegResult.fraction = safeDist * invLen;
      return this._camSegResult;
    }

    this._camSegResult.obstructed = false;
    this._camSegResult.distance = segLen;
    this._camSegResult.fraction = 1;
    return this._camSegResult;
  }

  // --- Step-Up Calculation for Curbs, Steps & Door Thresholds ---
  public calculateStepUpHeight(
    currentPos: THREE.Vector3,
    targetGroundY: number,
    maxStepHeight: number = 0.45
  ): number {
    const diff = targetGroundY - currentPos.y;
    if (diff > 0.01 && diff <= maxStepHeight) {
      return targetGroundY;
    }
    return currentPos.y;
  }

  // --- Surface Material & Profile Detection ---
  public getSurfaceProfileAt(x: number, z: number): SurfacePhysicsProfile {
    // Main Avenue (x between -6 and 6, z between -75 and 45)
    if (Math.abs(x) <= 3.8 && z >= -75 && z <= 45) {
      return this.surfaceProfiles.asphalt;
    }
    if (Math.abs(x) <= 6.2 && z >= -75 && z <= 45) {
      return this.surfaceProfiles.concrete; // Sidewalk
    }
    // Cross Street (east from Main Ave: z between -3.5 and 3.5, x between -6 and 50)
    if (Math.abs(z) <= 3.5 && x >= -6 && x <= 50) {
      return this.surfaceProfiles.asphalt;
    }

    // Building 1 Mansion Interior (core + wings)
    if (x >= -41 && x <= -11 && z >= 26 && z <= 50) {
      return x >= -34 && x <= -18 && z >= 31 && z <= 45
        ? this.surfaceProfiles.wood
        : this.surfaceProfiles.concrete;
    }

    // Building 2 Railway Command Centre (World X: [-85, -63], Z: [53, 71])
    if (x >= -85.5 && x <= -62.5 && z >= 52.5 && z <= 71.5) {
      return this.surfaceProfiles.concrete;
    }

    // Building 3 Four-Bay Garage (World X: [-84, -64], Z: [-1, 13]) & Driveway
    if (x >= -84.5 && x <= -63.5 && z >= -37.5 && z <= 13.5) {
      return z >= -1 ? this.surfaceProfiles.concrete : this.surfaceProfiles.asphalt;
    }

    // Compound Main Gate Approach & Courtyard Plaza
    if (x >= -108 && x <= -8 && z >= -37.5 && z <= 89.0) {
      if (Math.abs(x + 26) <= 4.5 && z <= 31) return this.surfaceProfiles.asphalt;
      if (Math.hypot(x + 56, z - 36) <= 10.5) return this.surfaceProfiles.concrete;
    }

    // Base Compound (around 0, 0)
    if (Math.abs(x) <= 15 && Math.abs(z) <= 15) {
      return this.surfaceProfiles.concrete;
    }

    // Default to natural grass terrain
    return this.surfaceProfiles.grass;
  }

  private static readonly _zeroWindVec = new THREE.Vector3(0, 0, 0);
  private static readonly _windOutVec = new THREE.Vector3();

  // --- Environmental Wind Force ---
  public getEnvironmentalWind(playerPos: THREE.Vector3, weatherType: string): THREE.Vector3 {
    // Sheltered check: Building 1 Mansion floors 1-4
    if (playerPos.x >= -41 && playerPos.x <= -11 && playerPos.z >= 26 && playerPos.z <= 50 && playerPos.y < 12.6) {
      return UnifiedPhysicsManager._zeroWindVec;
    }
    // Sheltered check: Building 2 Railway Command Centre floors 1-8
    if (playerPos.x >= -85 && playerPos.x <= -63 && playerPos.z >= 53 && playerPos.z <= 71 && playerPos.y < 28.2) {
      return UnifiedPhysicsManager._zeroWindVec;
    }
    // Sheltered check: Building 3 Vertical Garage levels 1-2
    if (playerPos.x >= -84 && playerPos.x <= -64 && playerPos.z >= -1 && playerPos.z <= 13 && playerPos.y < 9.0) {
      return UnifiedPhysicsManager._zeroWindVec;
    }
    if (Math.abs(playerPos.x) <= 4.0 && Math.abs(playerPos.z) <= 3.5 && playerPos.y < 3.0) {
      return UnifiedPhysicsManager._zeroWindVec; // Inside starter cabin
    }

    // Gentle outdoor breeze / storm wind
    const isStorm = weatherType === 'storm' || weatherType === 'rain';
    const windStrength = isStorm ? 1.4 : 0.4;
    const time = performance.now() * 0.001;
    const wx = Math.sin(time * 0.5) * windStrength;
    const wz = Math.cos(time * 0.3) * windStrength * 0.8;

    return UnifiedPhysicsManager._windOutVec.set(wx, 0, wz);
  }

  // --- Radial Meteorite Shockwave Gameplay Event ---
  public triggerMeteorShockwave(
    origin: THREE.Vector3,
    radius: number = 180,
    maxImpulse: number = 8.5,
    playerPos: THREE.Vector3
  ): { impulseVector: THREE.Vector3; shockIntensity: number } {
    const dx = playerPos.x - origin.x;
    const dz = playerPos.z - origin.z;
    const dist = Math.hypot(dx, dz);

    if (dist >= radius) {
      return { impulseVector: new THREE.Vector3(0, 0, 0), shockIntensity: 0 };
    }

    // Bounded quadratic falloff
    const falloff = Math.max(0, 1 - dist / radius);
    const intensity = falloff * falloff;
    const impulseMag = intensity * maxImpulse;

    const normX = dist > 0.1 ? dx / dist : 0;
    const normZ = dist > 0.1 ? dz / dist : 1;

    const impulseVector = new THREE.Vector3(normX * impulseMag, 2.5 * intensity, normZ * impulseMag);
    return { impulseVector, shockIntensity: intensity };
  }

  // --- Collision Debug Mode (F3 / Developer Menu) ---
  public toggleDebugMode() {
    this.isDebugActive = !this.isDebugActive;
    if (this.isDebugActive) {
      this.renderDebugMeshes();
    } else {
      this.clearDebugMeshes();
    }
  }

  private renderDebugMeshes() {
    this.clearDebugMeshes();
    this.debugGroup = new THREE.Group();
    this.debugGroup.name = 'physics_colliders_debug';

    const boxMat = new THREE.MeshBasicMaterial({ color: 0x00ff88, wireframe: true });
    const doorMat = new THREE.MeshBasicMaterial({ color: 0x00ffff, wireframe: true });
    const npcMat = new THREE.MeshBasicMaterial({ color: 0xff00bb, wireframe: true });

    for (const c of this.colliders.values()) {
      if (c.shape === 'box' && c.halfExtents) {
        const geo = new THREE.BoxGeometry(c.halfExtents.x * 2, c.halfExtents.y * 2, c.halfExtents.z * 2);
        const mesh = new THREE.Mesh(geo, c.category === 'door' ? doorMat : boxMat);
        mesh.position.copy(c.position);
        if (c.rotationY) mesh.rotation.y = c.rotationY;
        this.debugGroup.add(mesh);
      } else if (c.shape === 'cylinder' && c.radius) {
        const geo = new THREE.CylinderGeometry(c.radius, c.radius, c.height || 2.0, 12);
        const mesh = new THREE.Mesh(geo, npcMat);
        mesh.position.copy(c.position);
        mesh.position.y += (c.height || 2.0) * 0.5;
        this.debugGroup.add(mesh);
      }
    }

    this.scene.add(this.debugGroup);
  }

  private clearDebugMeshes() {
    if (this.debugGroup) {
      this.scene.remove(this.debugGroup);
      this.debugGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
        }
      });
      this.debugGroup = null;
    }
  }
}
