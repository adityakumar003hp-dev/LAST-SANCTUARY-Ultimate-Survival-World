import * as THREE from 'three';

export interface HumanRigBones {
  facing: '-Z' | '+Z';
  fwd: 1 | -1; // +1 for -Z facing (rotation.x > 0 swings downward limb forward toward -Z), -1 for +Z facing
  hipsRestY: number;
  hips: THREE.Object3D | null;
  spine: THREE.Object3D | null;
  torso: THREE.Object3D | null;
  head: THREE.Object3D | null;
  leftLeg: THREE.Object3D | null;
  rightLeg: THREE.Object3D | null;
  leftShin: THREE.Object3D | null;
  rightShin: THREE.Object3D | null;
  leftFoot: THREE.Object3D | null;
  rightFoot: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
  rightArm: THREE.Object3D | null;
  leftForearm: THREE.Object3D | null;
  rightForearm: THREE.Object3D | null;
}

export interface HumanGaitParams {
  /** Current horizontal movement speed in m/s (0 = idle). */
  speed: number;
  /** Reference walk speed in m/s (used to normalize stride amplitude; default 4.5). */
  walkSpeed?: number;
  /** Reference sprint speed in m/s (default 7.5). */
  runSpeed?: number;
  /** Gait cycle phase in radians (advances when moving). */
  stridePhase: number;
  /** Slow idle breathing / micro-shift clock in radians. */
  idlePhase: number;
  isGrounded?: boolean;
  isCrouching?: boolean;
  isSwimming?: boolean;
  isSleeping?: boolean;
  /** Keep right arm/forearm untouched (e.g., holding luggage, phone, weapon swing, camera). */
  lockRightArm?: boolean;
  /** Keep both arms untouched (e.g., panic, stunned, clipboard, gesture). */
  lockArms?: boolean;
  /** Keep head untouched (e.g., custom look-at). */
  lockHead?: boolean;
  /** Optional subtle chest breath scale (default true). */
  animateBreathing?: boolean;
}

/**
 * Extracts and caches articulated human rig bones onto `root.userData.__gaitRig`
 * so per-frame gait updates perform zero scene-graph searches.
 */
export function extractHumanRigBones(root: THREE.Object3D, facingOverride?: '-Z' | '+Z'): HumanRigBones {
  const cached = root.userData.__gaitRig as HumanRigBones | undefined;
  if (cached && (!facingOverride || cached.facing === facingOverride)) {
    return cached;
  }

  const facing: '-Z' | '+Z' = facingOverride ?? (root.userData.__facing === '+Z' ? '+Z' : '-Z');
  const fwd: 1 | -1 = facing === '-Z' ? 1 : -1;

  const hips = root.getObjectByName('hips') ?? null;
  const spine = root.getObjectByName('spine') ?? null;
  const torso = root.getObjectByName('torso') ?? null;
  const head = root.getObjectByName('head') ?? null;
  const leftLeg = root.getObjectByName('leftLeg') ?? root.getObjectByName('lLeg') ?? null;
  const rightLeg = root.getObjectByName('rightLeg') ?? root.getObjectByName('rLeg') ?? null;
  const leftShin = root.getObjectByName('leftShin') ?? null;
  const rightShin = root.getObjectByName('rightShin') ?? null;
  const leftFoot = root.getObjectByName('leftFoot') ?? null;
  const rightFoot = root.getObjectByName('rightFoot') ?? null;
  const leftArm = root.getObjectByName('leftArm') ?? root.getObjectByName('lArm') ?? null;
  const rightArm = root.getObjectByName('rightArm') ?? root.getObjectByName('rArm') ?? null;
  const leftForearm = root.getObjectByName('leftForearm') ?? null;
  const rightForearm = root.getObjectByName('rightForearm') ?? null;

  const hipsRestY = typeof hips?.userData?.__restY === 'number' ? hips.userData.__restY : 0.89;

  const bones: HumanRigBones = {
    facing,
    fwd,
    hipsRestY,
    hips,
    spine,
    torso,
    head,
    leftLeg,
    rightLeg,
    leftShin,
    rightShin,
    leftFoot,
    rightFoot,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
  };

  root.userData.__gaitRig = bones;
  return bones;
}

/**
 * Computes realistic single-leg human biomechanical angles at phase `p` (0 = heel strike).
 * Returned angles are sign-neutral anatomical flexions:
 * - hipFlex: + = thigh forward, - = thigh extended behind
 * - kneeFlex: >= 0 (knee bends backward)
 * - ankleFlex: + = dorsiflexion (toes up), - = plantarflexion (push-off)
 */
function computeLegAngles(
  p: number,
  hipFwdAmp: number,
  hipBackAmp: number,
  swingKneeMax: number,
  crouchOffset: number
): { hipFlex: number; kneeFlex: number; ankleFlex: number } {
  const cosP = Math.cos(p);
  const sinP = Math.sin(p);

  // Asymmetric hip trajectory: longer stride reach forward, crisp push-off behind
  const hipFlex = cosP >= 0 ? cosP * hipFwdAmp : cosP * hipBackAmp;

  // Double-peaked human knee flexion:
  // 1) Loading-response cushion yield right after heel strike (p ~ 0.45)
  // 2) Pre-swing knee bend initiating toe-off
  // 3) Deep swing flexion clearing ground during swing phase (sinP < 0)
  const stanceYield = Math.max(0, Math.sin(p * 2)) * Math.max(0, cosP) * 0.22;
  const preSwingBend = sinP >= -0.15 ? Math.pow(Math.max(0, -cosP), 2.1) * 0.42 : 0;
  const swingBend = Math.pow(Math.max(0, -sinP), 1.15) * swingKneeMax;
  const kneeFlex = Math.min(1.65, 0.05 + crouchOffset + stanceYield + preSwingBend + swingBend);

  // 3-phase human ankle articulation:
  // - Heel-strike dorsiflexion (cosP > 0.65)
  // - Flat-foot stance compliance (counters hip - knee so boot sole rests flat on ground)
  // - Terminal stance plantarflexion push-off (trailing leg before lift)
  const heelStrikeWeight = THREE.MathUtils.smoothstep(cosP, 0.55, 0.96) * THREE.MathUtils.smoothstep(sinP, -0.45, 0.35);
  const stanceFlatWeight = THREE.MathUtils.smoothstep(sinP, 0.12, 0.55) * THREE.MathUtils.smoothstep(cosP, -0.45, 0.72);
  const pushOffWeight = THREE.MathUtils.smoothstep(-cosP, 0.35, 0.92) * THREE.MathUtils.smoothstep(sinP, -0.45, 0.45);
  const swingClearWeight = THREE.MathUtils.smoothstep(-sinP, 0.15, 0.75);

  const flatFootAnkle = -(hipFlex - kneeFlex);
  const heelStrikeAnkle = -(hipFlex - kneeFlex) + 0.26;
  const pushOffAnkle = -0.34;
  const swingAnkle = 0.10;

  const totalW = Math.max(0.001, heelStrikeWeight + stanceFlatWeight + pushOffWeight + swingClearWeight);
  const ankleFlex =
    (heelStrikeWeight * heelStrikeAnkle +
      stanceFlatWeight * flatFootAnkle +
      pushOffWeight * pushOffAnkle +
      swingClearWeight * swingAnkle) /
    totalW;

  return { hipFlex, kneeFlex, ankleFlex };
}

/**
 * Updates full-body human posture, hip COM vertical/lateral sway, pelvic/spinal counter-twist,
 * dual-joint legs+ankles, and phase-lagged arm/elbow swing with zero allocations.
 */
export function updateHumanGaitPose(bones: HumanRigBones, params: HumanGaitParams, delta: number): void {
  const fwd = bones.fwd;
  const walkRef = params.walkSpeed ?? 4.5;
  const runRef = params.runSpeed ?? 7.5;
  const speed = Math.max(0, params.speed);
  const isGrounded = params.isGrounded ?? true;
  const isCrouching = Boolean(params.isCrouching);
  const isSwimming = Boolean(params.isSwimming);
  const isSleeping = Boolean(params.isSleeping);
  const lockArms = Boolean(params.lockArms);
  const lockRightArm = Boolean(params.lockRightArm) || lockArms;
  const lockHead = Boolean(params.lockHead);

  const moveBlend = THREE.MathUtils.clamp(speed / Math.max(1.2, walkRef * 0.55), 0, 1);
  const sprintBlend = THREE.MathUtils.clamp((speed - walkRef) / Math.max(0.5, runRef - walkRef), 0, 1);

  const {
    hips,
    spine,
    torso,
    head,
    leftLeg,
    rightLeg,
    leftShin,
    rightShin,
    leftFoot,
    rightFoot,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
  } = bones;

  // --- SLEEPING POSE ---
  if (isSleeping) {
    if (hips) {
      hips.position.y = THREE.MathUtils.damp(hips.position.y, bones.hipsRestY, 10, delta);
      hips.position.x = THREE.MathUtils.damp(hips.position.x, 0, 10, delta);
      hips.rotation.set(0, 0, 0);
    }
    if (spine) spine.rotation.set(0, 0, 0);
    if (leftLeg) leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0.08 * fwd, 10, delta);
    if (rightLeg) rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0.08 * fwd, 10, delta);
    if (leftShin) leftShin.rotation.x = THREE.MathUtils.damp(leftShin.rotation.x, -0.14 * fwd, 10, delta);
    if (rightShin) rightShin.rotation.x = THREE.MathUtils.damp(rightShin.rotation.x, -0.14 * fwd, 10, delta);
    if (leftFoot) leftFoot.rotation.x = THREE.MathUtils.damp(leftFoot.rotation.x, -0.10 * fwd, 10, delta);
    if (rightFoot) rightFoot.rotation.x = THREE.MathUtils.damp(rightFoot.rotation.x, -0.10 * fwd, 10, delta);
    if (!lockArms && leftArm) leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, 0.12 * fwd, 10, delta);
    if (!lockRightArm && rightArm) rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, 0.12 * fwd, 10, delta);
    return;
  }

  // --- SWIMMING POSE ---
  if (isSwimming) {
    const swimCycle = Math.sin(params.idlePhase * 3.8);
    if (hips) {
      hips.position.y = THREE.MathUtils.damp(hips.position.y, bones.hipsRestY, 10, delta);
      hips.position.x = THREE.MathUtils.damp(hips.position.x, 0, 10, delta);
      hips.rotation.y = THREE.MathUtils.damp(hips.rotation.y, swimCycle * 0.08 * fwd, 10, delta);
      hips.rotation.z = THREE.MathUtils.damp(hips.rotation.z, 0, 10, delta);
    }
    if (spine) {
      spine.rotation.x = THREE.MathUtils.damp(spine.rotation.x, 0.14 * fwd, 8, delta);
      spine.rotation.y = THREE.MathUtils.damp(spine.rotation.y, -swimCycle * 0.12 * fwd, 8, delta);
      spine.rotation.z = THREE.MathUtils.damp(spine.rotation.z, 0, 8, delta);
    }
    if (leftLeg && rightLeg) {
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, swimCycle * 0.62 * fwd, 14, delta);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, -swimCycle * 0.62 * fwd, 14, delta);
    }
    if (leftShin && rightShin) {
      leftShin.rotation.x = THREE.MathUtils.damp(leftShin.rotation.x, -Math.max(0.08, -swimCycle * 0.42 + 0.18) * fwd, 14, delta);
      rightShin.rotation.x = THREE.MathUtils.damp(rightShin.rotation.x, -Math.max(0.08, swimCycle * 0.42 + 0.18) * fwd, 14, delta);
    }
    if (leftFoot && rightFoot) {
      leftFoot.rotation.x = THREE.MathUtils.damp(leftFoot.rotation.x, -0.35 * fwd, 10, delta);
      rightFoot.rotation.x = THREE.MathUtils.damp(rightFoot.rotation.x, -0.35 * fwd, 10, delta);
    }
    if (!lockArms && leftArm) {
      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, (Math.PI / 3 + Math.cos(params.idlePhase * 2.8) * 0.55) * fwd, 14, delta);
      if (leftForearm) leftForearm.rotation.x = THREE.MathUtils.damp(leftForearm.rotation.x, 0.52 * fwd, 14, delta);
    }
    return;
  }

  // --- AIRBORNE JUMP / FALL POSE ---
  if (!isGrounded) {
    if (hips) {
      hips.position.y = THREE.MathUtils.damp(hips.position.y, bones.hipsRestY - 0.04, 12, delta);
      hips.position.x = THREE.MathUtils.damp(hips.position.x, 0, 12, delta);
      hips.rotation.y = THREE.MathUtils.damp(hips.rotation.y, 0.08 * fwd, 10, delta);
      hips.rotation.z = THREE.MathUtils.damp(hips.rotation.z, 0, 10, delta);
    }
    if (spine) {
      spine.rotation.x = THREE.MathUtils.damp(spine.rotation.x, -0.14 * fwd, 10, delta);
      spine.rotation.y = THREE.MathUtils.damp(spine.rotation.y, -0.06 * fwd, 10, delta);
      spine.rotation.z = THREE.MathUtils.damp(spine.rotation.z, 0, 10, delta);
    }
    if (leftLeg) leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0.48 * fwd, 12, delta);
    if (rightLeg) rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, -0.18 * fwd, 12, delta);
    if (leftShin) leftShin.rotation.x = THREE.MathUtils.damp(leftShin.rotation.x, -0.78 * fwd, 12, delta);
    if (rightShin) rightShin.rotation.x = THREE.MathUtils.damp(rightShin.rotation.x, -0.45 * fwd, 12, delta);
    if (leftFoot) leftFoot.rotation.x = THREE.MathUtils.damp(leftFoot.rotation.x, -0.18 * fwd, 12, delta);
    if (rightFoot) rightFoot.rotation.x = THREE.MathUtils.damp(rightFoot.rotation.x, -0.24 * fwd, 12, delta);
    if (!lockArms && leftArm) {
      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, 0.55 * fwd, 12, delta);
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, -0.26, 12, delta);
      if (leftForearm) leftForearm.rotation.x = THREE.MathUtils.damp(leftForearm.rotation.x, 0.65 * fwd, 12, delta);
    }
    if (!lockRightArm && rightArm) {
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, -0.28 * fwd, 12, delta);
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, 0.26, 12, delta);
      if (rightForearm) rightForearm.rotation.x = THREE.MathUtils.damp(rightForearm.rotation.x, 0.55 * fwd, 12, delta);
    }
    return;
  }

  // --- GROUNDED REAL-HUMAN WALK / JOG / SPRINT / CROUCH / IDLE ---
  const pL = params.stridePhase;
  const pR = params.stridePhase + Math.PI;
  const cosL = Math.cos(pL);
  const sinL = Math.sin(pL);

  const crouchScale = isCrouching ? 0.68 : 1.0;
  const hipFwdAmp = THREE.MathUtils.lerp(0.46, 0.72, sprintBlend) * moveBlend * crouchScale;
  const hipBackAmp = THREE.MathUtils.lerp(0.38, 0.62, sprintBlend) * moveBlend * crouchScale;
  const swingKneeMax = THREE.MathUtils.lerp(0.88, 1.32, sprintBlend) * moveBlend;
  const crouchKneeBase = isCrouching ? 0.52 : 0.0;

  const legL = computeLegAngles(pL, hipFwdAmp, hipBackAmp, swingKneeMax, crouchKneeBase);
  const legR = computeLegAngles(pR, hipFwdAmp, hipBackAmp, swingKneeMax, crouchKneeBase);

  // Subtle natural human idle weight shift when stationary
  const idleSway = Math.sin(params.idlePhase * 0.65) * 0.012 * (1 - moveBlend);
  const idleHipDrop = Math.sin(params.idlePhase * 0.65) * 0.018 * (1 - moveBlend);

  // Center-of-mass bounce: lowest after heel-strike (cos(2*p) = +1), tallest at mid-stance (cos(2*p) = -1)
  const bounceAmp = (isCrouching ? 0.014 : THREE.MathUtils.lerp(0.026, 0.048, sprintBlend)) * moveBlend;
  const crouchDrop = isCrouching ? -0.22 : 0;
  const targetHipsY = bones.hipsRestY + crouchDrop - Math.cos(pL * 2) * bounceAmp;

  // Lateral weight shift over stance foot + pelvic drop + hip counter-twist
  const lateralSway = (-sinL * 0.022 * moveBlend) + idleSway;
  const pelvicDrop = (sinL * 0.038 * moveBlend) + idleHipDrop;
  const pelvisTwist = cosL * THREE.MathUtils.lerp(0.085, 0.135, sprintBlend) * moveBlend;
  const spineTwist = -cosL * THREE.MathUtils.lerp(0.135, 0.21, sprintBlend) * moveBlend;
  const spineForwardLean = isCrouching
    ? 0.26
    : THREE.MathUtils.lerp(0.045, 0.16, sprintBlend) * moveBlend;

  const dampRate = moveBlend > 0.15 ? 20 : 10;

  if (hips) {
    hips.position.y = THREE.MathUtils.damp(hips.position.y, targetHipsY, dampRate, delta);
    hips.position.x = THREE.MathUtils.damp(hips.position.x, lateralSway, dampRate, delta);
    hips.rotation.y = THREE.MathUtils.damp(hips.rotation.y, -pelvisTwist * fwd, dampRate, delta);
    hips.rotation.z = THREE.MathUtils.damp(hips.rotation.z, pelvicDrop, dampRate, delta);
  }

  if (spine) {
    spine.rotation.x = THREE.MathUtils.damp(spine.rotation.x, -spineForwardLean * fwd, 12, delta);
    spine.rotation.y = THREE.MathUtils.damp(spine.rotation.y, -spineTwist * fwd, dampRate, delta);
    spine.rotation.z = THREE.MathUtils.damp(spine.rotation.z, -pelvicDrop * 0.72, dampRate, delta);
  }

  if (torso && params.animateBreathing !== false) {
    const breath = 1.0 + Math.sin(params.idlePhase) * (0.016 + sprintBlend * 0.014);
    torso.scale.set(breath, 1.0, breath);
  }

  if (head && !lockHead) {
    // Gaze stabilization counters upper-body yaw twist while subtle stride nod & idle look stay organic
    const headPitch =
      Math.sin(params.idlePhase * 0.7) * 0.024 +
      (isCrouching ? 0.14 : THREE.MathUtils.lerp(0.02, 0.08, sprintBlend) * moveBlend) +
      Math.cos(pL * 2) * 0.018 * moveBlend;
    const headYaw =
      spineTwist * 0.70 * fwd +
      Math.sin(params.idlePhase * 0.42) * 0.045 * (1 - moveBlend);
    head.rotation.x = THREE.MathUtils.damp(head.rotation.x, headPitch * fwd, 10, delta);
    head.rotation.y = THREE.MathUtils.damp(head.rotation.y, headYaw, 10, delta);
  }

  // Apply hip, knee, and ankle angles
  // When idle, give subtle relaxed natural stance (one knee micro-softened) instead of wooden symmetry
  const idleKneeL = 0.06 * (1 - moveBlend);
  const idleKneeR = 0.03 * (1 - moveBlend);
  const idleHipL = 0.03 * (1 - moveBlend);
  const idleHipR = -0.02 * (1 - moveBlend);

  if (leftLeg) {
    leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, (legL.hipFlex + idleHipL) * fwd, dampRate, delta);
  }
  if (rightLeg) {
    rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, (legR.hipFlex + idleHipR) * fwd, dampRate, delta);
  }
  if (leftShin) {
    leftShin.rotation.x = THREE.MathUtils.damp(leftShin.rotation.x, -(legL.kneeFlex + idleKneeL) * fwd, dampRate, delta);
  }
  if (rightShin) {
    rightShin.rotation.x = THREE.MathUtils.damp(rightShin.rotation.x, -(legR.kneeFlex + idleKneeR) * fwd, dampRate, delta);
  }
  if (leftFoot) {
    leftFoot.rotation.x = THREE.MathUtils.damp(leftFoot.rotation.x, legL.ankleFlex * fwd, dampRate, delta);
  }
  if (rightFoot) {
    rightFoot.rotation.x = THREE.MathUtils.damp(rightFoot.rotation.x, legR.ankleFlex * fwd, dampRate, delta);
  }

  // Natural opposing human arm & forearm swing with elbow bend and subtle inward sweep
  const armSwingAmp = THREE.MathUtils.lerp(0.40, 0.78, sprintBlend) * moveBlend * (isCrouching ? 0.72 : 1.0);
  const baseElbowBend = THREE.MathUtils.lerp(0.24, 1.28, sprintBlend) * moveBlend + 0.16 * (1 - moveBlend);

  // Left arm swings forward when right leg swings forward (-cosL)
  const leftArmTarget = (-cosL * armSwingAmp) + Math.sin(params.idlePhase) * 0.022 * (1 - moveBlend);
  const leftElbowTarget = baseElbowBend + Math.max(0, -cosL) * THREE.MathUtils.lerp(0.26, 0.42, sprintBlend) * moveBlend;
  const leftAdductTarget = -0.065 + Math.max(0, -cosL) * 0.045 * moveBlend;

  if (!lockArms && leftArm) {
    leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, leftArmTarget * fwd, dampRate, delta);
    leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, leftAdductTarget, 12, delta);
    if (leftForearm) {
      leftForearm.rotation.x = THREE.MathUtils.damp(leftForearm.rotation.x, leftElbowTarget * fwd, dampRate, delta);
    }
  }

  // Right arm swings forward when left leg swings forward (+cosL)
  const rightArmTarget = (cosL * armSwingAmp) - Math.sin(params.idlePhase) * 0.022 * (1 - moveBlend);
  const rightElbowTarget = baseElbowBend + Math.max(0, cosL) * THREE.MathUtils.lerp(0.26, 0.42, sprintBlend) * moveBlend;
  const rightAdductTarget = 0.065 - Math.max(0, cosL) * 0.045 * moveBlend;

  if (!lockRightArm && rightArm) {
    rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, rightArmTarget * fwd, dampRate, delta);
    rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, rightAdductTarget, 12, delta);
    if (rightForearm) {
      rightForearm.rotation.x = THREE.MathUtils.damp(rightForearm.rotation.x, rightElbowTarget * fwd, dampRate, delta);
    }
  }
}
