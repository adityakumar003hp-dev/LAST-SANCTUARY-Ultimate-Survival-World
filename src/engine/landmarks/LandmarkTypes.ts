export type LandmarkCategory =
  | 'transport'
  | 'civic'
  | 'military'
  | 'science'
  | 'infrastructure'
  | 'commercial'
  | 'shelter';

export type LandmarkFloorId = 'B2' | 'B1' | 'F1' | 'F2' | 'F3' | 'F4';

export type LandmarkHazardType =
  | 'none'
  | 'radiation'
  | 'toxic_spores'
  | 'electrified'
  | 'biohazard'
  | 'lockdown_alarm';

export type LandmarkExteriorStyle =
  | 'airport'
  | 'seaport'
  | 'bus_terminal'
  | 'secretariat'
  | 'eoc'
  | 'police_hq'
  | 'fire_complex'
  | 'hospital'
  | 'evacuation_centre'
  | 'airbase'
  | 'naval_base'
  | 'underground_bunker'
  | 'radar_base'
  | 'logistics_depot'
  | 'military_academy'
  | 'biotech'
  | 'physics_lab'
  | 'nuclear'
  | 'space_centre'
  | 'black_site'
  | 'med_uni'
  | 'pharma_plant'
  | 'power_grid'
  | 'oil_refinery'
  | 'water_plant'
  | 'factory'
  | 'warehouse'
  | 'cbd_tower'
  | 'shopping_mall'
  | 'hotel'
  | 'convention_centre'
  | 'university'
  | 'stadium'
  | 'underground_city'
  | 'refugee_camp'
  | 'prison'
  | 'quarantine'
  | 'observatory';

export type LandmarkRoomKind =
  | 'lobby'
  | 'corridor'
  | 'office'
  | 'storage'
  | 'utility'
  | 'security'
  | 'armory'
  | 'comms'
  | 'lab'
  | 'medical'
  | 'morgue'
  | 'icu'
  | 'cleanroom'
  | 'reactor'
  | 'server_room'
  | 'hangar'
  | 'warehouse_bay'
  | 'cellblock'
  | 'cafeteria'
  | 'dormitory'
  | 'locker_room'
  | 'library'
  | 'auditorium'
  | 'retail'
  | 'suite'
  | 'atc_cab'
  | 'observatory_dome'
  | 'hydroponics'
  | 'pump_hall'
  | 'turbine_hall'
  | 'garage'
  | 'secret_vault'
  | 'roof_deck'
  | 'bunker_war_room';

export type LandmarkInteractableKind =
  | 'door'
  | 'locked_door'
  | 'secret_door'
  | 'terminal'
  | 'generator'
  | 'electrical_panel'
  | 'elevator'
  | 'security_panel'
  | 'radio'
  | 'medical_equipment'
  | 'lab_equipment'
  | 'water_pump'
  | 'industrial_machine'
  | 'container'
  | 'locker'
  | 'safe'
  | 'document'
  | 'telescope';

export interface LocalRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface LandmarkRoomSpec {
  id: string;
  name: string;
  floor: LandmarkFloorId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: LandmarkRoomKind;
  doorWall: 'N' | 'S' | 'E' | 'W' | 'NONE';
  doorOffset?: number; // offset along wall center
  requiresKeycardId?: string;
  requiresKeycardLabel?: string;
  isSecret?: boolean;
  hazard?: LandmarkHazardType;
  wallColor?: number;
  floorColor?: number;
}

export interface LandmarkFloorSpec {
  id: LandmarkFloorId;
  index: number; // e.g. -2, -1, 0, 1, 2, 3
  label: string;
  floorY: number; // relative to padElevation
  ceilingH: number;
  halfW: number;
  halfD: number;
  isBasement?: boolean;
  isRoof?: boolean;
  stairUpRect?: LocalRect; // cutout in slab above (or landing connection up)
  stairDownRect?: LocalRect; // cutout on this floor's slab to descend below
  stairDir?: 'N' | 'S' | 'E' | 'W'; // ascent direction
  elevatorRect?: LocalRect;
  lockedByDefault?: boolean;
  requiredKeycardId?: string;
  powerDependent?: boolean;
  rooms: LandmarkRoomSpec[];
}

export interface LandmarkInteractableSpec {
  id: string;
  kind: LandmarkInteractableKind;
  label: string;
  floor: LandmarkFloorId;
  localX: number;
  localZ: number;
  roomId: string;
  requiresPower?: boolean;
  requiredKeycardId?: string;
  requiredKeycardLabel?: string;
  keycardRewardId?: string;
  keycardRewardLabel?: string;
  lootTable?: Array<{ itemId: string; count: number }>;
  documentTitle?: string;
  documentBody?: string;
  objectiveTag?: string;
}

export interface LandmarkNpcSpec {
  id: string;
  name: string;
  role: string;
  floor: LandmarkFloorId;
  localX: number;
  localZ: number;
  roomId: string;
  shirtColor: number;
  pantsColor: number;
  dialogue: string[];
  rescuable?: boolean;
  rescueRewardItems?: Array<{ itemId: string; count: number }>;
  giftKeycardId?: string;
  giftKeycardLabel?: string;
}

export interface LandmarkInfectedSpec {
  id: string;
  type: 'walker' | 'runner' | 'brute' | 'screamer' | 'spitter' | 'stalker' | 'juggernaut';
  floor: LandmarkFloorId;
  localX: number;
  localZ: number;
  zoneId: string;
  isOutdoor?: boolean;
}

export interface LandmarkObjectiveSpec {
  id: string;
  title: string;
  description: string;
  kind: 'discover' | 'restore_power' | 'unlock_zone' | 'clear_infected' | 'rescue_npc' | 'collect_intel' | 'activate_system' | 'find_secret';
  targetCount: number;
}

export interface LandmarkDefinition {
  index: number; // 1..38
  id: string;
  name: string;
  shortName: string;
  category: LandmarkCategory;
  exteriorStyle: LandmarkExteriorStyle;
  worldX: number;
  worldZ: number;
  padElevation: number;
  padRadius: number;
  footprintHalfW: number;
  footprintHalfD: number;
  basementDepth: number; // > 0 if B1/B2 exist
  approachSide: 'N' | 'S' | 'E' | 'W';
  primaryColor: number;
  accentColor: number;
  hazard: LandmarkHazardType;
  hasPowerGridLink?: boolean;
  hasWaterPlantLink?: boolean;
  hasHarborBasin?: boolean;
  hasRunway?: boolean;
  hasHelipad?: boolean;
  hasDome?: boolean;
  isSubterraneanHub?: boolean;
  requiresPowerForElevator: boolean;
  description: string;
  floors: LandmarkFloorSpec[];
  interactables: LandmarkInteractableSpec[];
  npcs: LandmarkNpcSpec[];
  infected: LandmarkInfectedSpec[];
  objectives: LandmarkObjectiveSpec[];
}

export interface LandmarkRuntimeRecord {
  discovered: boolean;
  discoveredAt?: number;
  exploredFloors: string[];
  exploredRooms: string[];
  unlockedDoors: string[];
  openedDoors: string[];
  lootedContainers: string[];
  activatedMachinery: string[];
  powerRestored: boolean;
  securityDisarmed: boolean;
  alarmsSilenced: boolean;
  completedObjectives: string[];
  rescuedNpcIds: string[];
  clearedZones: string[];
  discoveredSecrets: string[];
  collectedDocuments: Array<{ id: string; title: string; body: string }>;
  elevatorFloorIndex: number;
}

export interface LandmarkSaveState {
  version: 1;
  collectedKeycards: string[];
  records: Record<string, LandmarkRuntimeRecord>;
}

export interface LandmarkTerminalSnapshot {
  landmarkId: string;
  index: number;
  name: string;
  category: LandmarkCategory;
  description: string;
  hazard: LandmarkHazardType;
  powerRestored: boolean;
  securityDisarmed: boolean;
  alarmsSilenced: boolean;
  currentFloorId: LandmarkFloorId;
  elevatorFloorId: LandmarkFloorId;
  requiresPowerForElevator: boolean;
  floors: LandmarkFloorSpec[];
  interactables: LandmarkInteractableSpec[];
  record: LandmarkRuntimeRecord;
  collectedKeycards: string[];
  objectives: LandmarkObjectiveSpec[];
  npcsRemaining: number;
  infectedRemaining: number;
}
