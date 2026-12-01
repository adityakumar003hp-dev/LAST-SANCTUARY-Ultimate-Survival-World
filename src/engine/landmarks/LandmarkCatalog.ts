import {
  LandmarkCategory,
  LandmarkDefinition,
  LandmarkExteriorStyle,
  LandmarkFloorId,
  LandmarkFloorSpec,
  LandmarkHazardType,
  LandmarkInfectedSpec,
  LandmarkInteractableSpec,
  LandmarkNpcSpec,
  LandmarkObjectiveSpec,
  LandmarkRoomKind,
  LandmarkRoomSpec,
  LocalRect,
} from './LandmarkTypes';

interface FloorBlueprintSeed {
  id: LandmarkFloorId;
  label: string;
  ceilingH?: number;
  halfW?: number;
  halfD?: number;
  isRoof?: boolean;
  lockedKeycard?: { id: string; label: string };
  powerDependent?: boolean;
  rooms: Array<{
    key: string;
    name: string;
    kind: LandmarkRoomKind;
    quadrant: 'NW' | 'NE' | 'SW' | 'SE' | 'WEST_WING' | 'EAST_WING' | 'NORTH_HALL' | 'CORE';
    requiresKeycardId?: string;
    requiresKeycardLabel?: string;
    isSecret?: boolean;
    hazard?: LandmarkHazardType;
    interactable: {
      kind: LandmarkInteractableSpec['kind'];
      label: string;
      requiresPower?: boolean;
      keycardReward?: { id: string; label: string };
      lootTable?: Array<{ itemId: string; count: number }>;
      docTitle?: string;
      docBody?: string;
    };
    secondInteractable?: {
      kind: LandmarkInteractableSpec['kind'];
      label: string;
      requiresPower?: boolean;
      keycardReward?: { id: string; label: string };
      lootTable?: Array<{ itemId: string; count: number }>;
      docTitle?: string;
      docBody?: string;
    };
  }>;
}

interface LandmarkBlueprintConfig {
  index: number;
  id: string;
  name: string;
  shortName: string;
  category: LandmarkCategory;
  exteriorStyle: LandmarkExteriorStyle;
  worldX: number;
  worldZ: number;
  padElevation: number;
  padRadius: number;
  halfW: number;
  halfD: number;
  approachSide: 'N' | 'S' | 'E' | 'W';
  primaryColor: number;
  accentColor: number;
  hazard: LandmarkHazardType;
  requiresPowerForElevator: boolean;
  hasPowerGridLink?: boolean;
  hasWaterPlantLink?: boolean;
  hasHarborBasin?: boolean;
  hasRunway?: boolean;
  hasHelipad?: boolean;
  hasDome?: boolean;
  isSubterraneanHub?: boolean;
  description: string;
  keycardId: string;
  keycardLabel: string;
  floors: FloorBlueprintSeed[];
  npcs: Array<{
    name: string;
    role: string;
    floor: LandmarkFloorId;
    roomKey: string;
    shirtColor: number;
    pantsColor: number;
    dialogue: string[];
    rescuable?: boolean;
    giftKeycard?: boolean;
    rewardItems?: Array<{ itemId: string; count: number }>;
  }>;
  infected: Array<{
    type: LandmarkInfectedSpec['type'];
    floor: LandmarkFloorId;
    roomKey?: string;
    isOutdoor?: boolean;
    offsetX?: number;
    offsetZ?: number;
  }>;
  extraObjective?: {
    title: string;
    description: string;
    kind: LandmarkObjectiveSpec['kind'];
    targetCount: number;
  };
}

const FLOOR_ORDER: LandmarkFloorId[] = ['B2', 'B1', 'F1', 'F2', 'F3', 'F4'];

function computeQuadrantBounds(
  quadrant: FloorBlueprintSeed['rooms'][number]['quadrant'],
  hw: number,
  hd: number,
  stairRect: LocalRect,
  elevRect: LocalRect
): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorWall: 'N' | 'S' | 'E' | 'W';
  cx: number;
  cz: number;
} {
  // Central Spine Corridor: X in [-2.4 .. +2.4], Main Cross Lobby on F1 Z in [hd-5 .. hd]
  // Stairwell lives in NE-mid slot (X: +3.0 .. +6.6, Z: -3.4 .. +3.0)
  // Elevator lives in NW-mid slot (X: -6.2 .. -3.2, Z: -1.6 .. +1.6)
  // Rooms are cleanly partitioned outside stair & elevator boxes so nothing ever blocks stairs or lifts.
  const wallPad = 0.35;
  switch (quadrant) {
    case 'NW': {
      const minX = -hw + wallPad;
      const maxX = Math.min(-2.8, elevRect.minX - 0.5);
      const minZ = -hd + wallPad;
      const maxZ = -2.2;
      return {
        minX,
        maxX: Math.max(minX + 4.4, maxX),
        minZ,
        maxZ,
        doorWall: 'E',
        cx: (minX + Math.max(minX + 4.4, maxX)) * 0.5,
        cz: (minZ + maxZ) * 0.5,
      };
    }
    case 'SW': {
      const minX = -hw + wallPad;
      const maxX = -2.8;
      const minZ = 2.4;
      const maxZ = hd - 3.6;
      return {
        minX,
        maxX,
        minZ,
        maxZ: Math.max(minZ + 4.4, maxZ),
        doorWall: 'E',
        cx: (minX + maxX) * 0.5,
        cz: (minZ + Math.max(minZ + 4.4, maxZ)) * 0.5,
      };
    }
    case 'NE': {
      const minX = Math.max(2.8, stairRect.maxX + 0.6);
      const maxX = hw - wallPad;
      const minZ = -hd + wallPad;
      const maxZ = -2.2;
      // If building is narrower, place NE north of stairwell
      if (maxX - minX < 4.2) {
        const altMinX = 2.8;
        const altMaxX = hw - wallPad;
        const altMinZ = -hd + wallPad;
        const altMaxZ = Math.min(-3.8, stairRect.minZ - 0.6);
        return {
          minX: altMinX,
          maxX: altMaxX,
          minZ: altMinZ,
          maxZ: Math.max(altMinZ + 4.2, altMaxZ),
          doorWall: 'W',
          cx: (altMinX + altMaxX) * 0.5,
          cz: (altMinZ + Math.max(altMinZ + 4.2, altMaxZ)) * 0.5,
        };
      }
      return {
        minX,
        maxX,
        minZ,
        maxZ,
        doorWall: 'S',
        cx: (minX + maxX) * 0.5,
        cz: (minZ + maxZ) * 0.5,
      };
    }
    case 'SE': {
      const minX = 2.8;
      const maxX = hw - wallPad;
      const minZ = Math.max(3.6, stairRect.maxZ + 0.6);
      const maxZ = hd - 3.6;
      return {
        minX,
        maxX,
        minZ,
        maxZ: Math.max(minZ + 4.2, maxZ),
        doorWall: 'W',
        cx: (minX + maxX) * 0.5,
        cz: (minZ + Math.max(minZ + 4.2, maxZ)) * 0.5,
      };
    }
    case 'WEST_WING': {
      const minX = -hw + wallPad;
      const maxX = -6.8;
      const minZ = -hd + wallPad;
      const maxZ = hd - 3.8;
      return {
        minX,
        maxX: Math.max(minX + 4.6, maxX),
        minZ,
        maxZ,
        doorWall: 'E',
        cx: (minX + Math.max(minX + 4.6, maxX)) * 0.5,
        cz: (minZ + maxZ) * 0.5,
      };
    }
    case 'EAST_WING': {
      const minX = Math.max(7.0, stairRect.maxX + 0.6);
      const maxX = hw - wallPad;
      const minZ = -hd + wallPad;
      const maxZ = hd - 3.8;
      return {
        minX,
        maxX: Math.max(minX + 4.6, maxX),
        minZ,
        maxZ,
        doorWall: 'W',
        cx: (minX + Math.max(minX + 4.6, maxX)) * 0.5,
        cz: (minZ + maxZ) * 0.5,
      };
    }
    case 'NORTH_HALL': {
      const minX = -hw + wallPad;
      const maxX = hw - wallPad;
      const minZ = -hd + wallPad;
      const maxZ = -4.2;
      return {
        minX,
        maxX,
        minZ,
        maxZ,
        doorWall: 'S',
        cx: 0,
        cz: (minZ + maxZ) * 0.5,
      };
    }
    case 'CORE':
    default: {
      const minX = -2.4;
      const maxX = 2.4;
      const minZ = -hd + wallPad;
      const maxZ = -4.2;
      return {
        minX,
        maxX,
        minZ,
        maxZ,
        doorWall: 'S',
        cx: 0,
        cz: (minZ + maxZ) * 0.5,
      };
    }
  }
}

function buildLandmark(cfg: LandmarkBlueprintConfig): LandmarkDefinition {
  const sortedSeeds = [...cfg.floors].sort(
    (a, b) => FLOOR_ORDER.indexOf(a.id) - FLOOR_ORDER.indexOf(b.id)
  );
  const f1Idx = sortedSeeds.findIndex((f) => f.id === 'F1');
  const baseIdx = f1Idx >= 0 ? f1Idx : 0;

  let lowestFloorY = 0;
  let runningY = 0.24;
  // Compute F1 upward
  const yById = new Map<LandmarkFloorId, { y: number; h: number }>();
  for (let i = baseIdx; i < sortedSeeds.length; i++) {
    const f = sortedSeeds[i];
    const h = f.ceilingH ?? 3.8;
    yById.set(f.id, { y: runningY, h });
    runningY += h;
  }
  // Compute basements downward from F1
  runningY = 0.24;
  for (let i = baseIdx - 1; i >= 0; i--) {
    const f = sortedSeeds[i];
    const h = f.ceilingH ?? 3.8;
    runningY -= h;
    yById.set(f.id, { y: runningY, h });
    lowestFloorY = Math.min(lowestFloorY, runningY);
  }

  // Standardized aligned vertical circulation cores (never overlap F1 south entrance X in [-2.6..+2.6], Z near +hd)
  const stairRect: LocalRect = { minX: 2.9, maxX: 6.5, minZ: -3.2, maxZ: 3.2 };
  const elevRect: LocalRect = { minX: -6.3, maxX: -3.1, minZ: -1.5, maxZ: 1.5 };

  const floors: LandmarkFloorSpec[] = [];
  const interactables: LandmarkInteractableSpec[] = [];
  const roomCenters = new Map<string, { floor: LandmarkFloorId; cx: number; cz: number; roomId: string }>();

  let secretRoomId: string | undefined;

  for (let i = 0; i < sortedSeeds.length; i++) {
    const seed = sortedSeeds[i];
    const metrics = yById.get(seed.id)!;
    const hw = seed.halfW ?? cfg.halfW;
    const hd = seed.halfD ?? cfg.halfD;
    const hasAbove = i < sortedSeeds.length - 1;
    const hasBelow = i > 0;
    const stairUpRect = hasAbove ? { ...stairRect } : undefined;
    const stairDownRect = hasBelow ? { ...stairRect } : undefined;

    const rooms: LandmarkRoomSpec[] = [];
    for (const r of seed.rooms) {
      const box = computeQuadrantBounds(r.quadrant, hw, hd, stairRect, elevRect);
      const roomId = `${cfg.id}_${seed.id}_${r.key}`;
      rooms.push({
        id: roomId,
        name: r.name,
        floor: seed.id,
        minX: box.minX,
        maxX: box.maxX,
        minZ: box.minZ,
        maxZ: box.maxZ,
        kind: r.kind,
        doorWall: box.doorWall,
        requiresKeycardId: r.requiresKeycardId,
        requiresKeycardLabel: r.requiresKeycardLabel,
        isSecret: r.isSecret,
        hazard: r.hazard,
      });
      if (r.isSecret) secretRoomId = roomId;

      roomCenters.set(`${seed.id}:${r.key}`, {
        floor: seed.id,
        cx: box.cx,
        cz: box.cz,
        roomId,
      });

      // Door interactable if locked or secret (standard open/close doors handled on every room entry)
      if (r.requiresKeycardId || r.isSecret) {
        const doorX =
          box.doorWall === 'E' ? box.maxX : box.doorWall === 'W' ? box.minX : (box.minX + box.maxX) * 0.5;
        const doorZ =
          box.doorWall === 'S' ? box.maxZ : box.doorWall === 'N' ? box.minZ : (box.minZ + box.maxZ) * 0.5;
        interactables.push({
          id: `${roomId}_door`,
          kind: r.isSecret ? 'secret_door' : 'locked_door',
          label: r.isSecret ? `Hidden Panel (${r.name})` : `${r.name} Security Door`,
          floor: seed.id,
          localX: doorX,
          localZ: doorZ,
          roomId,
          requiredKeycardId: r.requiresKeycardId,
          requiredKeycardLabel: r.requiresKeycardLabel,
          objectiveTag: r.isSecret ? 'find_secret' : 'unlock_zone',
        });
      }

      // Primary room equipment / container interactable
      const ix = r.interactable;
      interactables.push({
        id: `${roomId}_int1`,
        kind: ix.kind,
        label: ix.label,
        floor: seed.id,
        localX: box.cx - 0.85,
        localZ: box.cz - 0.45,
        roomId,
        requiresPower: ix.requiresPower,
        keycardRewardId: ix.keycardReward?.id,
        keycardRewardLabel: ix.keycardReward?.label,
        lootTable: ix.lootTable,
        documentTitle: ix.docTitle,
        documentBody: ix.docBody,
        objectiveTag:
          ix.kind === 'generator' || ix.kind === 'electrical_panel'
            ? 'restore_power'
            : ix.kind === 'document'
              ? 'collect_intel'
              : ix.kind === 'water_pump' || ix.kind === 'industrial_machine' || ix.kind === 'lab_equipment' || ix.kind === 'telescope' || ix.kind === 'radio'
                ? 'activate_system'
                : undefined,
      });

      if (r.secondInteractable) {
        const ix2 = r.secondInteractable;
        interactables.push({
          id: `${roomId}_int2`,
          kind: ix2.kind,
          label: ix2.label,
          floor: seed.id,
          localX: box.cx + 0.9,
          localZ: box.cz + 0.55,
          roomId,
          requiresPower: ix2.requiresPower,
          keycardRewardId: ix2.keycardReward?.id,
          keycardRewardLabel: ix2.keycardReward?.label,
          lootTable: ix2.lootTable,
          documentTitle: ix2.docTitle,
          documentBody: ix2.docBody,
          objectiveTag: ix2.kind === 'document' ? 'collect_intel' : undefined,
        });
      }
    }

    // Add interactive elevator call panel on every floor served by elevator
    interactables.push({
      id: `${cfg.id}_${seed.id}_elev_panel`,
      kind: 'elevator',
      label: `${seed.label} Elevator Call Panel`,
      floor: seed.id,
      localX: elevRect.maxX + 0.65,
      localZ: (elevRect.minZ + elevRect.maxZ) * 0.5,
      roomId: `${cfg.id}_${seed.id}_corridor`,
      requiresPower: cfg.requiresPowerForElevator,
      requiredKeycardId: seed.lockedKeycard?.id,
      requiredKeycardLabel: seed.lockedKeycard?.label,
    });

    floors.push({
      id: seed.id,
      index: FLOOR_ORDER.indexOf(seed.id) - baseIdx,
      label: seed.label,
      floorY: metrics.y,
      ceilingH: metrics.h,
      halfW: hw,
      halfD: hd,
      isBasement: seed.id === 'B1' || seed.id === 'B2',
      isRoof: seed.isRoof,
      stairUpRect,
      stairDownRect,
      stairDir: 'N',
      elevatorRect: { ...elevRect },
      lockedByDefault: Boolean(seed.lockedKeycard),
      requiredKeycardId: seed.lockedKeycard?.id,
      powerDependent: seed.powerDependent,
      rooms,
    });
  }

  // F1 Reception Security Terminal (always right inside F1 South lobby corridor)
  interactables.push({
    id: `${cfg.id}_F1_main_terminal`,
    kind: 'terminal',
    label: `${cfg.shortName} Facility Operations Terminal`,
    floor: 'F1',
    localX: -1.8,
    localZ: cfg.halfD - 2.3,
    roomId: `${cfg.id}_F1_lobby`,
    requiresPower: false,
  });

  // Security & Alarm Console on F1
  interactables.push({
    id: `${cfg.id}_F1_security_panel`,
    kind: 'security_panel',
    label: `${cfg.shortName} Security & Alarm Relay`,
    floor: 'F1',
    localX: 1.8,
    localZ: cfg.halfD - 2.3,
    roomId: `${cfg.id}_F1_lobby`,
    requiresPower: false,
    objectiveTag: 'activate_system',
  });

  // Populate NPCs in safe room centers
  const npcs: LandmarkNpcSpec[] = cfg.npcs.map((n, idx) => {
    const rc = roomCenters.get(`${n.floor}:${n.roomKey}`);
    return {
      id: `${cfg.id}_npc_${idx + 1}`,
      name: n.name,
      role: n.role,
      floor: n.floor,
      localX: rc ? rc.cx + 0.55 : 0,
      localZ: rc ? rc.cz - 0.65 : cfg.halfD - 4.0,
      roomId: rc?.roomId ?? `${cfg.id}_F1_lobby`,
      shirtColor: n.shirtColor,
      pantsColor: n.pantsColor,
      dialogue: n.dialogue,
      rescuable: n.rescuable ?? true,
      rescueRewardItems: n.rewardItems ?? [
        { itemId: 'canned_beans', count: 2 },
        { itemId: 'clean_water', count: 2 },
        { itemId: 'medkit', count: 1 },
      ],
      giftKeycardId: n.giftKeycard ? cfg.keycardId : undefined,
      giftKeycardLabel: n.giftKeycard ? cfg.keycardLabel : undefined,
    };
  });

  // Populate infected inside specified rooms & exterior grounds (strictly clear of walls)
  const infected: LandmarkInfectedSpec[] = cfg.infected.map((inf, idx) => {
    const rc = inf.roomKey ? roomCenters.get(`${inf.floor}:${inf.roomKey}`) : undefined;
    const localX = inf.isOutdoor
      ? (inf.offsetX ?? (idx % 2 === 0 ? -cfg.halfW - 6 : cfg.halfW + 6))
      : rc
        ? rc.cx - 0.45
        : 0;
    const localZ = inf.isOutdoor ? (inf.offsetZ ?? cfg.halfD + 7) : rc ? rc.cz + 0.55 : 0;
    return {
      id: `${cfg.id}_inf_${idx + 1}`,
      type: inf.type,
      floor: inf.isOutdoor ? 'F1' : inf.floor,
      localX,
      localZ,
      zoneId: inf.isOutdoor ? `${cfg.id}_zone_perimeter` : (rc?.roomId ?? `${cfg.id}_zone_core`),
      isOutdoor: inf.isOutdoor,
    };
  });

  const objectives: LandmarkObjectiveSpec[] = [
    {
      id: `${cfg.id}_obj_discover`,
      title: `Scout ${cfg.shortName}`,
      description: `Locate and enter ${cfg.name}.`,
      kind: 'discover',
      targetCount: 1,
    },
    {
      id: `${cfg.id}_obj_power`,
      title: 'Restore Backup Power',
      description: `Locate and activate the generator/electrical panel inside ${cfg.shortName}.`,
      kind: 'restore_power',
      targetCount: 1,
    },
    {
      id: `${cfg.id}_obj_clear`,
      title: 'Neutralize Infected Presence',
      description: `Eliminate infected threats within ${cfg.shortName} grounds.`,
      kind: 'clear_infected',
      targetCount: Math.max(1, infected.length),
    },
  ];

  if (npcs.some((n) => n.rescuable)) {
    objectives.push({
      id: `${cfg.id}_obj_rescue`,
      title: 'Assist & Evacuate Personnel',
      description: `Locate trapped survivors/staff inside ${cfg.shortName}.`,
      kind: 'rescue_npc',
      targetCount: npcs.filter((n) => n.rescuable).length,
    });
  }

  if (secretRoomId) {
    objectives.push({
      id: `${cfg.id}_obj_secret`,
      title: 'Uncover Hidden Compartment',
      description: `Find the secret access room inside ${cfg.shortName}.`,
      kind: 'find_secret',
      targetCount: 1,
    });
  }

  if (cfg.extraObjective) {
    objectives.push({
      id: `${cfg.id}_obj_special`,
      title: cfg.extraObjective.title,
      description: cfg.extraObjective.description,
      kind: cfg.extraObjective.kind,
      targetCount: cfg.extraObjective.targetCount,
    });
  }

  const basementDepth = lowestFloorY < 0 ? Math.abs(lowestFloorY) + 0.5 : 0;

  return {
    index: cfg.index,
    id: cfg.id,
    name: cfg.name,
    shortName: cfg.shortName,
    category: cfg.category,
    exteriorStyle: cfg.exteriorStyle,
    worldX: cfg.worldX,
    worldZ: cfg.worldZ,
    padElevation: cfg.padElevation,
    padRadius: cfg.padRadius,
    footprintHalfW: cfg.halfW,
    footprintHalfD: cfg.halfD,
    basementDepth,
    approachSide: cfg.approachSide,
    primaryColor: cfg.primaryColor,
    accentColor: cfg.accentColor,
    hazard: cfg.hazard,
    hasPowerGridLink: cfg.hasPowerGridLink,
    hasWaterPlantLink: cfg.hasWaterPlantLink,
    hasHarborBasin: cfg.hasHarborBasin,
    hasRunway: cfg.hasRunway,
    hasHelipad: cfg.hasHelipad,
    hasDome: cfg.hasDome,
    isSubterraneanHub: cfg.isSubterraneanHub,
    requiresPowerForElevator: cfg.requiresPowerForElevator,
    description: cfg.description,
    floors,
    interactables,
    npcs,
    infected,
    objectives,
  };
}

// ============================================================================
// ALL 38 EXPLORABLE STRUCTURES (Slots #1 .. #38)
// Carefully spaced outside all protected zones, railway corridor/stations, and highways.
// ============================================================================
const BLUEPRINTS: LandmarkBlueprintConfig[] = [
  // 1. International Airport
  {
    index: 1,
    id: 'international_airport',
    name: 'International Airport',
    shortName: 'Intl. Airport',
    category: 'transport',
    exteriorStyle: 'airport',
    worldX: -460,
    worldZ: -480,
    padElevation: 6.5,
    padRadius: 56,
    halfW: 16,
    halfD: 13,
    approachSide: 'S',
    primaryColor: 0xdbe4ee,
    accentColor: 0x0284c7,
    hazard: 'none',
    requiresPowerForElevator: true,
    hasRunway: true,
    hasHelipad: true,
    description: 'Two-concourse regional terminal with baggage basement, customs hall, runway apron, and multi-tier ATC tower.',
    keycardId: 'key_airport_atc',
    keycardLabel: 'ATC Clearance Keycard',
    floors: [
      {
        id: 'B1',
        label: 'B1 Baggage & Turbine Vault',
        rooms: [
          {
            key: 'baggage',
            name: 'Automated Baggage Carousel',
            kind: 'warehouse_bay',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'container',
              label: 'Unclaimed Crew Trunk',
              lootTable: [{ itemId: 'canned_beans', count: 3 }, { itemId: 'clean_water', count: 2 }, { itemId: 'flashlight_battery', count: 2 }],
            },
          },
          {
            key: 'sub_power',
            name: 'Terminal Auxiliary Generator Bay',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Airport Turbine Generator' },
          },
          {
            key: 'smuggler_cache',
            name: 'Sealed Customs Contraband Vault',
            kind: 'secret_vault',
            quadrant: 'SE',
            isSecret: true,
            interactable: {
              kind: 'safe',
              label: 'Confiscated Flight Safe',
              lootTable: [{ itemId: 'pulse_crossbow', count: 1 }, { itemId: 'crossbow_bolts', count: 20 }, { itemId: 'medkit', count: 2 }],
            },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Check-In & Concourse',
        rooms: [
          {
            key: 'checkin',
            name: 'International Check-In Desk',
            kind: 'lobby',
            quadrant: 'SW',
            interactable: {
              kind: 'document',
              label: 'Grounded Flight Manifest #402',
              docTitle: 'Flight Manifest 402 — Ground Stop Order',
              docBody: 'All civilian departures suspended at 04:15 UTC under Federal Emergency Directive 9. ATC frequency locked to backup transponder.',
            },
          },
          {
            key: 'customs',
            name: 'Customs & Security Screening',
            kind: 'security',
            quadrant: 'NW',
            interactable: {
              kind: 'locker',
              label: 'TSA Duty Locker',
              keycardReward: { id: 'key_airport_atc', label: 'ATC Clearance Keycard' },
              lootTable: [{ itemId: 'stun_baton', count: 1 }, { itemId: 'electronic_parts', count: 4 }],
            },
          },
          {
            key: 'duty_free',
            name: 'Duty-Free Concourse Shops',
            kind: 'retail',
            quadrant: 'SE',
            interactable: {
              kind: 'container',
              label: 'Concourse Supply Case',
              lootTable: [{ itemId: 'energy_bar', count: 4 }, { itemId: 'bandage', count: 3 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Departure Lounge & Ops',
        rooms: [
          {
            key: 'vip_lounge',
            name: 'Skyline Departure Lounge',
            kind: 'suite',
            quadrant: 'SW',
            interactable: {
              kind: 'medical_equipment',
              label: 'Gate First-Aid Defibrillator Station',
              requiresPower: true,
            },
          },
          {
            key: 'flight_ops',
            name: 'Flight Dispatch & Radar Ops',
            kind: 'comms',
            quadrant: 'NW',
            interactable: { kind: 'radio', label: 'VHF Approach Transceiver', requiresPower: true },
          },
        ],
      },
      {
        id: 'F3',
        label: 'F3 Air Traffic Control Cab',
        lockedKeycard: { id: 'key_airport_atc', label: 'ATC Clearance Keycard' },
        powerDependent: true,
        rooms: [
          {
            key: 'atc_cab',
            name: 'ATC Radar & Tower Cab',
            kind: 'atc_cab',
            quadrant: 'NORTH_HALL',
            requiresKeycardId: 'key_airport_atc',
            requiresKeycardLabel: 'ATC Clearance Keycard',
            interactable: {
              kind: 'terminal',
              label: 'Runway ILS Beacon Console',
              requiresPower: true,
              docTitle: 'ATC Evacuation Log',
              docBody: 'Last Medevac C-130 cleared Runway 27L heading toward coastal naval base. Emergency beacon array operational once terminal turbine runs.',
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Capt. Elena Vance',
        role: 'Chief Flight Dispatcher',
        floor: 'F2',
        roomKey: 'flight_ops',
        shirtColor: 0x1e3a8a,
        pantsColor: 0x0f172a,
        dialogue: [
          'The runway lights dropped when the grid surged. Restore the B1 turbine generator and grab the ATC card from Customs downstairs!',
        ],
        giftKeycard: false,
      },
      {
        name: 'Marcus Patel',
        role: 'Stranded Medevac Pilot',
        floor: 'F1',
        roomKey: 'checkin',
        shirtColor: 0x334155,
        pantsColor: 0x1e293b,
        dialogue: ['Keep clear of Baggage B1—two cargo runners broke through the belt chute.'],
        rescuable: true,
      },
    ],
    infected: [
      { type: 'runner', floor: 'B1', roomKey: 'baggage' },
      { type: 'walker', floor: 'F1', roomKey: 'duty_free' },
      { type: 'stalker', floor: 'F2', roomKey: 'vip_lounge' },
      { type: 'walker', floor: 'F1', isOutdoor: true, offsetX: -14, offsetZ: 18 },
    ],
  },

  // 2. International Seaport
  {
    index: 2,
    id: 'international_seaport',
    name: 'International Seaport',
    shortName: 'Intl. Seaport',
    category: 'transport',
    exteriorStyle: 'seaport',
    worldX: -520,
    worldZ: 620,
    padElevation: 2.5,
    padRadius: 56,
    halfW: 15,
    halfD: 12,
    approachSide: 'N',
    primaryColor: 0x3b6982,
    accentColor: 0xea580c,
    hazard: 'none',
    requiresPowerForElevator: true,
    hasHarborBasin: true,
    description: 'Deep-water container quay with gantry crane, moored freighter hull, port customs terminal, and harbormaster bridge.',
    keycardId: 'key_seaport_manifest',
    keycardLabel: 'Harbormaster Master Key',
    floors: [
      {
        id: 'F1',
        label: 'F1 Port Customs & Quay Warehouse',
        rooms: [
          {
            key: 'customs_hall',
            name: 'Maritime Customs Lobby',
            kind: 'lobby',
            quadrant: 'SW',
            interactable: {
              kind: 'document',
              label: 'Cargo Vessel Logbook',
              docTitle: 'MV Horizon Manifest',
              docBody: 'Container #44-B holds sealed naval generator parts and medical filtration units awaiting inland convoy transfer.',
            },
          },
          {
            key: 'bonded_vault',
            name: 'Bonded Cargo Vault',
            kind: 'warehouse_bay',
            quadrant: 'NW',
            interactable: {
              kind: 'container',
              label: 'Relief Container Crate',
              keycardReward: { id: 'key_seaport_manifest', label: 'Harbormaster Master Key' },
              lootTable: [{ itemId: 'metal_scrap', count: 10 }, { itemId: 'clean_water', count: 4 }, { itemId: 'canned_beans', count: 4 }],
            },
          },
          {
            key: 'shore_power',
            name: 'Quayside Shore-Power House',
            kind: 'utility',
            quadrant: 'SE',
            interactable: { kind: 'generator', label: 'Marine Diesel Generator' },
          },
          {
            key: 'smuggle_tunnel',
            name: 'Hidden Dockside Locker',
            kind: 'secret_vault',
            quadrant: 'NE',
            isSecret: true,
            interactable: {
              kind: 'safe',
              label: 'Harbor Smuggler Safe',
              lootTable: [{ itemId: 'pipe_bomb', count: 2 }, { itemId: 'electronic_parts', count: 6 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Harbormaster Bridge & Coast Guard',
        rooms: [
          {
            key: 'coast_comms',
            name: 'Coast Guard VHF Radio Desk',
            kind: 'comms',
            quadrant: 'NW',
            interactable: { kind: 'radio', label: 'Maritime Distress Relay', requiresPower: true },
          },
          {
            key: 'harbor_bridge',
            name: 'Harbormaster Operations Office',
            kind: 'office',
            quadrant: 'SW',
            requiresKeycardId: 'key_seaport_manifest',
            requiresKeycardLabel: 'Harbormaster Master Key',
            interactable: {
              kind: 'industrial_machine',
              label: 'Gantry Crane Power Winch',
              requiresPower: true,
            },
          },
        ],
      },
      {
        id: 'F3',
        label: 'F3 Harbor Beacon Deck',
        isRoof: true,
        rooms: [
          {
            key: 'beacon_deck',
            name: 'Port Radar & Signal Deck',
            kind: 'roof_deck',
            quadrant: 'CORE',
            interactable: { kind: 'electrical_panel', label: 'Harbor Lighthouse Beacon Switch' },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Harbormaster Mateo Cruz',
        role: 'Port Authority Chief',
        floor: 'F1',
        roomKey: 'customs_hall',
        shirtColor: 0x0f766e,
        pantsColor: 0x1f2937,
        dialogue: ['The gantry crane is dead until someone fires up the shore-power diesel in the SE bay.'],
      },
    ],
    infected: [
      { type: 'walker', floor: 'F1', roomKey: 'bonded_vault' },
      { type: 'brute', floor: 'F1', isOutdoor: true, offsetX: 12, offsetZ: 18 },
      { type: 'spitter', floor: 'F2', roomKey: 'coast_comms' },
    ],
  },

  // 3. International Bus Terminal
  {
    index: 3,
    id: 'international_bus_terminal',
    name: 'International Bus Terminal',
    shortName: 'Bus Terminal',
    category: 'transport',
    exteriorStyle: 'bus_terminal',
    worldX: -320,
    worldZ: -340,
    padElevation: 6.5,
    padRadius: 44,
    halfW: 14,
    halfD: 11,
    approachSide: 'S',
    primaryColor: 0x9c8b75,
    accentColor: 0xd97706,
    hazard: 'none',
    requiresPowerForElevator: false,
    description: 'Regional coach hub with covered boarding bays, underground diesel servicing pit, ticket hall, and dispatch loft.',
    keycardId: 'key_transit_dispatch',
    keycardLabel: 'Transit Dispatch Key',
    floors: [
      {
        id: 'B1',
        label: 'B1 Service Pit & Boiler Room',
        rooms: [
          {
            key: 'boiler',
            name: 'Coach Maintenance & Generator Pit',
            kind: 'garage',
            quadrant: 'NW',
            interactable: { kind: 'generator', label: 'Terminal Backup Generator' },
          },
          {
            key: 'lost_found',
            name: 'Unclaimed Baggage Cage',
            kind: 'storage',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Passenger Storage Locker',
              lootTable: [{ itemId: 'cloth_fabric', count: 6 }, { itemId: 'energy_bar', count: 3 }, { itemId: 'thermal_coat', count: 1 }],
            },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Ticketing & Boarding Hall',
        rooms: [
          {
            key: 'ticketing',
            name: 'Main Ticket Counters',
            kind: 'lobby',
            quadrant: 'SW',
            interactable: {
              kind: 'document',
              label: 'Final Evacuation Coach Schedule',
              docTitle: 'Route 77 Emergency Coach Bulletin',
              docBody: 'Coaches 12 and 14 departed for National Evacuation Centre. Driver keys secured in Gatehouse Locker.',
            },
          },
          {
            key: 'diner',
            name: 'Terminal Express Diner',
            kind: 'cafeteria',
            quadrant: 'SE',
            interactable: {
              kind: 'container',
              label: 'Pantry Refrigerator',
              lootTable: [{ itemId: 'canned_beans', count: 4 }, { itemId: 'clean_water', count: 3 }],
            },
          },
          {
            key: 'security_kiosk',
            name: 'Station Master Booth',
            kind: 'security',
            quadrant: 'NW',
            interactable: {
              kind: 'locker',
              label: 'Key Rack Cabinet',
              keycardReward: { id: 'key_transit_dispatch', label: 'Transit Dispatch Key' },
              lootTable: [{ itemId: 'flashlight_battery', count: 2 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Transit Control & Dorms',
        rooms: [
          {
            key: 'dispatch',
            name: 'Regional Route Dispatch Room',
            kind: 'comms',
            quadrant: 'NW',
            requiresKeycardId: 'key_transit_dispatch',
            requiresKeycardLabel: 'Transit Dispatch Key',
            interactable: { kind: 'radio', label: 'Fleet Shortwave Console', requiresPower: true },
          },
          {
            key: 'driver_dorm',
            name: 'Night-Shift Driver Dormitory',
            kind: 'dormitory',
            quadrant: 'SE',
            interactable: {
              kind: 'medical_equipment',
              label: 'First Aid Wall Cabinet',
            },
          },
          {
            key: 'secret_office',
            name: 'Auditor Hidden Crawlspace',
            kind: 'secret_vault',
            quadrant: 'NE',
            isSecret: true,
            interactable: {
              kind: 'safe',
              label: 'Farebox Vault',
              lootTable: [{ itemId: 'electronic_parts', count: 6 }, { itemId: 'nails_bolts', count: 14 }],
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Devon Brooks',
        role: 'Coach Mechanic',
        floor: 'F1',
        roomKey: 'diner',
        shirtColor: 0x92400e,
        pantsColor: 0x1e293b,
        dialogue: ['The service pit generator downstairs just needs flipping on. Watch the dark corner by the lockers!'],
      },
    ],
    infected: [
      { type: 'walker', floor: 'B1', roomKey: 'lost_found' },
      { type: 'runner', floor: 'F1', isOutdoor: true, offsetX: 11, offsetZ: 14 },
    ],
  },

  // 4. Government Secretariat
  {
    index: 4,
    id: 'government_secretariat',
    name: 'Government Secretariat',
    shortName: 'Govt. Secretariat',
    category: 'civic',
    exteriorStyle: 'secretariat',
    worldX: 480,
    worldZ: -420,
    padElevation: 6.5,
    padRadius: 50,
    halfW: 15,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0xd6d3cc,
    accentColor: 0xb45309,
    hazard: 'none',
    requiresPowerForElevator: true,
    hasHelipad: false,
    hasDome: true,
    description: 'Neoclassical marble capitol complex with column portico, ministerial offices, press hall, and continuity-of-government vault.',
    keycardId: 'key_cabinet_clearance',
    keycardLabel: 'Cabinet Clearance Badge',
    floors: [
      {
        id: 'B1',
        label: 'B1 Classified Vault & Records',
        rooms: [
          {
            key: 'records_archive',
            name: 'National Continuity Archive',
            kind: 'library',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'document',
              label: 'Directive 14 Contingency Folder',
              docTitle: 'Continuity of Government Protocol',
              docBody: 'All ministries directed to coordinate with NEOC and Underground Military Bunker via encrypted UHF satellite uplinks.',
            },
          },
          {
            key: 'secret_cabinet_vault',
            name: 'Hidden Cabinet Continuity Safe',
            kind: 'secret_vault',
            quadrant: 'SE',
            isSecret: true,
            interactable: {
              kind: 'safe',
              label: 'Executive Reserve Armory Safe',
              lootTable: [{ itemId: 'scrap_armor_vest', count: 1 }, { itemId: 'medkit', count: 2 }, { itemId: 'electronic_parts', count: 8 }],
            },
          },
          {
            key: 'boiler_plant',
            name: 'Sub-Basement Backup Generator',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Capitol Cogeneration Unit' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Marble Rotunda & Press Hall',
        rooms: [
          {
            key: 'press_hall',
            name: 'National Press Briefing Auditorium',
            kind: 'auditorium',
            quadrant: 'SW',
            interactable: {
              kind: 'radio',
              label: 'State Emergency Podium Mic',
              requiresPower: true,
            },
          },
          {
            key: 'guard_desk',
            name: 'Secretariat Security Post',
            kind: 'security',
            quadrant: 'NW',
            interactable: {
              kind: 'locker',
              label: 'Security Clearance Safe',
              keycardReward: { id: 'key_cabinet_clearance', label: 'Cabinet Clearance Badge' },
              lootTable: [{ itemId: 'stun_baton', count: 1 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Ministerial Chambers',
        rooms: [
          {
            key: 'treasury',
            name: 'Ministry Logistics Wing',
            kind: 'office',
            quadrant: 'NW',
            interactable: {
              kind: 'container',
              label: 'Diplomatic Supply Case',
              lootTable: [{ itemId: 'clean_water', count: 3 }, { itemId: 'canned_beans', count: 3 }],
            },
          },
          {
            key: 'war_cabinet',
            name: 'Emergency Cabinet War Room',
            kind: 'bunker_war_room',
            quadrant: 'SE',
            requiresKeycardId: 'key_cabinet_clearance',
            requiresKeycardLabel: 'Cabinet Clearance Badge',
            interactable: {
              kind: 'document',
              label: 'Signed Evacuation Order',
              docTitle: 'Cabinet Resolution #09',
              docBody: 'Authorization granted to open all Regional Evacuation Centres, Quarantine Zones, and Underground Survival City shafts.',
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Undersecretary Claire Lin',
        role: 'Civil Preparedness Liaison',
        floor: 'F1',
        roomKey: 'press_hall',
        shirtColor: 0x312e81,
        pantsColor: 0x111827,
        dialogue: ['We stayed behind to archive the contingency logs. Security Post NW still holds the Cabinet Clearance Badge.'],
      },
    ],
    infected: [
      { type: 'walker', floor: 'B1', roomKey: 'records_archive' },
      { type: 'stalker', floor: 'F2', roomKey: 'treasury' },
    ],
  },

  // 5. National Emergency Operations Centre
  {
    index: 5,
    id: 'national_emergency_operations_centre',
    name: 'National Emergency Operations Centre',
    shortName: 'NEOC Command',
    category: 'civic',
    exteriorStyle: 'eoc',
    worldX: 420,
    worldZ: -240,
    padElevation: 6.5,
    padRadius: 48,
    halfW: 15,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0x64748b,
    accentColor: 0xf59e0b,
    hazard: 'none',
    requiresPowerForElevator: true,
    hasHelipad: true,
    description: 'Blast-hardened national crisis hub with situation war room, satellite dispatch, sub-basement servers, and rooftop helipad.',
    keycardId: 'key_neoc_director',
    keycardLabel: 'NEOC Situation Keycard',
    floors: [
      {
        id: 'B1',
        label: 'B1 Server Bunker & Diesel Vault',
        rooms: [
          {
            key: 'diesel_vault',
            name: 'Twin Turbine Generator Room',
            kind: 'utility',
            quadrant: 'NW',
            interactable: { kind: 'generator', label: 'NEOC Main Emergency Generator' },
          },
          {
            key: 'server_bunker',
            name: 'Crisis Telemetry Server Core',
            kind: 'server_room',
            quadrant: 'SW',
            interactable: {
              kind: 'terminal',
              label: 'National Mesh Telemetry Rack',
              requiresPower: true,
            },
          },
          {
            key: 'ration_store',
            name: 'FEMA Reserve Crate Room',
            kind: 'storage',
            quadrant: 'SE',
            interactable: {
              kind: 'container',
              label: 'Sealed Emergency Crate',
              lootTable: [{ itemId: 'canned_beans', count: 5 }, { itemId: 'medkit', count: 2 }, { itemId: 'antibiotic_shot', count: 1 }],
            },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Situation War Room',
        rooms: [
          {
            key: 'war_room',
            name: 'National Crisis Situation Hall',
            kind: 'bunker_war_room',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'document',
              label: 'Outbreak Sector Map Brief',
              docTitle: 'NEOC National Sitrep Day 4',
              docBody: 'Grid instability threatens Water Treatment Plant and Hospital backup power. Priority restoration needed across Sector Grid.',
            },
          },
          {
            key: 'logistics_desk',
            name: 'Field Logistics Coordination',
            kind: 'office',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Directorate Key Cabinet',
              keycardReward: { id: 'key_neoc_director', label: 'NEOC Situation Keycard' },
              lootTable: [{ itemId: 'electronic_parts', count: 5 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Satellite Uplink & Director Suite',
        rooms: [
          {
            key: 'uplink_hub',
            name: 'Satellite Comms & Radio Hub',
            kind: 'comms',
            quadrant: 'NW',
            interactable: { kind: 'radio', label: 'Multi-Agency Sat-Radio Array', requiresPower: true },
          },
          {
            key: 'director_vault',
            name: 'Hidden Contingency Cipher Room',
            kind: 'secret_vault',
            quadrant: 'NE',
            isSecret: true,
            requiresKeycardId: 'key_neoc_director',
            requiresKeycardLabel: 'NEOC Situation Keycard',
            interactable: {
              kind: 'safe',
              label: 'Encrypted Red-Phone Safe',
              lootTable: [{ itemId: 'gas_mask', count: 1 }, { itemId: 'charcoal_filter', count: 2 }],
            },
          },
        ],
      },
      {
        id: 'F3',
        label: 'Roof Helipad & Relay Deck',
        isRoof: true,
        rooms: [
          {
            key: 'helipad_deck',
            name: 'Helipad Approach Pad',
            kind: 'roof_deck',
            quadrant: 'CORE',
            interactable: { kind: 'electrical_panel', label: 'Helipad Approach Strobe Control' },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Director Priya Nair',
        role: 'NEOC Crisis Coordinator',
        floor: 'F1',
        roomKey: 'war_room',
        shirtColor: 0x0369a1,
        pantsColor: 0x1e293b,
        dialogue: ['Once you bring our B1 generator online, you can relay emergency beacons to every sector from F2.'],
      },
    ],
    infected: [
      { type: 'runner', floor: 'B1', roomKey: 'ration_store' },
      { type: 'screamer', floor: 'F1', isOutdoor: true, offsetX: -14, offsetZ: 15 },
    ],
  },

  // 6. Police Headquarters
  {
    index: 6,
    id: 'police_headquarters',
    name: 'Police Headquarters',
    shortName: 'Police HQ',
    category: 'civic',
    exteriorStyle: 'police_hq',
    worldX: -320,
    worldZ: 420,
    padElevation: 6.5,
    padRadius: 46,
    halfW: 15,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0x334155,
    accentColor: 0x2563eb,
    hazard: 'none',
    requiresPowerForElevator: true,
    hasHelipad: true,
    description: 'Metro precinct HQ featuring subterranean holding cells, forensics lab, SWAT armory, detective bureau, and helipad.',
    keycardId: 'key_police_armory',
    keycardLabel: 'SWAT Armory Keycard',
    floors: [
      {
        id: 'B1',
        label: 'B1 Holding Cells & Forensics',
        rooms: [
          {
            key: 'cells',
            name: 'Detention Cellblock',
            kind: 'cellblock',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'locker',
              label: 'Intake Evidence Cage',
              lootTable: [{ itemId: 'crossbow_bolts', count: 16 }, { itemId: 'bandage', count: 3 }],
            },
          },
          {
            key: 'forensics',
            name: 'Forensics & Toxicology Lab',
            kind: 'lab',
            quadrant: 'SE',
            interactable: {
              kind: 'lab_equipment',
              label: 'Bio-Trace Evidence Analyzer',
              requiresPower: true,
            },
          },
          {
            key: 'precinct_gen',
            name: 'Sub-Level Emergency Generator',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Precinct Backup Power Unit' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Booking Desk & Briefing',
        rooms: [
          {
            key: 'booking',
            name: 'Front Desk & Dispatch',
            kind: 'lobby',
            quadrant: 'SW',
            interactable: {
              kind: 'radio',
              label: 'Police Cruiser Dispatch Console',
              requiresPower: true,
            },
          },
          {
            key: 'records',
            name: 'Watch Commander Office',
            kind: 'office',
            quadrant: 'NW',
            interactable: {
              kind: 'locker',
              label: 'Watch Sergeant Key Locker',
              keycardReward: { id: 'key_police_armory', label: 'SWAT Armory Keycard' },
              lootTable: [{ itemId: 'flashlight_battery', count: 2 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Detective Bureau & SWAT Armory',
        rooms: [
          {
            key: 'swat_armory',
            name: 'Tactical SWAT Armory',
            kind: 'armory',
            quadrant: 'NW',
            requiresKeycardId: 'key_police_armory',
            requiresKeycardLabel: 'SWAT Armory Keycard',
            interactable: {
              kind: 'safe',
              label: 'Riot & Tactical Gear Rack',
              lootTable: [{ itemId: 'scrap_armor_vest', count: 1 }, { itemId: 'stun_baton', count: 1 }, { itemId: 'pipe_bomb', count: 2 }],
            },
          },
          {
            key: 'chief_secret',
            name: 'Hidden Internal Affairs Vault',
            kind: 'secret_vault',
            quadrant: 'NE',
            isSecret: true,
            interactable: {
              kind: 'document',
              label: 'Sealed Case File #88-X',
              docTitle: 'Operation Iron Gate Dossier',
              docBody: 'Reports confirm riots at Maximum-Security Prison coincided with power grid failure. Warden armed manual cellblock override.',
            },
          },
        ],
      },
      {
        id: 'F3',
        label: 'Roof Police Helipad',
        isRoof: true,
        rooms: [
          {
            key: 'roof_pad',
            name: 'Aviation Unit Pad',
            kind: 'roof_deck',
            quadrant: 'CORE',
            interactable: { kind: 'electrical_panel', label: 'Air Support Beacon' },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Sgt. Derek Kowalski',
        role: 'Precinct Desk Sergeant',
        floor: 'F1',
        roomKey: 'booking',
        shirtColor: 0x1e3a8a,
        pantsColor: 0x0f172a,
        dialogue: ['SWAT locked the Armory upstairs before retreating. Check the Watch Sergeant locker in NW office.'],
      },
    ],
    infected: [
      { type: 'walker', floor: 'B1', roomKey: 'cells' },
      { type: 'brute', floor: 'F1', isOutdoor: true, offsetX: 13, offsetZ: 15 },
      { type: 'runner', floor: 'F2', roomKey: 'swat_armory' },
    ],
  },

  // 7. Fire and Disaster Response Complex
  {
    index: 7,
    id: 'fire_disaster_complex',
    name: 'Fire and Disaster Response Complex',
    shortName: 'Fire & Rescue HQ',
    category: 'civic',
    exteriorStyle: 'fire_complex',
    worldX: -260,
    worldZ: -220,
    padElevation: 2.5,
    padRadius: 42,
    halfW: 14,
    halfD: 11,
    approachSide: 'S',
    primaryColor: 0x991b1b,
    accentColor: 0xfacc15,
    hazard: 'none',
    requiresPowerForElevator: false,
    description: '4-bay firehouse and training tower equipped with hazmat decontamination gear, bunkhouse, and rescue dispatch.',
    keycardId: 'key_fire_hazmat',
    keycardLabel: 'Hazmat Gear Locker Key',
    floors: [
      {
        id: 'F1',
        label: 'F1 Apparatus Engine Bay & Hazmat',
        rooms: [
          {
            key: 'engine_bay',
            name: 'Apparatus Engine Garage',
            kind: 'garage',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'container',
              label: 'Engine 4 Rescue Tool Chest',
              lootTable: [{ itemId: 'stone_axe', count: 1 }, { itemId: 'nails_bolts', count: 12 }, { itemId: 'metal_scrap', count: 8 }],
            },
          },
          {
            key: 'decon_bay',
            name: 'Hazmat Turnout & Pump Room',
            kind: 'utility',
            quadrant: 'SE',
            interactable: { kind: 'generator', label: 'Firehouse Foam Pump & Generator' },
            secondInteractable: {
              kind: 'locker',
              label: 'Hazmat Chief Locker',
              keycardReward: { id: 'key_fire_hazmat', label: 'Hazmat Gear Locker Key' },
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Dispatch & Firehouse Bunkhouse',
        rooms: [
          {
            key: 'bunkhouse',
            name: 'Firefighter Dormitory & Kitchen',
            kind: 'dormitory',
            quadrant: 'SW',
            interactable: {
              kind: 'container',
              label: 'Firehouse Mess Pantry',
              lootTable: [{ itemId: 'canned_beans', count: 4 }, { itemId: 'clean_water', count: 4 }],
            },
          },
          {
            key: 'hazmat_vault',
            name: 'CBRN Response Locker',
            kind: 'armory',
            quadrant: 'NW',
            requiresKeycardId: 'key_fire_hazmat',
            requiresKeycardLabel: 'Hazmat Gear Locker Key',
            interactable: {
              kind: 'safe',
              label: 'CBRN Respiratory Cache',
              lootTable: [{ itemId: 'gas_mask', count: 1 }, { itemId: 'charcoal_filter', count: 3 }, { itemId: 'medkit', count: 2 }],
            },
          },
          {
            key: 'dispatch_loft',
            name: '911 Emergency Dispatch Room',
            kind: 'comms',
            quadrant: 'NE',
            interactable: { kind: 'radio', label: 'Fireground Dispatch Console', requiresPower: true },
          },
        ],
      },
      {
        id: 'F3',
        label: 'F3 Hose & Training Tower Lookout',
        rooms: [
          {
            key: 'lookout_tower',
            name: 'Hose Tower Observation Deck',
            kind: 'roof_deck',
            quadrant: 'CORE',
            interactable: {
              kind: 'document',
              label: 'City Fire & Hazard Map',
              docTitle: 'Refinery & Quarantine Smoke Bearings',
              docBody: 'Heavy chemical haze spotted west toward Oil Refinery and southeast near Quarantine Zone. Wear CBRN filter masks when entering.',
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Battalion Chief Nora Singh',
        role: 'Disaster Response Lead',
        floor: 'F1',
        roomKey: 'engine_bay',
        shirtColor: 0xb91c1c,
        pantsColor: 0x1e293b,
        dialogue: ['Our CBRN locker upstairs holds spare respirator masks if you unlock it with the Hazmat Chief key!'],
      },
    ],
    infected: [
      { type: 'walker', floor: 'F1', roomKey: 'decon_bay' },
      { type: 'runner', floor: 'F2', roomKey: 'bunkhouse' },
    ],
  },

  // 8. Central Medical Hospital
  {
    index: 8,
    id: 'central_medical_hospital',
    name: 'Central Medical Hospital',
    shortName: 'Central Hospital',
    category: 'civic',
    exteriorStyle: 'hospital',
    worldX: 340,
    worldZ: -560,
    padElevation: 6.5,
    padRadius: 52,
    halfW: 16,
    halfD: 13,
    approachSide: 'S',
    primaryColor: 0xf1f5f9,
    accentColor: 0x0d9488,
    hazard: 'biohazard',
    requiresPowerForElevator: true,
    hasHelipad: true,
    description: 'Four-tier regional trauma hospital with ER triage, ICU surgical suite, sub-basement morgue, pharmacy vault, and medevac pad.',
    keycardId: 'key_hospital_pharmacy',
    keycardLabel: 'Chief Pharmacist Keycard',
    floors: [
      {
        id: 'B1',
        label: 'B1 Morgue, Generator & Pharmacy Vault',
        rooms: [
          {
            key: 'morgue',
            name: 'Pathology Morgue & Cold Drawers',
            kind: 'morgue',
            quadrant: 'NW',
            hazard: 'biohazard',
            interactable: {
              kind: 'document',
              label: 'Patient Zero Autopsy Chart',
              docTitle: 'Pathology Report #001',
              docBody: 'Cellular necrosis reverses within 180 seconds of exposure to meteorite aerosol. Quarantine isolation failed at 22:00.',
            },
          },
          {
            key: 'hosp_gen',
            name: 'Hospital Emergency Turbine',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Hospital Auxiliary Power Plant' },
          },
          {
            key: 'pharmacy',
            name: 'Controlled Pharmacy Vault',
            kind: 'medical',
            quadrant: 'SE',
            requiresKeycardId: 'key_hospital_pharmacy',
            requiresKeycardLabel: 'Chief Pharmacist Keycard',
            interactable: {
              kind: 'safe',
              label: 'Antiviral Cold-Storage Vault',
              lootTable: [{ itemId: 'antibiotic_shot', count: 4 }, { itemId: 'medkit', count: 4 }, { itemId: 'bandage', count: 6 }],
            },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 ER Triage & Radiology',
        rooms: [
          {
            key: 'er_triage',
            name: 'Emergency Triage & Trauma Bays',
            kind: 'medical',
            quadrant: 'WEST_WING',
            interactable: { kind: 'medical_equipment', label: 'ER Automated Triage Bed', requiresPower: true },
          },
          {
            key: 'nurse_station',
            name: 'Main Admitting & Nursing Station',
            kind: 'office',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Chief Nurse Desk Drawer',
              keycardReward: { id: 'key_hospital_pharmacy', label: 'Chief Pharmacist Keycard' },
              lootTable: [{ itemId: 'bandage', count: 4 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 ICU & Operating Theatres',
        rooms: [
          {
            key: 'icu_ward',
            name: 'Intensive Care Unit',
            kind: 'icu',
            quadrant: 'NW',
            interactable: { kind: 'medical_equipment', label: 'ICU Life-Support Console', requiresPower: true },
          },
          {
            key: 'operating_room',
            name: 'Surgical Operating Suite',
            kind: 'cleanroom',
            quadrant: 'SE',
            interactable: { kind: 'lab_equipment', label: 'Surgical Sterilization Cart', requiresPower: true },
          },
          {
            key: 'secret_isolation',
            name: 'Hidden Containment Ward Annex',
            kind: 'secret_vault',
            quadrant: 'NE',
            isSecret: true,
            interactable: {
              kind: 'safe',
              label: 'Classified Vaccine Prototype Case',
              lootTable: [{ itemId: 'antibiotic_shot', count: 3 }, { itemId: 'boss_core', count: 1 }],
            },
          },
        ],
      },
      {
        id: 'F3',
        label: 'F3 Rooftop Medevac Helipad',
        isRoof: true,
        rooms: [
          {
            key: 'medevac_pad',
            name: 'Hospital Medevac Helipad',
            kind: 'roof_deck',
            quadrant: 'CORE',
            interactable: { kind: 'radio', label: 'Medevac Air-Ground Beacon', requiresPower: true },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Dr. Aris Thorne',
        role: 'Trauma Surgeon',
        floor: 'F2',
        roomKey: 'icu_ward',
        shirtColor: 0x0f766e,
        pantsColor: 0x134e4a,
        dialogue: ['Two patients stabilized in ICU, but the ventilator grid needs our B1 generator running!'],
        rescuable: true,
      },
    ],
    infected: [
      { type: 'stalker', floor: 'B1', roomKey: 'morgue' },
      { type: 'spitter', floor: 'F1', roomKey: 'er_triage' },
      { type: 'runner', floor: 'F2', roomKey: 'operating_room' },
    ],
  },

  // 9. National Evacuation Centre
  {
    index: 9,
    id: 'national_evacuation_centre',
    name: 'National Evacuation Centre',
    shortName: 'Evac Centre',
    category: 'shelter',
    exteriorStyle: 'evacuation_centre',
    worldX: 560,
    worldZ: 480,
    padElevation: 2.5,
    padRadius: 48,
    halfW: 15,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0x6b7280,
    accentColor: 0x16a34a,
    hazard: 'none',
    requiresPowerForElevator: false,
    description: 'High-capacity civilian relief dome with medical intake, bunk hall, mess kitchen, and relief logistics mezzanine.',
    keycardId: 'key_evac_supply',
    keycardLabel: 'Relief Quartermaster Key',
    floors: [
      {
        id: 'F1',
        label: 'F1 Intake Dome & Triage Hall',
        rooms: [
          {
            key: 'dorm_hall',
            name: 'Civilian Cot Dormitory Hall',
            kind: 'dormitory',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'container',
              label: 'Red Cross Relief Pallet',
              lootTable: [{ itemId: 'canned_beans', count: 5 }, { itemId: 'clean_water', count: 5 }, { itemId: 'thermal_coat', count: 1 }],
            },
          },
          {
            key: 'kitchen',
            name: 'Field Soup Kitchen & Water Station',
            kind: 'cafeteria',
            quadrant: 'SE',
            interactable: { kind: 'water_pump', label: 'Portable UV Water Tank', requiresPower: true },
          },
          {
            key: 'evac_gen',
            name: 'Relief Generator Trailer Room',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Evacuation Power Skid' },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Registry & Relief Supply Loft',
        rooms: [
          {
            key: 'registry',
            name: 'Missing Persons Registry',
            kind: 'office',
            quadrant: 'NW',
            interactable: {
              kind: 'document',
              label: 'Civilian Convoy Manifest',
              docTitle: 'Evacuation Convoys 1-8',
              docBody: 'Northbound convoys diverted to Underground Survival City and Refugee Settlement after highway collapse.',
              keycardReward: { id: 'key_evac_supply', label: 'Relief Quartermaster Key' },
            },
          },
          {
            key: 'supply_cage',
            name: 'Quartermaster Reserve Cage',
            kind: 'storage',
            quadrant: 'SE',
            requiresKeycardId: 'key_evac_supply',
            requiresKeycardLabel: 'Relief Quartermaster Key',
            interactable: {
              kind: 'safe',
              label: 'Emergency Medical & Filter Crate',
              lootTable: [{ itemId: 'medkit', count: 3 }, { itemId: 'charcoal_filter', count: 2 }],
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Elena Morales',
        role: 'Relief Camp Coordinator',
        floor: 'F1',
        roomKey: 'dorm_hall',
        shirtColor: 0x15803d,
        pantsColor: 0x374151,
        dialogue: ['We still have clean water pumps ready if someone hooks the NE generator skid back online.'],
      },
      {
        name: 'Toby Jenkins',
        role: 'Evacuee Volunteer',
        floor: 'F2',
        roomKey: 'registry',
        shirtColor: 0xca8a04,
        pantsColor: 0x1f2937,
        dialogue: ['The registry terminal tracks buses headed to the Refugee Settlement east of here.'],
        rescuable: true,
      },
    ],
    infected: [
      { type: 'walker', floor: 'F1', isOutdoor: true, offsetX: -14, offsetZ: 15 },
      { type: 'runner', floor: 'F1', roomKey: 'kitchen' },
    ],
  },

  // 10. Military Airbase
  {
    index: 10,
    id: 'military_airbase',
    name: 'Military Airbase',
    shortName: 'Military Airbase',
    category: 'military',
    exteriorStyle: 'airbase',
    worldX: -960,
    worldZ: -480,
    padElevation: 6.5,
    padRadius: 56,
    halfW: 16,
    halfD: 13,
    approachSide: 'S',
    primaryColor: 0x4b5548,
    accentColor: 0x84cc16,
    hazard: 'lockdown_alarm',
    requiresPowerForElevator: true,
    hasRunway: true,
    hasHelipad: true,
    description: 'Fortified fighter wing airbase with armored hangar, munitions bunker, tactical briefing wing, and flight control cab.',
    keycardId: 'key_airbase_wing',
    keycardLabel: 'Flight Wing Auth Keycard',
    floors: [
      {
        id: 'B1',
        label: 'B1 Munitions Magazine & Conduit',
        rooms: [
          {
            key: 'ordnance',
            name: 'Underground Munitions Vault',
            kind: 'armory',
            quadrant: 'NW',
            requiresKeycardId: 'key_airbase_wing',
            requiresKeycardLabel: 'Flight Wing Auth Keycard',
            interactable: {
              kind: 'safe',
              label: 'Heavy Ordnance Weapon Rack',
              lootTable: [{ itemId: 'pipe_bomb', count: 4 }, { itemId: 'molotov_cocktail', count: 3 }, { itemId: 'crossbow_bolts', count: 24 }],
            },
          },
          {
            key: 'turbine',
            name: 'Base APU & Power Conduit',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Jet-Fuel Turbine Generator' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Armored Aircraft Hangar',
        rooms: [
          {
            key: 'hangar_floor',
            name: 'Interceptor Hangar Bay',
            kind: 'hangar',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'industrial_machine',
              label: 'Avionics Bench & Salvage Press',
              requiresPower: true,
            },
          },
          {
            key: 'ready_room',
            name: 'Pilot Ready & Quartermaster Desk',
            kind: 'security',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Squadron Armory Locker',
              keycardReward: { id: 'key_airbase_wing', label: 'Flight Wing Auth Keycard' },
              lootTable: [{ itemId: 'scrap_armor_vest', count: 1 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Tactical Wing HQ & ATC Tower',
        rooms: [
          {
            key: 'intel_ops',
            name: 'Air Wing Intelligence Room',
            kind: 'comms',
            quadrant: 'NW',
            interactable: {
              kind: 'document',
              label: 'Classified Recon Photos',
              docTitle: 'Operation Skywatch Sortie 11',
              docBody: 'Thermal recon spotted survivor flares from Underground Military Bunker and Mountain Observatory.',
            },
          },
          {
            key: 'atc_control',
            name: 'Military Air Traffic Tower',
            kind: 'atc_cab',
            quadrant: 'SE',
            interactable: { kind: 'radio', label: 'UHF Tactical Scramble Radio', requiresPower: true },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Maj. Viktor Alvarez',
        role: 'Wing Maintenance Officer',
        floor: 'F1',
        roomKey: 'hangar_floor',
        shirtColor: 0x3f6212,
        pantsColor: 0x365314,
        dialogue: ['Careful on the tarmac—automated perimeter sirens attract stalkers. Disarm the F1 Security Relay or clear them out!'],
      },
    ],
    infected: [
      { type: 'brute', floor: 'F1', isOutdoor: true, offsetX: -14, offsetZ: 17 },
      { type: 'stalker', floor: 'B1', roomKey: 'ordnance' },
      { type: 'runner', floor: 'F2', roomKey: 'intel_ops' },
    ],
  },

  // 11. Naval Base
  {
    index: 11,
    id: 'naval_base',
    name: 'Naval Base',
    shortName: 'Naval Base',
    category: 'military',
    exteriorStyle: 'naval_base',
    worldX: -1040,
    worldZ: 620,
    padElevation: 6.5,
    padRadius: 54,
    halfW: 15,
    halfD: 12,
    approachSide: 'N',
    primaryColor: 0x475569,
    accentColor: 0x0ea5e9,
    hazard: 'none',
    requiresPowerForElevator: true,
    hasHarborBasin: true,
    hasHelipad: true,
    description: 'Armored coastal naval dockyard with patrol vessel berth, torpedo magazine, sonar ops, and admiral command bridge.',
    keycardId: 'key_naval_cipher',
    keycardLabel: 'Naval Cipher Keycard',
    floors: [
      {
        id: 'B1',
        label: 'B1 Magazine & Bilge Pumps',
        rooms: [
          {
            key: 'magazine',
            name: 'Coastal Defence Ordnance Room',
            kind: 'armory',
            quadrant: 'NW',
            interactable: {
              kind: 'safe',
              label: 'Naval Boarding Weapon Crate',
              lootTable: [{ itemId: 'pipe_bomb', count: 3 }, { itemId: 'pulse_crossbow', count: 1 }, { itemId: 'crossbow_bolts', count: 20 }],
            },
          },
          {
            key: 'bilge_gen',
            name: 'Shore-Tie Marine Generator',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Auxiliary Dockside Turbine' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Sonar Ops & Crew Mess',
        rooms: [
          {
            key: 'sonar_ops',
            name: 'Harbor Sonar & Hydrophone Bay',
            kind: 'comms',
            quadrant: 'SW',
            interactable: {
              kind: 'terminal',
              label: 'Coastal Acoustic Array Console',
              requiresPower: true,
              keycardReward: { id: 'key_naval_cipher', label: 'Naval Cipher Keycard' },
            },
          },
          {
            key: 'crew_mess',
            name: 'Chief Petty Officer Galley',
            kind: 'cafeteria',
            quadrant: 'SE',
            interactable: {
              kind: 'container',
              label: 'Galley Provision Locker',
              lootTable: [{ itemId: 'canned_beans', count: 5 }, { itemId: 'clean_water', count: 4 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Admiral Bridge & Crypto',
        rooms: [
          {
            key: 'crypto',
            name: 'Naval Cryptography Suite',
            kind: 'server_room',
            quadrant: 'NW',
            requiresKeycardId: 'key_naval_cipher',
            requiresKeycardLabel: 'Naval Cipher Keycard',
            interactable: {
              kind: 'document',
              label: 'Fleet Orders — Atlantic Corridor',
              docTitle: 'COMNAVFLEET Order #712',
              docBody: 'Offshore supply frigates holding 12 nautical miles out. Light coastal beacon and radio once grid stabilizes.',
            },
          },
          {
            key: 'secret_chart',
            name: 'Hidden Admiral Vault',
            kind: 'secret_vault',
            quadrant: 'NE',
            isSecret: true,
            interactable: {
              kind: 'safe',
              label: 'Navigation Codebook Safe',
              lootTable: [{ itemId: 'boss_core', count: 1 }, { itemId: 'electronic_parts', count: 8 }],
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Cmdr. Soren Lindqvist',
        role: 'Harbor Watch Officer',
        floor: 'F1',
        roomKey: 'sonar_ops',
        shirtColor: 0x1e293b,
        pantsColor: 0x0f172a,
        dialogue: ['Our sonar console holds the Naval Cipher Card once you power the B1 shore-tie turbine.'],
      },
    ],
    infected: [
      { type: 'juggernaut', floor: 'F1', isOutdoor: true, offsetX: -12, offsetZ: -16 },
      { type: 'walker', floor: 'B1', roomKey: 'magazine' },
    ],
  },

  // 12. Underground Military Bunker
  {
    index: 12,
    id: 'underground_military_bunker',
    name: 'Underground Military Bunker',
    shortName: 'Military Bunker',
    category: 'military',
    exteriorStyle: 'underground_bunker',
    worldX: 1020,
    worldZ: -480,
    padElevation: 11.5,
    padRadius: 48,
    halfW: 15,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0x52525b,
    accentColor: 0xef4444,
    hazard: 'none',
    requiresPowerForElevator: true,
    isSubterraneanHub: true,
    description: 'Earth-bermed blast portal descending two fortified sub-levels into barracks, airlock, armory, and strategic command room.',
    keycardId: 'key_bunker_alpha',
    keycardLabel: 'Command Bunker Red Key',
    floors: [
      {
        id: 'B2',
        label: 'B2 Strategic Command & Reactor',
        lockedKeycard: { id: 'key_bunker_alpha', label: 'Command Bunker Red Key' },
        rooms: [
          {
            key: 'bunker_reactor',
            name: 'Subterranean Micro-Generator Core',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Bunker Heavy Diesel Bank' },
          },
          {
            key: 'war_core',
            name: 'Deep Strategic War Room',
            kind: 'bunker_war_room',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'document',
              label: 'STRATCOM Continuity Log',
              docTitle: 'Bunker Site-12 Directive',
              docBody: 'Primary missile telemetry scrubbed. Reserve infantry armor and medical kits remain sealed inside B2 Escape Vault.',
            },
          },
          {
            key: 'escape_vault',
            name: 'Hidden Tunnel Armory Vault',
            kind: 'secret_vault',
            quadrant: 'SE',
            isSecret: true,
            interactable: {
              kind: 'safe',
              label: 'STRATCOM Emergency Gear Safe',
              lootTable: [{ itemId: 'scrap_armor_vest', count: 1 }, { itemId: 'pipe_bomb', count: 3 }, { itemId: 'antibiotic_shot', count: 2 }],
            },
          },
        ],
      },
      {
        id: 'B1',
        label: 'B1 Barracks, Armory & Airlock',
        rooms: [
          {
            key: 'barracks',
            name: 'Sub-Level Garrison Barracks',
            kind: 'dormitory',
            quadrant: 'SW',
            interactable: {
              kind: 'locker',
              label: 'Officer Footlocker',
              keycardReward: { id: 'key_bunker_alpha', label: 'Command Bunker Red Key' },
              lootTable: [{ itemId: 'canned_beans', count: 4 }, { itemId: 'clean_water', count: 4 }],
            },
          },
          {
            key: 'bunker_armory',
            name: 'B1 Rifle & Tactical Cage',
            kind: 'armory',
            quadrant: 'NW',
            interactable: {
              kind: 'container',
              label: 'Munitions Ammo Crate',
              lootTable: [{ itemId: 'crossbow_bolts', count: 24 }, { itemId: 'molotov_cocktail', count: 2 }],
            },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Surface Blast Gatehouse',
        rooms: [
          {
            key: 'blast_entry',
            name: 'Surface Decontamination Checkpoint',
            kind: 'security',
            quadrant: 'NW',
            interactable: { kind: 'radio', label: 'Bunker Surface Intercom', requiresPower: false },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Sgt. Maj. Garrett Holt',
        role: 'Bunker Garrison Lead',
        floor: 'B1',
        roomKey: 'barracks',
        shirtColor: 0x3f6212,
        pantsColor: 0x1c1917,
        dialogue: ['Blast doors held, though a few infected slipped down during the blackout. Grab the Red Key in my footlocker and reach B2.'],
      },
    ],
    infected: [
      { type: 'brute', floor: 'B1', roomKey: 'bunker_armory' },
      { type: 'stalker', floor: 'B2', roomKey: 'war_core' },
    ],
  },

  // 13. Radar and Defence Installation
  {
    index: 13,
    id: 'radar_defence_installation',
    name: 'Radar and Defence Installation',
    shortName: 'Radar & Defence',
    category: 'military',
    exteriorStyle: 'radar_base',
    worldX: -540,
    worldZ: -960,
    padElevation: 6.5,
    padRadius: 46,
    halfW: 14,
    halfD: 11,
    approachSide: 'S',
    primaryColor: 0xe5e7eb,
    accentColor: 0x22c55e,
    hazard: 'none',
    requiresPowerForElevator: true,
    hasDome: true,
    description: 'Air-defence early warning station crowned with a geodesic radome, phased array, and fire-control bunker.',
    keycardId: 'key_radar_crypto',
    keycardLabel: 'NORAD Crypto Token',
    floors: [
      {
        id: 'B1',
        label: 'B1 Signal Processing Vault',
        rooms: [
          {
            key: 'signal_vault',
            name: 'Signal Processing Server Hall',
            kind: 'server_room',
            quadrant: 'NW',
            interactable: { kind: 'terminal', label: 'Orbital Track Telemetry Terminal', requiresPower: true },
          },
          {
            key: 'radar_gen',
            name: 'Diesel Pulse Turbine Room',
            kind: 'utility',
            quadrant: 'SE',
            interactable: { kind: 'generator', label: 'Radome Power Turbine' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Tech Hall & Security',
        rooms: [
          {
            key: 'tech_bay',
            name: 'Radar Maintenance Workshop',
            kind: 'storage',
            quadrant: 'SW',
            interactable: {
              kind: 'container',
              label: 'Waveguide Parts Bin',
              keycardReward: { id: 'key_radar_crypto', label: 'NORAD Crypto Token' },
              lootTable: [{ itemId: 'electronic_parts', count: 8 }, { itemId: 'metal_scrap', count: 6 }],
            },
          },
          {
            key: 'guard_post',
            name: 'Perimeter Fire-Control Office',
            kind: 'security',
            quadrant: 'SE',
            interactable: { kind: 'radio', label: 'Air Defense Alert Horn', requiresPower: true },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Radome Feed Deck',
        isRoof: true,
        rooms: [
          {
            key: 'radome_deck',
            name: 'Rotating Radome Dish Chamber',
            kind: 'atc_cab',
            quadrant: 'NORTH_HALL',
            requiresKeycardId: 'key_radar_crypto',
            requiresKeycardLabel: 'NORAD Crypto Token',
            interactable: {
              kind: 'document',
              label: 'Meteorite Trajectory Intercept Log',
              docTitle: 'Track #X-94 Intercept Summary',
              docBody: 'Bolide fragmented across multiple continents. High-altitude dish remains locked on secondary orbital debris.',
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Tech. Hannah Cho',
        role: 'Radar Systems Engineer',
        floor: 'F1',
        roomKey: 'tech_bay',
        shirtColor: 0x0f766e,
        pantsColor: 0x1e293b,
        dialogue: ['The radome feed won’t spin until B1 turbine power is back up.'],
      },
    ],
    infected: [
      { type: 'screamer', floor: 'F1', isOutdoor: true, offsetX: 12, offsetZ: 14 },
      { type: 'runner', floor: 'B1', roomKey: 'signal_vault' },
    ],
  },

  // 14. Military Logistics Depot
  {
    index: 14,
    id: 'military_logistics_depot',
    name: 'Military Logistics Depot',
    shortName: 'Mil. Logistics Depot',
    category: 'military',
    exteriorStyle: 'logistics_depot',
    worldX: 1060,
    worldZ: 460,
    padElevation: 2.5,
    padRadius: 48,
    halfW: 15,
    halfD: 12,
    approachSide: 'W',
    primaryColor: 0x57534e,
    accentColor: 0xeab308,
    hazard: 'none',
    requiresPowerForElevator: false,
    description: 'Tri-bay supply depot packed with military convoys, heavy pallet racks, ordnance cage, and crane mezzanine.',
    keycardId: 'key_depot_ordnance',
    keycardLabel: 'Depot Master Seal',
    floors: [
      {
        id: 'F1',
        label: 'F1 Convoy Bay & Quartermaster',
        rooms: [
          {
            key: 'pallet_bay',
            name: 'High-Bay Munitions & Ration Racks',
            kind: 'warehouse_bay',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'container',
              label: 'Army Ration & Tool Pallet',
              lootTable: [{ itemId: 'canned_beans', count: 5 }, { itemId: 'nails_bolts', count: 16 }, { itemId: 'stone_pickaxe', count: 1 }],
            },
          },
          {
            key: 'qm_office',
            name: 'Quartermaster Dispatch Office',
            kind: 'office',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Supply Sergeant Keybox',
              keycardReward: { id: 'key_depot_ordnance', label: 'Depot Master Seal' },
              lootTable: [{ itemId: 'flashlight_battery', count: 2 }],
            },
          },
          {
            key: 'depot_gen',
            name: 'Depot Generator Alcove',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Convoy Yard Diesel Gen' },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Catwalk Mezzanine & Ordnance Vault',
        rooms: [
          {
            key: 'ordnance_cage',
            name: 'Secured Tactical Gear Vault',
            kind: 'armory',
            quadrant: 'NW',
            requiresKeycardId: 'key_depot_ordnance',
            requiresKeycardLabel: 'Depot Master Seal',
            interactable: {
              kind: 'safe',
              label: 'MRE & Armor Drop Cage',
              lootTable: [{ itemId: 'scrap_armor_vest', count: 1 }, { itemId: 'pipe_bomb', count: 2 }, { itemId: 'medkit', count: 2 }],
            },
          },
          {
            key: 'manifest_desk',
            name: 'Supply Manifest & Radio Loft',
            kind: 'comms',
            quadrant: 'SE',
            interactable: {
              kind: 'document',
              label: 'Convoy Route Ledger',
              docTitle: 'Supply Column 4B Manifest',
              docBody: 'Deliveries completed to Outpost 7 and Fire Complex before bridge blockade.',
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Cpl. Marcus Boone',
        role: 'Supply Quartermaster',
        floor: 'F1',
        roomKey: 'qm_office',
        shirtColor: 0x4d7c0f,
        pantsColor: 0x3f6212,
        dialogue: ['Take whatever supplies you can carry. The sealed ordnance cage upstairs opens with the Depot Master Seal in my keybox.'],
      },
    ],
    infected: [
      { type: 'brute', floor: 'F1', roomKey: 'pallet_bay' },
      { type: 'walker', floor: 'F1', isOutdoor: true, offsetX: -17, offsetZ: 6 },
    ],
  },

  // 15. Military Training Academy
  {
    index: 15,
    id: 'military_training_academy',
    name: 'Military Training Academy',
    shortName: 'Military Academy',
    category: 'military',
    exteriorStyle: 'military_academy',
    worldX: 640,
    worldZ: -920,
    padElevation: 2.5,
    padRadius: 50,
    halfW: 15,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0x7f3f38,
    accentColor: 0xd97706,
    hazard: 'none',
    requiresPowerForElevator: true,
    description: 'Officer training complex with parade courtyard, indoor firing range, cadet barracks, tactical simulator, and commandant hall.',
    keycardId: 'key_academy_commandant',
    keycardLabel: 'Commandant Seal',
    floors: [
      {
        id: 'F1',
        label: 'F1 Firing Range & Honor Atrium',
        rooms: [
          {
            key: 'firing_range',
            name: 'Indoor Ballistics Firing Range',
            kind: 'armory',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'container',
              label: 'Range Bolt & Target Locker',
              lootTable: [{ itemId: 'crossbow_bolts', count: 25 }, { itemId: 'reflex_sight_mod', count: 1 }],
            },
          },
          {
            key: 'cadet_quartermaster',
            name: 'Cadet Issue Store',
            kind: 'storage',
            quadrant: 'SE',
            interactable: { kind: 'generator', label: 'Academy Campus Generator' },
            secondInteractable: {
              kind: 'locker',
              label: 'Adjutant Key Cabinet',
              keycardReward: { id: 'key_academy_commandant', label: 'Commandant Seal' },
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Cadet Barracks & Tactical Sim',
        rooms: [
          {
            key: 'barracks',
            name: 'Cadet Alpha Wing Barracks',
            kind: 'dormitory',
            quadrant: 'SW',
            interactable: {
              kind: 'container',
              label: 'Cadet Footlocker',
              lootTable: [{ itemId: 'thermal_coat', count: 1 }, { itemId: 'bandage', count: 4 }],
            },
          },
          {
            key: 'commandant',
            name: 'Commandant Office & Tactics Room',
            kind: 'office',
            quadrant: 'NW',
            requiresKeycardId: 'key_academy_commandant',
            requiresKeycardLabel: 'Commandant Seal',
            interactable: {
              kind: 'document',
              label: 'Cadet Mobilization Order',
              docTitle: 'Academy General Order #18',
              docBody: 'Graduating class deployed to reinforce Police HQ and NEOC perimeter checkpoints.',
            },
          },
          {
            key: 'secret_trophy',
            name: 'Hidden Regimental Archive',
            kind: 'secret_vault',
            quadrant: 'NE',
            isSecret: true,
            interactable: {
              kind: 'safe',
              label: 'Founder Regimental Armory',
              lootTable: [{ itemId: 'suppressor_mod', count: 1 }, { itemId: 'medkit', count: 2 }],
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Col. Diana Reeves',
        role: 'Academy Tactics Instructor',
        floor: 'F1',
        roomKey: 'firing_range',
        shirtColor: 0x365314,
        pantsColor: 0x1c1917,
        dialogue: ['The indoor range still has reflex optics and bolts locked down. Watch the cadet dorms upstairs—a few infected wandered in.'],
      },
    ],
    infected: [
      { type: 'runner', floor: 'F2', roomKey: 'barracks' },
      { type: 'walker', floor: 'F1', isOutdoor: true, offsetX: 12, offsetZ: 16 },
    ],
  },

  // 16. National Biotechnology Centre
  {
    index: 16,
    id: 'national_biotechnology_centre',
    name: 'National Biotechnology Centre',
    shortName: 'Biotech Centre',
    category: 'science',
    exteriorStyle: 'biotech',
    worldX: -480,
    worldZ: 960,
    padElevation: 6.5,
    padRadius: 48,
    halfW: 15,
    halfD: 12,
    approachSide: 'N',
    primaryColor: 0xdbeafe,
    accentColor: 0x10b981,
    hazard: 'toxic_spores',
    requiresPowerForElevator: true,
    description: 'BSL-4 genomic research campus featuring cryogenic pathogen vaults, bioreactor hall, cleanroom airlocks, and HEPA scrubbers.',
    keycardId: 'key_biotech_bsl4',
    keycardLabel: 'BSL-4 Bio-Containment Pass',
    floors: [
      {
        id: 'B1',
        label: 'B1 Cryo Vault & Bioreactors',
        rooms: [
          {
            key: 'cryo_vault',
            name: 'Cryogenic Pathogen Archive',
            kind: 'cleanroom',
            quadrant: 'NW',
            hazard: 'toxic_spores',
            interactable: {
              kind: 'lab_equipment',
              label: 'Cryo Sequencing Unit',
              requiresPower: true,
            },
          },
          {
            key: 'biotech_gen',
            name: 'Cleanroom Scrubber & Generator Bay',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'HEPA & Bioreactor Power Core' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Decon Airlock & Pathology',
        rooms: [
          {
            key: 'pathology',
            name: 'Pathology Diagnostics Lab',
            kind: 'lab',
            quadrant: 'SW',
            interactable: {
              kind: 'locker',
              label: 'Lab Coat Decontamination Locker',
              keycardReward: { id: 'key_biotech_bsl4', label: 'BSL-4 Bio-Containment Pass' },
              lootTable: [{ itemId: 'gas_mask', count: 1 }, { itemId: 'antibiotic_shot', count: 2 }],
            },
          },
          {
            key: 'sample_intake',
            name: 'Specimen Intake Desk',
            kind: 'lobby',
            quadrant: 'SE',
            interactable: {
              kind: 'document',
              label: 'Gene Sequencing Preliminary Memo',
              docTitle: 'Strain B-19 Genome Notes',
              docBody: 'Meteoritic protein binds rapidly to neural synapses. Broad-spectrum antivirals slow conversion up to 80%.',
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 BSL-4 Virology Suite',
        rooms: [
          {
            key: 'virology_suite',
            name: 'BSL-4 Containment Virology',
            kind: 'cleanroom',
            quadrant: 'NW',
            requiresKeycardId: 'key_biotech_bsl4',
            requiresKeycardLabel: 'BSL-4 Bio-Containment Pass',
            interactable: {
              kind: 'safe',
              label: 'Antigen Sample Freezer',
              lootTable: [{ itemId: 'antibiotic_shot', count: 4 }, { itemId: 'medkit', count: 2 }, { itemId: 'boss_core', count: 1 }],
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Dr. Evelyn Park',
        role: 'Chief Virologist',
        floor: 'F1',
        roomKey: 'sample_intake',
        shirtColor: 0xe2e8f0,
        pantsColor: 0x334155,
        dialogue: ['Keep a CBRN respirator equipped near B1—spores leaked when the HEPA fans died! Restoring B1 power clears the airlock.'],
        rescuable: true,
      },
    ],
    infected: [
      { type: 'spitter', floor: 'B1', roomKey: 'cryo_vault' },
      { type: 'runner', floor: 'F2', roomKey: 'virology_suite' },
    ],
  },

  // 17. Advanced Physics Research Institute
  {
    index: 17,
    id: 'advanced_physics_research_institute',
    name: 'Advanced Physics Research Institute',
    shortName: 'Physics Institute',
    category: 'science',
    exteriorStyle: 'physics_lab',
    worldX: 460,
    worldZ: -1040,
    padElevation: 6.5,
    padRadius: 50,
    halfW: 15,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0x94a3b8,
    accentColor: 0x6366f1,
    hazard: 'electrified',
    requiresPowerForElevator: true,
    hasDome: true,
    description: 'High-energy particle institute with subterranean superconducting magnet tunnel, laser optics bay, and quantum server room.',
    keycardId: 'key_physics_collider',
    keycardLabel: 'Collider Ring Keycard',
    floors: [
      {
        id: 'B1',
        label: 'B1 Cryogenic Particle Ring',
        rooms: [
          {
            key: 'ring_tunnel',
            name: 'Superconducting Magnet Tunnel',
            kind: 'reactor',
            quadrant: 'WEST_WING',
            hazard: 'electrified',
            interactable: {
              kind: 'lab_equipment',
              label: 'Quench Detection & Capacitor Array',
              requiresPower: true,
            },
          },
          {
            key: 'physics_breaker',
            name: 'High-Current Breaker & Generator',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Cryo-Plant Stabilizer Generator' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Laser Optics & Detector Hall',
        rooms: [
          {
            key: 'laser_optics',
            name: 'Photonics & Laser Lab',
            kind: 'lab',
            quadrant: 'NW',
            interactable: {
              kind: 'container',
              label: 'Precision Optics Case',
              keycardReward: { id: 'key_physics_collider', label: 'Collider Ring Keycard' },
              lootTable: [{ itemId: 'electronic_parts', count: 10 }, { itemId: 'flashlight_battery', count: 3 }],
            },
          },
          {
            key: 'fellow_lounge',
            name: 'Institute Colloquium Hall',
            kind: 'auditorium',
            quadrant: 'SE',
            interactable: {
              kind: 'document',
              label: 'Gravitational Anomaly Paper',
              docTitle: 'Unusual Resonance in Meteorite Shards',
              docBody: 'Crystalline fragments exhibit persistent Piezo-EM emission when exposed to high magnetic flux.',
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Beam Control & Quantum Core',
        rooms: [
          {
            key: 'beam_control',
            name: 'Collider Beam Control Room',
            kind: 'server_room',
            quadrant: 'NW',
            requiresKeycardId: 'key_physics_collider',
            requiresKeycardLabel: 'Collider Ring Keycard',
            interactable: { kind: 'terminal', label: 'Quantum Simulation Cluster', requiresPower: true },
          },
          {
            key: 'secret_archive',
            name: 'Hidden Theoretical Vault',
            kind: 'secret_vault',
            quadrant: 'NE',
            isSecret: true,
            interactable: {
              kind: 'safe',
              label: 'Crystal Shard Capacitor Safe',
              lootTable: [{ itemId: 'boss_core', count: 1 }, { itemId: 'extended_mag_mod', count: 1 }],
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Prof. Kenji Takahashi',
        role: 'Particle Physicist',
        floor: 'F1',
        roomKey: 'fellow_lounge',
        shirtColor: 0x312e81,
        pantsColor: 0x1e293b,
        dialogue: ['The B1 magnet tunnel still arcs with stray charge. Trip the NE breaker generator before inspecting the coils!'],
      },
    ],
    infected: [
      { type: 'stalker', floor: 'B1', roomKey: 'ring_tunnel' },
      { type: 'walker', floor: 'F1', isOutdoor: true, offsetX: -12, offsetZ: 14 },
    ],
  },

  // 18. Nuclear Research Centre
  {
    index: 18,
    id: 'nuclear_research_centre',
    name: 'Nuclear Research Centre',
    shortName: 'Nuclear Research',
    category: 'science',
    exteriorStyle: 'nuclear',
    worldX: -1120,
    worldZ: -960,
    padElevation: 6.5,
    padRadius: 56,
    halfW: 16,
    halfD: 13,
    approachSide: 'S',
    primaryColor: 0x9ca3af,
    accentColor: 0xfacc15,
    hazard: 'radiation',
    requiresPowerForElevator: true,
    hasPowerGridLink: true,
    hasDome: true,
    description: 'Reactor research facility with cooling tower, primary turbine hall, SCRAM control deck, and shielded radiation vault.',
    keycardId: 'key_nuclear_scram',
    keycardLabel: 'Reactor Control Key',
    floors: [
      {
        id: 'B1',
        label: 'B1 Primary Coolant Pump Vault',
        rooms: [
          {
            key: 'coolant_vault',
            name: 'Primary Cooling Pump Chamber',
            kind: 'pump_hall',
            quadrant: 'NW',
            hazard: 'radiation',
            interactable: { kind: 'water_pump', label: 'Core Coolant Circulation Pump', requiresPower: true },
          },
          {
            key: 'diesel_bank',
            name: 'Emergency Shutdown Diesel Bank',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Class-1E Backup Diesel Generator' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Turbine Hall & Health Physics',
        rooms: [
          {
            key: 'turbine_hall',
            name: 'Steam Turbine Generator Hall',
            kind: 'turbine_hall',
            quadrant: 'WEST_WING',
            interactable: { kind: 'industrial_machine', label: 'Turbine Bus Tie Synchronizer', requiresPower: true },
          },
          {
            key: 'health_physics',
            name: 'Dosimetry & Health Physics Post',
            kind: 'medical',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Rad-Tech Supply Cabinet',
              keycardReward: { id: 'key_nuclear_scram', label: 'Reactor Control Key' },
              lootTable: [{ itemId: 'gas_mask', count: 1 }, { itemId: 'antibiotic_shot', count: 3 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Reactor Control & SCRAM Desk',
        rooms: [
          {
            key: 'control_room',
            name: 'Main Reactor Control Room',
            kind: 'reactor',
            quadrant: 'NORTH_HALL',
            requiresKeycardId: 'key_nuclear_scram',
            requiresKeycardLabel: 'Reactor Control Key',
            interactable: {
              kind: 'terminal',
              label: 'SCRAM & Grid Stabilizer Console',
              requiresPower: true,
              docTitle: 'Auto-SCRAM Safety Audit',
              docBody: 'Control rods dropped cleanly during the earthquake. Coolant loop restoration keeps core temperature nominal and stabilizes regional grid power.',
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Eng. Farah Al-Mansoor',
        role: 'Nuclear Safety Operator',
        floor: 'F1',
        roomKey: 'health_physics',
        shirtColor: 0xeab308,
        pantsColor: 0x1e293b,
        dialogue: ['Keep your respirator on in B1! Bring our diesel bank online and stabilize the F2 SCRAM console to help the regional power grid.'],
      },
    ],
    infected: [
      { type: 'brute', floor: 'F1', roomKey: 'turbine_hall' },
      { type: 'spitter', floor: 'B1', roomKey: 'coolant_vault' },
    ],
  },

  // 19. Space Research and Satellite Centre
  {
    index: 19,
    id: 'space_research_satellite_centre',
    name: 'Space Research and Satellite Centre',
    shortName: 'Space & Sat Centre',
    category: 'science',
    exteriorStyle: 'space_centre',
    worldX: 1120,
    worldZ: -960,
    padElevation: 2.5,
    padRadius: 52,
    halfW: 15,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0xf8fafc,
    accentColor: 0x2563eb,
    hazard: 'none',
    requiresPowerForElevator: true,
    description: 'Aerospace telemetry complex with twin deep-space dishes, satellite cleanroom bay, and mission control amphitheatre.',
    keycardId: 'key_space_flightdir',
    keycardLabel: 'Flight Director Pass',
    floors: [
      {
        id: 'F1',
        label: 'F1 Payload Cleanroom & Gallery',
        rooms: [
          {
            key: 'payload_bay',
            name: 'Satellite Integration Cleanroom',
            kind: 'cleanroom',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'container',
              label: 'Aerospace Solar Array Spare Bin',
              lootTable: [{ itemId: 'electronic_parts', count: 12 }, { itemId: 'metal_scrap', count: 8 }],
            },
          },
          {
            key: 'sat_gen',
            name: 'Telemetry Uplink Power Room',
            kind: 'utility',
            quadrant: 'SE',
            interactable: { kind: 'generator', label: 'Deep-Space Array Generator' },
            secondInteractable: {
              kind: 'locker',
              label: 'Payload Director Desk',
              keycardReward: { id: 'key_space_flightdir', label: 'Flight Director Pass' },
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Mission Control Amphitheatre',
        rooms: [
          {
            key: 'mission_ctrl',
            name: 'Mission Control Operations Floor',
            kind: 'comms',
            quadrant: 'NORTH_HALL',
            requiresKeycardId: 'key_space_flightdir',
            requiresKeycardLabel: 'Flight Director Pass',
            interactable: {
              kind: 'radio',
              label: 'LEO Orbital Transponder Dish',
              requiresPower: true,
              docTitle: 'Orbital Telemetry Packet #77',
              docBody: 'Emergency weather and outbreak relay satellites remain active in polar orbit. Transmitting ground coordinates to Mountain Observatory.',
            },
          },
        ],
      },
      {
        id: 'F3',
        label: 'F3 Dish Calibration Roof',
        isRoof: true,
        rooms: [
          {
            key: 'dish_deck',
            name: 'Deep-Space Telemetry Deck',
            kind: 'roof_deck',
            quadrant: 'CORE',
            interactable: { kind: 'electrical_panel', label: 'Dish Servo Tracking Relay' },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Dr. Samir Rao',
        role: 'Flight Telemetry Lead',
        floor: 'F1',
        roomKey: 'payload_bay',
        shirtColor: 0x1d4ed8,
        pantsColor: 0x0f172a,
        dialogue: ['Our orbital transponder on F2 can ping every surviving settlement once you flip the SE generator!'],
        rescuable: true,
      },
    ],
    infected: [
      { type: 'stalker', floor: 'F1', isOutdoor: true, offsetX: -14, offsetZ: 15 },
      { type: 'runner', floor: 'F2', roomKey: 'mission_ctrl' },
    ],
  },

  // 20. Classified Underground Research Complex
  {
    index: 20,
    id: 'classified_underground_research_complex',
    name: 'Classified Underground Research Complex',
    shortName: 'Classified Complex',
    category: 'science',
    exteriorStyle: 'black_site',
    worldX: -1360,
    worldZ: -360,
    padElevation: 11.5,
    padRadius: 50,
    halfW: 15,
    halfD: 12,
    approachSide: 'E',
    primaryColor: 0x27272a,
    accentColor: 0xdc2626,
    hazard: 'toxic_spores',
    requiresPowerForElevator: true,
    isSubterraneanHub: true,
    description: 'Black-site subterranean shaft housing biometric containment labs, cryo specimens, and Project Chimera core vault.',
    keycardId: 'key_blacksite_omega',
    keycardLabel: 'Omega Black-Site Clearance',
    floors: [
      {
        id: 'B2',
        label: 'B2 Project Chimera Core',
        lockedKeycard: { id: 'key_blacksite_omega', label: 'Omega Black-Site Clearance' },
        rooms: [
          {
            key: 'chimera_core',
            name: 'Project Chimera Containment Core',
            kind: 'reactor',
            quadrant: 'WEST_WING',
            hazard: 'toxic_spores',
            interactable: {
              kind: 'document',
              label: 'Blackbox Data Drive — Project Chimera',
              docTitle: 'LEVEL-5 EYES ONLY: Project Chimera',
              docBody: 'Crystal resonance can disrupt viral neural hijacking. Extraction prototypes stored in adjacent Director Vault.',
            },
          },
          {
            key: 'blacksite_gen',
            name: 'Geothermal Shaft Generator',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Deep Shaft Scrubbing Generator' },
          },
          {
            key: 'director_vault',
            name: 'Hidden Director Contingency Safe',
            kind: 'secret_vault',
            quadrant: 'SE',
            isSecret: true,
            interactable: {
              kind: 'safe',
              label: 'Omega Prototype Armory',
              lootTable: [{ itemId: 'boss_core', count: 2 }, { itemId: 'antibiotic_shot', count: 4 }, { itemId: 'scrap_armor_vest', count: 1 }],
            },
          },
        ],
      },
      {
        id: 'B1',
        label: 'B1 Containment Labs A & B',
        rooms: [
          {
            key: 'lab_a',
            name: 'Specimen Bio-Containment Lab',
            kind: 'cleanroom',
            quadrant: 'NW',
            interactable: {
              kind: 'lab_equipment',
              label: 'Centrifuge Sample Hood',
              keycardReward: { id: 'key_blacksite_omega', label: 'Omega Black-Site Clearance' },
              requiresPower: false,
            },
          },
          {
            key: 'cryo_morgue',
            name: 'Cryo Observation Vault',
            kind: 'morgue',
            quadrant: 'SE',
            interactable: {
              kind: 'container',
              label: 'Emergency CBRN Locker',
              lootTable: [{ itemId: 'gas_mask', count: 1 }, { itemId: 'charcoal_filter', count: 3 }],
            },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Surface Elevator Headframe',
        rooms: [
          {
            key: 'surface_post',
            name: 'Black-Site Security Shack',
            kind: 'security',
            quadrant: 'NW',
            interactable: { kind: 'terminal', label: 'Shaft Descent Log Terminal' },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Agent Nadia Volkov',
        role: 'Containment Specialist',
        floor: 'B1',
        roomKey: 'lab_a',
        shirtColor: 0x18181b,
        pantsColor: 0x09090b,
        dialogue: ['Equip your CBRN mask before heading to B2 Chimera Core. The Omega keycard is clipped to the Lab A hood!'],
        rescuable: true,
      },
    ],
    infected: [
      { type: 'juggernaut', floor: 'B2', roomKey: 'chimera_core' },
      { type: 'spitter', floor: 'B1', roomKey: 'cryo_morgue' },
    ],
  },

  // 21. Medical University Campus
  {
    index: 21,
    id: 'medical_university_campus',
    name: 'Medical University Campus',
    shortName: 'Medical University',
    category: 'science',
    exteriorStyle: 'med_uni',
    worldX: -260,
    worldZ: 620,
    padElevation: 6.5,
    padRadius: 48,
    halfW: 15,
    halfD: 12,
    approachSide: 'N',
    primaryColor: 0x9f4a3c,
    accentColor: 0x14b8a6,
    hazard: 'none',
    requiresPowerForElevator: true,
    description: 'Academic teaching hospital and campus featuring anatomy basement, lecture amphitheatre, microbiology labs, and simulation ward.',
    keycardId: 'key_meduni_dean',
    keycardLabel: 'Dean of Medicine Key',
    floors: [
      {
        id: 'B1',
        label: 'B1 Anatomy Lab & Power Plant',
        rooms: [
          {
            key: 'anatomy',
            name: 'Cadaver Anatomy Theatre',
            kind: 'morgue',
            quadrant: 'NW',
            interactable: {
              kind: 'medical_equipment',
              label: 'Anatomy Preservation Unit',
              lootTable: [{ itemId: 'medkit', count: 2 }, { itemId: 'bandage', count: 5 }],
            },
          },
          {
            key: 'meduni_gen',
            name: 'Campus Steam & Power Plant',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Academic Wing Generator' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Lecture Hall & Campus Clinic',
        rooms: [
          {
            key: 'amphitheatre',
            name: 'Grand Medical Lecture Hall',
            kind: 'auditorium',
            quadrant: 'SW',
            interactable: {
              kind: 'document',
              label: 'Epidemiology Lecture Slides',
              docTitle: 'Rapid Triage Field Manual',
              docBody: 'Compiled field treatment notes for antiseptic sterilization and improvised splint kits.',
            },
          },
          {
            key: 'campus_clinic',
            name: 'Student Health Clinic',
            kind: 'medical',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Faculty Clinical Locker',
              keycardReward: { id: 'key_meduni_dean', label: 'Dean of Medicine Key' },
              lootTable: [{ itemId: 'antibiotic_shot', count: 2 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Microbiology & Medical Library',
        rooms: [
          {
            key: 'micro_lab',
            name: 'Microbiology Teaching Lab',
            kind: 'lab',
            quadrant: 'NW',
            requiresKeycardId: 'key_meduni_dean',
            requiresKeycardLabel: 'Dean of Medicine Key',
            interactable: { kind: 'lab_equipment', label: 'Automated Culture Sequencer', requiresPower: true },
          },
          {
            key: 'med_library',
            name: 'Rare Medical Library',
            kind: 'library',
            quadrant: 'SE',
            interactable: {
              kind: 'container',
              label: 'Field Medical Reference Satchel',
              lootTable: [{ itemId: 'medkit', count: 2 }, { itemId: 'herb_stew', count: 2 }],
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Dr. Maya Okafor',
        role: 'Microbiology Professor',
        floor: 'F1',
        roomKey: 'campus_clinic',
        shirtColor: 0xf8fafc,
        pantsColor: 0x334155,
        dialogue: ['Students evacuated toward Oakridge, but our sequencer on F2 holds valuable culture data if you restore B1 power.'],
      },
    ],
    infected: [
      { type: 'walker', floor: 'B1', roomKey: 'anatomy' },
      { type: 'runner', floor: 'F1', isOutdoor: true, offsetX: -12, offsetZ: -15 },
    ],
  },

  // 22. National Pharmaceutical & Vaccine Plant (Completing slot #22 cleanly)
  {
    index: 22,
    id: 'national_pharmaceutical_vaccine_plant',
    name: 'National Pharmaceutical & Vaccine Plant',
    shortName: 'Pharma & Vaccine Plant',
    category: 'science',
    exteriorStyle: 'pharma_plant',
    worldX: 280,
    worldZ: 620,
    padElevation: 6.5,
    padRadius: 48,
    halfW: 15,
    halfD: 12,
    approachSide: 'N',
    primaryColor: 0xe2e8f0,
    accentColor: 0x06b6d4,
    hazard: 'none',
    requiresPowerForElevator: true,
    description: 'Automated sterile vaccine production plant with cold-chain vault, synthesis bioreactors, and QA formulation labs.',
    keycardId: 'key_pharma_cleanroom',
    keycardLabel: 'Sterile Production Pass',
    floors: [
      {
        id: 'B1',
        label: 'B1 Cold-Chain Storage & Chillers',
        rooms: [
          {
            key: 'cold_vault',
            name: 'Sub-Zero Vaccine Storage Vault',
            kind: 'warehouse_bay',
            quadrant: 'NW',
            requiresKeycardId: 'key_pharma_cleanroom',
            requiresKeycardLabel: 'Sterile Production Pass',
            interactable: {
              kind: 'safe',
              label: 'Cold-Chain Antiviral Batch #12',
              lootTable: [{ itemId: 'antibiotic_shot', count: 5 }, { itemId: 'medkit', count: 3 }],
            },
          },
          {
            key: 'chiller_gen',
            name: 'Cryo Chiller & Generator Bay',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Cleanroom Chiller Generator' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Sterile Synthesis Line',
        rooms: [
          {
            key: 'synthesis_line',
            name: 'Bioreactor Synthesis Hall',
            kind: 'cleanroom',
            quadrant: 'WEST_WING',
            interactable: { kind: 'industrial_machine', label: 'Vaccine Vial Filling Line', requiresPower: true },
          },
          {
            key: 'qc_lab',
            name: 'Quality Control Assay Lab',
            kind: 'lab',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'QA Lead Key Locker',
              keycardReward: { id: 'key_pharma_cleanroom', label: 'Sterile Production Pass' },
              lootTable: [{ itemId: 'electronic_parts', count: 4 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Automation Mezzanine',
        rooms: [
          {
            key: 'automation_ctrl',
            name: 'Plant SCADA Control Room',
            kind: 'server_room',
            quadrant: 'NW',
            interactable: {
              kind: 'document',
              label: 'Cold-Chain Distribution Log',
              docTitle: 'Batch 12 Emergency Allocation',
              docBody: 'Primary shipments earmarked for Central Medical Hospital and Quarantine Zone once chillers stabilize.',
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Lucas Fernandez',
        role: 'Bio-Process Technician',
        floor: 'F1',
        roomKey: 'qc_lab',
        shirtColor: 0x0e7490,
        pantsColor: 0x1e293b,
        dialogue: ['Start the B1 chiller generator to save Batch #12 in the sub-zero vault!'],
      },
    ],
    infected: [
      { type: 'walker', floor: 'F1', roomKey: 'synthesis_line' },
      { type: 'spitter', floor: 'B1', roomKey: 'cold_vault' },
    ],
  },

  // 23. National Electrical Grid Station
  {
    index: 23,
    id: 'national_electrical_grid_station',
    name: 'National Electrical Grid Station',
    shortName: 'Electrical Grid HQ',
    category: 'infrastructure',
    exteriorStyle: 'power_grid',
    worldX: 980,
    worldZ: -180,
    padElevation: 6.5,
    padRadius: 50,
    halfW: 15,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0x7c2d12,
    accentColor: 0xf59e0b,
    hazard: 'electrified',
    requiresPowerForElevator: false,
    hasPowerGridLink: true,
    description: 'High-voltage transmission substation with transformer yard, HV cable vault, switchgear hall, and SCADA load dispatch.',
    keycardId: 'key_grid_hv',
    keycardLabel: 'HV Breaker Safety Key',
    floors: [
      {
        id: 'B1',
        label: 'B1 HV Cable Vault & Battery Bank',
        rooms: [
          {
            key: 'battery_bank',
            name: 'Grid Capacitor & Battery Vault',
            kind: 'utility',
            quadrant: 'NW',
            hazard: 'electrified',
            interactable: { kind: 'generator', label: 'Black-Start Substation Exciter' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Switchgear & Relay Workshop',
        rooms: [
          {
            key: 'switchgear',
            name: 'Main 400kV Switchgear Hall',
            kind: 'turbine_hall',
            quadrant: 'WEST_WING',
            interactable: { kind: 'electrical_panel', label: 'Regional Feeder Breaker Bank', requiresPower: true },
          },
          {
            key: 'relay_shop',
            name: 'Relay Engineering Workshop',
            kind: 'storage',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Grid Safety Lockout Box',
              keycardReward: { id: 'key_grid_hv', label: 'HV Breaker Safety Key' },
              lootTable: [{ itemId: 'electronic_parts', count: 10 }, { itemId: 'flashlight_battery', count: 4 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 National Grid SCADA Control',
        rooms: [
          {
            key: 'scada_room',
            name: 'National Load Dispatch Center',
            kind: 'server_room',
            quadrant: 'NORTH_HALL',
            requiresKeycardId: 'key_grid_hv',
            requiresKeycardLabel: 'HV Breaker Safety Key',
            interactable: {
              kind: 'terminal',
              label: 'National Grid Synchronization Console',
              requiresPower: true,
              docTitle: 'Grid Black-Start Procedure',
              docBody: 'Re-closing Bus Tie 3A restores reserve feed stability across nearby hospitals, water pumps, and defense radars.',
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Chief Eng. Robert Vance',
        role: 'Transmission Grid Supervisor',
        floor: 'F1',
        roomKey: 'relay_shop',
        shirtColor: 0xea580c,
        pantsColor: 0x1e293b,
        dialogue: ['Flip the B1 Black-Start exciter first, then authorize the F2 SCADA console to stabilize regional power!'],
      },
    ],
    infected: [
      { type: 'stalker', floor: 'F1', roomKey: 'switchgear' },
      { type: 'walker', floor: 'F1', isOutdoor: true, offsetX: -14, offsetZ: 15 },
    ],
    extraObjective: {
      title: 'Synchronize National Grid',
      description: 'Use the F2 SCADA Console after restoring substation power.',
      kind: 'activate_system',
      targetCount: 1,
    },
  },

  // 24. Oil Refinery
  {
    index: 24,
    id: 'oil_refinery',
    name: 'Oil Refinery',
    shortName: 'Oil Refinery',
    category: 'infrastructure',
    exteriorStyle: 'oil_refinery',
    worldX: -980,
    worldZ: 320,
    padElevation: 2.5,
    padRadius: 54,
    halfW: 15,
    halfD: 12,
    approachSide: 'E',
    primaryColor: 0x71717a,
    accentColor: 0xf97316,
    hazard: 'toxic_spores',
    requiresPowerForElevator: false,
    description: 'Petrochemical cracking complex with distillation towers, spherical storage tanks, pump house, and blast-proof control bunker.',
    keycardId: 'key_refinery_safety',
    keycardLabel: 'Refinery Shutoff Key',
    floors: [
      {
        id: 'F1',
        label: 'F1 Pump House & Sampling Lab',
        rooms: [
          {
            key: 'pump_house',
            name: 'High-Pressure Compressor House',
            kind: 'pump_hall',
            quadrant: 'WEST_WING',
            interactable: { kind: 'generator', label: 'Refinery Cogeneration Steam Unit' },
          },
          {
            key: 'hazmat_bay',
            name: 'Firefoam & Hazmat Gear Room',
            kind: 'storage',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Safety Foreman Locker',
              keycardReward: { id: 'key_refinery_safety', label: 'Refinery Shutoff Key' },
              lootTable: [{ itemId: 'molotov_cocktail', count: 3 }, { itemId: 'gas_mask', count: 1 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Process Control & Flare Shutoff',
        rooms: [
          {
            key: 'process_ctrl',
            name: 'Petrochemical Process Control',
            kind: 'server_room',
            quadrant: 'NORTH_HALL',
            requiresKeycardId: 'key_refinery_safety',
            requiresKeycardLabel: 'Refinery Shutoff Key',
            interactable: {
              kind: 'industrial_machine',
              label: 'Main Cracking Tower Emergency Shutoff',
              requiresPower: true,
            },
            secondInteractable: {
              kind: 'document',
              label: 'Fuel Reserve Telemetry Sheet',
              docTitle: 'Diesel & Aviation Fuel Inventory',
              docBody: 'Tank Farm 4 holds 1.4M liters of reserve diesel routed for military logistics and emergency generators.',
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Jae-Min Seo',
        role: 'Refinery Process Operator',
        floor: 'F1',
        roomKey: 'hazmat_bay',
        shirtColor: 0xd97706,
        pantsColor: 0x27272a,
        dialogue: ['Keep a respirator on outside—sour gas vents are leaking near the cracking stacks.'],
      },
    ],
    infected: [
      { type: 'brute', floor: 'F1', isOutdoor: true, offsetX: 18, offsetZ: 6 },
      { type: 'spitter', floor: 'F1', roomKey: 'pump_house' },
    ],
  },

  // 25. Water Treatment Plant
  {
    index: 25,
    id: 'water_treatment_plant',
    name: 'Water Treatment Plant',
    shortName: 'Water Plant',
    category: 'infrastructure',
    exteriorStyle: 'water_plant',
    worldX: -480,
    worldZ: -720,
    padElevation: 6.5,
    padRadius: 50,
    halfW: 15,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0xcbd5e1,
    accentColor: 0x0ea5e9,
    hazard: 'none',
    requiresPowerForElevator: false,
    hasWaterPlantLink: true,
    description: 'Municipal filtration complex with twin circular clarifier basins, submerged intake pump tunnel, UV filters, and hydrology lab.',
    keycardId: 'key_water_chief',
    keycardLabel: 'Waterworks Valve Key',
    floors: [
      {
        id: 'B1',
        label: 'B1 Submerged Pump & UV Tunnel',
        rooms: [
          {
            key: 'intake_pumps',
            name: 'Deep Intake Turbine Pumps',
            kind: 'pump_hall',
            quadrant: 'WEST_WING',
            interactable: { kind: 'water_pump', label: 'Municipal Main UV Purifier Pump', requiresPower: true },
          },
          {
            key: 'water_gen',
            name: 'Backup Chlorination Generator',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Pump Station Diesel Generator' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Rapid Sand Filter Gallery',
        rooms: [
          {
            key: 'filter_gallery',
            name: 'Sand & Charcoal Filter Hall',
            kind: 'pump_hall',
            quadrant: 'NW',
            interactable: {
              kind: 'container',
              label: 'Activated Carbon Filter Drum',
              lootTable: [{ itemId: 'clean_water', count: 6 }, { itemId: 'charcoal_filter', count: 3 }],
            },
          },
          {
            key: 'chlorine_lab',
            name: 'Water Quality Testing Lab',
            kind: 'lab',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Valve Room Master Keybox',
              keycardReward: { id: 'key_water_chief', label: 'Waterworks Valve Key' },
              lootTable: [{ itemId: 'electronic_parts', count: 4 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Hydrology & Reservoir Ops',
        rooms: [
          {
            key: 'hydro_ops',
            name: 'Regional Aqueduct Dispatch',
            kind: 'office',
            quadrant: 'NW',
            requiresKeycardId: 'key_water_chief',
            requiresKeycardLabel: 'Waterworks Valve Key',
            interactable: {
              kind: 'document',
              label: 'Watershed Contamination Log',
              docTitle: 'Aqua-Grid Purity Report',
              docBody: 'Post-impact ash fouled surface reservoirs. UV-filtration pumps restore safe municipal water pressure once powered.',
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Tessa Gallagher',
        role: 'Hydrology Engineer',
        floor: 'F1',
        roomKey: 'chlorine_lab',
        shirtColor: 0x0284c7,
        pantsColor: 0x1e293b,
        dialogue: ['Turn on the B1 diesel generator and start the Main UV Purifier Pump to fill your canteens and boost water supply!'],
      },
    ],
    infected: [
      { type: 'stalker', floor: 'B1', roomKey: 'intake_pumps' },
      { type: 'walker', floor: 'F1', isOutdoor: true, offsetX: -12, offsetZ: 15 },
    ],
  },

  // 26. Manufacturing Industrial Zone
  {
    index: 26,
    id: 'manufacturing_industrial_zone',
    name: 'Manufacturing Industrial Zone',
    shortName: 'Industrial Zone',
    category: 'infrastructure',
    exteriorStyle: 'factory',
    worldX: 640,
    worldZ: 320,
    padElevation: 2.5,
    padRadius: 50,
    halfW: 16,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0x52525b,
    accentColor: 0xd97706,
    hazard: 'none',
    requiresPowerForElevator: false,
    description: 'Heavy fabrication factory with sawtooth skyline, CNC machining floor, stamping presses, and supervisor catwalk.',
    keycardId: 'key_factory_foreman',
    keycardLabel: 'Plant Foreman Pass',
    floors: [
      {
        id: 'F1',
        label: 'F1 CNC Assembly & Foundry Floor',
        rooms: [
          {
            key: 'cnc_hall',
            name: 'Precision CNC Fabrication Bay',
            kind: 'warehouse_bay',
            quadrant: 'WEST_WING',
            interactable: { kind: 'industrial_machine', label: 'Automated Steel Mill & CNC', requiresPower: true },
          },
          {
            key: 'tool_crib',
            name: 'Machinist Tool Crib',
            kind: 'storage',
            quadrant: 'SE',
            interactable: {
              kind: 'container',
              label: 'Heavy Hardware Crate',
              keycardReward: { id: 'key_factory_foreman', label: 'Plant Foreman Pass' },
              lootTable: [{ itemId: 'metal_scrap', count: 14 }, { itemId: 'nails_bolts', count: 20 }, { itemId: 'builder_hammer', count: 1 }],
            },
          },
          {
            key: 'plant_gen',
            name: 'Factory Boiler & Generator',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Industrial Power Substation' },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Supervisor Catwalk & Engineering',
        rooms: [
          {
            key: 'eng_office',
            name: 'Plant Engineering & CAD Suite',
            kind: 'office',
            quadrant: 'NW',
            requiresKeycardId: 'key_factory_foreman',
            requiresKeycardLabel: 'Plant Foreman Pass',
            interactable: {
              kind: 'safe',
              label: 'Prototype Alloy Locker',
              lootTable: [{ itemId: 'electronic_parts', count: 8 }, { itemId: 'extended_mag_mod', count: 1 }],
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Carlos Mendez',
        role: 'Master Machinist',
        floor: 'F1',
        roomKey: 'tool_crib',
        shirtColor: 0x3f3f46,
        pantsColor: 0x18181b,
        dialogue: ['The CNC fabrication bay can stamp salvage alloy parts as soon as the NE substation is running!'],
      },
    ],
    infected: [
      { type: 'brute', floor: 'F1', roomKey: 'cnc_hall' },
      { type: 'walker', floor: 'F1', isOutdoor: true, offsetX: 14, offsetZ: 15 },
    ],
  },

  // 27. National Distribution Warehouse
  {
    index: 27,
    id: 'national_distribution_warehouse',
    name: 'National Distribution Warehouse',
    shortName: 'Distribution Hub',
    category: 'infrastructure',
    exteriorStyle: 'warehouse',
    worldX: 520,
    worldZ: -560,
    padElevation: 2.5,
    padRadius: 50,
    halfW: 16,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0x64748b,
    accentColor: 0x3b82f6,
    hazard: 'none',
    requiresPowerForElevator: false,
    description: 'High-bay national fulfillment depot with 6 freight truck bays, pallet maze, cold storage vault, and inventory server loft.',
    keycardId: 'key_warehouse_cold',
    keycardLabel: 'Cold-Bay Logistics Key',
    floors: [
      {
        id: 'F1',
        label: 'F1 High-Bay Racking & Shipping Docks',
        rooms: [
          {
            key: 'racking_maze',
            name: 'Sector A-D Pallet Racking',
            kind: 'warehouse_bay',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'container',
              label: 'Emergency Supply Forklift Pallet',
              lootTable: [{ itemId: 'canned_beans', count: 6 }, { itemId: 'clean_water', count: 4 }, { itemId: 'wood', count: 12 }],
            },
          },
          {
            key: 'shipping_desk',
            name: 'Dock Master Office',
            kind: 'office',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Dock Manager Safe',
              keycardReward: { id: 'key_warehouse_cold', label: 'Cold-Bay Logistics Key' },
            },
          },
          {
            key: 'dock_gen',
            name: 'Dockside Backup Generator',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Warehouse Diesel Generator' },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Inventory Loft & Cold Storage',
        rooms: [
          {
            key: 'cold_storage',
            name: 'Refrigerated Ration Vault',
            kind: 'storage',
            quadrant: 'NW',
            requiresKeycardId: 'key_warehouse_cold',
            requiresKeycardLabel: 'Cold-Bay Logistics Key',
            interactable: {
              kind: 'safe',
              label: 'Bulk Ration & Med Crate',
              lootTable: [{ itemId: 'cooked_steak', count: 4 }, { itemId: 'medkit', count: 2 }],
            },
          },
          {
            key: 'inv_servers',
            name: 'Logistics Manifest Server Room',
            kind: 'server_room',
            quadrant: 'SE',
            interactable: { kind: 'terminal', label: 'Inventory Routing Terminal', requiresPower: true },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Samira Hassan',
        role: 'Logistics Supervisor',
        floor: 'F1',
        roomKey: 'shipping_desk',
        shirtColor: 0x1d4ed8,
        pantsColor: 0x1e293b,
        dialogue: ['Six trailers outside never made it out before curfew. Take what your pack can hold.'],
      },
    ],
    infected: [
      { type: 'runner', floor: 'F1', roomKey: 'racking_maze' },
      { type: 'walker', floor: 'F1', isOutdoor: true, offsetX: -15, offsetZ: 15 },
    ],
  },

  // 28. Central Business District
  {
    index: 28,
    id: 'central_business_district',
    name: 'Central Business District',
    shortName: 'Central Business Dist.',
    category: 'commercial',
    exteriorStyle: 'cbd_tower',
    worldX: -640,
    worldZ: -240,
    padElevation: 6.5,
    padRadius: 50,
    halfW: 15,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0x1e293b,
    accentColor: 0x38bdf8,
    hazard: 'none',
    requiresPowerForElevator: true,
    hasHelipad: true,
    description: 'Corporate financial twin-tower hub featuring underground bank vault, trading floor, server core, and executive penthouse.',
    keycardId: 'key_cbd_vault',
    keycardLabel: 'Executive Security Pass',
    floors: [
      {
        id: 'B1',
        label: 'B1 Parking Garage & Bank Vault',
        rooms: [
          {
            key: 'garage_gen',
            name: 'Sub-Level Garage Generator',
            kind: 'garage',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Tower Emergency Turbine' },
          },
          {
            key: 'bank_vault',
            name: 'Armored Financial Depository',
            kind: 'secret_vault',
            quadrant: 'NW',
            requiresKeycardId: 'key_cbd_vault',
            requiresKeycardLabel: 'Executive Security Pass',
            interactable: {
              kind: 'safe',
              label: 'Bullion & Reserve Gear Vault',
              lootTable: [{ itemId: 'electronic_parts', count: 12 }, { itemId: 'pipe_bomb', count: 2 }, { itemId: 'medkit', count: 2 }],
            },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Grand Corporate Lobby',
        rooms: [
          {
            key: 'corp_desk',
            name: 'Aegis Financial Concierge',
            kind: 'lobby',
            quadrant: 'SW',
            interactable: {
              kind: 'locker',
              label: 'Lobby Security Keycard Safe',
              keycardReward: { id: 'key_cbd_vault', label: 'Executive Security Pass' },
            },
          },
          {
            key: 'coffee_bar',
            name: 'Atrium Espresso & Market',
            kind: 'cafeteria',
            quadrant: 'SE',
            interactable: {
              kind: 'container',
              label: 'Atrium Pantry Stock',
              lootTable: [{ itemId: 'energy_bar', count: 5 }, { itemId: 'clean_water', count: 3 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Trading Floor & Data Core',
        rooms: [
          {
            key: 'trading_floor',
            name: 'Algorithmic Trading Hall',
            kind: 'office',
            quadrant: 'WEST_WING',
            interactable: { kind: 'terminal', label: 'Market Emergency Broadcast Node', requiresPower: true },
          },
        ],
      },
      {
        id: 'F3',
        label: 'F3 Executive Boardroom & Helipad',
        rooms: [
          {
            key: 'boardroom',
            name: 'Skyline Boardroom & Hidden Safe',
            kind: 'suite',
            quadrant: 'NW',
            isSecret: true,
            interactable: {
              kind: 'document',
              label: 'Board Pre-Collapse Ledger',
              docTitle: 'Black-Market Biotech Funding Memo',
              docBody: 'Corporate shell accounts quietly funded Classified Underground Research Complex days before the impact alert.',
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Rachel Vance',
        role: 'IT Systems Analyst',
        floor: 'F2',
        roomKey: 'trading_floor',
        shirtColor: 0x0f172a,
        pantsColor: 0x334155,
        dialogue: ['Elevators work once the B1 garage turbine is active. Grab the security pass downstairs!'],
        rescuable: true,
      },
    ],
    infected: [
      { type: 'runner', floor: 'B1', roomKey: 'garage_gen' },
      { type: 'walker', floor: 'F1', isOutdoor: true, offsetX: 12, offsetZ: 15 },
    ],
  },

  // 29. Mega Shopping Mall
  {
    index: 29,
    id: 'mega_shopping_mall',
    name: 'Mega Shopping Mall',
    shortName: 'Mega Mall',
    category: 'commercial',
    exteriorStyle: 'shopping_mall',
    worldX: 280,
    worldZ: -320,
    padElevation: 6.5,
    padRadius: 54,
    halfW: 16,
    halfD: 13,
    approachSide: 'S',
    primaryColor: 0xe7e5e4,
    accentColor: 0xec4899,
    hazard: 'none',
    requiresPowerForElevator: true,
    description: 'Skylit multi-tier shopping center with outdoor gear shop, pharmacy, food court, electronics mart, and security loading tunnel.',
    keycardId: 'key_mall_security',
    keycardLabel: 'Mall Security Master Key',
    floors: [
      {
        id: 'B1',
        label: 'B1 Service Corridors & Generator',
        rooms: [
          {
            key: 'mall_gen',
            name: 'Mall Basement Generator Bay',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Mall Backup Generator' },
          },
          {
            key: 'mall_sec',
            name: 'Central Security & CCTV Vault',
            kind: 'security',
            quadrant: 'NW',
            interactable: {
              kind: 'locker',
              label: 'Security Chief Keybox',
              keycardReward: { id: 'key_mall_security', label: 'Mall Security Master Key' },
            },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Atrium, Pharmacy & Outdoor Store',
        rooms: [
          {
            key: 'outdoor_store',
            name: 'Trailblazer Outdoor & Camping Store',
            kind: 'retail',
            quadrant: 'SW',
            interactable: {
              kind: 'container',
              label: 'Expedition Gear Display',
              lootTable: [{ itemId: 'fishing_rod', count: 1 }, { itemId: 'thermal_coat', count: 1 }, { itemId: 'pulse_crossbow', count: 1 }, { itemId: 'crossbow_bolts', count: 12 }],
            },
          },
          {
            key: 'mall_pharmacy',
            name: 'Atrium Corner Pharmacy',
            kind: 'medical',
            quadrant: 'SE',
            interactable: {
              kind: 'container',
              label: 'Pharmacy Medicine Shelf',
              lootTable: [{ itemId: 'medkit', count: 2 }, { itemId: 'bandage', count: 5 }],
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Food Court & Electronics Mart',
        rooms: [
          {
            key: 'food_court',
            name: 'Skyline Food Court',
            kind: 'cafeteria',
            quadrant: 'SW',
            interactable: {
              kind: 'container',
              label: 'Sealed Kitchen Walk-In Fridge',
              lootTable: [{ itemId: 'canned_beans', count: 4 }, { itemId: 'clean_water', count: 4 }, { itemId: 'cooked_steak', count: 2 }],
            },
          },
          {
            key: 'tech_mart',
            name: 'Apex Electronics & Battery Store',
            kind: 'retail',
            quadrant: 'NW',
            requiresKeycardId: 'key_mall_security',
            requiresKeycardLabel: 'Mall Security Master Key',
            interactable: {
              kind: 'safe',
              label: 'High-Value Tech Cage',
              lootTable: [{ itemId: 'electronic_parts', count: 10 }, { itemId: 'flashlight_battery', count: 5 }],
            },
          },
          {
            key: 'secret_stock',
            name: 'Hidden Manager Stockroom',
            kind: 'secret_vault',
            quadrant: 'NE',
            isSecret: true,
            interactable: {
              kind: 'safe',
              label: 'Mall Petty Cash & Supply Safe',
              lootTable: [{ itemId: 'suppressor_mod', count: 1 }, { itemId: 'energy_bar', count: 6 }],
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Liam O’Connor',
        role: 'Outdoor Store Clerk',
        floor: 'F1',
        roomKey: 'outdoor_store',
        shirtColor: 0x047857,
        pantsColor: 0x44403c,
        dialogue: ['Help yourself to the camping gear and coats! The security room in B1 holds the key to the electronics shutter upstairs.'],
      },
    ],
    infected: [
      { type: 'walker', floor: 'F1', roomKey: 'mall_pharmacy' },
      { type: 'runner', floor: 'F2', roomKey: 'food_court' },
      { type: 'screamer', floor: 'F1', isOutdoor: true, offsetX: -16, offsetZ: 16 },
    ],
  },

  // 30. International Hotel
  {
    index: 30,
    id: 'international_hotel',
    name: 'International Hotel',
    shortName: 'Intl. Hotel',
    category: 'commercial',
    exteriorStyle: 'hotel',
    worldX: -560,
    worldZ: 320,
    padElevation: 6.5,
    padRadius: 46,
    halfW: 15,
    halfD: 12,
    approachSide: 'S',
    primaryColor: 0xfef3c7,
    accentColor: 0xb45309,
    hazard: 'none',
    requiresPowerForElevator: true,
    hasHelipad: false,
    description: 'Four-level luxury hotel with grand ballroom, service laundry basement, guest suites, presidential wing, and rooftop pool terrace.',
    keycardId: 'key_hotel_master',
    keycardLabel: 'Grand Concierge Master Key',
    floors: [
      {
        id: 'B1',
        label: 'B1 Hotel Kitchen & Laundry',
        rooms: [
          {
            key: 'cold_kitchen',
            name: 'Banquet Cold Kitchen',
            kind: 'cafeteria',
            quadrant: 'NW',
            interactable: {
              kind: 'container',
              label: 'Banquet Walk-In Pantry',
              lootTable: [{ itemId: 'cooked_steak', count: 3 }, { itemId: 'clean_water', count: 5 }, { itemId: 'herb_stew', count: 2 }],
            },
          },
          {
            key: 'hotel_boiler',
            name: 'Sub-Level Boiler & Generator',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Hotel Standby Generator' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Marble Lobby & Ballroom',
        rooms: [
          {
            key: 'ballroom',
            name: 'Grand Aurelia Ballroom',
            kind: 'auditorium',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'document',
              label: 'Diplomatic Guest Register',
              docTitle: 'Hotel Emergency Shelter Register',
              docBody: 'VIP delegates evacuated toward International Airport before road closures. Master concierge key left behind.',
            },
          },
          {
            key: 'concierge',
            name: 'Front Desk & Safe Vault',
            kind: 'lobby',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Concierge Key Wall',
              keycardReward: { id: 'key_hotel_master', label: 'Grand Concierge Master Key' },
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Guest Suites 201-204',
        rooms: [
          {
            key: 'suite_west',
            name: 'Executive Suites 201-202',
            kind: 'suite',
            quadrant: 'NW',
            interactable: {
              kind: 'container',
              label: 'Luggage Wardrobe',
              lootTable: [{ itemId: 'cloth_fabric', count: 6 }, { itemId: 'medkit', count: 1 }],
            },
          },
          {
            key: 'housekeeping',
            name: 'Housekeeping Linen & Supply Bay',
            kind: 'storage',
            quadrant: 'SE',
            interactable: { kind: 'medical_equipment', label: 'Guest Paramedic Kit' },
          },
        ],
      },
      {
        id: 'F3',
        label: 'F3 Presidential Suite & Roof Pool Terrace',
        rooms: [
          {
            key: 'presidential',
            name: 'Presidential Penthouse Suite',
            kind: 'suite',
            quadrant: 'NW',
            requiresKeycardId: 'key_hotel_master',
            requiresKeycardLabel: 'Grand Concierge Master Key',
            interactable: {
              kind: 'safe',
              label: 'Penthouse Diplomatic Safe',
              lootTable: [{ itemId: 'antibiotic_shot', count: 2 }, { itemId: 'reflex_sight_mod', count: 1 }],
            },
          },
          {
            key: 'pool_terrace',
            name: 'Rooftop Poolside Deck',
            kind: 'roof_deck',
            quadrant: 'SE',
            interactable: { kind: 'water_pump', label: 'Rooftop Pool Filter Tap', requiresPower: true },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Sofia Laurent',
        role: 'Night Concierge',
        floor: 'F1',
        roomKey: 'concierge',
        shirtColor: 0x7c2d12,
        pantsColor: 0x1c1917,
        dialogue: ['The rooftop pool filter pump actually purifies water if you power the basement generator!'],
      },
    ],
    infected: [
      { type: 'walker', floor: 'F2', roomKey: 'suite_west' },
      { type: 'stalker', floor: 'B1', roomKey: 'cold_kitchen' },
    ],
  },

  // 31. Convention and Exhibition Centre
  {
    index: 31,
    id: 'convention_exhibition_centre',
    name: 'Convention and Exhibition Centre',
    shortName: 'Convention Centre',
    category: 'commercial',
    exteriorStyle: 'convention_centre',
    worldX: 660,
    worldZ: -680,
    padElevation: 2.5,
    padRadius: 52,
    halfW: 16,
    halfD: 13,
    approachSide: 'S',
    primaryColor: 0xcbd5e1,
    accentColor: 0x8b5cf6,
    hazard: 'none',
    requiresPowerForElevator: true,
    description: 'Cantilevered truss expo hall converted into a tech & relief staging center with keynote auditorium and press booths.',
    keycardId: 'key_expo_av',
    keycardLabel: 'AV Production Keycard',
    floors: [
      {
        id: 'F1',
        label: 'F1 Grand Exhibition Hall',
        rooms: [
          {
            key: 'expo_floor',
            name: 'Main Relief & Tech Exhibition Floor',
            kind: 'auditorium',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'container',
              label: 'Expo Tech Demo Booth Crate',
              lootTable: [{ itemId: 'electronic_parts', count: 10 }, { itemId: 'flashlight_battery', count: 4 }],
            },
          },
          {
            key: 'expo_gen',
            name: 'Exhibition Loading & Power Room',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Expo Hall Aux Generator' },
          },
          {
            key: 'reg_desk',
            name: 'Badge & Registration Desk',
            kind: 'lobby',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Production Staff Cabinet',
              keycardReward: { id: 'key_expo_av', label: 'AV Production Keycard' },
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Keynote Auditorium & Press Suites',
        rooms: [
          {
            key: 'press_booth',
            name: 'Broadcast & Press Booths',
            kind: 'comms',
            quadrant: 'NW',
            requiresKeycardId: 'key_expo_av',
            requiresKeycardLabel: 'AV Production Keycard',
            interactable: { kind: 'radio', label: 'Convention Press Relay Desk', requiresPower: true },
          },
          {
            key: 'vip_suite',
            name: 'Keynote Speaker Lounge',
            kind: 'suite',
            quadrant: 'SE',
            interactable: {
              kind: 'document',
              label: 'Global Resilience Summit Keynote',
              docTitle: 'Pre-Impact Resilience Expo Program',
              docBody: 'Exhibitors donated solar inverters and water scrubbers to National Evacuation Centre days before impact.',
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Owen Sterling',
        role: 'AV Stage Engineer',
        floor: 'F1',
        roomKey: 'reg_desk',
        shirtColor: 0x4c1d95,
        pantsColor: 0x1e293b,
        dialogue: ['The robotics booths left plenty of spare circuits on the west expo floor!'],
      },
    ],
    infected: [
      { type: 'runner', floor: 'F1', roomKey: 'expo_floor' },
      { type: 'walker', floor: 'F1', isOutdoor: true, offsetX: 15, offsetZ: 15 },
    ],
  },

  // 32. University Campus
  {
    index: 32,
    id: 'university_campus',
    name: 'University Campus',
    shortName: 'University Campus',
    category: 'civic',
    exteriorStyle: 'university',
    worldX: -660,
    worldZ: 620,
    padElevation: 6.5,
    padRadius: 50,
    halfW: 15,
    halfD: 12,
    approachSide: 'N',
    primaryColor: 0x7c2d12,
    accentColor: 0xf59e0b,
    hazard: 'none',
    requiresPowerForElevator: true,
    description: 'Historic brick university hall featuring rare book archives basement, lecture hall, computer engineering lab, and clocktower reading loft.',
    keycardId: 'key_uni_archives',
    keycardLabel: 'Archivist Brass Key',
    floors: [
      {
        id: 'B1',
        label: 'B1 Rare Archives & Steam Plant',
        rooms: [
          {
            key: 'rare_archives',
            name: 'University Rare Book Vault',
            kind: 'library',
            quadrant: 'NW',
            interactable: {
              kind: 'document',
              label: 'Geology & Impact History Folio',
              docTitle: 'Regional Faultline Survey',
              docBody: 'Deep limestone strata northwest of campus sustain stable caverns ideal for subterranean shelter construction.',
            },
          },
          {
            key: 'uni_boiler',
            name: 'Campus Steam & Power Plant',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Campus Cogeneration Turbine' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Student Union & Lecture Hall',
        rooms: [
          {
            key: 'lecture_hall',
            name: 'Newton Physics Lecture Hall',
            kind: 'auditorium',
            quadrant: 'SW',
            interactable: {
              kind: 'container',
              label: 'Student Evacuation Packs',
              lootTable: [{ itemId: 'canned_beans', count: 3 }, { itemId: 'energy_bar', count: 4 }, { itemId: 'clean_water', count: 3 }],
            },
          },
          {
            key: 'campus_security',
            name: 'Campus Security & Keys Desk',
            kind: 'security',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Dean Key Cabinet',
              keycardReward: { id: 'key_uni_archives', label: 'Archivist Brass Key' },
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Engineering & Computer Labs',
        rooms: [
          {
            key: 'comp_lab',
            name: 'Distributed Computing Cluster',
            kind: 'server_room',
            quadrant: 'NW',
            interactable: { kind: 'terminal', label: 'Campus Mesh Radio Node', requiresPower: true },
          },
          {
            key: 'secret_study',
            name: 'Hidden Founder Study',
            kind: 'secret_vault',
            quadrant: 'NE',
            isSecret: true,
            requiresKeycardId: 'key_uni_archives',
            requiresKeycardLabel: 'Archivist Brass Key',
            interactable: {
              kind: 'safe',
              label: 'Charter Trust Emergency Safe',
              lootTable: [{ itemId: 'medkit', count: 2 }, { itemId: 'electronic_parts', count: 8 }],
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Prof. Arthur Pendelton',
        role: 'Dean of Engineering',
        floor: 'F2',
        roomKey: 'comp_lab',
        shirtColor: 0x78350f,
        pantsColor: 0x292524,
        dialogue: ['Students left emergency rations downstairs in the Lecture Hall. Our mesh radio server just needs B1 steam power!'],
        rescuable: true,
      },
    ],
    infected: [
      { type: 'walker', floor: 'F1', roomKey: 'lecture_hall' },
      { type: 'runner', floor: 'B1', roomKey: 'rare_archives' },
    ],
  },

  // 33. International Sports Stadium
  {
    index: 33,
    id: 'international_sports_stadium',
    name: 'International Sports Stadium',
    shortName: 'Sports Stadium',
    category: 'commercial',
    exteriorStyle: 'stadium',
    worldX: 620,
    worldZ: 940,
    padElevation: 6.5,
    padRadius: 58,
    halfW: 16,
    halfD: 13,
    approachSide: 'N',
    primaryColor: 0xd1d5db,
    accentColor: 0x16a34a,
    hazard: 'none',
    requiresPowerForElevator: true,
    description: 'Tiered arena complex with floodlight pylons, green turf pitch, underground team locker rooms, medical rehab, and VIP press box.',
    keycardId: 'key_stadium_vip',
    keycardLabel: 'Stadium VIP Press Pass',
    floors: [
      {
        id: 'B1',
        label: 'B1 Locker Rooms & Field Tunnel',
        rooms: [
          {
            key: 'lockers',
            name: 'Home Team Locker Room',
            kind: 'locker_room',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'locker',
              label: 'Player Athletic Gear Lockers',
              lootTable: [{ itemId: 'energy_bar', count: 6 }, { itemId: 'bandage', count: 4 }, { itemId: 'clean_water', count: 4 }],
            },
          },
          {
            key: 'rehab_room',
            name: 'Sports Medicine & Rehab Clinic',
            kind: 'medical',
            quadrant: 'SE',
            interactable: { kind: 'medical_equipment', label: 'Physio Hydrotherapy Station', requiresPower: true },
          },
          {
            key: 'floodlight_gen',
            name: 'Stadium Floodlight Turbine',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Arena Floodlight Generator' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Main Concourse & Ticket Gate',
        rooms: [
          {
            key: 'concessions',
            name: 'Concourse Concessions Plaza',
            kind: 'cafeteria',
            quadrant: 'SW',
            interactable: {
              kind: 'container',
              label: 'Stadium Freezer Store',
              lootTable: [{ itemId: 'canned_beans', count: 5 }, { itemId: 'cooked_steak', count: 2 }],
            },
          },
          {
            key: 'stadium_ops',
            name: 'Event Security Booth',
            kind: 'security',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'VIP Press Pass Box',
              keycardReward: { id: 'key_stadium_vip', label: 'Stadium VIP Press Pass' },
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 VIP Press & Broadcast Box',
        rooms: [
          {
            key: 'press_box',
            name: 'Main Broadcast & Press Box',
            kind: 'comms',
            quadrant: 'NORTH_HALL',
            requiresKeycardId: 'key_stadium_vip',
            requiresKeycardLabel: 'Stadium VIP Press Pass',
            interactable: { kind: 'radio', label: 'Stadium PA & Satellite Link', requiresPower: true },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Coach Marcus Bell',
        role: 'Stadium Relief Lead',
        floor: 'B1',
        roomKey: 'lockers',
        shirtColor: 0x15803d,
        pantsColor: 0x0f172a,
        dialogue: ['The lower locker rooms sheltered thirty folks during week one. Plenty of water and energy bars left in the cubbies!'],
      },
    ],
    infected: [
      { type: 'runner', floor: 'F1', roomKey: 'concessions' },
      { type: 'brute', floor: 'F1', isOutdoor: true, offsetX: -14, offsetZ: -17 },
    ],
  },

  // 34. Underground Survival City
  {
    index: 34,
    id: 'underground_survival_city',
    name: 'Underground Survival City',
    shortName: 'Survival City',
    category: 'shelter',
    exteriorStyle: 'underground_city',
    worldX: -1360,
    worldZ: 480,
    padElevation: 11.5,
    padRadius: 54,
    halfW: 16,
    halfD: 13,
    approachSide: 'E',
    primaryColor: 0x475569,
    accentColor: 0x22c55e,
    hazard: 'none',
    requiresPowerForElevator: true,
    isSubterraneanHub: true,
    hasDome: true,
    description: 'Self-sustaining subterranean sanctuary descending beneath a blast-dome shaft into hydroponic gardens, market plaza, cistern, and council vault.',
    keycardId: 'key_city_council',
    keycardLabel: 'Citizen Council Keycard',
    floors: [
      {
        id: 'B2',
        label: 'B2 Deep Cistern & Council Chamber',
        rooms: [
          {
            key: 'deep_cistern',
            name: 'Aquifer Cistern & Filtration',
            kind: 'pump_hall',
            quadrant: 'NW',
            interactable: { kind: 'water_pump', label: 'Subterranean Aquifer Pump', requiresPower: true },
          },
          {
            key: 'council',
            name: 'Underground Council Chamber',
            kind: 'bunker_war_room',
            quadrant: 'SE',
            requiresKeycardId: 'key_city_council',
            requiresKeycardLabel: 'Citizen Council Keycard',
            interactable: {
              kind: 'document',
              label: 'Survival City Charter',
              docTitle: 'Founding Charter — Deep Haven',
              docBody: 'Self-contained geothermal power and hydroponics allow 400 residents to endure prolonged surface fallout.',
            },
          },
          {
            key: 'hidden_vault',
            name: 'Hidden Founder Seed & Armory Vault',
            kind: 'secret_vault',
            quadrant: 'NE',
            isSecret: true,
            interactable: {
              kind: 'safe',
              label: 'Emergency Reserve Locker',
              lootTable: [{ itemId: 'crop_seeds', count: 12 }, { itemId: 'antibiotic_shot', count: 3 }, { itemId: 'pipe_bomb', count: 2 }],
            },
          },
        ],
      },
      {
        id: 'B1',
        label: 'B1 Hydroponic Deck & Market Plaza',
        rooms: [
          {
            key: 'hydroponics',
            name: 'UV Hydroponic Greenhouse Deck',
            kind: 'hydroponics',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'container',
              label: 'Harvested Crop Bins',
              lootTable: [{ itemId: 'herb_stew', count: 3 }, { itemId: 'wild_berries', count: 8 }, { itemId: 'crop_seeds', count: 6 }],
            },
          },
          {
            key: 'city_clinic',
            name: 'Subterranean Clinic & Generator Core',
            kind: 'medical',
            quadrant: 'SE',
            interactable: { kind: 'generator', label: 'Geothermal City Turbine' },
            secondInteractable: {
              kind: 'locker',
              label: 'Council Steward Keybox',
              keycardReward: { id: 'key_city_council', label: 'Citizen Council Keycard' },
            },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Surface Blast Airlock',
        rooms: [
          {
            key: 'surface_lock',
            name: 'Surface Gatehouse & Reception',
            kind: 'security',
            quadrant: 'NW',
            interactable: { kind: 'radio', label: 'Shaft Surface Hailing Radio' },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Mayor Elena Rostova',
        role: 'Council Speaker',
        floor: 'B1',
        roomKey: 'hydroponics',
        shirtColor: 0x059669,
        pantsColor: 0x1f2937,
        dialogue: ['Welcome to Deep Haven. Our hydroponic beds and B2 aquifer cistern keep citizens alive while the surface stabilizes.'],
      },
      {
        name: 'Botanist Jonah Reed',
        role: 'Hydroponics Specialist',
        floor: 'B1',
        roomKey: 'hydroponics',
        shirtColor: 0x65a30d,
        pantsColor: 0x374151,
        dialogue: ['Take some seed packets back to Oakridge if you need farm stock!'],
      },
    ],
    infected: [
      { type: 'walker', floor: 'F1', isOutdoor: true, offsetX: 18, offsetZ: -6 },
      { type: 'stalker', floor: 'B2', roomKey: 'deep_cistern' },
    ],
  },

  // 35. Refugee Settlement
  {
    index: 35,
    id: 'refugee_settlement',
    name: 'Refugee Settlement',
    shortName: 'Refugee Settlement',
    category: 'shelter',
    exteriorStyle: 'refugee_camp',
    worldX: 1360,
    worldZ: -85,
    padElevation: 2.5,
    padRadius: 48,
    halfW: 15,
    halfD: 12,
    approachSide: 'W',
    primaryColor: 0x78716c,
    accentColor: 0xf59e0b,
    hazard: 'none',
    requiresPowerForElevator: false,
    description: 'Palisade-ringed survivor settlement with watchtowers, field clinic, community kitchen, and solar water cistern.',
    keycardId: 'key_camp_armory',
    keycardLabel: 'Camp Watch Key',
    floors: [
      {
        id: 'F1',
        label: 'F1 Camp Clinic, Kitchen & Dorms',
        rooms: [
          {
            key: 'field_clinic',
            name: 'Settlement Medical Aid Post',
            kind: 'medical',
            quadrant: 'NW',
            interactable: { kind: 'medical_equipment', label: 'Settlement Triage Cot', requiresPower: false },
          },
          {
            key: 'camp_kitchen',
            name: 'Communal Ration Kitchen',
            kind: 'cafeteria',
            quadrant: 'SW',
            interactable: {
              kind: 'container',
              label: 'Community Stew & Water Barrel',
              lootTable: [{ itemId: 'herb_stew', count: 3 }, { itemId: 'clean_water', count: 4 }],
            },
          },
          {
            key: 'camp_gen',
            name: 'Solar & Diesel Micro-Grid Shed',
            kind: 'utility',
            quadrant: 'SE',
            interactable: { kind: 'generator', label: 'Camp Perimeter Generator' },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Watchtower Command & Supply Loft',
        rooms: [
          {
            key: 'watch_deck',
            name: 'Settlement Watchtower Relay',
            kind: 'comms',
            quadrant: 'NW',
            interactable: {
              kind: 'radio',
              label: 'Settlement Long-Range Radio',
              requiresPower: true,
              keycardReward: { id: 'key_camp_armory', label: 'Camp Watch Key' },
            },
          },
          {
            key: 'watch_stash',
            name: 'Perimeter Defence Cache',
            kind: 'armory',
            quadrant: 'SE',
            requiresKeycardId: 'key_camp_armory',
            requiresKeycardLabel: 'Camp Watch Key',
            interactable: {
              kind: 'safe',
              label: 'Camp Guard Munitions Box',
              lootTable: [{ itemId: 'crossbow_bolts', count: 20 }, { itemId: 'molotov_cocktail', count: 2 }],
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Warden Clara Bennett',
        role: 'Settlement Leader',
        floor: 'F1',
        roomKey: 'field_clinic',
        shirtColor: 0x0d9488,
        pantsColor: 0x292524,
        dialogue: ['Stray walkers probe the western palisade every dusk. Power our SE micro-grid if you can spare a moment!'],
      },
      {
        name: 'Tariq Mansour',
        role: 'Perimeter Scout',
        floor: 'F2',
        roomKey: 'watch_deck',
        shirtColor: 0x3f6212,
        pantsColor: 0x1f2937,
        dialogue: ['Quarantine Zone lies southeast of us—don’t head there without a gas mask!'],
      },
    ],
    infected: [
      { type: 'walker', floor: 'F1', isOutdoor: true, offsetX: -17, offsetZ: -6 },
      { type: 'runner', floor: 'F1', isOutdoor: true, offsetX: -18, offsetZ: 8 },
    ],
  },

  // 36. Maximum-Security Prison
  {
    index: 36,
    id: 'maximum_security_prison',
    name: 'Maximum-Security Prison',
    shortName: 'Max-Sec Prison',
    category: 'civic',
    exteriorStyle: 'prison',
    worldX: -1120,
    worldZ: -240,
    padElevation: 6.5,
    padRadius: 54,
    halfW: 16,
    halfD: 13,
    approachSide: 'S',
    primaryColor: 0x52525b,
    accentColor: 0xf97316,
    hazard: 'lockdown_alarm',
    requiresPowerForElevator: true,
    description: 'Razor-wire penitentiary with corner guard towers, double-tier cellblocks, subterranean solitary wing, control bubble, and warden armory.',
    keycardId: 'key_prison_warden',
    keycardLabel: 'Warden Override Key',
    floors: [
      {
        id: 'B1',
        label: 'B1 Solitary Wing & Maintenance',
        rooms: [
          {
            key: 'solitary',
            name: 'Sub-Level Solitary Cells',
            kind: 'cellblock',
            quadrant: 'WEST_WING',
            interactable: {
              kind: 'document',
              label: 'Inmate Riot & Lockdown Report',
              docTitle: 'Penitentiary Final Shift Log',
              docBody: 'Automated gates locked down during outbreak sirens. Guard armory sealed inside F2 Warden Wing.',
            },
          },
          {
            key: 'prison_gen',
            name: 'Prison Backup Boiler & Generator',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Cellblock Emergency Generator' },
          },
        ],
      },
      {
        id: 'F1',
        label: 'F1 Cellblock A, Cafeteria & Infirmary',
        rooms: [
          {
            key: 'cellblock_a',
            name: 'Cellblock A Lower Tier',
            kind: 'cellblock',
            quadrant: 'NW',
            interactable: {
              kind: 'locker',
              label: 'Cell Guard Key Desk',
              keycardReward: { id: 'key_prison_warden', label: 'Warden Override Key' },
            },
          },
          {
            key: 'prison_cafeteria',
            name: 'Inmate Mess Hall & Kitchen',
            kind: 'cafeteria',
            quadrant: 'SW',
            interactable: {
              kind: 'container',
              label: 'Kitchen Ration Stores',
              lootTable: [{ itemId: 'canned_beans', count: 6 }, { itemId: 'clean_water', count: 4 }],
            },
          },
          {
            key: 'prison_infirmary',
            name: 'Prison Medical Infirmary',
            kind: 'medical',
            quadrant: 'SE',
            interactable: { kind: 'medical_equipment', label: 'Infirmary Trauma Station' },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Central Control Bubble & Armory',
        rooms: [
          {
            key: 'control_bubble',
            name: 'Armored Guard Armory & Control',
            kind: 'armory',
            quadrant: 'NORTH_HALL',
            requiresKeycardId: 'key_prison_warden',
            requiresKeycardLabel: 'Warden Override Key',
            interactable: {
              kind: 'safe',
              label: 'Penitentiary Riot Armory Safe',
              lootTable: [{ itemId: 'scrap_armor_vest', count: 1 }, { itemId: 'stun_baton', count: 1 }, { itemId: 'pipe_bomb', count: 3 }],
            },
          },
          {
            key: 'escape_tunnel',
            name: 'Hidden Utility Escape Vault',
            kind: 'secret_vault',
            quadrant: 'SE',
            isSecret: true,
            interactable: {
              kind: 'container',
              label: 'Contraband Escape Stash',
              lootTable: [{ itemId: 'suppressor_mod', count: 1 }, { itemId: 'crossbow_bolts', count: 16 }],
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Officer Ray Morales',
        role: 'Correctional Guard',
        floor: 'F1',
        roomKey: 'prison_infirmary',
        shirtColor: 0x334155,
        pantsColor: 0x0f172a,
        dialogue: ['The prison sirens jammed when the outbreak started. Disarm the F1 Security Relay or head up to the Warden Armory!'],
        rescuable: true,
      },
    ],
    infected: [
      { type: 'brute', floor: 'F1', roomKey: 'cellblock_a' },
      { type: 'runner', floor: 'F1', roomKey: 'prison_cafeteria' },
      { type: 'juggernaut', floor: 'F1', isOutdoor: true, offsetX: 13, offsetZ: 17 },
    ],
  },

  // 37. Quarantine Zone
  {
    index: 37,
    id: 'quarantine_zone',
    name: 'Quarantine Zone',
    shortName: 'Quarantine Zone',
    category: 'shelter',
    exteriorStyle: 'quarantine',
    worldX: 1360,
    worldZ: 640,
    padElevation: 2.5,
    padRadius: 50,
    halfW: 15,
    halfD: 12,
    approachSide: 'W',
    primaryColor: 0xca8a04,
    accentColor: 0xdc2626,
    hazard: 'toxic_spores',
    requiresPowerForElevator: false,
    description: 'Sealed military-medical cordon with decon archways, isolation triage pods, bio-testing labs, and containment command deck.',
    keycardId: 'key_quarantine_cmd',
    keycardLabel: 'Containment Sector Key',
    floors: [
      {
        id: 'F1',
        label: 'F1 Decon Airlock & Isolation Pods',
        rooms: [
          {
            key: 'isolation_pods',
            name: 'Bio-Isolation Patient Pods',
            kind: 'icu',
            quadrant: 'WEST_WING',
            hazard: 'toxic_spores',
            interactable: {
              kind: 'container',
              label: 'CBRN Quarantine Supply Trunk',
              lootTable: [{ itemId: 'gas_mask', count: 1 }, { itemId: 'charcoal_filter', count: 3 }, { itemId: 'antibiotic_shot', count: 3 }],
            },
          },
          {
            key: 'testing_lab',
            name: 'Field Antigen Testing Trailer',
            kind: 'lab',
            quadrant: 'SE',
            interactable: {
              kind: 'lab_equipment',
              label: 'Rapid PCR Bio-Analyzer',
              keycardReward: { id: 'key_quarantine_cmd', label: 'Containment Sector Key' },
              requiresPower: true,
            },
          },
          {
            key: 'decon_gen',
            name: 'Decon Scrubber Power Skid',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Decon Exhaust Generator' },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Containment Command Platform',
        rooms: [
          {
            key: 'containment_cmd',
            name: 'Quarantine Overwatch Deck',
            kind: 'comms',
            quadrant: 'NORTH_HALL',
            requiresKeycardId: 'key_quarantine_cmd',
            requiresKeycardLabel: 'Containment Sector Key',
            interactable: {
              kind: 'document',
              label: 'Sector Evac & Burn Order',
              docTitle: 'Cordon Omega After-Action Report',
              docBody: 'Decon fans purge airborne viral spores once scrubber generator runs. Remaining survivors relocated north toward Refugee Settlement.',
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Lt. Dr. Ingrid Lindholm',
        role: 'Bio-Cordon Medic',
        floor: 'F1',
        roomKey: 'testing_lab',
        shirtColor: 0xeab308,
        pantsColor: 0x1e293b,
        dialogue: ['Equip your CBRN gas mask or fire up the NE decon exhaust generator to purge the toxic spores!'],
        rescuable: true,
      },
    ],
    infected: [
      { type: 'spitter', floor: 'F1', roomKey: 'isolation_pods' },
      { type: 'stalker', floor: 'F1', isOutdoor: true, offsetX: -17, offsetZ: 5 },
      { type: 'brute', floor: 'F1', isOutdoor: true, offsetX: -16, offsetZ: -8 },
    ],
  },

  // 38. Mountain Observatory
  {
    index: 38,
    id: 'mountain_observatory',
    name: 'Mountain Observatory',
    shortName: 'Mtn. Observatory',
    category: 'science',
    exteriorStyle: 'observatory',
    worldX: 105,
    worldZ: -1120,
    padElevation: 16.0,
    padRadius: 48,
    halfW: 14,
    halfD: 11,
    approachSide: 'S',
    primaryColor: 0xf8fafc,
    accentColor: 0x38bdf8,
    hazard: 'none',
    requiresPowerForElevator: true,
    hasDome: true,
    description: 'High-altitude ridge observatory crowned with a slotted optical telescope dome, astrophysics archive, and deep-sky tracking array.',
    keycardId: 'key_observatory_dome',
    keycardLabel: 'Dome Aperture Key',
    floors: [
      {
        id: 'F1',
        label: 'F1 Observatory Lodge & Heating',
        rooms: [
          {
            key: 'lodge_dorm',
            name: 'Astronomer Bunkhouse & Kitchen',
            kind: 'dormitory',
            quadrant: 'SW',
            interactable: {
              kind: 'container',
              label: 'Alpine Ration Pantry',
              lootTable: [{ itemId: 'thermal_coat', count: 1 }, { itemId: 'herb_stew', count: 3 }, { itemId: 'clean_water', count: 3 }],
            },
          },
          {
            key: 'ridge_gen',
            name: 'Mountain Diesel & Solar Bank',
            kind: 'utility',
            quadrant: 'NE',
            interactable: { kind: 'generator', label: 'Observatory Ridge Generator' },
          },
          {
            key: 'radio_lodge',
            name: 'High-Peak Weather & Uplink Room',
            kind: 'comms',
            quadrant: 'SE',
            interactable: {
              kind: 'locker',
              label: 'Chief Astronomer Desk',
              keycardReward: { id: 'key_observatory_dome', label: 'Dome Aperture Key' },
            },
          },
        ],
      },
      {
        id: 'F2',
        label: 'F2 Astrophysics & Star-Chart Lab',
        rooms: [
          {
            key: 'star_lab',
            name: 'Astrophysics Spectrometry Lab',
            kind: 'lab',
            quadrant: 'NW',
            interactable: {
              kind: 'document',
              label: 'Pre-Impact Bolide Ephemeris',
              docTitle: 'Observatory Discovery Log #2026-A',
              docBody: 'First optical sighting confirmed 96 hours prior to impact. Atmospheric dust expected to settle after week 3.',
            },
          },
          {
            key: 'secret_cellar',
            name: 'Hidden Ridge Optics Vault',
            kind: 'secret_vault',
            quadrant: 'SE',
            isSecret: true,
            interactable: {
              kind: 'safe',
              label: 'Precision Mirror & Survival Cache',
              lootTable: [{ itemId: 'reflex_sight_mod', count: 1 }, { itemId: 'electronic_parts', count: 8 }, { itemId: 'medkit', count: 2 }],
            },
          },
        ],
      },
      {
        id: 'F3',
        label: 'F3 Optical Telescope Dome Chamber',
        rooms: [
          {
            key: 'telescope_dome',
            name: 'Primary 4-Meter Optical Dome',
            kind: 'observatory_dome',
            quadrant: 'NORTH_HALL',
            requiresKeycardId: 'key_observatory_dome',
            requiresKeycardLabel: 'Dome Aperture Key',
            interactable: {
              kind: 'telescope',
              label: 'Equatorial Optical Telescope Console',
              requiresPower: true,
            },
          },
        ],
      },
    ],
    npcs: [
      {
        name: 'Dr. Julian Vance',
        role: 'Chief Astronomer',
        floor: 'F2',
        roomKey: 'star_lab',
        shirtColor: 0x334155,
        pantsColor: 0x1e293b,
        dialogue: ['The south ridge road climbs cleanly up here. Grab the Dome Aperture Key downstairs and calibrate our F3 telescope!'],
      },
    ],
    infected: [
      { type: 'stalker', floor: 'F1', isOutdoor: true, offsetX: -12, offsetZ: 15 },
      { type: 'walker', floor: 'F1', roomKey: 'lodge_dorm' },
    ],
    extraObjective: {
      title: 'Calibrate Equatorial Telescope',
      description: 'Power the observatory and operate the F3 Telescope Dome console.',
      kind: 'activate_system',
      targetCount: 1,
    },
  },
];

export const LANDMARK_DEFINITIONS: readonly LandmarkDefinition[] = BLUEPRINTS.map(buildLandmark);

export const LANDMARK_BY_ID: ReadonlyMap<string, LandmarkDefinition> = new Map(
  LANDMARK_DEFINITIONS.map((l) => [l.id, l])
);

export function getLandmarkById(id: string): LandmarkDefinition | undefined {
  return LANDMARK_BY_ID.get(id);
}

/**
 * Fast spatial check: returns true if (x, z) falls inside any of the 38 landmark compound pads
 * (used by ProtectedSpawnZones / ChunkGenerator / POI & resource generators to keep grounds clean).
 */
export function isProtectedLandmarkZone(x: number, z: number): boolean {
  for (let i = 0; i < LANDMARK_DEFINITIONS.length; i++) {
    const lm = LANDMARK_DEFINITIONS[i];
    const dx = x - lm.worldX;
    const dz = z - lm.worldZ;
    if (dx * dx + dz * dz <= lm.padRadius * lm.padRadius) {
      return true;
    }
  }
  return false;
}

/**
 * Returns terrain target elevation override for TerrainGenerator.getHeight(x, z):
 * - Flattens each landmark compound pad smoothly to `padElevation`
 * - Carves subterranean basement cavity underneath the building footprint so B1/B2 rooms never clip terrain
 * - Includes an approachable south/east/west ramp on elevated mesa/ridge sites (Mountain Observatory, Bunkers)
 */
export function getLandmarkTerrainSample(
  x: number,
  z: number,
  naturalHeight: number
): number | null {
  for (let i = 0; i < LANDMARK_DEFINITIONS.length; i++) {
    const lm = LANDMARK_DEFINITIONS[i];
    const dx = x - lm.worldX;
    const dz = z - lm.worldZ;
    const outerSkirt = lm.padRadius + (lm.padElevation > 8 ? 55 : 22);
    if (Math.abs(dx) > outerSkirt || Math.abs(dz) > outerSkirt) continue;

    const dist = Math.hypot(dx, dz);
    if (dist > outerSkirt) continue;

    // 1. Subterranean basement cavity (extended +8.5m past exterior walls so even coarse 8m LOD
    // terrain quads stay strictly outside interior B1/B2 rooms; the building's concrete apron seals the rim).
    if (
      lm.basementDepth > 0 &&
      Math.abs(dx) <= lm.footprintHalfW + 8.5 &&
      Math.abs(dz) <= lm.footprintHalfD + 8.5
    ) {
      return lm.padElevation - lm.basementDepth - 0.85;
    }

    // 2. Inside harbor basin trench for Seaport / Naval Base (seaward side)
    if (lm.hasHarborBasin) {
      const seaOffsetZ = lm.approachSide === 'N' ? 28 : -28;
      if (Math.abs(dx) < 34 && Math.abs(dz - seaOffsetZ) < 16) {
        return -2.2;
      }
    }

    // 3. Flat compound pad inside padRadius
    if (dist <= lm.padRadius) {
      return lm.padElevation;
    }

    // 4. Smooth approach ramp & perimeter skirt blend back to natural terrain
    const t = (dist - lm.padRadius) / (outerSkirt - lm.padRadius);
    const smooth = t * t * (3 - 2 * t);
    return lm.padElevation * (1 - smooth) + naturalHeight * smooth;
  }
  return null;
}
