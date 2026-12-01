import * as THREE from 'three';

export type CameraTrackMode =
  | 'none'
  | 'city_to_bedroom_flythrough'
  | 'town_establishing'
  | 'apartment_approach'
  | 'sky_observation'
  | 'meteor_track'
  | 'impact_view'
  | 'open_world_reveal'
  | 'shelter_seal'
  | 'friends_meet'
  | 'highway_overlook'
  | 'campaign_orbit';

export interface SplineWaypoint {
  pos: [number, number, number];
  lookAt: [number, number, number];
  fov?: number;
}

export class CinematicCameraManager {
  public camera: THREE.PerspectiveCamera;
  public mode: CameraTrackMode = 'none';
  public isCinematicActive: boolean = false;
  public trackTimer: number = 0;
  private duration: number = 5.0;

  private currentPos: THREE.Vector3 = new THREE.Vector3();
  private targetPos: THREE.Vector3 = new THREE.Vector3();
  private startLook: THREE.Vector3 = new THREE.Vector3();
  private lookTarget: THREE.Vector3 = new THREE.Vector3();
  private currentLook: THREE.Vector3 = new THREE.Vector3();

  // Multi-waypoint Catmull-Rom spline state (zero per-frame allocations)
  private posCurve: THREE.CatmullRomCurve3 | null = null;
  private lookCurve: THREE.CatmullRomCurve3 | null = null;
  private splineFovs: number[] = [];
  private savedCameraFov: number | null = null;
  private _tmpPos: THREE.Vector3 = new THREE.Vector3();
  private _tmpLook: THREE.Vector3 = new THREE.Vector3();
  private _tmpOffset: THREE.Vector3 = new THREE.Vector3();

  private onCompleteCallback: (() => void) | null = null;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  /**
   * Seamless 4-act aerial & interior flythrough:
   * Oakridge City -> Sanctuary Central Railway Station -> Player Compound -> The Aurelion F1 Bedroom.
   */
  public playOpeningCityToBedroomSequence(durationSeconds = 6.0, onComplete?: () => void) {
    const waypoints: SplineWaypoint[] = [
      // Act 1: Oakridge City Main Avenue & Town Life
      { pos: [2, 26, -68], lookAt: [4, 2, -16], fov: 58 },
      { pos: [12, 21, 30], lookAt: [0, 5, 165], fov: 58 },
      // Act 2: Sanctuary Central Railway Station & Express Tracks
      { pos: [18, 22, 112], lookAt: [0, 4, 182], fov: 60 },
      { pos: [-24, 24, 118], lookAt: [-48, 6, 48], fov: 58 },
      // Act 3: Player Compound Aerial Pan (Nexus, Courtyard, Garage, Aurelion)
      { pos: [-46, 32, 86], lookAt: [-54, 5, 34], fov: 56 },
      { pos: [-26, 11, -18], lookAt: [-26, 5.5, 34], fov: 54 },
      // Act 4: Approach Open South Double Doors -> F1 Foyer -> Bedroom Suite
      { pos: [-26, 3.0, 14], lookAt: [-26, 1.8, 34], fov: 53 },
      { pos: [-26, 2.05, 25.2], lookAt: [-26, 1.75, 35.0], fov: 51 },
      { pos: [-26, 1.95, 31.2], lookAt: [-28.8, 1.55, 37.5], fov: 50 },
      { pos: [-31.2, 1.88, 34.8], lookAt: [-31.5, 1.05, 41.8], fov: 49 },
      { pos: [-31.5, 1.85, 39.0], lookAt: [-31.5, 0.92, 41.8], fov: 48 },
    ];

    this.playSplineSequence('city_to_bedroom_flythrough', waypoints, durationSeconds, onComplete);
  }

  public playSplineSequence(
    mode: CameraTrackMode,
    waypoints: SplineWaypoint[],
    durationSeconds = 6.0,
    onComplete?: () => void
  ) {
    if (waypoints.length < 2) return;

    this.mode = mode;
    this.isCinematicActive = true;
    this.trackTimer = 0;
    this.duration = Math.max(1.0, durationSeconds);
    this.onCompleteCallback = onComplete || null;

    if (this.savedCameraFov === null) {
      this.savedCameraFov = this.camera.fov;
    }

    const posPts = waypoints.map((w) => new THREE.Vector3(w.pos[0], w.pos[1], w.pos[2]));
    const lookPts = waypoints.map((w) => new THREE.Vector3(w.lookAt[0], w.lookAt[1], w.lookAt[2]));
    this.posCurve = new THREE.CatmullRomCurve3(posPts, false, 'centripetal', 0.45);
    this.lookCurve = new THREE.CatmullRomCurve3(lookPts, false, 'centripetal', 0.45);
    this.splineFovs = waypoints.map((w) => w.fov ?? this.savedCameraFov ?? 60);

    const first = waypoints[0];
    const last = waypoints[waypoints.length - 1];
    this.currentPos.set(first.pos[0], first.pos[1], first.pos[2]);
    this.targetPos.set(last.pos[0], last.pos[1], last.pos[2]);
    this.startLook.set(first.lookAt[0], first.lookAt[1], first.lookAt[2]);
    this.lookTarget.set(last.lookAt[0], last.lookAt[1], last.lookAt[2]);

    this.camera.position.copy(this.currentPos);
    this.currentLook.copy(this.startLook);
    this.camera.lookAt(this.currentLook);

    const startFov = this.splineFovs[0];
    if (Math.abs(this.camera.fov - startFov) > 0.05) {
      this.camera.fov = startFov;
      this.camera.updateProjectionMatrix();
    }
  }

  public playTrack(mode: CameraTrackMode, durationSeconds = 5.0, onComplete?: () => void) {
    this.posCurve = null;
    this.lookCurve = null;
    this.splineFovs = [];
    this.mode = mode;
    this.isCinematicActive = true;
    this.trackTimer = 0;
    this.duration = Math.max(0.5, durationSeconds);
    this.onCompleteCallback = onComplete || null;

    if (mode === 'town_establishing') {
      this.currentPos.set(-20, 26, -42);
      this.targetPos.set(-26, 12, 14);
      this.startLook.set(0, 2, 0);
      this.lookTarget.set(-26, 2, 38);
    } else if (mode === 'apartment_approach') {
      this.currentPos.set(-26, 10, 20);
      this.targetPos.set(-26, 2.2, 34);
      this.startLook.set(-26, 2.0, 38);
      this.lookTarget.set(-26, 1.4, 38);
    } else if (mode === 'sky_observation') {
      this.currentPos.set(-10, 2.2, 16);
      this.targetPos.set(-10, 2.8, 16);
      this.startLook.set(-10, 30, -20);
      this.lookTarget.set(-40, 110, -90);
    } else if (mode === 'meteor_track') {
      this.currentPos.set(-15, 35, 10);
      this.targetPos.set(30, 28, 45);
      this.startLook.set(40, 60, 40);
      this.lookTarget.set(110, 15, 80);
    } else if (mode === 'impact_view') {
      this.currentPos.set(25, 18, 15);
      this.targetPos.set(32, 20, 22);
      this.startLook.set(110, 8, 80);
      this.lookTarget.set(110, 5, 80);
    } else if (mode === 'open_world_reveal') {
      this.currentPos.set(0, 4.0, 14.0);
      this.targetPos.set(0, 24.0, 36.0);
      this.startLook.set(0, 2.0, 0);
      this.lookTarget.set(0, 5.0, -35.0);
    } else if (mode === 'shelter_seal') {
      this.currentPos.set(-46, -2.5, 26);
      this.targetPos.set(-46, -3.2, 22);
      this.startLook.set(-46, -3.0, 20);
      this.lookTarget.set(-46, -2.0, 20);
    } else if (mode === 'friends_meet') {
      this.currentPos.set(-6, 2.4, 14);
      this.targetPos.set(-8, 2.2, 16);
      this.startLook.set(-10, 1.4, 17);
      this.lookTarget.set(-11, 1.4, 17);
    } else if (mode === 'highway_overlook') {
      this.currentPos.set(590, 8.0, 14);
      this.targetPos.set(600, 4.5, 20);
      this.startLook.set(300, 12, 10);
      this.lookTarget.set(0, 15, 0);
    }

    // Immediately snap camera to start of cutscene to prevent cross-map interpolation artifacts
    this.camera.position.copy(this.currentPos);
    this.currentLook.copy(this.startLook);
    this.camera.lookAt(this.currentLook);
  }

  /** A location-relative cinematic orbit for campaign milestone scenes. */
  public playCampaignOrbit(center: THREE.Vector3, durationSeconds = 5.5) {
    this.posCurve = null;
    this.lookCurve = null;
    this.splineFovs = [];
    this.mode = 'campaign_orbit';
    this.isCinematicActive = true;
    this.trackTimer = 0;
    this.duration = Math.max(1.5, durationSeconds);
    this.onCompleteCallback = null;
    this.currentPos.copy(center).add(this._tmpOffset.set(7.5, 4.2, 9.5));
    this.targetPos.copy(center).add(this._tmpOffset.set(-6.5, 3.2, 7.0));
    this.startLook.copy(center).add(this._tmpOffset.set(0, 1.6, 0));
    this.lookTarget.copy(center).add(this._tmpOffset.set(0, 1.4, 0));
    this.camera.position.copy(this.currentPos);
    this.currentLook.copy(this.startLook);
    this.camera.lookAt(this.startLook);
  }

  /** Framed landmark tracking shot with optional completion callback. */
  public playLocationTrack(
    focusPoint: THREE.Vector3,
    camStartOffset: THREE.Vector3,
    camEndOffset: THREE.Vector3,
    durationSeconds = 7.5,
    onComplete?: () => void
  ) {
    this.posCurve = null;
    this.lookCurve = null;
    this.splineFovs = [];
    this.mode = 'campaign_orbit';
    this.isCinematicActive = true;
    this.trackTimer = 0;
    this.duration = Math.max(2.0, durationSeconds);
    this.onCompleteCallback = onComplete || null;
    this.currentPos.copy(focusPoint).add(camStartOffset);
    this.targetPos.copy(focusPoint).add(camEndOffset);
    this.startLook.copy(focusPoint).add(this._tmpOffset.set(0, 1.4, 0));
    this.lookTarget.copy(focusPoint).add(this._tmpOffset.set(0, 1.2, 0));
    this.camera.position.copy(this.currentPos);
    this.currentLook.copy(this.startLook);
    this.camera.lookAt(this.startLook);
  }

  public update(delta: number): boolean {
    if (!this.isCinematicActive || this.mode === 'none') return false;

    const dt = THREE.MathUtils.clamp(delta, 1 / 240, 0.05);
    this.trackTimer += dt;

    if (this.trackTimer >= this.duration) {
      this.camera.position.copy(this.targetPos);
      this.camera.lookAt(this.lookTarget);
      this.endCinematic();
      return false;
    }

    const rawT = Math.min(1.0, this.trackTimer / this.duration);

    if (this.posCurve && this.lookCurve) {
      // Crisp cinematic ease-in/out while keeping continuous aerial cruise speed
      const smooth = rawT * rawT * (3 - 2 * rawT);
      const u = THREE.MathUtils.clamp(rawT * 0.72 + smooth * 0.28, 0, 1);

      this.posCurve.getPoint(u, this._tmpPos);
      this.lookCurve.getPoint(u, this._tmpLook);

      // Taper breathing down as camera enters the Aurelion interior corridor & bedroom
      const interiorFade = 1.0 - THREE.MathUtils.smoothstep(rawT, 0.65, 0.90);
      const breathAmp = 0.035 * (0.15 + 0.85 * interiorFade);
      this._tmpPos.y += Math.sin(this.trackTimer * 1.4) * breathAmp;
      this._tmpPos.x += Math.cos(this.trackTimer * 1.05) * (breathAmp * 0.6);

      // Frame-rate-independent damping that converges cleanly to targetPos at end of sequence
      const baseAlpha = 1 - Math.exp(-16 * dt);
      const followAlpha = rawT > 0.85
        ? THREE.MathUtils.lerp(baseAlpha, 1.0, (rawT - 0.85) / 0.15)
        : baseAlpha;
      this.camera.position.lerp(this._tmpPos, followAlpha);
      this.currentLook.lerp(this._tmpLook, followAlpha);
      this.camera.lookAt(this.currentLook);

      if (this.splineFovs.length > 1) {
        const fIdx = u * (this.splineFovs.length - 1);
        const i0 = Math.floor(fIdx);
        const i1 = Math.min(this.splineFovs.length - 1, i0 + 1);
        const alpha = fIdx - i0;
        const targetFov = THREE.MathUtils.lerp(this.splineFovs[i0], this.splineFovs[i1], alpha);
        if (Math.abs(this.camera.fov - targetFov) > 0.05) {
          this.camera.fov = targetFov;
          this.camera.updateProjectionMatrix();
        }
      }
      return true;
    }

    // Quintic smootherstep interpolation: 6t^5 - 15t^4 + 10t^3 for cinema-grade motion
    const ease = rawT * rawT * rawT * (rawT * (rawT * 6 - 15) + 10);

    this._tmpPos.lerpVectors(this.currentPos, this.targetPos, ease);
    this._tmpLook.lerpVectors(this.startLook, this.lookTarget, ease);

    // Subtle natural organic cinematic breathing (steadicam operator simulation)
    const breathY = Math.sin(this.trackTimer * 1.2) * 0.035;
    const breathX = Math.cos(this.trackTimer * 0.9) * 0.025;
    this._tmpPos.y += breathY;
    this._tmpPos.x += breathX;

    this.camera.position.copy(this._tmpPos);
    this.camera.lookAt(this._tmpLook);

    return true;
  }

  public skipCurrentCinematic() {
    this.endCinematic();
  }

  public endCinematic() {
    if (!this.isCinematicActive && this.mode === 'none') {
      return;
    }
    this.isCinematicActive = false;
    this.mode = 'none';
    this.posCurve = null;
    this.lookCurve = null;
    this.splineFovs = [];

    if (this.savedCameraFov !== null) {
      if (Math.abs(this.camera.fov - this.savedCameraFov) > 0.05) {
        this.camera.fov = this.savedCameraFov;
        this.camera.updateProjectionMatrix();
      }
      this.savedCameraFov = null;
    }

    const cb = this.onCompleteCallback;
    this.onCompleteCallback = null;
    cb?.();
  }
}
