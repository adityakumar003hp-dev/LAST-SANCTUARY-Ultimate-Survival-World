/**
 * StorylineCheckpointManager.ts
 *
 * Dedicated Storyline & Checkpoint Save/Load Architecture for LAST SANCTUARY: REBIRTH.
 * Enforces:
 * 1. Exact Storyline Restoration (Mission 1 to 200, Day 1 to 20, exact partial objectives, flags, checkpoints).
 * 2. Exact Load Game Slot Behavior (never restarts at Mission 1, never auto-advances, preserves in-progress state).
 * 3. Save Slot Independence (Slot 1, 2, 3, Autosave isolated; New Game never wipes saves).
 * 4. Completed missions never reset; Day 20 / Mission 200 unlocks permanent Reborn Free Exploration without world revert.
 * 5. Crystal 6 remains inside Aurelion at ground level and never transfers to the remote Crystal Research Facility.
 */

import * as THREE from 'three';
import {
  LAST_SANCTUARY_CAMPAIGN,
  CampaignEvent,
  CAMPAIGN_ENDINGS,
  CAMPAIGN_DAY_COUNT,
  CAMPAIGN_EVENT_COUNT,
  FREE_EXPLORATION_UNLOCK_MISSION,
} from '../../data/lastSanctuaryCampaign';
import { StoryCheckpointData, StoryObjectiveState, Quest } from '../../types/game';
import { soundEngine } from '../../utils/audio';

export const SAFE_CHECKPOINT_COORDINATES: Record<string, [number, number, number]> = {
  apartment: [-31.5, 0.88, 41.8],
  aurelion_crystal_site: [-36, 0.5, 10],
  town: [-10, 0.2, 17],
  school: [-22, 0.2, 18],
  police_station: [12, 0.2, 8],
  fire_station: [24, 0.2, 26],
  fuel_station: [38, 0.2, -16],
  market: [32, 0.2, 42],
  park: [20, 0.2, 52],
  impact_site: [104, 1.5, 68],
  orion9_complex: [220, 0.5, -72],
  railway_station: [0, 0.5, 250],
  railway_restoration: [340, 0.5, 96],
  train: [310, 1.2, 138],
  arrival_point: [1200, 0.5, 250],
  military_base: [954, 0.5, 33],
  armory: [942, 0.5, 18],
  military_medical: [951.6, 0.5, 19.4],
  warehouse: [965, 0.5, 24],
  farm: [920, 0.2, -40],
  water_facility: [985, 0.5, -15],
  command_center: [-74, 0.5, 62],
  garage: [-74, 0.5, 6],
  accommodation: [-26, 0.88, 38],
  sanctuary: [-26, 0.5, 22],
  radio_station: [66, 0.5, -26],
  settlement: [1120, 0.5, 80],
  wilderness: [750, 0.5, 90],
  research_site: [974, 0.5, 1],
  research_complex: [974, 0.5, 1],
  crystal_facility: [974, 0.5, 1],
  containment: [974, 0.5, -12],
  regional_command: [958, 0.5, 42],
  highway: [480, 0.5, 18],
  hospital: [-16, 0.2, -24],
  industrial_zone: [420, 0.5, -60],
  regional_network: [954, 0.5, 22],
};

export interface CampaignCrystalFlags {
  c1: boolean;
  c2: boolean;
  c3: boolean;
  c4: boolean;
  c5: boolean;
  c6_at_aurelion: boolean;
  c6_analyzed: boolean;
  c6_frequency_locked: boolean;
}

export interface CampaignRailwayFlags {
  clearedTracks: boolean;
  generatorOnline: boolean;
  substationOnline: boolean;
  signalsOnline: boolean;
  testRunDone: boolean;
  operational: boolean;
}

export class StorylineCheckpointManager {
  public campaignDay: number = 1;
  public currentMissionNumber: number = 1;
  public missionId: string = 'LS_D1_01';
  public missionTitle: string = 'A Quiet Oakridge Morning';
  public missionDescription: string = 'Wake in your Aurelion residence while Oakridge functions normally—no meteorite, no outbreak.';
  public location: string = 'apartment';
  public checkpointId: string = 'checkpoint_m001_start';
  public checkpointPosition: [number, number, number] = [-31.5, 0.88, 41.8];
  public activeObjective: string = 'Check your phone and apartment console';
  public objectives: StoryObjectiveState[] = [];
  public completedMissionNumbers: number[] = [];
  public storyFlags: Record<string, any> = {
    crystals: {
      c1: false,
      c2: false,
      c3: false,
      c4: false,
      c5: false,
      c6_at_aurelion: true,
      c6_analyzed: false,
      c6_frequency_locked: false,
    } as CampaignCrystalFlags,
    railway: {
      clearedTracks: false,
      generatorOnline: false,
      substationOnline: false,
      signalsOnline: false,
      testRunDone: false,
      operational: false,
    } as CampaignRailwayFlags,
    exposedSixteenIds: [] as string[],
    cameramanFootageRecovered: false,
    orion9Arrived: false,
    orion9ExpeditionActive: false,
    worldReborn: false,
  };
  public isFreeExplorationUnlocked: boolean = false;
  public unlockedFacilities: string[] = [];
  private missionStartedAt = Date.now();
  private lastInteractionAt = 0;

  constructor(private readonly engine: any) {
    if (!this.engine || this.engine.gameMode === 'story') {
      const deferOpeningCinematic = Boolean(this.engine?.prologueManager?.cinematicCam?.isCinematicActive);
      this.initDefaultMission(1, { suppressCinematic: deferOpeningCinematic });
    }
  }

  /** Returns canonical campaign event definition by mission number (1-200). */
  public getMissionDefinition(missionNumber: number): CampaignEvent | undefined {
    return LAST_SANCTUARY_CAMPAIGN.find((m) => m.mission === missionNumber);
  }

  private ensureStructuredFlags() {
    if (!this.storyFlags || typeof this.storyFlags !== 'object') {
      this.storyFlags = {};
    }
    const prevCrystals = this.storyFlags.crystals || {};
    this.storyFlags.crystals = {
      c1: Boolean(prevCrystals.c1),
      c2: Boolean(prevCrystals.c2),
      c3: Boolean(prevCrystals.c3),
      c4: Boolean(prevCrystals.c4),
      c5: Boolean(prevCrystals.c5),
      // Crystal 6 NEVER transfers away from Aurelion ground level
      c6_at_aurelion: true,
      c6_analyzed: Boolean(prevCrystals.c6_analyzed),
      c6_frequency_locked: Boolean(prevCrystals.c6_frequency_locked),
    } as CampaignCrystalFlags;

    const prevRail = this.storyFlags.railway || {};
    this.storyFlags.railway = {
      clearedTracks: Boolean(prevRail.clearedTracks),
      generatorOnline: Boolean(prevRail.generatorOnline),
      substationOnline: Boolean(prevRail.substationOnline),
      signalsOnline: Boolean(prevRail.signalsOnline),
      testRunDone: Boolean(prevRail.testRunDone),
      operational: Boolean(prevRail.operational),
    } as CampaignRailwayFlags;

    const prevSettle = this.storyFlags.settlement || {};
    this.storyFlags.settlement = {
      wallsSecured: Boolean(prevSettle.wallsSecured),
      prophylaxisDelivered: Boolean(prevSettle.prophylaxisDelivered),
      pumpRestored: Boolean(prevSettle.pumpRestored),
      radioLinked: Boolean(prevSettle.radioLinked),
    };
  }

  /** Initializes the mission state from the canonical 200-mission catalog. */
  public initDefaultMission(missionNumber: number, options?: { suppressCinematic?: boolean }) {
    const def = this.getMissionDefinition(missionNumber) || LAST_SANCTUARY_CAMPAIGN[0];
    this.currentMissionNumber = def.mission;
    this.campaignDay = def.day;
    this.missionStartedAt = Date.now();
    this.missionId = def.id;
    const selectedEnding =
      def.mission === FREE_EXPLORATION_UNLOCK_MISSION
        ? CAMPAIGN_ENDINGS.find((ending) => ending.id === this.storyFlags.endingChoice)
        : undefined;
    this.missionTitle = selectedEnding?.title || def.title;
    this.missionDescription = selectedEnding?.description || def.summary;
    this.location = def.location;
    this.checkpointId = `checkpoint_m${def.mission.toString().padStart(3, '0')}_start`;
    this.checkpointPosition = SAFE_CHECKPOINT_COORDINATES[def.location] || [954, 0.5, 22];

    this.objectives = def.objectives.map((desc, idx) => ({
      id: `obj_${def.mission}_${idx}`,
      description: desc,
      current: 0,
      target: 1,
      completed: false,
    }));

    this.activeObjective = this.objectives[0]?.description || 'Explore the world';
    if (def.cinematic && !options?.suppressCinematic) {
      const overrideBanner = selectedEnding
        ? {
            title: selectedEnding.title,
            subtitle: selectedEnding.description,
            day: `DAY ${def.day} • CINEMATIC`,
          }
        : undefined;
      const playedDirected = this.engine.cinematicDirector?.playSceneForMission?.(def.mission, overrideBanner);
      if (!playedDirected) {
        const playerPosition = this.engine.player?.position;
        if (playerPosition && this.engine.prologueManager?.cinematicCam) {
          this.engine.prologueManager.cinematicCam.playCampaignOrbit(playerPosition, 5.5);
        }
        this.engine.callbacks?.onPrologueTitle?.(
          overrideBanner || {
            title: def.cinematic.title,
            subtitle: def.cinematic.beat,
            day: `DAY ${def.day} • CINEMATIC`,
          }
        );
      }
    }
    this.syncWorldStateWithMission();
    this.syncWithEngineQuest();
  }

  /** Initiates Mission 1 right as the opening flythrough arrives in the player's Aurelion bedroom. */
  public initiateMissionOneAfterOpening() {
    if (this.currentMissionNumber !== 1) return;
    this.missionStartedAt = Date.now();
    this.syncWorldStateWithMission();
    this.syncWithEngineQuest();

    this.engine.objectiveNavigator?.setObjective?.({
      id: 'ls_nav_m1',
      title: `D1 · M1: ${this.missionTitle}`,
      instruction: this.activeObjective,
      destinationName: 'AURELION RESIDENCE F1',
      position: [-26, 0.4, 36.8],
      arrivalRadius: 3.5,
    });

    this.engine.callbacks?.onPrologueTitle?.({
      title: `MISSION 1: ${this.missionTitle.toUpperCase()}`,
      subtitle: this.activeObjective,
      day: 'DAY 1 • THE LAST NORMAL DAY',
    });
    setTimeout(() => {
      if (!this.engine?.prologueManager?.cinematicCam?.isCinematicActive) {
        this.engine?.callbacks?.onPrologueTitle?.(null);
      }
    }, 3400);
    this.engine.triggerAutoSave?.();
  }

  /** Exact Storyline Restoration from a save slot (supports 70, 96, and 200-mission saves). */
  public restoreFromSave(saveData: StoryCheckpointData) {
    if (!saveData) return;

    this.missionStartedAt = Date.now();
    const restoredCompleted = Array.isArray(saveData.completedMissionNumbers)
      ? saveData.completedMissionNumbers.filter((n) => Number.isFinite(n) && n >= 1 && n <= CAMPAIGN_EVENT_COUNT)
      : [];
    this.completedMissionNumbers = Array.from(new Set(restoredCompleted)).sort((a, b) => a - b);

    this.storyFlags = saveData.storyFlags ? { ...saveData.storyFlags } : {};
    this.ensureStructuredFlags();
    this.unlockedFacilities = Array.isArray(saveData.unlockedFacilities) ? [...saveData.unlockedFacilities] : [];

    // Preserve previously completed 70-mission or 96-mission campaigns into Mission 200 Reborn Epilogue
    const wasLegacyCompleted = Boolean(
      saveData.isFreeExplorationUnlocked &&
        (saveData.missionNumber === 70 || saveData.missionNumber === 96 || saveData.missionNumber === 200)
    );
    if (wasLegacyCompleted) {
      this.currentMissionNumber = FREE_EXPLORATION_UNLOCK_MISSION;
      this.campaignDay = CAMPAIGN_DAY_COUNT;
      this.storyFlags.endingChoice = this.storyFlags.endingChoice || 'local_rebuild';
      this.storyFlags.worldReborn = true;
      if (!this.completedMissionNumbers.includes(FREE_EXPLORATION_UNLOCK_MISSION)) {
        this.completedMissionNumbers.push(FREE_EXPLORATION_UNLOCK_MISSION);
      }
    } else {
      this.currentMissionNumber = Math.max(1, Math.min(CAMPAIGN_EVENT_COUNT, saveData.missionNumber || 1));
      const currentDefinition = this.getMissionDefinition(this.currentMissionNumber) || LAST_SANCTUARY_CAMPAIGN[0];
      this.campaignDay = currentDefinition.day;
    }

    const definition = this.getMissionDefinition(this.currentMissionNumber) || LAST_SANCTUARY_CAMPAIGN[0];
    const selectedEnding =
      this.currentMissionNumber === FREE_EXPLORATION_UNLOCK_MISSION
        ? CAMPAIGN_ENDINGS.find((ending) => ending.id === this.storyFlags.endingChoice)
        : undefined;
    const expectedTitle = selectedEnding?.title || definition.title;
    const expectedDescription = selectedEnding?.description || definition.summary;
    const legacyDefinition =
      wasLegacyCompleted ||
      saveData.missionId !== definition.id ||
      saveData.missionTitle !== expectedTitle ||
      saveData.missionDescription !== expectedDescription ||
      saveData.location !== definition.location;

    this.missionId = definition.id;
    this.missionTitle = expectedTitle;
    this.missionDescription = expectedDescription;
    this.location = definition.location;
    this.checkpointId = legacyDefinition
      ? `checkpoint_m${this.currentMissionNumber.toString().padStart(3, '0')}_migrated`
      : saveData.checkpointId || `checkpoint_m${this.currentMissionNumber}`;
    this.checkpointPosition = legacyDefinition
      ? [...(SAFE_CHECKPOINT_COORDINATES[this.location] || [954, 0.5, 22])]
      : saveData.checkpointPosition && saveData.checkpointPosition.length === 3
        ? [...saveData.checkpointPosition]
        : [...(SAFE_CHECKPOINT_COORDINATES[this.location] || [954, 0.5, 22])];

    if (legacyDefinition || wasLegacyCompleted) {
      this.objectives = definition.objectives.map((description, index) => ({
        id: `obj_${this.currentMissionNumber}_${index}`,
        description,
        current: wasLegacyCompleted ? 1 : 0,
        target: 1,
        completed: wasLegacyCompleted,
      }));
    } else if (Array.isArray(saveData.objectives) && saveData.objectives.length > 0) {
      this.objectives = saveData.objectives.map((objective) => ({
        id: objective.id,
        description: objective.description,
        current: Number(objective.current ?? (objective.completed ? 1 : 0)),
        target: Number(objective.target ?? 1),
        completed: Boolean(objective.completed),
      }));
    } else {
      this.objectives = definition.objectives.map((description, index) => ({
        id: `obj_${this.currentMissionNumber}_${index}`,
        description,
        current: 0,
        target: 1,
        completed: false,
      }));
    }

    this.isFreeExplorationUnlocked = Boolean(
      saveData.isFreeExplorationUnlocked ||
        this.completedMissionNumbers.includes(FREE_EXPLORATION_UNLOCK_MISSION) ||
        this.storyFlags.worldReborn ||
        wasLegacyCompleted
    );
    const firstUnfinished = this.objectives.find((objective) => !objective.completed);
    this.activeObjective = this.isFreeExplorationUnlocked
      ? 'Permanent Reborn Free Exploration — continue exploring the living world'
      : firstUnfinished?.description || saveData.activeObjective || 'Continue your mission';

    this.syncWithEngineQuest();
    this.syncWorldStateWithMission();
  }

  /** Adapts 3D world state according to mission progression (Day 1 normal -> Day 20 Rebirth). */
  public syncWorldStateWithMission() {
    if (!this.engine) return;
    this.ensureStructuredFlags();

    const day = this.campaignDay;
    const m = this.currentMissionNumber;

    // Day 1: Normal peaceful world, NO meteorite, NO outbreak
    // Day 2+: Impact formed, 16 exposed stunned -> Day 3+ citywide outbreak
    const isDay2Impact = day >= 2 || m >= 12;
    const isOutbreak = day >= 3 || m >= 21 || Boolean(this.storyFlags.outbreakStarted);
    if (this.engine.zombieMgr) {
      this.engine.zombieMgr.isOutbreakActive = isOutbreak;
    }

    if (isDay2Impact && this.engine.prologueManager?.meteorMgr) {
      this.engine.prologueManager.meteorMgr.spawnPhysicalCrater();
      if (m >= 17 || day >= 3) {
        this.storyFlags.orion9Arrived = true;
        this.engine.prologueManager.meteorMgr.spawnEmergencyResponse?.();
      }
      this.engine.prologueManager.meteorMgr.syncStateFromCheckpoint?.(
        Boolean(this.storyFlags.cameramanFootageRecovered),
        isDay2Impact,
        isOutbreak
      );
    }

    // Day 5+ (Mission >= 41): Crystal 6 revealed at ground level inside AURELION
    if (day >= 5 || m >= 41) {
      this.storyFlags.crystals.c6_at_aurelion = true;
      if (day >= 5 && m >= 44) this.storyFlags.crystals.c6_analyzed = true;
      if (day >= 14 && m >= 136) this.storyFlags.crystals.c6_frequency_locked = true;
      this.engine.aurelionSixthCrystal?.setDiscovered(true, this.storyFlags.crystals.c6_frequency_locked);
    } else {
      this.engine.aurelionSixthCrystal?.setDiscovered(false, false);
    }

    // Day 8+ (Mission >= 71): Military Starter Base established
    if (day >= 8 || m >= 71) {
      if (this.engine.prologueManager) {
        this.engine.prologueManager.starterBaseEstablished = true;
      }
    }

    // Day 11+ (Mission >= 101): ORION-9 Expedition Complex active & manned
    if (day >= 11 || m >= 101) {
      this.storyFlags.orion9Arrived = true;
      this.storyFlags.orion9ExpeditionActive = true;
      this.engine.orion9Complex?.setExpeditionState('active', this.storyFlags.crystals);
    } else if (isDay2Impact) {
      this.engine.orion9Complex?.setExpeditionState('cordon', this.storyFlags.crystals);
    } else {
      this.engine.orion9Complex?.setExpeditionState('standby', this.storyFlags.crystals);
    }

    // Day 12–13+ (Mission >= 111 / >= 120): Crystals 1–5 recovered & transferred to Crystal Research Facility (never Crystal 6)
    if (m >= 111) this.storyFlags.crystals.c1 = true;
    if (m >= 112) this.storyFlags.crystals.c2 = true;
    if (m >= 113) this.storyFlags.crystals.c3 = true;
    if (m >= 114) this.storyFlags.crystals.c4 = true;
    if (m >= 115) this.storyFlags.crystals.c5 = true;
    if (this.engine.prologueManager?.researchComplex) {
      this.engine.prologueManager.researchComplex.syncCrystalChambers?.({
        c1: this.storyFlags.crystals.c1 && m >= 119,
        c2: this.storyFlags.crystals.c2 && m >= 119,
        c3: this.storyFlags.crystals.c3 && m >= 119,
        c4: this.storyFlags.crystals.c4 && m >= 119,
        c5: this.storyFlags.crystals.c5 && m >= 119,
        sixthLinked: Boolean(this.storyFlags.crystals.c6_frequency_locked),
      });
    }

    // Day 15–17+ (Mission >= 141): Railway Restoration Complex progressive stages
    if (m >= 145) this.storyFlags.railway.clearedTracks = true;
    if (m >= 152) this.storyFlags.railway.generatorOnline = true;
    if (m >= 153) this.storyFlags.railway.substationOnline = true;
    if (m >= 154) this.storyFlags.railway.signalsOnline = true;
    if (m >= 158) this.storyFlags.railway.testRunDone = true;
    if (m >= 163 || day >= 17) this.storyFlags.railway.operational = true;
    this.engine.railwayRestorationComplex?.syncState(this.storyFlags.railway);

    // Day 18+ (Mission >= 171): Lost Settlement progressive stages
    if (m >= 172) this.storyFlags.settlement.wallsSecured = true;
    if (m >= 173) this.storyFlags.settlement.prophylaxisDelivered = true;
    if (m >= 174) this.storyFlags.settlement.pumpRestored = true;
    if (m >= 177 || day >= 19) this.storyFlags.settlement.radioLinked = true;
    this.engine.lostSettlement?.syncState(this.storyFlags.settlement);

    // Day 20 Rebirth / Free Exploration lock (never reverts)
    if (this.isFreeExplorationUnlocked || m >= FREE_EXPLORATION_UNLOCK_MISSION) {
      this.storyFlags.worldReborn = true;
      this.engine.chunkManager?.setStreamingRadius(null);
      this.engine.aurelionSixthCrystal?.triggerRebirthPulse?.();
    }
  }

  /** Synchronizes the active mission with `this.engine.quests` for HUD, Navigator & Chronicle. */
  public syncWithEngineQuest() {
    if (!this.engine) return;
    if (this.engine.gameMode && this.engine.gameMode !== 'story') return;

    const questObj: Quest = {
      id: `ls_campaign_m${this.currentMissionNumber}`,
      chapter: this.campaignDay,
      title: `Mission ${this.currentMissionNumber}: ${this.missionTitle}`,
      description: this.missionDescription,
      completed: this.objectives.length > 0 && this.objectives.every((o) => o.completed),
      rewards: {
        xp: this.currentMissionNumber * 100,
        items: [
          { itemId: 'clean_water', count: 2 },
          { itemId: 'canned_beans', count: 2 },
        ],
      },
      objectives: this.objectives.map((o) => ({
        id: o.id,
        description: o.description,
        current: o.current,
        target: o.target,
        completed: o.completed,
      })),
    };

    const otherQuests = (this.engine.quests || []).filter(
      (q: Quest) => !q.id.startsWith('ls_campaign_m') && q.id !== 'main_survival_story'
    );
    this.engine.quests = [questObj, ...otherQuests];
    this.engine.callbacks.onQuestsUpdate?.([...this.engine.quests]);

    const unfinished = this.objectives.find((o) => !o.completed);
    const hudPrompt = this.isFreeExplorationUnlocked
      ? 'REBORN FREE EXPLORATION — All 200 campaign missions preserved'
      : unfinished
        ? `Day ${this.campaignDay} · M${this.currentMissionNumber}: ${unfinished.description}`
        : `Mission ${this.currentMissionNumber} Complete`;
    this.engine.callbacks.onPrologueObjective?.(hudPrompt);

    // Keep 3D Objective Navigator locked onto every active mission after prologue handoff
    if (
      this.engine.objectiveNavigator &&
      !this.isFreeExplorationUnlocked &&
      (this.engine.prologueManager?.isCompleted || this.currentMissionNumber >= 15)
    ) {
      const target = SAFE_CHECKPOINT_COORDINATES[this.location];
      if (target) {
        this.engine.objectiveNavigator.setObjective({
          id: `ls_nav_m${this.currentMissionNumber}`,
          title: `D${this.campaignDay} · M${this.currentMissionNumber}: ${this.missionTitle}`,
          instruction: unfinished?.description || this.missionDescription,
          destinationName: this.location.replace(/_/g, ' ').toUpperCase(),
          position: target,
          arrivalRadius: this.location === 'train' ? 30 : 18,
        });
      }
    }
  }

  /** Complete arrival objective when reaching this mission's authored location. */
  public updateLocationProgress(playerPosition: THREE.Vector3) {
    if (
      this.isFreeExplorationUnlocked ||
      this.currentMissionNumber === 198 ||
      this.engine.prologueManager?.cinematicCam?.isCinematicActive ||
      this.engine.player?.isSleeping ||
      Date.now() - this.missionStartedAt < 1800
    ) {
      return;
    }
    const target = SAFE_CHECKPOINT_COORDINATES[this.location];
    if (!target) return;
    const dx = playerPosition.x - target[0];
    const dz = playerPosition.z - target[2];
    const radius =
      this.location === 'train'
        ? 30
        : this.location === 'railway_station' || this.location === 'railway_restoration'
          ? 28
          : this.location === 'orion9_complex' || this.location === 'impact_site'
            ? 24
            : 18;
    if (dx * dx + dz * dz > radius * radius) return;
    const firstPending = this.objectives.find((objective) => !objective.completed);
    if (!firstPending) return;
    firstPending.current = firstPending.target;
    firstPending.completed = true;
    this.activeObjective =
      this.objectives.find((objective) => !objective.completed)?.description || 'Mission objectives complete';
    this.syncWithEngineQuest();
    if (this.objectives.every((objective) => objective.completed)) this.onMissionCompleted();
  }

  /** In-world interactions performed near the active mission location progress the next directive. */
  public notifyMissionInteraction(playerPosition: THREE.Vector3, amount = 1) {
    const now = Date.now();
    if (
      this.isFreeExplorationUnlocked ||
      this.currentMissionNumber === 198 ||
      (this.currentMissionNumber === 73 && !this.engine.prologueManager?.baseTasks?.generator) ||
      now - this.missionStartedAt < 1800 ||
      now - this.lastInteractionAt < 350
    ) {
      return;
    }
    const target = SAFE_CHECKPOINT_COORDINATES[this.location];
    if (!target) return;
    const dx = playerPosition.x - target[0];
    const dz = playerPosition.z - target[2];
    const interactionRadius =
      this.location === 'train' || this.location === 'orion9_complex' || this.location === 'railway_restoration' ? 42 : 34;
    if (dx * dx + dz * dz > interactionRadius * interactionRadius) return;
    this.lastInteractionAt = now;
    const pending = this.objectives.find((objective) => !objective.completed);
    if (!pending) return;
    pending.current = Math.min(pending.target, pending.current + Math.max(1, amount));
    pending.completed = pending.current >= pending.target;
    this.activeObjective =
      this.objectives.find((objective) => !objective.completed)?.description || 'Mission objectives complete';
    this.syncWithEngineQuest();
    if (this.objectives.every((objective) => objective.completed)) this.onMissionCompleted();
  }

  public updateObjective(objectiveId: string, delta: number = 1) {
    let changed = false;
    for (const obj of this.objectives) {
      if (obj.id === objectiveId && !obj.completed) {
        obj.current = Math.min(obj.target, obj.current + delta);
        if (obj.current >= obj.target) {
          obj.completed = true;
          soundEngine.playBuildSnap();
        }
        changed = true;
      }
    }

    if (changed) {
      const nextUnfinished = this.objectives.find((o) => !o.completed);
      if (nextUnfinished) {
        this.activeObjective = nextUnfinished.description;
      }
      this.syncWithEngineQuest();
      if (this.objectives.every((o) => o.completed)) {
        this.onMissionCompleted();
      }
    }
  }

  public setObjectiveState(index: number, completed: boolean, current?: number) {
    if (this.objectives[index]) {
      this.objectives[index].completed = completed;
      if (current !== undefined) {
        this.objectives[index].current = current;
      } else {
        this.objectives[index].current = completed ? this.objectives[index].target : 0;
      }
      this.syncWithEngineQuest();
    }
  }

  public completeMissionForBedSleep() {
    if (this.currentMissionNumber <= 10 && !this.isFreeExplorationUnlocked) {
      this.objectives = this.objectives.map((o) => ({ ...o, current: o.target, completed: true }));
      this.onMissionCompleted();
    }
  }

  /** Handles natural completion of the active mission (completed missions never reset). */
  private onMissionCompleted() {
    if (!this.completedMissionNumbers.includes(this.currentMissionNumber)) {
      this.completedMissionNumbers.push(this.currentMissionNumber);
      this.completedMissionNumbers.sort((a, b) => a - b);
    }

    this.engine.addXP?.(this.currentMissionNumber * 100);

    if (this.currentMissionNumber === FREE_EXPLORATION_UNLOCK_MISSION) {
      this.isFreeExplorationUnlocked = true;
      this.storyFlags.worldReborn = true;
      const ending = CAMPAIGN_ENDINGS.find((item) => item.id === this.storyFlags.endingChoice);
      this.engine.callbacks.onPrologueTitle?.({
        title: ending?.title || 'LAST SANCTUARY: REBIRTH',
        subtitle: ending?.description || 'Day 20 Complete • Permanent Reborn Free Exploration Active',
        day: 'DAY 20 — WORLD REBORN',
      });
      this.engine.callbacks.onPrologueObjective?.(
        'REBORN FREE EXPLORATION — Completed missions and world state preserved permanently'
      );
      this.syncWorldStateWithMission();
      this.engine.callbacks?.onOpenEndingModal?.();
      this.engine.triggerAutoSave();
      return;
    }

    const nextMission = this.currentMissionNumber + 1;
    this.engine.callbacks.onPrologueTitle?.({
      title: `Mission ${this.currentMissionNumber} Complete`,
      subtitle: `Advancing to Mission ${nextMission} of ${CAMPAIGN_EVENT_COUNT}`,
      day: `DAY ${this.campaignDay}`,
    });

    this.initDefaultMission(nextMission);
    if (nextMission === 198) {
      this.engine.callbacks?.onOpenEndingModal?.();
    }
    this.engine.triggerAutoSave();
  }

  /** Store the player's Day 20 ending choice at Mission 198 and advance cleanly. */
  public setEndingChoice(choice: 'local_rebuild' | 'united_survivors' | 'unknown_horizon') {
    if (this.currentMissionNumber !== 198 && this.currentMissionNumber !== 200) return false;
    this.storyFlags = { ...this.storyFlags, endingChoice: choice };
    this.objectives = this.objectives.map((objective) => ({
      ...objective,
      current: objective.target,
      completed: true,
    }));
    this.activeObjective = 'Rebirth directive confirmed';
    this.syncWithEngineQuest();
    this.onMissionCompleted();
    this.engine.callbacks?.onInteractionPrompt?.(
      `Rebirth path selected: ${CAMPAIGN_ENDINGS.find((ending) => ending.id === choice)?.title || choice}`
    );
    this.engine.triggerAutoSave?.();
    return true;
  }

  public setCheckpoint(id: string, pos?: [number, number, number]) {
    this.checkpointId = id;
    if (pos) {
      this.checkpointPosition = [...pos];
    } else if (this.engine.player?.position) {
      this.checkpointPosition = [
        this.engine.player.position.x,
        this.engine.player.position.y,
        this.engine.player.position.z,
      ];
    }
  }

  public exportCheckpoint(): StoryCheckpointData {
    this.ensureStructuredFlags();
    const completedCount = this.objectives.filter((o) => o.completed).length;
    const totalCount = this.objectives.length;
    const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    const unfinished = this.objectives.find((o) => !o.completed);
    const livePos: [number, number, number] = this.engine?.player?.position
      ? [this.engine.player.position.x, this.engine.player.position.y, this.engine.player.position.z]
      : [...this.checkpointPosition];

    return {
      campaignDay: this.campaignDay,
      missionNumber: this.currentMissionNumber,
      missionId: this.missionId,
      missionTitle: this.missionTitle,
      missionDescription: this.missionDescription,
      location: this.location,
      checkpointId: this.checkpointId,
      checkpointPosition: livePos,
      activeObjective: unfinished ? unfinished.description : this.activeObjective || 'Continue mission',
      objectives: this.objectives.map((o) => ({
        id: o.id,
        description: o.description,
        current: o.current,
        target: o.target,
        completed: o.completed,
      })),
      completedObjectivesCount: completedCount,
      totalObjectivesCount: totalCount,
      progressPercent: pct,
      completedMissionNumbers: [...this.completedMissionNumbers],
      storyFlags: { ...this.storyFlags },
      isFreeExplorationUnlocked: this.isFreeExplorationUnlocked,
      unlockedFacilities: [...this.unlockedFacilities],
    };
  }

  public loadTestScenario(
    scenario:
      | 'mission_5'
      | 'mission_17_halfway'
      | 'mission_67_partial'
      | 'mission_70_research'
      | 'mission_96_completed'
      | 'mission_200_completed'
  ) {
    if (scenario === 'mission_5') {
      const def = this.getMissionDefinition(5)!;
      this.initDefaultMission(5);
      this.checkpointId = 'checkpoint_m005_doctor_errand';
      this.checkpointPosition = SAFE_CHECKPOINT_COORDINATES[def.location];
      this.completedMissionNumbers = [1, 2, 3, 4];
      this.isFreeExplorationUnlocked = false;
      this.engine.player?.position.set(...this.checkpointPosition);
    } else if (scenario === 'mission_17_halfway') {
      const def = this.getMissionDefinition(17)!;
      this.initDefaultMission(17);
      this.checkpointId = 'checkpoint_m017_orion9_arrival';
      this.checkpointPosition = [...SAFE_CHECKPOINT_COORDINATES[def.location]];
      this.objectives[0].completed = true;
      this.objectives[0].current = 1;
      this.activeObjective = this.objectives[1]?.description || this.activeObjective;
      this.completedMissionNumbers = Array.from({ length: 16 }, (_, i) => i + 1);
      this.isFreeExplorationUnlocked = false;
      this.engine.player?.position.set(...this.checkpointPosition);
    } else if (scenario === 'mission_67_partial') {
      const def = this.getMissionDefinition(67)!;
      this.initDefaultMission(67);
      this.checkpointId = 'checkpoint_m067_regional_relay';
      this.checkpointPosition = [...SAFE_CHECKPOINT_COORDINATES[def.location]];
      this.objectives[0].completed = true;
      this.objectives[0].current = 1;
      this.activeObjective = this.objectives[1]?.description || this.activeObjective;
      this.completedMissionNumbers = Array.from({ length: 66 }, (_, i) => i + 1);
      this.isFreeExplorationUnlocked = false;
      this.unlockedFacilities = ['sample_storage', 'scientist_quarters', 'quarantine_ward'];
      this.engine.player?.position.set(...this.checkpointPosition);
    } else if (scenario === 'mission_70_research') {
      this.initDefaultMission(121);
      this.checkpointId = 'checkpoint_m121_crystal_facility';
      this.checkpointPosition = [974, 0.5, 1];
      this.completedMissionNumbers = Array.from({ length: 120 }, (_, i) => i + 1);
      this.isFreeExplorationUnlocked = false;
      this.unlockedFacilities = [
        'sample_storage',
        'scientist_quarters',
        'quarantine_ward',
        'research_command',
        'biology_lab',
      ];
      this.engine.player?.position.set(974, 0.5, 1);
    } else {
      const def = this.getMissionDefinition(FREE_EXPLORATION_UNLOCK_MISSION)!;
      this.initDefaultMission(FREE_EXPLORATION_UNLOCK_MISSION);
      this.campaignDay = CAMPAIGN_DAY_COUNT;
      this.currentMissionNumber = FREE_EXPLORATION_UNLOCK_MISSION;
      this.checkpointId = 'checkpoint_m200_rebirth_dawn';
      this.checkpointPosition = [...SAFE_CHECKPOINT_COORDINATES[def.location]];
      this.objectives = def.objectives.map((desc, idx) => ({
        id: `obj_200_${idx}`,
        description: desc,
        current: 1,
        target: 1,
        completed: true,
      }));
      this.activeObjective = 'Reborn World Active — Permanent Free Exploration';
      this.completedMissionNumbers = Array.from({ length: FREE_EXPLORATION_UNLOCK_MISSION }, (_, i) => i + 1);
      this.isFreeExplorationUnlocked = true;
      this.storyFlags.worldReborn = true;
      this.engine.player?.position.set(...this.checkpointPosition);
    }

    this.syncWithEngineQuest();
    this.syncWorldStateWithMission();
  }
}
