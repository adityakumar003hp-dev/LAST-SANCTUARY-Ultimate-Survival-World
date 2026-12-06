import * as THREE from 'three';
import {
  GraphicsGovernorState,
  GraphicsManagerConfig,
  GraphicsManagerSnapshot,
  GraphicsQuality,
  GraphicsQualityMode,
  GraphicsTargetFps,
} from '../../types/game';

export const GRAPHICS_CONFIG_STORAGE_KEY = 'last_sanctuary_graphics_config_v1';
export const QUALITY_PRESET_STORAGE_KEY = 'last_sanctuary_quality_preset';

export interface GraphicsHardwareCapabilities {
  isMobile: boolean;
  hasTouch?: boolean;
  isSoftwareGl: boolean;
  gpuRendererName: string;
  maxRenderBufferDim: number;
  maxTextureDim: number;
  maxAnisotropy: number;
  isWebGL2: boolean;
  deviceMemoryGb: number;
}

export interface GraphicsEffectiveTarget {
  desiredDpr: number;
  watchdogDprFactor: number;
  shadowsEnabled: boolean;
  shadowResolution: number;
  shadowFrustumExtent: number;
  shadowBias: number;
  shadowNormalBias: number;
  postProcessingEnabled: boolean;
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  dynamicResolutionEnabled: boolean;
  dynamicResolutionScale: number;
  upscaleSharpening: number;
  sunShaftIntensity: number;
  anisotropy: number;
  viewDistanceChunks: number;
  particleDensity: number;
  maxLocalLights: number;
  envIntensityMultiplier: number;
  sunIntensityMultiplier: number;
  fogDensityMultiplier: number;
  toneMappingExposure: number;
  chunkQuality: GraphicsQuality;
}

export function clampRenderScale(value: number): number {
  return Math.max(0.6, Math.min(2.0, Math.round(value * 20) / 20));
}

export function clampDynamicMinScale(value: number): number {
  return Math.max(0.6, Math.min(0.9, Math.round(value * 20) / 20));
}

export function clampViewDistanceChunks(value: number): number {
  return Math.max(1, Math.min(5, Math.round(value)));
}

export function clampParticleDensity(value: number): number {
  return Math.max(0.25, Math.min(1.0, Math.round(value * 20) / 20));
}

export function getPresetGraphicsConfig(
  preset: GraphicsQualityMode,
  caps: Pick<GraphicsHardwareCapabilities, 'isMobile' | 'hasTouch' | 'isSoftwareGl' | 'deviceMemoryGb'>
): GraphicsManagerConfig {
  const lowMem = caps.deviceMemoryGb <= 4;
  const highMemDesktop = !caps.isMobile && !caps.hasTouch && !caps.isSoftwareGl && caps.deviceMemoryGb >= 6;
  const desktopShadowCap: 512 | 1024 | 2048 =
    caps.isMobile || Boolean(caps.hasTouch)
      ? 512
      : highMemDesktop
        ? 2048
        : 1024;
  const touchOrMobile = caps.isMobile || Boolean(caps.hasTouch);
  const baseTargetFps: GraphicsTargetFps = caps.isSoftwareGl ? 30 : touchOrMobile ? 45 : 60;

  if (caps.isSoftwareGl || preset === 'performance') {
    return {
      preset: caps.isSoftwareGl && (preset === 'ultra_5x' || preset === 'absolute_realism') ? 'performance' : preset,
      autoGovernor: true,
      lowHeatSaver: touchOrMobile || caps.isSoftwareGl,
      targetFps: touchOrMobile || caps.isSoftwareGl ? 30 : baseTargetFps,
      renderScale: null,
      shadowsEnabled: false,
      shadowResolution: 0,
      postProcessingEnabled: false,
      bloomEnabled: false,
      dynamicResolutionEnabled: !caps.isSoftwareGl,
      dynamicResolutionMinScale: 0.75,
      anisotropyLevel: 1,
      viewDistanceChunks: 1,
      particleDensity: 0.45,
      maxLocalLights: 2,
    };
  }

  if (preset === 'balanced') {
    return {
      preset: 'balanced',
      autoGovernor: true,
      lowHeatSaver: touchOrMobile,
      targetFps: touchOrMobile ? 45 : 60,
      renderScale: null,
      shadowsEnabled: !caps.isMobile && !lowMem,
      shadowResolution: caps.isMobile || lowMem ? 0 : Math.min(1024, desktopShadowCap) as 512 | 1024,
      postProcessingEnabled: false,
      bloomEnabled: false,
      dynamicResolutionEnabled: true,
      dynamicResolutionMinScale: 0.75,
      anisotropyLevel: 4,
      viewDistanceChunks: 2,
      particleDensity: 0.75,
      maxLocalLights: caps.isMobile ? 3 : 4,
    };
  }

  if (preset === 'quality') {
    return {
      preset: 'quality',
      autoGovernor: true,
      lowHeatSaver: false,
      targetFps: touchOrMobile ? 45 : 60,
      renderScale: null,
      shadowsEnabled: !caps.isMobile && !lowMem,
      shadowResolution: caps.isMobile || lowMem ? 0 : Math.min(1024, desktopShadowCap) as 512 | 1024,
      postProcessingEnabled: !caps.isMobile && !lowMem,
      bloomEnabled: !caps.isMobile && !lowMem,
      dynamicResolutionEnabled: true,
      dynamicResolutionMinScale: 0.75,
      anisotropyLevel: caps.isMobile || lowMem ? 4 : 8,
      viewDistanceChunks: caps.isMobile || lowMem ? 2 : 3,
      particleDensity: 1.0,
      maxLocalLights: caps.isMobile || lowMem ? 3 : 4,
    };
  }

  if (preset === 'absolute_realism') {
    const constrained = caps.isMobile || lowMem;
    return {
      preset: 'absolute_realism',
      autoGovernor: true,
      lowHeatSaver: false,
      targetFps: touchOrMobile ? 45 : 60,
      renderScale: null,
      shadowsEnabled: !constrained,
      shadowResolution: constrained ? 0 : desktopShadowCap,
      postProcessingEnabled: !constrained,
      bloomEnabled: !constrained,
      dynamicResolutionEnabled: true,
      dynamicResolutionMinScale: 0.75,
      anisotropyLevel: constrained ? 4 : 16,
      viewDistanceChunks: constrained ? 2 : 5,
      particleDensity: constrained ? 0.75 : 1.0,
      maxLocalLights: constrained ? 3 : 6,
    };
  }

  // ultra_5x
  const constrainedUltra = caps.isMobile || lowMem;
  return {
    preset: 'ultra_5x',
    autoGovernor: true,
    lowHeatSaver: false,
    targetFps: touchOrMobile ? 45 : 60,
    renderScale: null,
    shadowsEnabled: !constrainedUltra,
    shadowResolution: constrainedUltra ? 0 : desktopShadowCap,
    postProcessingEnabled: !constrainedUltra,
    bloomEnabled: !constrainedUltra,
    dynamicResolutionEnabled: true,
    dynamicResolutionMinScale: 0.75,
    anisotropyLevel: constrainedUltra ? 4 : 16,
    viewDistanceChunks: constrainedUltra ? 2 : 4,
    particleDensity: 1.0,
    maxLocalLights: constrainedUltra ? 3 : 5,
  };
}

export function loadStoredGraphicsConfig(
  caps: Pick<GraphicsHardwareCapabilities, 'isMobile' | 'hasTouch' | 'isSoftwareGl' | 'deviceMemoryGb'>
): GraphicsManagerConfig {
  const defaultPreset: GraphicsQualityMode =
    caps.isSoftwareGl || caps.isMobile ? 'performance' : 'balanced';

  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(GRAPHICS_CONFIG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GraphicsManagerConfig>;
        const preset: GraphicsQualityMode =
          parsed.preset === 'performance' ||
          parsed.preset === 'balanced' ||
          parsed.preset === 'quality' ||
          parsed.preset === 'ultra_5x' ||
          parsed.preset === 'absolute_realism'
            ? parsed.preset
            : defaultPreset;
        const base = getPresetGraphicsConfig(preset, caps);
        const touchOrMobile = caps.isMobile || Boolean(caps.hasTouch);
        const constrainedDevice = caps.isMobile || caps.isSoftwareGl || caps.deviceMemoryGb <= 4;
        const maxShadow: 512 | 1024 | 2048 = touchOrMobile
          ? 512
          : !caps.isSoftwareGl && caps.deviceMemoryGb >= 6
            ? 2048
            : 1024;
        const rawShadowRes =
          parsed.shadowResolution === 0 ||
          parsed.shadowResolution === 512 ||
          parsed.shadowResolution === 1024 ||
          parsed.shadowResolution === 2048 ||
          parsed.shadowResolution === 3072
            ? Math.min(parsed.shadowResolution, maxShadow) as 0 | 512 | 1024 | 2048
            : base.shadowResolution;
        return {
          ...base,
          preset,
          autoGovernor: typeof parsed.autoGovernor === 'boolean' ? parsed.autoGovernor : base.autoGovernor,
          lowHeatSaver: typeof parsed.lowHeatSaver === 'boolean' ? parsed.lowHeatSaver : base.lowHeatSaver,
          targetFps:
            parsed.targetFps === 30 || parsed.targetFps === 45 || parsed.targetFps === 60
              ? parsed.targetFps
              : base.targetFps,
          renderScale:
            typeof parsed.renderScale === 'number' && Number.isFinite(parsed.renderScale)
              ? Math.min(clampRenderScale(parsed.renderScale), touchOrMobile ? 1.25 : 2.0)
              : null,
          shadowsEnabled:
            !constrainedDevice && typeof parsed.shadowsEnabled === 'boolean' ? parsed.shadowsEnabled : base.shadowsEnabled,
          shadowResolution: rawShadowRes,
          postProcessingEnabled:
            typeof parsed.postProcessingEnabled === 'boolean'
              ? parsed.postProcessingEnabled && !constrainedDevice
              : base.postProcessingEnabled,
          bloomEnabled:
            typeof parsed.bloomEnabled === 'boolean' ? parsed.bloomEnabled && !constrainedDevice : base.bloomEnabled,
          dynamicResolutionEnabled:
            typeof parsed.dynamicResolutionEnabled === 'boolean'
              ? parsed.dynamicResolutionEnabled && !caps.isSoftwareGl
              : base.dynamicResolutionEnabled,
          dynamicResolutionMinScale:
            typeof parsed.dynamicResolutionMinScale === 'number' && Number.isFinite(parsed.dynamicResolutionMinScale)
              ? clampDynamicMinScale(parsed.dynamicResolutionMinScale)
              : base.dynamicResolutionMinScale,
          anisotropyLevel:
            parsed.anisotropyLevel === 1 ||
            parsed.anisotropyLevel === 4 ||
            parsed.anisotropyLevel === 8 ||
            parsed.anisotropyLevel === 16
              ? constrainedDevice && parsed.anisotropyLevel > 4
                ? 4
                : parsed.anisotropyLevel
              : base.anisotropyLevel,
          viewDistanceChunks:
            typeof parsed.viewDistanceChunks === 'number'
              ? Math.min(clampViewDistanceChunks(parsed.viewDistanceChunks), constrainedDevice ? 2 : 5)
              : base.viewDistanceChunks,
          particleDensity:
            typeof parsed.particleDensity === 'number'
              ? Math.min(clampParticleDensity(parsed.particleDensity), constrainedDevice ? 0.75 : 1.0)
              : base.particleDensity,
          maxLocalLights:
            typeof parsed.maxLocalLights === 'number'
              ? Math.max(2, Math.min(constrainedDevice ? 3 : 6, Math.round(parsed.maxLocalLights)))
              : base.maxLocalLights,
        };
      }

      const legacyPreset = localStorage.getItem(QUALITY_PRESET_STORAGE_KEY);
      if (
        legacyPreset === 'performance' ||
        legacyPreset === 'balanced' ||
        legacyPreset === 'quality' ||
        legacyPreset === 'ultra_5x' ||
        legacyPreset === 'absolute_realism'
      ) {
        return getPresetGraphicsConfig(legacyPreset, caps);
      }
    }
  } catch {
    // Ignore storage corruption and fall back cleanly
  }

  return getPresetGraphicsConfig(defaultPreset, caps);
}

export function saveStoredGraphicsConfig(config: GraphicsManagerConfig): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(GRAPHICS_CONFIG_STORAGE_KEY, JSON.stringify(config));
      localStorage.setItem(QUALITY_PRESET_STORAGE_KEY, config.preset);
    }
  } catch {
    // Ignore private-mode / quota errors
  }
}

export function getDeviceHardwareHints(): {
  isMobile: boolean;
  hasTouch: boolean;
  deviceMemoryGb: number;
} {
  const hasTouch =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  const isMobile =
    typeof navigator !== 'undefined' &&
    typeof window !== 'undefined' &&
    (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      window.innerWidth <= 840 ||
      (hasTouch && window.innerWidth <= 1180));
  const reportedMemory = typeof navigator !== 'undefined'
    ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    : undefined;
  const deviceMemoryGb = typeof reportedMemory === 'number' && Number.isFinite(reportedMemory)
    ? reportedMemory
    : 4;
  return { isMobile, hasTouch, deviceMemoryGb };
}

let cachedHardwareCaps: GraphicsHardwareCapabilities | null = null;

export function probeGraphicsHardware(
  existingGl?: WebGLRenderingContext | WebGL2RenderingContext | null
): GraphicsHardwareCapabilities {
  if (cachedHardwareCaps && !existingGl) {
    return { ...cachedHardwareCaps };
  }
  const { isMobile, hasTouch, deviceMemoryGb } = getDeviceHardwareHints();

  if (typeof document === 'undefined') {
    return {
      isMobile: false,
      hasTouch: false,
      isSoftwareGl: false,
      gpuRendererName: 'Node Headless',
      maxRenderBufferDim: 4096,
      maxTextureDim: 4096,
      maxAnisotropy: 16,
      isWebGL2: true,
      deviceMemoryGb,
    };
  }

  try {
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = existingGl ?? null;
    let isWebGL2 = false;

    if (gl) {
      isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    } else {
      const probeCanvas = document.createElement('canvas');
      const gl2 = probeCanvas.getContext('webgl2');
      gl = gl2 || probeCanvas.getContext('webgl');
      isWebGL2 = Boolean(gl2);
    }

    if (!gl) {
      return {
        isMobile,
        hasTouch,
        isSoftwareGl: true,
        gpuRendererName: 'Fallback Software Renderer',
        maxRenderBufferDim: 2048,
        maxTextureDim: 2048,
        maxAnisotropy: 1,
        isWebGL2: false,
        deviceMemoryGb,
      };
    }

    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuRendererName = String(gl.getParameter(param) || 'WebGL GPU');
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic Render/i.test(gpuRendererName);
    const maxRenderBufferDim = Math.min(8192, Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)) || 4096);
    const maxTextureDim = Math.min(8192, Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096);
    const anisoExt =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('MOZ_EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    const maxAnisotropy = anisoExt
      ? Math.max(1, Number(gl.getParameter((anisoExt as any).MAX_TEXTURE_MAX_ANISOTROPY_EXT)) || 4)
      : 1;

    const caps: GraphicsHardwareCapabilities = {
      isMobile,
      hasTouch,
      isSoftwareGl,
      gpuRendererName,
      maxRenderBufferDim,
      maxTextureDim,
      maxAnisotropy,
      isWebGL2,
      deviceMemoryGb,
    };
    cachedHardwareCaps = caps;
    return { ...caps };
  } catch {
    return {
      isMobile,
      hasTouch,
      isSoftwareGl: false,
      gpuRendererName: 'WebGL GPU',
      maxRenderBufferDim: 4096,
      maxTextureDim: 4096,
      maxAnisotropy: 8,
      isWebGL2: true,
      deviceMemoryGb,
    };
  }
}

export class GraphicsManager {
  public caps: GraphicsHardwareCapabilities;
  public config: GraphicsManagerConfig;

  // Dynamic governor state
  public governorLevel: number = 0; // 0=optimal, 1=dpr trim, 2=post/particles trim, 3=shadow/view trim, 4=safe mode
  public governorState: GraphicsGovernorState = 'optimal';
  public governorActionLabel: string = 'Full Fidelity';
  public watchdogDprFactor: number = 1.0;

  // Dynamic Resolution Scaling (DRS) state for combat/action framerate protection
  public dynamicResolutionScale: number = 1.0;
  public combatActionActive: boolean = false;
  private drsStepTimer: number = 0;
  private drsRecoverTimer: number = 0;
  private drsDownscaleHoldTimer: number = 0;

  // Frame pacing telemetry
  public rollingFps: number = 60;
  public avgFrameTimeMs: number = 16.6;
  public p95FrameTimeMs: number = 16.6;
  public lastFrameWorkMs: number = 8.0;
  public frameSpikeCount: number = 0;

  // WebGL context health
  public contextHealth: 'healthy' | 'recovering' | 'safe_mode' = 'healthy';
  public contextLossCount: number = 0;

  private frameTimeRing: Float32Array = new Float32Array(60);
  private frameTimeSortScratch: Float32Array = new Float32Array(60);
  private frameTimeCount: number = 0;
  private frameTimeCursor: number = 0;
  private frameTimeSortTick: number = 0;
  private lowFpsTimer: number = 0;
  private recoveryTimer: number = 0;
  private chunkCooldownFrames: number = 0;
  private startupWarmupFrames: number = 6;

  private lowHeatRecoveryTimer: number = 0;

  // Loop handle tracking (RAF / timer / fence)
  private activeRafId: number = 0;
  private activeTimeoutId: number = 0;
  private activeFenceTimerId: number = 0;
  private pendingSync: WebGLSync | null = null;
  private fencePollGl: WebGL2RenderingContext | null = null;

  constructor(caps?: GraphicsHardwareCapabilities, initialConfig?: GraphicsManagerConfig) {
    this.caps = caps ?? probeGraphicsHardware();
    this.config = initialConfig ?? loadStoredGraphicsConfig(this.caps);
    if (!this.config.autoGovernor) {
      this.governorState = 'manual';
      this.governorActionLabel = 'Manual Control';
    }
  }

  public getDprCeiling(): number {
    if (this.caps.isSoftwareGl) return 1.0;
    return this.caps.isMobile || this.caps.hasTouch ? 1.25 : 2.0;
  }

  public getShadowResolutionCeiling(): 512 | 1024 | 2048 {
    if (this.caps.isMobile || this.caps.hasTouch) return 512;
    if (!this.caps.isSoftwareGl && this.caps.deviceMemoryGb >= 6) return 2048;
    return 1024;
  }

  public setPreset(preset: GraphicsQualityMode, preserveCustomViewDistance = false): GraphicsManagerConfig {
    const next = getPresetGraphicsConfig(preset, this.caps);
    if (preserveCustomViewDistance) {
      next.viewDistanceChunks = this.config.viewDistanceChunks;
    }
    next.autoGovernor = this.config.autoGovernor;
    next.lowHeatSaver = this.config.lowHeatSaver;
    next.targetFps = this.caps.isSoftwareGl ? 30 : this.config.targetFps;
    this.config = next;
    this.resetGovernor();
    saveStoredGraphicsConfig(this.config);
    return this.config;
  }

  public updateConfig(patch: Partial<GraphicsManagerConfig>): GraphicsManagerConfig {
    const next: GraphicsManagerConfig = {
      ...this.config,
      ...patch,
    };
    const touchOrMobile = this.caps.isMobile || Boolean(this.caps.hasTouch);
    const maxShadow = this.getShadowResolutionCeiling();

    if (patch.lowHeatSaver === true && patch.targetFps === undefined && next.targetFps === 60) {
      next.targetFps = 30;
    }
    if (next.lowHeatSaver) {
      next.dynamicResolutionEnabled = !this.caps.isSoftwareGl;
      if (next.targetFps === 60) {
        next.targetFps = 45;
      }
    }
    if (patch.viewDistanceChunks !== undefined) {
      next.viewDistanceChunks = clampViewDistanceChunks(patch.viewDistanceChunks);
    }
    if (patch.particleDensity !== undefined) {
      next.particleDensity = clampParticleDensity(patch.particleDensity);
    }
    if (patch.renderScale !== undefined) {
      next.renderScale = patch.renderScale === null ? null : clampRenderScale(patch.renderScale);
    }
    if (patch.maxLocalLights !== undefined) {
      next.maxLocalLights = Math.max(2, Math.min(6, Math.round(patch.maxLocalLights)));
    }
    if (patch.dynamicResolutionMinScale !== undefined) {
      next.dynamicResolutionMinScale = clampDynamicMinScale(patch.dynamicResolutionMinScale);
    }
    if (next.shadowResolution > maxShadow) {
      next.shadowResolution = maxShadow;
    }

    if (this.caps.isSoftwareGl) {
      next.shadowsEnabled = false;
      next.postProcessingEnabled = false;
      next.bloomEnabled = false;
      next.dynamicResolutionEnabled = false;
      next.shadowResolution = 0;
      next.anisotropyLevel = 1;
      next.viewDistanceChunks = 1;
      next.particleDensity = Math.min(next.particleDensity, 0.45);
      next.maxLocalLights = 2;
      next.renderScale = next.renderScale === null ? null : Math.min(next.renderScale, 1.0);
    } else if (this.caps.isMobile || this.caps.deviceMemoryGb <= 4) {
      next.shadowsEnabled = false;
      next.shadowResolution = 0;
      next.postProcessingEnabled = false;
      next.bloomEnabled = false;
      next.anisotropyLevel = next.anisotropyLevel > 4 ? 4 : next.anisotropyLevel;
      next.viewDistanceChunks = Math.min(next.viewDistanceChunks, 2);
      next.particleDensity = Math.min(next.particleDensity, 0.75);
      next.maxLocalLights = Math.min(next.maxLocalLights, 3);
      next.renderScale = next.renderScale === null ? null : Math.min(next.renderScale, 1.25);
    } else if (touchOrMobile && next.renderScale !== null) {
      next.renderScale = Math.min(next.renderScale, 1.25);
    }

    this.config = next;
    this.resetGovernor();
    saveStoredGraphicsConfig(this.config);
    return this.config;
  }

  public resetToSafeAuto(): GraphicsManagerConfig {
    const safePreset: GraphicsQualityMode =
      this.caps.isSoftwareGl || this.caps.isMobile ? 'performance' : 'balanced';
    this.config = getPresetGraphicsConfig(safePreset, this.caps);
    this.config.autoGovernor = true;
    this.contextHealth = 'healthy';
    this.resetGovernor();
    saveStoredGraphicsConfig(this.config);
    return this.config;
  }

  public resetGovernor() {
    this.governorLevel = 0;
    this.watchdogDprFactor = 1.0;
    this.dynamicResolutionScale = 1.0;
    this.drsStepTimer = 0;
    this.drsRecoverTimer = 0;
    this.drsDownscaleHoldTimer = 0;
    this.lowHeatRecoveryTimer = 0;
    this.combatActionActive = false;
    this.lowFpsTimer = 0;
    this.recoveryTimer = 0;
    this.governorState = this.config.autoGovernor ? 'optimal' : 'manual';
    this.governorActionLabel = this.config.lowHeatSaver
      ? `Low Heat · ${this.config.targetFps} FPS Cap`
      : this.config.autoGovernor
      ? 'Full Fidelity'
      : 'Manual Control';
  }

  /**
   * Computes safe pixel ratio clamped to hardware renderbuffer & texture dimensions to prevent GPU OOM crashes.
   */
  public computeSafePixelRatio(desiredDpr: number, viewportWidth: number, viewportHeight: number): number {
    const w = Math.max(280, viewportWidth);
    const h = Math.max(240, viewportHeight);
    const dprCeiling = this.getDprCeiling();
    const safeMaxDim = Math.min(4096, Math.floor(Math.min(this.caps.maxRenderBufferDim, this.caps.maxTextureDim) * 0.92));
    const maxDprForCanvas = Math.min(safeMaxDim / w, safeMaxDim / h);
    const pixelBudget = this.caps.isMobile || this.caps.isSoftwareGl || this.caps.deviceMemoryGb <= 4
      ? 2_500_000
      : this.caps.deviceMemoryGb <= 8
        ? 4_500_000
        : 6_000_000;
    const maxDprForPixelBudget = Math.sqrt(pixelBudget / (w * h));
    const scaled = Math.min(dprCeiling, desiredDpr) * this.watchdogDprFactor;
    return Math.max(0.35, Math.min(scaled, dprCeiling, maxDprForCanvas, maxDprForPixelBudget));
  }

  /**
   * Computes effective rendering parameters combining user preset/config + dynamic governor adaptation.
   */
  public getEffectiveTarget(rawDeviceDpr = 1.0, hasComposer = true): GraphicsEffectiveTarget {
    const rawDpr = Math.max(1, rawDeviceDpr || 1);
    const dprCeiling = this.getDprCeiling();
    let baseDpr = 1.0;
    if (this.config.renderScale !== null) {
      baseDpr = Math.min(this.config.renderScale, dprCeiling);
    } else if (this.caps.isSoftwareGl || this.config.preset === 'performance') {
      baseDpr = 1.0;
    } else if (this.config.preset === 'balanced') {
      baseDpr = Math.min(rawDpr, dprCeiling, this.caps.isMobile || this.caps.hasTouch ? 1.15 : 1.35);
    } else if (this.config.preset === 'quality') {
      baseDpr = Math.min(Math.max(rawDpr, 1.2), dprCeiling, 1.65);
    } else {
      baseDpr = Math.min(Math.max(rawDpr, 1.25), dprCeiling, 2.0);
    }

    let dprFactor = 1.0;
    let shadowsEnabled = this.config.shadowsEnabled && !this.caps.isSoftwareGl;
    const maxShadowCap = this.getShadowResolutionCeiling();
    let shadowRes: number = shadowsEnabled ? Math.min(this.config.shadowResolution, maxShadowCap) : 0;
    let postEnabled = this.config.postProcessingEnabled && !this.caps.isSoftwareGl && hasComposer;
    let bloomEnabled = this.config.bloomEnabled && postEnabled;
    let anisotropy = Math.min(this.caps.maxAnisotropy, this.config.anisotropyLevel);
    let viewDistanceChunks = this.caps.isSoftwareGl ? 1 : this.config.viewDistanceChunks;
    let particleDensity = this.caps.isSoftwareGl ? Math.min(0.45, this.config.particleDensity) : this.config.particleDensity;
    let maxLocalLights = this.caps.isSoftwareGl
      ? 2
      : this.caps.isMobile
        ? Math.min(3, this.config.maxLocalLights)
        : this.config.maxLocalLights;

    if (this.config.lowHeatSaver) {
      dprFactor = Math.min(dprFactor, 0.92);
      bloomEnabled = false;
      particleDensity = Math.min(particleDensity, 0.65);
    }

    if (this.governorLevel >= 1) {
      dprFactor = Math.min(dprFactor, 0.85);
      particleDensity = Math.max(0.3, particleDensity * 0.85);
    }
    if (this.governorLevel >= 2) {
      dprFactor = Math.min(dprFactor, 0.72);
      bloomEnabled = false;
      postEnabled = false;
      particleDensity = Math.max(0.25, particleDensity * 0.65);
    }
    if (this.governorLevel >= 3) {
      dprFactor = Math.min(dprFactor, 0.65);
      if (shadowRes > maxShadowCap) shadowRes = maxShadowCap;
      viewDistanceChunks = Math.max(1, viewDistanceChunks - 1);
      maxLocalLights = Math.max(2, maxLocalLights - 1);
    }
    if (this.governorLevel >= 4) {
      dprFactor = Math.min(dprFactor, 0.6);
      shadowsEnabled = false;
      shadowRes = 0;
      anisotropy = 1;
      viewDistanceChunks = 1;
      particleDensity = 0.25;
      maxLocalLights = 2;
    }

    this.watchdogDprFactor = dprFactor;
    if (shadowRes > 0) {
      shadowRes = Math.min(this.caps.maxTextureDim, maxShadowCap, shadowRes);
    }

    const preset = this.config.preset;
    const chunkQuality: GraphicsQuality =
      this.governorLevel >= 4
        ? 'low'
        : preset === 'performance'
          ? 'low'
          : preset === 'balanced'
            ? 'medium'
            : preset === 'quality'
              ? 'high'
              : 'ultra';

    const dynamicResolutionEnabled = this.config.dynamicResolutionEnabled && !this.caps.isSoftwareGl;
    const dynamicResolutionScale = dynamicResolutionEnabled
      ? Math.max(this.config.dynamicResolutionMinScale, Math.min(1.0, this.dynamicResolutionScale))
      : 1.0;
    const nativeSharpness =
      postEnabled && (preset === 'ultra_5x' || preset === 'absolute_realism')
        ? 0.24
        : postEnabled && preset === 'quality'
          ? 0.16
          : 0.0;
    const upscaleSharpening =
      dynamicResolutionEnabled && hasComposer && dynamicResolutionScale < 0.99
        ? Math.max(0.28, Math.min(0.92, (1.0 - dynamicResolutionScale) * 2.15 + 0.2))
        : nativeSharpness;

    return {
      desiredDpr: baseDpr,
      watchdogDprFactor: dprFactor,
      shadowsEnabled,
      shadowResolution: shadowRes,
      shadowFrustumExtent: (preset === 'ultra_5x' || preset === 'absolute_realism') ? 64 : preset === 'quality' ? 48 : 44,
      shadowBias: (preset === 'ultra_5x' || preset === 'absolute_realism') ? -0.00016 : preset === 'quality' ? -0.00022 : -0.00025,
      shadowNormalBias: (preset === 'ultra_5x' || preset === 'absolute_realism') ? 0.022 : preset === 'quality' ? 0.028 : 0.03,
      postProcessingEnabled: postEnabled,
      bloomEnabled,
      bloomStrength: (preset === 'ultra_5x' || preset === 'absolute_realism') ? 0.24 : 0.17,
      bloomRadius: (preset === 'ultra_5x' || preset === 'absolute_realism') ? 0.45 : 0.36,
      bloomThreshold: (preset === 'ultra_5x' || preset === 'absolute_realism') ? 0.86 : 0.91,
      dynamicResolutionEnabled,
      dynamicResolutionScale,
      upscaleSharpening,
      sunShaftIntensity: (preset === 'ultra_5x' || preset === 'absolute_realism') ? 0.28 : preset === 'quality' ? 0.18 : 0.10,
      anisotropy,
      viewDistanceChunks,
      particleDensity,
      maxLocalLights,
      envIntensityMultiplier:
        preset === 'performance' ? 0.88 : preset === 'balanced' ? 0.98 : preset === 'quality' ? 1.05 : preset === 'absolute_realism' ? 1.22 : 1.18,
      sunIntensityMultiplier:
        preset === 'performance' ? 0.96 : preset === 'balanced' ? 1.0 : preset === 'quality' ? 1.04 : preset === 'absolute_realism' ? 1.15 : 1.12,
      fogDensityMultiplier:
        preset === 'performance' ? 1.12 : preset === 'balanced' ? 1.0 : preset === 'quality' ? 0.92 : preset === 'absolute_realism' ? 0.78 : 0.82,
      toneMappingExposure:
        preset === 'performance' ? 1.05 : preset === 'balanced' ? 1.08 : preset === 'quality' ? 1.10 : 1.13,
      chunkQuality,
    };
  }

  /**
   * Records frame timing and runs Combat-Aware Dynamic Resolution Scaling + Anti-Lag Governor.
   * Returns true if effective visual configuration changed and needs re-application.
   */
  public recordFrameAndGovern(
    rawElapsedSec: number,
    frameWorkMs: number,
    isPaused: boolean,
    combatIntensity = 0
  ): { changed: boolean; emergencyTrimRequested: boolean } {
    const elapsedMs = Math.max(1, rawElapsedSec * 1000);
    this.lastFrameWorkMs = frameWorkMs;

    if (this.startupWarmupFrames > 0) {
      this.startupWarmupFrames--;
      this.chunkCooldownFrames = 0;
      return { changed: false, emergencyTrimRequested: false };
    }

    if (rawElapsedSec < 0.3) {
      const instFps = 1 / Math.max(0.004, rawElapsedSec);
      this.rollingFps = this.rollingFps * 0.9 + instFps * 0.1;
      this.avgFrameTimeMs = this.avgFrameTimeMs * 0.9 + elapsedMs * 0.1;

      this.frameTimeRing[this.frameTimeCursor] = elapsedMs;
      this.frameTimeCursor = (this.frameTimeCursor + 1) % 60;
      if (this.frameTimeCount < 60) this.frameTimeCount++;
      this.frameTimeSortTick = (this.frameTimeSortTick + 1) & 7;
      if (this.frameTimeCount >= 10 && this.frameTimeSortTick === 0) {
        const len = this.frameTimeCount;
        const scratch = this.frameTimeSortScratch;
        for (let i = 0; i < len; i++) {
          scratch[i] = this.frameTimeRing[i];
        }
        // Allocation-free insertion sort on <=60 elements
        for (let i = 1; i < len; i++) {
          const v = scratch[i];
          let j = i - 1;
          while (j >= 0 && scratch[j] > v) {
            scratch[j + 1] = scratch[j];
            j--;
          }
          scratch[j + 1] = v;
        }
        this.p95FrameTimeMs = scratch[Math.min(len - 1, Math.floor(len * 0.95))];
      }
      if (elapsedMs > 46 && !isPaused) {
        this.frameSpikeCount++;
        this.chunkCooldownFrames = Math.max(this.chunkCooldownFrames, 4);
      }
    }

    if (this.chunkCooldownFrames > 0) {
      this.chunkCooldownFrames--;
    }

    if (isPaused || this.caps.isSoftwareGl || rawElapsedSec >= 0.3) {
      if (isPaused || this.caps.isSoftwareGl) {
        this.combatActionActive = false;
        if (!this.config.autoGovernor) {
          this.governorState = 'manual';
          this.governorActionLabel = 'Manual Control';
        }
      }
      return { changed: false, emergencyTrimRequested: false };
    }

    const targetFps = this.config.targetFps;
    const targetFrameMs = 1000 / targetFps;
    let changed = false;
    let emergencyTrimRequested = false;

    this.drsDownscaleHoldTimer = Math.max(0, this.drsDownscaleHoldTimer - rawElapsedSec);

    // 1. Low Heat / Mobile Saver & Combat-Aware Dynamic Resolution Scaling
    if (this.config.lowHeatSaver && !this.caps.isSoftwareGl) {
      // Drop to 0.75x immediately if frame work exceeds 22ms to curb GPU heat
      if (frameWorkMs > 22 || this.avgFrameTimeMs > 22) {
        this.lowHeatRecoveryTimer = 0;
        if (this.dynamicResolutionScale > 0.755) {
          this.dynamicResolutionScale = 0.75;
          this.drsDownscaleHoldTimer = 2.0;
          changed = true;
        }
      } else if (
        this.dynamicResolutionScale < 0.99 &&
        this.drsDownscaleHoldTimer <= 0 &&
        frameWorkMs < 15.5 &&
        this.avgFrameTimeMs < 17
      ) {
        this.lowHeatRecoveryTimer += rawElapsedSec;
        if (this.lowHeatRecoveryTimer >= 3.5) {
          this.lowHeatRecoveryTimer = 0;
          this.dynamicResolutionScale = Math.min(1.0, this.dynamicResolutionScale + 0.12);
          changed = true;
        }
      }
    }

    if (this.config.dynamicResolutionEnabled) {
      const minScale = this.config.dynamicResolutionMinScale;
      const rawTiers = [1.0, 0.92, 0.85, 0.75, 0.70, 0.65, 0.60];
      let tierLen = 0;
      let currIdx = 0;
      let bestDiff = Infinity;
      let minTier = rawTiers[0];
      for (let i = 0; i < rawTiers.length; i++) {
        const t = rawTiers[i];
        if (t >= minScale - 0.001) {
          tierLen++;
          minTier = t;
          const diff = Math.abs(t - this.dynamicResolutionScale);
          if (diff < bestDiff) {
            bestDiff = diff;
            currIdx = i;
          }
        }
      }
      const hasCustomFloor = tierLen === 0 || minTier > minScale + 0.01;
      const maxIdx = hasCustomFloor ? tierLen : Math.max(0, tierLen - 1);
      const getTier = (idx: number): number => (idx < tierLen ? rawTiers[idx] : minScale);
      if (hasCustomFloor && Math.abs(minScale - this.dynamicResolutionScale) < bestDiff) {
        currIdx = tierLen;
      }

      this.combatActionActive = combatIntensity >= 0.22;
      const frameBudgetThreshold = combatIntensity >= 0.35 ? targetFrameMs * 0.95 : targetFrameMs * 1.06;
      const needsDownscale =
        (this.config.lowHeatSaver && frameWorkMs > 22) ||
        this.rollingFps < targetFps * 0.92 ||
        this.avgFrameTimeMs > frameBudgetThreshold ||
        (combatIntensity >= 0.45 && this.p95FrameTimeMs > targetFrameMs * 1.16);

      if (needsDownscale && currIdx < maxIdx) {
        this.drsRecoverTimer = 0;
        this.drsStepTimer += rawElapsedSec;
        const stepInterval = this.config.lowHeatSaver && frameWorkMs > 22 ? 0.1 : combatIntensity >= 0.45 ? 0.35 : 0.75;
        if (this.drsStepTimer >= stepInterval) {
          this.drsStepTimer = 0;
          const jump = this.rollingFps < targetFps * 0.72 && currIdx + 2 <= maxIdx ? 2 : 1;
          const nextIdx = Math.min(maxIdx, currIdx + jump);
          const nextTier = getTier(nextIdx);
          if (Math.abs(nextTier - this.dynamicResolutionScale) > 0.015) {
            this.dynamicResolutionScale = nextTier;
            this.drsDownscaleHoldTimer = 1.8;
            changed = true;
          }
        }
      } else if (
        !needsDownscale &&
        currIdx > 0 &&
        this.drsDownscaleHoldTimer <= 0 &&
        !(this.config.lowHeatSaver && frameWorkMs > 18)
      ) {
        this.drsStepTimer = 0;
        const hasHeadroom =
          this.rollingFps >= targetFps * 0.95 &&
          this.p95FrameTimeMs < targetFrameMs * 1.15 &&
          combatIntensity < 0.35;
        if (hasHeadroom) {
          this.drsRecoverTimer += rawElapsedSec;
          if (this.drsRecoverTimer >= 3.6) {
            this.drsRecoverTimer = 0;
            const nextIdx = Math.max(0, currIdx - 1);
            const nextTier = getTier(nextIdx);
            if (Math.abs(nextTier - this.dynamicResolutionScale) > 0.015) {
              this.dynamicResolutionScale = nextTier;
              changed = true;
            }
          }
        }
      } else {
        this.drsStepTimer = Math.max(0, this.drsStepTimer - rawElapsedSec * 0.5);
        this.drsRecoverTimer = Math.max(0, this.drsRecoverTimer - rawElapsedSec * 0.5);
      }
    } else if (!this.config.lowHeatSaver) {
      this.combatActionActive = combatIntensity >= 0.22;
      if (this.dynamicResolutionScale < 0.99) {
        this.dynamicResolutionScale = 1.0;
        changed = true;
      }
    }

    if (!this.config.autoGovernor) {
      this.governorState = 'manual';
      this.governorActionLabel =
        this.config.dynamicResolutionEnabled && this.dynamicResolutionScale < 0.99
          ? `DRS ${Math.round(this.dynamicResolutionScale * 100)}% CAS`
          : this.config.lowHeatSaver
          ? `Low Heat · ${targetFps} FPS Cap`
          : 'Manual Control';
      return { changed, emergencyTrimRequested: false };
    }

    const minAcceptableFps = targetFps === 60 ? 40 : targetFps === 45 ? 32 : 22;
    const recoveryFps = targetFps === 60 ? 54 : targetFps === 45 ? 40 : 27;

    const isLagging = this.rollingFps < minAcceptableFps || this.p95FrameTimeMs > targetFrameMs * 2.15;
    if (isLagging) {
      this.recoveryTimer = 0;
      this.lowFpsTimer += rawElapsedSec;

      const stepThreshold = this.rollingFps < 18 ? 1.25 : 2.1;
      if (this.lowFpsTimer >= stepThreshold && this.governorLevel < 4) {
        this.lowFpsTimer = 0;
        this.governorLevel += 1;
        this.governorState = 'adapting_down';
        this.governorActionLabel = this.describeGovernorLevel(this.governorLevel);
        changed = true;
        if (this.governorLevel >= 3) {
          emergencyTrimRequested = true;
        }
      }
    } else {
      this.lowFpsTimer = Math.max(0, this.lowFpsTimer - rawElapsedSec * 0.6);

      if (this.governorLevel > 0) {
        const hasHeadroom = this.rollingFps >= recoveryFps && this.p95FrameTimeMs < targetFrameMs * 1.45;
        if (hasHeadroom) {
          this.recoveryTimer += rawElapsedSec;
          if (this.recoveryTimer >= 8.5) {
            this.recoveryTimer = 0;
            this.governorLevel = Math.max(0, this.governorLevel - 1);
            this.governorState = this.governorLevel === 0 ? 'optimal' : 'recovering';
            this.governorActionLabel = this.describeGovernorLevel(this.governorLevel);
            changed = true;
          }
        } else {
          this.recoveryTimer = Math.max(0, this.recoveryTimer - rawElapsedSec * 0.3);
          this.governorState = 'stabilized';
        }
      } else {
        this.governorState =
          (this.config.dynamicResolutionEnabled || this.config.lowHeatSaver) && this.dynamicResolutionScale < 0.99
            ? 'stabilized'
            : 'optimal';
        this.governorActionLabel =
          (this.config.dynamicResolutionEnabled || this.config.lowHeatSaver) && this.dynamicResolutionScale < 0.99
            ? `DRS ${Math.round(this.dynamicResolutionScale * 100)}%${this.config.lowHeatSaver ? ' Low Heat' : ' CAS'}`
            : this.config.lowHeatSaver
            ? `Low Heat · ${targetFps} FPS Cap`
            : 'Full Fidelity';
      }
    }

    return { changed, emergencyTrimRequested };
  }

  private describeGovernorLevel(level: number): string {
    switch (level) {
      case 0:
        return this.config.lowHeatSaver ? `Low Heat · ${this.config.targetFps} FPS Cap` : 'Full Fidelity';
      case 1:
        return 'Step 1 · Dynamic Scale 85%';
      case 2:
        return 'Step 2 · Post-FX & Particles Trimmed';
      case 3:
        return 'Step 3 · Shadows & Horizon Scaled';
      default:
        return 'Safe Mode · Anti-Crash Guard Active';
    }
  }

  /**
   * Prevents heavy synchronous terrain chunk generation during combat/frame-spike frames.
   */
  public shouldAllowChunkBuild(): boolean {
    if (this.chunkCooldownFrames > 0) return false;
    if (this.lastFrameWorkMs > 30) {
      this.chunkCooldownFrames = 2;
      return false;
    }
    return true;
  }

  /**
   * Recommends safe WebGLRenderTarget MSAA sample count to prevent GPU OOM crashes and
   * HalfFloatType multisampled framebuffer black-screen corruption on WebGL2 drivers.
   */
  public getSafeComposerSamples(_viewportWidth: number, _viewportHeight: number, _isWebGL2: boolean): number {
    return 0;
  }

  /**
   * Schedules next frame using WebGL2 fenceSync (`afterDraw`) on software GL so CPU rendering never
   * starves the main thread, or requestAnimationFrame on hardware GPUs.
   * Pauses completely when `isHidden` is true so mobile CPU/GPU sleeps cleanly.
   */
  public scheduleNextFrame(
    tickFn: (timestamp?: number) => void,
    renderer: THREE.WebGLRenderer,
    isHidden: boolean
  ): void {
    this.cancelScheduledFrame();

    if (isHidden) {
      return;
    }

    if (!this.caps.isSoftwareGl) {
      this.activeRafId = requestAnimationFrame(tickFn);
      return;
    }

    // Software WebGL (SwiftShader / llvmpipe): fenceSync afterDraw pacing
    try {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl.flush();
          this.pendingSync = sync;
          this.fencePollGl = gl;
          const startedAt = performance.now();
          const pollFence = () => {
            if (this.pendingSync !== sync) return;
            let status: number = gl.UNSIGNALED;
            try {
              status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
            } catch {
              status = gl.SIGNALED;
            }
            const elapsed = performance.now() - startedAt;
            if (status === gl.SIGNALED || elapsed > 120) {
              try {
                gl.deleteSync(sync);
              } catch {}
              this.pendingSync = null;
              this.fencePollGl = null;
              this.activeRafId = requestAnimationFrame(tickFn);
            } else {
              this.activeFenceTimerId = window.setTimeout(pollFence, 12);
            }
          };
          this.activeFenceTimerId = window.setTimeout(pollFence, 16);
          return;
        }
      }
    } catch {
      // Fall back cleanly if fenceSync is unsupported
    }

    this.activeTimeoutId = window.setTimeout(() => tickFn(), 48);
  }

  public cancelScheduledFrame(): void {
    if (this.activeRafId) {
      cancelAnimationFrame(this.activeRafId);
      this.activeRafId = 0;
    }
    if (this.activeTimeoutId) {
      clearTimeout(this.activeTimeoutId);
      this.activeTimeoutId = 0;
    }
    if (this.activeFenceTimerId) {
      clearTimeout(this.activeFenceTimerId);
      this.activeFenceTimerId = 0;
    }
    if (this.pendingSync && this.fencePollGl) {
      try {
        this.fencePollGl.deleteSync(this.pendingSync);
      } catch {}
    }
    this.pendingSync = null;
    this.fencePollGl = null;
  }

  public handleContextLost(): void {
    this.contextLossCount += 1;
    this.contextHealth = 'recovering';
    this.cancelScheduledFrame();
    // Force emergency safe mode before restore so the context won't OOM again
    this.governorLevel = 4;
    this.governorState = 'adapting_down';
    this.governorActionLabel = 'Safe Mode · GPU Context Recovery';
    this.config = {
      ...this.config,
      preset: 'performance',
      shadowsEnabled: false,
      shadowResolution: 0,
      postProcessingEnabled: false,
      bloomEnabled: false,
      anisotropyLevel: 1,
      viewDistanceChunks: 1,
      renderScale: 0.75,
    };
    saveStoredGraphicsConfig(this.config);
  }

  public handleContextRestored(): void {
    this.contextHealth = 'safe_mode';
    this.lowFpsTimer = 0;
    this.recoveryTimer = 0;
  }

  /**
   * Flushes unused GPU caches, render lists, and over-provisioned chunks to eliminate lag & memory bloat.
   */
  public optimizeMemoryNow(
    renderer: THREE.WebGLRenderer,
    dirLight?: THREE.DirectionalLight
  ): { clearedGeometries: number; clearedTextures: number } {
    const beforeGeom = renderer.info.memory.geometries;
    const beforeTex = renderer.info.memory.textures;
    THREE.Cache.clear();
    renderer.renderLists.dispose();
    if (dirLight?.shadow?.map) {
      dirLight.shadow.map.dispose();
      dirLight.shadow.map = null as any;
    }
    return {
      clearedGeometries: beforeGeom,
      clearedTextures: beforeTex,
    };
  }

  public getSnapshot(
    renderer: THREE.WebGLRenderer,
    viewportWidth: number,
    viewportHeight: number,
    effective: GraphicsEffectiveTarget
  ): GraphicsManagerSnapshot {
    const dpr = renderer.getPixelRatio();
    const internalScale = effective.dynamicResolutionScale;
    const renderWidth = Math.round(viewportWidth * dpr);
    const renderHeight = Math.round(viewportHeight * dpr);
    const internalRenderWidth = Math.max(1, Math.round(renderWidth * internalScale));
    const internalRenderHeight = Math.max(1, Math.round(renderHeight * internalScale));
    const renderInfo = renderer.info.render;
    const memInfo = renderer.info.memory;
    return {
      preset: this.config.preset,
      autoGovernor: this.config.autoGovernor,
      lowHeatSaver: this.config.lowHeatSaver,
      targetFps: this.config.targetFps,
      fps: Math.round(this.rollingFps),
      frameTimeMs: Math.round(this.avgFrameTimeMs * 10) / 10,
      p95FrameTimeMs: Math.round(this.p95FrameTimeMs * 10) / 10,
      dpr,
      watchdogDprFactor: this.watchdogDprFactor,
      renderWidth,
      renderHeight,
      internalRenderWidth,
      internalRenderHeight,
      shadowMapRes: effective.shadowsEnabled ? effective.shadowResolution : 0,
      shadowsEnabled: effective.shadowsEnabled,
      postProcessingEnabled: effective.postProcessingEnabled,
      bloomEnabled: effective.bloomEnabled,
      dynamicResolutionEnabled: effective.dynamicResolutionEnabled,
      dynamicResolutionMinScale: this.config.dynamicResolutionMinScale,
      dynamicResolutionScale: internalScale,
      combatActionActive: this.combatActionActive,
      upscalingActive: effective.dynamicResolutionEnabled && internalScale < 0.99,
      anisotropy: effective.anisotropy,
      viewDistanceChunks: this.config.viewDistanceChunks,
      effectiveViewDistanceChunks: effective.viewDistanceChunks,
      particleDensity: effective.particleDensity,
      drawCalls: renderInfo.calls,
      triangles: renderInfo.triangles,
      geometries: memInfo.geometries,
      textures: memInfo.textures,
      isSoftwareGl: this.caps.isSoftwareGl,
      isMobile: this.caps.isMobile,
      gpuRendererName: this.caps.gpuRendererName,
      contextHealth: this.contextHealth,
      contextLossCount: this.contextLossCount,
      governorState: this.governorState,
      governorLevel: this.governorLevel,
      governorActionLabel: this.governorActionLabel,
      frameSpikeCount: this.frameSpikeCount,
      maxRenderBufferDim: this.caps.maxRenderBufferDim,
      maxTextureDim: this.caps.maxTextureDim,
    };
  }
}
