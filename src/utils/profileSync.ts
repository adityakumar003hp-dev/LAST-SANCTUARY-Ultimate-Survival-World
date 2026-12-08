import type { CareerStats } from '../data/achievements';
import { ACHIEVEMENTS } from '../data/achievements';
import type { SurvivorProfileData } from '../types/auth';
import type { FullGameSave } from '../types/game';
import { updateSurvivorProfile } from './authClient';

export function buildProfilePatchFromSave(
  save: FullGameSave,
  existing: SurvivorProfileData | null,
  career: CareerStats,
  additionalPlaytimeSec: number = 0
): Partial<SurvivorProfileData> {
  const prevStats = existing?.statistics;
  const completedMissions = save.quests?.filter((q) => q.completed).length ?? 0;
  const activeMission = save.storyCheckpoint
    ? save.storyCheckpoint.missionTitle
    : save.quests?.find((q) => !q.completed)?.title || 'Free Exploration';

  const hotbar = (save.hotbar || [])
    .filter((s): s is NonNullable<typeof s> => Boolean(s))
    .slice(0, 8)
    .map((s) => ({ id: s.item.id, name: s.item.name, count: s.count }));

  const backpack = (save.inventory || [])
    .filter((s): s is NonNullable<typeof s> => Boolean(s))
    .slice(0, 24)
    .map((s) => ({ id: s.item.id, name: s.item.name, count: s.count }));

  const countResource = (id: string) => {
    let total = 0;
    for (const s of [...(save.hotbar || []), ...(save.inventory || [])]) {
      if (s && s.item.id === id) total += s.count;
    }
    return total;
  };

  const nowIso = new Date().toISOString();
  const prevUnlocked = new Map(
    (existing?.achievementsUnlocked || []).map((a) => [a.id, a.unlockedAt])
  );
  const nextAchievements = [...(existing?.achievementsUnlocked || [])];
  for (const def of ACHIEVEMENTS) {
    const val = career[def.metric] ?? 0;
    if (val >= def.target && !prevUnlocked.has(def.id)) {
      nextAchievements.push({ id: def.id, unlockedAt: nowIso });
    }
  }

  const coordsLabel = save.earthOrigin?.name
    ? `${save.earthOrigin.name} · (${Math.round(save.playerPosition[0])}, ${Math.round(save.playerPosition[2])})`
    : `Sector (${Math.round(save.playerPosition[0])}, ${Math.round(save.playerPosition[2])})`;

  return {
    level: Math.max(existing?.level ?? 1, save.playerStats.level ?? 1),
    xp: save.playerStats.xp ?? existing?.xp ?? 0,
    xpToNextLevel: save.playerStats.xpToNextLevel ?? existing?.xpToNextLevel ?? 100,
    originRegion: save.earthOrigin?.name || existing?.originRegion || 'Oakridge Valley',
    statistics: {
      survivalDays: Math.max(prevStats?.survivalDays ?? 1, save.dayCount ?? 1),
      highestDay: Math.max(prevStats?.highestDay ?? 1, career.highestDay ?? 1, save.dayCount ?? 1),
      totalPlaytimeSeconds: Math.max(0, (prevStats?.totalPlaytimeSeconds ?? 0) + additionalPlaytimeSec),
      missionsCompleted: Math.max(prevStats?.missionsCompleted ?? 0, career.missionsCompleted ?? 0, completedMissions),
      zombiesDefeated: Math.max(prevStats?.zombiesDefeated ?? 0, career.zombiesDefeated ?? 0, save.playerStats.killStats?.total ?? 0),
      headshots: Math.max(prevStats?.headshots ?? 0, save.playerStats.killStats?.headshots ?? 0),
      bossesDefeated: Math.max(prevStats?.bossesDefeated ?? 0, save.playerStats.killStats?.bosses ?? 0),
      stealthKills: Math.max(prevStats?.stealthKills ?? 0, save.playerStats.killStats?.stealth ?? 0),
      hordesSurvived: Math.max(prevStats?.hordesSurvived ?? 0, career.hordesSurvived ?? 0, save.nightHordeCountDefeated ?? 0),
      structuresBuilt: Math.max(prevStats?.structuresBuilt ?? 0, career.structuresBuilt ?? 0, save.structures?.length ?? 0),
      resourcesHarvested: Math.max(prevStats?.resourcesHarvested ?? 0, career.resourcesHarvested ?? 0),
      speciesLogged: Math.max(prevStats?.speciesLogged ?? 0, career.speciesLogged ?? 0),
      survivorsRescued: Math.max(prevStats?.survivorsRescued ?? 0, career.survivorsRescued ?? 0, save.rescuedSurvivorIds?.length ?? 0),
      savesCreated: Math.max(prevStats?.savesCreated ?? 0, career.savesCreated ?? 0),
      currentLocation: coordsLabel,
      health: Math.round(save.playerStats.health ?? 100),
      stamina: Math.round(save.playerStats.stamina ?? 100),
      hunger: Math.round(save.playerStats.hunger ?? 100),
      thirst: Math.round(save.playerStats.thirst ?? 100),
      temperature: Math.round(save.playerStats.temperature ?? 24),
      infection: Math.round(save.playerStats.infection ?? 0),
    },
    survivalProgression: {
      skills: save.playerStats.skills ?? existing?.survivalProgression.skills ?? {
        strength: 1,
        endurance: 1,
        engineering: 1,
        survival: 1,
      },
      perkUnlocks: save.playerStats.perkUnlocks ?? existing?.survivalProgression.perkUnlocks ?? [],
      rebirthCount: save.rebirthCount ?? save.playerStats.rebirthCount ?? 0,
      activeGameMode: save.metadata.gameMode,
      activeDifficulty: save.metadata.difficulty,
      basePowerKw: Math.round(save.baseState?.power?.totalProductionKw ?? 100),
      waterReservePct: save.baseState?.water?.maxCapacityLiters
        ? Math.round((save.baseState.water.cleanWaterLiters / save.baseState.water.maxCapacityLiters) * 100)
        : 100,
      aurelionFloor: existing?.survivalProgression.aurelionFloor || 'Aurelion Compound',
    },
    storyProgress: {
      campaignDay: save.metadata.campaignDay ?? save.dayCount ?? 1,
      missionNumber: save.metadata.missionNumber ?? completedMissions + 1,
      missionTitle: activeMission,
      progressPercent: save.metadata.progressPercent ?? existing?.storyProgress.progressPercent ?? 0,
      isFreeExploration: Boolean(save.metadata.isFreeExploration),
      storyDecisions: existing?.storyProgress.storyDecisions ?? [],
      unlockedFacilities: save.unlockedFacilities ?? existing?.storyProgress.unlockedFacilities ?? ['Aurelion Ground Deck'],
    },
    inventorySnapshot: {
      equippedArmor: save.playerStats.equippedArmorId || 'Standard Field Jacket',
      equippedMask: save.playerStats.equippedMaskId || 'None',
      hotbar,
      backpack,
      resourcesSummary: {
        wood: countResource('wood_log') + countResource('wood_plank'),
        stone: countResource('stone'),
        metalScrap: countResource('metal_scrap'),
        cleanWater: countResource('clean_water'),
        fuel: countResource('fuel_can'),
      },
    },
    vehiclesSnapshot: {
      activeVehicle: save.trainSaveState?.inTrain
        ? `AI Rail Line ${save.trainSaveState.line}`
        : existing?.vehiclesSnapshot.activeVehicle ?? null,
      garageVehicles: existing?.vehiclesSnapshot.garageVehicles ?? [],
      activeRailwayTicket: save.activeRailwayTicket
        ? `${save.activeRailwayTicket.trainNumber} · ${save.activeRailwayTicket.sourceStation} → ${save.activeRailwayTicket.destinationStation}`
        : existing?.vehiclesSnapshot.activeRailwayTicket ?? null,
      railwayStationsVisited: existing?.vehiclesSnapshot.railwayStationsVisited ?? ['Central Mega-Station'],
    },
    achievementsUnlocked: nextAchievements,
  };
}

let lastProfileSyncMs = 0;

export async function syncLiveProfileToServer(
  patch: Partial<SurvivorProfileData>,
  force = false
): Promise<SurvivorProfileData | null> {
  const now = Date.now();
  if (!force && now - lastProfileSyncMs < 4000) {
    return null;
  }
  lastProfileSyncMs = now;
  try {
    const res = await updateSurvivorProfile(patch);
    return res.profile;
  } catch {
    return null;
  }
}
