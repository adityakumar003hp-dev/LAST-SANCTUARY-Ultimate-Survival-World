import * as THREE from 'three';
import { PlayerController } from '../PlayerController';
import { soundEngine } from '../../utils/audio';
import { extractHumanRigBones, updateHumanGaitPose } from '../rendering/HumanGaitAnimator';

export type InteractionState = 'IDLE' | 'APPROACH' | 'ALIGN' | 'ANIMATE' | 'COMPLETE' | 'EXITING';

export type HouseInteractionType =
  | 'bed_sleep'
  | 'wash_sink'
  | 'mirror_look'
  | 'shower'
  | 'toilet'
  | 'bathtub'
  | 'towel'
  | 'bath_cabinet'
  | 'bath_tap'
  | 'bath_light'
  | 'bath_door'
  | 'sofa_sit'
  | 'chair_sit'
  | 'kitchen_stove'
  | 'kitchen_sink'
  | 'wardrobe'
  | 'computer'
  | 'bedside_lamp'
  | 'clock';

export interface HouseInteractionConfig {
  id: HouseInteractionType;
  label: string;
  targetObjectPos: THREE.Vector3;
  targetObjectRotY: number;
  approachPos: THREE.Vector3;
  targetYaw: number;
  duration: number; // Duration of ANIMATE state in seconds (or -1 for persistent until input like sitting)
  privacyCamera?: boolean;
}

export class HouseInteractionController {
  private player: PlayerController;
  public state: InteractionState = 'IDLE';
  public currentType: HouseInteractionType | null = null;
  public config: HouseInteractionConfig | null = null;

  // Timers and phase progress
  private stateTimer = 0;
  private stateDuration = 0;
  private approachStartPos = new THREE.Vector3();
  private approachStartYaw = 0;

  // Persistent seated / resting state
  public isSeated = false;
  public seatedPos = new THREE.Vector3();
  public seatedYaw = 0;

  // Bed Sleep multi-phase tracking
  public sleepPhase: 'approach' | 'sit_edge' | 'recline' | 'sleeping' | 'wake_sit' | 'stand_up' = 'approach';
  public sleepTimer = 0;
  public sleepTotalDuration = 4.5;
  public bedMattressWorldPos = new THREE.Vector3();
  public bedStandWorldPos = new THREE.Vector3();
  private static readonly _tmpVecA = new THREE.Vector3();
  private static readonly _tmpVecB = new THREE.Vector3();

  // Callbacks
  public onPrompt?: (message: string) => void;
  public onSubtitle?: (data: { speaker: string; text: string; duration: number }) => void;
  public onCompleteAction?: (type: HouseInteractionType) => void;

  constructor(player: PlayerController) {
    this.player = player;
  }

  public get isInteracting(): boolean {
    return this.state !== 'IDLE';
  }

  public canInteract(): boolean {
    return this.state === 'IDLE';
  }

  /**
   * Starts a house interaction with full approach, alignment, animation, and exit.
   */
  public startInteraction(config: HouseInteractionConfig): boolean {
    if (this.state !== 'IDLE') return false;

    // Distance sanity check: cannot start interaction from excessive distance (> 4.5m)
    const distToTarget = this.player.position.distanceTo(config.approachPos);
    if (distToTarget > 4.5) {
      this.onPrompt?.('Too far away to interact.');
      return false;
    }

    this.config = config;
    this.currentType = config.id;
    this.state = 'APPROACH';
    this.stateTimer = 0;
    // Dynamic approach duration based on distance, minimum 0.35s
    this.stateDuration = Math.max(0.35, Math.min(1.2, distToTarget * 0.45));
    this.approachStartPos.copy(this.player.position);
    this.approachStartYaw = this.player.yaw;

    // Special setup for bed sleep
    if (config.id === 'bed_sleep') {
      this.sleepPhase = 'approach';
      this.sleepTimer = 0;
      this.bedMattressWorldPos.copy(config.targetObjectPos);
      this.bedStandWorldPos.copy(config.approachPos);
    }

    return true;
  }

  /**
   * Cancels any active interaction gracefully and restores normal avatar controls.
   */
  public cancelInteraction(): void {
    if (this.state === 'IDLE') return;
    this.state = 'IDLE';
    this.currentType = null;
    this.config = null;
    this.isSeated = false;
    this.resetAvatarPostures();
    this.onPrompt?.('Interaction ended.');
  }

  /**
   * Called every frame from GameEngine.update()
   */
  public update(delta: number, hasMovementInput: boolean): void {
    if (this.state === 'IDLE') return;

    // If seated and player pressed movement or jump, smoothly stand up
    if (this.isSeated && hasMovementInput) {
      this.isSeated = false;
      this.state = 'EXITING';
      this.stateTimer = 0;
      this.stateDuration = 0.4;
      this.onPrompt?.('Stood up.');
      return;
    }

    this.stateTimer += delta;

    switch (this.state) {
      case 'APPROACH': {
        const t = Math.min(1.0, this.stateTimer / Math.max(0.01, this.stateDuration));
        const smoothT = t * t * (3 - 2 * t); // Smoothstep

        // Interpolate position toward required approach position
        this.player.position.lerpVectors(this.approachStartPos, this.config!.approachPos, smoothT);
        this.player.velocity.set(0, 0, 0);

        // Smoothly rotate yaw
        this.player.yaw = THREE.MathUtils.lerp(this.approachStartYaw, this.config!.targetYaw, smoothT);

        // Walking gait motion during approach
        const bones = extractHumanRigBones(this.player.avatarGroup, '-Z');
        if (t < 0.98) {
          updateHumanGaitPose(
            bones,
            {
              speed: 2.3,
              walkSpeed: 4.5,
              stridePhase: this.stateTimer * 5.8,
              idlePhase: this.stateTimer * 2.0,
            },
            delta
          );
        }

        if (t >= 1.0) {
          this.player.position.copy(this.config!.approachPos);
          this.player.yaw = this.config!.targetYaw;
          updateHumanGaitPose(
            bones,
            {
              speed: 0,
              stridePhase: 0,
              idlePhase: this.stateTimer * 2.0,
            },
            0.25
          );
          this.state = 'ALIGN';
          this.stateTimer = 0;
          this.stateDuration = 0.25;
        }
        break;
      }

      case 'ALIGN': {
        const t = Math.min(1.0, this.stateTimer / this.stateDuration);
        this.player.yaw = THREE.MathUtils.lerp(this.player.yaw, this.config!.targetYaw, t);
        this.player.velocity.set(0, 0, 0);

        if (t >= 1.0) {
          this.state = 'ANIMATE';
          this.stateTimer = 0;
          this.stateDuration = this.config!.duration;
          this.setupAnimatePhase();
        }
        break;
      }

      case 'ANIMATE': {
        this.player.velocity.set(0, 0, 0);
        this.updateAnimatePhase(delta);

        // If animation has a timed duration and elapsed
        if (this.config!.duration > 0 && this.stateTimer >= this.config!.duration) {
          this.state = 'COMPLETE';
          this.stateTimer = 0;
          this.stateDuration = 0.4;
          this.onCompleteAction?.(this.currentType!);
        }
        break;
      }

      case 'COMPLETE': {
        this.state = 'EXITING';
        this.stateTimer = 0;
        this.stateDuration = 0.45;
        break;
      }

      case 'EXITING': {
        const t = Math.min(1.0, this.stateTimer / this.stateDuration);
        this.restoreAvatarPostures(t);

        if (t >= 1.0) {
          this.state = 'IDLE';
          this.currentType = null;
          this.config = null;
          this.isSeated = false;
          this.resetAvatarPostures();
        }
        break;
      }
    }
  }

  private setupAnimatePhase(): void {
    if (!this.config) return;
    const type = this.config.id;

    if (type === 'sofa_sit' || type === 'chair_sit') {
      this.isSeated = true;
      this.seatedPos.copy(this.config.approachPos);
      this.seatedYaw = this.config.targetYaw;
    } else if (type === 'toilet') {
      this.isSeated = true;
      this.seatedPos.copy(this.config.approachPos);
      this.seatedYaw = this.config.targetYaw;
    }
  }

  private updateAnimatePhase(delta: number): void {
    if (!this.config) return;
    const type = this.config.id;
    const elapsed = this.stateTimer;

    const bones = extractHumanRigBones(this.player.avatarGroup, '-Z');
    const {
      hips,
      spine,
      head,
      leftArm,
      rightArm,
      leftForearm,
      rightForearm,
      leftLeg,
      rightLeg,
      leftShin,
      rightShin,
      leftFoot,
      rightFoot,
    } = bones;

    // -------------------------------------------------------------
    // BED SLEEP: Multi-phase realistic lie-down & wake-up
    // -------------------------------------------------------------
    if (type === 'bed_sleep') {
      this.updateBedSleepAnimation(delta, elapsed);
      return;
    }

    // -------------------------------------------------------------
    // WASH SINK: Wash Hands & Face with flowing water
    // -------------------------------------------------------------
    if (type === 'wash_sink') {
      if (spine) spine.rotation.x = THREE.MathUtils.damp(spine.rotation.x, -0.22, 6, delta);
      const washRub = Math.sin(elapsed * 12.0) * 0.22;
      if (leftArm) {
        leftArm.rotation.x = 0.78 + washRub * 0.5;
        leftArm.rotation.z = 0.18;
      }
      if (rightArm) {
        rightArm.rotation.x = 0.78 - washRub * 0.5;
        rightArm.rotation.z = -0.18;
      }
      if (leftForearm) leftForearm.rotation.x = 0.62 + washRub;
      if (rightForearm) rightForearm.rotation.x = 0.62 - washRub;
      return;
    }

    // -------------------------------------------------------------
    // BATHROOM MIRROR: Look at reflection & inspect
    // -------------------------------------------------------------
    if (type === 'mirror_look') {
      if (spine) spine.rotation.x = THREE.MathUtils.damp(spine.rotation.x, 0, 6, delta);
      const headCheck = Math.sin(elapsed * 2.5) * 0.14;
      if (head) head.rotation.y = headCheck;
      if (rightArm) {
        rightArm.rotation.x = 0.92 + Math.sin(elapsed * 3.0) * 0.12;
        rightArm.rotation.z = -0.18;
      }
      if (rightForearm) rightForearm.rotation.x = 0.85;
      return;
    }

    // -------------------------------------------------------------
    // SHOWER: Standing wash with falling spray & steam
    // -------------------------------------------------------------
    if (type === 'shower') {
      this.player.avatarGroup.rotation.x = 0;
      this.player.avatarGroup.rotation.z = 0;
      const scrub = Math.sin(elapsed * 10.0) * 0.30;
      if (leftArm) {
        leftArm.rotation.x = 1.45 + scrub;
        leftArm.rotation.z = 0.22;
      }
      if (rightArm) {
        rightArm.rotation.x = 1.45 - scrub;
        rightArm.rotation.z = -0.22;
      }
      if (leftForearm) leftForearm.rotation.x = 0.95;
      if (rightForearm) rightForearm.rotation.x = 0.95;
      return;
    }

    // -------------------------------------------------------------
    // TOILET: Realistic seated posture with bent knees (-Z facing)
    // -------------------------------------------------------------
    if (type === 'toilet') {
      this.player.avatarGroup.rotation.x = 0;
      this.player.avatarGroup.rotation.z = 0;
      if (hips) hips.position.y = THREE.MathUtils.damp(hips.position.y, bones.hipsRestY - 0.30, 8, delta);
      this.player.position.y = THREE.MathUtils.damp(this.player.position.y, this.config.approachPos.y - 0.08, 8, delta);
      if (leftLeg) leftLeg.rotation.x = Math.PI / 2.15;
      if (rightLeg) rightLeg.rotation.x = Math.PI / 2.15;
      if (leftShin) leftShin.rotation.x = -Math.PI / 2.15;
      if (rightShin) rightShin.rotation.x = -Math.PI / 2.15;
      if (leftFoot) leftFoot.rotation.x = 0;
      if (rightFoot) rightFoot.rotation.x = 0;
      if (leftArm) leftArm.rotation.x = 0.42;
      if (rightArm) rightArm.rotation.x = 0.42;
      if (leftForearm) leftForearm.rotation.x = 0.65;
      if (rightForearm) rightForearm.rotation.x = 0.65;
      return;
    }

    // -------------------------------------------------------------
    // BATHTUB: Seated inside warm water
    // -------------------------------------------------------------
    if (type === 'bathtub') {
      if (hips) hips.position.y = THREE.MathUtils.damp(hips.position.y, bones.hipsRestY - 0.34, 6, delta);
      this.player.position.y = THREE.MathUtils.damp(this.player.position.y, this.config.approachPos.y - 0.14, 6, delta);
      if (leftLeg) leftLeg.rotation.x = Math.PI / 2.25;
      if (rightLeg) rightLeg.rotation.x = Math.PI / 2.25;
      if (leftShin) leftShin.rotation.x = -0.35;
      if (rightShin) rightShin.rotation.x = -0.35;
      if (leftArm) leftArm.rotation.x = 0.35;
      if (rightArm) rightArm.rotation.x = 0.35;
      if (leftForearm) leftForearm.rotation.x = 0.55;
      if (rightForearm) rightForearm.rotation.x = 0.55;
      return;
    }

    // -------------------------------------------------------------
    // TOWEL: Grab towel & drying gesture
    // -------------------------------------------------------------
    if (type === 'towel') {
      const dryMotion = Math.sin(elapsed * 9.0) * 0.25;
      if (leftArm) {
        leftArm.rotation.x = 0.95 + dryMotion;
        leftArm.rotation.z = 0.20;
      }
      if (rightArm) {
        rightArm.rotation.x = 0.95 - dryMotion;
        rightArm.rotation.z = -0.20;
      }
      if (leftForearm) leftForearm.rotation.x = 0.72;
      if (rightForearm) rightForearm.rotation.x = 0.72;
      return;
    }

    // -------------------------------------------------------------
    // SOFA & DINING CHAIR: Clean articulated seated posture
    // -------------------------------------------------------------
    if (type === 'sofa_sit' || type === 'chair_sit') {
      if (hips) hips.position.y = THREE.MathUtils.damp(hips.position.y, bones.hipsRestY - 0.30, 8, delta);
      this.player.position.y = THREE.MathUtils.damp(this.player.position.y, this.config.approachPos.y - 0.08, 8, delta);
      if (leftLeg) leftLeg.rotation.x = Math.PI / 2.15;
      if (rightLeg) rightLeg.rotation.x = Math.PI / 2.15;
      if (leftShin) leftShin.rotation.x = -Math.PI / 2.15;
      if (rightShin) rightShin.rotation.x = -Math.PI / 2.15;
      if (leftFoot) leftFoot.rotation.x = 0;
      if (rightFoot) rightFoot.rotation.x = 0;
      if (leftArm) leftArm.rotation.x = 0.36;
      if (rightArm) rightArm.rotation.x = 0.36;
      if (leftForearm) leftForearm.rotation.x = 0.62;
      if (rightForearm) rightForearm.rotation.x = 0.62;
      return;
    }

    // -------------------------------------------------------------
    // KITCHEN SINK / STOVE / WARDROBE / COMPUTER / CLOCK / LAMP
    // -------------------------------------------------------------
    if (type === 'kitchen_sink') {
      const scrub = Math.sin(elapsed * 10.0) * 0.2;
      if (leftArm) leftArm.rotation.x = 0.76 + scrub;
      if (rightArm) rightArm.rotation.x = 0.76 - scrub;
      if (leftForearm) leftForearm.rotation.x = 0.58;
      if (rightForearm) rightForearm.rotation.x = 0.58;
      return;
    }

    if (type === 'kitchen_stove' || type === 'bath_tap' || type === 'bath_light' || type === 'bedside_lamp') {
      if (rightArm) {
        rightArm.rotation.x = 1.05;
        rightArm.rotation.z = -0.10;
      }
      if (rightForearm) rightForearm.rotation.x = 0.42;
      return;
    }

    if (type === 'computer') {
      if (hips) hips.position.y = THREE.MathUtils.damp(hips.position.y, bones.hipsRestY - 0.30, 8, delta);
      this.player.position.y = THREE.MathUtils.damp(this.player.position.y, this.config.approachPos.y - 0.08, 8, delta);
      if (leftLeg) leftLeg.rotation.x = Math.PI / 2.15;
      if (rightLeg) rightLeg.rotation.x = Math.PI / 2.15;
      if (leftShin) leftShin.rotation.x = -Math.PI / 2.15;
      if (rightShin) rightShin.rotation.x = -Math.PI / 2.15;
      const typeL = Math.sin(elapsed * 16.0) * 0.08;
      const typeR = Math.cos(elapsed * 16.0) * 0.08;
      if (leftArm) leftArm.rotation.x = 0.58;
      if (rightArm) rightArm.rotation.x = 0.58;
      if (leftForearm) leftForearm.rotation.x = 0.85 + typeL;
      if (rightForearm) rightForearm.rotation.x = 0.85 + typeR;
      return;
    }

    if (type === 'bath_cabinet' || type === 'wardrobe') {
      if (rightArm) rightArm.rotation.x = 1.08;
      if (rightForearm) rightForearm.rotation.x = 0.35;
      return;
    }

    if (type === 'clock') {
      if (head) head.rotation.x = -0.25;
      return;
    }
  }

  /**
   * Bed sleep sequence:
   * 1. Sits on mattress edge
   * 2. Reclines smoothly onto mattress surface (Y = mattressTop = 0.88)
   * 3. Rests head on pillow, subtle breathing
   * 4. Sits up and stands beside bed on floor
   */
  private updateBedSleepAnimation(_delta: number, elapsed: number): void {
    const bones = extractHumanRigBones(this.player.avatarGroup, '-Z');
    const { hips, spine, leftArm, rightArm, leftForearm, rightForearm, leftLeg, rightLeg, leftShin, rightShin } = bones;

    const mattressY = this.bedMattressWorldPos.y;
    const sleepTotal = this.config!.duration;

    // Phase 1: 0.0s to 0.7s: Sits on mattress edge
    if (elapsed < 0.7) {
      this.sleepPhase = 'sit_edge';
      const t = elapsed / 0.7;
      const rimPos = HouseInteractionController._tmpVecA.set(
        this.bedStandWorldPos.x * 0.4 + this.bedMattressWorldPos.x * 0.6,
        mattressY - 0.16,
        this.bedMattressWorldPos.z
      );
      this.player.position.lerp(rimPos, t);
      if (hips) hips.position.y = THREE.MathUtils.lerp(bones.hipsRestY, bones.hipsRestY - 0.24, t);
      if (leftLeg) leftLeg.rotation.x = Math.PI / 2.2;
      if (rightLeg) rightLeg.rotation.x = Math.PI / 2.2;
      if (leftShin) leftShin.rotation.x = -Math.PI / 2.2;
      if (rightShin) rightShin.rotation.x = -Math.PI / 2.2;
      if (leftArm) leftArm.rotation.x = 0.35;
      if (rightArm) rightArm.rotation.x = 0.35;
      if (leftForearm) leftForearm.rotation.x = 0.48;
      if (rightForearm) rightForearm.rotation.x = 0.48;
    }
    // Phase 2: 0.7s to 1.4s: Reclines smoothly onto mattress surface
    else if (elapsed < 1.4) {
      this.sleepPhase = 'recline';
      const t = (elapsed - 0.7) / 0.7;
      const targetBedCenter = HouseInteractionController._tmpVecB.set(
        this.bedMattressWorldPos.x,
        mattressY + 0.08,
        this.bedMattressWorldPos.z
      );
      this.player.position.lerp(targetBedCenter, t);
      if (hips) hips.position.y = THREE.MathUtils.lerp(bones.hipsRestY - 0.24, bones.hipsRestY, t);

      this.player.avatarGroup.rotation.x = THREE.MathUtils.lerp(0, -Math.PI / 2, t);
      this.player.yaw = THREE.MathUtils.lerp(this.player.yaw, Math.PI, t);

      if (leftLeg) leftLeg.rotation.x = THREE.MathUtils.lerp(Math.PI / 2.2, 0.04, t);
      if (rightLeg) rightLeg.rotation.x = THREE.MathUtils.lerp(Math.PI / 2.2, 0.04, t);
      if (leftShin) leftShin.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2.2, -0.06, t);
      if (rightShin) rightShin.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2.2, -0.06, t);
      if (leftArm) leftArm.rotation.x = THREE.MathUtils.lerp(0.35, 0.06, t);
      if (rightArm) rightArm.rotation.x = THREE.MathUtils.lerp(0.35, 0.06, t);
      if (leftForearm) leftForearm.rotation.x = THREE.MathUtils.lerp(0.48, 0.18, t);
      if (rightForearm) rightForearm.rotation.x = THREE.MathUtils.lerp(0.48, 0.18, t);
    }
    // Phase 3: 1.4s to (total - 0.8s): Peaceful sleeping with breathing on mattress
    else if (elapsed < sleepTotal - 0.8) {
      this.sleepPhase = 'sleeping';
      this.player.position.x = this.bedMattressWorldPos.x;
      this.player.position.z = this.bedMattressWorldPos.z;

      const breathe = Math.sin(elapsed * 2.2) * 0.014;
      this.player.position.y = mattressY + 0.08 + breathe;
      if (hips) hips.position.y = bones.hipsRestY;
      if (spine) spine.rotation.set(0, 0, 0);

      this.player.avatarGroup.rotation.x = -Math.PI / 2;
      this.player.yaw = Math.PI;

      if (leftLeg) leftLeg.rotation.x = 0.04;
      if (rightLeg) rightLeg.rotation.x = 0.04;
      if (leftShin) leftShin.rotation.x = -0.08;
      if (rightShin) rightShin.rotation.x = -0.08;
      if (leftArm) leftArm.rotation.x = 0.06;
      if (rightArm) rightArm.rotation.x = 0.06;
    }
    // Phase 4: Wake up: upper body rises to sitting position
    else if (elapsed < sleepTotal - 0.2) {
      this.sleepPhase = 'wake_sit';
      const t = (elapsed - (sleepTotal - 0.8)) / 0.6;
      this.player.avatarGroup.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, 0, t);
      this.player.position.x = THREE.MathUtils.lerp(this.bedMattressWorldPos.x, this.bedStandWorldPos.x * 0.4 + this.bedMattressWorldPos.x * 0.6, t);
      this.player.position.y = THREE.MathUtils.lerp(mattressY + 0.08, mattressY - 0.16, t);
      if (hips) hips.position.y = THREE.MathUtils.lerp(bones.hipsRestY, bones.hipsRestY - 0.24, t);

      if (leftLeg) leftLeg.rotation.x = THREE.MathUtils.lerp(0.04, Math.PI / 2.2, t);
      if (rightLeg) rightLeg.rotation.x = THREE.MathUtils.lerp(0.04, Math.PI / 2.2, t);
      if (leftShin) leftShin.rotation.x = THREE.MathUtils.lerp(-0.08, -Math.PI / 2.2, t);
      if (rightShin) rightShin.rotation.x = THREE.MathUtils.lerp(-0.08, -Math.PI / 2.2, t);
    }
    // Phase 5: Stands up beside bed on the floor
    else {
      this.sleepPhase = 'stand_up';
      const t = (elapsed - (sleepTotal - 0.2)) / 0.2;
      this.player.position.lerp(this.bedStandWorldPos, t);
      this.player.avatarGroup.rotation.x = 0;
      this.player.yaw = this.config!.targetYaw;
      if (hips) hips.position.y = THREE.MathUtils.lerp(bones.hipsRestY - 0.24, bones.hipsRestY, t);
      if (leftLeg) leftLeg.rotation.x = 0;
      if (rightLeg) rightLeg.rotation.x = 0;
      if (leftShin) leftShin.rotation.x = -0.04;
      if (rightShin) rightShin.rotation.x = -0.04;
      if (leftArm) leftArm.rotation.x = 0;
      if (rightArm) rightArm.rotation.x = 0;
    }
  }

  private restoreAvatarPostures(t: number): void {
    const bones = extractHumanRigBones(this.player.avatarGroup, '-Z');
    const { hips, spine, head, leftArm, rightArm, leftForearm, rightForearm, leftLeg, rightLeg, leftShin, rightShin, leftFoot, rightFoot } = bones;

    this.player.avatarGroup.rotation.x = THREE.MathUtils.lerp(this.player.avatarGroup.rotation.x, 0, t);
    this.player.avatarGroup.rotation.z = THREE.MathUtils.lerp(this.player.avatarGroup.rotation.z, 0, t);

    if (this.config) {
      this.player.position.y = THREE.MathUtils.lerp(this.player.position.y, this.config.approachPos.y, t);
    }

    if (hips) {
      hips.position.y = THREE.MathUtils.lerp(hips.position.y, bones.hipsRestY, t);
      hips.position.x = THREE.MathUtils.lerp(hips.position.x, 0, t);
    }
    if (spine) {
      spine.rotation.x = THREE.MathUtils.lerp(spine.rotation.x, 0, t);
      spine.rotation.z = THREE.MathUtils.lerp(spine.rotation.z, 0, t);
    }
    if (head) {
      head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, 0, t);
      head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, 0, t);
    }
    if (leftLeg) leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, t);
    if (rightLeg) rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, t);
    if (leftShin) leftShin.rotation.x = THREE.MathUtils.lerp(leftShin.rotation.x, -0.04, t);
    if (rightShin) rightShin.rotation.x = THREE.MathUtils.lerp(rightShin.rotation.x, -0.04, t);
    if (leftFoot) leftFoot.rotation.x = THREE.MathUtils.lerp(leftFoot.rotation.x, 0, t);
    if (rightFoot) rightFoot.rotation.x = THREE.MathUtils.lerp(rightFoot.rotation.x, 0, t);
    if (leftArm) {
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, 0, t);
      leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, -0.065, t);
    }
    if (rightArm) {
      rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, 0, t);
      rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, 0.065, t);
    }
    if (leftForearm) leftForearm.rotation.x = THREE.MathUtils.lerp(leftForearm.rotation.x, 0.16, t);
    if (rightForearm) rightForearm.rotation.x = THREE.MathUtils.lerp(rightForearm.rotation.x, 0.16, t);
  }

  private resetAvatarPostures(): void {
    this.player.avatarGroup.rotation.x = 0;
    this.player.avatarGroup.rotation.z = 0;
    const bones = extractHumanRigBones(this.player.avatarGroup, '-Z');
    if (bones.hips) {
      bones.hips.position.set(0, bones.hipsRestY, 0);
      bones.hips.rotation.set(0, 0, 0);
    }
    if (bones.spine) bones.spine.rotation.set(0, 0, 0);
    if (bones.head) bones.head.rotation.set(0, 0, 0);
    if (bones.leftLeg) bones.leftLeg.rotation.x = 0;
    if (bones.rightLeg) bones.rightLeg.rotation.x = 0;
    if (bones.leftShin) bones.leftShin.rotation.x = -0.04;
    if (bones.rightShin) bones.rightShin.rotation.x = -0.04;
    if (bones.leftFoot) bones.leftFoot.rotation.x = 0;
    if (bones.rightFoot) bones.rightFoot.rotation.x = 0;
    if (bones.leftArm) {
      bones.leftArm.rotation.x = 0;
      bones.leftArm.rotation.z = -0.065;
    }
    if (bones.rightArm) {
      bones.rightArm.rotation.x = 0;
      bones.rightArm.rotation.z = 0.065;
    }
    if (bones.leftForearm) bones.leftForearm.rotation.x = 0.16;
    if (bones.rightForearm) bones.rightForearm.rotation.x = 0.16;
  }
}
